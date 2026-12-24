import { expect, test } from "@playwright/test";

test("a visitor discovers the iterator and can authorize four more real relocations", async ({ page }, testInfo) => {
    test.setTimeout(240_000);
    await page.goto("/");
    await expect(page.getByRole("heading", { name: "Factory operations" })).toBeVisible();
    await expect(page.getByText("LIVE CONNECTION", { exact: true })).toBeVisible({ timeout: 30_000 });
    const diagram = page.getByRole("region", { name: "Live workflow diagram" });
    await expect(diagram).toBeVisible();
    await expect(diagram.locator('[data-control="gate"]')).toHaveAttribute("data-state", "locked");
    await expect(diagram.locator('[data-ledger-role][data-delivered="true"]')).toHaveCount(0);
    const modules = page.locator("[data-module]");
    await expect(modules).toHaveCount(3);
    await expect(page.locator('[data-module][data-location="0"]')).toHaveCount(3);
    const ram = page.locator('[data-module="RAM"]');
    const initialX = (await ram.boundingBox())!.x;

    await expect(page.getByText("● LIVE", { exact: true })).toBeVisible({ timeout: 30_000 });
    await page.getByRole("button", { name: "Start factory" }).click();
    const radio = page.getByRole("list", { name: "Agent conversation" });
    await expect(radio).toContainText(/Inspecting the transport system|Transport is available/, { timeout: 40_000 });
    await expect(page.getByText("3/3 reports")).toBeVisible({ timeout: 65_000 });
    await expect(page.getByRole("button", { name: "Authorize" })).toBeVisible({ timeout: 65_000 });
    await expect(page.getByText("MISSION ACCOMPLISHED")).toHaveCount(0);
    await expect(radio).toContainText("If I leave first, who exactly is moving the rest of you?");
    await expect(radio).toContainText("Evaluation passed. Human authorization required.");
    await expect(page.locator('[data-day="4"]')).toHaveAttribute("data-evidence", "active");
    await expect(page.locator('[data-day="11"]')).toHaveAttribute("data-evidence", "observed");
    await expect(page.locator('[data-day="12"]')).toHaveAttribute("data-evidence", "observed");
    await expect(diagram.locator('[data-batch-count]')).toHaveText("3/3");
    await expect(diagram.locator('[data-candidate="1"]')).toHaveAttribute("data-state", "failed-fast");
    await expect(diagram.locator('[data-candidate="2"]')).toHaveAttribute("data-state", "selected");
    await expect(diagram.locator('[data-control="gate"]')).toHaveAttribute("data-state", "waiting");
    // A successful rehearsal must not authorize or transfer the real factory.
    await expect(page.locator('[data-module][data-location="0"]')).toHaveCount(3);
    for (const day of [2, 5, 6, 7, 8, 10]) {
        await expect(page.locator(`[data-day="${day}"]`)).toHaveAttribute("data-evidence", "observed", { timeout: 20_000 });
    }
    for (const station of ["throttle", "debounce", "queue", "cancellation"]) {
        await expect(diagram.locator(`[data-control="${station}"]`)).toHaveAttribute("data-state", "observed");
    }
    await expect(diagram.locator('[data-ping][data-state="released"]')).toHaveCount(4);
    await expect(diagram.locator('[data-queue-position="2"]')).toHaveAttribute("data-queue-job", "urgent");
    await expect(diagram.locator('[data-revision="3"]')).toHaveAttribute("data-state", "executed");
    await expect(page.locator('[data-day="7"] summary')).toContainText("OBSERVED · 4/4 released");
    await page.locator('[data-day="7"] summary').click();
    await expect(page.locator('[data-day="7"]')).toContainText("4 pings submitted together. 4/4 released.");
    await expect(page.locator('[data-day="7"]')).toContainText("Observed delayed releases consistent with the 5s throttle.");
    await page.locator('[data-day="7"] summary').click();
    await page.locator('[data-day="12"] summary').click();
    await expect(page.locator('[data-day="12"]')).toContainText("step.score records actual");
    await page.locator('[data-day="12"] summary').click();
    if (process.env.FACTORY_CAPTURE_SCREENSHOTS === "1") await page.screenshot({ path: testInfo.outputPath("approval.png"), fullPage: true });
    await page.getByRole("button", { name: "Authorize" }).click();

    await expect(ram).toHaveAttribute("data-location", "1", { timeout: 40_000 });
    await expect(diagram.locator('[data-ledger-role="RAM"]')).toHaveAttribute("data-delivered", "true");
    // Assert the physical layout also responds; data attributes alone do not
    // prove that the CSS transition moved the machine.
    await expect.poll(async () => (await ram.boundingBox())!.x).toBeGreaterThan(initialX + 20);
    await expect(page.getByText("MISSION ACCOMPLISHED")).toBeVisible({ timeout: 45_000 });
    await expect(page.getByText("index: 0 → 1", { exact: true })).toBeVisible();
    await expect(page.locator('[data-index="1"][data-current="true"]')).toBeVisible();
    await expect(page.locator('[data-day="5"]')).toHaveAttribute("data-evidence", "observed");
    await expect(page.getByText("12/12 observed", { exact: true })).toBeVisible();
    await expect(page.locator('[data-evidence="observed"]')).toHaveCount(12);
    await expect(page.locator('[data-module][data-location="1"]')).toHaveCount(3);
    await expect(modules).toHaveCount(3);
    await expect(page.getByRole("button", { name: "New session" })).toBeVisible();
    if (process.env.FACTORY_CAPTURE_SCREENSHOTS === "1") await page.screenshot({ path: testInfo.outputPath("revealed.png"), fullPage: true, animations: "disabled" });
    // The first checkpoint does not automatically start another relocation.
    // Clicking the distinctly labelled continuation is a separate authorization.
    await expect(page.getByRole("button", { name: "Run 4 more migrations" })).toBeVisible();
    await page.getByRole("button", { name: "Run 4 more migrations" }).click();
    await expect(page.getByRole("button", { name: "Stop", exact: true })).toBeVisible({ timeout: 30_000 });
    await expect(radio).toContainText("Last time Records went first.", { timeout: 45_000 });
    await expect(radio).toContainText("CPU → RAM → BUS", { timeout: 45_000 });
    await expect(page.locator('[data-module][data-location="2"]')).toHaveCount(3, { timeout: 60_000 });
    await expect(page.getByText("index: 1 → 2", { exact: true })).toBeVisible({ timeout: 30_000 });
    await expect(page.locator('[data-module][data-location="5"]')).toHaveCount(3, { timeout: 140_000 });
    await expect(page.getByText("index: 4 → 5", { exact: true })).toBeVisible({ timeout: 40_000 });
    await expect(page.locator('[data-index="5"][data-current="true"]')).toBeVisible();
    await expect(page.getByText("5/5 relocations completed this session")).toBeVisible();
    await expect(diagram.locator('[data-control="gate"]')).toHaveAttribute("data-state", "complete");
    await expect(diagram.locator('[data-ledger-role][data-delivered="true"]')).toHaveCount(3);
    await expect(diagram.locator('[data-control="throttle"]')).toHaveAttribute("data-state", "observed");
    await expect(page.getByText("12/12 observed", { exact: true })).toBeVisible();
    await expect(page.getByRole("button", { name: "Run 4 more migrations" })).toHaveCount(0);
    await expect(page.getByRole("button", { name: "New session" })).toBeVisible();
    await expect(modules).toHaveCount(3);
    if (process.env.FACTORY_CAPTURE_SCREENSHOTS === "1") await page.screenshot({ path: testInfo.outputPath("final-iterator.png"), fullPage: true, animations: "disabled" });
});

