import { describe, expect, it } from "vitest";

import {
    nextMaximizedId,
    windowVisualState,
} from "../../src/scripts/skills/windowState.js";

describe("skills window state", () => {
    it("derives each visual state without redundant flags", () => {
        const state = (overrides) =>
            windowVisualState({ closed: false, floating: null, id: "tools", maximizedId: null, ...overrides });

        expect(state({ closed: true })).toBe("closed");
        expect(state({ maximizedId: "tools" })).toBe("maximized");
        expect(state({ maximizedId: "languages" })).toBe("minimized");
        expect(state({ floating: { x: 10, y: 10 } })).toBe("floating");
        expect(state()).toBe("tiled");
    });

    it("switches and clears the maximized window", () => {
        expect(nextMaximizedId(null, "tools")).toBe("tools");
        expect(nextMaximizedId("tools", "languages")).toBe("languages");
        expect(nextMaximizedId("tools", "tools")).toBe(null);
    });
});
