/**
 * Skills section: a small Hyprland-inspired window manager.
 *
 * Windows are closable, draggable and maximizable. Visible tiled windows are
 * placed by a pure dwindle solver; floating windows keep their dragged
 * position; maximizing one window minimizes the others to the floating left
 * taskbar. Closing is always independent of minimization.
 */

import { escapeHtml, hasFinePointer } from "../utils/prefs.js";
import { computeDwindleLayout } from "./windowLayout.js";
import { nextMaximizedId, windowVisualState } from "./windowState.js";

import skillsJson from "../../data/skills/skills.json";

const DRAG_THRESHOLD = 6;
const TILE_GAP = 16;

export function initSkills() {
    const desktop = document.getElementById("skillsDesktop");
    if (!desktop) return { destroy() {} };

    const groups = Array.isArray(skillsJson.groups) ? skillsJson.groups : [];
    if (groups.length === 0) return { destroy() {} };

    const items = new Map(
        groups.map((group) => [group.id, { closed: false, floating: null, rect: null }]),
    );
    let focusedId = groups[0].id;
    let layoutFocusId = focusedId;
    let maximizedId = null;
    const suppressClick = new Map();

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
        <span class="hypr-bar__hint font-code text-[13px] opacity-60" aria-hidden="true">click to maximize · esc restore</span>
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
    foot.textContent = "drag titlebars · click a window to maximize · esc restore · × closes";
    desktop.appendChild(foot);

    /* ---------------- state + rendering ---------------- */

    const findWindow = (id) => windows.find((entry) => entry.group.id === id);
    const openIds = () =>
        groups.filter((group) => !items.get(group.id).closed).map((group) => group.id);
    const visibleIds = () =>
        openIds().filter((id) => maximizedId === null || id === maximizedId);
    const visualState = (id) =>
        windowVisualState({
            closed: items.get(id).closed,
            floating: Boolean(items.get(id).floating),
            id,
            maximizedId,
        });
    const clamp = (value, max) => Math.max(0, Math.min(value, Math.max(0, max)));

    function place(win, rect) {
        win.style.left = `${rect.x}px`;
        win.style.top = `${rect.y}px`;
        win.style.width = `${rect.width}px`;
        win.style.height = `${rect.height}px`;
    }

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
        const tiledIds = visibleIds().filter((id) => !items.get(id).floating);
        const layout = computeDwindleLayout(
            tiledIds,
            { x: 0, y: 0, width: bounds.width, height: bounds.height, gap: TILE_GAP },
            maximizedId === null ? layoutFocusId : null,
        );

        windows.forEach(({ group, win }) => {
            const item = items.get(group.id);
            if (visualState(group.id) === "minimized" || visualState(group.id) === "closed") {
                return;
            }
            if (maximizedId === group.id) {
                const rect = { x: 0, y: 0, width: bounds.width, height: bounds.height };
                item.rect = rect;
                place(win, rect);
                return;
            }
            if (item.floating) {
                place(win, item.floating);
                return;
            }
            const rect = layout.get(group.id);
            if (!rect) return;
            item.rect = rect;
            place(win, rect);
        });
    }

    function render() {
        const showTaskbar = groups.some((group) => {
            const state = visualState(group.id);
            return state === "closed" || state === "minimized";
        });
        desktop.classList.toggle("has-taskbar", showTaskbar);
        taskbar.hidden = !showTaskbar;

        windows.forEach(({ group, win }) => {
            const state = visualState(group.id);
            win.hidden = state === "closed" || state === "minimized";
            win.classList.toggle("is-focused", state !== "closed" && group.id === focusedId);
            win.classList.toggle("is-maximized", state === "maximized");
            win.classList.toggle("is-floating", state === "floating");
        });

        bar.querySelectorAll("[data-workspace]").forEach((button) => {
            const id = button.dataset.workspace;
            const state = visualState(id);
            button.classList.toggle(
                "is-active",
                id === focusedId && state !== "closed" && state !== "minimized",
            );
        });

        taskbar.querySelectorAll("[data-task-window]").forEach((button) => {
            const id = button.dataset.taskWindow;
            const state = visualState(id);
            button.dataset.state = state;
            button.setAttribute("aria-pressed", String(state !== "closed"));
            button.setAttribute(
                "aria-label",
                `${state === "closed" ? "Open" : "Focus"} ${findWindow(id)?.group.title ?? id}`,
            );
        });

        applyLayout();
    }

    function focusWindow(id, { viaKeyboard = false } = {}) {
        const item = items.get(id);
        if (!item || item.closed) return;
        if (maximizedId !== null && maximizedId !== id) restoreMaximized();
        focusedId = id;
        render();
        if (viaKeyboard) findWindow(id)?.win.focus({ preventScroll: true });
    }

    function maximizeWindow(id) {
        if (items.get(id)?.closed || maximizedId === id) return;
        maximizedId = nextMaximizedId(maximizedId, id);
        focusedId = id;
        layoutFocusId = id;
        render();
        findWindow(id)?.win.focus({ preventScroll: true });
    }

    function restoreMaximized({ focus = false } = {}) {
        if (maximizedId === null) return;
        const previousId = maximizedId;
        maximizedId = null;
        layoutFocusId = focusedId;
        render();
        if (focus) findWindow(previousId)?.win.focus({ preventScroll: true });
    }

    function closeWindow(id) {
        const item = items.get(id);
        if (!item || item.closed) return;
        item.closed = true;
        if (maximizedId === id) maximizedId = null;
        if (focusedId === id) focusedId = visibleIds()[0] ?? null;
        layoutFocusId = focusedId;
        render();
        taskbar
            .querySelector(`[data-task-window="${id}"]`)
            ?.focus({ preventScroll: true });
    }

    function openWindow(id) {
        const item = items.get(id);
        if (!item || !item.closed) return;
        if (maximizedId !== null) restoreMaximized();
        item.closed = false;
        focusedId = id;
        layoutFocusId = id;
        render();
        findWindow(id)?.win.focus({ preventScroll: true });
    }

    function startDrag(event, id) {
        const item = items.get(id);
        const win = findWindow(id)?.win;
        const titlebar = event.currentTarget;
        if (
            !win ||
            !item ||
            maximizedId !== null ||
            event.button !== 0 ||
            event.target.closest("button") ||
            !window.matchMedia("(min-width: 768px)").matches
        ) {
            return;
        }

        // A fast pointer gesture can precede the first layout pass; refresh
        // geometry before reading the rectangle we are dragging from.
        applyLayout();
        const start = item.floating ?? item.rect;
        if (!start) return;
        const origin = { x: event.clientX, y: event.clientY };
        let dragged = false;

        const move = (moveEvent) => {
            const dx = moveEvent.clientX - origin.x;
            const dy = moveEvent.clientY - origin.y;
            if (!dragged && Math.hypot(dx, dy) < DRAG_THRESHOLD) return;
            dragged = true;

            const bounds = grid.getBoundingClientRect();
            item.floating = {
                x: clamp(start.x + dx, bounds.width - start.width),
                y: clamp(start.y + dy, bounds.height - start.height),
                width: start.width,
                height: start.height,
            };
            win.classList.add("is-floating");
            place(win, item.floating);
        };

        const end = (endEvent) => {
            titlebar.removeEventListener("pointermove", move);
            titlebar.removeEventListener("pointerup", end);
            titlebar.removeEventListener("pointercancel", end);
            if (titlebar.hasPointerCapture(endEvent.pointerId)) {
                titlebar.releasePointerCapture(endEvent.pointerId);
            }
            if (dragged) {
                suppressClick.set(id, true);
                window.setTimeout(() => suppressClick.set(id, false), 0);
            }
        };

        titlebar.setPointerCapture(event.pointerId);
        titlebar.addEventListener("pointermove", move);
        titlebar.addEventListener("pointerup", end);
        titlebar.addEventListener("pointercancel", end);
    }

    /* ---------------- events ---------------- */

    windows.forEach(({ group, win }) => {
        const id = group.id;
        const titlebar = win.querySelector(".hypr-win__titlebar");

        if (hasFinePointer()) {
            win.addEventListener("pointerenter", () => {
                if (!items.get(id).closed && maximizedId === null) focusWindow(id);
            });
        }

        win.addEventListener("focus", () => {
            if (!items.get(id).closed && maximizedId === null) focusWindow(id);
        });

        titlebar?.addEventListener("pointerdown", (event) => startDrag(event, id));

        win.querySelector(".hypr-win__close")?.addEventListener("click", (event) => {
            event.stopPropagation();
            closeWindow(id);
        });

        win.addEventListener("click", (event) => {
            if (
                event.target.closest("button") ||
                suppressClick.get(id) ||
                visualState(id) !== "tiled" && visualState(id) !== "floating"
            ) {
                return;
            }
            maximizeWindow(id);
        });

        win.addEventListener("keydown", (event) => {
            if (event.target === win && (event.key === "Delete" || event.key === "Backspace")) {
                event.preventDefault();
                closeWindow(id);
                return;
            }
            if (event.key === "Enter" || event.key === " ") {
                if (event.target === win) {
                    event.preventDefault();
                    maximizeWindow(id);
                }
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
            const position = visible.indexOf(id);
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

    function onOutsidePointer(event) {
        if (maximizedId === null) return;
        const win = findWindow(maximizedId)?.win;
        if (
            !win ||
            win.contains(event.target) ||
            taskbar.contains(event.target) ||
            bar.contains(event.target)
        ) {
            return;
        }
        restoreMaximized();
    }

    function onGlobalKeydown(event) {
        if (maximizedId === null || event.key !== "Escape") return;
        event.preventDefault();
        restoreMaximized({ focus: true });
    }

    document.addEventListener("pointerdown", onOutsidePointer, true);
    window.addEventListener("keydown", onGlobalKeydown);

    // The stage height is viewport-derived, so window resize is enough.
    const reflow = () => applyLayout();
    window.addEventListener("resize", reflow, { passive: true });

    render();

    return {
        destroy() {
            document.removeEventListener("pointerdown", onOutsidePointer, true);
            window.removeEventListener("keydown", onGlobalKeydown);
            window.removeEventListener("resize", reflow);
            desktop.innerHTML = "";
        },
    };
}
