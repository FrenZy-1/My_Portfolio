/**
 * GET /api/github?repo=<owner>/<name>[&since=<ISO timestamp>]
 * GET /api/github?repo=<owner>/<name>&resource=readme|tree|file[&path=<file>]
 *
 * Server-side proxy for the GitHub REST API used by the Projects section.
 * Never exposes any token to the client; GITHUB_TOKEN (optional) only ever
 * lives in this serverless environment.
 *
 * Responses:
 *   200 { changed: false, pushed_at }              -> client cache still valid
 *   200 { repo: {...}, languages: {...} }          -> fresh repository data
 *   200 { content: "..." }                         -> README / file contents
 *   200 { tree: [...], truncated }                 -> recursive repository tree
 *   200 { notFound: true } / { unavailable: true } -> missing or empty resource
 *   429 { error: "rate_limited" }                  -> GitHub rate limit hit
 *   400 { error: "bad_request" }                   -> malformed input
 *
 * A short-lived in-memory cache (5 minutes) shields the shared GitHub rate
 * limit across visitors. It is per-serverless-instance, which is fine: it is
 * only an optimization, the client has its own 5h localStorage cache and a
 * bundled static snapshot as last-resort fallback.
 */

const SERVER_CACHE_TTL = 5 * 60 * 1000; // 5 minutes
const MAX_CONTENT_BYTES = 256 * 1024;
const MAX_TREE_ENTRIES = 1000;
const memory = new Map(); // key -> { at, etag, payload }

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
    "default_branch",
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

function apiError(status) {
    const error = new Error(`github ${status}`);
    error.status = status;
    return error;
}

async function fetchJson(url, etag = null) {
    const headers = githubHeaders();
    if (etag) headers["If-None-Match"] = etag;

    const response = await fetch(url, { headers });

    if (response.status === 304) {
        return { notModified: true };
    }

    if (!response.ok) {
        throw apiError(response.status);
    }

    return { body: await response.json(), etag: response.headers.get("etag") };
}

/** Raw file/README contents. Never returns binary bytes to the browser. */
async function fetchRaw(url, etag = null) {
    const headers = githubHeaders();
    headers.Accept = "application/vnd.github.raw+json";
    if (etag) headers["If-None-Match"] = etag;

    const response = await fetch(url, { headers });

    if (response.status === 304) {
        return { notModified: true };
    }

    if (!response.ok) {
        throw apiError(response.status);
    }

    const type = response.headers.get("content-type") ?? "";
    if (!/text|json|xml|javascript|x-sh/i.test(type)) {
        return { binary: true, etag: response.headers.get("etag") };
    }

    const text = await response.text();
    if (text.length > MAX_CONTENT_BYTES) {
        return { tooLarge: true, etag: response.headers.get("etag") };
    }
    return { text, etag: response.headers.get("etag") };
}

function cachedPayload(key, now) {
    const hit = memory.get(key);
    if (hit && now - hit.at < SERVER_CACHE_TTL) return hit;
    return null;
}

function store(key, at, etag, payload) {
    memory.set(key, { at, etag, payload });
}

function upstreamFailure(res, error, reason = "not_found") {
    if (error.status === 404 || error.status === 451) {
        return json(res, 200, { unavailable: true, reason });
    }
    if (error.status === 429 || error.status === 403) {
        return json(res, 429, { error: "rate_limited" });
    }
    // Never leak internal error details to the visitor.
    console.error("[api/github] upstream failure:", error.message);
    return json(res, 502, { error: "upstream_error" });
}

function repoUrl(owner, name) {
    return `https://api.github.com/repos/${encodeURIComponent(owner)}/${encodeURIComponent(name)}`;
}

async function handleReadme(res, owner, name, repoKey, now) {
    const key = `${repoKey}:readme`;
    const hit = cachedPayload(key, now);
    if (hit) return json(res, 200, hit.payload);

    try {
        const result = await fetchRaw(`${repoUrl(owner, name)}/readme`, hit?.etag);
        if (result.notModified && hit) {
            store(key, now, hit.etag, hit.payload);
            return json(res, 200, hit.payload);
        }
        if (result.binary || result.tooLarge || typeof result.text !== "string") {
            const payload = { unavailable: true, reason: result.tooLarge ? "too_large" : "binary" };
            store(key, now, result.etag, payload);
            return json(res, 200, payload);
        }
        const payload = { content: result.text };
        store(key, now, result.etag, payload);
        return json(res, 200, payload);
    } catch (error) {
        return upstreamFailure(res, error, "no_readme");
    }
}

async function defaultBranch(owner, name, cachedRepo) {
    const known = cachedRepo?.payload?.repo?.default_branch;
    if (known) return known;
    const meta = await fetchJson(repoUrl(owner, name));
    return meta.body?.default_branch || "main";
}

