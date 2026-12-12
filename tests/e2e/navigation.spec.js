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

test("a ruler jump across the projects section lands on its target", async ({
    page,
}) => {
    test.setTimeout(60_000);
    await page.goto("/");
    await expect(page.locator("#pageLoader")).toHaveCount(0, {
        timeout: 15_000,
    });

    await goToSection(page, "skills");
    await page.waitForTimeout(400);

    const rulerWindow = page.locator('[data-slot="ruler-window"]');
    const box = await rulerWindow.boundingBox();
    expect(box).not.toBeNull();

    // The jump travels back to the top of the document, straight through the
    // projects section: the card deck must not seize that travel.
    await page.mouse.click(box.x + box.width / 2, box.y + 1);

    await expect
        .poll(() => page.evaluate(() => window.scrollY), { timeout: 10_000 })
        .toBeLessThanOrEqual(20);

    await expectDeckReleased(page);
});

test("the ruler stays usable while the card deck owns the scroll", async ({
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

    const rulerWindow = page.locator('[data-slot="ruler-window"]');
    const box = await rulerWindow.boundingBox();
    expect(box).not.toBeNull();

    const before = await page.evaluate(() => window.scrollY);
    await page.mouse.click(box.x + box.width / 2, box.y + box.height * 0.25);

    await expect
        .poll(() => page.evaluate(() => window.scrollY), { timeout: 10_000 })
        .not.toBeCloseTo(before, -1);

    await expectDeckReleased(page);
});
