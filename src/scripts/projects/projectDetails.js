/**
 * Details panel for software projects — opens when the focused deck card is
 * activated (click or Enter). Slides in from the right on desktop, full
 * width on mobile, mirroring the design tab's panel behaviour.
 *
 * Content is data-driven with an extensible schema, so fleshing the panel
 * out later never touches this code:
 *   Name        string   title (required in practice)
 *   Description string   short summary
 *   URL         string   repository link
 *   Date        string
 *   Details     string   optional long-form write-up (future)
 *   Tools       string[] optional tool / stack chips (future)
 *   Images      string[] optional gallery (future)
 *
 * Anything not present renders as an honest placeholder instead of fabricated
 * content — the same rule the rest of the section follows.
 */

import gsap from "gsap";
import { escapeHtml, prefersReducedMotion } from "../utils/prefs.js";
import { languageBars } from "./projectCard.js";

const closeIcon = `<svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" stroke-width="1.5" stroke="currentColor" class="size-6" aria-hidden="true"><path stroke-linecap="round" stroke-linejoin="round" d="M6 18 18 6M6 6l12 12"/></svg>`;

const externalIcon = `<svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" stroke-width="1.5" stroke="currentColor" class="size-4" aria-hidden="true"><path stroke-linecap="round" stroke-linejoin="round" d="M13.5 6H5.25A2.25 2.25 0 0 0 3 8.25v10.5A2.25 2.25 0 0 0 5.25 21h10.5A2.25 2.25 0 0 0 18 18.75V10.5m-10.5 6L21 3m0 0h-5.25M21 3v5.25"/></svg>`;

const starIcon = `<svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" stroke-width="1.5" stroke="currentColor" class="size-4" aria-hidden="true"><path stroke-linecap="round" stroke-linejoin="round" d="M11.48 3.499a.562.562 0 0 1 1.04 0l2.125 5.111a.563.563 0 0 0 .475.345l5.518.442c.499.04.701.663.321.988l-4.204 3.602a.563.563 0 0 0-.182.557l1.285 5.385a.562.562 0 0 1-.84.61l-4.725-2.885a.562.562 0 0 0-.586 0L6.982 20.54a.562.562 0 0 1-.84-.61l1.285-5.386a.562.562 0 0 0-.182-.557l-4.204-3.602a.562.562 0 0 1 .321-.988l5.518-.442a.563.563 0 0 0 .475-.345L11.48 3.5Z"/></svg>`;

const forkIcon = `<svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" stroke-width="1.5" stroke="currentColor" class="size-4" aria-hidden="true"><path stroke-linecap="round" stroke-linejoin="round" d="M7.217 10.907a2.25 2.25 0 1 0 0 2.186m0-2.186c.18.324.283.696.283 1.093s-.103.77-.283 1.093m0-2.186 9.566-5.196M20.75 15.75a2.25 2.25 0 1 1-2.185-2.805m0 0a2.25 2.25 0 1 0 2.185-2.805m-2.185 2.805-8.381 4.56m0 0a2.25 2.25 0 1 1-2.828 2.186c0-.396.103-.77.283-1.094m0 0 2.545-1.378"/></svg>`;

function pad(num) {
    return String(num).padStart(2, "0");
}

function repoPath(repoKey) {
    return repoKey ? `~/repos/${repoKey}` : "~/repos/unpublished";
}

export class ProjectDetailsPanel {
    /**
     * @param {HTMLElement} root  Empty container inside #projects
     * @param {{ onClose?: () => void }} callbacks
     */
    constructor(root, { onClose } = {}) {
        this.root = root;
        this.onClose = onClose;
        this.isOpen = false;
        this.lastTrigger = null;
        this.keyHandler = this.onKeydown.bind(this);

        this.root.innerHTML = "";
        this.root.setAttribute("role", "dialog");
        this.root.setAttribute("aria-modal", "true");
        this.root.setAttribute("aria-label", "Project details");
        this.root.classList.add("proj-panel");
        this.root.hidden = true;
    }

