/**
 * Graphic Design tab: a visual grid of design projects plus a details panel.
 *
 * Extensible entry schema (all fields optional except Name — the renderer
 * only touches the fields that exist, so content can be added later without
 * changing this code):
 *   Name        string   title
 *   Description string   short summary
 *   Logo        string   representative image path (used if no mockup)
 *   Mockup      string   mockup image path (preferred primary visual)
 *   Images      string[] gallery images (primary visual excluded)
 *   Details     string   optional longer write-up
 *   Tools       string[] tools / software used
 *   Date        string
 *   URL         string   external link
 *
 * Image paths are treated as site URLs (e.g. "/images/foo.webp"). No mockups
 * or artwork are ever fabricated: when no visual exists a deliberate
 * placeholder tile is shown instead.
 */

import gsap from "gsap";
import { escapeHtml, prefersReducedMotion } from "../utils/prefs.js";

const imageIcon = `<svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" stroke-width="1.5" stroke="currentColor" class="size-8 opacity-40" aria-hidden="true"><path stroke-linecap="round" stroke-linejoin="round" d="m2.25 15.75 5.159-5.159a2.25 2.25 0 0 1 3.182 0l5.159 5.159m-1.5-1.5 1.409-1.409a2.25 2.25 0 0 1 3.182 0l2.909 2.909M3.75 21h16.5A1.5 1.5 0 0 0 21.75 19.5V4.5A1.5 1.5 0 0 0 20.25 3H3.75A1.5 1.5 0 0 0 2.25 4.5v15A1.5 1.5 0 0 0 3.75 21Z"/></svg>`;

const closeIcon = `<svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" stroke-width="1.5" stroke="currentColor" class="size-6" aria-hidden="true"><path stroke-linecap="round" stroke-linejoin="round" d="M6 18 18 6M6 6l12 12"/></svg>`;

const externalIcon = `<svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" stroke-width="1.5" stroke="currentColor" class="size-4" aria-hidden="true"><path stroke-linecap="round" stroke-linejoin="round" d="M13.5 6H5.25A2.25 2.25 0 0 0 3 8.25v10.5A2.25 2.25 0 0 0 5.25 21h10.5A2.25 2.25 0 0 0 18 18.75V10.5m-10.5 6L21 3m0 0h-5.25M21 3v5.25"/></svg>`;

function primaryVisual(entry) {
    return entry.Mockup || entry.Logo || (Array.isArray(entry.Images) && entry.Images[0]) || null;
}

/** Build the grid (or the deliberate empty state) for the design tab. */
export function buildDesignGrid(container, entries, { onOpenDetails } = {}) {
    container.innerHTML = "";

    if (!Array.isArray(entries) || entries.length === 0) {
        container.appendChild(buildEmptyState());
        return;
    }

    const grid = document.createElement("ul");
    grid.className = "design-grid";
    grid.setAttribute("role", "list");
    grid.setAttribute("aria-label", "Graphic design projects");

    entries.forEach((entry, i) => {
        const item = document.createElement("li");
        item.className = "design-grid__item";

        const button = document.createElement("button");
        button.type = "button";
        button.className = "design-grid__tile group";
        button.dataset.index = String(i);
        button.setAttribute(
            "aria-label",
            `Open details for ${entry.Name ?? `design ${i + 1}`}`,
        );
        button.tabIndex = 0;

        const visual = primaryVisual(entry);
        if (visual) {
            const img = document.createElement("img");
            img.src = visual;
            img.alt = `${entry.Name ?? "Design project"} — visual`;
            img.loading = "lazy";
            img.decoding = "async";
            img.className = "design-grid__img";
            img.addEventListener("error", () => {
                img.replaceWith(buildMissingVisual());
            });
            button.appendChild(img);
        } else {
            button.appendChild(buildMissingVisual());
        }

        const caption = document.createElement("span");
        caption.className = "design-grid__caption";
        caption.textContent = entry.Name ?? `design-${i + 1}`;
        button.appendChild(caption);

        button.addEventListener("click", () => onOpenDetails?.(i));
        item.appendChild(button);
        grid.appendChild(item);
    });

    container.appendChild(grid);
}

function buildMissingVisual() {
    const placeholder = document.createElement("div");
    placeholder.className = "design-grid__missing";
    placeholder.innerHTML = `${imageIcon}<label class="block">no visual supplied</label>`;
    return placeholder;
}