async function handleTree(res, owner, name, repoKey, now, cachedRepo) {
    const key = `${repoKey}:tree`;
    const hit = cachedPayload(key, now);
    if (hit) return json(res, 200, hit.payload);

    try {
        const branch = await defaultBranch(owner, name, cachedRepo);
        const result = await fetchJson(
            `${repoUrl(owner, name)}/git/trees/${encodeURIComponent(branch)}?recursive=1`,
        );
        const entries = Array.isArray(result.body?.tree) ? result.body.tree : [];
        const payload = {
            tree: entries
                .filter((entry) => entry && typeof entry.path === "string")
                .slice(0, MAX_TREE_ENTRIES)
                .map(({ path, type, size }) => ({ path, type, size })),
            truncated: Boolean(result.body?.truncated) || entries.length > MAX_TREE_ENTRIES,
            branch,
        };
        store(key, now, null, payload);
        return json(res, 200, payload);
    } catch (error) {
        return upstreamFailure(res, error, "no_tree");
    }
}

function validFilePath(path) {
    if (!path || path.length > 500 || path.startsWith("/") || path.includes("\\")) return false;
    return path.split("/").every((segment) => segment && segment !== "." && segment !== "..");
}

async function handleFile(res, owner, name, repoKey, path, now) {
    const key = `${repoKey}:file:${path}`;
    const hit = cachedPayload(key, now);
    if (hit) return json(res, 200, hit.payload);

    const encoded = path.split("/").map(encodeURIComponent).join("/");

    try {
        const result = await fetchRaw(`${repoUrl(owner, name)}/contents/${encoded}`, hit?.etag);
        if (result.notModified && hit) {
            store(key, now, hit.etag, hit.payload);
            return json(res, 200, hit.payload);
        }
        let payload;
        if (result.binary) payload = { unavailable: true, reason: "binary", path };
        else if (result.tooLarge) payload = { unavailable: true, reason: "too_large", path };
        else payload = { content: result.text ?? "", path };
        store(key, now, result.etag, payload);
        return json(res, 200, payload);
    } catch (error) {
        return upstreamFailure(res, error, "no_file");
    }
}

export default async function handler(req, res) {
    if (req.method !== "GET" && req.method !== "HEAD") {
        res.setHeader("Allow", "GET, HEAD");
        return json(res, 405, { error: "method_not_allowed" });
    }

    const url = new URL(req.url, `http://${req.headers.host ?? "localhost"}`);
    const repoParam = (url.searchParams.get("repo") ?? "").trim();
    const since = (url.searchParams.get("since") ?? "").trim();
    const resource = (url.searchParams.get("resource") ?? "repo").trim();

    const match = repoParam.match(/^([\w.-]+)\/([\w.-]+)$/);
    if (!match) {
        return json(res, 400, { error: "bad_request" });
    }
    const [, owner, name] = match;
    const repoKey = `${owner}/${name}`;
    if (!["repo", "readme", "tree", "file"].includes(resource)) {
        return json(res, 400, { error: "bad_request" });
    }

    const now = Date.now();
    const cached = memory.get(repoKey);

    if (resource === "readme") return handleReadme(res, owner, name, repoKey, now);
    if (resource === "tree") return handleTree(res, owner, name, repoKey, now, cached);
    if (resource === "file") {
        const path = (url.searchParams.get("path") ?? "").trim();
        if (!validFilePath(path)) {
            return json(res, 400, { error: "bad_request" });
        }
        return handleFile(res, owner, name, repoKey, path, now);
    }

    // Default: repository metadata + language byte counts.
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
            `${repoUrl(owner, name)}`,
            cached?.etag ?? null,
        );

        if (repoRes.notModified && cached) {
            store(repoKey, now, cached.etag, cached.payload);
            return json(res, 200, cached.payload);
        }

        const repo = repoRes.body;

        if (!repo || !repo.full_name) {
            store(repoKey, now, null, { notFound: true });
            return json(res, 200, { notFound: true });
        }

        const pushedAt = repo.pushed_at ?? null;

        // Client asked "has anything changed since <since>?" — skip the
        // languages round-trip when the repo has not been pushed since.
        if (since && pushedAt && pushedAt <= since) {
            const payload = { changed: false, pushed_at: pushedAt };
            store(repoKey, now, repoRes.etag, payload);
            return json(res, 200, payload);
        }

        let languages = {};
        try {
            const langRes = await fetchJson(`${repoUrl(owner, name)}/languages`);
            if (!langRes.notModified && langRes.body) {
                languages = langRes.body;
            }
        } catch {
            // Languages are an enhancement; repo metadata alone is still useful.
            languages = {};
        }

        const payload = { repo: pickRepoFields(repo), languages };
        store(repoKey, now, repoRes.etag, payload);
        return json(res, 200, payload);
    } catch (error) {
        if (error.status === 404 || error.status === 451) {
            store(repoKey, now, null, { notFound: true });
            return json(res, 200, { notFound: true });
        }
        return upstreamFailure(res, error);
    }
}
