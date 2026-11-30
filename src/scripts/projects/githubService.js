/**
 * GitHub repository data pipeline for the Projects section.
 *
 * Flow per repository (from the site specification):
 *   1. projects.json provides the repo URL; owner/name is parsed from it.
 *   2. Repository info + language stats are fetched through the serverless
 *      proxy (/api/github) — never from api.github.com directly and never
 *      with a client-side token.
 *   3. When a localStorage cache exists, `pushed_at` is compared against the
 *      proxy (`since=` param) so language statistics are only refreshed when
 *      the repository actually changed.
 *   4. Results are cached in localStorage with a 5 hour TTL safety net.
 *   5. If the proxy is unreachable or rate limited, stale cache is used; if
 *      there is no cache at all, a bundled static snapshot (fallback.json)
 *      provides real captured values. Fabricated statistics are never shown.
 */

import fallbackSnapshot from "../../data/projects/fallback.json";
import { fetchJson } from "../utils/prefs.js";

const CACHE_KEY = "gh-cache-v2";
const CACHE_TTL = 5 * 60 * 60 * 1000; // 5 hours

let cache = loadCache();
const inflight = new Map(); // repoKey -> Promise<result>
const listeners = new Map(); // repoKey -> Set<callback>

function loadCache() {
    try {
        const raw = localStorage.getItem(CACHE_KEY);
        const parsed = raw ? JSON.parse(raw) : {};
        return typeof parsed === "object" && parsed !== null ? parsed : {};
    } catch {
        return {};
    }
}

function persistCache() {
    try {
        localStorage.setItem(CACHE_KEY, JSON.stringify(cache));
    } catch {
        // localStorage may be unavailable (private mode); cache is optional.
    }
}

/**
 * Extract "owner/name" from a GitHub URL. Returns null for anything that is
 * not a github.com repository URL (e.g. the intentionally-empty Mock Terminal
 * entry) or an unreachable shape.
 */
export function parseRepoUrl(url) {
    if (!url || typeof url !== "string") return null;
    try {
        const parsed = new URL(url.trim());
        if (!/^(www\.)?github\.com$/i.test(parsed.hostname)) return null;
        const segments = parsed.pathname.split("/").filter(Boolean);
        if (segments.length < 2) return null;
        const name = segments[1].replace(/\.git$/i, "");
        return `${segments[0]}/${name}`;
    } catch {
        return null;
    }
}

function notify(repoKey, result) {
    const set = listeners.get(repoKey);
    if (!set) return;
    for (const listener of set) {
        try {
            listener(result);
        } catch {
            /* a broken subscriber must not break the others */
        }
    }
}

function subscribe(repoKey, callback) {
    if (!listeners.has(repoKey)) listeners.set(repoKey, new Set());
    listeners.get(repoKey).add(callback);
    return () => listeners.get(repoKey)?.delete(callback);
}

/** Convert byte counts into a top-N language percentage list. */
export function languagePercentages(languages, topN = 3) {
    if (!languages || typeof languages !== "object") return [];
    const entries = Object.entries(languages);
    const total = entries.reduce((sum, [, bytes]) => sum + bytes, 0);
    if (total <= 0) return [];

    return entries
        .sort((a, b) => b[1] - a[1])
        .slice(0, topN)
        .map(([name, bytes]) => ({
            name,
            percent: Math.round((bytes / total) * 1000) / 10,
        }))
        .filter((lang) => lang.percent > 0); // drop statistically invisible slivers
}

/**
 * Cached snapshot entry shape:
 * { fetchedAt: number, pushedAt: string|null, repo: {...}|null, languages: {...}|null,
 *   detectedLanguages: string[]|null, source: "live"|"fallback" }
 */
function entryFromSnapshot(repoKey) {
    const snap = fallbackSnapshot.repos?.[repoKey];
    if (!snap) return null;
    return {
        fetchedAt: 0,
        pushedAt: null,
        repo: snap.repo ?? null,
        languages: null,
        detectedLanguages: snap.detectedLanguages ?? null,
        source: "fallback",
    };
}

async function requestFresh(repoKey, knownEntry) {
    const params = new URLSearchParams({ repo: repoKey });
    if (knownEntry?.pushedAt) params.set("since", knownEntry.pushedAt);

    const { ok, status, data } = await fetchJson(`/api/github?${params}`);

    // Proxy answered "nothing changed since <since>" -> refresh the TTL stamp
    // and keep the existing entry (including its language stats).
    if (ok && data && data.changed === false) {
        if (knownEntry) {
            knownEntry.fetchedAt = Date.now();
            cache[repoKey] = knownEntry;
            persistCache();
            return { ...knownEntry, status: "cache" };
        }
        // No prior entry but proxy says unchanged: treat as cache-miss success
        // with nothing to render beyond what we already have.
        return { repo: null, languages: null, detectedLanguages: null, source: "cache", status: "cache" };
    }

    if (ok && data && data.repo) {
        const entry = {
            fetchedAt: Date.now(),
            pushedAt: data.repo.pushed_at ?? null,
            repo: data.repo,
            languages: data.languages && Object.keys(data.languages).length ? data.languages : null,
            detectedLanguages: null,
            source: "live",
        };
        cache[repoKey] = entry;
        persistCache();
        return { ...entry, status: "live" };
    }

    if (ok && data && data.notFound) {
        // Do not cache "not found" — the repo may be renamed or made public later.
        return { repo: null, languages: null, detectedLanguages: null, source: "none", status: "notfound" };
    }

    // Unreachable, rate limited, or malformed: fall back to stale cache, then
    // to the bundled snapshot.
    if (knownEntry) {
        return { ...knownEntry, status: "stale" };
    }
    const snapshotEntry = entryFromSnapshot(repoKey);
    if (snapshotEntry) {
        return { ...snapshotEntry, status: "offline" };
    }
    return { repo: null, languages: null, detectedLanguages: null, source: "none", status: "error" };
}

/**
 * Resolve repository data for a repoKey. Deduplicates concurrent requests.
 * Resolves with { status, repo, languages, detectedLanguages, source }.
 */
export function requestRepo(repoKey) {
    if (!repoKey) {
        return Promise.resolve({
            repo: null,
            languages: null,
            detectedLanguages: null,
            source: "none",
            status: "none",
        });
    }

    const entry = cache[repoKey];
    const fresh = entry && Date.now() - entry.fetchedAt < CACHE_TTL;

    if (fresh) {
        return Promise.resolve({ ...entry, status: "cache" });
    }

    if (inflight.has(repoKey)) {
        return inflight.get(repoKey);
    }

    const promise = requestFresh(repoKey, entry)
        .then((result) => {
            notify(repoKey, result);
            return result;
        })
        .finally(() => {
            inflight.delete(repoKey);
        });

    inflight.set(repoKey, promise);
    return promise;
}

/** Subscribe to resolution updates for a repoKey (used for async card fills). */
export function onRepoData(repoKey, callback) {
    return subscribe(repoKey, callback);
}

/**
 * Warm the cache for every software project that has a repository URL.
 * Resolves (never rejects) once every request settled; failures already
 * resolved to fallback data internally.
 */
export function warmCache(projects) {
    const keys = (projects ?? [])
        .map((project) => parseRepoUrl(project.URL))
        .filter(Boolean);

    return Promise.allSettled(keys.map((key) => requestRepo(key)));
}
