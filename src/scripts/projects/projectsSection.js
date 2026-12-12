/**
 * Projects section orchestrator.
 *
 * - Two tabs: "software" (tree + stacked card deck with section-scoped wheel
 *   navigation) and "graphic-design" (visual grid + details panel).
 * - The deck's wheel interaction temporarily stops Lenis while the section is
 *   engaged and releases it at the deck boundaries — the visitor can never
 *   become trapped: wheel past the ends, Escape, the skip chip, the tree,
 *   and the prev/next buttons all provide a way out or through.
 */

import { lenis } from "../lenis.js";
import { isTraveling, onTravelChange, travelTo } from "../scrollTravel.js";
import {
    getHeadingSnapState,
    onHeadingSnapStateChange,
    setSnapSuppressed,
} from "../sectionChrome.js";
import {
    hasFinePointer,
    normalizeWheelDelta,
    prefersReducedMotion,
} from "../utils/prefs.js";

import { buildCard, updateCardFromGithub } from "./projectCard.js";
import { ProjectDeck } from "./projectDeck.js";
import { ProjectDialog } from "./projectDialog.js";
import { ProjectTree } from "./projectTree.js";
import { buildDesignGrid, DesignDetailsPanel } from "./designGrid.js";
import { onRepoData, parseRepoUrl, requestRepo, warmCache } from "./githubService.js";

import projectsJson from "../../data/projects/projects.json";

/* ------------------------------------------------------------------------ */
/* Scroll controller                                                        */
/* ------------------------------------------------------------------------ */

const STEP_THRESHOLD = 90;
const STEP_COOLDOWN = 425;

export class DeckScrollController {
    constructor({
        section,
        deck,
        onNext,
        onPrev,
        onEngage,
        onRelease,
        nextTarget,
        prevTarget,
        getSnapState = () => "idle",
        onSnapStateChange,
        isEnabled = () => true,
    }) {
        this.section = section;
        this.deck = deck;
        this.onNext = onNext;
        this.onPrev = onPrev;
        this.onEngage = onEngage;
        this.onRelease = onRelease;
        this.nextTarget = nextTarget;
        this.prevTarget = prevTarget;
        this.getSnapState = getSnapState;
        this.isEnabled = isEnabled;

        this.active = false;
        this.waitingForSnap = false;
        this.locked = false;
        this.accumulator = 0;
        this.direction = 0;
        this.lastStep = 0;
        // Evaluate on the first frame, after headingFlow has published the
        // current scroll position's state (including restored deep links).
        this.dirty = true;
        this.releaseTimer = 0;

        this.onWheel = this.onWheel.bind(this);
        this.onKeydown = this.onKeydown.bind(this);
        this.evaluate = this.evaluate.bind(this);
        this.onScroll = this.onScroll.bind(this);
        this.onNavigate = this.onNavigate.bind(this);
        this.onJump = this.onJump.bind(this);
        this.markDirty = () => {
            this.dirty = true;
        };
        this.unsubscribeSnapState = onSnapStateChange?.(this.markDirty);
        // A scripted scroll that ends on this section must be able to hand
        // the page over to the deck, so re-evaluate as soon as it lands.
        this.unsubscribeTravel = onTravelChange(this.markDirty);

        window.addEventListener("scroll", this.onScroll, { passive: true });
        window.addEventListener("wheel", this.onWheel, { passive: false });
        window.addEventListener("keydown", this.onKeydown);
        window.addEventListener("portfolio:navigate", this.onNavigate);
        window.addEventListener("portfolio:jump", this.onJump);
    }

    /**
     * Deck mode engages when the projects section roughly covers the
     * viewport. Geometry-based detection (not intersection ratios) because
     * sections can be taller than short viewports, making ratios unreliable.
     */
    isCovering() {
        const rect = this.section.getBoundingClientRect();
        const viewport = window.innerHeight;
        const tolerance = 72;
        return rect.top <= tolerance && rect.bottom >= viewport - tolerance;
    }

