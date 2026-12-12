import { expect, test } from "@playwright/test";

test("deck engagement waits for an in-progress heading snap to land", async ({
    page,
}) => {
    test.setTimeout(45_000);
    await page.emulateMedia({ reducedMotion: "no-preference" });
    await page.goto("/");
    await expect(page.locator("#pageLoader")).toHaveCount(0, {
        timeout: 15_000,
    });
    await expect(page.locator(".section-flow__word")).toHaveCount(5);

    await page.evaluate(async () => {
        const { lenis } = await import("/src/scripts/lenis.js");
        const section = document.getElementById("projects");

        window.__deckStopY = null;
        const stop = lenis.stop.bind(lenis);
        lenis.stop = () => {
            window.__deckStopY = window.scrollY;
            stop();
        };

        // Exercise the handshake during About Me's peel. The production
        // geometry normally resolves peels before the deck covers; this
        // controlled rect makes the race directly reproducible.
        section.getBoundingClientRect = () => ({
            top: 0,
            bottom: window.innerHeight,
            left: 0,
            right: window.innerWidth,
            width: window.innerWidth,
            height: window.innerHeight,
            x: 0,
            y: 0,
            toJSON() {},
        });
    });

    await page.evaluate(() => {
        window.scrollTo({ top: 700, behavior: "instant" });
    });
    await expect.poll(() => page.evaluate(() => window.scrollY)).toBe(700);
    await page.waitForTimeout(100);

    expect(await page.evaluate(() => window.__deckStopY)).toBeNull();
    await expect(page.locator("#projects")).not.toHaveClass(/is-deck-active/);

    await expect(page.locator("#projects")).toHaveClass(/is-deck-active/, {
        timeout: 8_000,
    });

    const stopY = await page.evaluate(() => window.__deckStopY);
    expect(stopY).toBeGreaterThan(700);

    // The first word must have completed its peel into the 32px top slot
    // before Lenis was stopped and the deck took ownership.
    const stackedTop = await page
        .locator(".section-flow__word")
        .nth(0)
        .evaluate((word) => word.children[0].getBoundingClientRect().top);
    expect(stackedTop).toBeCloseTo(32, 0);

    // Once engaged, the existing forward boundary release must still hand
    // control back to Lenis and land at the next section.
    for (let index = 0; index < 7; index++) {
        await page.keyboard.press("ArrowDown");
    }
    await expect(page.locator("#projects")).not.toHaveClass(/is-deck-active/);
    await expect
        .poll(() =>
            page.locator("#skills").evaluate((section) => section.getBoundingClientRect().top),
        )
        .toBe(0);
});
