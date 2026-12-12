import { afterEach, describe, expect, it } from "vitest";

import { renderAsciiLogo } from "../../src/scripts/logo/asciiLogo.js";
import { ASCII_LOGO } from "../../src/scripts/logo/logoGeometry.js";

describe("ASCII logo", () => {
    afterEach(() => {
        document.body.innerHTML = "";
    });

    it("writes the shared cell map into the host", () => {
        const host = document.createElement("pre");
        document.body.appendChild(host);

        renderAsciiLogo(host);

        expect(host.textContent).toBe(ASCII_LOGO);
        expect(ASCII_LOGO).not.toContain("█");
    });

    it("tolerates a missing host", () => {
        expect(() => renderAsciiLogo(null)).not.toThrow();
    });
});