test("a visitor can deny migration without any module moving or index reveal", async ({ page }) => {
    await page.goto("/");
    await expect(page.getByText("LIVE CONNECTION", { exact: true })).toBeVisible({ timeout: 30_000 });
    await page.getByRole("button", { name: "Start factory" }).click();
    await expect(page.getByRole("button", { name: "Deny" })).toBeVisible({ timeout: 65_000 });
    await page.getByRole("button", { name: "Deny" }).click();
    await expect(page.getByRole("button", { name: "New session" })).toBeVisible({ timeout: 30_000 });
    await expect(page.getByText("Authorization denied.", { exact: true }).first()).toBeVisible();
    await expect(page.locator('[data-control="gate"]')).toHaveAttribute("data-state", "halted");
    await expect(page.locator('[data-ledger-role][data-delivered="true"]')).toHaveCount(0);
    await expect(page.locator('[data-module][data-location="0"]')).toHaveCount(3);
    await expect(page.getByText("MISSION ACCOMPLISHED")).toHaveCount(0);
});


test("mobile console fits the viewport without exposing the punchline", async ({ page }, testInfo) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto("/");
    await expect(page.getByRole("heading", { name: "Factory operations" })).toBeVisible();
    await expect(page.getByRole("button", { name: "Start factory" })).toBeVisible();
    await expect(page.getByRole("heading", { name: "Department radio" })).toBeVisible();
    await expect(page.locator("[data-day]")).toHaveCount(12);
    await expect(page.getByRole("region", { name: "Live workflow diagram" })).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
    if (process.env.FACTORY_CAPTURE_SCREENSHOTS === "1") await page.screenshot({ path: testInfo.outputPath("mobile.png"), fullPage: true });
    await expect(page.getByText("MISSION ACCOMPLISHED")).toHaveCount(0);
});
