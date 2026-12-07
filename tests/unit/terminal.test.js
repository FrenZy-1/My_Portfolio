import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { Terminal } from "../../src/scripts/terminal/terminal.js";

function sequenceData() {
    return {
        sequence: [
            [
                { type: "command", text: ["whoami"] },
                {
                    type: "output",
                    lines: [
                        {
                            segments: [
                                { text: ["Qasim"], class: "text-default-text" },
                                { text: [" Abdul Qadeer"] },
                            ],
                        },
                    ],
                },
            ],
        ],
    };
}

describe("Terminal bundled sequences", () => {
    beforeEach(() => {
        vi.useFakeTimers();
    });

    afterEach(() => {
        vi.useRealTimers();
        document.body.innerHTML = "";
    });

    it("starts when sequence data is supplied directly", async () => {
        const terminal = new Terminal(document.createElement("div"), {
            data: sequenceData(),
            shell: true,
        });
        const start = vi
            .spyOn(terminal, "startSequence")
            .mockResolvedValue(undefined);

        const opening = terminal.open();
        await vi.advanceTimersByTimeAsync(3000);
        await opening;

        expect(start).toHaveBeenCalledOnce();
        expect(terminal.sequencePromise).not.toBeNull();
    });

    it("retains support for a JSON path", async () => {
        const terminal = new Terminal(document.createElement("div"), {
            jsonPath: "./sequence.json",
            shell: true,
        });
        const start = vi
            .spyOn(terminal, "startSequence")
            .mockResolvedValue(undefined);

        const opening = terminal.open();
        await vi.advanceTimersByTimeAsync(3000);
        await opening;

        expect(start).toHaveBeenCalledOnce();
    });

    it("renders commands and segmented output in sequence order", async () => {
        const terminal = new Terminal(document.createElement("div"), {
            data: sequenceData(),
            shell: true,
        });

        const opening = terminal.open();
        await vi.runAllTimersAsync();
        await opening;

        const text = terminal.shell.textContent;
        expect(text).toContain("whoami");
        expect(text).toContain("Qasim Abdul Qadeer");
        expect(text.indexOf("whoami")).toBeLessThan(
            text.indexOf("Qasim Abdul Qadeer"),
        );
        expect(terminal.shell.querySelector("pre")).not.toBeNull();
    });

    it("closes and cancels an in-progress sequence", async () => {
        const terminal = new Terminal(document.createElement("div"), {
            data: sequenceData(),
            shell: true,
        });

        const opening = terminal.open();
        await vi.advanceTimersByTimeAsync(3000);
        expect(terminal.sequencePromise).not.toBeNull();

        const closing = terminal.close();
        await vi.runAllTimersAsync();
        await Promise.all([opening, closing]);

        expect(terminal.containerOpened).toBe(false);
        expect(terminal.container.classList.contains("scale-0")).toBe(true);
    });
});
