/**
 * The right-hand section instrument: a scroll-scrubbed heading flow plus the
 * scroll ruler that replaces the native scrollbar.
 *
 * Driven from the single frame callback in main.js — no second RAF and no
 * IntersectionObserver. Geometry is cached on resize; each frame only
 * compares numbers and writes the handful of styles that changed.
 */

import { lenis } from "./lenis.js";
import { createHeadingFlow } from "./ruler/headingFlow.js";
import { createScrollRuler } from "./ruler/scrollRuler.js";
import { clamp01, railMap } from "./ruler/layout.js";

/**
 * The deck hijack owns the scroll while it is active, so the heading flow's
 * idle snap must not fight it.
 */
let snapSuppressed = false;
let headingSnapState = "idle";
const headingSnapListeners = new Set();

export function setSnapSuppressed(value) {
    snapSuppressed = Boolean(value);
}

/** Current heading-snap state, published after each heading-flow update. */
export function getHeadingSnapState() {
    return headingSnapState;
}

/** Subscribe to snap transitions. Returns an unsubscribe function. */
export function onHeadingSnapStateChange(listener) {
    headingSnapListeners.add(listener);
    return () => headingSnapListeners.delete(listener);
}

function publishHeadingSnapState(next) {
    if (next === headingSnapState) return;
    headingSnapState = next;
    for (const listener of headingSnapListeners) listener(next);
}

export function initSectionChrome() {
    const root = document.querySelector(".section-chrome");
    if (!root) {
        return { tick() {}, destroy() {}, setSnapSuppressed };
    }

    const flow = createHeadingFlow({
        root: root.querySelector('[data-slot="flow"]'),
        lenis,
        isSuppressed: () => snapSuppressed,
        onSnapStateChange: publishHeadingSnapState,
    });

    const ruler = createScrollRuler({
        root: root.querySelector('[data-slot="ruler"]'),
        lenis,
        onIntent: () => flow.rearm(),
    });

    let sections = [];
    let docH = 0;
    let vh = 0;
    let vw = 0;
    let lastTime = 0;

    function measure() {
        const next = [];
        for (const el of document.querySelectorAll("section")) {
            const h1 = el.querySelector("h1");
            if (!h1) continue;
            const label = h1.textContent.trim();
            if (!label) continue;
            const rect = el.getBoundingClientRect();
            next.push({
                id: el.id,
                label,
                anchor: rect.top + window.scrollY,
                bottom: rect.bottom + window.scrollY,
            });
        }
        sections = next;
        flow.setSections(sections);

        docH = document.documentElement.scrollHeight;
        vh = window.innerHeight;
        vw = window.innerWidth;
    }

    measure();

    const observer = new ResizeObserver(() => measure());
    observer.observe(document.body);
    window.addEventListener("resize", measure);
    window.addEventListener("load", measure);

    if (document.fonts?.ready) {
        document.fonts.ready
            .then(() => {
                flow.remeasure();
                measure();
            })
            .catch(() => {});
    }

    return {
        tick(time) {
            const now = time ?? performance.now() / 1000;
            const dt = lastTime ? Math.min(now - lastTime, 0.1) : 0.016;
            lastTime = now;

            const scrollY = window.scrollY;
            const maxScroll = Math.max(1, docH - vh);
            const progress = clamp01(scrollY / maxScroll);
            const map = railMap(vh, progress);

            const state = {
                scrollY,
                docH,
                vh,
                vw,
                progress,
                drift: map.drift,
                maxScroll,
                dt: dt || 0.016,
                now: performance.now(),
            };

            flow.update(state);
            ruler.update(state);
        },
        destroy() {
            observer.disconnect();
            window.removeEventListener("resize", measure);
            window.removeEventListener("load", measure);
            flow.destroy();
            ruler.destroy();
            publishHeadingSnapState("idle");
        },
        setSnapSuppressed,
    };
}
