/**
 * Side-by-side card deck for the Projects section.
 *
 * The focused card sits front and centre; its neighbours peek out from
 * behind the left and right edges, scaled down, dimmed and rotated into
 * the depth (coverflow style). Scrolling down shifts the whole row one
 * card to the left — the next card slides into the foreground while the
 * previous one recedes behind it. Scrolling up mirrors it. Tree
 * navigation tweens the row quickly to the chosen project.
 *
 * Stacking is explicit: every slot carries a z-index, so the focused card
 * always paints on top (the previous all-stacked layout let semi-transparent
 * later siblings bleed through the focused card).
 *
 * The focused card owns a pointer tilt: moving the cursor across it tilts
 * the card in 3D and sweeps a glare highlight through CSS custom
 * properties. Tilt is only attached on hover-capable pointers and is
 * skipped entirely under prefers-reduced-motion.
 *
 * The deck owns only its own GSAP tweens; it exposes destroy() so the
 * section can clean up on hot reload / teardown.
 */

import gsap from "gsap";
import { prefersReducedMotion } from "../utils/prefs.js";

const BASE = {
    xPercent: -50,
    yPercent: -50,
    transformPerspective: 1400,
    transformOrigin: "50% 50%",
};

const TILT_MAX = 9; // degrees
const SWIPE_MIN = 48; // px

/**
 * Peek geometry per slot distance from focus. Offsets are expressed in
 * xPercent (fractions of the card's own width) so the layout is responsive
 * without measuring pixels; side = sign(k) flips them left/right.
 */
const PEEK_STEPS = {
    1: { xPercent: 54, y: 16, z: -200, rotationX: 4, rotationY: 14, scale: 0.86, opacity: 0.55, zIndex: 20 },
    2: { xPercent: 92, y: 30, z: -360, rotationX: 8, rotationY: 22, scale: 0.78, opacity: 0.22, zIndex: 10 },
};

function slotFor(k) {
    if (k === 0) {
        return { ...BASE, x: 0, y: 0, z: 0, rotationX: 0, rotationY: 0, scale: 1, opacity: 1, zIndex: 30 };
    }

    const side = Math.sign(k);
    const dist = Math.abs(k);
    const step = PEEK_STEPS[Math.min(dist, 2)];

    if (dist >= 3) {
        // Further cards hide behind the second neighbour, already invisible.
        return {
            ...BASE,
            xPercent: BASE.xPercent + side * PEEK_STEPS[2].xPercent,
            y: PEEK_STEPS[2].y,
            z: PEEK_STEPS[2].z,
            rotationX: PEEK_STEPS[2].rotationX,
            rotationY: -side * PEEK_STEPS[2].rotationY,
            scale: PEEK_STEPS[2].scale,
            opacity: 0,
            zIndex: 0,
        };
    }

    return {
        ...BASE,
        xPercent: BASE.xPercent + side * step.xPercent,
        y: step.y,
        z: step.z,
        rotationX: step.rotationX,
        rotationY: -side * step.rotationY,
        scale: step.scale,
        opacity: step.opacity,
        zIndex: step.zIndex,
    };
}

export class ProjectDeck {
    /**
     * @param {HTMLElement} container Stacking context (#projCards).
     * @param {HTMLElement[]} cards     Card elements in project order.
     * @param {{ onSettle?: (index: number) => void }} callbacks
     */
    constructor(container, cards, { onSettle } = {}) {
        this.container = container;
        this.cards = cards;
        this.currentIndex = 0;
        this.onSettle = onSettle;
        this.tweens = [];
        this.destroyed = false;

        // Pointer tilt is a desktop enhancement: hover-capable fine pointers
        // only, never under reduced motion.
        this.tiltEnabled =
            !prefersReducedMotion() &&
            window.matchMedia("(hover: hover) and (pointer: fine)").matches;

        this.applyPositions(false);

        if (this.tiltEnabled) {
            this.attachTilt();
        }

        this.onTouchStart = this.onTouchStart.bind(this);
        this.onTouchEnd = this.onTouchEnd.bind(this);
        container.addEventListener("touchstart", this.onTouchStart, { passive: true });
        container.addEventListener("touchend", this.onTouchEnd, { passive: true });
    }

    /* ------------------------------------------------------------------ */

    killTweens() {
        this.tweens.forEach((tween) => tween.kill());
        this.tweens = [];
    }

    duration(base) {
        return prefersReducedMotion() ? 0 : base;
    }

    animate(card, target, speed) {
        if (prefersReducedMotion() || speed === 0) {
            gsap.set(card, target);
            return;
        }
        this.tweens.push(gsap.to(card, { ...target, duration: speed, ease: "power2.out", overwrite: "auto" }));
    }

