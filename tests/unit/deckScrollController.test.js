import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { lenis } from "../../src/scripts/lenis.js";
import { DeckScrollController } from "../../src/scripts/projects/projectsSection.js";

function setup(initialState = "unresolved", initialEnabled = true) {
    let snapState = initialState;
    let enabled = initialEnabled;
    let snapListener = null;
    let rect = { top: 0, bottom: 899 };

    const section = document.createElement("section");
    section.getBoundingClientRect = () => rect;

    const deck = {
        hasNext: vi.fn(() => true),
        hasPrev: vi.fn(() => false),
    };
    const onNext = vi.fn();
    const onPrev = vi.fn();
    const onEngage = vi.fn();
    const onRelease = vi.fn();

    const controller = new DeckScrollController({
        section,
        deck,
        onNext,
        onPrev,
        onEngage,
        onRelease,
        getSnapState: () => snapState,
        isEnabled: () => enabled,
        onSnapStateChange: (listener) => {
            snapListener = listener;
            return () => {
                snapListener = null;
            };
        },
    });

    return {
        controller,
        deck,
        onNext,
        onEngage,
        setRect(next) {
            rect = next;
        },
        setSnapState(next) {
            snapState = next;
            snapListener?.(next);
        },
        setEnabled(next) {
            enabled = next;
        },
    };
}

describe("DeckScrollController snap handshake", () => {
    beforeEach(() => {
        Object.defineProperty(window, "innerHeight", {
            configurable: true,
            value: 899,
        });
        vi.spyOn(lenis, "stop").mockImplementation(() => {});
        vi.spyOn(lenis, "start").mockImplementation(() => {});
    });

    afterEach(() => {
        document.body.innerHTML = "";
    });

    it("keeps native input and Lenis free until the snap is idle", () => {
        const { controller, onNext, onEngage, setSnapState } = setup();
        controller.tick();

        expect(controller.waitingForSnap).toBe(true);
        expect(controller.active).toBe(false);
        expect(lenis.stop).not.toHaveBeenCalled();
        expect(onEngage).not.toHaveBeenCalled();

        const event = {
            ctrlKey: false,
            deltaY: 100,
            deltaMode: 0,
            preventDefault: vi.fn(),
        };
        controller.onWheel(event);
        expect(event.preventDefault).not.toHaveBeenCalled();
        expect(onNext).not.toHaveBeenCalled();

        setSnapState("animating");
        controller.tick();
        expect(controller.active).toBe(false);

        setSnapState("idle");
        controller.tick();
        expect(controller.waitingForSnap).toBe(false);
        expect(controller.active).toBe(true);
        expect(lenis.stop).toHaveBeenCalledOnce();
        expect(onEngage).toHaveBeenCalledOnce();

        controller.destroy();
    });

    it("cancels a pending engagement when the section stops covering", () => {
        const { controller, setRect, setSnapState } = setup();
        controller.tick();
        expect(controller.waitingForSnap).toBe(true);

        setRect({ top: 300, bottom: 1_199 });
        controller.onScroll();
        controller.tick();
        expect(controller.waitingForSnap).toBe(false);
        expect(controller.active).toBe(false);

        setSnapState("idle");
        controller.tick();
        expect(controller.active).toBe(false);
        expect(lenis.stop).not.toHaveBeenCalled();

        controller.destroy();
    });

    it("does not engage or consume wheel and keyboard input for design", () => {
        const { controller, onNext } = setup("idle", false);
        controller.tick();

        expect(controller.active).toBe(false);
        expect(controller.waitingForSnap).toBe(false);
        expect(lenis.stop).not.toHaveBeenCalled();

        const wheel = {
            ctrlKey: false,
            deltaY: 100,
            deltaMode: 0,
            preventDefault: vi.fn(),
        };
        controller.onWheel(wheel);
        expect(wheel.preventDefault).not.toHaveBeenCalled();

        const keydown = {
            key: "ArrowDown",
            target: document.body,
            preventDefault: vi.fn(),
        };
        controller.onKeydown(keydown);
        expect(keydown.preventDefault).not.toHaveBeenCalled();
        expect(onNext).not.toHaveBeenCalled();

        controller.destroy();
    });

    it("does not rearm after leaving and re-entering with design active", () => {
        const { controller, setRect, setEnabled } = setup("idle", false);
        controller.tick();

        setRect({ top: 300, bottom: 1_199 });
        controller.onScroll();
        controller.tick();
        setRect({ top: 0, bottom: 899 });
        controller.onScroll();
        controller.tick();

        expect(controller.active).toBe(false);
        expect(lenis.stop).not.toHaveBeenCalled();

        setEnabled(true);
        controller.onScroll();
        controller.tick();
        expect(controller.active).toBe(true);
        expect(lenis.stop).toHaveBeenCalledOnce();

        controller.destroy();
    });
});
