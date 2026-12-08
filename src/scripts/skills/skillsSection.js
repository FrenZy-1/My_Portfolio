/**
 * Skills section: a small Hyprland-inspired window manager.
 *
 * Windows are closable and reopenable from a floating taskbar. Visible tiled
 * windows are placed by a pure dwindle solver; closed windows are hidden and
 * the remaining tiles reflow without gaps. Desktop uses absolute geometry so
 * floating/maximized windows can share the same stage in later steps; mobile
 * falls back to normal document flow.
 */

import { escapeHtml, hasFinePointer } from "../utils/prefs.js";
import { computeDwindleLayout } from "./windowLayout.js";

import skillsJson from "../../data/skills/skills.json";

export function initSkills() {
    const desktop = document.getElementById("skillsDesktop");
    if (!desktop) return { destroy() {} };

    const groups = Array.isArray(skillsJson.groups) ? skillsJson.groups : [];
    if (groups.length === 0) return { destroy() {} };

    const items = new Map(
        groups.map((group) => [group.id, { closed: false, floating: null }]),
    );
    let focusedId = groups[0].id;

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
        <span class="hypr-bar__hint font-code text-[13px] opacity-60" aria-hidden="true">1..${groups.length} focus</span>
    `;
    desktop.appendChild(bar);

    const taskbar = document.createElement("div");
    taskbar.className = "hypr-taskbar";
    taskbar.setAttribute("role", "toolbar");
    taskbar.setAttribute("aria-label", "Skill windows");
    taskbar.innerHTML = groups
        .map(
            (group) => `
                <button type="button" class="hypr-taskbar__item font-code" data-task-window="${escapeHtml(
                    group.id,
                )}" aria-label="Open ${escapeHtml(group.title)}" aria-pressed="false">
                    ${escapeHtml(group.workspace)}
                </button>
            `,
        )
        .join("");
    taskbar.hidden = true;
    desktop.appendChild(taskbar);

    const grid = document.createElement("div");
    grid.className = "hypr-grid";

    const windows = groups.map((group) => {
        const win = document.createElement("article");
        win.className = "hypr-win";
        win.dataset.window = group.id;
        win.tabIndex = 0;
        win.setAttribute("role", "group");
        win.setAttribute("aria-label", `${group.title} — ${group.skills.length} skills`);
        win.innerHTML = `
            <header class="hypr-win__titlebar">
                <span class="hypr-win__title font-code text-[14px]">${escapeHtml(group.path)}</span>
                <span class="hypr-win__controls">
                    <span class="hypr-win__keys font-code text-[12px]" aria-hidden="true">${escapeHtml(group.workspace)}</span>
                    <button type="button" class="hypr-win__close" aria-label="Close ${escapeHtml(
                        group.title,
                    )}">
                        <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" class="size-4" aria-hidden="true">
                            <path stroke-linecap="round" d="M6 6l12 12M18 6 6 18" />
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
        return { group, win };
    });

    desktop.appendChild(grid);

    const foot = document.createElement("div");
    foot.className = "hypr-foot font-code text-[13px] opacity-60";
    foot.setAttribute("aria-hidden", "true");
    foot.textContent = "click × to close · taskbar icons to reopen · 1..4 to focus";
    desktop.appendChild(foot);

    /* ---------------- state + rendering ---------------- */

    const findWindow = (id) => windows.find((entry) => entry.group.id === id);
    const visibleIds = () =>
        groups.filter((group) => !items.get(group.id).closed).map((group) => group.id);

    function applyLayout() {
        if (!window.matchMedia("(min-width: 768px)").matches) {
            windows.forEach(({ win }) => {
                win.style.left = "";
                win.style.top = "";
                win.style.width = "";
                win.style.height = "";
            });
            return;
        }

        const bounds = grid.getBoundingClientRect();
        const layout = computeDwindleLayout(
            visibleIds(),
            { x: 0, y: 0, width: bounds.width, height: bounds.height, gap: 16 },
            focusedId,
        );

        windows.forEach(({ group, win }) => {
            const rect = layout.get(group.id);
            if (!rect) return;
            win.style.left = `${rect.x}px`;
            win.style.top = `${rect.y}px`;
            win.style.width = `${rect.width}px`;
            win.style.height = `${rect.height}px`;
        });
    }

    function render() {
        const anyClosed = groups.some((group) => items.get(group.id).closed);
        desktop.classList.toggle("has-taskbar", anyClosed);
        taskbar.hidden = !anyClosed;

        windows.forEach(({ group, win }) => {
            const visible = !items.get(group.id).closed;
            win.hidden = !visible;
            win.classList.toggle("is-focused", visible && group.id === focusedId);
        });

        bar.querySelectorAll("[data-workspace]").forEach((button) => {
            const id = button.dataset.workspace;
            button.classList.toggle(
                "is-active",
                id === focusedId && !items.get(id).closed,
            );
        });

        taskbar.querySelectorAll("[data-task-window]").forEach((button) => {
            const item = items.get(button.dataset.taskWindow);
            button.dataset.state = item.closed ? "closed" : "open";
            button.setAttribute("aria-pressed", String(!item.closed));
        });

        applyLayout();
    }

    function focusWindow(id, { viaKeyboard = false } = {}) {
        const item = items.get(id);
        if (!item || item.closed) return;
        focusedId = id;
        render();
        if (viaKeyboard) findWindow(id)?.win.focus({ preventScroll: true });
    }

    function closeWindow(id) {
        const item = items.get(id);
        if (!item || item.closed) return;
        item.closed = true;
        if (focusedId === id) focusedId = visibleIds()[0] ?? null;
        render();
        taskbar
            .querySelector(`[data-task-window="${id}"]`)
            ?.focus({ preventScroll: true });
    }

    function openWindow(id) {
        const item = items.get(id);
        if (!item || !item.closed) return;
        item.closed = false;
        focusedId = id;
        render();
        findWindow(id)?.win.focus({ preventScroll: true });
    }

    /* ---------------- events ---------------- */

    windows.forEach(({ group, win }) => {
        if (hasFinePointer()) {
            win.addEventListener("pointerenter", () => {
                if (!items.get(group.id).closed) focusWindow(group.id);
            });
        }

        win.addEventListener("focus", () => {
            if (!items.get(group.id).closed) focusWindow(group.id);
        });

        win.querySelector(".hypr-win__close")?.addEventListener("click", (event) => {
            event.stopPropagation();
            closeWindow(group.id);
        });

        win.addEventListener("keydown", (event) => {
            if (event.target === win && (event.key === "Delete" || event.key === "Backspace")) {
                event.preventDefault();
                closeWindow(group.id);
                return;
            }
            if (/^[1-9]$/.test(event.key)) {
                const target = groups[Number(event.key) - 1];
                if (target) {
                    event.preventDefault();
                    focusWindow(target.id, { viaKeyboard: true });
                }
                return;
            }

            const visible = visibleIds();
            const position = visible.indexOf(group.id);
            let nextId = null;
            if (event.key === "ArrowRight" || event.key === "ArrowDown") {
                nextId = visible[(position + 1) % visible.length];
            } else if (event.key === "ArrowLeft" || event.key === "ArrowUp") {
                nextId = visible[(position - 1 + visible.length) % visible.length];
            }
            if (nextId) {
                event.preventDefault();
                focusWindow(nextId, { viaKeyboard: true });
            }
        });
    });

    bar.querySelectorAll("[data-workspace]").forEach((button) => {
        button.addEventListener("click", () => {
            const id = button.dataset.workspace;
            if (items.get(id).closed) openWindow(id);
            else focusWindow(id);
        });
    });

    taskbar.querySelectorAll("[data-task-window]").forEach((button) => {
        button.addEventListener("click", () => {
            const id = button.dataset.taskWindow;
            if (items.get(id).closed) openWindow(id);
            else focusWindow(id);
        });
    });

    // The stage height is viewport-derived, so window resize is enough.
    // Observing the grid here would loop: layout writes are observed as
    // size changes on the same element.
    const reflow = () => applyLayout();
    window.addEventListener("resize", reflow, { passive: true });

    render();

    return {
        destroy() {
            window.removeEventListener("resize", reflow);
            desktop.innerHTML = "";
        },
    };
}
