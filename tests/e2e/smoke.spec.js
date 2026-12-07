import { expect, test } from "@playwright/test";

test("the portfolio initializes without runtime errors or horizontal overflow", async ({
    page,
}) => {
    // Repository data is exercised separately; do not make the smoke test
    // depend on GitHub availability or rate limits.
    await page.route("**/api/github**", (route) =>
        route.fulfill({
            status: 200,
            contentType: "application/json",
            body: JSON.stringify({ notFound: true }),
        }),
    );

    const errors = [];
    page.on("pageerror", (error) => errors.push(error.message));
    page.on("console", (message) => {
        if (message.type() === "error") errors.push(message.text());
    });

    await page.goto("/");
    await expect(page).toHaveTitle("My Portfolio");
    await expect(page.locator("#hero")).toBeVisible();
    await expect(page.locator("#bounds > section")).toHaveCount(6);
    await expect(page.locator(".section-flow__word")).toHaveCount(5);
    await expect(page.locator(".section-ruler__tick").first()).toBeVisible();
    await expect(page.locator("#menuButton")).toBeVisible();

    for (const viewport of [
        { width: 1296, height: 899 },
        { width: 390, height: 844 },
    ]) {
        await page.setViewportSize(viewport);
        await page.waitForTimeout(250);
        const dimensions = await page.evaluate(() => ({
            viewport: window.innerWidth,
            content: document.documentElement.scrollWidth,
        }));
        expect(dimensions.content).toBeLessThanOrEqual(dimensions.viewport + 1);
    }

    expect(errors).toEqual([]);
});
