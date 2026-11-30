/**
 * Experience section: terminal-inspired `git log` presentation.
 *
 * Data-driven from experience.json. The `$ git log --experience` command is
 * typed once when the section first becomes visible (instant when the visitor
 * prefers reduced motion), then commit blocks stagger in. Measurable results
 * from the CV (20%, 10%) are highlighted through the `highlights` arrays —
 * the section never invents metrics beyond what the data provides.
 *
 * `certificate` is reserved in the data schema: null renders a dim comment
 * line marking the slot; a future { label, url } object will render a real
 * link without any code changes.
 */

import gsap from "gsap";

import { escapeHtml, onMotionPreferenceChange, prefersReducedMotion } from "../utils/prefs.js";

import experienceJson from "../../data/experience/experience.json";

function shortHash(seed) {
    // Decorative, deterministic pseudo-hash derived from the entry identity.
    let hash = 0x811c9dc5;
    for (let i = 0; i < seed.length; ++i) {
        hash ^= seed.charCodeAt(i);
        hash = Math.imul(hash, 0x01000193);
    }
    return (hash >>> 0).toString(16).slice(0, 7);
}

function applyHighlights(text, highlights) {
    let html = escapeHtml(text);
    for (const highlight of highlights ?? []) {
        const escaped = escapeHtml(highlight);
        html = html.replace(
            escaped,
            `<span class="xp-metric">${escaped}</span>`,
        );
    }
    return html;
}

function typeCommand(element, text) {
    return new Promise((resolve) => {
        if (prefersReducedMotion()) {
            element.textContent = text;
            element.classList.remove("typing");
            resolve();
            return;
        }

        element.classList.add("typing", "no-blink");
        let i = 0;
        const timer = setInterval(() => {
            element.textContent = text.slice(0, ++i);
            if (i >= text.length) {
                clearInterval(timer);
                element.classList.remove("no-blink");
                // Let the cursor blink once more, then remove it.
                setTimeout(() => {
                    element.classList.remove("typing");
                    resolve();
                }, 900);
            }
        }, 55);
    });
}

export function initExperience() {
    const section = document.getElementById("experience");
    if (!section) return { destroy() {} };

    const host = section.querySelector('[data-slot="experience-log"]');
    if (!host) return { destroy() {} };

    const entries = Array.isArray(experienceJson.entries) ? experienceJson.entries : [];

    const commandLine = document.createElement("div");
    commandLine.className = "xp-cmd";
    commandLine.innerHTML = `<span class="xp-prompt" aria-hidden="true"><span class="text-default-hover-bg">frenzy_1</span><span class="text-default-success-text">@Portfolio</span>:~$ </span><code class="xp-cmd-text font-code"></code>`;
    host.appendChild(commandLine);

    const log = document.createElement("div");
    log.className = "xp-log";
    host.appendChild(log);

    const commitEls = [];

    entries.forEach((entry) => {
        const hash = shortHash(`${entry.organization}|${entry.role}|${entry.dateLabel}`);

        const commit = document.createElement("article");
        commit.className = "xp-commit rounded-md bg-default-bg p-5 outline outline-inherit";
        commit.innerHTML = `
            <header class="xp-commit__meta font-code text-[15px] leading-relaxed">
                <p><span class="xp-key">commit</span> <span class="xp-hash">${escapeHtml(hash)}</span> <span class="xp-ref">(HEAD -> experience)</span></p>
                <p><span class="xp-key">Author:</span>     Qasim <span class="opacity-60">&lt;FrenZy_1&gt;</span></p>
                <p><span class="xp-key">Date:</span>       ${escapeHtml(entry.dateLabel ?? "")}</p>
            </header>

            <div class="xp-commit__body mt-4">
                <h3 class="xp-role">${escapeHtml(entry.role ?? "")}</h3>
                <p class="mt-1 text-[16px]">
                    <span class="xp-org">${escapeHtml(entry.organization ?? "")}</span>
                    <span class="opacity-50"> — ${escapeHtml(entry.location ?? "")}</span>
                </p>

                <ul class="xp-achievements mt-4">
                    ${(entry.achievements ?? [])
                        .map(
                            (item) => `
                            <li class="xp-achievement">
                                <span class="xp-bullet" aria-hidden="true">-</span>
                                <span>${applyHighlights(item.text ?? "", item.highlights)}</span>
                            </li>
                        `,
                        )
                        .join("")}
                </ul>

                ${
                    entry.certificate
                        ? `<a class="xp-certificate proj-card__link" href="${escapeHtml(entry.certificate.url ?? "#")}" target="_blank" rel="noopener noreferrer">${escapeHtml(entry.certificate.label ?? "certificate")}</a>`
                        : `<p class="xp-certificate-pending font-code text-[14px]" aria-hidden="true"># certificate attachment: pending</p>`
                }
            </div>
        `;
        log.appendChild(commit);
        commitEls.push(commit);
    });

    /* ---------------- entrance choreography ---------------- */

    let played = false;
    const cleanupFns = [];

    // Keep commits invisible until the typed command finishes (motion only).
    if (!prefersReducedMotion()) {
        gsap.set([...log.children], { opacity: 0 });
    }

    // If the visitor enables reduced motion before the section plays,
    // reveal everything immediately.
    cleanupFns.push(
        onMotionPreferenceChange((reduced) => {
            if (reduced && !played) {
                played = true;
                gsap.set([...log.children], { clearProps: "opacity,transform" });
                const cmdText = commandLine.querySelector(".xp-cmd-text");
                if (cmdText) cmdText.textContent = "git log --experience";
            }
        }),
    );

    const io = new IntersectionObserver(
        (observed) => {
            observed.forEach((entry) => {
                if (!entry.isIntersecting || played) return;
                played = true;

                const cmdText = commandLine.querySelector(".xp-cmd-text");
                typeCommand(cmdText, "git log --experience").then(() => {
                    if (prefersReducedMotion()) return;

                    gsap.fromTo(
                        [...log.children],
                        { y: 26, opacity: 0 },
                        {
                            y: 0,
                            opacity: 1,
                            duration: 0.6,
                            stagger: 0.18,
                            ease: "power3.out",
                            clearProps: "transform",
                        },
                    );
                });
            });
        },
        { threshold: 0.35 },
    );

    io.observe(section);

    cleanupFns.push(() => io.disconnect());

    return {
        destroy() {
            cleanupFns.forEach((fn) => fn());
            gsap.killTweensOf([...log.children]);
            host.innerHTML = "";
        },
    };
}
