import { expect, test } from "@playwright/test";

async function scrollTo(page, y) {
    await page.evaluate((top) => {
        window.scrollTo({ top, behavior: "instant" });
    }, y);
    await expect.poll(() => page.evaluate(() => window.scrollY)).toBe(y);
    await page.waitForTimeout(150);
}

async function installScrollWaveSpy(page) {
    await page.evaluate(async () => {
        // Vite may serve the page's modules with HMR query strings. Import
        // the exact URLs already loaded so the spy wraps the same instances.
        const loaded = performance.getEntriesByType("resource");
        const appUrl =
            loaded.find((entry) => entry.name.includes("/src/background/js/app.js"))
                ?.name ?? "/src/background/js/app.js";
        const configUrl =
            loaded.find((entry) =>
                entry.name.includes("/src/background/js/shared/config.js"),
            )?.name ?? "/src/background/js/shared/config.js";
        const { App } = await import(appUrl);
        const { Config } = await import(configUrl);
        const original = App.injectWave.bind(App);

        window.__scrollWaves = [];
        App.injectWave = (x, y, grid, force) => {
            if (force === Config.wave.force.scroll) {
                window.__scrollWaves.push({ x, y, force });
            }
            return original(x, y, grid, force);
        };
    });
}

test("hero exit injects one bottom-centre radial wave per excursion", async ({
    page,
}) => {
    test.setTimeout(60_000);
    await page.emulateMedia({ reducedMotion: "no-preference" });
    await page.goto("/");
    await expect(page.locator("#pageLoader")).toHaveCount(0, {
        timeout: 15_000,
    });
    await installScrollWaveSpy(page);

    await scrollTo(page, 1_000);
    await expect
        .poll(() => page.evaluate(() => window.__scrollWaves.length))
        .toBe(1);

    const first = await page.evaluate(() => window.__scrollWaves[0]);
    expect(first.x).toBeGreaterThan(500);
    expect(first.x).toBeLessThan(800);
    expect(first.y).toBeGreaterThan(800);
    expect(first.y).toBeLessThan(899);

    await scrollTo(page, 0);
    await scrollTo(page, 1_000);
    await expect
        .poll(() => page.evaluate(() => window.__scrollWaves.length))
        .toBe(2);

    // After a resize the grid rebuilds; the next origin must follow the new
    // bottom row rather than the old viewport geometry.
    await page.setViewportSize({ width: 900, height: 700 });
    await page.waitForTimeout(250);
    await scrollTo(page, 0);
    await scrollTo(page, 800);
    await expect
        .poll(() => page.evaluate(() => window.__scrollWaves.length))
        .toBe(3);
    const resized = await page.evaluate(() => window.__scrollWaves[2]);
    expect(resized.y).toBeGreaterThan(500);
    expect(resized.y).toBeLessThan(700);
});

test("reduced motion suppresses the hero-exit wave", async ({ page }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.goto("/");
    await expect(page.locator("#pageLoader")).toHaveCount(0, {
        timeout: 15_000,
    });
    await installScrollWaveSpy(page);

    await scrollTo(page, 1_000);
    await page.waitForTimeout(300);
    expect(await page.evaluate(() => window.__scrollWaves.length)).toBe(0);
});
