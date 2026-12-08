import { expect, test } from "@playwright/test";

const firstLine = "A software engineering student. Building things that just plain work.";
const secondLine = "I like learning.";
const quote = "If it ain't broken, tweak it till it is.";
const normalized = (value = "") => value.replace(/\s+/g, " ").trim();

test("About Me lines arrive in order and resolve to their final text", async ({
    page,
}) => {
    test.setTimeout(45_000);
    await page.emulateMedia({ reducedMotion: "no-preference" });
    await page.goto("/");
    await expect(page.locator("#pageLoader")).toHaveCount(0, {
        timeout: 15_000,
    });

    const blocks = page.locator("#about-me [data-about-reveal]");
    await expect(blocks).toHaveCount(4);
    const initialOpacity = await blocks
        .first()
        .evaluate((element) => getComputedStyle(element).opacity);
    expect(initialOpacity).toBe("0");

    await page.evaluate(() => {
        document.getElementById("about-me").scrollIntoView({
            behavior: "instant",
            block: "center",
        });
    });
    await expect
        .poll(() =>
            blocks
                .first()
                .evaluate((element) =>
                    Number(getComputedStyle(element).opacity),
                ),
        )
        .toBeGreaterThan(0.1);

    const early = normalized(await blocks.first().textContent());
    expect(early).not.toContain(firstLine);

    await expect
        .poll(async () => normalized(await blocks.nth(0).textContent()), {
            timeout: 6_000,
        })
        .toContain(firstLine);
    await expect
        .poll(async () => normalized(await blocks.nth(1).textContent()), {
            timeout: 6_000,
        })
        .toContain(secondLine);
    await expect
        .poll(async () => normalized(await blocks.nth(2).textContent()), {
            timeout: 6_000,
        })
        .toContain(quote);
    await expect
        .poll(async () => normalized(await blocks.nth(3).textContent()), {
            timeout: 6_000,
        })
        .toContain("- Someone");

    expect(await blocks.nth(0).locator("span.opacity-10").count()).toBe(1);
    const decoration = await blocks
        .nth(2)
        .evaluate((element) => getComputedStyle(element).textDecorationLine);
    expect(decoration).toContain("underline");
    for (let index = 0; index < 4; index++) {
        const label = await blocks.nth(index).getAttribute("aria-label");
        expect(label).toBeTruthy();
    }

    const finalText = await blocks.nth(0).textContent();
    await page.evaluate(() => window.scrollTo({ top: 0, behavior: "instant" }));
    await page.waitForTimeout(200);
    await page.evaluate(() => {
        document.getElementById("about-me").scrollIntoView({
            behavior: "instant",
            block: "center",
        });
    });
    await page.waitForTimeout(300);
    expect(await blocks.nth(0).textContent()).toBe(finalText);
});

test("reduced motion shows final About Me text with no reveal", async ({
    page,
}) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.goto("/");
    await expect(page.locator("#pageLoader")).toHaveCount(0, {
        timeout: 15_000,
    });

    const blocks = page.locator("#about-me h3, #about-me blockquote, #about-me label");
    expect(normalized(await blocks.first().textContent())).toContain(
        "A software engineering student",
    );
    expect(await blocks.first().evaluate((el) => getComputedStyle(el).opacity)).toBe("1");
    expect(await blocks.first().evaluate((el) => getComputedStyle(el).transform)).toBe("none");
});