    /**
     * @param {{ project: object, repoKey: string|null, github: object|null,
     *           index: number, total: number }} payload
     * @param {HTMLElement} [trigger] element to restore focus to on close
     */
    open({ project, repoKey, github, index, total }, trigger) {
        this.lastTrigger = trigger ?? null;
        this.render({ project, repoKey, github, index, total });
        this.root.hidden = false;
        this.isOpen = true;

        document.addEventListener("keydown", this.keyHandler);

        // Lock page scroll while the panel is open.
        this.previousOverflow = document.body.style.overflow;
        document.body.style.overflow = "hidden";

        if (prefersReducedMotion()) {
            gsap.set(this.root, { xPercent: 0, opacity: 1 });
        } else {
            gsap.fromTo(
                this.root,
                { xPercent: 105, opacity: 0.4 },
                { xPercent: 0, opacity: 1, duration: 0.45, ease: "power3.out" },
            );
        }

        const closeBtn = this.root.querySelector(".proj-panel__close");
        closeBtn?.focus();
    }

    close() {
        if (!this.isOpen) return;
        this.isOpen = false;

        document.removeEventListener("keydown", this.keyHandler);
        document.body.style.overflow = this.previousOverflow ?? "";

        const finish = () => {
            this.root.hidden = true;
        };

        if (prefersReducedMotion()) {
            finish();
        } else {
            gsap.to(this.root, {
                xPercent: 105,
                opacity: 0,
                duration: 0.32,
                ease: "power2.in",
                onComplete: finish,
            });
        }

        this.lastTrigger?.focus?.();
        this.lastTrigger = null;
        this.onClose?.();
    }

