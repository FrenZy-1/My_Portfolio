/**
 * Horizontal card deck for the Projects section.
 *
 * Cards occupy three visible slots: left, center (foreground) and right.
 * Scrolling down slides the center card to the left and the right card into
 * center; scrolling up reverses it. Off-stage cards are simply translated
 * away — nothing is faded, so the cards stay fully opaque.
 *
 * All cards share a single GSAP tween per position change. The deck owns that
 * tween and its touch listeners so the section can clean up on teardown.
 */

import gsap from "gsap";
import { prefersReducedMotion } from "../utils/prefs.js";

const BASE = {
    yPercent: -50,
    transformPerspective: 1000,
    transformOrigin: "50% 50%",
};

/** Slot for a card at `k = cardIndex - currentIndex`. */
function slotFor(k) {
    if (k < -1) return { xPercent: -220, scale: 0.68, rotationY: 12, z: -280, zIndex: 0 };
    if (k > 1) return { xPercent: 120, scale: 0.68, rotationY: -12, z: -280, zIndex: 0 };

    if (k === -1) return { xPercent: -135, scale: 0.8, rotationY: 12, z: -140, zIndex: 10 };
    if (k === 1) return { xPercent: 35, scale: 0.8, rotationY: -12, z: -140, zIndex: 10 };
    return { xPercent: -50, scale: 1.08, rotationY: 0, z: 0, zIndex: 20 };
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
        this.tween = null;
        this.destroyed = false;

        gsap.set(cards, BASE);
        this.applyPositions(false);

        this.onTouchStart = this.onTouchStart.bind(this);
        this.onTouchEnd = this.onTouchEnd.bind(this);
        container.addEventListener("touchstart", this.onTouchStart, { passive: true });
        container.addEventListener("touchend", this.onTouchEnd, { passive: true });
    }

    /** Position every card for the current index with one tween. */
    applyPositions(animated = true) {
        const index = this.currentIndex;

        this.cards.forEach((card, i) => {
            const k = i - index;
            const slot = slotFor(k);
            const visible = k >= -1 && k <= 1;

            card.style.zIndex = String(slot.zIndex);
            card.style.pointerEvents = visible ? "auto" : "none";
            card.setAttribute("aria-hidden", String(!visible));
            card.classList.toggle("is-background", k !== 0);
            card.tabIndex = k === 0 ? 0 : -1;
            card.setAttribute(
                "aria-label",
                `Open details for ${card.dataset.name || "project"}`,
            );
        });

        this.tween?.kill();
        this.tween = gsap.to(this.cards, {
            xPercent: (i) => slotFor(i - index).xPercent,
            scale: (i) => slotFor(i - index).scale,
            rotationY: (i) => slotFor(i - index).rotationY,
            z: (i) => slotFor(i - index).z,
            duration: animated && !prefersReducedMotion() ? 0.45 : 0,
            ease: "power2.out",
            overwrite: true,
        });

        this.onSettle?.(index);
    }

    /** @returns {boolean} whether the deck moved forward */
    next() {
        if (this.currentIndex >= this.cards.length - 1) return false;
        this.currentIndex += 1;
        this.applyPositions(true);
        return true;
    }

    /** @returns {boolean} whether the deck moved back */
    prev() {
        if (this.currentIndex <= 0) return false;
        this.currentIndex -= 1;
        this.applyPositions(true);
        return true;
    }

    /** Jump to a specific index (tree navigation). */
    goTo(index) {
        const target = Math.max(0, Math.min(index, this.cards.length - 1));
        if (target === this.currentIndex) return false;
        this.currentIndex = target;
        this.applyPositions(true);
        return true;
    }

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

        if (Math.abs(dy) < 48 || Math.abs(dy) < Math.abs(dx)) return;

        if (dy < 0) this.next();
        else this.prev();
    }

    destroy() {
        this.destroyed = true;
        this.tween?.kill();
        this.container.removeEventListener("touchstart", this.onTouchStart);
        this.container.removeEventListener("touchend", this.onTouchEnd);
    }
}
