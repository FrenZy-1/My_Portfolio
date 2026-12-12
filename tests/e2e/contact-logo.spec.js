import { expect, test } from "@playwright/test";

test("contact Q loops formation without falling and leaves scrolling free", async ({
    page,
}) => {
    test.setTimeout(60_000);
    await page.emulateMedia({ reducedMotion: "no-preference" });
    await page.goto("/");
    await expect(page.locator("#pageLoader")).toHaveCount(0, {
        timeout: 15_000,
    });

    const host = page.locator('[data-slot="contact-logo"]');
    await expect(host).toBeVisible();
    await expect(host.locator(".contact-logo__cell")).toHaveCount(16);

    const states = await page.evaluate(
        () =>
            new Promise((resolve) => {
                const host = document.querySelector('[data-slot="contact-logo"]');
                const seen = [host.dataset.state];
                const push = (state) => {
                    if (state && seen.at(-1) !== state) seen.push(state);
                };
                const observer = new MutationObserver((records) => {
                    for (const record of records) {
                        push(record.oldValue);
                        push(record.target.dataset.state);
                    }
                    if (
                        seen
                            .join("→")
                            .includes("building→tail→complete→building")
                    ) {
                        observer.disconnect();
                        resolve(seen);
                    }
                });
                observer.observe(host, {
                    attributes: true,
                    attributeFilter: ["data-state"],
                    attributeOldValue: true,
                });
                setTimeout(() => {
                    observer.disconnect();
                    resolve(seen);
                }, 8_000);
            }),
    );
    expect(states.join("→")).toContain("building→tail→complete→building");
    expect(states).not.toContain("falling");
    expect(states).not.toContain("releasing");

    const cell = host.locator(".contact-logo__cell").first();
    await page.evaluate(() => document.documentElement.setAttribute("data-theme", "dark"));
    const darkColor = await cell.evaluate((el) => getComputedStyle(el).backgroundColor);
    await page.evaluate(() => document.documentElement.setAttribute("data-theme", "light"));
    const lightColor = await cell.evaluate((el) => getComputedStyle(el).backgroundColor);
    expect(lightColor).not.toBe(darkColor);

    await page.locator("#contact").scrollIntoViewIfNeeded();
    const before = await page.evaluate(() => window.scrollY);
    await page.mouse.move(640, 450);
    await page.mouse.wheel(0, -240);
    await expect
        .poll(() => page.evaluate(() => window.scrollY))
        .toBeLessThan(before);
    expect(
        await page.evaluate(async () => {
            const { lenis } = await import("/src/scripts/lenis.js");
            return lenis.isStopped;
        }),
    ).toBe(false);

    await page.locator('[data-action="open-contact"]').click();
    await expect(page.locator("#contactDialog")).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(page.locator("#contactDialog")).toBeHidden();
});

test("reduced motion shows a static completed contact Q", async ({ page }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.goto("/");
    await expect(page.locator("#pageLoader")).toHaveCount(0, {
        timeout: 15_000,
    });

    const host = page.locator('[data-slot="contact-logo"]');
    await expect(host).toHaveAttribute("data-state", "complete");
    const opacities = await host
        .locator(".contact-logo__cell")
        .evaluateAll((cells) =>
            cells.map((cell) => getComputedStyle(cell).opacity),
        );
    expect(opacities).toEqual(Array(16).fill("1"));
    await page.waitForTimeout(800);
    await expect(host).toHaveAttribute("data-state", "complete");
});
