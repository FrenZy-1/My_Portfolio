import { expect, test } from "@playwright/test";

async function scrollTo(page, y) {
    const target = Math.round(y);
    await page.evaluate((top) => {
        window.scrollTo({ top, behavior: "instant" });
    }, target);
    await expect.poll(() => page.evaluate(() => window.scrollY)).toBe(target);
    await page.waitForTimeout(120);
}

async function expectDesignToStayUnhijacked(page) {
    await expect(page.locator("#projects")).not.toHaveClass(/is-deck-active/);
    const stopped = await page.evaluate(async () => {
        const { lenis } = await import("/src/scripts/lenis.js");
        return lenis.isStopped;
    });
    expect(stopped).toBe(false);
}

test("graphic design scrolls naturally and never engages the card deck", async ({
    page,
}) => {
    test.setTimeout(60_000);
    await page.goto("/");
    await page.locator("#tab-design").click();
    await expect(page.locator("#panel-design")).toBeVisible();

    await page.evaluate(async () => {
        const { buildDesignGrid } = await import(
            "/src/scripts/projects/designGrid.js"
        );
        const entries = Array.from({ length: 12 }, (_, index) => ({
            Name: `Fixture design ${index + 1}`,
        }));
        buildDesignGrid(
            document.querySelector('[data-slot="design-grid"]'),
            entries,
        );
    });
    await expect(page.locator(".design-grid__item")).toHaveCount(12);
    await page.waitForTimeout(200);

    const geometry = await page.locator("#projects").evaluate((section) => ({
        top: section.getBoundingClientRect().top + window.scrollY,
        height: section.getBoundingClientRect().height,
        viewport: window.innerHeight,
    }));
    expect(geometry.height).toBeGreaterThan(geometry.viewport);

    await scrollTo(page, geometry.top + 80);
    await expectDesignToStayUnhijacked(page);

    // Leave the covering range, which used to clear the controller lock,
    // then re-enter. The active design tab must still prevent re-engagement.
    await scrollTo(page, geometry.top + geometry.height + 200);
    await expectDesignToStayUnhijacked(page);
    await scrollTo(page, geometry.top + 80);
    await expectDesignToStayUnhijacked(page);

    const beforeWheel = await page.evaluate(() => window.scrollY);
    await page.mouse.move(640, 450);
    await page.mouse.wheel(0, 240);
    await expect
        .poll(() => page.evaluate(() => window.scrollY))
        .toBeGreaterThan(beforeWheel);
    await expectDesignToStayUnhijacked(page);
});
