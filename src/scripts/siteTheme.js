import { Theme } from "../background/js/theme/theme.js";

const root = document.documentElement;
const highlighter = document.getElementById("themeHighlighter");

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

    // The ASCII logo uses currentColor, so it follows the theme with no
    // additional material or model-specific work.
    Theme.init();
}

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
