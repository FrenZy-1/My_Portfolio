import Lenis from "lenis";
import Snap from "lenis/snap";
import "lenis/dist/lenis.css";

// The single frame callback in main.js drives Lenis via lenis.raf(time).
const lenis = new Lenis({ lerp: 0.1, autoRaf: false });

const snap = new Snap(lenis, { type: "mandatory", lerp: 0.08, debounce: 200 });

function initSnap() {
    snap.addElements(document.querySelectorAll("section"), {
        align: "center",
    });
}

export { lenis, snap, initSnap };
