import { expect, test } from "@playwright/test";
import sharp from "sharp";
import { admin, daysAgo, newHousehold, seedDishes, seedMeal, signUp } from "./helpers";

test("只填名稱即可儲存，角色為預設值、評分為未評分", async ({ page }) => {
  await newHousehold(page);
  await page.goto("/new");
  await page.getByLabel("菜名").fill("神秘料理");
  await page.getByRole("button", { name: "儲存" }).click();
  await expect(page).toHaveURL(/\/dishes\/[0-9a-f-]+$/);
  await expect(page.getByRole("heading", { name: "神秘料理" })).toBeVisible();
  await expect(page.getByRole("region", { name: "角色" })).toContainText("還沒設定");
  // 未評分：三個選項都沒有選
  await expect(page.getByRole("radiogroup", { name: "評分" }).getByRole("radio", { checked: true })).toHaveCount(0);
});

test("多選烹飪方式與自訂方式，之後新增其他菜時可選到", async ({ page }) => {
  await newHousehold(page);
  await page.goto("/new");
  await page.getByLabel("菜名").fill("舒肥雞胸");
  const methods = page.getByRole("group", { name: "烹飪方式" });
  await methods.getByRole("button", { name: "電鍋" }).click();
  await methods.getByRole("button", { name: "炒鍋" }).click();
  await page.getByLabel("自訂烹飪方式").fill("舒肥");
  await page.getByRole("button", { name: "加入" }).click();
  await page.getByLabel("食材").fill("雞胸肉");
  await page.getByLabel("食材").press("Enter");
  await page.getByRole("button", { name: "儲存" }).click();
  await expect(page.getByRole("heading", { name: "舒肥雞胸" })).toBeVisible();
  const article = page.getByRole("article");
  for (const m of ["電鍋", "炒鍋", "舒肥"]) await expect(article.getByText(m, { exact: true })).toBeVisible();
  await expect(article.getByText("雞胸肉")).toBeVisible();

  await page.goto("/new");
  await expect(page.getByRole("group", { name: "烹飪方式" }).getByRole("button", { name: "舒肥" })).toBeVisible();
});

test("搜尋與組合篩選，卡片顯示上次吃的時間", async ({ page }) => {
  const { householdId } = await newHousehold(page);
  const dishes = await seedDishes(householdId, [
    { name: "麻婆豆腐", category: "main", methods: ["炒鍋"], ingredients: ["豆腐", "絞肉"] },
    { name: "皮蛋豆腐", category: "veg", methods: ["免開火"], ingredients: ["豆腐", "皮蛋"] },
    { name: "電鍋滷肉", category: "main", methods: ["電鍋"], ingredients: ["五花肉"], rating: "love" },
    { name: "蛤蜊湯", category: "soup", methods: ["電鍋"], ingredients: ["蛤蜊"] },
    { name: "紅燒肉", category: "main", methods: ["燉煮"], ingredients: ["豬五花"], seasonings: ["醬油", "八角"] },
  ]);
  await seedMeal(householdId, daysAgo(23), [dishes[2]]);

  await page.goto("/dishes");
  const list = page.getByRole("list", { name: "菜單列表" });
  await expect(list.getByRole("listitem")).toHaveCount(5);

  await page.getByLabel("搜尋菜名、食材或調料").fill("豆腐");
  await expect(list.getByRole("listitem")).toHaveCount(2);
  await page.getByLabel("搜尋菜名、食材或調料").fill("八角");
  await expect(list.getByRole("listitem")).toHaveCount(1);
  await expect(list.getByText("紅燒肉")).toBeVisible();
  await page.getByLabel("搜尋菜名、食材或調料").fill("");

  await page.getByRole("button", { name: "篩選" }).click();
  await page.getByRole("group", { name: "角色篩選" }).getByRole("button", { name: "蛋白質" }).click();
  await page.getByLabel("烹飪方式篩選").selectOption("電鍋");
  await page.getByRole("button", { name: /^顯示 \d+ 道$/ }).click();
  await expect(page.getByRole("button", { name: "篩選，已套用 2 個" })).toBeVisible();
  await expect(list.getByRole("listitem")).toHaveCount(1);
  await expect(list.getByText("電鍋滷肉")).toBeVisible();
  await expect(list.getByText("23 天前吃過")).toBeVisible();
  await expect(list.getByText("想再吃")).toBeVisible();

  // 移除套用中的條件
  await page.getByRole("button", { name: "移除篩選 蛋白質" }).click();
  await page.getByRole("button", { name: "移除篩選 電鍋" }).click();
  await expect(list.getByText("還沒吃過")).toHaveCount(4);
});

