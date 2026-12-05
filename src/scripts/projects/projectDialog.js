/**
 * Full-viewport project details popup.
 *
 * Opens on the Details tab with the repository README; the Tree tab shows a
 * GitHub tree (30%) beside a code pane (70%) that stays empty until a file is
 * clicked. Renderers and GitHub content are loaded lazily so the initial page
 * stays light. The native <dialog> supplies focus trapping and Escape, and the
 * deck's wheel/keyboard controller already ignores open dialogs.
 */

import gsap from "gsap";

import { escapeHtml, prefersReducedMotion } from "../utils/prefs.js";
import { parseRepoUrl } from "./githubService.js";
import { languageBars } from "./projectCard.js";
import {
    fetchProjectFile,
    fetchProjectReadme,
    fetchProjectTree,
} from "./githubContent.js";

const externalIcon = `<svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" stroke-width="1.5" stroke="currentColor" class="size-4" aria-hidden="true"><path stroke-linecap="round" stroke-linejoin="round" d="M13.5 6H5.25A2.25 2.25 0 0 0 3 8.25v10.5A2.25 2.25 0 0 0 5.25 21h10.5A2.25 2.25 0 0 0 18 18.75V10.5m-10.5 6L21 3m0 0h-5.25M21 3v5.25"/></svg>`;

const BINARY = /\.(png|jpe?g|gif|webp|svg|ico|bmp|avif|pdf|zip|tar|gz|tgz|rar|7z|woff2?|ttf|otf|eot|mp[34a]|wav|ogg|webm|mov|bin|exe|dll|so|dylib|class|jar|pyc|db|sqlite)$/i;

const languageByExtension = {
    js: "javascript",
    jsx: "javascript",
    mjs: "javascript",
    ts: "typescript",
    tsx: "typescript",
    py: "python",
    cpp: "cpp",
    cc: "cpp",
    cxx: "cpp",
    h: "cpp",
    hpp: "cpp",
    qml: "qml",
    dart: "dart",
    java: "java",
    kt: "kotlin",
    rs: "rust",
    go: "go",
    rb: "ruby",
    php: "php",
    sh: "bash",
    bash: "bash",
    zsh: "bash",
    css: "css",
    scss: "scss",
    html: "xml",
    htm: "xml",
    xml: "xml",
    json: "json",
    md: "markdown",
    yml: "yaml",
    yaml: "yaml",
    sql: "sql",
    c: "c",
};

let renderersPromise = null;

function loadRenderers() {
    if (!renderersPromise) {
        renderersPromise = Promise.all([
            import("marked"),
            import("dompurify"),
            import("highlight.js/lib/common"),
        ]).then(([markedModule, purifyModule, hljsModule]) => ({
            marked: markedModule.marked,
            DOMPurify: purifyModule.default,
            hljs: hljsModule.default,
        }));
    }
    return renderersPromise;
}

/** Build a nested folder/file structure from GitHub's flat recursive tree. */
function nestTree(entries) {
    const root = { dirs: new Map(), files: [] };

    for (const entry of entries) {
        if (!entry || typeof entry.path !== "string") continue;
        const parts = entry.path.split("/").filter(Boolean);
        if (parts.length === 0) continue;

        let node = root;
        for (let i = 0; i < parts.length - 1; i += 1) {
            const name = parts[i];
            if (!node.dirs.has(name)) {
                node.dirs.set(name, {
                    dirs: new Map(),
                    files: [],
                    path: parts.slice(0, i + 1).join("/"),
                });
            }
            node = node.dirs.get(name);
        }

        if (entry.type === "blob") {
            node.files.push({
                name: parts[parts.length - 1],
                path: entry.path,
                size: entry.size,
            });
        } else if (entry.type === "tree" && !node.dirs.has(parts[parts.length - 1])) {
            node.dirs.set(parts[parts.length - 1], {
                dirs: new Map(),
                files: [],
                path: parts.join("/"),
            });
        }
    }

    return root;
}

