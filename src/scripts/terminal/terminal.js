import { Timing } from "./terminalConfig.js";

const Icons = {
    plus: `<svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" stroke-width="1.5" stroke="currentColor" class="size-6"><path stroke-linecap="round" stroke-linejoin="round" d="M12 9v6m3-3H9m12 0a9 9 0 1 1-18 0 9 9 0 0 1 18 0Z"/></svg>`,
    search: `<svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" stroke-width="1.5" stroke="currentColor" class="size-6"><path stroke-linecap="round" stroke-linejoin="round" d="m21 21-5.197-5.197m0 0A7.5 7.5 0 1 0 5.196 5.196a7.5 7.5 0 0 0 10.607 10.607Z"/></svg>`,
    hamburger: `<svg viewBox="0 0 24 24" stroke="currentColor" stroke-linecap="round" stroke-width="1.5" class="size-6"><line x1="3.75" y1="6.75" x2="20.25" y2="6.75"/><line x1="3.75" y1="12" x2="20.25" y2="12"/><line x1="3.75" y1="17.25" x2="20.25" y2="17.25"/></svg>`,
    minimize: `<svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" stroke-width="1.5" stroke="currentColor" class="size-6"><path stroke-linecap="round" stroke-linejoin="round" d="M15 12H9m12 0a9 9 0 1 1-18 0 9 9 0 0 1 18 0Z"/></svg>`,
    maximize: `<svg viewBox="0 0 24 24" stroke="currentColor" fill="none" stroke-width="1.5" stroke-linecap="round" class="size-6"><circle cx="12" cy="12" r="9"/><polyline points="13,8 13,11 16,11"/><polyline points="11,16 11,13 8,13"/></svg>`,
    close: `<svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" stroke-width="1.5" stroke="currentColor" class="size-6 cursor-pointer"><title>Close Terminal</title><path stroke-linecap="round" stroke-linejoin="round" d="m9.75 9.75 4.5 4.5m0-4.5-4.5 4.5M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0Z"/></svg>`,
    chevronDown: `<svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" stroke-width="2" stroke="currentColor" class="size-4"><path stroke-linecap="round" stroke-linejoin="round" d="m19.5 8.25-7.5 7.5-7.5-7.5"/></svg>`,
    tabClose: `<svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" stroke-width="2" stroke="currentColor" class="absolute right-3.5 bottom-3 size-4"><path stroke-linecap="round" stroke-linejoin="round" d="M6 18 18 6M6 6l12 12"/></svg>`,
};

class Terminal {
    constructor(
        container,
        { tabs = [], shellOnly = false, shell = false, jsonPath = null, data = null } = {},
    ) {
        this.container = container;
        this.jsonPath = jsonPath;
        this.jsonData = data;
        this.shell = null;

        this.containerOpened = false;
        this.cancelled = false;
        this.sequencePromise = null;

        if (shellOnly) {
            this.buildShellOnly();
        } else {
            this.build(tabs, shell);
        }
    }

    build(tabs, hasShell) {
        this.container.classList.add(
            "flex",
            "flex-col",
            "overflow-clip",
            "rounded-md",
            "bg-default-bg",
            "p-4",
            "outline",
            "outline-inherit",
            "transition-all",
            "duration-200",
            "ease-[cubic-bezier(0.68,-0.55,0.265,1.3)]",
        );

        const topBar = document.createElement("div");
        topBar.className = "columns-3";
        topBar.innerHTML = `
            <div>${Icons.plus}</div>
            <div class="text-center leading-none">frenzy_1@Portfolio: ~</div>
            <div class="flex justify-end gap-x-3">
                <div class="flex gap-x-8">
                    ${Icons.search}
                    ${Icons.hamburger}
                </div>
                <div class="flex gap-x-1">
                    ${Icons.minimize}
                    ${Icons.maximize}
                    <span class="close-btn">${Icons.close}</span>
                </div>
            </div>
        `;
        this.container.appendChild(topBar);

        const divider = document.createElement("span");
        divider.className = "mt-3 mb-5 block outline outline-default-hover-bg";
        this.container.appendChild(divider);

        if (tabs.length > 0) {
            const tabBar = document.createElement("div");
            tabBar.className = "flex rounded-md bg-default-label-bg mb-2";

            const tabsWrapper = document.createElement("div");
            tabsWrapper.className = "columns-3 flex-1";

            tabs.forEach((label, i) => {
                const tab = document.createElement("div");
                tab.className =
                    i === 0
                        ? "tabs relative rounded-md bg-default-hover-bg p-2 text-center"
                        : "tabs p-2 text-center";
                tab.innerHTML =
                    i === 0
                        ? `<p>${label}</p>${Icons.tabClose}`
                        : `<p>${label}</p>`;
                tabsWrapper.appendChild(tab);
            });

            tabBar.appendChild(tabsWrapper);

            const chevron = document.createElement("div");
            chevron.className = "flex items-center p-2 pe-4";
            chevron.innerHTML = Icons.chevronDown;
            tabBar.appendChild(chevron);

            this.container.appendChild(tabBar);
        }

        if (hasShell) {
            this.buildShell();
        }

        this.container
            .querySelector(".close-btn")
            .addEventListener("click", () => this.close());
    }