    onScroll() {
        this.dirty = true;
    }

    /** Called from the single frame callback in main.js. */
    tick() {
        if (!this.dirty) return;
        this.dirty = false;
        this.evaluate();
    }

    evaluate() {
        if (!this.isEnabled()) {
            this.waitingForSnap = false;
            if (this.active) this.disengage();
            return;
        }

        const covering = this.isCovering();

        if (!covering) {
            this.locked = false;
            this.waitingForSnap = false;
            if (this.active) this.disengage();
            return;
        }

        if (this.active || this.locked) return;

        // A scripted scroll (a nav link, the ruler, a heading snap) is
        // already moving the page. Engaging here would stop Lenis mid-travel
        // and strand the visitor between sections instead of at the target.
        if (isTraveling()) return;

        // Never freeze Lenis while a peel is unresolved or its resolving
        // travel is running. The heading publishes state changes, which marks
        // the controller dirty so engagement is retried on the same frame.
        if (this.getSnapState() !== "idle") {
            this.waitingForSnap = true;
            return;
        }

        this.engage();
    }

    engage() {
        if (this.active || !this.isEnabled()) return;
        if (this.getSnapState() !== "idle") {
            this.waitingForSnap = true;
            return;
        }
        this.waitingForSnap = false;
        this.active = true;
        // The heading flow's idle snap must stay off for the whole hijack:
        // it would otherwise resolve a half-done peel while the deck owns
        // the scroll.
        setSnapSuppressed(true);
        lenis.stop();
        this.onEngage?.();
    }

    disengage() {
        this.waitingForSnap = false;
        if (!this.active) return;
        this.active = false;
        lenis.start();
        setSnapSuppressed(false);
        this.onRelease?.(null);
    }

    /** Site navigation releases the deck without its own release travel. */
    onNavigate() {
        this.waitingForSnap = false;
        if (this.active) this.release(null, { travel: false });
        else this.locked = true;
    }

    /**
     * The ruler is the page's scrollbar: a jump must release the deck so the
     * page can move, and the deck may take over again once the jump lands.
     */
    onJump() {
        this.waitingForSnap = false;
        if (this.active) this.release(null, { travel: false, lock: false });
    }

    /**
     * Leave deck mode and hand control back to Lenis, optionally moving on.
     *
     * `travel: false` releases without moving the page — site navigation
     * runs its own travel to the requested target. `lock: false` leaves the
     * controller free to re-engage as soon as the section is covered again.
     */
    release(direction, { travel = true, lock = true } = {}) {
        if (!this.active) return;
        this.active = false;
        this.waitingForSnap = false;
        // Re-engage only after the section is re-entered.
        this.locked = lock;
        lenis.start();
        this.onRelease?.(direction);

        const duration = prefersReducedMotion() ? 0 : 1.1;
        const target = direction === "forward" ? this.nextTarget : this.prevTarget;

        if (!travel || target == null) {
            setSnapSuppressed(false);
            return;
        }

        // The release travel is programmatic: keep the snap suppressed until
        // the landing is done so it cannot fight the scroll, and publish the
        // travel so the deck cannot seize it on the way out.
        travelTo(lenis, target, {
            duration,
            onComplete: () => setSnapSuppressed(false),
        });
        window.clearTimeout(this.releaseTimer);
        this.releaseTimer = window.setTimeout(
            () => setSnapSuppressed(false),
            duration * 1000 + 250,
        );
    }