function treeMarkup(node) {
    const dirs = [...node.dirs.values()]
        .sort((a, b) => a.path.localeCompare(b.path))
        .map(
            (dir) => `
            <li role="treeitem" aria-expanded="false" class="proj-tree-view__item">
                <button type="button" class="proj-tree-view__folder" data-folder>
                    <span aria-hidden="true">▸</span> ${escapeHtml(dir.path.split("/").pop())}/
                </button>
                <ul role="group" hidden>${treeMarkup(dir)}</ul>
            </li>`,
        )
        .join("");

    const files = [...node.files]
        .sort((a, b) => a.name.localeCompare(b.name))
        .map(
            (file) => `
            <li role="treeitem" class="proj-tree-view__item">
                <button
                    type="button"
                    class="proj-tree-view__file"
                    data-file-path="${escapeHtml(file.path)}"
                    title="${escapeHtml(file.path)}"
                >${escapeHtml(file.name)}</button>
            </li>`,
        )
        .join("");

    return dirs + files;
}

function unavailable(message, detail = "") {
    return `<div class="proj-dialog__empty">
        <p class="font-code text-[15px]">${escapeHtml(message)}</p>
        ${detail ? `<label class="mt-2 block">${escapeHtml(detail)}</label>` : ""}
    </div>`;
}

