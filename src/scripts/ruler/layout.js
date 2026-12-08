/**
 * Shared geometry + easing for the right-hand section instrument.
 *
 * The numbers mirror the reference implementation
 * (storytold/artcraft-services → src/components/ruler).
 */

/** Vertical inset of the ruler's mapping, in px. */
export const EDGE_PAD = 14;
/** Width of the right-hand gutter the instrument lives in, in px. */
export const RAIL_W = 56;
/** Gap between the tick rail and the heading text, in px. */
export const TEXT_PAD = 16;

/**
 * Gap from the viewport top to the TOP of the stacked heading's box, in px.
 * The fixed nav sits inside the page's padding at this height, so the
 * heading's top line lands level with the nav's top.
 */
export const TOP_PAD = 32;

/**
 * Gap from the viewport bottom to the BOTTOM of the queued heading's box,
 * in px. The go-to-top button is mb-8 (32px) up from the bottom and 40px
 * tall, so 72px clears it; a further pb-4 (16px) gap keeps the heading from
 * touching it.
 */
export const QUEUE_PAD = 88;

/**
 * Scroll distance over which the first word fades in, in px. Later words
 * wait for their predecessor; the first one waits for the hero to be left.
 */
export const FIRST_FADE = 200;

/** Nominal font sizes, in px. The rendered size is read from the CSS. */
export const HEADING_PX = 48;
export const RIDING_PX = 19;
export const QUEUE_PX = 15;

/** Viewport-height percentage where a riding word flips into the top slot. */
export const THRESHOLD_PCT = 12;

/** Scroll distance the vertical→horizontal flip plays out over, in px. */
export const FLIP_ZONE = 200;
/** Scroll distance the queued→rail detach plays out over, in px. */
export const DETACH_ZONE = 240;
/** Per-letter delay fraction inside a transition. */
export const STAGGER = 0.16;
/** How far a letter's flight path bows toward the page, in px. */
export const ARC = 28;

/** How long the scroll must rest before a half-done flip resolves, in ms. */
export const SNAP_DELAY = 400;
/** Duration of that resolving scroll, in seconds. */
export const SNAP_DUR = 0.7;
/** Duration of a ruler jump, in seconds. */
export const JUMP_DUR = 0.9;

/** Ink strength of a queued word. */
export const QUEUE_ALPHA = 0.34;
/** Ink strength of a word riding the rail. */
export const RIDE_ALPHA = 0.62;

export const clamp01 = (x) => Math.max(0, Math.min(1, x));

export const easeInOutCubic = (t) =>
    t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;

export const easeOutExpo = (t) => (t >= 1 ? 1 : 1 - Math.pow(2, -10 * t));

/**
 * The rail's document→viewport mapping.
 *
 * `drift` keeps the tick track and the needle in agreement: the needle
 * travels like a scrollbar thumb while the ticks stay 1:1 with the
 * document, so the needle always points at the tick that carries its value.
 */
export function railMap(vh, progress) {
    const span = Math.max(1, vh - EDGE_PAD * 2);
    return {
        base: EDGE_PAD,
        span,
        drift: -2 * progress * EDGE_PAD,
    };
}
