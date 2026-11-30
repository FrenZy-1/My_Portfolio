import { Theme } from "../background/js/theme/theme.js";

const root = document.documentElement;
const highlighter = document.getElementById("themeHighlighter");
const logo = document.querySelector("model-viewer");

function applyTheme(theme) {
    localStorage.setItem("theme", theme);

    if (theme === "system") {
        const isDark = window.matchMedia(
            "(prefers-color-scheme: dark)",
        ).matches;

        highlighter.classList.remove("highlightDark");
        highlighter.classList.add("highlightSystem");

        root.setAttribute("data-theme", isDark ? "dark" : "light");
    } else {
        if (theme === "dark") {
            highlighter.classList.add("highlightDark");
            highlighter.classList.remove("highlightSystem");
        } else {
            highlighter.classList.remove("highlightDark", "highlightSystem");
        }

        root.setAttribute("data-theme", theme);
    }

    Theme.init();
    changeLogoClr();
}

function hexToRGBA(hex) {
    hex = hex.replace("#", "");

    if (hex.length === 3) {
        hex = hex
            .split("")
            .map((c) => c + c)
            .join("");
    }

    const r = parseInt(hex.slice(0, 2), 16) / 255;
    const g = parseInt(hex.slice(2, 4), 16) / 255;
    const b = parseInt(hex.slice(4, 6), 16) / 255;

    return [r, g, b, 0.6];
}

function changeLogoClr() {
    const logoClr = hexToRGBA(
        getComputedStyle(document.documentElement)
            .getPropertyValue("--text")
            .trim(),
    );

    const mat = logo.model?.materials;
    if (!mat) return;

    for (const material of logo.model.materials) {
        material.pbrMetallicRoughness.setBaseColorFactor(logoClr);
    }
}

logo.addEventListener("load", changeLogoClr);

let currTheme = localStorage.getItem("theme") ?? "system";
window.addEventListener("load", () => applyTheme(currTheme));

document.getElementById("lightThemeButton").addEventListener("click", () => {
    currTheme = "light";
    applyTheme(currTheme);
});
document.getElementById("darkThemeButton").addEventListener("click", () => {
    currTheme = "dark";
    applyTheme(currTheme);
});
document.getElementById("systemThemeButton").addEventListener("click", () => {
    currTheme = "system";
    applyTheme(currTheme);
});
