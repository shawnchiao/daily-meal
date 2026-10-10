import { expect, test } from "@playwright/test";
import { admin, newHousehold, seedDishes } from "./helpers";

test("角色：連點蔬菜依序為半份、一份、無；儲存後顯示角色", async ({ page }) => {
  await newHousehold(page);
  await page.goto("/new");
  await page.waitForLoadState("networkidle");
  await page.getByLabel("菜名").fill("番茄白菜蒸蝦滑");
  const roles = page.getByRole("group", { name: "角色" });

  await roles.getByRole("button", { name: "蔬菜 無" }).click();
  await expect(roles.getByRole("button", { name: "蔬菜 半份" })).toBeVisible();
  await roles.getByRole("button", { name: "蔬菜 半份" }).click();
  await expect(roles.getByRole("button", { name: "蔬菜 一份" })).toBeVisible();
  await roles.getByRole("button", { name: "蔬菜 一份" }).click();
  await expect(roles.getByRole("button", { name: "蔬菜 無" })).toBeVisible();

  await roles.getByRole("button", { name: "蔬菜 無" }).click();
  await roles.getByRole("button", { name: "蔬菜 半份" }).click();
  await roles.getByRole("button", { name: "蛋白質 無" }).click();
  await page.getByRole("button", { name: "儲存" }).click();

  const region = page.getByRole("region", { name: "角色" });
  await expect(region).toContainText("蛋白質 半份");
  await expect(region).toContainText("蔬菜 一份");
});

test("食材：點一下在必備與可加之間切換", async ({ page }) => {
  await newHousehold(page);
  await page.goto("/new");
  await page.waitForLoadState("networkidle");
  await page.getByLabel("菜名").fill("涼拌沙拉");
  const input = page.getByRole("textbox", { name: "食材" });
  await input.fill("生菜、沙拉醬、小黃瓜、番茄、");
  await page.getByRole("button", { name: "小黃瓜（必備），點一下切換" }).click();
  await page.getByRole("button", { name: "番茄（必備），點一下切換" }).click();
  await expect(page.getByRole("button", { name: "番茄（可加），點一下切換" })).toBeVisible();
  await page.getByRole("button", { name: "儲存" }).click();

  await expect(page.getByRole("region", { name: "必備食材" })).toHaveText(/生菜、沙拉醬/);
  await expect(page.getByRole("region", { name: "可加食材" })).toHaveText(/小黃瓜、番茄/);

  // 編輯時再點一下切回必備
  await page.getByRole("link", { name: "編輯" }).click();
  await page.waitForLoadState("networkidle");
  await page.getByRole("button", { name: "番茄（可加），點一下切換" }).click();
  await page.getByRole("button", { name: "儲存" }).click();
  await expect(page.getByRole("region", { name: "必備食材" })).toHaveText(/生菜、沙拉醬、番茄/);
  await expect(page.getByRole("region", { name: "可加食材" })).toHaveText(/小黃瓜/);
});

test("白飯顯示主食基底，滷肉飯顯示可當主食", async ({ page }) => {
  const { householdId } = await newHousehold(page);
  const [rice, luRou] = await seedDishes(householdId, [
    { name: "白飯", is_staple: true },
    { name: "滷肉飯", is_staple: true, protein: 1 },
  ]);
  await page.goto(`/dishes/${rice.id}`);
  await expect(page.getByRole("region", { name: "角色" })).toContainText("主食基底");
  await page.goto(`/dishes/${luRou.id}`);
  const region = page.getByRole("region", { name: "角色" });
  await expect(region).toContainText("可當主食");
  await expect(region).not.toContainText("主食基底");
});