    onWheel(event) {
        if (!this.active || !this.isEnabled()) return;
        if (event.ctrlKey) return; // pinch-zoom gestures stay native
        if (document.querySelector("dialog[open]")) return; // modal owns the input

        const delta = normalizeWheelDelta(event);
        if (delta === 0) return;

        event.preventDefault();

        const now = performance.now();
        const dir = delta > 0 ? 1 : -1;
        if (dir !== this.direction) {
            this.accumulator = 0;
            this.direction = dir;
        }
        if (now - this.lastStep < STEP_COOLDOWN) return;

        this.accumulator += delta;
        if (Math.abs(this.accumulator) < STEP_THRESHOLD) return;

        this.accumulator = 0;
        this.lastStep = now;

        if (dir > 0) {
            if (this.deck.hasNext()) this.onNext();
            else this.release("forward");
        } else {
            if (this.deck.hasPrev()) this.onPrev();
            else this.release("backward");
        }
    }

    onKeydown(event) {
        if (!this.active || !this.isEnabled()) return;
        if (document.querySelector("dialog[open]")) return; // modal owns Escape/arrows
        if (event.target instanceof HTMLElement) {
            const tag = event.target.tagName;
            if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return;
        }

        switch (event.key) {
            case "ArrowDown":
            case "PageDown":
                event.preventDefault();
                if (this.deck.hasNext()) this.onNext();
                else this.release("forward");
                break;
            case "ArrowUp":
            case "PageUp":
                event.preventDefault();
                if (this.deck.hasPrev()) this.onPrev();
                else this.release("backward");
                break;
            case "Escape":
                event.preventDefault();
                this.release(null);
                break;
        }
    }

    destroy() {
        window.removeEventListener("scroll", this.onScroll);
        window.removeEventListener("wheel", this.onWheel);
        window.removeEventListener("keydown", this.onKeydown);
        window.removeEventListener("portfolio:navigate", this.onNavigate);
        window.removeEventListener("portfolio:jump", this.onJump);
        this.unsubscribeSnapState?.();
        this.unsubscribeTravel?.();
        this.waitingForSnap = false;
        window.clearTimeout(this.releaseTimer);
        setSnapSuppressed(false);
        if (this.active) lenis.start();
    }
}

/* ------------------------------------------------------------------------ */
/* Pointer-follow tilt (CSS variables, committed once per frame)            */
/* ------------------------------------------------------------------------ */

const MAX_TILT = 9;

function createCardTilt(host, cards) {
    if (!host || !hasFinePointer() || prefersReducedMotion()) {
        return { commit() {}, destroy() {} };
    }

    const round = (value) => Math.round(value * 10) / 10;
    const write = (card, x, y, orbX, orbY) => {
        card.style.setProperty("--tilt-x", `${x}deg`);
        card.style.setProperty("--tilt-y", `${y}deg`);
        card.style.setProperty("--orb-x", `${orbX}px`);
        card.style.setProperty("--orb-y", `${orbY}px`);
    };
    const reset = (card) => {
        card.classList.remove("is-tilting");
        write(card, 0, 0, 0, 0);
    };

    let hovered = null;
    let lastWritten = null;
    let rect = null;
    let pendingX = 0;
    let pendingY = 0;
    let pendingOrbX = 0;
    let pendingOrbY = 0;
    let writtenX = 0;
    let writtenY = 0;
    let writtenOrbX = 0;
    let writtenOrbY = 0;

    const onOver = (event) => {
        const target = event.target;
        const card = target instanceof Element ? target.closest(".proj-card") : null;
        if (!card || !host.contains(card) || card === hovered) return;
        hovered = card;
        rect = card.getBoundingClientRect(); // one layout read per hover entry
    };

    const onMove = (event) => {
        if (!hovered || !rect) return;
        const localX = event.clientX - rect.left;
        const localY = event.clientY - rect.top;
        const nx = Math.max(-0.5, Math.min(0.5, localX / rect.width - 0.5));
        const ny = Math.max(-0.5, Math.min(0.5, localY / rect.height - 0.5));
        pendingY = round(nx * 2 * MAX_TILT);
        pendingX = round(-ny * 2 * MAX_TILT);
        pendingOrbX = round(localX);
        pendingOrbY = round(localY);
    };

    // Leaving the card into a gap must end the tilt immediately — not only
    // when the cursor leaves the whole deck host.
    const onOut = (event) => {
        if (hovered && !hovered.contains(event.relatedTarget)) hovered = null;
    };

    host.addEventListener("pointerover", onOver);
    host.addEventListener("pointermove", onMove, { passive: true });
    host.addEventListener("pointerout", onOut);

    return {
        commit() {
            if (hovered?.getAttribute("aria-hidden") === "true") hovered = null;
            if (lastWritten && lastWritten !== hovered) reset(lastWritten);
            if (
                hovered &&
                (hovered !== lastWritten ||
                    pendingX !== writtenX ||
                    pendingY !== writtenY ||
                    pendingOrbX !== writtenOrbX ||
                    pendingOrbY !== writtenOrbY)
            ) {
                write(hovered, pendingX, pendingY, pendingOrbX, pendingOrbY);
                writtenX = pendingX;
                writtenY = pendingY;
                writtenOrbX = pendingOrbX;
                writtenOrbY = pendingOrbY;
                hovered.classList.add("is-tilting");
            }
            lastWritten = hovered;
        },
        destroy() {
            host.removeEventListener("pointerover", onOver);
            host.removeEventListener("pointermove", onMove);
            host.removeEventListener("pointerout", onOut);
            cards.forEach(reset);
            hovered = null;
            lastWritten = null;
        },
    };
}

