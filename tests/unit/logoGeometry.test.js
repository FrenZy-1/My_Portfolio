import { describe, expect, it } from "vitest";

import {
    ASCII_LOGO,
    LOGO_CELLS,
    LOGO_ROWS,
    RING_CELLS,
    TAIL_CELLS,
    cellKey,
} from "../../src/scripts/logo/logoGeometry.js";

describe("shared Q geometry", () => {
    it("describes a 6x7 grid with 14 ring cells and a two-cell tail", () => {
        expect(LOGO_ROWS).toHaveLength(7);
        expect(LOGO_ROWS.every((row) => row.length === 6)).toBe(true);
        expect(RING_CELLS).toHaveLength(14);
        expect(TAIL_CELLS).toHaveLength(2);
        expect(LOGO_CELLS).toHaveLength(16);
        expect(LOGO_ROWS.join("").split("#")).toHaveLength(17);
    });

    it("orders the ring clockwise from the top-left square", () => {
        const first = RING_CELLS[0];
        expect([first.row, first.col]).toEqual([0, 2]);
        expect([RING_CELLS[1].row, RING_CELLS[1].col]).toEqual([0, 3]);
        expect([RING_CELLS[7].row, RING_CELLS[7].col]).toEqual([6, 3]);
        expect([RING_CELLS.at(-1).row, RING_CELLS.at(-1).col]).toEqual([1, 1]);

        const keys = LOGO_CELLS.map(cellKey);
        expect(new Set(keys).size).toBe(keys.length);
        for (const { row, col } of LOGO_CELLS) {
            expect(LOGO_ROWS[row][col]).toBe("#");
        }
    });

    it("renders plain ASCII with one pair per occupied cell", () => {
        expect(ASCII_LOGO.split("\n")).toHaveLength(7);
        for (const line of ASCII_LOGO.split("\n")) {
            expect(line).toMatch(/^(  |##){6}$/);
        }
    });
});
