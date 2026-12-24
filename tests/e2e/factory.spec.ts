import { expect, test } from "@playwright/test";

test("a visitor sees the real factory move and advance exactly one index", async ({ page }) => {
    await page.goto("/");
    await expect(page.getByRole("heading", { name: "Factory operations" })).toBeVisible();
    await expect(page.getByText("LIVE CONNECTION", { exact: true })).toBeVisible({ timeout: 30_000 });
    const modules = page.locator("[data-module]");
    await expect(modules).toHaveCount(3);
    await expect(page.locator('[data-module][data-location="0"]')).toHaveCount(3);
    const ram = page.locator('[data-module="RAM"]');
    const initialX = (await ram.boundingBox())!.x;

    await page.getByRole("button", { name: "Start factory" }).click();
    await expect(page.getByRole("button", { name: "Authorize" })).toBeVisible({ timeout: 65_000 });
    await expect(page.getByText("MISSION ACCOMPLISHED")).toHaveCount(0);
    await page.getByRole("button", { name: "Authorize" }).click();

    await expect(ram).toHaveAttribute("data-location", "1", { timeout: 40_000 });
    // Assert the physical layout also responds; data attributes alone do not
    // prove that the CSS transition moved the machine.
    await expect.poll(async () => (await ram.boundingBox())!.x).toBeGreaterThan(initialX + 20);
    await expect(page.getByText("MISSION ACCOMPLISHED")).toBeVisible({ timeout: 45_000 });
    await expect(page.getByText("index: 0 → 1", { exact: true })).toBeVisible();
    await expect(page.locator('[data-module][data-location="1"]')).toHaveCount(3);
    await expect(modules).toHaveCount(3);
    await expect(page.getByRole("button", { name: "New session" })).toBeVisible();
});

test("a visitor can deny migration without any module moving or index reveal", async ({ page }) => {
    await page.goto("/");
    await expect(page.getByText("LIVE CONNECTION", { exact: true })).toBeVisible({ timeout: 30_000 });
    await page.getByRole("button", { name: "Start factory" }).click();
    await expect(page.getByRole("button", { name: "Deny" })).toBeVisible({ timeout: 65_000 });
    await page.getByRole("button", { name: "Deny" }).click();
    await expect(page.getByRole("button", { name: "New session" })).toBeVisible({ timeout: 30_000 });
    await expect(page.getByText("Authorization denied.", { exact: true }).first()).toBeVisible();
    await expect(page.locator('[data-module][data-location="0"]')).toHaveCount(3);
    await expect(page.getByText("MISSION ACCOMPLISHED")).toHaveCount(0);
});
