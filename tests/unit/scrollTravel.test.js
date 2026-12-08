import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import {
    beginTravel,
    endTravel,
    isTraveling,
    onTravelChange,
    travelTo,
} from "../../src/scripts/scrollTravel.js";

describe("scrollTravel", () => {
    beforeEach(() => {
        vi.useFakeTimers();
    });

    afterEach(() => {
        vi.useRealTimers();
    });

    it("marks the page as travelling until the scroll lands", () => {
        const lenis = { scrollTo: vi.fn() };
        const states = [];
        const unsubscribe = onTravelChange((state) => states.push(state));

        expect(isTraveling()).toBe(false);

        travelTo(lenis, 0, { duration: 1 });

        expect(isTraveling()).toBe(true);
        expect(states).toEqual([true]);
        expect(lenis.scrollTo).toHaveBeenCalledOnce();

        // Lenis calls onComplete when the animation reaches its end.
        lenis.scrollTo.mock.calls[0][1].onComplete();

        expect(isTraveling()).toBe(false);
        expect(states).toEqual([true, false]);

        unsubscribe();
    });

    it("releases the lock when a scroll never completes", () => {
        const lenis = { scrollTo: vi.fn() };

        travelTo(lenis, 0, { duration: 1 });
        expect(isTraveling()).toBe(true);

        vi.advanceTimersByTime(1_300);

        expect(isTraveling()).toBe(false);
    });

    it("keeps the lock until every travel has landed", () => {
        const lenis = { scrollTo: vi.fn() };

        const first = travelTo(lenis, 0, { duration: 1 });
        const second = travelTo(lenis, 100, { duration: 1 });

        first();
        expect(isTraveling()).toBe(true);

        second();
        expect(isTraveling()).toBe(false);
    });

    it("tracks manually started travels", () => {
        const id = beginTravel();
        expect(isTraveling()).toBe(true);

        endTravel(id);
        expect(isTraveling()).toBe(false);

        // Ending an unknown travel is a no-op.
        endTravel(id);
        expect(isTraveling()).toBe(false);
    });
});
