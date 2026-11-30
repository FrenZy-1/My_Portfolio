/**
 * Projects section orchestrator.
 *
 * - Two tabs: "software" (tree + side-by-side card row with section-scoped
 *   wheel navigation) and "graphic-design" (visual grid + details panel).
 * - The deck's wheel interaction temporarily stops Lenis while the section is
 *   engaged and releases it at the deck boundaries — the visitor can never
 *   become trapped: wheel past the ends, Escape, the skip chip, the tree,
 *   and the prev/next buttons all provide a way out or through.
 * - Activating the focused card (click / Enter) opens the project details
 *   panel and hands input control over until it closes.
 */

import { lenis, snap } from "../lenis.js";
import { normalizeWheelDelta, prefersReducedMotion } from "../utils/prefs.js";

import { buildCard, updateCardFromGithub } from "./projectCard.js";
import { ProjectDeck } from "./projectDeck.js";
import { ProjectDetailsPanel } from "./projectDetails.js";
import { ProjectTree } from "./projectTree.js";
import { buildDesignGrid, DesignDetailsPanel } from "./designGrid.js";
import { onRepoData, parseRepoUrl, requestRepo, warmCache } from "./githubService.js";

import projectsJson from "../../data/projects/projects.json";

/* ------------------------------------------------------------------------ */
/* Scroll controller                                                        */
/* ------------------------------------------------------------------------ */

const STEP_THRESHOLD = 90;
const STEP_COOLDOWN = 425;
/** Extra settle time before re-arming the mandatory snap after a release scroll. */
const SNAP_SETTLE_EXTRA_MS = 150;

class DeckScrollController {
    constructor({ section, deck, onNext, onPrev, onEngage, onRelease, nextTarget, prevTarget }) {
        this.section = section;
        this.deck = deck;
        this.onNext = onNext;
        this.onPrev = onPrev;
        this.onEngage = onEngage;
        this.onRelease = onRelease;
        this.nextTarget = nextTarget;
        this.prevTarget = prevTarget;

        this.active = false;
        this.locked = false;
        this.accumulator = 0;
        this.direction = 0;
        this.lastStep = 0;
        this.rafId = 0;

        this.onWheel = this.onWheel.bind(this);
        this.onKeydown = this.onKeydown.bind(this);
        this.evaluate = this.evaluate.bind(this);
        this.onScroll = this.onScroll.bind(this);

        window.addEventListener("scroll", this.onScroll, { passive: true });
        window.addEventListener("wheel", this.onWheel, { passive: false });
        window.addEventListener("keydown", this.onKeydown);
        this.evaluate();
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
        if (this.rafId) return;
        this.rafId = requestAnimationFrame(() => {
            this.rafId = 0;
            this.evaluate();
        });
    }

    evaluate() {
        const covering = this.isCovering();

        if (!covering) {
            this.locked = false;
            if (this.active) this.disengage();
        } else if (!this.active && !this.locked) {
            this.engage();
        }
    }

    engage() {
        if (this.active) return;
        this.active = true;
        lenis.stop();
        this.onEngage?.();
    }

    disengage() {
        if (!this.active) return;
        this.active = false;
        lenis.start();
        this.onRelease?.(null);
    }

    /** Leave deck mode and hand control back to Lenis, optionally moving on. */
    release(direction) {
        if (!this.active) return;
        this.active = false;
        this.locked = true; // re-engage only after the section is re-entered
        lenis.start();
        this.onRelease?.(direction);

        const duration = prefersReducedMotion() ? 0 : 1.1;

        // The mandatory Snap module recomputes its target from wheel deltas
        // and would fight the programmatic release scroll (or overshoot to the
        // section after the target). Suppress it for the travel time.
        const travel = (target) => {
            if (target == null) return;
            snap.stop();
            lenis.scrollTo(target, { duration });
            window.setTimeout(() => snap.start(), duration * 1000 + SNAP_SETTLE_EXTRA_MS);
        };

        if (direction === "forward") travel(this.nextTarget);
        else if (direction === "backward") travel(this.prevTarget);
    }