test("詳細頁顯示營養估計與吃過的日期和備註", async ({ page }) => {
  const { householdId } = await newHousehold(page);
  const [dish] = await seedDishes(householdId, [
    { name: "三杯雞", category: "main", nutrition: { kcal: 420, protein: 30, carbs: 8, fat: 28 } },
  ]);
  await seedMeal(householdId, daysAgo(30), [{ ...dish, note: "九層塔放多一點" }]);
  await seedMeal(householdId, daysAgo(15), [dish]);
  await seedMeal(householdId, daysAgo(2), [{ ...dish, note: "醬油減半" }]);

  await page.goto(`/dishes/${dish.id}`);
  await expect(page.getByText("AI 估計，僅供參考")).toBeVisible();
  await expect(page.getByText("420")).toBeVisible();
  const history = page.getByRole("region", { name: "吃過的紀錄" }).getByRole("listitem");
  await expect(history).toHaveCount(3);
  await expect(history.first()).toContainText("醬油減半");
  await expect(history.last()).toContainText("九層塔放多一點");
});

test("刪除需確認；取消不變，確認後消失但紀錄保留菜名", async ({ page }) => {
  const { householdId } = await newHousehold(page);
  const [dish] = await seedDishes(householdId, [{ name: "要刪的菜" }]);
  await seedMeal(householdId, daysAgo(1), [dish]);

  await page.goto(`/dishes/${dish.id}`);
  await page.waitForLoadState("networkidle");
  await page.getByRole("button", { name: "更多動作" }).click();
  await page.getByRole("button", { name: "刪除這道菜" }).click();
  await page.getByRole("button", { name: "取消" }).click();
  await expect(page.getByRole("heading", { name: "要刪的菜" })).toBeVisible();

  await page.getByRole("button", { name: "更多動作" }).click();
  await page.getByRole("button", { name: "刪除這道菜" }).click();
  await page.getByRole("alertdialog").getByRole("button", { name: "刪除" }).click();
  await expect(page).toHaveURL(/\/dishes$/);
  await expect(page.getByRole("heading", { name: "菜單" })).toBeVisible();
  await expect(page.getByText("還沒有任何菜")).toBeVisible();

  const { data } = await admin.from("meal_dishes").select("dish_name_snapshot").eq("dish_id", dish.id);
  expect(data?.[0]?.dish_name_snapshot).toBe("要刪的菜");
});

test("上傳大張成品照會壓縮後顯示", async ({ page }) => {
  const { householdId } = await newHousehold(page);
  const [dish] = await seedDishes(householdId, [{ name: "拍照的菜" }]);

  // 產生約 8MB 的雜訊照片
  const width = 3000;
  const height = 2200;
  const noise = Buffer.alloc(width * height * 3);
  for (let i = 0; i < noise.length; i++) noise[i] = (i * 2654435761) >>> 24;
  const big = await sharp(noise, { raw: { width, height, channels: 3 } }).jpeg({ quality: 100 }).toBuffer();
  expect(big.length).toBeGreaterThan(5 * 1024 * 1024);

  await page.goto(`/dishes/${dish.id}`);
  await page.waitForLoadState("networkidle"); // 等 React hydrate 完才有 onChange
  await page.getByLabel("選擇成品照").setInputFiles({ name: "big.jpg", mimeType: "image/jpeg", buffer: big });
  await expect(page.getByText("已更新照片")).toBeVisible({ timeout: 30_000 });
  await expect(page.getByRole("img", { name: "拍照的菜" })).toBeVisible();
  // 實拍照片不能重新生成 AI 圖片
  await page.getByRole("button", { name: "更多動作" }).click();
  await expect(page.getByRole("button", { name: "上傳成品照" })).toBeVisible();
  await expect(page.getByRole("button", { name: "重新生成圖片" })).toHaveCount(0);
  await page.keyboard.press("Escape");

  const { data: row } = await admin.from("dishes").select("image_path, image_source").eq("id", dish.id).single();
  expect(row?.image_source).toBe("photo");
  const { data: file } = await admin.storage.from("dish-images").download(row!.image_path!);
  expect(file!.size).toBeLessThan(1024 * 1024);
});

