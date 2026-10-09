import { expect, test } from "@playwright/test";
import { admin, newHousehold, seedDishes } from "./helpers";

test("首頁推薦 3 組，可換單道菜、換一組、選定後寫入今天的紀錄", async ({ page }) => {
  const { householdId } = await newHousehold(page);
  await seedDishes(householdId, [
    { name: "三杯雞", category: "main", methods: ["炒鍋"] },
    { name: "電鍋滷肉", category: "main", methods: ["電鍋"] },
    { name: "烤雞腿", category: "main", methods: ["烤箱"] },
    { name: "清蒸魚", category: "main", methods: ["電鍋"] },
    { name: "炒高麗菜", category: "veg", methods: ["炒鍋"] },
    { name: "燙青菜", category: "veg", methods: ["水煮"] },
    { name: "涼拌小黃瓜", category: "veg", methods: ["免開火"] },
    { name: "烤時蔬", category: "veg", methods: ["烤箱"] },
    { name: "蛤蜊湯", category: "soup", methods: ["燉煮"] },
    { name: "玉米濃湯", category: "soup", methods: ["燉煮"] },
  ]);

  await page.goto("/");
  await page.waitForLoadState("networkidle");
  const combos = page.getByRole("listitem", { name: /^推薦 \d$/ });
  await expect(combos).toHaveCount(3);
  for (let i = 0; i < 3; i++) await expect(combos.nth(i).getByRole("listitem")).toHaveCount(3);

  // 換掉第一組的蔬菜：其他兩道不變
  const first = combos.first();
  const rows = first.getByRole("listitem");
  const names = async () =>
    (await first.getByRole("button", { name: /^換掉 / }).evaluateAll((els) =>
      els.map((el) => el.getAttribute("aria-label")!.replace("換掉 ", "")),
    )) as string[];
  const before = await names();
  await first.getByRole("button", { name: `換掉 ${before[1]}` }).click();
  await expect.poll(async () => (await names())[1]).not.toBe(before[1]);
  await expect(rows.nth(1)).toContainText("蔬菜");
  const after = await names();
  expect(after[0]).toBe(before[0]);
  expect(after[2]).toBe(before[2]);

  // 換一組
  const comboBefore = (await names()).join();
  await first.getByRole("button", { name: "換一組" }).click();
  await expect.poll(async () => (await names()).join()).not.toBe(comboBefore);

  // 就這個
  const chosen = await names();
  await first.getByRole("button", { name: "就這個" }).click();
  const todaySection = page.getByRole("region", { name: "今天的晚餐" });
  await expect(todaySection.getByRole("heading", { name: "今晚要煮" })).toBeVisible();
  for (const name of chosen) await expect(todaySection.getByText(name, { exact: true })).toBeVisible();

  const { data } = await admin.from("meals").select("kind, meal_dishes(dish_name_snapshot)").eq("household_id", householdId);
  expect(data).toHaveLength(1);
  expect(data![0].meal_dishes.map((m) => m.dish_name_snapshot).sort()).toEqual([...chosen].sort());
});

test("兩道都只能用炒鍋時顯示衝突提示", async ({ page }) => {
  const { householdId } = await newHousehold(page);
  await seedDishes(householdId, [
    { name: "三杯雞", category: "main", methods: ["炒鍋"] },
    { name: "炒高麗菜", category: "veg", methods: ["炒鍋"] },
  ]);
  await page.goto("/");
  const combos = page.getByRole("listitem", { name: /^推薦 \d$/ });
  await expect(combos).toHaveCount(1);
  await expect(combos.first().getByText("炒鍋要輪流用")).toBeVisible();
});

test("空菜單顯示大量匯入引導", async ({ page }) => {
  await newHousehold(page);
  await page.goto("/");
  await expect(page.getByRole("heading", { name: "先把做過的菜放進來吧" })).toBeVisible();
  await page.getByRole("link", { name: "大量匯入" }).click();
  await expect(page).toHaveURL(/\/import$/);
});

test("缺少蔬菜時提示而不是顯示錯誤", async ({ page }) => {
  const { householdId } = await newHousehold(page);
  await seedDishes(householdId, [{ name: "三杯雞", category: "main" }]);
  await page.goto("/");
  await expect(page.getByText("還需要至少一道可以推薦的蔬菜")).toBeVisible();
});
