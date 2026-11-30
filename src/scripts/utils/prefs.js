/**
 * Small shared helpers used by the newer sections.
 */

let motionQuery = null;
const motionListeners = new Set();

function ensureQuery() {
    if (!motionQuery && typeof window.matchMedia === "function") {
        motionQuery = window.matchMedia("(prefers-reduced-motion: reduce)");
        const onChange = (event) => {
            motionListeners.forEach((listener) => listener(event.matches));
        };
        if (motionQuery.addEventListener) {
            motionQuery.addEventListener("change", onChange);
        } else if (motionQuery.addListener) {
            motionQuery.addListener(onChange);
        }
    }
}

/** True when the visitor prefers reduced motion. */
export function prefersReducedMotion() {
    ensureQuery();
    return Boolean(motionQuery?.matches);
}

/** Subscribe to reduced-motion changes; returns an unsubscribe function. */
export function onMotionPreferenceChange(listener) {
    ensureQuery();
    motionListeners.add(listener);
    return () => motionListeners.delete(listener);
}

/** True on devices with a precise pointer (mouse/trackpad). */
export function hasFinePointer() {
    ensurePointerQuery();
    return Boolean(pointerQuery?.matches);
}

let pointerQuery = null;
function ensurePointerQuery() {
    if (!pointerQuery && typeof window.matchMedia === "function") {
        pointerQuery = window.matchMedia("(pointer: fine)");
    }
}

/** Normalized wheel delta in pixel-ish units across deltaMode variants. */
export function normalizeWheelDelta(event) {
    let delta = event.deltaY ?? 0;
    if (event.deltaMode === 1) delta *= 16; // lines -> pixels
    else if (event.deltaMode === 2) delta *= window.innerHeight || 800; // pages
    return delta;
}

/** Fetch JSON with consistent error shape; returns { ok, status, data }. */
export async function fetchJson(url, options = {}) {
    try {
        const response = await fetch(url, options);
        let data = null;
        try {
            data = await response.json();
        } catch {
            data = null;
        }
        return { ok: response.ok, status: response.status, data };
    } catch {
        return { ok: false, status: 0, data: null };
    }
}

/** Escape a string for safe interpolation into innerHTML templates. */
export function escapeHtml(value) {
    return String(value ?? "")
        .replaceAll("&", "&amp;")
        .replaceAll("<", "&lt;")
        .replaceAll(">", "&gt;")
        .replaceAll('"', "&quot;")
        .replaceAll("'", "&#39;");
}