    render({ project, repoKey, github, index, total }) {
        const repo = github?.repo ?? null;
        const details = typeof project.Details === "string" ? project.Details.trim() : "";
        const tools = Array.isArray(project.Tools) ? project.Tools : [];
        const images = Array.isArray(project.Images)
            ? project.Images.filter((src) => typeof src === "string" && src)
            : [];

        const statsRow =
            repo && (Number.isFinite(repo.stargazers_count) || Number.isFinite(repo.forks_count))
                ? `
                <div class="proj-panel__stats flex flex-wrap items-center gap-x-5 gap-y-2" aria-label="Repository statistics">
                    ${
                        Number.isFinite(repo.stargazers_count)
                            ? `<span class="flex items-center gap-x-1.5">${starIcon}
                                <span class="font-code text-[15px]">${repo.stargazers_count}</span>
                                <span class="sr-only">stars</span></span>`
                            : ""
                    }
                    ${
                        Number.isFinite(repo.forks_count)
                            ? `<span class="flex items-center gap-x-1.5">${forkIcon}
                                <span class="font-code text-[15px]">${repo.forks_count}</span>
                                <span class="sr-only">forks</span></span>`
                            : ""
                    }
                    ${repo.language ? `<span class="proj-card__lang-tag">${escapeHtml(repo.language)}</span>` : ""}
                </div>`
                : "";

        const bars = languageBars(github?.languages ?? null);
        const languagesBlock = bars
            ? bars
            : `<label class="block">language data unavailable</label>`;

        // Extensible body: renders only the sections that exist in the data.
        const detailsBlock = details
            ? `
            <div class="proj-panel__section">
                <h4>Details</h4>
                <p class="mt-2 text-[15px] leading-relaxed opacity-85">${escapeHtml(details)}</p>
            </div>`
            : "";

        const toolsBlock = tools.length
            ? `
            <div class="proj-panel__section">
                <h4>Tools</h4>
                <div class="mt-2 flex flex-wrap gap-x-2 gap-y-2">
                    ${tools.map((tool) => `<span class="proj-card__lang-tag">${escapeHtml(tool)}</span>`).join("")}
                </div>
            </div>`
            : "";

        const galleryBlock = images.length
            ? `
            <div class="proj-panel__gallery" aria-label="Project gallery">
                ${images
                    .map(
                        (src) =>
                            `<img src="${escapeHtml(src)}" alt="${escapeHtml(
                                `${project.Name ?? "Project"} — additional visual`,
                            )}" loading="lazy" decoding="async" class="design-panel__gallery-img" />`,
                    )
                    .join("")}
            </div>`
            : "";

        // Honest placeholder until the panel gets its full write-up.
        const placeholderBlock =
            !detailsBlock && !toolsBlock && !galleryBlock
                ? `
            <div class="proj-panel__pending rounded-md bg-default-label-bg p-4">
                <pre class="proj-panel__pending-cmd" aria-hidden="true">$ cat details.md</pre>
                <p class="mt-1.5 font-code text-[14px] opacity-70">
                    full write-up pending &mdash; this panel is the home for the
                    deep dive on ${escapeHtml(project.Name ?? "this project")}.
                </p>
            </div>`
                : "";

        this.root.innerHTML = `
            <div class="proj-panel__inner flex h-full flex-col gap-y-5 overflow-y-auto bg-default-bg p-5 outline outline-inherit" data-lenis-prevent>
                <header class="flex items-start justify-between gap-x-4">
                    <div class="min-w-0">
                        <h3 class="truncate-none leading-tight">${escapeHtml(project.Name ?? "Untitled")}</h3>
                        <label class="mt-1 block truncate">${escapeHtml(repoPath(repoKey))}</label>
                    </div>
                    <button type="button" class="proj-panel__close" aria-label="Close details panel">
                        ${closeIcon}
                    </button>
                </header>

                <div class="flex items-center justify-between gap-x-4">
                    <span class="proj-card__index font-code text-[15px]">${pad(index + 1)}<span class="opacity-50">/${pad(total)}</span></span>
                    ${project.Date ? `<label class="block">${escapeHtml(project.Date)}</label>` : ""}
                </div>

                <p class="text-[16px] leading-snug opacity-90">${escapeHtml(project.Description ?? "")}</p>

                ${statsRow}
                ${languagesBlock}

                ${detailsBlock}
                ${toolsBlock}
                ${galleryBlock}
                ${placeholderBlock}

                ${
                    project.URL
                        ? `<a class="proj-card__link mt-auto w-fit" href="${escapeHtml(project.URL)}" target="_blank" rel="noopener noreferrer">
                            repository ${externalIcon}
                            <span class="sr-only">(opens in a new tab)</span>
                        </a>`
                        : `<span class="proj-card__no-repo">no public repository link</span>`
                }
            </div>
        `;

        this.root.querySelector(".proj-panel__close")?.addEventListener("click", () => this.close());
        // Broken image URLs collapse to nothing rather than showing broken art.
        this.root.querySelectorAll("img").forEach((img) =>
            img.addEventListener("error", () => img.remove()),
        );
    }

    onKeydown(event) {
        if (!this.isOpen) return;
        if (event.key === "Escape") {
            event.preventDefault();
            this.close();
            return;
        }

        // Minimal focus trap: cycle Tab within the panel.
        if (event.key === "Tab") {
            const focusables = this.root.querySelectorAll(
                'button, a[href], img[tabindex], [tabindex]:not([tabindex="-1"])',
            );
            if (focusables.length === 0) {
                event.preventDefault();
                return;
            }
            const first = focusables[0];
            const last = focusables[focusables.length - 1];
            if (event.shiftKey && document.activeElement === first) {
                event.preventDefault();
                last.focus();
            } else if (!event.shiftKey && document.activeElement === last) {
                event.preventDefault();
                first.focus();
            }
        }
    }

    destroy() {
        document.removeEventListener("keydown", this.keyHandler);
        document.body.style.overflow = "";
        this.root.innerHTML = "";
        this.root.hidden = true;
        this.isOpen = false;
    }
}
