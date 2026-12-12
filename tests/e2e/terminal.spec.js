import { expect, test } from "@playwright/test";

async function advanceTimers(page, totalMs, stepMs = 2_000) {
    for (let elapsed = 0; elapsed < totalMs; elapsed += stepMs) {
        await page.clock.fastForward(stepMs);
    }
}

test("bundled terminal data renders staggered hero and about output", async ({
    page,
}) => {
    test.setTimeout(60_000);
    await page.clock.install();
    await page.goto("/");

    await advanceTimers(page, 40_000);

    const about = page.locator("#aboutTerminal1");
    await expect(about).toContainText("whoami");
    await expect(about).toContainText("Qasim Abdul Qadeer");
    await expect(about).toContainText("Nice to meet you!");

    const hero = page.locator("#heroTerminal");
    await expect(hero).toContainText("git status");
    await expect(hero).toContainText("On branch unemployed");
    await expect(hero).toContainText("created: employment/job.html");
});
