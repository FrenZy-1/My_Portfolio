import { lenis } from "./lenis.js";
import { travelTo } from "./scrollTravel.js";
import { prefersReducedMotion } from "./utils/prefs.js";

// Nav
document.getElementById("menuButton").addEventListener("click", () => {
    menuContainer.classList.toggle("opened");
    menuButton.classList.toggle("active");
});

document.addEventListener("click", (e) => {
    const clickedInsideMenu = menuContainer.contains(e.target);
    const clickedMenuButton = menuButton.contains(e.target);

    if (
        menuContainer.classList.contains("opened") &&
        !clickedInsideMenu &&
        !clickedMenuButton
    ) {
        menuContainer.classList.remove("opened");
        menuButton.classList.remove("active");
    }
});

// Internal navigation is centralized here so every site anchor releases an
// active deck before Lenis starts the requested scroll. The projects section
// listens for this event and does not run its own forward/backward travel.
document.addEventListener("click", (event) => {
    const link =
        event.target instanceof Element
            ? event.target.closest('header a[href^="#"], #returnToTop[href^="#"]')
            : null;
    if (!link) return;

    const hash = link.getAttribute("href");
    if (!hash || !document.querySelector(hash)) return;

    event.preventDefault();
    window.dispatchEvent(
        new CustomEvent("portfolio:navigate", { detail: { hash } }),
    );
    lenis.start();

    menuContainer.classList.remove("opened");
    menuButton.classList.remove("active");
    if (window.location.hash !== hash) {
        window.history.pushState(null, "", hash);
    }
    travelTo(lenis, hash, {
        duration: prefersReducedMotion() ? 0 : 1.1,
    });
});

// Nav generation
const navLinks = ["About Me", "Projects", "Skills", "Experience", "Contact"];
const nav = document.querySelector("nav");

nav.innerHTML = navLinks
    .map(
        (link) => `
  <a href="#${link.toLowerCase().replace(" ", "-")}" class="group relative flex justify-center rounded-md">
    <span class="absolute top-0 left-0 h-full w-0 rounded-md bg-default-hover-bg transition-all duration-100 group-hover:w-full group-focus:outline group-focus:outline-default-text group-active:w-full group-active:bg-default-label-bg group-active:outline-2 group-active:outline-inherit"></span>
    <span class="relative z-10">${link}</span>
  </a>
`,
    )
    .join("");
