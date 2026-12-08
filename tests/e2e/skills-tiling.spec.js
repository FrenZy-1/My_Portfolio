import { expect, test } from "@playwright/test";

async function visibleWindows(page) {
    return page.evaluate(() =>
        [...document.querySelectorAll(".hypr-win:not([hidden])")].map((win) => {
            const rect = win.getBoundingClientRect();
            return {
                id: win.dataset.window,
                left: rect.left,
                top: rect.top,
                right: rect.right,
                bottom: rect.bottom,
            };
        }),
    );
}

async function expectNoOverlap(page) {
    const rects = await visibleWindows(page);
    for (let i = 0; i < rects.length; i++) {
        for (let j = i + 1; j < rects.length; j++) {
            const a = rects[i];
            const b = rects[j];
            const overlaps =
                a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top;
            expect(overlaps, `${a.id} overlaps ${b.id}`).toBe(false);
        }
    }
    return rects;
}

test("skills windows close, reopen from the taskbar, and retile", async ({
    page,
}) => {
    test.setTimeout(60_000);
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

    await expect(page.locator(".hypr-win:not([hidden])")).toHaveCount(4);
    await expect(page.locator(".hypr-taskbar")).toBeHidden();

    await page.locator('.hypr-win[data-window="languages"] .hypr-win__close').click();
    await expect(page.locator(".hypr-win:not([hidden])")).toHaveCount(3);
    await expect(page.locator(".hypr-taskbar")).toBeVisible();
    await expect(page.locator(".hypr-taskbar__item")).toHaveCount(4);
    await expectNoOverlap(page);

    for (const id of ["frameworks", "tools", "concepts"]) {
        await page.locator(`.hypr-win[data-window="${id}"] .hypr-win__close`).click();
    }
    await expect(page.locator(".hypr-win:not([hidden])")).toHaveCount(0);
    await expect(page.locator(".hypr-taskbar")).toBeVisible();

    await page.locator('[data-task-window="frameworks"]').click();
    await expect(page.locator(".hypr-win:not([hidden])")).toHaveCount(1);
    await page.locator('[data-task-window="tools"]').click();
    await expect(page.locator(".hypr-win:not([hidden])")).toHaveCount(2);
    await expectNoOverlap(page);

    await page.locator('[data-task-window="languages"]').click();
    await page.locator('[data-task-window="concepts"]').click();
    await expect(page.locator(".hypr-win:not([hidden])")).toHaveCount(4);
    await expectNoOverlap(page);

    await page.setViewportSize({ width: 390, height: 844 });
    await page.waitForTimeout(250);
    const mobile = await visibleWindows(page);
    expect(mobile).toHaveLength(4);
    for (let i = 1; i < mobile.length; i++) {
        expect(mobile[i].top).toBeGreaterThanOrEqual(mobile[i - 1].bottom);
    }
    const dimensions = await page.evaluate(() => ({
        viewport: window.innerWidth,
        content: document.documentElement.scrollWidth,
    }));
    expect(dimensions.content).toBeLessThanOrEqual(dimensions.viewport + 1);
    expect(errors).toEqual([]);
});
