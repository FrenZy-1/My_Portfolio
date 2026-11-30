/**
 * Renderer for a single software project card.
 *
 * The card renders instantly from projects.json fields; GitHub statistics
 * (stars, forks, top-3 language percentage bars) fill in asynchronously via
 * the githubService pipeline. When data is unavailable, honest placeholder
 * states are rendered — fabricated statistics never appear.
 *
 * Card interaction model (the deck owns positions):
 *   - the focused card is clickable / Enter-activatable and opens the
 *     project details panel (delegated in projectsSection.js);
 *   - a neighbour card click focuses it instead;
 *   - the repository link inside the card keeps its own click.
 */

import { escapeHtml } from "../utils/prefs.js";
import { languagePercentages } from "./githubService.js";

const starIcon = `<svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" stroke-width="1.5" stroke="currentColor" class="size-4" aria-hidden="true"><path stroke-linecap="round" stroke-linejoin="round" d="M11.48 3.499a.562.562 0 0 1 1.04 0l2.125 5.111a.563.563 0 0 0 .475.345l5.518.442c.499.04.701.663.321.988l-4.204 3.602a.563.563 0 0 0-.182.557l1.285 5.385a.562.562 0 0 1-.84.61l-4.725-2.885a.562.562 0 0 0-.586 0L6.982 20.54a.562.562 0 0 1-.84-.61l1.285-5.386a.562.562 0 0 0-.182-.557l-4.204-3.602a.562.562 0 0 1 .321-.988l5.518-.442a.563.563 0 0 0 .475-.345L11.48 3.5Z"/></svg>`;

const forkIcon = `<svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" stroke-width="1.5" stroke="currentColor" class="size-4" aria-hidden="true"><path stroke-linecap="round" stroke-linejoin="round" d="M7.217 10.907a2.25 2.25 0 1 0 0 2.186m0-2.186c.18.324.283.696.283 1.093s-.103.77-.283 1.093m0-2.186 9.566-5.196M20.75 15.75a2.25 2.25 0 1 1-2.185-2.805m0 0a2.25 2.25 0 1 0 2.185-2.805m-2.185 2.805-8.381 4.56m0 0a2.25 2.25 0 1 1-2.828 2.186c0-.396.103-.77.283-1.094m0 0 2.545-1.378"/></svg>`;

const externalIcon = `<svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" stroke-width="1.5" stroke="currentColor" class="size-4" aria-hidden="true"><path stroke-linecap="round" stroke-linejoin="round" d="M13.5 6H5.25A2.25 2.25 0 0 0 3 8.25v10.5A2.25 2.25 0 0 0 5.25 21h10.5A2.25 2.25 0 0 0 18 18.75V10.5m-10.5 6L21 3m0 0h-5.25M21 3v5.25"/></svg>`;

function pad(num) {
    return String(num).padStart(2, "0");
}

/** Short display path for the repo, terminal style. */
function repoPath(repoKey) {
    return repoKey ? `~/repos/${repoKey}` : "~/repos/unpublished";
}

function statChip(icon, value, label) {
    return `
        <span class="flex items-center gap-x-1.5" data-stat="${label}">
            ${icon}
            <span class="proj-card__stat-value font-code text-[15px]">${escapeHtml(value)}</span>
            <span class="sr-only">${escapeHtml(label)}</span>
        </span>
    `;
}

/** Top-3 language percentage bars from /languages byte counts. */
export function languageBars(languages) {
    const top = languagePercentages(languages, 3);
    if (top.length === 0) return null;

    const rows = top
        .map(
            (lang) => `
            <div class="proj-card__lang-row" role="listitem">
                <span class="proj-card__lang-name">${escapeHtml(lang.name)}</span>
                <span class="proj-card__lang-bar" aria-hidden="true">
                    <span class="proj-card__lang-fill" style="width: ${lang.percent}%"></span>
                </span>
                <span class="proj-card__lang-pct">${lang.percent}%</span>
            </div>
        `,
        )
        .join("");

    return `<div class="proj-card__langs" role="list" aria-label="Top languages (byte share)">${rows}</div>`;
}

function detectedTags(detected) {
    if (!detected || detected.length === 0) return null;
    const chips = detected
        .slice(0, 3)
        .map((lang) => `<span class="proj-card__lang-tag">${escapeHtml(lang)}</span>`)
        .join("");
    return `<div class="proj-card__langs proj-card__langs--tags" aria-label="Detected languages">${chips}</div>`;
}

/**
 * Build the card DOM for one project.
 * @param {object} project  Entry from projects.json.
 * @param {number} index    Zero-based position.
 * @param {number} total    Total number of software projects.
 */
