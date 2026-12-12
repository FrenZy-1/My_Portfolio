import { expect, test } from "@playwright/test";

test("ASCII Q logo replaces the model viewer and follows both themes", async ({
    page,
}) => {
    const errors = [];
    page.on("pageerror", (error) => errors.push(error.message));
    page.on("console", (message) => {
        if (message.type() === "error") errors.push(message.text());
    });
    await page.route("**/api/github**", (route) =>
        route.fulfill({
            status: 200,
            contentType: "application/json",
            body: JSON.stringify({ notFound: true }),
        }),
    );

    await page.goto("/");
    await expect(page.locator("#pageLoader")).toHaveCount(0, {
        timeout: 15_000,
    });

    const logo = page.locator('[data-slot="about-ascii"]');
    await expect(logo).toBeVisible();
    const text = await logo.textContent();
    expect(text?.split("\n")).toHaveLength(7);
    expect(text).not.toContain("█");
    expect(await page.locator("model-viewer").count()).toBe(0);
    expect(
        await page.evaluate(() => Boolean(customElements.get("model-viewer"))),
    ).toBe(false);

    await page.locator("#menuButton").click();
    await page.locator("#lightThemeButton").click();
    await expect(page.locator("html")).toHaveAttribute("data-theme", "light");
    const lightColor = await logo.evaluate((el) => getComputedStyle(el).color);

    await page.locator("#darkThemeButton").click();
    await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
    const darkColor = await logo.evaluate((el) => getComputedStyle(el).color);
    expect(darkColor).not.toBe(lightColor);
    await expect(logo).toHaveCSS("color", darkColor);

    await page.setViewportSize({ width: 390, height: 844 });
    await page.waitForTimeout(250);
    await expect(logo).toBeVisible();
    expect(await logo.textContent()).toBe(text);
    const dimensions = await page.evaluate(() => ({
        viewport: window.innerWidth,
        content: document.documentElement.scrollWidth,
    }));
    expect(dimensions.content).toBeLessThanOrEqual(dimensions.viewport + 1);
    expect(errors).toEqual([]);
});
