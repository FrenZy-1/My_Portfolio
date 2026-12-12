/**
 * The scroll ruler — the page's scrollbar.
 *
 * Ported from the reference implementation
 * (storytold/artcraft-services → src/components/ruler/scroll-ruler.tsx).
 *
 * The tick track is 1:1 with the document (tick p% sits at p% of the page)
 * and translates with the scroll. The needle travels the viewport like a
 * scrollbar thumb — at progress p it sits p of the way down AND points
 * exactly at the tick labelled p, because the track carries a small
 * scroll-dependent offset that reconciles the two mappings. Ticks, needle
 * and click targets therefore always agree.
 *
 * The native scrollbar is hidden: this rail replaces it.
 */

import { EDGE_PAD, JUMP_DUR, clamp01, easeOutExpo, railMap } from "./layout.js";
import { travelTo } from "../scrollTravel.js";

/** Spacing of the minor ticks, in percent of the document. Must divide 25 so
 * the major labels land on 0/25/50/75/100 rather than skipping quarters. */
const MINOR_PCT = 2.5;
/** Spacing of the labelled major ticks, in percent of the document. */
const MAJOR_PCT = 25;

export function createScrollRuler({ root, lenis, onIntent }) {
    if (!root) {
        return { update() {}, destroy() {} };
    }

    const windowEl = root.querySelector('[data-slot="ruler-window"]');
    const track = root.querySelector('[data-slot="ruler-track"]');
    const needle = root.querySelector('[data-slot="ruler-needle"]');

    let docH = 0;
    let dragging = false;
    let lastTrack = "";
    let lastNeedle = "";

    function buildTicks(height) {
        track.textContent = "";
        const frag = document.createDocumentFragment();

        for (let p = 0; p <= 100; p += MINOR_PCT) {
            const row = document.createElement("div");
            const major = p % MAJOR_PCT === 0;
            row.className = major
                ? "section-ruler__tick is-major"
                : "section-ruler__tick";
            row.style.top = `${((p / 100) * height).toFixed(2)}px`;

            if (major) {
                const label = document.createElement("span");
                label.textContent = String(p);
                row.appendChild(label);
            }
            const line = document.createElement("i");
            row.appendChild(line);

            frag.appendChild(row);
        }

        track.appendChild(frag);
        track.style.height = `${height}px`;
        lastTrack = "";
    }

    function progressAt(clientY) {
        const rect = windowEl.getBoundingClientRect();
        if (!rect.height) return 0;
        return clamp01((clientY - rect.top) / rect.height);
    }

    function jumpTo(clientY) {
        const p = progressAt(clientY);
        const target = p * Math.max(1, docH - window.innerHeight);
        // The ruler is the page's scrollbar, so it has to work even while
        // the card deck owns the scroll: the deck is released first, then
        // the jump runs as a normal scripted travel.
        window.dispatchEvent(new CustomEvent("portfolio:jump"));
        travelTo(lenis, target, {
            duration: JUMP_DUR,
            easing: easeOutExpo,
        });
    }

    const onPointerDown = (event) => {
        if (event.button !== 0) return;
        dragging = true;
        root.setPointerCapture?.(event.pointerId);
        jumpTo(event.clientY);
        event.preventDefault();
    };

    const onPointerMove = (event) => {
        if (!dragging) return;
        jumpTo(event.clientY);
    };

    const onPointerUp = (event) => {
        if (!dragging) return;
        dragging = false;
        root.releasePointerCapture?.(event.pointerId);
    };

    const onWheel = () => onIntent?.();

    root.addEventListener("pointerdown", onPointerDown);
    root.addEventListener("pointermove", onPointerMove);
    root.addEventListener("pointerup", onPointerUp);
    root.addEventListener("pointercancel", onPointerUp);
    root.addEventListener("wheel", onWheel, { passive: true });

    return {
        update(state) {
            const { scrollY, docH: height, vh, progress } = state;

            if (height !== docH) {
                docH = height;
                buildTicks(docH);
            }

            const map = railMap(vh, progress);

            const trackTransform = `translate3d(0, ${(-scrollY + map.drift).toFixed(
                2,
            )}px, 0)`;
            if (trackTransform !== lastTrack) {
                lastTrack = trackTransform;
                track.style.transform = trackTransform;
            }

            const needleTransform = `translate3d(0, ${(
                progress * map.span
            ).toFixed(2)}px, 0)`;
            if (needleTransform !== lastNeedle) {
                lastNeedle = needleTransform;
                needle.style.transform = needleTransform;
            }
        },
        destroy() {
            root.removeEventListener("pointerdown", onPointerDown);
            root.removeEventListener("pointermove", onPointerMove);
            root.removeEventListener("pointerup", onPointerUp);
            root.removeEventListener("pointercancel", onPointerUp);
            root.removeEventListener("wheel", onWheel);
        },
    };
}
