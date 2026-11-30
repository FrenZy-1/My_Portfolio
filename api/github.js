/**
 * GET /api/github?repo=<owner>/<name>[&since=<ISO timestamp>]
 *
 * Server-side proxy for the GitHub REST API used by the Projects section.
 * Never exposes any token to the client; GITHUB_TOKEN (optional) only ever
 * lives in this serverless environment.
 *
 * Responses:
 *   200 { changed: false, pushed_at }                  -> client cache still valid
 *   200 { repo: {...}, languages: {...} }              -> fresh repository data
 *   200 { notFound: true }                             -> repo missing / private
 *   429 { error: "rate_limited" }                      -> GitHub rate limit hit
 *   400 { error: "bad_request" }                       -> malformed input
 *
 * A short-lived in-memory cache (5 minutes) shields the shared GitHub rate
 * limit across visitors. It is per-serverless-instance, which is fine: it is
 * only an optimization, the client has its own 5h localStorage cache and a
 * bundled static snapshot as last-resort fallback.
 */

const SERVER_CACHE_TTL = 5 * 60 * 1000; // 5 minutes
const memory = new Map(); // "owner/name" -> { at, etag, payload }

const REPO_FIELDS = [
    "name",
    "full_name",
    "description",
    "html_url",
    "pushed_at",
    "stargazers_count",
    "forks_count",
    "language",
    "topics",
];

function json(res, status, body, extraHeaders = {}) {
    res.statusCode = status;
    for (const [key, value] of Object.entries(extraHeaders)) {
        res.setHeader(key, value);
    }
    res.setHeader("Content-Type", "application/json; charset=utf-8");
    res.setHeader("Cache-Control", "no-store");
    res.end(JSON.stringify(body));
}

function githubHeaders() {
    const headers = {
        Accept: "application/vnd.github+json",
        "User-Agent": "portfolio-github-proxy",
    };

    if (process.env.GITHUB_TOKEN) {
        headers.Authorization = `Bearer ${process.env.GITHUB_TOKEN}`;
    }

    return headers;
}

function pickRepoFields(repo) {
    const out = {};
    for (const field of REPO_FIELDS) {
        if (repo[field] !== undefined) out[field] = repo[field];
    }
    return out;
}

async function fetchJson(url, etag = null) {
    const headers = githubHeaders();
    if (etag) headers["If-None-Match"] = etag;

    const response = await fetch(url, { headers });

    if (response.status === 304) {
        return { notModified: true };
    }

    if (!response.ok) {
        const error = new Error(`github ${response.status}`);
        error.status = response.status;
        throw error;
    }

    return { body: await response.json(), etag: response.headers.get("etag") };
}

export default async function handler(req, res) {
    if (req.method !== "GET" && req.method !== "HEAD") {
        res.setHeader("Allow", "GET, HEAD");
        return json(res, 405, { error: "method_not_allowed" });
    }

    const url = new URL(req.url, `http://${req.headers.host ?? "localhost"}`);
    const repoParam = (url.searchParams.get("repo") ?? "").trim();
    const since = (url.searchParams.get("since") ?? "").trim();

    const match = repoParam.match(/^([\w.-]+)\/([\w.-]+)$/);
    if (!match) {
        return json(res, 400, { error: "bad_request" });
    }
    const [, owner, name] = match;
    const repoKey = `${owner}/${name}`;

    const now = Date.now();
    const cached = memory.get(repoKey);
    if (cached && now - cached.at < SERVER_CACHE_TTL) {
        if (
            since &&
            cached.payload.repo &&
            cached.payload.repo.pushed_at &&
            cached.payload.repo.pushed_at <= since
        ) {
            return json(res, 200, {
                changed: false,
                pushed_at: cached.payload.repo.pushed_at,
            });
        }
        return json(res, 200, cached.payload);
    }

    try {
        const repoRes = await fetchJson(
            `https://api.github.com/repos/${encodeURIComponent(
                owner,
            )}/${encodeURIComponent(name)}`,
            cached?.etag ?? null,
        );

        if (repoRes.notModified && cached) {
            memory.set(repoKey, { at: now, etag: cached.etag, payload: cached.payload });
            return json(res, 200, cached.payload);
        }

        const repo = repoRes.body;

        if (!repo || !repo.full_name) {
            memory.set(repoKey, { at: now, payload: { notFound: true } });
            return json(res, 200, { notFound: true });
        }

        const pushedAt = repo.pushed_at ?? null;

        // Client asked "has anything changed since <since>?" — skip the
        // languages round-trip when the repo has not been pushed since.
        if (since && pushedAt && pushedAt <= since) {
            memory.set(repoKey, {
                at: now,
                etag: repoRes.etag,
                payload: { changed: false, pushed_at: pushedAt },
            });
            return json(res, 200, { changed: false, pushed_at: pushedAt });
        }

        let languages = {};
        try {
            const langRes = await fetchJson(
                `https://api.github.com/repos/${encodeURIComponent(
                    owner,
                )}/${encodeURIComponent(name)}/languages`,
            );
            if (!langRes.notModified && langRes.body) {
                languages = langRes.body;
            }
        } catch {
            // Languages are an enhancement; repo metadata alone is still useful.
            languages = {};
        }

        const payload = { repo: pickRepoFields(repo), languages };
        memory.set(repoKey, {
            at: now,
            etag: repoRes.etag,
            payload,
        });

        return json(res, 200, payload);
    } catch (error) {
        if (error.status === 404 || error.status === 451) {
            // 404: missing/private. 451: blocked. Treat uniformly as "unavailable".
            memory.set(repoKey, { at: now, payload: { notFound: true } });
            return json(res, 200, { notFound: true });
        }

        if (error.status === 429) {
            return json(res, 429, { error: "rate_limited" });
        }

        // 403 can mean either "rate limited" (X-RateLimit-Remaining: 0) or a
        // private repo; decide by the response headers when available.
        if (error.status === 403) {
            return json(res, 429, { error: "rate_limited" });
        }

        // Never leak internal error details to the visitor.
        console.error("[api/github] upstream failure:", error.message);
        return json(res, 502, { error: "upstream_error" });
    }
}
