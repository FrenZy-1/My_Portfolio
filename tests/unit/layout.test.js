import { describe, expect, it } from "vitest";

import {
    EDGE_PAD,
    clamp01,
    easeInOutCubic,
    railMap,
} from "../../src/scripts/ruler/layout.js";

describe("ruler geometry", () => {
    it("clamps normalized values", () => {
        expect(clamp01(-1)).toBe(0);
        expect(clamp01(0.25)).toBe(0.25);
        expect(clamp01(2)).toBe(1);
    });

    it("maps document progress onto the padded rail", () => {
        expect(railMap(900, 0)).toEqual({
            base: EDGE_PAD,
            span: 900 - EDGE_PAD * 2,
            drift: -0,
        });
        expect(railMap(900, 0.5)).toEqual({
            base: EDGE_PAD,
            span: 900 - EDGE_PAD * 2,
            drift: -EDGE_PAD,
        });
        expect(railMap(900, 1).drift).toBe(-EDGE_PAD * 2);
    });

    it("keeps a usable rail span for very small viewports", () => {
        expect(railMap(10, 0).span).toBe(1);
    });

    it("uses symmetric cubic easing endpoints", () => {
        expect(easeInOutCubic(0)).toBe(0);
        expect(easeInOutCubic(0.5)).toBe(0.5);
        expect(easeInOutCubic(1)).toBe(1);
        expect(easeInOutCubic(0.25)).toBeCloseTo(1 - easeInOutCubic(0.75));
    });
});