function relativeRef(value) {
    return Boolean(value) && !/^(https?:|mailto:|data:|#)/i.test(value);
}

function cleanRef(value) {
    return String(value).replace(/^\.?\//, "");
}

export class ProjectDialog {
    constructor(dialog) {
        this.dialog = dialog;
        this.isOpen = false;
        this.activeTab = "details";
        this.lastTrigger = null;
        this.project = null;
        this.repoKey = null;
        this.branch = "HEAD";
        this.readmeLoadedFor = null;
        this.treeLoadedFor = null;
        this.renderers = null;

        this.inner = dialog.querySelector(".proj-dialog__inner");
        this.title = dialog.querySelector("#projDialogTitle");
        this.closeButton = dialog.querySelector('[data-action="close-project"]');
        this.tabs = [...dialog.querySelectorAll("[data-dialog-tab]")];
        this.panels = [...dialog.querySelectorAll("[data-dialog-panel]")];
        this.detailsPanel = dialog.querySelector('[data-dialog-panel="details"]');
        this.treePanel = dialog.querySelector('[data-dialog-panel="tree"]');
        this.treeHost = dialog.querySelector('[data-slot="project-tree"]');
        this.codeHost = dialog.querySelector('[data-slot="project-code"]');
        this.langsHost = dialog.querySelector('[data-slot="project-langs"]');
        this.repoHost = dialog.querySelector('[data-slot="project-repo"]');

        this.onClose = this.onClose.bind(this);
        this.onBackdrop = this.onBackdrop.bind(this);
        this.onTreeClick = this.onTreeClick.bind(this);

        dialog.addEventListener("close", this.onClose);
        dialog.addEventListener("click", this.onBackdrop);
        this.closeButton?.addEventListener("click", () => this.close());
        this.treeHost?.addEventListener("click", this.onTreeClick);

        this.tabs.forEach((tab, i) => {
            tab.addEventListener("click", () => this.setTab(tab.dataset.dialogTab));
            tab.addEventListener("keydown", (event) => {
                if (event.key !== "ArrowRight" && event.key !== "ArrowLeft") return;
                event.preventDefault();
                const next = this.tabs[(i + 1) % this.tabs.length];
                this.setTab(next.dataset.dialogTab);
                next.focus();
            });
        });
    }

    open(project, index, result, trigger) {
        if (!project || typeof this.dialog.showModal !== "function") return;
        if (this.isOpen) this.close();

        this.isOpen = true;
        this.project = project;
        this.repoKey = parseRepoUrl(project.URL);
        this.branch = "HEAD";
        this.readmeLoadedFor = null;
        this.treeLoadedFor = null;
        this.lastTrigger = trigger ?? null;

        if (this.title) this.title.textContent = `${project.Name ?? "Project"} — project details`;
        this.renderFooter(result, project);
        this.detailsPanel.innerHTML = `<p class="proj-dialog__loading font-code text-[15px] opacity-70">loading README&hellip;</p>`;
        this.treeHost.innerHTML = "";
        this.showCodePlaceholder();

        this.setTab("details", true);
        this.dialog.showModal();

        this.previousOverflow = document.body.style.overflow;
        document.body.style.overflow = "hidden";

        if (prefersReducedMotion()) {
            gsap.set(this.inner, { opacity: 1, y: 0 });
        } else {
            gsap.fromTo(
                this.inner,
                { opacity: 0, y: 12 },
                { opacity: 1, y: 0, duration: 0.28, ease: "power2.out" },
            );
        }
        this.closeButton?.focus();
    }

    close() {
        if (!this.isOpen) return;
        this.dialog.close();
    }

    onClose() {
        this.isOpen = false;
        document.body.style.overflow = this.previousOverflow ?? "";
        gsap.set(this.inner, { opacity: 1, y: 0 });
        this.lastTrigger?.focus?.();
        this.lastTrigger = null;
    }

    onBackdrop(event) {
        if (event.target === this.dialog) this.close();
    }

    setTab(name, force = false) {
        if (this.activeTab === name && !force) return;
        this.activeTab = name;

        this.tabs.forEach((tab) => {
            const active = tab.dataset.dialogTab === name;
            tab.setAttribute("aria-selected", String(active));
            tab.classList.toggle("is-active", active);
            tab.tabIndex = active ? 0 : -1;
        });
        this.panels.forEach((panel) => {
            panel.hidden = panel.dataset.dialogPanel !== name;
        });

        if (name === "details") this.loadReadme();
        else this.loadTree();
    }

    renderFooter(result, project) {
        const bars = languageBars(result?.languages);
        if (this.langsHost) {
            this.langsHost.innerHTML = bars || `<label class="block">language data unavailable</label>`;
        }
        if (!this.repoHost) return;

        if (project.URL) {
            this.repoHost.innerHTML = `
                <a class="proj-card__link" href="${escapeHtml(project.URL)}" target="_blank" rel="noopener noreferrer">
                    repository ${externalIcon}
                    <span class="sr-only">(opens in a new tab)</span>
                </a>`;
        } else {
            this.repoHost.innerHTML = `<span class="proj-card__no-repo">no public repository link</span>`;
        }
    }

    async loadReadme() {
        const key = this.repoKey;
        if (!key) {
            this.detailsPanel.innerHTML = unavailable(
                "No README for this project.",
                "This entry has no public repository.",
            );
            return;
        }
        if (this.readmeLoadedFor === key) return;
        this.readmeLoadedFor = key;
        this.detailsPanel.innerHTML = `<p class="proj-dialog__loading font-code text-[15px] opacity-70">loading README&hellip;</p>`;

        const result = await fetchProjectReadme(key);
        if (!this.isOpen || this.repoKey !== key || this.activeTab !== "details") return;

        if (result.status !== "ok" || !result.content) {
            const reason = result.status === "rate_limited" ? "GitHub rate limit reached." : "README could not be fetched.";
            this.detailsPanel.innerHTML = unavailable("No README available.", reason);
            return;
        }

        try {
            if (!this.renderers) this.renderers = await loadRenderers();
            if (!this.isOpen || this.repoKey !== key || this.activeTab !== "details") return;
            const { marked, DOMPurify, hljs } = this.renderers;
            const html = DOMPurify.sanitize(marked.parse(result.content));
            this.detailsPanel.innerHTML = `<article class="proj-readme">${html}</article>`;
            this.detailsPanel.querySelectorAll("pre code").forEach((code) => {
                try {
                    hljs.highlightElement(code);
                } catch {
                    /* plain text is a safe fallback */
                }
            });
            this.rewriteReadmeRefs();
        } catch {
            this.detailsPanel.innerHTML = unavailable(
                "README could not be rendered.",
                "The renderer could not be loaded.",
            );
        }
    }

    rewriteReadmeRefs() {
        const repo = this.repoKey;
        this.detailsPanel.querySelectorAll("img[src]").forEach((img) => {
            const src = img.getAttribute("src");
            if (relativeRef(src)) img.src = `https://raw.githubusercontent.com/${repo}/HEAD/${cleanRef(src)}`;
        });
        this.detailsPanel.querySelectorAll("a[href]").forEach((link) => {
            const href = link.getAttribute("href");
            if (relativeRef(href)) {
                link.href = `https://github.com/${repo}/blob/HEAD/${cleanRef(href)}`;
                link.target = "_blank";
                link.rel = "noopener noreferrer";
            }
        });
    }

    async loadTree() {
        const key = this.repoKey;
        if (!this.treeHost) return;
        if (!key) {
            this.treeHost.innerHTML = unavailable("No repository tree.", "This entry has no public repository.");
            return;
        }
        if (this.treeLoadedFor === key) return;
        this.treeLoadedFor = key;
        this.treeHost.innerHTML = `<p class="proj-dialog__loading font-code text-[15px] opacity-70">loading tree&hellip;</p>`;

        const result = await fetchProjectTree(key);
        if (!this.isOpen || this.repoKey !== key || this.activeTab !== "tree") return;

        if (result.status !== "ok" || result.tree.length === 0) {
            this.treeHost.innerHTML = unavailable(
                "No files to show.",
                result.status === "rate_limited" ? "GitHub rate limit reached." : "The repository tree is unavailable.",
            );
            return;
        }

        this.branch = result.branch || "HEAD";
        const nodes = nestTree(result.tree);
        const count = result.tree.length;
        this.treeHost.innerHTML = `
            <div class="proj-tree-view__meta">
                <label class="block">branch: ${escapeHtml(this.branch)}</label>
                ${result.truncated ? `<label class="block">showing first ${count} entries</label>` : ""}
            </div>
            <ul class="proj-tree-view__list" role="tree">${treeMarkup(nodes)}</ul>`;
    }

    showCodePlaceholder() {
        if (!this.codeHost) return;
        this.codeHost.innerHTML = unavailable(
            "Select a file to view its source.",
            "The repository tree is on the left.",
        );
    }

    onTreeClick(event) {
        const folder = event.target.closest("[data-folder]");
        if (folder) {
            const group = folder.parentElement.querySelector(":scope > ul");
            const expanded = folder.getAttribute("aria-expanded") === "true";
            folder.setAttribute("aria-expanded", String(!expanded));
            folder.querySelector("span")?.replaceChildren(document.createTextNode(expanded ? "▸" : "▾"));
            if (group) group.hidden = expanded;
            return;
        }

        const file = event.target.closest("[data-file-path]");
        if (file) this.openFile(file.dataset.filePath);
    }

    async openFile(path) {
        const key = this.repoKey;
        if (!key || !path) return;

        if (BINARY.test(path)) {
            this.codeHost.innerHTML = unavailable(
                "Binary file.",
                "Open it on GitHub to view its contents.",
            );
            return;
        }

        this.codeHost.innerHTML = `<p class="proj-dialog__loading font-code text-[15px] opacity-70">loading ${escapeHtml(path)}&hellip;</p>`;
        const result = await fetchProjectFile(key, path);
        if (!this.isOpen || this.repoKey !== key || this.activeTab !== "tree") return;

        if (result.status !== "ok") {
            this.codeHost.innerHTML = unavailable(
                "This file could not be loaded.",
                result.status === "rate_limited" ? "GitHub rate limit reached." : "Try another file or open it on GitHub.",
            );
            return;
        }

        try {
            if (!this.renderers) this.renderers = await loadRenderers();
            if (!this.isOpen || this.repoKey !== key || this.activeTab !== "tree") return;
            const { hljs } = this.renderers;
            const extension = path.split(".").pop()?.toLowerCase();
            const language = languageByExtension[extension] ?? extension ?? "";
            const lineCount = Math.max(1, result.content.split("\n").length);
            const gutter = Array.from({ length: lineCount }, (_, i) => i + 1).join("\n");
            const encoded = path.split("/").map(encodeURIComponent).join("/");

            this.codeHost.innerHTML = `
                <div class="proj-code__head flex items-center justify-between gap-3">
                    <label class="block truncate">${escapeHtml(path)}</label>
                    <a class="proj-code__link" href="https://github.com/${escapeHtml(key)}/blob/${escapeHtml(this.branch)}/${encoded}" target="_blank" rel="noopener noreferrer">view on GitHub ${externalIcon}</a>
                </div>
                <div class="proj-code__scroll min-h-0 flex-1 overflow-auto" data-lenis-prevent>
                    <pre class="proj-code__gutter" aria-hidden="true">${gutter}</pre>
                    <pre class="proj-code__pre"><code class="hljs"></code></pre>
                </div>`;

            const code = this.codeHost.querySelector("code");
            code.textContent = result.content;
            if (language && hljs.getLanguage(language)) {
                code.classList.add(`language-${language}`);
                try {
                    hljs.highlightElement(code);
                } catch {
                    /* plain text is a safe fallback */
                }
            }
        } catch {
            this.codeHost.innerHTML = unavailable(
                "The code renderer could not be loaded.",
                "The file is still available on GitHub.",
            );
        }
    }

    destroy() {
        if (this.isOpen) this.close();
        this.dialog.removeEventListener("close", this.onClose);
        this.dialog.removeEventListener("click", this.onBackdrop);
        this.treeHost?.removeEventListener("click", this.onTreeClick);
        document.body.style.overflow = "";
    }
}
