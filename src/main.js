import "./style.css";

import { inject } from "@vercel/analytics";

import { App } from "./background/js/app.js";
import { Theme } from "./background/js/theme/theme.js";

import "./scripts/siteTheme.js";
import "./scripts/nav.js";
import { Terminal } from "./scripts/terminal/terminal.js";

import heroSequence from "./data/terminal/hero.json";
import aboutMe1Sequence from "./data/terminal/aboutMe1.json";
import { lenis, snap, initSnap } from "./scripts/lenis.js";

import gsap from "gsap";
import "@google/model-viewer";

import { initProjects } from "./scripts/projects/projectsSection.js";
import { initSkills } from "./scripts/skills/skillsSection.js";
import { initExperience } from "./scripts/experience/experienceSection.js";
import { initContact } from "./scripts/contact/contactSection.js";

// The background owns no loop of its own; main.js ticks it below.
const appGrid = App.init();

// Hero Section Terminal Sequence
const heroTerm = new Terminal(document.getElementById("heroTerminal"), {
    tabs: [
        "./employment.sh",
        "rm -rf poverty --allow-billions",
        "chmod +x touch-grass",
    ],
    shell: true,
    data: heroSequence,
});
let timer = null;
let termPlayed = false;

const returnToTopBtn = document.getElementById("returnToTop");
let heroVisible = true;

const heroObs = new IntersectionObserver(
    ([entry]) => {
        App.randomWavesActive = entry.intersectionRatio < 0.3;

        if (entry.intersectionRatio >= 0.5) {
            mainCanvas.style.opacity = "1";
        } else {
            mainCanvas.style.opacity = "0.4";
        }

        gsap.to(Theme, {
            shapeClr:
                entry.intersectionRatio <= 0.5
                    ? Theme.styles.getPropertyValue("--bg").trim()
                    : Theme.styles.getPropertyValue("--text").trim(),
            duration: 1,
            ease: "power2.out",
        });

        if (entry.intersectionRatio >= 1) {
            heroVisible = entry.isIntersecting;

            returnToTopBtn.classList.add("scale-0");

            if (!termPlayed) {
                termPlayed = true;
                timer = setTimeout(async () => {
                    await heroTerm.open();
                    setTimeout(async () => {
                        if (heroVisible) {
                            contentIndicator.classList.remove("opacity-0");
                        }
                    }, 3000);
                }, 4000);
            }
        } else {
            heroVisible = false;
            returnToTopBtn.classList.remove("scale-0");
            contentIndicator.classList.add("opacity-0");
            clearTimeout(timer);
            heroTerm.close();
        }
    },
    { threshold: [0, 0.3, 0.4, 0.5, 0.6, 1] },
);

heroObs.observe(hero);

// About Section Mock terminals
const abtTerm1 = new Terminal(document.getElementById("aboutTerminal1"), {
    shellOnly: true,
    shell: true,
    data: aboutMe1Sequence,
});
abtTerm1.open();

// Section Title Anmiation
const titleAnimationStart = 0.4;
const stickThreshold = 0.89;
const titleRelease = 0.5;

const titleState = new WeakMap();

const titleObs = new IntersectionObserver(
    (entries) => {
        entries.forEach((entry) => {
            const section = entry.target;

            let state = titleState.get(section);

            if (!state) {
                state = { stuck: false };
                titleState.set(section, state);
            }

            const h1 = section.querySelector("div:first-child h1");

            if (!h1.dataset.wrapped) {
                const text = h1.textContent.trim();
                h1.innerHTML = "";

                [...text].forEach((char) => {
                    const span = document.createElement("span");

                    span.textContent = char === " " ? "\u00A0" : char;

                    span.style.display = "inline-block";

                    h1.appendChild(span);
                });

                h1.dataset.wrapped = "true";
            }

            const letters = h1.children;

            if (state.stuck) {
                if (entry.intersectionRatio < titleRelease) {
                    state.stuck = false;
                }

                return;
            }

            let progress =
                (entry.intersectionRatio - titleAnimationStart) /
                (1 - titleAnimationStart);

            progress = Math.max(0, Math.min(1, progress));

            if (entry.intersectionRatio >= stickThreshold) {
                progress = 1;
            }

            progress = progress ** 3;

            const stagger = 1 / letters.length;

            [...letters].forEach((letter, i) => {
                const letterProgress = (progress - i * stagger) / stagger;

                const clamped = Math.max(0, Math.min(1, letterProgress));

                letter.style.transform = `translateX(${(1 - clamped) * 100}px)`;

                letter.style.opacity = clamped;
            });

            if (entry.intersectionRatio >= stickThreshold) {
                state.stuck = true;
            }
        });
    },
    {
        threshold: Array.from({ length: 101 }, (_, i) => i / 100),
    },
);

document
    .querySelectorAll(".animatedTitle")
    .forEach((section) => titleObs.observe(section));

// Projects / Skills / Experience / Contact
const projectsInstance = initProjects();
const skillsInstance = initSkills();
const experienceInstance = initExperience();
const contactInstance = initContact();

// The one application frame. GSAP's ticker is the only requestAnimationFrame
// source; it updates its own root before this listener runs, so GSAP, Lenis,
// the canvas background and the project tilt all advance in the same frame.
gsap.ticker.add((time) => {
    lenis.raf(time * 1000); // ticker time is seconds, Lenis expects ms
    if (appGrid) App.tick(appGrid);
    projectsInstance.tick();
});

initSnap();

// Initialize Vercel Web Analytics
inject();