    /** Position every card for the current index. */
    applyPositions(animated = true, speed = 0.55) {
        this.currentIndex = Math.max(0, Math.min(this.currentIndex, this.cards.length - 1));

        this.cards.forEach((card, i) => {
            const target = slotFor(i - this.currentIndex);

            // z-index switches instantly so stacking is correct throughout
            // the transition (opacity alone caused the bleed-through look).
            const z = target.zIndex;
            if (prefersReducedMotion() || !animated) {
                gsap.set(card, { ...target, zIndex: z });
            } else {
                this.animate(card, target, speed);
                gsap.set(card, { zIndex: z });
            }

            const focused = i === this.currentIndex;
            const visible = Math.abs(i - this.currentIndex) < 3;
            card.classList.toggle("is-focused", focused);
            card.style.pointerEvents = visible ? "auto" : "none";
            card.setAttribute("aria-hidden", visible ? "false" : "true");
        });

        this.onSettle?.(this.currentIndex);
    }

    /* ------------------------------------------------------------------ */
    /* Pointer tilt + glare (focused card only)                            */
    /* ------------------------------------------------------------------ */

    attachTilt() {
        const handlers = new Map();

        this.cards.forEach((card) => {
            const state = {
                rotX: gsap.quickTo(card, "rotationX", { duration: 0.4, ease: "power2.out", overwrite: "auto" }),
                rotY: gsap.quickTo(card, "rotationY", { duration: 0.4, ease: "power2.out", overwrite: "auto" }),
                onMove: (event) => this.onTiltMove(card, state, event),
                onLeave: () => this.onTiltLeave(card, state),
            };

            card.addEventListener("pointermove", state.onMove);
            card.addEventListener("pointerleave", state.onLeave);
            handlers.set(card, state);
        });

        this.tiltHandlers = handlers;
    }

    onTiltMove(card, state, event) {
        if (this.destroyed || card.dataset.projectIndex !== String(this.currentIndex)) return;

        const rect = card.getBoundingClientRect();
        if (rect.width === 0 || rect.height === 0) return;

        const px = (event.clientX - rect.left) / rect.width;
        const py = (event.clientY - rect.top) / rect.height;

        // Glare follows the cursor through CSS custom properties.
        card.style.setProperty("--glare-x", `${px * 100}%`);
        card.style.setProperty("--glare-y", `${py * 100}%`);

        // Tilt toward the cursor: the corner under the pointer lifts toward
        // the viewer, so the glare hotspot reads as a light source hitting
        // the raised surface.
        state.rotX((py - 0.5) * 2 * TILT_MAX);
        state.rotY((0.5 - px) * 2 * TILT_MAX);
    }

    onTiltLeave(card, state) {
        if (this.destroyed) return;
        state.rotX(0);
        state.rotY(0);
        card.style.setProperty("--glare-x", "50%");
        card.style.setProperty("--glare-y", "35%");
    }

    detachTilt() {
        if (!this.tiltHandlers) return;
        this.tiltHandlers.forEach((state, card) => {
            card.removeEventListener("pointermove", state.onMove);
            card.removeEventListener("pointerleave", state.onLeave);
        });
        this.tiltHandlers = null;
    }

    /* ------------------------------------------------------------------ */

    /** @returns {boolean} whether the deck moved forward */
    next() {
        if (this.currentIndex >= this.cards.length - 1) return false;
        this.currentIndex += 1;
        this.applyPositions(true, 0.55);
        return true;
    }

    /** @returns {boolean} whether the deck moved back */
    prev() {
        if (this.currentIndex <= 0) return false;
        this.currentIndex -= 1;
        this.applyPositions(true, 0.55);
        return true;
    }

    /** Jump to a specific index (tree navigation — faster than stepping). */
    goTo(index) {
        const target = Math.max(0, Math.min(index, this.cards.length - 1));
        if (target === this.currentIndex) return false;

        this.currentIndex = target;
        this.applyPositions(true, 0.38);
        return true;
    }

    /** @returns {boolean} true if the deck has more projects after the current one */
    hasNext() {
        return this.currentIndex < this.cards.length - 1;
    }

    hasPrev() {
        return this.currentIndex > 0;
    }

    /* ------------------------------------------------------------------ */

    onTouchStart(event) {
        if (this.destroyed) return;
        const touch = event.touches?.[0];
        if (!touch) return;
        this.touchStart = { x: touch.clientX, y: touch.clientY };
    }

    onTouchEnd(event) {
        if (this.destroyed || !this.touchStart) return;
        const touch = event.changedTouches?.[0];
        if (!touch) return;

        const dx = touch.clientX - this.touchStart.x;
        const dy = touch.clientY - this.touchStart.y;
        this.touchStart = null;

        if (Math.max(Math.abs(dx), Math.abs(dy)) < SWIPE_MIN) return;

        // The row reads horizontally, so horizontal swipes lead; vertical
        // swipes keep working since page scroll is locked while engaged.
        if (Math.abs(dx) >= Math.abs(dy)) {
            if (dx < 0) this.next();
            else this.prev();
        } else {
            if (dy < 0) this.next();
            else this.prev();
        }
    }

    /* ------------------------------------------------------------------ */

    destroy() {
        this.destroyed = true;
        this.killTweens();
        this.detachTilt();
        this.container.removeEventListener("touchstart", this.onTouchStart);
        this.container.removeEventListener("touchend", this.onTouchEnd);
    }
}
