/**
 * Skills section: a Hyprland-inspired tiling window manager simulation.
 *
 * Four category windows tile a deliberate asymmetric grid, wrapped in a
 * waybar-style top bar. Desktop gets focus-follows-mouse; touch devices use
 * tap-to-focus. Keybinding hints (SUPER+1..4) double as real keyboard
 * shortcuts when focus is inside the section. Clicking a focused window's
 * maximize affordance (or pressing Enter) toggles a Hyprland-style maximize
 * with a FLIP-animated reflow.
 *
 * Content is fully data-driven from skills.json; no proficiency ratings are
 * rendered because none exist in the source data.
 */

import gsap from "gsap";

import { escapeHtml, hasFinePointer, onMotionPreferenceChange, prefersReducedMotion } from "../utils/prefs.js";

import skillsJson from "../../data/skills/skills.json";

export function initSkills() {
    const desktop = document.getElementById("skillsDesktop");
    if (!desktop) return { destroy() {} };

    const groups = Array.isArray(skillsJson.groups) ? skillsJson.groups : [];
    if (groups.length === 0) return { destroy() {} };

    let focusedId = groups[0].id;
    let maximizedId = null;
    const windows = [];

    /* ---------------- build ---------------- */

    const bar = document.createElement("div");
    bar.className = "hypr-bar";
    bar.innerHTML = `
        <span class="hypr-bar__host font-code text-[13px]">frenzy_1@portfolio</span>
        <div class="hypr-bar__workspaces" role="toolbar" aria-label="Skill category workspaces">
            ${groups
                .map(
                    (group) =>
                        `<button type="button" class="hypr-bar__ws font-code" data-workspace="${escapeHtml(
                            group.id,
                        )}" aria-label="Focus ${escapeHtml(group.title)}">${escapeHtml(group.workspace)}</button>`,
                )
                .join("")}
        </div>
        <span class="hypr-bar__hint font-code text-[13px] opacity-60" aria-hidden="true">SUPER+1..4</span>
    `;
    desktop.appendChild(bar);

    const grid = document.createElement("div");
    grid.className = "hypr-grid";

    groups.forEach((group) => {
        const win = document.createElement("article");
        win.className = `hypr-win ${group.windowClass ?? ""}`;
        win.dataset.window = group.id;
        win.tabIndex = 0;
        win.setAttribute("role", "group");
        win.setAttribute("aria-label", `${group.title} — ${group.skills.length} skills`);

        win.innerHTML = `
            <header class="hypr-win__titlebar">
                <span class="hypr-win__title font-code text-[14px]">~${escapeHtml(group.path)}</span>
                <span class="hypr-win__controls">
                    <span class="hypr-win__keys font-code text-[12px]" aria-hidden="true">SUPER+${escapeHtml(group.workspace)}</span>
                    <button type="button" class="hypr-win__maximize" aria-label="Toggle maximize for ${escapeHtml(
                        group.title,
                    )}" aria-pressed="false">
                        <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" stroke-width="1.5" stroke="currentColor" class="size-4" aria-hidden="true">
                            <path stroke-linecap="round" stroke-linejoin="round" d="M3.75 3.75v4.5m0-4.5h4.5m-4.5 0L9 9M3.75 20.25v-4.5m0 4.5h4.5m-4.5 0L9 15M20.25 3.75h-4.5m4.5 0v4.5m0-4.5L15 9m5.25 11.25h-4.5m4.5 0v-4.5m0 4.5L15 15" />
                        </svg>
                    </button>
                </span>
            </header>
            <div class="hypr-win__body">
                <code class="hypr-win__cmd font-code text-[14px]" aria-hidden="true">$ ls ${escapeHtml(group.path)}/</code>
                <ul class="hypr-win__skills" aria-label="${escapeHtml(group.title)}">
                    ${group.skills
                        .map((skill) => `<li class="hypr-chip font-code">${escapeHtml(skill)}</li>`)
                        .join("")}
                </ul>
            </div>
        `;

        grid.appendChild(win);
        windows.push({ group, win });
    });

    desktop.appendChild(grid);

    const foot = document.createElement("div");
    foot.className = "hypr-foot font-code text-[13px] opacity-60";
    foot.setAttribute("aria-hidden", "true");
    foot.textContent = "↑↓←→ focus · 1..4 jump · enter maximize · esc restore";
    desktop.appendChild(foot);

    /* ---------------- state ---------------- */

    const findWin = (id) => windows.find((w) => w.group.id === id);

    function paint() {
        windows.forEach(({ group, win }) => {
            const focused = group.id === focusedId;
            win.classList.toggle("is-focused", focused);
            win.classList.toggle("is-muted", maximizedId !== null && !focused);

            const maxBtn = win.querySelector(".hypr-win__maximize");
            if (maxBtn) {
                const isMax = maximizedId === group.id;
                maxBtn.setAttribute("aria-pressed", String(isMax));
            }
        });

        bar.querySelectorAll("[data-workspace]").forEach((btn) => {
            btn.classList.toggle("is-active", btn.dataset.workspace === focusedId);
        });
    }

    function focusWindow(id, { viaKeyboard = false } = {}) {
        if (!findWin(id)) return;
        focusedId = id;
        paint();

        if (viaKeyboard || prefersReducedMotion()) {
            const win = findWin(id)?.win;
            if (viaKeyboard) win?.focus({ preventScroll: true });
            return;
        }

        windows.forEach(({ group, win }) => {
            gsap.to(win, {
                y: group.id === focusedId ? -4 : 0,
                scale: group.id === focusedId ? 1.008 : 1,
                duration: 0.28,
                ease: "power2.out",
                overwrite: "auto",
            });
        });
    }

    function toggleMaximize(id) {
        if (!findWin(id)) return;

        if (maximizedId === id) {
            restoreMaximized();
        } else {
            restoreMaximized({ silent: true });
            maximizedId = id;
            maximizeWindow(id);
        }

        paint();
    }

    /**
     * Hyprland-style maximize: the window is lifted out of the grid flow and
     * resized to cover the whole desktop (hand-rolled FLIP, so siblings keep
     * their slots without layout jumps). On restore it animates back.
     */
    function maximizeWindow(id) {
        const { win } = findWin(id);
        const gridRect = grid.getBoundingClientRect();
        const rect = win.getBoundingClientRect();

        // Freeze the desktop height so pulling the window out of flow does
        // not collapse the grid mid-animation.
        grid.style.minHeight = `${grid.offsetHeight}px`;

        // An absolutely positioned grid child with a definite grid placement
        // uses its grid AREA as the containing block — clear the placement so
        // left/top/width/height resolve against the whole desktop.
        win.style.gridColumn = "auto";
        win.style.gridRow = "auto";

        const from = {
            position: "absolute",
            zIndex: 30,
            left: rect.left - gridRect.left,
            top: rect.top - gridRect.top,
            width: rect.width,
            height: rect.height,
        };
        const to = {
            left: 0,
            top: 0,
            width: gridRect.width,
            height: gridRect.height,
        };

        win.classList.add("is-maximized");

        if (prefersReducedMotion()) {
            gsap.set(win, { ...from, ...to });
            return;
        }

        gsap.fromTo(win, from, { ...to, duration: 0.5, ease: "power3.inOut", onComplete: fitMaximized });
    }

    function restoreMaximized({ silent = false } = {}) {
        if (maximizedId === null) return;
        const { win } = findWin(maximizedId);
        const previousId = maximizedId;
        maximizedId = null;

        if (!win || !win.classList.contains("is-maximized")) return;

        const gridRect = grid.getBoundingClientRect();
        const current = win.getBoundingClientRect();

        // Measure the natural flow position: clear the maximized styling
        // (including the inline transform state) before reading the rect.
        win.classList.remove("is-maximized");
        win.style.gridColumn = "";
        win.style.gridRow = "";
        gsap.set(win, {
            position: "static",
            left: "auto",
            top: "auto",
            width: "auto",
            height: "auto",
            zIndex: "auto",
        });
        const target = win.getBoundingClientRect();

        // The return animation also runs out of flow — keep placement cleared
        // until the cleanup restores the window to its grid slot.
        win.style.gridColumn = "auto";
        win.style.gridRow = "auto";

        const cleanup = () => {
            gsap.set(win, { clearProps: "position,zIndex,left,top,width,height" });
            win.style.gridColumn = "";
            win.style.gridRow = "";
            grid.style.minHeight = "";
        };

        if (prefersReducedMotion()) {
            cleanup();
            return;
        }

        gsap.fromTo(
            win,
            {
                position: "absolute",
                zIndex: 30,
                left: current.left - gridRect.left,
                top: current.top - gridRect.top,
                width: current.width,
                height: current.height,
            },
            {
                left: target.left - gridRect.left,
                top: target.top - gridRect.top,
                width: target.width,
                height: target.height,
                duration: silent ? 0 : 0.5,
                ease: "power3.inOut",
                onComplete: () => {
                    cleanup();
                    if (!silent) findWin(previousId)?.win.focus({ preventScroll: true });
                },
            },
        );
    }

    /** Keep the maximized window fitted to the desktop on viewport resizes. */
    function fitMaximized() {
        if (maximizedId === null) return;
        const { win } = findWin(maximizedId);
        if (!win) return;
        gsap.set(win, {
            left: 0,
            top: 0,
            width: grid.getBoundingClientRect().width,
            height: grid.getBoundingClientRect().height,
        });
    }

    function restoreAll() {
        if (maximizedId === null) return;
        restoreMaximized();
        paint();
    }

    /* ---------------- events ---------------- */

    windows.forEach(({ group, win }) => {
        // Focus-follows-mouse on precise pointers.
        if (hasFinePointer() && !prefersReducedMotion()) {
            win.addEventListener("pointerenter", () => focusWindow(group.id));
        }

        win.addEventListener("focus", () => focusWindow(group.id));

        win.addEventListener("click", (event) => {
            if (event.target.closest(".hypr-win__maximize")) return;
            focusWindow(group.id);
        });

        win.querySelector(".hypr-win__maximize")?.addEventListener("click", (event) => {
            event.stopPropagation();
            toggleMaximize(group.id);
        });

        win.addEventListener("keydown", (event) => {
            if (event.key === "Enter" || event.key === " ") {
                if (event.target === win) {
                    event.preventDefault();
                    toggleMaximize(group.id);
                }
                return;
            }
            if (event.key === "Escape") {
                event.preventDefault();
                restoreAll();
                return;
            }
            if (/^[1-4]$/.test(event.key)) {
                const target = groups[Number(event.key) - 1];
                if (target) {
                    event.preventDefault();
                    focusWindow(target.id, { viaKeyboard: true });
                }
                return;
            }

            const currentIndex = windows.findIndex((w) => w.group.id === group.id);
            let nextIndex = null;
            if (event.key === "ArrowRight" || event.key === "ArrowDown") {
                nextIndex = (currentIndex + 1) % windows.length;
            } else if (event.key === "ArrowLeft" || event.key === "ArrowUp") {
                nextIndex = (currentIndex - 1 + windows.length) % windows.length;
            }

            if (nextIndex !== null) {
                event.preventDefault();
                focusWindow(windows[nextIndex].group.id, { viaKeyboard: true });
            }
        });
    });

    bar.querySelectorAll("[data-workspace]").forEach((btn) => {
        btn.addEventListener("click", () => {
            focusWindow(btn.dataset.workspace, { viaKeyboard: false });
            findWin(btn.dataset.workspace)?.win.focus({ preventScroll: true });
        });
    });

    const onViewportResize = () => fitMaximized();
    window.addEventListener("resize", onViewportResize, { passive: true });

    /* ---------------- motion preference handling ---------------- */

    const unsubMotion = onMotionPreferenceChange(() => {
        windows.forEach(({ win }) => gsap.killTweensOf(win));
        windows.forEach(({ win }) => gsap.set(win, { clearProps: "y,scale" }));
    });

    paint();

    return {
        destroy() {
            unsubMotion();
            window.removeEventListener("resize", onViewportResize);
            windows.forEach(({ win }) => gsap.killTweensOf(win));
            desktop.innerHTML = "";
        },
    };
}
