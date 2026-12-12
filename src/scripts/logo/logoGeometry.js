/**
 * Normalized Q geometry shared by the loader, ASCII logo and contact visual.
 *
 * The cells are a grid approximation of public/logo.svg: a 6x7 ring of 14
 * squares, with the two bottom-right squares completing the Q tail.
 */
export const LOGO_ROWS = [
    "..##..",
    ".#.#..",
    ".#.#..",
    ".#.#..",
    ".#.#..",
    ".#.##.",
    "..###.",
];

const cell = (row, col, kind) => ({ row, col, kind });

/** Clockwise around the O, starting at its top-left square. */
export const RING_CELLS = [
    cell(0, 2, "ring"),
    cell(0, 3, "ring"),
    cell(1, 3, "ring"),
    cell(2, 3, "ring"),
    cell(3, 3, "ring"),
    cell(4, 3, "ring"),
    cell(5, 3, "ring"),
    cell(6, 3, "ring"),
    cell(6, 2, "ring"),
    cell(5, 1, "ring"),
    cell(4, 1, "ring"),
    cell(3, 1, "ring"),
    cell(2, 1, "ring"),
    cell(1, 1, "ring"),
];

/** The two squares that turn the O into the Q. */
export const TAIL_CELLS = [cell(5, 4, "tail"), cell(6, 4, "tail")];

export const LOGO_CELLS = [...RING_CELLS, ...TAIL_CELLS];

/** Plain-ASCII rendering: one `#` pair per occupied cell. */
export const ASCII_LOGO = LOGO_ROWS.map((row) =>
    [...row].map((value) => (value === "#" ? "##" : "  ")).join(""),
).join("\n");

export function cellKey({ row, col }) {
    return `${row}:${col}`;
}
