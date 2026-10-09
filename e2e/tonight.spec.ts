import { expect, test } from "@playwright/test";
import { admin, newHousehold, seedDishes } from "./helpers";

const comboNames = async (combo: import("@playwright/test").Locator) =>
  (await combo.getByRole("button", { name: /^換掉 / }).evaluateAll((els) =>
    els.map((el) => el.getAttribute("aria-label")!.replace("換掉 ", "")),
  )) as string[];

test("預設 3 道；改成 2 道後每組 2 道，配菜組合自動加白飯，選定後紀錄含白飯", async ({ page }) => {
  const { householdId } = await newHousehold(page);
  await seedDishes(householdId, [
    { name: "白飯", is_staple: true, methods: ["電鍋"] },
    { name: "三杯雞", protein: 1, methods: ["炒鍋"] },
    { name: "電鍋滷肉", protein: 1, methods: ["電鍋"] },
    { name: "烤雞腿", protein: 1, methods: ["烤箱"] },
    { name: "炒高麗菜", veg: 1, methods: ["炒鍋"] },
    { name: "燙青菜", veg: 1, methods: ["水煮"], is_quick: true },
    { name: "烤時蔬", veg: 1, methods: ["烤箱"] },
    { name: "番茄白菜蒸蝦滑", protein: 0.5, veg: 1, methods: ["電鍋"] },
    { name: "豚汁", protein: 0.5, veg: 0.5, is_soup: true, methods: ["燉煮"] },
  ]);

  await page.goto("/");
  await page.waitForLoadState("networkidle");
  const counter = page.getByRole("radiogroup", { name: "道數" });
  await expect(counter.getByRole("radio", { name: "3 道" })).toHaveAttribute("aria-checked", "true");
  const combos = page.getByRole("listitem", { name: /^推薦 \d$/ });
  await expect(combos).toHaveCount(3);
  for (let i = 0; i < 3; i++) expect(await comboNames(combos.nth(i))).toHaveLength(3);

  await counter.getByRole("radio", { name: "2 道" }).click();
  await expect(counter.getByRole("radio", { name: "2 道" })).toHaveAttribute("aria-checked", "true");
  for (let i = 0; i < (await combos.count()); i++) {
    expect(await comboNames(combos.nth(i))).toHaveLength(2);
    // 這份菜單沒有可當主食的配菜，所以每組都會自動加白飯
    await expect(combos.nth(i).getByRole("listitem", { name: "自動加入的主食" })).toContainText("白飯");
  }

  const first = combos.first();
  const chosen = await comboNames(first);
  await first.getByRole("button", { name: "就這個" }).click();
  const todaySection = page.getByRole("region", { name: "今天的晚餐" });
  await expect(todaySection.getByRole("heading", { name: "今晚要煮" })).toBeVisible();
  for (const name of [...chosen, "白飯"]) await expect(todaySection.getByText(name, { exact: true })).toBeVisible();

  const { data } = await admin.from("meals").select("meal_dishes(dish_name_snapshot)").eq("household_id", householdId);
  expect(data![0].meal_dishes.map((m) => m.dish_name_snapshot).sort()).toEqual([...chosen, "白飯"].sort());

  // 重新整理後道數回到 3（今天已選定，先切到推薦畫面）
  await page.reload();
  await page.getByRole("button", { name: "再看看推薦" }).click();
  await expect(page.getByRole("radio", { name: "3 道" })).toHaveAttribute("aria-checked", "true");
});

test("可當主食的菜不再加白飯；換這道可以換菜", async ({ page }) => {
  const { householdId } = await newHousehold(page);
  await seedDishes(householdId, [
    { name: "白飯", is_staple: true },
    { name: "牛肉麵", is_staple: true, protein: 1, veg: 0.5, rating: "love" },
    { name: "涼拌沙拉", veg: 1, is_quick: true },
    { name: "燙青菜", veg: 1, is_quick: true },
  ]);
  await page.goto("/");
  await page.waitForLoadState("networkidle");
  await page.getByRole("radio", { name: "2 道" }).click();
  const combos = page.getByRole("listitem", { name: /^推薦 \d$/ });
  const first = combos.first();
  const names = await comboNames(first);
  expect(names).toContain("牛肉麵");
  await expect(first.getByRole("listitem", { name: "自動加入的主食" })).toHaveCount(0);

  const vegName = names.find((n) => n !== "牛肉麵")!;
  await first.getByRole("button", { name: `換掉 ${vegName}` }).click();
  await expect.poll(async () => (await comboNames(first)).includes(vegName)).toBe(false);
});

test("兩道都只能用炒鍋時顯示衝突提示", async ({ page }) => {
  const { householdId } = await newHousehold(page);
  await seedDishes(householdId, [
    { name: "三杯雞", protein: 1, methods: ["炒鍋"] },
    { name: "炒高麗菜", veg: 1, methods: ["炒鍋"] },
  ]);
  await page.goto("/");
  await page.waitForLoadState("networkidle");
  await page.getByRole("radio", { name: "2 道" }).click();
  const combos = page.getByRole("listitem", { name: /^推薦 \d$/ });
  await expect(combos).toHaveCount(1);
  await expect(combos.first().getByText("炒鍋要輪流用")).toBeVisible();
});

test("份量不足時仍推薦並標示", async ({ page }) => {
  const { householdId } = await newHousehold(page);
  await seedDishes(householdId, [
    { name: "紅燒肉", protein: 1 },
    { name: "蕃茄炒蛋", protein: 1, veg: 0.5 },
  ]);
  await page.goto("/");
  await page.waitForLoadState("networkidle");
  await page.getByRole("radio", { name: "2 道" }).click();
  await expect(page.getByRole("listitem", { name: "推薦 1" }).getByText("蔬菜只有半份")).toBeVisible();
});

test("空菜單顯示大量匯入引導", async ({ page }) => {
  await newHousehold(page);
  await page.goto("/");
  await expect(page.getByRole("heading", { name: "先把做過的菜放進來吧" })).toBeVisible();
  await page.getByRole("link", { name: "大量匯入" }).click();
  await expect(page).toHaveURL(/\/import$/);
});

test("完全沒有蔬菜時提示需要有蔬菜的菜", async ({ page }) => {
  const { householdId } = await newHousehold(page);
  await seedDishes(householdId, [{ name: "三杯雞", protein: 1 }]);
  await page.goto("/");
  await expect(page.getByText("菜單裡還沒有任何提供蔬菜的菜")).toBeVisible();
});