test("兩人共用家庭：B 用邀請碼加入後看到 A 新增的菜", async ({ page, browser }) => {
  await newHousehold(page);
  await page.goto("/settings");
  const code = (await page.getByTestId("invite-code").textContent())!.trim();

  await page.goto("/new");
  await page.getByLabel("菜名").fill("A 的拿手菜");
  await page.getByRole("button", { name: "儲存" }).click();
  await expect(page.getByRole("heading", { name: "A 的拿手菜" })).toBeVisible();

  const contextB = await browser.newContext();
  const pageB = await contextB.newPage();
  await signUp(pageB);
  await pageB.getByLabel("邀請碼").fill(code.toLowerCase());
  await pageB.getByRole("button", { name: "加入家庭" }).click();
  await expect(pageB).toHaveURL(/\/$/);
  await pageB.goto("/dishes");
  await expect(pageB.getByText("A 的拿手菜")).toBeVisible();
  await pageB.goto("/settings");
  await expect(pageB.getByText("目前有 2 位成員")).toBeVisible();
  await contextB.close();
});

test.describe("AI 補齊（mock）", () => {
  test("補齊成功後填入欄位，可修改後儲存", async ({ page }) => {
    await newHousehold(page);
    await page.goto("/new");
    await page.getByLabel("菜名").fill("蛤蜊湯");
    await page.getByRole("button", { name: "AI 補齊" }).click();
    await expect(page.getByText("已補齊，請確認後儲存")).toBeVisible();
    await expect(page.getByRole("group", { name: "角色" }).getByRole("button", { name: "湯" })).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    await expect(page.getByText("AI 估計，僅供參考")).toBeVisible();
    await page.getByRole("button", { name: "移除 蔥" }).click();
    await page.getByRole("button", { name: "儲存" }).click();
    await expect(page.getByRole("heading", { name: "蛤蜊湯" })).toBeVisible();
    const ingredients = page.getByRole("region", { name: "食材" });
    await expect(ingredients).toContainText("蛤蜊");
    await expect(ingredients).not.toContainText("可加");
  });

  test("補齊失敗時保留輸入並可手動儲存", async ({ page }) => {
    await newHousehold(page);
    await page.goto("/new");
    await page.getByLabel("菜名").fill("失敗的菜 [fail]");
    await page.getByRole("button", { name: "AI 補齊" }).click();
    await expect(page.locator("p[role=alert]")).toContainText("自動補齊失敗");
    await expect(page.getByLabel("菜名")).toHaveValue("失敗的菜 [fail]");
  });
});

test.describe("AI 生圖（mock）", () => {
  test("新菜先顯示生成中，完成後顯示圖片", async ({ page }) => {
    await newHousehold(page);
    await page.goto("/new");
    await page.getByLabel("菜名").fill("番茄炒蛋");
    await page.getByRole("button", { name: "儲存" }).click();
    await expect(page.getByRole("heading", { name: "番茄炒蛋" })).toBeVisible();
    await expect(page.getByRole("img", { name: "番茄炒蛋" })).toBeVisible({ timeout: 20_000 });
    await expect(page.getByTestId("image-pending")).toHaveCount(0);
  });

  test("生成失敗時顯示佔位圖，可以重新生成", async ({ page }) => {
    const { householdId } = await newHousehold(page);
    await page.goto("/new");
    await page.getByLabel("菜名").fill("壞掉 [fail]");
    await page.getByRole("button", { name: "儲存" }).click();
    await expect(page.getByRole("heading", { name: "壞掉 [fail]" })).toBeVisible();
    await expect(page.getByTestId("image-pending")).toHaveCount(0, { timeout: 20_000 });
    const { data } = await admin.from("dishes").select("id, image_status").eq("household_id", householdId).single();
    expect(data?.image_status).toBe("failed");

    // 改名後重新生成就會成功
    await admin.from("dishes").update({ name: "修好了" }).eq("id", data!.id);
    await page.reload();
    await page.waitForLoadState("networkidle");
    await page.getByRole("button", { name: "更多動作" }).click();
    await page.getByRole("button", { name: "重新生成圖片" }).click();
    await expect(page.getByRole("img", { name: "修好了" })).toBeVisible({ timeout: 20_000 });
  });

  test("已上傳照片的新菜不會生成 AI 圖片", async ({ page }) => {
    const { householdId } = await newHousehold(page);
    const photo = await sharp({ create: { width: 400, height: 300, channels: 3, background: "#4a7" } })
      .jpeg()
      .toBuffer();
    await page.goto("/new");
    await page.getByLabel("菜名").fill("自己拍的");
    await page.getByLabel(/成品照/).setInputFiles({ name: "p.jpg", mimeType: "image/jpeg", buffer: photo });
    await page.getByRole("button", { name: "儲存" }).click();
    await expect(page.getByRole("img", { name: "自己拍的" })).toBeVisible({ timeout: 20_000 });
    const { data } = await admin.from("dishes").select("image_source").eq("household_id", householdId).single();
    expect(data?.image_source).toBe("photo");
  });
});
