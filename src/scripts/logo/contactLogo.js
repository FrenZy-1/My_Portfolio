import gsap from "gsap";

import { prefersReducedMotion } from "../utils/prefs.js";
import { RING_CELLS, TAIL_CELLS } from "./logoGeometry.js";

/** Contact animation only loops formation; it never falls or breaks apart. */
export function nextContactLogoState(state, event) {
    if (state === "building" && event === "ring-complete") return "tail";
    if (state === "tail" && event === "tail-complete") return "complete";
    if (state === "complete" && event === "loop") return "building";
    return state;
}

export function initContactLogo(root = document.querySelector('[data-slot="contact-logo"]')) {
    if (!root) return { destroy() {} };

    let state = "building";
    root.dataset.state = state;

    function makeCell({ row, col, kind }) {
        const el = document.createElement("span");
        el.className = "contact-logo__cell";
        el.style.gridRow = String(row + 1);
        el.style.gridColumn = String(col + 1);
        el.dataset.kind = kind;
        root.appendChild(el);
        return el;
    }

    const ring = RING_CELLS.map(makeCell);
    const tail = TAIL_CELLS.map(makeCell);
    const all = [...ring, ...tail];

    function advance(event) {
        const next = nextContactLogoState(state, event);
        if (next === state) return;
        state = next;
        root.dataset.state = next;
    }

    if (prefersReducedMotion()) {
        gsap.set(all, { opacity: 1 });
        advance("ring-complete");
        advance("tail-complete");
        return { destroy() {} };
    }

    const timeline = gsap.timeline({ repeat: -1, repeatDelay: 0.65 });
    timeline
        .set(all, { opacity: 0, x: 0, y: 0, rotation: 0 })
        .to(ring, {
            opacity: 1,
            duration: 0.18,
            stagger: 0.065,
            ease: "none",
            onComplete: () => advance("ring-complete"),
        })
        .to(tail, {
            opacity: 1,
            duration: 0.2,
            stagger: 0.08,
            ease: "none",
            onComplete: () => advance("tail-complete"),
        })
        .to({}, { duration: 1.1 });
    timeline.eventCallback("onRepeat", () => advance("loop"));

    return {
        destroy() {
            timeline.kill();
        },
    };
}
