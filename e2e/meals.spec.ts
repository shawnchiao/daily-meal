import { expect, test } from "@playwright/test";
import { admin, daysAgo, newHousehold, seedDishes, seedMeal } from "./helpers";

test("記錄今天的晚餐；同一天再記錄會修改同一筆", async ({ page }) => {
  const { householdId } = await newHousehold(page);
  await seedDishes(householdId, [
    { name: "三杯雞", category: "main" },
    { name: "炒高麗菜", category: "veg" },
    { name: "蛤蜊湯", category: "soup" },
  ]);

  await page.goto("/log");
  await expect(page.getByRole("heading", { name: "記錄一餐" })).toBeVisible();
  await page.getByRole("button", { name: "三杯雞" }).click();
  await page.getByRole("button", { name: "炒高麗菜" }).click();
  await page.getByRole("button", { name: "儲存（2 道）" }).click();
  await expect(page).toHaveURL(/\/history$/);
  const list = page.getByRole("list", { name: "用餐紀錄" });
  await expect(list.getByRole("listitem")).toHaveCount(1);
  await expect(list).toContainText("三杯雞、炒高麗菜");

  await page.goto("/log");
  await expect(page.getByRole("heading", { name: "修改紀錄" })).toBeVisible();
  await expect(page.getByRole("button", { name: "三杯雞" })).toHaveAttribute("aria-pressed", "true");
  await page.getByRole("button", { name: "蛤蜊湯" }).click();
  await page.getByRole("button", { name: "儲存（3 道）" }).click();
  await expect(page).toHaveURL(/\/history$/);

  const { data } = await admin.from("meals").select("id, meal_dishes(id)").eq("household_id", householdId);
  expect(data).toHaveLength(1);
  expect(data![0].meal_dishes).toHaveLength(3);
});

test("補記過去的日期會更新上次吃", async ({ page }) => {
  const { householdId } = await newHousehold(page);
  const [dish] = await seedDishes(householdId, [{ name: "滷肉", category: "main" }]);

  await page.goto(`/log?date=${daysAgo(3)}`);
  await page.getByRole("button", { name: "滷肉" }).click();
  await page.getByRole("button", { name: "儲存（1 道）" }).click();
  await expect(page).toHaveURL(/\/history$/);

  await page.goto(`/dishes/${dish.id}`);
  await expect(page.getByText("3 天前吃過")).toBeVisible();
});

test("一鍵外食不影響菜的上次吃", async ({ page }) => {
  const { householdId } = await newHousehold(page);
  const [dish] = await seedDishes(householdId, [{ name: "番茄炒蛋", category: "main" }]);
  await seedMeal(householdId, daysAgo(10), [dish]);

  await page.goto("/log");
  await page.getByLabel("外食說明").fill("巷口牛肉麵");
  await page.getByRole("button", { name: "記為外食" }).click();
  await expect(page).toHaveURL(/\/history$/);
  const first = page.getByRole("list", { name: "用餐紀錄" }).getByRole("listitem").first();
  await expect(first).toContainText("外食");
  await expect(first).toContainText("巷口牛肉麵");

  await page.goto(`/dishes/${dish.id}`);
  await expect(page.getByText("10 天前吃過")).toBeVisible();
});

test("隔天評分會更新菜的評分，備註會出現在菜的頁面", async ({ page }) => {
  const { householdId } = await newHousehold(page);
  const [dish] = await seedDishes(householdId, [{ name: "三杯雞", category: "main" }]);
  await seedMeal(householdId, daysAgo(1), [dish]);

  await page.goto("/");
  const prompt = page.getByRole("region", { name: "昨天的晚餐評分" });
  await expect(prompt).toBeVisible();
  await prompt.getByLabel("三杯雞 的備註").fill("九層塔放多一點");
  await prompt.getByRole("button", { name: /想再吃/ }).click();
  await expect(prompt.getByRole("button", { name: /想再吃/ })).toHaveAttribute("aria-pressed", "true");

  await expect
    .poll(async () => (await admin.from("dishes").select("rating").eq("id", dish.id).single()).data?.rating)
    .toBe("love");
  await expect
    .poll(async () => (await admin.from("meal_dishes").select("note").eq("dish_id", dish.id).single()).data?.note)
    .toBe("九層塔放多一點");

  await page.goto(`/dishes/${dish.id}`);
  await expect(page.getByRole("region", { name: "吃過的紀錄" })).toContainText("九層塔放多一點");

  // 已評分後不再提示
  await page.goto("/");
  await expect(page.getByRole("heading", { name: "今晚吃什麼" })).toBeVisible();
  await expect(page.getByRole("region", { name: "昨天的晚餐評分" })).toHaveCount(0);
});

test("略過評分後不再提示，菜的評分不變", async ({ page }) => {
  const { householdId } = await newHousehold(page);
  const [dish] = await seedDishes(householdId, [{ name: "麻婆豆腐", category: "main" }]);
  await seedMeal(householdId, daysAgo(1), [dish]);

  await page.goto("/");
  await page.waitForLoadState("networkidle");
  await page.getByRole("button", { name: "略過評分" }).click();
  await expect(page.getByRole("region", { name: "昨天的晚餐評分" })).toHaveCount(0);
  await page.reload();
  await expect(page.getByRole("heading", { name: "今晚吃什麼" })).toBeVisible();
  await expect(page.getByRole("region", { name: "昨天的晚餐評分" })).toHaveCount(0);
  const { data } = await admin.from("dishes").select("rating").eq("id", dish.id).single();
  expect(data?.rating).toBe("unrated");
});

test("歷史由新到舊；刪除最近一筆後上次吃重新計算", async ({ page }) => {
  const { householdId } = await newHousehold(page);
  const [dish] = await seedDishes(householdId, [{ name: "三杯雞", category: "main" }]);
  await seedMeal(householdId, daysAgo(10), [dish]);
  await seedMeal(householdId, daysAgo(0), [dish]);

  await page.goto("/history");
  const items = page.getByRole("list", { name: "用餐紀錄" }).getByRole("listitem");
  await expect(items).toHaveCount(2);
  await expect(items.first()).toContainText("今天");

  await items.first().getByRole("button", { name: "刪除紀錄" }).click();
  await page.getByRole("alertdialog").getByRole("button", { name: "刪除" }).click();
  await expect(items).toHaveCount(1);

  await page.goto(`/dishes/${dish.id}`);
  await expect(page.getByText("10 天前吃過")).toBeVisible();
});
