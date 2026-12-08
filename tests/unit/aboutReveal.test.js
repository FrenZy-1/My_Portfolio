import { describe, expect, it } from "vitest";

import { resolveText } from "../../src/scripts/about/aboutReveal.js";

describe("About Me text resolution", () => {
    it("resolves to the exact source text", () => {
        const source = "A software engineering student.";
        expect(resolveText(source, 1, 4)).toBe(source);
    });

    it("is deterministic for the same progress and seed", () => {
        const source = "I like learning.";
        expect(resolveText(source, 0.4, 7)).toBe(resolveText(source, 0.4, 7));
    });

    it("preserves spaces and progressively reveals characters", () => {
        const source = "a b c";
        const early = resolveText(source, 0.2, 3);
        const late = resolveText(source, 0.8, 3);

        expect(early[1]).toBe(" ");
        expect(early[3]).toBe(" ");
        expect(late).toHaveLength(source.length);
        expect(late.slice(0, 4)).toBe(source.slice(0, 4));
    });

    it("keeps the string length stable while scrambling", () => {
        const source = "Building things that just plain work.";
        for (const progress of [0, 0.25, 0.5, 0.75]) {
            expect(resolveText(source, progress, 9)).toHaveLength(
                source.length,
            );
        }
    });
});
