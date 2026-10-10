import { expect, test } from "@playwright/test";
import { admin, newHousehold, seedDishes } from "./helpers";

test("大量匯入三道菜，已存在的同名菜預設不勾選", async ({ page }) => {
  const { householdId } = await newHousehold(page);
  await seedDishes(householdId, [{ name: "三杯雞", category: "main" }]);

  await page.goto("/import");
  await page.getByLabel("菜名清單").fill("三杯雞、麻婆豆腐、蛤蜊湯\n炒高麗菜");
  await page.getByRole("button", { name: "AI 補齊" }).click();

  const items = page.getByRole("list", { name: "待確認的菜" }).getByRole("listitem");
  await expect(items).toHaveCount(4);
  await expect(items.nth(0).getByText("已存在")).toBeVisible();
  await expect(page.getByRole("checkbox", { name: "匯入 三杯雞" })).not.toBeChecked();
  await expect(
    page.getByRole("group", { name: "蛤蜊湯 的角色" }).getByRole("button", { name: "湯" }),
  ).toHaveAttribute("aria-pressed", "true");

  // 在清單中把蛤蜊湯的蛋白質點成半份
  const clam = page.getByRole("group", { name: "蛤蜊湯 的角色" });
  await clam.getByRole("button", { name: /^蛋白質 / }).click();
  await expect(clam.getByRole("button", { name: /^蛋白質 / })).toHaveAccessibleName(/蛋白質 (半份|一份)/);
  const clamProtein = (await clam.getByRole("button", { name: /^蛋白質 / }).getAttribute("aria-label"))!.includes("半份") ? 0.5 : 1;

  // 修改麻婆豆腐的調料
  const mapo = page.getByLabel("麻婆豆腐 的調料");
  await expect(mapo).toHaveValue("醬油、米酒");
  await mapo.fill("豆瓣醬、花椒");
  await mapo.blur();
  const mapoOptional = page.getByLabel("麻婆豆腐 的可加調料");
  await expect(mapoOptional).toHaveValue("白胡椒粉");
  await mapoOptional.fill("辣油");
  await mapoOptional.blur();

  // 剔除一筆
  await page.getByRole("checkbox", { name: "匯入 炒高麗菜" }).click();
  await page.getByRole("button", { name: "儲存 2 道菜" }).click();
  await expect(page).toHaveURL(/\/dishes$/);

  const { data } = await admin.from("dishes").select("name, image_status, protein, seasonings, optional_seasonings").eq("household_id", householdId);
  expect(data?.find((d) => d.name === "蛤蜊湯")?.protein).toBe(clamProtein);
  expect(data?.find((d) => d.name === "麻婆豆腐")).toMatchObject({ seasonings: ["豆瓣醬", "花椒"], optional_seasonings: ["辣油"] });
  expect(data?.map((d) => d.name).sort()).toEqual(["三杯雞", "蛤蜊湯", "麻婆豆腐"].sort());

  // 背景生成圖片後，列表顯示圖片
  const list = page.getByRole("list", { name: "菜單列表" });
  await expect(list.getByRole("img", { name: "麻婆豆腐" })).toBeVisible({ timeout: 20_000 });
  await expect(list.getByRole("img", { name: "蛤蜊湯" })).toBeVisible({ timeout: 20_000 });
});

test("超過 50 道只處理前 50 道並提示", async ({ page }) => {
  await newHousehold(page);
  await page.goto("/import");
  await page.getByLabel("菜名清單").fill(Array.from({ length: 52 }, (_, i) => `測試菜${i + 1}`).join("\n"));
  await page.getByRole("button", { name: "AI 補齊" }).click();
  await expect(page.getByText("其餘 2 道請分批匯入")).toBeVisible();
  await expect(page.getByRole("list", { name: "待確認的菜" }).getByRole("listitem")).toHaveCount(50);
});
