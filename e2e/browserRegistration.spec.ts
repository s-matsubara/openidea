/** Real Settings UI with a mocked macOS picker and device registry; no native launch or SSH. */
import { test, expect, stubDesktop } from "./fixtures";

test("Settings Browsers registers Dia and removes it while keeping existing browsers", async ({
  workbench: page,
}, info) => {
  await page.keyboard.press("Meta+,");
  const settings = page.getByRole("dialog", { name: "Settings", exact: true });
  await expect(settings).toBeVisible();
  await stubDesktop(page);
  await page.evaluate(() => {
    let added = false;
    const dia = { id: "custom:dia", name: "Dia", path: "/Applications/Dia.app", available: true };
    Object.assign(window.__ipc.handlers, {
      web_browser_registrations: () => (added ? [dia] : []),
      web_browsers: () => [{ id: "safari", name: "Safari" }, { id: "chrome", name: "Chrome" }, ...(added ? [dia] : [])],
      web_browser_add: () => {
        added = true;
        return null;
      },
      web_browser_remove: ({ id }: { id: string }) => {
        if (id === dia.id) added = false;
        return null;
      },
    });
  });
  const search = settings.getByRole("textbox", { name: "Search settings" });
  await search.fill("Browsers");
  await settings.getByRole("treeitem", { name: "Browsers", exact: true }).click();
  await search.clear();
  const add = settings.getByRole("button", { name: "Add Browser…" });
  await expect(add).toBeEnabled();
  await expect(settings.getByText("Default Browser · Safari · Chrome")).toBeVisible();
  await settings.screenshot({ path: info.outputPath("before.png"), animations: "disabled" });
  await add.click();
  await expect(settings.getByText("/Applications/Dia.app", { exact: true })).toBeVisible();
  await settings.screenshot({ path: info.outputPath("after.png"), animations: "disabled" });
  await settings.getByRole("button", { name: "Remove browser Dia" }).click();
  await expect(settings.getByText("/Applications/Dia.app", { exact: true })).toHaveCount(0);
  await expect(settings.getByText("Default Browser · Safari · Chrome")).toBeVisible();
  const calls = await page.evaluate(() => window.__ipc.calls.filter((c) => c.cmd.startsWith("web_browser_")));
  expect(calls.filter((c) => c.cmd === "web_browser_add").map((c) => c.args)).toEqual([{}]);
  expect(calls.filter((c) => c.cmd === "web_browser_remove").map((c) => c.args)).toEqual([{ id: "custom:dia" }]);
});
