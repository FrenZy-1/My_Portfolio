import Lenis from "lenis";
import Snap from "lenis/snap";
import "lenis/dist/lenis.css";

const lenis = new Lenis({ lerp: 0.1, autoRaf: true });

const snap = new Snap(lenis, { type: "mandatory", lerp: 0.08, debounce: 200 });

function initSnap() {
    // "start" keeps every section header pinned to the viewport top at the
    // snap point. For sections that fit the viewport this is identical to
    // "center" (min-h-screen), but for taller sections (e.g. Projects with
    // the deck) "center" would push the header above the viewport and clip
    // it — exactly the gap/cut-off bug this fixes.
    snap.addElements(document.querySelectorAll("section"), {
        align: "start",
    });
}

export { lenis, snap, initSnap };