    onWheel(event) {
        if (!this.active) return;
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
        if (!this.active) return;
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
        if (this.rafId) cancelAnimationFrame(this.rafId);
        window.removeEventListener("scroll", this.onScroll);
        window.removeEventListener("wheel", this.onWheel);
        window.removeEventListener("keydown", this.onKeydown);
        if (this.active) lenis.start();
    }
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

export function initProjects() {
    const section = document.getElementById("projects");
    if (!section) return { destroy() {} };

    const { software, design } = extractGroups(projectsJson);

    const tabSoftware = section.querySelector('[data-tab="software"]');
    const tabDesign = section.querySelector('[data-tab="design"]');
    const panelSoftware = section.querySelector('[data-panel="software"]');
    const panelDesign = section.querySelector('[data-panel="design"]');
    const treeHost = section.querySelector("#projTreeDiv");
    const deckHost = section.querySelector("#projCards");
    const deckCounter = section.querySelector('[data-slot="deck-counter"]');
    const deckPrev = section.querySelector('[data-action="deck-prev"]');
    const deckNext = section.querySelector('[data-action="deck-next"]');
    const skipChip = section.querySelector('[data-action="deck-skip"]');
    const statusLive = section.querySelector('[data-slot="deck-status"]');
    const designGridHost = section.querySelector('[data-slot="design-grid"]');
    const designPanelRoot = section.querySelector('[data-slot="design-panel"]');
    const projectPanelRoot = section.querySelector('[data-slot="project-panel"]');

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

    const syncChrome = (index) => {
        if (deckCounter) {
            deckCounter.innerHTML = `<span class="font-code text-[15px]">${String(index + 1).padStart(2, "0")}</span><span class="opacity-50">/${String(software.length).padStart(2, "0")}</span>`;
        }
        if (deckPrev) deckPrev.disabled = index === 0;
        if (deckNext) deckNext.disabled = index === software.length - 1;
        announce(index);
    };

    const tree = new ProjectTree(treeHost, software, {
        onSelect: (index) => deck?.goTo(index),
    });

    const deck = new ProjectDeck(deckHost, cards, {
        onSettle: (index) => {
            syncChrome(index);
            tree?.setActive(index);
        },
    });

    deckPrev?.addEventListener("click", () => deck.prev());
    deckNext?.addEventListener("click", () => deck.next());

    // Async GitHub data: fill cards as the pipeline resolves and keep the
    // latest result per repo so the details panel can show live stats.
    const githubResults = new Map();

    software.forEach((project, i) => {
        const repoKey = parseRepoUrl(project.URL);
        if (!repoKey) {
            updateCardFromGithub(cards[i], { status: "none", repo: null });
            return;
        }

        const fill = (result) => {
            githubResults.set(repoKey, result);
            updateCardFromGithub(cards[i], result);
        };
        onRepoData(repoKey, fill);
        requestRepo(repoKey).then(fill).catch(() => {
            /* failures resolve to fallback data internally */
        });
    });

    warmCache(software).catch(() => {});

    /* ---------------- scroll controller (software tab) ---------------- */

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
    });

    skipChip?.addEventListener("click", () => controller.release("forward"));

    /* ---------------- details panel (focused card) ---------------- */

    const projectPanel = new ProjectDetailsPanel(projectPanelRoot, {
        onClose: () => controller.evaluate(),
    });

    const openDetails = (index, trigger) => {
        const project = software[index];
        if (!project) return;

        // The panel owns input while it is open; hand scroll control back
        // first so the deck controller does not fight it.
        controller.disengage();

        const repoKey = parseRepoUrl(project.URL);
        projectPanel.open(
            {
                project,
                repoKey,
                github: githubResults.get(repoKey) ?? null,
                index,
                total: software.length,
            },
            trigger,
        );
    };

    // Whole-card activation: click/Enter on the focused card opens the
    // details panel; a neighbour card is focused instead. The repository
    // link inside the card keeps its own click.
    const cardFromEvent = (event) => {
        const target = event.target instanceof Element ? event.target : null;
        const card = target?.closest(".proj-card");
        return card && deckHost.contains(card) ? card : null;
    };

    deckHost.addEventListener("click", (event) => {
        const card = cardFromEvent(event);
        if (!card || event.target.closest("a")) return;

        const index = Number(card.dataset.projectIndex);
        if (index === deck.currentIndex) openDetails(index, card);
        else deck.goTo(index);
    });

    deckHost.addEventListener("keydown", (event) => {
        if (event.key !== "Enter" && event.key !== " ") return;
        const card = cardFromEvent(event);
        if (!card) return;

        event.preventDefault();
        const index = Number(card.dataset.projectIndex);
        if (index === deck.currentIndex) openDetails(index, card);
        else deck.goTo(index);
    });

    /* ---------------- tabs ---------------- */

    let activeTab = "software";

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
        destroy() {
            controller.destroy();
            deck.destroy();
            tree.destroy();
            projectPanel.destroy();
            designPanel.destroy();
            deckHost.innerHTML = "";
        },
    };
}