/* ------------------------------------------------------------------------ */
/* Section init                                                             */
/* ------------------------------------------------------------------------ */

function extractGroups(data) {
    const index = Array.isArray(data?.index) ? data.index : [];
    const software = index.find((group) => Array.isArray(group?.softwareDev))?.softwareDev ?? [];
    const design = index.find((group) => Array.isArray(group?.graphicDesign))?.graphicDesign ?? [];
    return { software, design };
}

export function initProjects({ canEngage = () => true } = {}) {
    const section = document.getElementById("projects");
    if (!section) return { tick() {}, destroy() {} };

    const { software, design } = extractGroups(projectsJson);

    const tabSoftware = section.querySelector('[data-tab="software"]');
    const tabDesign = section.querySelector('[data-tab="design"]');
    const panelSoftware = section.querySelector('[data-panel="software"]');
    const panelDesign = section.querySelector('[data-panel="design"]');
    const treeHost = section.querySelector("#projTreeDiv");
    const deckHost = section.querySelector("#projCards");
    const skipChip = section.querySelector('[data-action="deck-skip"]');
    const statusLive = section.querySelector('[data-slot="deck-status"]');
    const designGridHost = section.querySelector('[data-slot="design-grid"]');
    const designPanelRoot = section.querySelector('[data-slot="design-panel"]');

    /* ---------------- software tab: cards + tree + deck ---------------- */

    const cards = software.map((project, i) => {
        const card = buildCard(project, i, software.length);
        deckHost.appendChild(card);
        return card;
    });

    const announce = (index) => {
        if (!statusLive) return;
        const project = software[index];
        statusLive.textContent = project
            ? `${project.Name}, project ${index + 1} of ${software.length}`
            : "";
    };

    const syncChrome = (index) => announce(index);

    const tree = new ProjectTree(treeHost, software, {
        onSelect: (index) => deck?.goTo(index),
    });

    const deck = new ProjectDeck(deckHost, cards, {
        onSettle: (index) => {
            syncChrome(index);
            tree?.setActive(index);
        },
    });

    const tilt = createCardTilt(deckHost, cards);
    const dialog = new ProjectDialog(document.getElementById("projectDialog"));
    const repoResults = software.map(() => null);

    // Async GitHub data: fill cards as the pipeline resolves. Keep the resolved
    // result so the popup footer can reuse the same language statistics.
    software.forEach((project, i) => {
        const repoKey = parseRepoUrl(project.URL);
        if (!repoKey) {
            const result = { status: "none", repo: null };
            repoResults[i] = result;
            updateCardFromGithub(cards[i], result);
            return;
        }

        const fill = (result) => {
            repoResults[i] = result;
            updateCardFromGithub(cards[i], result);
        };
        onRepoData(repoKey, fill);
        requestRepo(repoKey).then(fill).catch(() => {
            /* failures resolve to fallback data internally */
        });
    });

    /** Only the foreground card opens the details popup. */
    const onDeckActivate = (event) => {
        if (event.type === "keydown" && event.key !== "Enter" && event.key !== " ") return;
        const card = event.target instanceof Element ? event.target.closest(".proj-card") : null;
        if (!card) return;
        const index = Number(card.dataset.projectIndex);
        if (index !== deck.currentIndex) return;
        event.preventDefault();
        dialog.open(software[index], index, repoResults[index], card);
    };

    deckHost?.addEventListener("click", onDeckActivate);
    deckHost?.addEventListener("keydown", onDeckActivate);

    warmCache(software).catch(() => {});

    /* ---------------- scroll controller (software tab) ---------------- */

    let activeTab = "software";

    const controller = new DeckScrollController({
        section,
        deck,
        nextTarget: "#skills",
        prevTarget: "#about-me",
        onEngage: () => {
            skipChip?.classList.remove("is-hidden");
            section.classList.add("is-deck-active");
        },
        onRelease: () => {
            skipChip?.classList.add("is-hidden");
            section.classList.remove("is-deck-active");
        },
        onNext: () => deck.next(),
        onPrev: () => deck.prev(),
        getSnapState: getHeadingSnapState,
        onSnapStateChange: onHeadingSnapStateChange,
        isEnabled: () => activeTab === "software" && canEngage(),
    });

    skipChip?.addEventListener("click", () => controller.release("forward"));

    /* ---------------- tabs ---------------- */

    function selectTab(next, { focus = false } = {}) {
        if (next === activeTab) return;
        activeTab = next;

        const isSoftware = next === "software";
        tabSoftware?.setAttribute("aria-selected", String(isSoftware));
        tabDesign?.setAttribute("aria-selected", String(!isSoftware));
        tabSoftware?.classList.toggle("is-active", isSoftware);
        tabDesign?.classList.toggle("is-active", !isSoftware);

        panelSoftware.hidden = !isSoftware;
        panelDesign.hidden = isSoftware;

        if (!isSoftware) {
            // Leaving deck mode while browsing the design tab.
            controller.disengage();
            controller.locked = true;
        } else {
            // Returning to software while the section is still centered:
            // re-arm the deck controller immediately.
            controller.locked = false;
            controller.evaluate();
        }

        if (focus) (isSoftware ? tabSoftware : tabDesign)?.focus();
    }

    tabSoftware?.addEventListener("click", () => selectTab("software"));
    tabDesign?.addEventListener("click", () => selectTab("design"));

    [tabSoftware, tabDesign].forEach((tab, i, tabs) => {
        tab?.addEventListener("keydown", (event) => {
            if (event.key === "ArrowRight" || event.key === "ArrowLeft") {
                event.preventDefault();
                const other = tabs[(i + 1) % tabs.length];
                const target = other === tabSoftware ? "software" : "design";
                selectTab(target, { focus: true });
            }
        });
    });

    /* ---------------- graphic design tab ---------------- */

    const designPanel = new DesignDetailsPanel(designPanelRoot);
    buildDesignGrid(designGridHost, design, {
        onOpenDetails: (index) => designPanel.open(design[index], null),
    });

    /* ---------------- cleanup ---------------- */

    return {
        tick() {
            tilt.commit();
            controller.tick();
        },
        destroy() {
            controller.destroy();
            tilt.destroy();
            deckHost?.removeEventListener("click", onDeckActivate);
            deckHost?.removeEventListener("keydown", onDeckActivate);
            dialog.destroy();
            deck.destroy();
            tree.destroy();
            designPanel.destroy();
            deckHost.innerHTML = "";
        },
    };
}
