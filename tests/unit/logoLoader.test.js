import { describe, expect, it } from "vitest";

import { nextLoaderState } from "../../src/scripts/logo/logoLoader.js";

describe("page loader state transitions", () => {
    it("advances only along the one-shot sequence", () => {
        let state = "loading";
        const seen = [state];

        for (const event of [
            "ready",
            "tail-complete",
            "impact",
            "done",
        ]) {
            state = nextLoaderState(state, event);
            seen.push(state);
        }

        expect(seen).toEqual([
            "loading",
            "completing",
            "falling",
            "releasing",
            "done",
        ]);
    });

    it("ignores out-of-order events and stays done", () => {
        expect(nextLoaderState("loading", "impact")).toBe("loading");
        expect(nextLoaderState("completing", "tail-complete")).toBe("falling");
        expect(nextLoaderState("done", "ready")).toBe("done");
    });
});
