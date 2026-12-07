import { expect, test } from "@playwright/test";

async function scrollTo(page, y) {
    await page.evaluate((top) => {
        window.scrollTo({ top, behavior: "instant" });
    }, y);
    await expect.poll(() => page.evaluate(() => window.scrollY)).toBe(y);
    await page.waitForTimeout(120);
}

async function wordOpacities(page, index) {
    return page.locator(".section-flow__word").nth(index).evaluate((word) =>
        [...word.children].map((letter) => letter.style.opacity),
    );
}

test("the first queued heading stays off the hero and returns reversibly", async ({
    page,
}) => {
    await page.emulateMedia({ reducedMotion: "no-preference" });
    await page.goto("/");
    await expect(page.locator(".section-flow__word")).toHaveCount(5);

    expect(await wordOpacities(page, 0)).toEqual(Array(8).fill("0"));
    expect(await wordOpacities(page, 1)).toEqual(Array(15).fill("0"));

    const idleWrites = await page.evaluate(
        () =>
            new Promise((resolve) => {
                let writes = 0;
                const observer = new MutationObserver((records) => {
                    writes += records.length;
                });
                observer.observe(document.querySelector(".section-flow"), {
                    attributes: true,
                    subtree: true,
                    attributeFilter: ["style"],
                });
                setTimeout(() => {
                    observer.disconnect();
                    resolve(writes);
                }, 500);
            }),
    );
    expect(idleWrites).toBe(0);

    await scrollTo(page, 60);
    expect(await wordOpacities(page, 0)).toEqual(Array(8).fill("1"));

    await scrollTo(page, 300);
    const ridingRotations = await page
        .locator(".section-flow__word")
        .nth(0)
        .evaluate((word) =>
            [...word.children].map((letter) =>
                /rotate\((-?\d+(?:\.\d+)?)deg\)/.exec(
                    letter.style.transform,
                )?.[1],
            ),
        );
    expect(ridingRotations).toEqual(Array(8).fill("-90"));

    await scrollTo(page, 800);
    expect(await wordOpacities(page, 0)).toEqual(Array(8).fill("1"));
    expect(await wordOpacities(page, 1)).toEqual(Array(15).fill("1"));
    const stackedTop = await page
        .locator(".section-flow__word")
        .nth(0)
        .evaluate((word) => word.children[0].getBoundingClientRect().top);
    expect(stackedTop).toBe(32);

    await scrollTo(page, 0);
    expect(await wordOpacities(page, 0)).toEqual(Array(8).fill("0"));
    expect(await wordOpacities(page, 1)).toEqual(Array(15).fill("0"));
});