export function buildCard(project, index, total) {
    const card = document.createElement("article");
    card.className =
        "proj-card absolute flex h-fit w-[min(33rem,78vw)] flex-col gap-y-5 overflow-hidden rounded-lg bg-default-bg p-5 outline outline-inherit will-change-transform";
    card.dataset.projectIndex = String(index);
    card.dataset.name = project.Name ?? "";
    card.tabIndex = 0;
    card.setAttribute("aria-haspopup", "dialog");
    card.setAttribute(
        "aria-label",
        `${project.Name ?? `project ${index + 1}`} — Enter opens details, arrow keys move the deck`,
    );

    const hasRepo = Boolean(project.URL);
    const repoKey = hasRepo ? extractRepoKey(project.URL) : null;

    card.innerHTML = `
        <div class="proj-card__glare" aria-hidden="true"></div>

        <header class="relative flex items-start justify-between gap-x-4">
            <div class="min-w-0">
                <h3 class="truncate-none leading-tight">${escapeHtml(project.Name)}</h3>
                <label class="block truncate">${escapeHtml(repoPath(repoKey))}</label>
            </div>
            <div class="shrink-0 text-end">
                <span class="proj-card__index font-code text-[15px]">${pad(index + 1)}<span class="opacity-50">/${pad(total)}</span></span>
                <label class="block">${escapeHtml(project.Date ?? "")}</label>
            </div>
        </header>

        <p class="relative text-[16px] leading-snug opacity-90">${escapeHtml(project.Description ?? "")}</p>

        <div class="relative flex flex-wrap items-center gap-x-5 gap-y-2 proj-card__stats" aria-label="Repository statistics">
            ${statChip(starIcon, "—", "stars")}
            ${statChip(forkIcon, "—", "forks")}
            <span class="proj-card__lang-tag proj-card__lang-tag--pending" data-slot="primary-lang">…</span>
        </div>

        <div class="relative" data-slot="languages"></div>

        <footer class="relative mt-1 flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
            ${
                hasRepo
                    ? `<a class="proj-card__link" href="${escapeHtml(project.URL)}" target="_blank" rel="noopener noreferrer">
                        repository ${externalIcon}
                        <span class="sr-only">(opens in a new tab)</span>
                    </a>`
                    : `<span class="proj-card__no-repo">no public repository link</span>`
            }
            <span class="proj-card__source-chip hidden" data-slot="source-chip"></span>
        </footer>
    `;

    return card;
}

function extractRepoKey(url) {
    try {
        const parsed = new URL(url.trim());
        if (!/^(www\.)?github\.com$/i.test(parsed.hostname)) return null;
        const segments = parsed.pathname.split("/").filter(Boolean);
        if (segments.length < 2) return null;
        return `${segments[0]}/${segments[1].replace(/\.git$/i, "")}`;
    } catch {
        return null;
    }
}

const SOURCE_LABELS = {
    offline: "snapshot data",
    stale: "cached data",
    cache: "cached data",
};

/**
 * Fill a card with resolved GitHub data. Called from the section when the
 * githubService pipeline resolves (which may be immediately, from cache).
 */
export function updateCardFromGithub(card, result) {
    if (!card || !result) return;

    const stats = card.querySelector(".proj-card__stats");
    const langsSlot = card.querySelector('[data-slot="languages"]');
    const sourceChip = card.querySelector('[data-slot="source-chip"]');
    const langTag = card.querySelector('[data-slot="primary-lang"]');

    const repo = result.repo;

    if (repo) {
        const stars = Number.isFinite(repo.stargazers_count)
            ? String(repo.stargazers_count)
            : null;
        const forks = Number.isFinite(repo.forks_count) ? String(repo.forks_count) : null;

        const starSlot = stats?.querySelector('[data-stat="stars"] .proj-card__stat-value');
        const forkSlot = stats?.querySelector('[data-stat="forks"] .proj-card__stat-value');
        if (starSlot && stars) starSlot.textContent = stars;
        if (forkSlot && forks) forkSlot.textContent = forks;

        if (repo.language && langTag) {
            langTag.textContent = repo.language;
            langTag.classList.remove("proj-card__lang-tag--pending");
        }
    } else {
        // No repository data at all (local project / not found / error).
        if (stats) {
            stats
                .querySelectorAll('[data-stat]')
                .forEach((el) => el.classList.add("hidden"));
        }
        if (langTag) {
            langTag.textContent = "stats unavailable";
            langTag.classList.remove("proj-card__lang-tag--pending");
        }
    }

    if (langsSlot) {
        const bars = languageBars(result.languages);
        if (bars) {
            langsSlot.innerHTML = bars;
        } else {
            const tags = detectedTags(result.detectedLanguages);
            if (tags) {
                // Real languages detected in the snapshot, but byte counts are
                // only available live — tags without percentages, honestly.
                langsSlot.innerHTML =
                    tags + `<label class="relative block pt-1">language share available when online</label>`;
            } else if (result.status === "none") {
                langsSlot.innerHTML = "";
            } else {
                langsSlot.innerHTML = `<label class="relative block">language data unavailable</label>`;
            }
        }
    }

    if (sourceChip) {
        const label = SOURCE_LABELS[result.status];
        if (label && (result.status === "offline" || result.status === "stale")) {
            sourceChip.textContent = label;
            sourceChip.classList.remove("hidden");
        }
    }
}
