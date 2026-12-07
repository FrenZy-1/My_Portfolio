/**
 * Scroll-scrubbed section heading flow.
 *
 * Ported from the reference implementation
 * (storytold/artcraft-services → src/components/ruler/heading-flow.tsx).
 *
 * Every section heading is a word whose letters live in three homes, all in
 * the right-hand gutter:
 *
 *   queued  — compact and horizontal on a fixed line just above the
 *             bottom of the viewport: the section that is coming up,
 *   riding  — vertical on the tick rail, 1:1 with its section's document
 *             position,
 *   stacked — horizontal at the top, full size: the section you are in.
 *
 * A letter's pose is a pure function of the scroll position, so the whole
 * choreography is reversible: scrolling back peels the word out of the top
 * slot, sends it back down the rail and into the queue. Only three words
 * are ever on screen — the one arriving at the bottom, the one riding the
 * rail, and the one stacked at the top (which fades out as the next one
 * peels in).
 *
 * The frame callback lives in main.js — this module only writes styles.
 */

import {
    ARC,
    DETACH_ZONE,
    FIRST_FADE,
    FLIP_ZONE,
    HEADING_PX,
    QUEUE_ALPHA,
    QUEUE_PAD,
    QUEUE_PX,
    RAIL_W,
    RIDE_ALPHA,
    RIDING_PX,
    SNAP_DELAY,
    SNAP_DUR,
    STAGGER,
    TEXT_PAD,
    THRESHOLD_PCT,
    TOP_PAD,
    clamp01,
    easeInOutCubic,
} from "./layout.js";
import { prefersReducedMotion } from "../utils/prefs.js";

/**
 * Measures per-letter advances for each label by laying the letters out as
 * spans in a hidden probe styled like the real headings. Normalised to a
 * 1px font so any size is a multiply.
 */
function measureLabels(labels) {
    const probe = document.createElement("div");
    probe.style.cssText =
        "position:absolute;left:-9999px;top:0;visibility:hidden;white-space:pre;" +
        "font-size:100px;line-height:1;font-family:var(--font-heading);font-weight:700;" +
        "letter-spacing:0.08em;";
    document.body.appendChild(probe);

    const out = new Map();
    for (const label of labels) {
        probe.textContent = "";
        const spans = [...label].map((ch) => {
            const span = document.createElement("span");
            span.textContent = ch;
            probe.appendChild(span);
            return span;
        });
        const adv = spans.map((sp) => sp.getBoundingClientRect().width / 100);
        const cum = [];
        let total = 0;
        for (const a of adv) {
            cum.push(total);
            total += a;
        }
        out.set(label, { adv, cum, total });
    }

    probe.remove();
    return out;
}