test("AI 補齊（mock）填入角色與必備／可加食材", async ({ page }) => {
  await newHousehold(page);
  await page.goto("/new");
  await page.getByLabel("菜名").fill("涼拌沙拉");
  await page.getByRole("button", { name: "AI 補齊" }).click();
  await expect(page.getByText("已補齊，請確認後儲存")).toBeVisible();
  const roles = page.getByRole("group", { name: "角色" });
  await expect(roles.getByRole("button", { name: "蔬菜 一份" })).toBeVisible();
  await expect(roles.getByRole("button", { name: "快速補一道" })).toHaveAttribute("aria-pressed", "true");
  await expect(page.getByRole("button", { name: "涼拌（必備），點一下切換" })).toBeVisible();
  await expect(page.getByRole("button", { name: "蔥（可加），點一下切換" })).toBeVisible();
  const seasonings = page.getByRole("list", { name: "調料" });
  await expect(seasonings).toContainText("醬油");
  await expect(seasonings).toContainText("米酒");
  await page.getByRole("button", { name: "移除 米酒" }).click();
  await page.getByRole("button", { name: "儲存" }).click();
  await expect(page.getByRole("region", { name: "可加食材" })).toContainText("蔥");
  await expect(page.getByRole("region", { name: "調料" })).toHaveText(/醬油/);
  await expect(page.getByRole("region", { name: "調料" })).not.toContainText("米酒");
});

test("調料：輸入後在詳細頁的調料區塊顯示，點調料不會切換；沒有調料時不顯示", async ({ page }) => {
  await newHousehold(page);
  await page.goto("/new");
  await page.waitForLoadState("networkidle");
  await page.getByLabel("菜名").fill("紅燒肉");
  await page.getByRole("textbox", { name: "食材" }).fill("豬五花、");
  await page.getByRole("textbox", { name: "調料" }).fill("醬油、冰糖、八角、");
  const seasonings = page.getByRole("list", { name: "調料" });
  await expect(seasonings.getByRole("listitem")).toHaveCount(3);
  await expect(seasonings.getByRole("button", { name: /點一下切換/ })).toHaveCount(0);
  await page.getByRole("button", { name: "儲存" }).click();

  await expect(page.getByRole("region", { name: "必備食材" })).toHaveText(/豬五花/);
  await expect(page.getByRole("region", { name: "調料" })).toHaveText(/醬油、冰糖、八角/);

  await page.goto("/new");
  await page.waitForLoadState("networkidle");
  await page.getByLabel("菜名").fill("白飯");
  await page.getByRole("button", { name: "儲存" }).click();
  await expect(page.getByRole("heading", { name: "白飯" })).toBeVisible();
  await expect(page.getByRole("region", { name: "調料" })).toHaveCount(0);
});

test("編輯頁 AI 重新判斷：儲存前不寫入，儲存後名稱與圖片不變", async ({ page }) => {
  const { householdId } = await newHousehold(page);
  const [tofu] = await seedDishes(householdId, [
    { name: "紅燒豆腐", category: "veg", ingredients: ["豆腐", "醬油"], seasonings: ["番茄醬"], methods: ["炒鍋"] },
  ]);
  await admin.from("dishes").update({ image_path: `${householdId}/keep.webp`, image_status: "ready", image_source: "photo" }).eq("id", tofu.id);

  await page.goto(`/dishes/${tofu.id}/edit`);
  await page.waitForLoadState("networkidle");
  await page.getByRole("button", { name: "AI 重新判斷" }).click();
  await expect(page.getByText("已重新判斷，確認後記得儲存")).toBeVisible();
  await expect(page.getByRole("group", { name: "角色" }).getByRole("button", { name: "蛋白質 一份" })).toBeVisible();

  // 重新判斷會補上調料，並保留原本的番茄醬
  const seasonings = page.getByRole("list", { name: "調料" });
  for (const s of ["番茄醬", "醬油", "米酒"]) await expect(seasonings).toContainText(s);

  const before = (await admin.from("dishes").select("protein, seasonings").eq("id", tofu.id).single()).data;
  expect(before).toMatchObject({ protein: 0, seasonings: ["番茄醬"] });

  await page.getByRole("button", { name: "儲存" }).click();
  await expect(page.getByRole("region", { name: "角色" })).toContainText("蛋白質 一份");
  const after = (await admin.from("dishes").select("name, image_path, methods, protein, seasonings").eq("id", tofu.id).single()).data;
  expect(after).toMatchObject({
    name: "紅燒豆腐",
    image_path: `${householdId}/keep.webp`,
    methods: ["炒鍋"],
    protein: 1,
    seasonings: ["番茄醬", "醬油", "米酒"],
  });
});
