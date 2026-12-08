import gsap from "gsap";

import { prefersReducedMotion } from "../utils/prefs.js";

const GLYPHS = "!<>-_\\/[]{}—=+*^?#";

/**
 * Deterministic symbol-to-text resolution. Spaces stay spaces and every
 * unresolved character is chosen from its index, so no randomness or DOM
 * churn is needed per frame.
 */
export function resolveText(text, progress, seed = 0) {
    if (progress >= 1) return text;

    const resolved = Math.floor(progress * text.length);
    let output = "";
    for (let index = 0; index < text.length; index++) {
        const char = text[index];
        if (char === " " || index < resolved) {
            output += char;
            continue;
        }
        const hash =
            char.charCodeAt(0) * 31 +
            index * 17 +
            seed * 13 +
            Math.floor(progress * 1_000);
        output += GLYPHS[hash % GLYPHS.length];
    }
    return output;
}

export function initAboutReveal(root = document.getElementById("about-me")) {
    if (!root) return { destroy() {} };

    const blocks = [...root.querySelectorAll("h3, blockquote, label")].filter(
        (block) => block.textContent.trim(),
    );
    if (!blocks.length || prefersReducedMotion()) return { destroy() {} };

    const sources = blocks.map((block, blockIndex) => {
        block.dataset.aboutReveal = "";
        block.setAttribute(
            "aria-label",
            block.textContent.replace(/\s+/g, " ").trim(),
        );
        block.setAttribute("aria-live", "off");

        const nodes = [];
        const walker = document.createTreeWalker(block, NodeFilter.SHOW_TEXT);
        while (walker.nextNode()) {
            nodes.push({
                node: walker.currentNode,
                final: walker.currentNode.nodeValue,
            });
        }

        return { block, nodes, blockIndex };
    });

    gsap.set(blocks, { x: 48, opacity: 0 });

    const timeline = gsap.timeline({ paused: true });
    sources.forEach(({ block, nodes, blockIndex }) => {
        const at = blockIndex * 0.45;
        const state = { progress: 0 };

        timeline.to(
            block,
            { x: 0, opacity: 1, duration: 0.55, ease: "power3.out" },
            at,
        );
        timeline.to(
            state,
            {
                progress: 1,
                duration: 0.7,
                ease: "none",
                onUpdate: () => {
                    nodes.forEach(({ node, final }, nodeIndex) => {
                        node.nodeValue = resolveText(
                            final,
                            state.progress,
                            blockIndex * 7 + nodeIndex,
                        );
                    });
                },
                onComplete: () => {
                    nodes.forEach(({ node, final }) => {
                        node.nodeValue = final;
                    });
                },
            },
            at,
        );
    });
    timeline.set(blocks, { clearProps: "transform,opacity,willChange" });

    let played = false;
    const observer = new IntersectionObserver(
        ([entry]) => {
            if (!entry.isIntersecting || played) return;
            played = true;
            observer.disconnect();
            timeline.play();
        },
        { threshold: 0.35 },
    );
    observer.observe(root);

    return {
        destroy() {
            observer.disconnect();
            timeline.kill();
        },
    };
}
