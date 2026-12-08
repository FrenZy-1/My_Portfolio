import "./style.css";

import { inject } from "@vercel/analytics";

import { App } from "./background/js/app.js";
import { Theme } from "./background/js/theme/theme.js";
import { createHeroWave } from "./scripts/background/heroWave.js";

import "./scripts/siteTheme.js";
import "./scripts/nav.js";
import { Terminal } from "./scripts/terminal/terminal.js";
import { initPageLoader } from "./scripts/logo/logoLoader.js";
import { initAboutReveal } from "./scripts/about/aboutReveal.js";

import heroSequence from "./data/terminal/hero.json";
import aboutMe1Sequence from "./data/terminal/aboutMe1.json";
import { lenis } from "./scripts/lenis.js";

import gsap from "gsap";
import { renderAsciiLogo } from "./scripts/logo/asciiLogo.js";
import { initContactLogo } from "./scripts/logo/contactLogo.js";

import { initSectionChrome } from "./scripts/sectionChrome.js";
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

const pageLoader = initPageLoader();
let loaderDone = pageLoader.isDone();
const heroWave = createHeroWave({
    grid: appGrid,
    injectWave: (...args) => App.injectWave(...args),
});

function startHeroTerminal() {
    if (!loaderDone || !heroVisible || termPlayed) return;
    termPlayed = true;
    timer = setTimeout(async () => {
        await heroTerm.open();
        setTimeout(() => {
            if (heroVisible) contentIndicator.classList.remove("opacity-0");
        }, 3_000);
    }, 4_000);
}

pageLoader.done.then(() => {
    loaderDone = true;
    startHeroTerminal();
});

const heroObs = new IntersectionObserver(
    ([entry]) => {
        heroWave.onHeroRatio(entry.intersectionRatio);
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

            startHeroTerminal();
        } else {
            heroVisible = false;
            returnToTopBtn.classList.remove("scale-0");
            contentIndicator.classList.add("opacity-0");
            if (timer) {
                clearTimeout(timer);
                timer = null;
                termPlayed = false;
            }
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
renderAsciiLogo(document.querySelector('[data-slot="about-ascii"]'));
const aboutReveal = initAboutReveal();

// Projects / Skills / Experience / Contact
const projectsInstance = initProjects({
    canEngage: () => pageLoader.isDone(),
});
const skillsInstance = initSkills();
const experienceInstance = initExperience();
const contactInstance = initContact();
const contactLogo = initContactLogo();
const sectionChrome = initSectionChrome();

// The one application frame. GSAP's ticker is the only requestAnimationFrame
// source; it updates its own root before this listener runs, so GSAP, Lenis,
// the canvas background and the project tilt all advance in the same frame.
gsap.ticker.add((time) => {
    lenis.raf(time * 1000); // ticker time is seconds, Lenis expects ms
    if (appGrid) App.tick(appGrid);
    // The heading publishes its snap state before the deck decides whether
    // it may engage; evaluating against last frame's state can stop Lenis
    // in the middle of a peel.
    sectionChrome.tick(time);
    projectsInstance.tick();
});

// Initialize Vercel Web Analytics
inject();
