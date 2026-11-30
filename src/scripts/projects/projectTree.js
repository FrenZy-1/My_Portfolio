/**
 * Filesystem-inspired project tree for the Projects section (left panel).
 *
 * Renders the ASCII connecting spine (├── / └──), one entry per project.
 * Clicking an entry selects the corresponding card in the deck; the active
 * entry is highlighted. Fully keyboard navigable (roving tabindex).
 */

import { escapeHtml } from "../utils/prefs.js";

export class ProjectTree {
    /**
     * @param {HTMLElement} container  #projTreeDiv
     * @param {Array<{Name: string}>} projects
     * @param {{ onSelect: (index: number) => void, getTitle?: (index:number)=>string }} callbacks
     */
    constructor(container, projects, { onSelect } = {}) {
        this.container = container;
        this.projects = projects;
        this.onSelect = onSelect;
        this.selected = 0;
        this.buttons = [];

        this.build();
    }

    build() {
        this.container.innerHTML = "";

        const wrapper = document.createElement("div");
        wrapper.className = "proj-tree rounded-md bg-default-bg p-4 outline outline-inherit";

        const title = document.createElement("h4");
        title.className = "mb-3 whitespace-nowrap";
        title.textContent = "~/projects/software";
        wrapper.appendChild(title);

        const list = document.createElement("ul");
        list.className = "proj-tree__list";
        list.setAttribute("role", "tree");
        list.setAttribute("aria-label", "Software projects");

        const lastIndex = this.projects.length - 1;

        this.projects.forEach((project, i) => {
            const li = document.createElement("li");
            li.setAttribute("role", "treeitem");
            li.setAttribute("aria-selected", i === 0 ? "true" : "false");

            const button = document.createElement("button");
            button.type = "button";
            button.className = "proj-tree__item";
            button.dataset.index = String(i);
            button.tabIndex = i === 0 ? 0 : -1;

            const spine = document.createElement("span");
            spine.className = "proj-tree__spine";
            spine.textContent = i === lastIndex ? "└──" : "├──";
            spine.setAttribute("aria-hidden", "true");

            const name = document.createElement("span");
            name.className = "proj-tree__name";
            name.textContent = project.Name ?? `project-${i}`;

            const cursor = document.createElement("span");
            cursor.className = "proj-tree__cursor";
            cursor.textContent = "▮";
            cursor.setAttribute("aria-hidden", "true");

            button.append(spine, name, cursor);
            button.addEventListener("click", () => this.select(i, { focus: false }));
            button.addEventListener("keydown", (event) => {
                if (event.key === "ArrowDown") {
                    event.preventDefault();
                    this.focusAt(this.selected + 1);
                } else if (event.key === "ArrowUp") {
                    event.preventDefault();
                    this.focusAt(this.selected - 1);
                } else if (event.key === "Enter" || event.key === " ") {
                    event.preventDefault();
                    this.select(this.selected);
                }
            });

            li.appendChild(button);
            list.appendChild(li);
            this.buttons.push(button);
        });

        wrapper.appendChild(list);
        this.container.appendChild(wrapper);
        this.paint();
    }

    focusAt(index) {
        const clamped = Math.max(0, Math.min(index, this.buttons.length - 1));
        this.buttons[clamped]?.focus();
        // Moving keyboard focus also selects, mirroring tree navigation habits.
        this.select(clamped, { focus: false, keepFocus: true });
    }

    select(index, { focus = true, keepFocus = false } = {}) {
        const clamped = Math.max(0, Math.min(index, this.buttons.length - 1));
        this.selected = clamped;
        this.paint();

        if (focus && !keepFocus) this.buttons[clamped]?.focus();
        else if (keepFocus) this.buttons[clamped]?.focus();

        this.onSelect?.(clamped);
    }

    /** Highlight state coming from the deck (wheel/swipe). */
    setActive(index) {
        this.selected = index;
        this.paint();
    }

    paint() {
        this.buttons.forEach((button, i) => {
            const active = i === this.selected;
            button.classList.toggle("is-active", active);
            button.tabIndex = active ? 0 : -1;
            button.parentElement.setAttribute("aria-selected", active ? "true" : "false");
        });
    }

    destroy() {
        this.container.innerHTML = "";
    }
}
