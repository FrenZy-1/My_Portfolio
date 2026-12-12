import Lenis from "lenis";
import "lenis/dist/lenis.css";

// The single frame callback in main.js drives Lenis via lenis.raf(time).
// There is no mandatory snap: the page scrolls freely and the heading flow
// resolves a half-finished peel once the scroll comes to rest.
const lenis = new Lenis({ lerp: 0.1, autoRaf: false });

export { lenis };
