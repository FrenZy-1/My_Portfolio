import { expect, test } from "@playwright/test";

async function lenisStopped(page) {
    return page.evaluate(async () => {
        const { lenis } = await import("/src/scripts/lenis.js");
        return lenis.isStopped;
    });
}

test("the Q loader builds, completes, falls and reveals the hero", async ({
    page,
}) => {
    test.setTimeout(45_000);
    await page.goto("/", { waitUntil: "domcontentloaded" });

    const states = await page.evaluate(
        () =>
            new Promise((resolve) => {
                const root = document.getElementById("pageLoader");
                const seen = [root?.dataset.state ?? "loading"];
                if (!root) return resolve(seen);

                const push = (state) => {
                    if (state && seen.at(-1) !== state) seen.push(state);
                };
                const observer = new MutationObserver((records) => {
                    for (const record of records) {
                        push(record.oldValue);
                        push(record.target.dataset.state);
                    }
                    if (seen.at(-1) === "done") {
                        observer.disconnect();
                        resolve(seen);
                    }
                });
                observer.observe(root, {
                    attributes: true,
                    attributeFilter: ["data-state"],
                    attributeOldValue: true,
                });
                setTimeout(() => {
                    observer.disconnect();
                    resolve(seen);
                }, 15_000);
            }),
    );

    expect(states).toEqual([
        "loading",
        "completing",
        "falling",
        "releasing",
        "done",
    ]);
    await expect(page.locator("#pageLoader")).toHaveCount(0);
    await expect(page.locator("#hero")).toBeVisible();
    expect(await lenisStopped(page)).toBe(false);
});

test("slow assets hold the two tail squares until loading completes", async ({
    page,
}) => {
    test.setTimeout(45_000);
    await page.route("**/ClashDisplay-Bold.woff2", async (route) => {
        await new Promise((resolve) => setTimeout(resolve, 2_500));
        await route.continue();
    });
    await page.goto("/", { waitUntil: "domcontentloaded" });

    await expect(page.locator("#pageLoader")).toBeVisible();
    await page.waitForTimeout(500);
    const tailOpacity = await page
        .locator('.page-loader__cell[data-kind="tail"]')
        .evaluateAll((cells) =>
            cells.map((cell) => getComputedStyle(cell).opacity),
        );
    expect(tailOpacity).toEqual(["0", "0"]);

    await expect(page.locator("#pageLoader")).toHaveCount(0, {
        timeout: 20_000,
    });
    expect(await lenisStopped(page)).toBe(false);
});

test("reduced motion shows a static completed Q and reveals without falling", async ({
    page,
}) => {
    test.setTimeout(45_000);
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.route("**/ClashDisplay-Bold.woff2", async (route) => {
        await new Promise((resolve) => setTimeout(resolve, 2_000));
        await route.continue();
    });
    await page.goto("/", { waitUntil: "domcontentloaded" });

    const initial = await page.evaluate(() => {
        const root = document.getElementById("pageLoader");
        return {
            state: root?.dataset.state ?? "gone",
            opacities: [...document.querySelectorAll(".page-loader__cell")].map(
                (element) => getComputedStyle(element).opacity,
            ),
        };
    });
    expect(initial.state).toBe("loading");
    expect(initial.opacities).toEqual(Array(16).fill("1"));

    const states = await page.evaluate(
        () =>
            new Promise((resolve) => {
                const root = document.getElementById("pageLoader");
                const seen = [root?.dataset.state ?? "loading"];
                const observer = new MutationObserver(() => {
                    const state = root?.dataset.state;
                    if (state && seen.at(-1) !== state) seen.push(state);
                    if (state === "done") {
                        observer.disconnect();
                        resolve(seen);
                    }
                });
                observer.observe(root, {
                    attributes: true,
                    attributeFilter: ["data-state"],
                });
                setTimeout(() => {
                    observer.disconnect();
                    resolve(seen);
                }, 15_000);
            }),
    );
    expect(states).toEqual(["loading", "done"]);

    await expect(page.locator("#pageLoader")).toHaveCount(0, {
        timeout: 15_000,
    });
    expect(await lenisStopped(page)).toBe(false);
});
