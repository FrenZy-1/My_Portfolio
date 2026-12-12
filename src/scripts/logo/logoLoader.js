import gsap from "gsap";

import { lenis } from "../lenis.js";
import { prefersReducedMotion } from "../utils/prefs.js";
import { RING_CELLS, TAIL_CELLS } from "./logoGeometry.js";

const MIN_RING_MS = 1_200;
const MAX_WAIT_MS = 8_000;

/** Pure transition table for the one-shot loader. */
export function nextLoaderState(state, event) {
    if (state === "done") return "done";
    if (state === "loading" && event === "ready") return "completing";
    if (state === "completing" && event === "tail-complete") return "falling";
    if (state === "falling" && event === "impact") return "releasing";
    if (event === "done") return "done";
    return state;
}

function waitForAssets() {
    const loaded =
        document.readyState === "complete"
            ? Promise.resolve()
            : new Promise((resolve) =>
                  window.addEventListener("load", resolve, { once: true }),
              );
    const fonts = document.fonts?.ready ?? Promise.resolve();
    return Promise.all([loaded, fonts]);
}

export function initPageLoader({
    root = document.getElementById("pageLoader"),
    ready = waitForAssets(),
} = {}) {
    let resolveDone;
    const done = new Promise((resolve) => {
        resolveDone = resolve;
    });

    if (!root) {
        resolveDone();
        return { done, isDone: () => true, destroy() {} };
    }

    const mark = root.querySelector('[data-slot="loader-logo"]');
    const sheet = root.querySelector(".page-loader__sheet");
    let state = "loading";
    let released = false;
    let ring = null;
    let transition = null;

    root.dataset.state = state;
    lenis.stop();

    function makeCell({ row, col, kind }) {
        const el = document.createElement("i");
        el.className = "page-loader__cell";
        el.style.gridRow = String(row + 1);
        el.style.gridColumn = String(col + 1);
        el.dataset.kind = kind;
        mark.appendChild(el);
        return el;
    }

    const ringCells = RING_CELLS.map(makeCell);
    const tailCells = TAIL_CELLS.map(makeCell);
    const allCells = [...ringCells, ...tailCells];

    function setState(next) {
        if (next === state) return;
        state = next;
        root.dataset.state = next;
    }

    function advance(event) {
        setState(nextLoaderState(state, event));
    }

    function finish() {
        if (released) return;
        released = true;
        ring?.kill();
        transition?.kill();
        root.remove();
        lenis.start();
        setState("done");
        resolveDone();
    }

    if (prefersReducedMotion()) {
        gsap.set(allCells, { opacity: 1 });
        ready.then(finish, finish);
        return {
            done,
            isDone: () => released,
            destroy() {
                if (!released) finish();
            },
        };
    }

    ring = gsap.timeline({ repeat: -1, repeatDelay: 0.2 });
    ring.set(allCells, { opacity: 0 });
    ring.to(ringCells, {
        opacity: 1,
        duration: 0.18,
        stagger: 0.065,
        ease: "none",
    });

    const settled = Promise.race([
        Promise.all([
            ready,
            new Promise((resolve) => setTimeout(resolve, MIN_RING_MS)),
        ]),
        new Promise((resolve) => setTimeout(resolve, MAX_WAIT_MS)),
    ]);

    settled.then(() => {
        if (released) return;
        ring.pause();
        gsap.set(ringCells, { opacity: 1 });
        root.style.pointerEvents = "none";
        advance("ready");

        transition = gsap
            .timeline()
            .to(tailCells, {
                opacity: 1,
                duration: 0.2,
                stagger: 0.08,
                ease: "none",
            })
            .add(() => advance("tail-complete"))
            .to(
                mark,
                {
                    y: () =>
                        window.innerHeight / 2 + mark.offsetHeight / 2 + 8,
                    rotation: 14,
                    duration: 0.85,
                    ease: "power2.in",
                    onComplete: () => advance("impact"),
                },
                ">",
            )
            .to(
                sheet,
                {
                    y: () => window.innerHeight + 80,
                    duration: 0.7,
                    ease: "power3.in",
                },
                "<",
            )
            .to(
                allCells,
                {
                    x: (index) => (index % 2 ? 1 : -1) * (30 + (index % 6) * 12),
                    y: (index) => -20 - (index % 5) * 18,
                    rotation: (index) => (index % 2 ? 1 : -1) * (30 + index * 7),
                    opacity: 0,
                    duration: 0.7,
                    ease: "power2.in",
                    stagger: { each: 0.012, from: "random" },
                },
                "<",
            )
            .add(finish);
    });

    return {
        done,
        isDone: () => released,
        destroy() {
            if (!released) finish();
        },
    };
}
