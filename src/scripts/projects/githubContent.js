/**
 * Client-side access to the README / tree / file endpoints of /api/github.
 *
 * Results are cached for the lifetime of the page and concurrent requests for
 * the same resource are deduplicated. Failures resolve to explicit statuses —
 * the dialog renders honest placeholders instead of inventing content.
 */

import { fetchJson } from "../utils/prefs.js";

const cache = new Map();
const inflight = new Map();

function endpoint(params) {
    return `/api/github?${new URLSearchParams(params)}`;
}

function request(cacheKey, url, shape) {
    if (cache.has(cacheKey)) return Promise.resolve(cache.get(cacheKey));
    if (inflight.has(cacheKey)) return inflight.get(cacheKey);

    const promise = fetchJson(url)
        .then(({ ok, status, data }) => {
            let result;
            if (!ok || !data) {
                result = { status: status === 429 ? "rate_limited" : "unavailable" };
            } else if (data.unavailable) {
                result = { status: "unavailable", reason: data.reason };
            } else {
                result = { status: "ok", ...shape(data) };
            }
            cache.set(cacheKey, result);
            return result;
        })
        .catch(() => {
            const result = { status: "unavailable" };
            cache.set(cacheKey, result);
            return result;
        })
        .finally(() => inflight.delete(cacheKey));

    inflight.set(cacheKey, promise);
    return promise;
}

export function fetchProjectReadme(repoKey) {
    if (!repoKey) return Promise.resolve({ status: "none" });
    return request(
        `readme:${repoKey}`,
        endpoint({ repo: repoKey, resource: "readme" }),
        (data) => ({ content: typeof data.content === "string" ? data.content : "" }),
    );
}

export function fetchProjectTree(repoKey) {
    if (!repoKey) return Promise.resolve({ status: "none" });
    return request(
        `tree:${repoKey}`,
        endpoint({ repo: repoKey, resource: "tree" }),
        (data) => ({
            tree: Array.isArray(data.tree) ? data.tree : [],
            truncated: Boolean(data.truncated),
            branch: data.branch ?? "HEAD",
        }),
    );
}

export function fetchProjectFile(repoKey, path) {
    if (!repoKey || !path) return Promise.resolve({ status: "none" });
    return request(
        `file:${repoKey}:${path}`,
        endpoint({ repo: repoKey, resource: "file", path }),
        (data) => ({ content: typeof data.content === "string" ? data.content : "", path: data.path ?? path }),
    );
}
