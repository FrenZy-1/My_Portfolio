/**
 * Stacked card deck for the Projects section.
 *
 * All cards are absolutely stacked in the same spot (echoing the tilted
 * 3D card aesthetic from the original design). Scrolling down sends the top
 * card flying toward the top-left; scrolling up brings it back into the deck.
 * Tree navigation tweens the whole deck to the chosen project quickly.
 *
 * The deck owns only its own GSAP tweens; it exposes destroy() so the section
 * can clean up on hot reload / teardown.
 */

import gsap from "gsap";
import { prefersReducedMotion } from "../utils/prefs.js";

const BASE = {
    xPercent: -50,
    yPercent: -50,
    transformPerspective: 1400,
    transformOrigin: "50% 50%",
};

// Offsets for cards still in the deck, k = cardIndex - currentIndex.
function slotFor(k) {
    if (k < 0) {
        // Flown away: off toward the top-left.
        return {
            ...BASE,
            xPercent: -150,
            yPercent: -170,
            rotationX: 22,
            rotationY: 48,
            scale: 0.7,
            opacity: 0,
        };
    }

    const step = {
        x: -28 * k,
        y: 30 * k,
        z: -70 * k,
        rotationX: 6,
        rotationY: 10,
        scale: 1 - 0.035 * k,
        opacity: 1 - 0.15 * k,
    };

    if (k > 3) {
        // Only four cards stay visible; the rest hide behind the last.
        return { ...BASE, ...step, x: -28 * 4, y: 30 * 4, z: -70 * 4, opacity: 0 };
    }

    return { ...BASE, ...step };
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

        this.applyPositions(false);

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
        this.cards.forEach((card, i) => {
            const target = slotFor(i - this.currentIndex);
            if (animated) {
                this.animate(card, target, speed);
            } else {
                gsap.set(card, target);
            }

            const inDeck = i >= this.currentIndex;
            card.style.pointerEvents = inDeck ? "auto" : "none";
            card.setAttribute("aria-hidden", inDeck ? "false" : "true");
        });

        this.currentIndex = Math.max(0, Math.min(this.currentIndex, this.cards.length - 1));
        this.onSettle?.(this.currentIndex);
    }

    /* ------------------------------------------------------------------ */

    /** @returns {boolean} whether the deck moved forward */
    next() {
        if (this.currentIndex >= this.cards.length - 1) return false;
        const leaving = this.cards[this.currentIndex];
        this.currentIndex += 1;

        this.animate(leaving, slotFor(-1), 0.6);
        const incoming = slotFor(0);
        if (prefersReducedMotion()) {
            gsap.set(this.cards[this.currentIndex], incoming);
        } else {
            this.tweens.push(
                gsap.fromTo(
                    this.cards[this.currentIndex],
                    { ...BASE, x: -28 * 1, y: 30 * 1, z: -70 * 1, rotationX: 6, rotationY: 10, scale: 0.965, opacity: 0.85 },
                    { ...incoming, duration: 0.6, ease: "power3.out", overwrite: "auto" },
                ),
            );
        }

        // Rest of the stack shifts forward one step.
        for (let i = this.currentIndex + 1; i < this.cards.length; ++i) {
            this.animate(this.cards[i], slotFor(i - this.currentIndex), 0.55);
        }

        this.onSettle?.(this.currentIndex);
        return true;
    }

    /** @returns {boolean} whether the deck moved back */
    prev() {
        if (this.currentIndex <= 0) return false;
        this.currentIndex -= 1;

        const returning = this.cards[this.currentIndex];
        this.animate(returning, slotFor(0), 0.6);

        // Cards that had flown past the new index come back into the stack.
        for (let i = this.currentIndex + 1; i < this.cards.length; ++i) {
            const target = slotFor(i - this.currentIndex);
            this.animate(this.cards[i], target, 0.55);
        }

        this.onSettle?.(this.currentIndex);
        return true;
    }

    /** Jump to a specific index (tree navigation — faster than stepping). */
    goTo(index) {
        const target = Math.max(0, Math.min(index, this.cards.length - 1));
        if (target === this.currentIndex) return false;

        const movingBackward = target < this.currentIndex;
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

        if (Math.abs(dy) < 48 || Math.abs(dy) < Math.abs(dx)) return;

        if (dy < 0) {
            this.next();
        } else {
            this.prev();
        }
    }

    /* ------------------------------------------------------------------ */

    destroy() {
        this.destroyed = true;
        this.killTweens();
        this.container.removeEventListener("touchstart", this.onTouchStart);
        this.container.removeEventListener("touchend", this.onTouchEnd);
    }
}
