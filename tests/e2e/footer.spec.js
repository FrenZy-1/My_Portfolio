import { expect, test } from "@playwright/test";

async function scrollToBottom(page) {
    await page.evaluate(() => {
        window.scrollTo({
            top: document.documentElement.scrollHeight - window.innerHeight,
            behavior: "instant",
        });
    });
    await expect
        .poll(() =>
            page.evaluate(
                () =>
                    document.documentElement.scrollHeight -
                    window.innerHeight -
                    window.scrollY,
            ),
        )
        .toBeLessThanOrEqual(1);
    await page.waitForTimeout(150);
}

test("FRENZY footer completes the page without breaking scroll chrome", async ({
    page,
}) => {
    test.setTimeout(60_000);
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

    const footer = page.locator("footer.frenzy-footer");
    await expect(footer).toHaveAttribute("aria-label", "FRENZY");
    const letters = footer.locator(".frenzy-footer__letters > span");
    await expect(letters).toHaveCount(6);
    expect((await letters.allTextContents()).join("")).toBe("FRENZY");

    await scrollToBottom(page);
    await expect(footer).toBeVisible();

    const needleTop = await page
        .locator(".section-ruler__needle")
        .evaluate((el) => el.getBoundingClientRect().top);
    expect(needleTop).toBeGreaterThan(700);
    const tick100 = page
        .locator(".section-ruler__tick.is-major")
        .filter({ hasText: "100" });
    await expect(tick100).toHaveCount(1);
    const tickTop = await tick100.evaluate((el) => el.getBoundingClientRect().top);
    expect(Math.abs(needleTop - tickTop)).toBeLessThanOrEqual(20);

    const contactWord = page.locator(".section-flow__word").nth(4);
    expect(
        await contactWord.evaluate((word) => word.children[0].style.opacity),
    ).toBe("1");
    const contactTop = await contactWord.evaluate(
        (word) => word.children[0].getBoundingClientRect().top,
    );
    expect(contactTop).toBeCloseTo(32, 0);

    const overlaps = await page.evaluate(() => {
        const button = document.getElementById("returnToTop").getBoundingClientRect();
        return [...document.querySelectorAll(".frenzy-footer__letters > span")].some(
            (letter) => {
                const rect = letter.getBoundingClientRect();
                return (
                    rect.left < button.right &&
                    rect.right > button.left &&
                    rect.top < button.bottom &&
                    rect.bottom > button.top
                );
            },
        );
    });
    expect(overlaps).toBe(false);

    await page.locator("#returnToTop").click();
    await expect
        .poll(() => page.locator("#hero").evaluate((el) => Math.abs(el.getBoundingClientRect().top)))
        .toBeLessThanOrEqual(2);

    await page.evaluate(() => document.documentElement.setAttribute("data-theme", "dark"));
    const darkColor = await letters.first().evaluate((el) => getComputedStyle(el).color);
    await page.evaluate(() => document.documentElement.setAttribute("data-theme", "light"));
    const lightColor = await letters.first().evaluate((el) => getComputedStyle(el).color);
    expect(lightColor).not.toBe(darkColor);

    for (const viewport of [
        { width: 1296, height: 899 },
        { width: 390, height: 844 },
    ]) {
        await page.setViewportSize(viewport);
        await page.waitForTimeout(200);
        const dimensions = await page.evaluate(() => ({
            viewport: window.innerWidth,
            content: document.documentElement.scrollWidth,
        }));
        expect(dimensions.content).toBeLessThanOrEqual(dimensions.viewport + 1);
        await scrollToBottom(page);
        await expect(letters).toHaveCount(6);
    }
});
