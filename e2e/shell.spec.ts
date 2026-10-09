import { expect, test } from "@playwright/test";
import { expectNoHorizontalScroll, newHousehold } from "./helpers";

test("底部導覽切換頁面並標示目前頁面，360px 無水平捲動", async ({ page }) => {
  await newHousehold(page);
  const nav = page.getByRole("navigation", { name: "主要導覽" });

  for (const [label, path] of [
    ["菜單", "/dishes"],
    ["紀錄", "/history"],
    ["新增", "/new"],
    ["今晚", "/"],
  ] as const) {
    await nav.getByRole("link", { name: label }).click();
    await expect(page).toHaveURL(new RegExp(`${path === "/" ? "/" : path}$`));
    await expect(nav.getByRole("link", { name: label })).toHaveAttribute("aria-current", "page");
    await expectNoHorizontalScroll(page);
  }

  await page.goto("/settings");
  await expectNoHorizontalScroll(page);
});

test("登入頁在 360px 無水平捲動", async ({ page }) => {
  await page.goto("/login");
  await expectNoHorizontalScroll(page);
});
