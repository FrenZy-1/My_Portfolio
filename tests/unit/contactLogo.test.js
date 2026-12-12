import { describe, expect, it } from "vitest";

import { nextContactLogoState } from "../../src/scripts/logo/contactLogo.js";

describe("contact logo loop", () => {
    it("cycles building → tail → complete → building", () => {
        let state = "building";
        const seen = [state];
        for (const event of [
            "ring-complete",
            "tail-complete",
            "loop",
            "ring-complete",
        ]) {
            state = nextContactLogoState(state, event);
            seen.push(state);
        }
        expect(seen).toEqual([
            "building",
            "tail",
            "complete",
            "building",
            "tail",
        ]);
    });

    it("never produces a fall or break state", () => {
        expect(nextContactLogoState("complete", "impact")).toBe("complete");
        expect(nextContactLogoState("tail", "break")).toBe("tail");
    });
});
