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

function createFlow({ lenis = { scrollTo() {} }, onSnapStateChange } = {}) {
    const root = document.createElement("div");
    document.body.appendChild(root);
    const flow = createHeadingFlow({
        root,
        lenis,
        isSuppressed: () => false,
        onSnapStateChange,
    });
    flow.setSections(sections);
    return { flow, root };
}

function update(flow, scrollY, now = 1_000, dt = 1 / 60) {
    flow.update({
        scrollY,
        vh: 899,
        vw: 1296,
        drift: 0,
        maxScroll: 4623,
        dt,
        now,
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

describe("heading flow snap state", () => {
    afterEach(() => {
        document.body.innerHTML = "";
    });

    it("publishes unresolved, pending, animating, then idle states", () => {
        let target = null;
        let complete = null;
        const lenis = {
            scrollTo: (nextTarget, options) => {
                target = nextTarget;
                complete = options.onComplete;
            },
        };
        const seen = new Set();
        const { flow } = createFlow({
            lenis,
            onSnapStateChange: (state) => seen.add(state),
        });

        expect(flow.getSnapState()).toBe("idle");
        update(flow, 700);
        expect(flow.getSnapState()).toBe("unresolved");

        let now = 1_000;
        for (let frame = 0; frame < 120; frame++) {
            now += 100;
            update(flow, 700, now, 0.1);
            if (flow.getSnapState() === "animating") break;
        }

        expect(seen.has("pending")).toBe(true);
        expect(flow.getSnapState()).toBe("animating");
        expect(target).not.toBeNull();
        expect(complete).not.toBeNull();

        complete();
        update(flow, target, now + 100, 0.1);
        expect(flow.getSnapState()).toBe("idle");
        expect(seen.has("idle")).toBe(true);

        flow.destroy();
    });
});
