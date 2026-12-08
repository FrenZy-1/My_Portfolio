import { describe, expect, it } from "vitest";

import { computeDwindleLayout } from "../../src/scripts/skills/windowLayout.js";

const bounds = { x: 0, y: 0, width: 1000, height: 600, gap: 16 };

function overlaps(a, b) {
    return (
        a.x < b.x + b.width &&
        a.x + a.width > b.x &&
        a.y < b.y + b.height &&
        a.y + a.height > b.y
    );
}

function assertNoOverlap(layout) {
    const rects = [...layout.values()];
    for (let i = 0; i < rects.length; i++) {
        for (let j = i + 1; j < rects.length; j++) {
            expect(overlaps(rects[i], rects[j])).toBe(false);
        }
    }
}

describe("dwindle window layout", () => {
    it("tiles one through four windows without gaps crossing", () => {
        for (let count = 1; count <= 4; count++) {
            const ids = ["languages", "frameworks", "tools", "concepts"].slice(0, count);
            const layout = computeDwindleLayout(ids, bounds, ids.at(-1));
            expect(layout.size).toBe(count);
            assertNoOverlap(layout);
            for (const rect of layout.values()) {
                expect(rect.x).toBeGreaterThanOrEqual(0);
                expect(rect.y).toBeGreaterThanOrEqual(0);
                expect(rect.x + rect.width).toBeLessThanOrEqual(bounds.width);
                expect(rect.y + rect.height).toBeLessThanOrEqual(bounds.height);
            }
        }
    });

    it("retiles remaining windows after a close", () => {
        const before = computeDwindleLayout(
            ["languages", "frameworks", "tools", "concepts"],
            bounds,
        );
        expect(before.size).toBe(4);
        assertNoOverlap(before);

        const after = computeDwindleLayout(
            ["languages", "tools", "concepts"],
            bounds,
        );
        expect(after.size).toBe(3);
        assertNoOverlap(after);
    });

    it("uses the focused tile as the next split target", () => {
        const ids = ["languages", "frameworks", "tools"];
        const last = computeDwindleLayout(ids, bounds, "tools");
        const first = computeDwindleLayout(ids, bounds, "languages");
        expect(last.get("languages")).not.toEqual(first.get("languages"));
        assertNoOverlap(last);
        assertNoOverlap(first);
    });
});
