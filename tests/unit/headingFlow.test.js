import { afterEach, describe, expect, it } from "vitest";

import { createHeadingFlow } from "../../src/scripts/ruler/headingFlow.js";

const sections = [
    { id: "about-me", label: "About Me", anchor: 899, bottom: 1798 },
    {
        id: "projects",
        label: "What I've Built",
        anchor: 1926,
        bottom: 2825,
    },
];

function createFlow() {
    const root = document.createElement("div");
    document.body.appendChild(root);
    const flow = createHeadingFlow({
        root,
        lenis: { scrollTo() {} },
        isSuppressed: () => false,
    });
    flow.setSections(sections);
    return { flow, root };
}

function update(flow, scrollY) {
    flow.update({
        scrollY,
        vh: 899,
        vw: 1296,
        drift: 0,
        maxScroll: 4623,
        dt: 1 / 60,
        now: 1_000,
    });
}

function opacities(root, wordIndex) {
    return [...root.children[wordIndex].children].map(
        (letter) => letter.style.opacity,
    );
}

describe("heading flow queue entrance", () => {
    afterEach(() => {
        document.body.innerHTML = "";
    });

    it("fades the first word in with scroll and hides it again at the hero", () => {
        const { flow, root } = createFlow();

        update(flow, 0);
        expect(opacities(root, 0)).toEqual(Array(8).fill("0"));

        update(flow, 60);
        expect(opacities(root, 0)).toEqual(Array(8).fill("1"));

        update(flow, 200);
        expect(opacities(root, 0)).toEqual(Array(8).fill("1"));

        update(flow, 0);
        expect(opacities(root, 0)).toEqual(Array(8).fill("0"));

        flow.destroy();
    });

    it("does not rewrite a hidden first word on subsequent frames", async () => {
        const { flow, root } = createFlow();
        update(flow, 0);

        let writes = 0;
        const observer = new MutationObserver((records) => {
            writes += records.length;
        });
        observer.observe(root, {
            attributes: true,
            subtree: true,
            attributeFilter: ["style"],
        });

        update(flow, 0);
        update(flow, 0);
        await Promise.resolve();

        expect(writes).toBe(0);
        observer.disconnect();
        flow.destroy();
    });

    it("keeps the next word gated by its predecessor rather than the hero", () => {
        const { flow, root } = createFlow();

        update(flow, 0);
        expect(opacities(root, 1)).toEqual(Array(15).fill("0"));

        update(flow, 1_000);
        expect(opacities(root, 0)).toEqual(Array(8).fill("1"));
        expect(opacities(root, 1)).toEqual(Array(15).fill("1"));

        flow.destroy();
    });
});
