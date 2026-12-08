/**
 * Scripted scroll travel.
 *
 * Site navigation and the ruler's jumps move the page programmatically, and
 * their path can cross the projects section. The card deck must not seize
 * such a travel: engaging stops Lenis and would strand the visitor half
 * way to the requested target instead of landing there.
 *
 * This module publishes when a scripted travel is in flight so the deck can
 * wait for it to land.
 */

/** @type {Set<number>} */
const active = new Set();
const listeners = new Set();
let nextId = 1;

/** Whether a scripted scroll is currently travelling. */
export function isTraveling() {
    return active.size > 0;
}

/** Subscribe to travel state changes. Returns an unsubscribe function. */
export function onTravelChange(listener) {
    listeners.add(listener);
    return () => listeners.delete(listener);
}

function publish() {
    const traveling = isTraveling();
    for (const listener of listeners) listener(traveling);
}

export function beginTravel() {
    const id = nextId++;
    active.add(id);
    publish();
    return id;
}

export function endTravel(id) {
    if (!active.delete(id)) return;
    publish();
}

/**
 * Run a programmatic scroll and mark the page as travelling until it lands.
 *
 * Lenis only calls `onComplete` when the animation runs all the way to its
 * end, so a safety timer releases the lock when a later travel replaces this
 * one (a second ruler jump, a nav click during a jump).
 */
export function travelTo(lenis, target, options = {}) {
    const id = beginTravel();

    let finished = false;
    let timer = 0;
    const duration = typeof options.duration === "number" ? options.duration : 1;

    const finish = () => {
        if (finished) return;
        finished = true;
        window.clearTimeout(timer);
        endTravel(id);
        options.onComplete?.(lenis);
    };

    // The safety timer is armed before the scroll starts: a reduced-motion
    // scroll can complete synchronously, and the lock must still be lifted.
    timer = window.setTimeout(finish, duration * 1000 + 300);

    lenis.scrollTo(target, { ...options, onComplete: finish });

    return finish;
}
