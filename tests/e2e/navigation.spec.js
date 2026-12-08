import { expect, test } from "@playwright/test";

async function goToSection(page, id) {
    await page.evaluate((sectionId) => {
        document.getElementById(sectionId).scrollIntoView({
            behavior: "instant",
            block: "start",
        });
    }, id);
    await expect
        .poll(() =>
            page.evaluate(
                (sectionId) =>
                    Math.abs(
                        document.getElementById(sectionId).getBoundingClientRect().top,
                    ),
                id,
            ),
        )
        .toBeLessThanOrEqual(2);
}

async function expectDeckReleased(page) {
    await expect(page.locator("#projects")).not.toHaveClass(/is-deck-active/);
    const stopped = await page.evaluate(async () => {
        const { lenis } = await import("/src/scripts/lenis.js");
        return lenis.isStopped;
    });
    expect(stopped).toBe(false);
}

test("site links and go-to-top release the deck before navigating", async ({
    page,
}) => {
    test.setTimeout(60_000);
    await page.goto("/");
    await expect(page.locator("#pageLoader")).toHaveCount(0, {
        timeout: 15_000,
    });

    await goToSection(page, "projects");
    await expect(page.locator("#projects")).toHaveClass(/is-deck-active/, {
        timeout: 5_000,
    });

    await page.locator("#menuButton").click();
    await expect(page.locator("#menuContainer")).toHaveClass(/opened/);
    await page.getByRole("link", { name: "Skills", exact: true }).click();

    await goToSection(page, "skills");
    await expectDeckReleased(page);
    await expect(page.locator("#menuContainer")).not.toHaveClass(/opened/);
    await expect(page).toHaveURL(/#skills$/);
    await page.waitForTimeout(500);
    await expectDeckReleased(page);

    await goToSection(page, "projects");
    await expect(page.locator("#projects")).toHaveClass(/is-deck-active/, {
        timeout: 5_000,
    });

    await page.locator("#returnToTop").click();
    await goToSection(page, "hero");
    await expectDeckReleased(page);
    await expect(page).toHaveURL(/#hero$/);
    await page.waitForTimeout(500);
    await expectDeckReleased(page);
});
