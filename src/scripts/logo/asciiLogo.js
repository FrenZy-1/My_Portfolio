import { ASCII_LOGO } from "./logoGeometry.js";

/** Render the shared Q bitmap as plain monospace ASCII. */
export function renderAsciiLogo(host) {
    if (!host) return;
    host.textContent = ASCII_LOGO;
}
