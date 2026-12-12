import { expect, test } from "@playwright/test";

async function visibleCount(page) {
    return page.locator(".hypr-win:not([hidden])").count();
}

async function styleLeft(page, id) {
    return page
        .locator(`.hypr-win[data-window="${id}"]`)
        .evaluate((win) => Number.parseFloat(win.style.left));
}

async function maximize(page, id) {
    const body = page.locator(`.hypr-win[data-window="${id}"] .hypr-win__body`);
    const box = await body.boundingBox();
    await body.click({
        position: { x: Math.min(300, box.width - 20), y: 20 },
    });
    await expect(page.locator(`.hypr-win[data-window="${id}"]`)).toHaveClass(
        /is-maximized/,
    );
}

test("skills windows drag, maximize, restore, and keep closed windows closed", async ({
    page,
}) => {
    test.setTimeout(90_000);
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
    await page.locator("#skills").scrollIntoViewIfNeeded();
    await page.waitForTimeout(250);

    const frameworks = page.locator('.hypr-win[data-window="frameworks"]');
    const before = await styleLeft(page, "frameworks");
    const titlebar = frameworks.locator(".hypr-win__titlebar");
    const box = await titlebar.boundingBox();
    await page.mouse.move(box.x + 120, box.y + box.height / 2);
    await page.mouse.down();
    await page.waitForTimeout(60);
    await page.mouse.move(box.x + 220, box.y + box.height / 2 + 60, { steps: 10 });
    await page.waitForTimeout(60);
    await page.mouse.up();

    expect(await styleLeft(page, "frameworks")).toBeGreaterThan(before + 50);
    await expect(frameworks).toHaveClass(/is-floating/);
    await expect(frameworks).not.toHaveClass(/is-maximized/);
    expect(await visibleCount(page)).toBe(4);

    await maximize(page, "frameworks");
    expect(await visibleCount(page)).toBe(1);
    await expect(page.locator(".hypr-taskbar")).toBeVisible();
    await expect(page.locator('[data-task-window="languages"]')).toHaveAttribute(
        "data-state",
        "minimized",
    );
    const maxWidth = await frameworks.evaluate((win) => win.getBoundingClientRect().width);
    const gridWidth = await page.locator(".hypr-grid").evaluate((grid) => grid.getBoundingClientRect().width);
    expect(maxWidth).toBeCloseTo(gridWidth, 0);

    await page.locator('[data-task-window="languages"]').click();
    expect(await visibleCount(page)).toBe(4);
    expect(await styleLeft(page, "frameworks")).toBeGreaterThan(before + 50);

    await maximize(page, "tools");
    await page.locator(".hypr-foot").click();
    expect(await visibleCount(page)).toBe(4);

    await maximize(page, "concepts");
    await page.keyboard.press("Escape");
    expect(await visibleCount(page)).toBe(4);

    await page.locator('.hypr-win[data-window="concepts"] .hypr-win__close').click();
    await maximize(page, "languages");
    await page.locator(".hypr-foot").click();
    expect(await visibleCount(page)).toBe(3);
    await expect(page.locator('.hypr-win[data-window="concepts"]')).toBeHidden();

    await page.locator('.hypr-win[data-window="languages"]').focus();
    await page.keyboard.press("Delete");
    await expect(page.locator('.hypr-win[data-window="languages"]')).toBeHidden();
    await page.locator('[data-task-window="languages"]').click();
    expect(await visibleCount(page)).toBe(3); // concepts stays user-closed

    await page.setViewportSize({ width: 390, height: 844 });
    await page.waitForTimeout(250);
    const mobileBefore = await page
        .locator('.hypr-win[data-window="tools"]')
        .evaluate((win) => win.style.left);
    expect(mobileBefore).toBe("");
    await maximize(page, "tools");
    expect(await visibleCount(page)).toBe(1);
    await page.locator(".hypr-foot").click();
    expect(await visibleCount(page)).toBe(3);

    const dimensions = await page.evaluate(() => ({
        viewport: window.innerWidth,
        content: document.documentElement.scrollWidth,
    }));
    expect(dimensions.content).toBeLessThanOrEqual(dimensions.viewport + 1);
    expect(errors).toEqual([]);
});