    buildShellOnly() {
        this.container.classList.add(
            "flex",
            "flex-col",
            "overflow-clip",
            "rounded-md",
            "bg-default-bg",
            "p-4",
            "outline",
            "outline-inherit",
            "transition-all",
            "duration-200",
            "ease-[cubic-bezier(0.68,-0.55,0.265,1.3)]",
        );

        this.buildShell();
    }

    buildShell() {
        this.shellWrapper = document.createElement("div");
        this.shellWrapper.className = "relative flex-1 min-h-0 overflow-clip";

        this.shell = document.createElement("div");
        this.shell.className = "absolute inset-x-0 bottom-0 min-h-full";

        this.shellWrapper.appendChild(this.shell);
        this.container.appendChild(this.shellWrapper);
    }

    sleep(ms) {
        return new Promise((resolve) => {
            if (this.cancelled) return resolve();
            setTimeout(resolve, ms);
        });
    }

    random(min, max) {
        return Math.random() * (max - min) + min;
    }

    randomDelay(char) {
        if (char === " ")
            return this.random(
                Timing.typing.space.min,
                Timing.typing.space.max,
            );
        if (",.;:!?".includes(char))
            return this.random(
                Timing.typing.punctuation.min,
                Timing.typing.punctuation.max,
            );
        return this.random(
            Timing.typing.default.min,
            Timing.typing.default.max,
        );
    }

    async loadJSON() {
        // Pre-bundled data (static import) — the only build-safe path: a
        // runtime `new URL(jsonPath, import.meta.url)` fetch resolves against
        // the hashed bundle URL and breaks once deployed.
        if (this.jsonData) return this.jsonData;

        const data = await fetch(new URL(this.jsonPath, import.meta.url));
        if (!data.ok)
            throw new Error(
                `Error! Failed to load ${this.jsonPath}: ${data.status}`,
            );
        return await data.json();
    }

    createPrompt(preDefPrompt = null, customPath = null) {
        const prompt = document.createElement("code");
        prompt.className = "typing";
        const defPrompt =
            `<span class="text-default-hover-bg">frenzy_1</span>` +
            `<span class="text-default-success-text">@Portfolio</span>` +
            `:<span class="text-information">${customPath ?? "~"}</span>$ `;
        prompt.innerHTML = preDefPrompt ?? defPrompt;
        return prompt;
    }

    async typeLine(elem, line) {
        elem.className = "text-default-hover-bg";
        const textNode = document.createTextNode("");
        elem.appendChild(textNode);
        elem.classList.add("typing", "no-blink");
        for (const char of line) {
            textNode.data += char;
            await this.sleep(this.randomDelay(char));
        }
        elem.classList.remove("no-blink");
        return textNode;
    }

    async renderOutput(elem, outputBlock) {
        const imageDivWrapper = document.createElement("div");
        let hasImages = false;

        for (const segment of outputBlock) {
            for (const part of segment.segments) {
                if (part.text) {
                    for (const text of part.text) {
                        if (part.class) {
                            const styledSpan = document.createElement("span");
                            styledSpan.className = part.class;
                            styledSpan.textContent = text;
                            elem.appendChild(styledSpan);
                        } else {
                            elem.appendChild(document.createTextNode(text));
                        }
                    }
                }

                if (part.image) {
                    hasImages = true;
                    elem.insertAdjacentElement("afterend", imageDivWrapper);

                    for (const image of part.image) {
                        const imageDiv = document.createElement("div");
                        imageDiv.className = `rounded-md h-120 ${part.class ?? "bg-center"} bg-no-repeat`;
                        imageDiv.setAttribute(
                            "style",
                            `background-image: url(${image});`,
                        );

                        imageDivWrapper.appendChild(imageDiv);
                    }
                }
            }

            if (imageDivWrapper.childNodes.length > 0) {
                elem.remove();
            } else {
                elem.appendChild(document.createElement("br"));
            }
        }

        return hasImages;
    }