function buildEmptyState() {
    const wrapper = document.createElement("div");
    wrapper.className = "design-empty rounded-md bg-default-bg p-6 outline outline-inherit";
    wrapper.innerHTML = `
        <pre class="design-empty__term" aria-hidden="true">$ ls ./graphic-design</pre>
        <p class="mt-2 font-code text-[15px] opacity-60">total 0</p>
        <p class="mt-4 max-w-prose text-[16px] leading-snug opacity-90">
            Nothing here yet — the grid is wired and waiting. Design work will
            surface in this space once entries are added to the data file.
        </p>
    `;
    return wrapper;
}

/* ---------------------------------------------------------------------- */
/* Details panel                                                           */
/* ---------------------------------------------------------------------- */

export class DesignDetailsPanel {
    constructor(root) {
        this.root = root;
        this.isOpen = false;
        this.lastTrigger = null;
        this.keyHandler = this.onKeydown.bind(this);

        this.root.innerHTML = "";
        this.root.setAttribute("role", "dialog");
        this.root.setAttribute("aria-modal", "true");
        this.root.setAttribute("aria-label", "Design project details");
        this.root.classList.add("design-panel");
        this.root.hidden = true;
    }

    open(entry, trigger) {
        this.lastTrigger = trigger ?? null;
        this.render(entry);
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

        const closeBtn = this.root.querySelector(".design-panel__close");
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
    }

    render(entry) {
        const visual = primaryVisual(entry);
        const gallery = (Array.isArray(entry.Images) ? entry.Images : []).filter(
            (src) => src && src !== visual,
        );
        const tools = Array.isArray(entry.Tools) ? entry.Tools : [];

        const galleryMarkup = gallery.length
            ? `<div class="design-panel__gallery" aria-label="Project gallery">
                ${gallery
                    .map(
                        (src) =>
                            `<img src="${escapeHtml(src)}" alt="${escapeHtml(
                                `${entry.Name ?? "Project"} — additional visual`,
                            )}" loading="lazy" decoding="async" class="design-panel__gallery-img" />`,
                    )
                    .join("")}
            </div>`
            : visual
                ? `<label class="block pt-2">only the primary visual is available for this project</label>`
                : "";

        this.root.innerHTML = `
            <div class="design-panel__inner flex h-full flex-col gap-y-5 overflow-y-auto bg-default-bg p-5 outline outline-inherit" data-lenis-prevent>
                <header class="flex items-start justify-between gap-x-4">
                    <div>
                        <h3>${escapeHtml(entry.Name ?? "Untitled")}</h3>
                        ${entry.Date ? `<label class="mt-1 block">${escapeHtml(entry.Date)}</label>` : ""}
                    </div>
                    <button type="button" class="design-panel__close" aria-label="Close details panel">
                        ${closeIcon}
                    </button>
                </header>

                ${
                    visual
                        ? `<img src="${escapeHtml(visual)}" alt="${escapeHtml(
                                `${entry.Name ?? "Project"} — primary visual`,
                            )}" class="design-panel__primary" decoding="async" />`
                        : buildMissingVisual().outerHTML
                }

                <p class="text-[16px] leading-snug opacity-90">${escapeHtml(entry.Description ?? "")}</p>

                ${
                    entry.Details
                        ? `<div class="design-panel__details">
                            <h4 class="text-xl">Details</h4>
                            <p class="mt-2 text-[15px] leading-relaxed opacity-85">${escapeHtml(entry.Details)}</p>
                        </div>`
                        : ""
                }

                ${
                    tools.length
                        ? `<div>
                            <h4 class="text-xl">Tools</h4>
                            <div class="mt-2 flex flex-wrap gap-x-2 gap-y-2">
                                ${tools
                                    .map(
                                        (tool) =>
                                            `<span class="design-panel__tool">${escapeHtml(tool)}</span>`,
                                    )
                                    .join("")}
                            </div>
                        </div>`
                        : ""
                }

                ${galleryMarkup}

                ${
                    entry.URL
                        ? `<a class="proj-card__link mt-auto w-fit" href="${escapeHtml(entry.URL)}" target="_blank" rel="noopener noreferrer">
                            view project ${externalIcon}
                            <span class="sr-only">(opens in a new tab)</span>
                        </a>`
                        : ""
                }
            </div>
        `;

        this.root.querySelector(".design-panel__close")?.addEventListener("click", () => this.close());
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