export function createHeadingFlow({
    root,
    lenis,
    isSuppressed,
    onSnapStateChange,
}) {
    if (!root) {
        return {
            setSections() {},
            remeasure() {},
            rearm() {},
            getSnapState: () => "idle",
            update() {},
            destroy() {},
        };
    }

    /** @type {{id:string,label:string,anchor:number,bottom:number,letters:HTMLElement[],metrics:object|null}[]} */
    let words = [];

    const snapState = {
        armed: true,
        since: null,
        snapping: false,
        lastY: 0,
        vel: 0,
    };
    let unresolvedFlipIdx = -1;
    let publishedSnapState = "idle";

    /** Whether another controller must wait for the heading to settle. */
    function getSnapState() {
        if (snapState.snapping) return "animating";
        if (
            unresolvedFlipIdx >= 0 &&
            !prefersReducedMotion() &&
            !isSuppressed?.()
        ) {
            return snapState.since === null ? "unresolved" : "pending";
        }
        return "idle";
    }

    function publishSnapState() {
        const next = getSnapState();
        if (next === publishedSnapState) return;
        publishedSnapState = next;
        onSnapStateChange?.(next);
    }

    /* ------------------------------------------------------------------ */
    /* DOM + metrics                                                       */
    /* ------------------------------------------------------------------ */

    /** The rendered letter font size — CSS overrides it on small screens. */
    function readFontPx(letter) {
        const px = parseFloat(getComputedStyle(letter).fontSize);
        return Number.isFinite(px) && px > 0 ? px : HEADING_PX;
    }

    function buildWord(section) {
        const el = document.createElement("div");
        el.className = "section-flow__word";
        const letters = [];
        for (const ch of section.label) {
            const span = document.createElement("span");
            span.className = "section-flow__letter";
            span.textContent = ch;
            el.appendChild(span);
            letters.push(span);
        }
        root.appendChild(el);
        return {
            id: section.id,
            label: section.label,
            anchor: section.anchor,
            bottom: section.bottom,
            letters,
            metrics: null,
            // Per-letter caches: one entry per letter so a settled letter is
            // never rewritten frame after frame. A single shared pair would
            // compare each letter against its neighbour's value and write
            // every letter every frame.
            lastTransforms: [],
            lastColors: [],
            fontPx: readFontPx(letters[0]),
            visible: null,
        };
    }

    function applyMetrics() {
        const measured = measureLabels(words.map((w) => w.label));
        for (const word of words) {
            word.metrics = measured.get(word.label) ?? null;
            word.lastTransforms = word.letters.map(() => null);
            word.lastColors = word.letters.map(() => null);
            word.fontPx = readFontPx(word.letters[0]);
        }
    }

    function setSections(next) {
        const same =
            next.length === words.length &&
            next.every((s, i) => s.label === words[i].label);

        if (!same) {
            root.textContent = "";
            words = next.map(buildWord);
            applyMetrics();
            return;
        }

        next.forEach((section, i) => {
            words[i].id = section.id;
            words[i].anchor = section.anchor;
            words[i].bottom = section.bottom;
            // A breakpoint change (or a font swap) can resize the letters.
            words[i].fontPx = readFontPx(words[i].letters[0]);
        });
    }

    function remeasure() {
        if (words.length) applyMetrics();
    }

    /* ------------------------------------------------------------------ */
    /* Snap                                                                */
    /* ------------------------------------------------------------------ */

    function rearm() {
        snapState.armed = true;
    }

    const onIntent = () => rearm();
    window.addEventListener("wheel", onIntent, { passive: true });
    window.addEventListener("touchmove", onIntent, { passive: true });
    window.addEventListener("keydown", onIntent);

    /**
     * Resolves a half-done peel: the word lands on whichever side of its
     * flip line it is closer to. Neighbour-aware — the target is nudged so
     * every other word stays on the side it is already resolved to.
     */
    function resolveSnap(midIdx, phases, drift, flipLine, maxScroll) {
        const ph = phases[midIdx];
        const word = words[midIdx];

        const vTarget =
            ph.flipP >= 0.5 ? flipLine - 4 : flipLine + FLIP_ZONE + 4;
        const raw = word.anchor + drift - vTarget;

        let target = raw;
        for (let j = 0; j < phases.length; j++) {
            if (j === midIdx) continue;
            const p = phases[j];
            const yFlip = words[j].anchor + drift - flipLine - 0.04 * FLIP_ZONE;
            const yUnflip = words[j].anchor + drift - flipLine - 0.96 * FLIP_ZONE;
            if (p.flipP >= 0.96) target = Math.max(target, yFlip + 2);
            else if (p.flipP <= 0.04) target = Math.min(target, yUnflip - 2);
        }

        const ownFlip = word.anchor + drift - flipLine - 0.04 * FLIP_ZONE;
        const ownUnflip = word.anchor + drift - flipLine - 0.96 * FLIP_ZONE;
        const ok = ph.flipP >= 0.5 ? target >= ownFlip : target <= ownUnflip;

        target = Math.max(0, Math.min(maxScroll, ok ? target : raw));

        snapState.snapping = true;
        snapState.armed = false; // one snap per organic-scroll episode
        snapState.since = null;
        lenis.scrollTo(target, {
            duration: SNAP_DUR,
            easing: easeInOutCubic,
            onComplete: () => {
                snapState.snapping = false;
                publishSnapState();
            },
        });
    }

    /* ------------------------------------------------------------------ */
    /* Per-frame update                                                    */
    /* ------------------------------------------------------------------ */

    function update(state) {
        if (!words.length) return;

        const { scrollY, vh, vw, drift, maxScroll } = state;
        const reduced = prefersReducedMotion();

        const flipLine = (THRESHOLD_PCT / 100) * vh;
        // Letters are placed by their centre (the transform carries
        // translate(-50%, -50%)), so each box edge sits half a line box from
        // the line it is anchored to. `hp` is the RENDERED size, not the
        // nominal one: CSS shrinks the letters on small screens, and the
        // advances and box heights have to follow it.
        const hp = words.find((w) => w.metrics)?.fontPx ?? HEADING_PX;
        const rs = RIDING_PX / hp;
        const qs = QUEUE_PX / hp;
        const yTop = TOP_PAD + hp / 2;
        const yQueue = vh - QUEUE_PAD - (hp * qs) / 2;
        const railX = vw - RAIL_W / 2;
        const inward = -1; // the rail lives on the right: the arc bows left

        /* ---- phase pass ------------------------------------------------ */

        const phases = words.map((word) => {
            const m = word.metrics;
            const rideLen = (m?.total ?? 0) * RIDING_PX;
            const v = word.anchor - scrollY + drift;

            let flipP = clamp01((flipLine + FLIP_ZONE - v) / FLIP_ZONE);

            // A section too short to ever carry its word up to the flip
            // line flips with the end of the page instead.
            if (word.anchor - maxScroll > flipLine) {
                const endStart = Math.min(word.bottom - vh, maxScroll - 24);
                const zone = Math.max(24, maxScroll - endStart);
                flipP = Math.max(flipP, clamp01((scrollY - endStart) / zone));
            }

            const detachP = clamp01(
                (yQueue + DETACH_ZONE - (v + rideLen)) / DETACH_ZONE,
            );

            return { v, rideLen, flipP, detachP };
        });

        /* ---- roles ----------------------------------------------------- */

        let curIdx = -1;
        let flipIdx = -1;
        let rideIdx = -1;
        let queueIdx = -1;
        for (let i = 0; i < phases.length; i++) {
            const p = phases[i];
            if (p.flipP >= 1) curIdx = i;
            else if (p.flipP > 0) flipIdx = i;
            else if (p.detachP >= 1) rideIdx = i;
            else if (queueIdx === -1) queueIdx = i;
        }

        /* ---- the queued word's entrance --------------------------------- */

        // The queue home is a fixed line inside the viewport, just like the
        // reference: the word rests there (where it is going) until its own
        // section comes close enough to peel it off onto the rail. It is the
        // RIDING word that enters from the bottom of the viewport, never the
        // queued one — parking the queue below the fold would chop the word
        // in half mid-peel and leave the gutter empty for whole sections.
        //
        // The entrance is a pure fade, gated on the word before it: the
        // incoming label only shows up once its predecessor is on its way
        // into the top slot, which is when the three-word window (incoming +
        // riding + current) is in play. The first word has no predecessor;
        // gate it on the scroll instead so it stays hidden over the hero.
        let lead = 1;
        if (queueIdx > 0) {
            const p = phases[queueIdx - 1];
            lead =
                p.flipP > 0
                    ? p.flipP
                    : clamp01((vh - p.v) / Math.max(1, vh - flipLine));
        } else if (queueIdx === 0) {
            lead = clamp01(scrollY / FIRST_FADE);
        }
        const queueFade = clamp01(lead / 0.6);

        /* ---- pose helpers ---------------------------------------------- */

        const horizPose = (m, k, yLine, s, alpha) => {
            const along = (m.cum[k] + m.adv[k] / 2) * hp * s;
            const inwardDist =
                RAIL_W + TEXT_PAD + (m.total * hp * s - along);
            return {
                x: vw - inwardDist,
                y: yLine,
                rot: 0,
                scale: s,
                alpha,
            };
        };

        const ridePose = (m, k, top) => ({
            x: railX,
            y: top + (m.total - m.cum[k] - m.adv[k] / 2) * hp * rs,
            rot: -90,
            scale: rs,
            alpha: RIDE_ALPHA,
        });

        /* ---- letter pass ----------------------------------------------- */

        const sf = STAGGER;

        for (let i = 0; i < words.length; i++) {
            const word = words[i];
            const m = word.metrics;
            if (!m) continue;

            const p = phases[i];
            const n = m.adv.length;

            let progress = 1;
            let from;
            let to;
            let reverseStagger = false;
            let wordAlpha = 0;
            let drawn = true;

            if (reduced) {
                // Plain heading: only the current word is on screen.
                if (i !== curIdx) {
                    drawn = false;
                } else {
                    from = to = (k) => horizPose(m, k, yTop, 1, 1);
                    wordAlpha = 1;
                }
            } else if (p.flipP >= 1) {
                // Stacked at the top. Only the newest one is shown and it
                // fades out as the next word peels in.
                if (i !== curIdx) {
                    drawn = false;
                } else {
                    const demote = flipIdx >= 0 ? phases[flipIdx].flipP : 0;
                    from = to = (k) =>
                        horizPose(
                            m,
                            k,
                            yTop - 14 * demote,
                            1 - 0.12 * demote,
                            1,
                        );
                    wordAlpha = 1 - demote;
                }
            } else if (p.flipP > 0) {
                // Riding → stacked: the peel itself.
                progress = p.flipP;
                reverseStagger = true;
                from = (k) => ridePose(m, k, p.v);
                to = (k) => horizPose(m, k, yTop, 1, 1);
                wordAlpha = 1;
            } else if (p.detachP < 1) {
                // Queued. Only the word that is coming up is on screen.
                if (i !== queueIdx) {
                    drawn = false;
                } else if (p.detachP > 0) {
                    // Queued → riding: the word peels off the bottom.
                    progress = p.detachP;
                    reverseStagger = true;
                    from = (k) => horizPose(m, k, yQueue, qs, QUEUE_ALPHA);
                    to = (k) => ridePose(m, k, yQueue - p.rideLen);
                    wordAlpha = queueFade;
                } else {
                    from = to = (k) =>
                        horizPose(m, k, yQueue, qs, QUEUE_ALPHA);
                    wordAlpha = queueFade;
                }
            } else {
                // Riding the rail.
                from = to = (k) => ridePose(m, k, p.v);
                wordAlpha = 1;
            }

            // A fully faded word is not drawn at all: painting alpha-0
            // letters would fill their boxes with the paper colour and
            // read as solid blocks over the page. Skip it before the visible
            // write too, or it would toggle opacity twice every frame.
            if (!drawn || wordAlpha < 0.01) {
                if (word.visible !== false) {
                    word.visible = false;
                    for (const el of word.letters) el.style.opacity = "0";
                }
                continue;
            }

            if (word.visible !== true) {
                word.visible = true;
                for (const el of word.letters) el.style.opacity = "1";
            }

            const span = 1 + (n - 1) * sf;

            for (let k = 0; k < n; k++) {
                const el = word.letters[k];
                if (!el) continue;

                const si = reverseStagger ? n - 1 - k : k;
                const pi = clamp01(progress * span - si * sf);
                const e = easeInOutCubic(pi);

                const a = from(k);
                const b = to(k);
                const cx = (a.x + b.x) / 2 + inward * ARC;
                const cy = (a.y + b.y) / 2;
                const u = 1 - e;

                const x = u * u * a.x + 2 * u * e * cx + e * e * b.x;
                const y = u * u * a.y + 2 * u * e * cy + e * e * b.y;
                const rot = a.rot + (b.rot - a.rot) * e;
                const scale = a.scale + (b.scale - a.scale) * e;
                const alpha = clamp01(
                    (a.alpha + (b.alpha - a.alpha) * e) * wordAlpha,
                );

                const transform = `translate3d(${x.toFixed(2)}px, ${y.toFixed(
                    2,
                )}px, 0) translate(-50%, -50%) rotate(${rot.toFixed(
                    2,
                )}deg) scale(${scale.toFixed(4)})`;
                if (transform !== word.lastTransforms[k]) {
                    word.lastTransforms[k] = transform;
                    el.style.transform = transform;
                }

                // Dimming is a solid ink-toward-paper mix, not translucency:
                // a dimmed heading must still mask what passes beneath it.
                const color =
                    alpha >= 0.995
                        ? "var(--text)"
                        : `color-mix(in srgb, var(--text) ${(
                              alpha * 100
                          ).toFixed(1)}%, var(--bg))`;
                if (color !== word.lastColors[k]) {
                    word.lastColors[k] = color;
                    el.style.color = color;
                }
            }
        }

        /* ---- snap ------------------------------------------------------ */

        const now = state.now ?? performance.now();
        const dt = state.dt ?? 0.016;
        const raw = (scrollY - snapState.lastY) / dt;
        snapState.lastY = scrollY;
        snapState.vel += (raw - snapState.vel) * (1 - Math.exp(-6 * dt));

        const midIdx = phases.findIndex(
            (ph) => ph.flipP > 0.04 && ph.flipP < 0.96,
        );

        if (snapState.snapping) {
            if (midIdx < 0) snapState.snapping = false;
        } else if (
            midIdx >= 0 &&
            snapState.armed &&
            !reduced &&
            !isSuppressed?.() &&
            Math.abs(snapState.vel) < 30
        ) {
            if (snapState.since === null) snapState.since = now;
            else if (now - snapState.since > SNAP_DELAY) {
                resolveSnap(midIdx, phases, drift, flipLine, maxScroll);
            }
        } else {
            snapState.since = null;
        }

        unresolvedFlipIdx = midIdx;
        publishSnapState();
    }

    return {
        setSections,
        remeasure,
        rearm,
        getSnapState,
        update,
        destroy() {
            window.removeEventListener("wheel", onIntent);
            window.removeEventListener("touchmove", onIntent);
            window.removeEventListener("keydown", onIntent);
            root.textContent = "";
            words = [];
        },
    };
}