    async deleteLine(node) {
        while (node.data) {
            node.data = node.data.slice(0, -1);
            await this.sleep(
                this.random(Timing.typing.delete.min, Timing.typing.delete.max),
            );
        }
    }

    async renderCommand(step, prev) {
        let prompt = null;

        if (prev.step === null || prev.step.type !== "output") {
            prompt = this.createPrompt(null, step.path ?? null);
            if (prev.elem) prev.elem.classList.remove("typing");
            this.shell.appendChild(prompt);
            await this.sleep(
                this.random(Timing.delay.prompt.min, Timing.delay.prompt.max),
            );
        }

        const elem = document.createElement("code");
        if (prev.prompt) prev.prompt.classList.remove("typing");
        if (prompt) prompt.classList.remove("typing");
        this.shell.appendChild(elem);

        await this.typeLine(elem, step.text[0]);
        await this.sleep(
            this.random(Timing.delay.command.min, Timing.delay.command.max),
        );
        this.shell.appendChild(document.createElement("br"));

        return { step, prompt, elem };
    }

    async displayOutput(step, prev) {
        if (prev.prompt) prev.prompt.classList.remove("typing");
        if (prev.elem) prev.elem.classList.remove("typing");

        const elem = document.createElement("pre");
        elem.classList.add("text-default-hover-bg");
        this.shell.appendChild(elem);

        const hasImages = await this.renderOutput(elem, step.lines);
        const prompt = this.createPrompt(null, prev.step.path ?? null);
        this.shell.appendChild(prompt);
        await this.sleep(
            hasImages
                ? this.random(Timing.delay.image.min, Timing.delay.image.max)
                : this.random(Timing.delay.output.min, Timing.delay.output.max),
        );

        return { step, prompt, elem };
    }

    async renderReTries(step, prev, delay) {
        let prompt = null;

        if (prev.step === null || prev.step.type !== "output") {
            prompt = this.createPrompt(step.prompt ?? null);
            if (prev.elem) prev.elem.classList.remove("typing");
            this.shell.appendChild(prompt);
            await this.sleep(
                this.random(Timing.delay.prompt.min, Timing.delay.prompt.max),
            );
        }

        const elem = document.createElement("code");
        if (prev.prompt) prev.prompt.classList.remove("typing");
        if (prompt) prompt.classList.remove("typing");
        this.shell.appendChild(elem);

        await this.typeLine(elem, step.text[0]);

        if (step.drafts.length) {
            for (let i = 0; i < step.drafts.length; ++i) {
                const draftNode = await this.typeLine(elem, step.drafts[i]);
                await this.sleep(this.random(delay.min, delay.max));
                if (i !== step.drafts.length - 1)
                    await this.deleteLine(draftNode);
            }
        }

        this.shell.appendChild(document.createElement("br"));
        return { step, prompt, elem };
    }

    async renderStep(step, prev) {
        let result = { prompt: null, elem: null };

        switch (step.type) {
            case "command":
                result = await this.renderCommand(step, prev);
                break;
            case "output":
                result = await this.displayOutput(step, prev);
                break;
            case "draft":
                result = await this.renderReTries(
                    step,
                    prev,
                    Timing.delay.drafts,
                );
                break;
            case "mistype":
                result = await this.renderReTries(
                    step,
                    prev,
                    Timing.delay.mistype,
                );
                break;
            case "clear":
                this.shellWrapper.remove();
                this.buildShell();
                break;
        }

        return { step, ...result };
    }

    async startSequence() {
        const data = await this.loadJSON();
        let shouldLoop = data.sequence
            .flat()
            .some((step) => step.type === "loop");

        do {
            let prev = { step: null, prompt: null, elem: null };

            for (const sequence of data.sequence) {
                for (const step of sequence) {
                    if (this.cancelled) return;
                    if (step.type === "loop") break;
                    prev = await this.renderStep(step, prev);
                }
            }
        } while (shouldLoop && !this.cancelled);
    }

    async open() {
        this.containerOpened = true;
        this.cancelled = false;
        this.container.classList.remove("scale-0");

        await this.sleep(
            this.random(Timing.delay.startEnd.min, Timing.delay.startEnd.max),
        );

        if (
            this.shell &&
            (this.jsonData || this.jsonPath) &&
            this.containerOpened
        ) {
            this.sequencePromise = this.startSequence();
            await this.sequencePromise;
        }
    }

    async close() {
        if (!this.containerOpened) return;
        this.containerOpened = false;
        this.cancelled = true;
        await this.sequencePromise;

        this.cancelled = false;
        await this.sleep(
            this.random(Timing.delay.startEnd.min, Timing.delay.startEnd.max),
        );
        this.container.classList.add("scale-0");
    }
}

export { Terminal };
