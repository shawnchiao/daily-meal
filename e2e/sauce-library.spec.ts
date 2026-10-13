import { expect, test, type Page } from "@playwright/test";
import { admin, newHousehold, seedDishes, seedLink, seedSauce } from "./helpers";

const drawer = (page: Page) => page.getByRole("dialog");
const row = (page: Page, name: string) =>
  page.getByRole("region", { name: "家裡的醬料" }).getByRole("button", { name, exact: true });

async function openLibrary(page: Page) {
  await page.goto("/dishes?tab=sauces");
  await page.waitForLoadState("networkidle");
}

test("分頁切換與分組：同一類別多份醬、一份醬多種用途、同名自成一類、沒有菜在用放最後、已刪除的菜不計入", async ({ page }) => {
  const { householdId } = await newHousehold(page);
  const [salad, caesar, hotpot, salsaRice, gone] = await seedDishes(householdId, [
    { name: "涼拌沙拉", seasonings: ["沙拉醬"] },
    { name: "凱撒沙拉", seasonings: ["沙拉醬"] },
    { name: "涮涮鍋", seasonings: ["沾醬"] },
    { name: "莎莎醬炒飯", seasonings: ["莎莎醬"] },
    { name: "已刪除的沙拉", seasonings: ["沙拉醬"] },
  ]);
  const { sauceId: wafu } = await seedSauce(salad.id, "和風醬", { replace: "沙拉醬", seasonings: ["醬油", "味醂"] });
  await seedSauce(caesar.id, "油醋醬 A", { replace: "沙拉醬" });
  await seedLink(hotpot.id, wafu, "沾醬");
  await seedSauce(salsaRice.id, "莎莎醬", { replace: "莎莎醬" });
  await seedLink(gone.id, wafu, "沙拉醬");
  await admin.from("dishes").update({ deleted_at: new Date().toISOString() }).eq("id", gone.id);
  const [unusedHost] = await seedDishes(householdId, [{ name: "暫時的菜" }]);
  const { sauceId: pepper } = await seedSauce(unusedHost.id, "黑胡椒汁");
  await admin.rpc("unlink_sauce", { p_dish: unusedHost.id, p_sauce: pepper });

  await page.goto("/dishes");
  await page.getByRole("navigation", { name: "菜單分頁" }).getByRole("link", { name: "醬料" }).click();
  await expect(page).toHaveURL(/tab=sauces/);
  await expect(page.getByRole("link", { name: "醬料" })).toHaveAttribute("aria-current", "page");

  // 每份醬料只列一次：用在哪些調料寫在副標，右邊是幾道菜在用（已刪除的不算）
  await expect(row(page, "和風醬")).toHaveCount(1);
  await expect(row(page, "和風醬")).toContainText("沙拉醬、沾醬");
  await expect(row(page, "和風醬")).toContainText("2 道菜");
  await expect(row(page, "油醋醬 A")).toContainText("沙拉醬");
  await expect(row(page, "莎莎醬")).toContainText("1 個版本");
  await expect(row(page, "莎莎醬")).not.toContainText("莎莎醬 ·");
  // 沒有菜在用的放最後
  const names = await page.getByRole("region", { name: "家裡的醬料" }).getByRole("listitem").getByRole("button").evaluateAll((els) => els.map((e) => e.getAttribute("aria-label")));
  expect(names.at(-1)).toBe("黑胡椒汁");
  await expect(row(page, "黑胡椒汁")).toContainText("沒有菜在用");
});

test("分頁的醬料選單：在用的菜可以點進去；編輯通用版會反映到菜；新增版本不改菜的連結；沒有只屬於菜的操作", async ({ page }) => {
  const { householdId } = await newHousehold(page);
  const [salad, roll] = await seedDishes(householdId, [
    { name: "涼拌沙拉", seasonings: ["沙拉醬"] },
    { name: "生菜捲", seasonings: ["沾醬"] },
  ]);
  const { sauceId, versionId } = await seedSauce(salad.id, "和風醬", { replace: "沙拉醬", seasonings: ["醬油"] });
  await seedLink(roll.id, sauceId, "沾醬");

  await openLibrary(page);
  await row(page, "和風醬").click();
  const used = drawer(page).getByRole("region", { name: "在用的菜" });
  await expect(used.getByRole("link", { name: "涼拌沙拉" })).toBeVisible();
  await expect(used.getByRole("link", { name: "生菜捲" })).toBeVisible();
  await expect(drawer(page).getByRole("button", { name: "換成其他醬料" })).toHaveCount(0);
  await expect(drawer(page).getByRole("button", { name: "從這道菜移除" })).toHaveCount(0);
  await expect(drawer(page).getByRole("radiogroup", { name: "這道菜裡" })).toHaveCount(0);

  // 編輯通用版加入芝麻
  await drawer(page).getByRole("button", { name: "編輯「通用版」" }).click();
  await drawer(page).getByRole("textbox", { name: "調料" }).fill("芝麻、");
  await drawer(page).getByRole("button", { name: "儲存版本" }).click();
  await expect(page.getByText("已儲存")).toBeVisible();
  await expect(drawer(page).getByLabel("版本內容")).toContainText("醬油、芝麻");

  // 新增少鹽版：菜的連結不變
  await drawer(page).getByRole("button", { name: "新增版本" }).click();
  await drawer(page).getByLabel("版本名稱").fill("少鹽版");
  await drawer(page).getByRole("button", { name: "建立版本" }).click();
  await expect(drawer(page).getByRole("button", { name: "儲存版本" })).toBeVisible();
  await expect(drawer(page).getByLabel("版本名稱")).toHaveValue("少鹽版");
  const { data: links } = await admin.from("dish_sauces").select("version_id").eq("sauce_id", sauceId);
  expect(links!.every((l) => l.version_id === versionId)).toBe(true);
  await drawer(page).getByLabel("版本名稱").press("Escape");
  await expect(drawer(page)).toBeHidden();

  // 點在用的菜進入它的頁面，看到更新後的內容
  await row(page, "和風醬").click();
  await drawer(page).getByRole("region", { name: "在用的菜" }).getByRole("link", { name: "涼拌沙拉" }).click();
  await expect(page).toHaveURL(new RegExp(`/dishes/${salad.id}$`));
  await expect(page.getByRole("region", { name: "醬料內容" })).toContainText("醬油、芝麻");
});

test("分頁新增醬料（mock）：出現在還沒有菜在用並顯示通用版；同名時提示且不重複建立", async ({ page }) => {
  const { householdId } = await newHousehold(page);
  await openLibrary(page);
  await page.getByRole("button", { name: "新增醬料" }).click();
  await drawer(page).getByLabel("醬料名稱").fill("黑胡椒汁");
  await drawer(page).getByRole("button", { name: "新增" }).click();
  await expect(page.getByText("已新增黑胡椒汁")).toBeVisible();
  await expect(row(page, "黑胡椒汁")).toContainText("沒有菜在用");
  await row(page, "黑胡椒汁").click();
  await expect(drawer(page).getByLabel("版本內容")).toContainText("黑胡椒粒");
  await page.keyboard.press("Escape");

  await page.getByRole("button", { name: "新增醬料" }).click();
  await drawer(page).getByLabel("醬料名稱").fill(" 黑胡椒汁 ");
  await drawer(page).getByRole("button", { name: "新增" }).click();
  await expect(page.getByText("已經有同名的醬料")).toBeVisible();
  const { data } = await admin.from("sauces").select("id").eq("household_id", householdId);
  expect(data).toHaveLength(1);
});

test("菜裡的調料：建立後連上所有用到的菜且必要性照舊；已有同名醬料時全部連上；超過 8 項可以展開", async ({ page }) => {
  const { householdId } = await newHousehold(page);
  const [pork, tofu, egg, burrito, salsaRice] = await seedDishes(householdId, [
    { name: "紅燒肉", seasonings: ["醬油", "冰糖", "八角", "蔥", "薑"] },
    { name: "滷豆腐", seasonings: ["醬油", "五香粉", "蒜"] },
    { name: "蕃茄炒蛋", seasonings: ["鹽"], optional_seasonings: ["醬油", "糖"] },
    { name: "墨西哥捲餅", seasonings: ["莎莎醬"] },
    { name: "莎莎醬炒飯", seasonings: ["莎莎醬", "白胡椒"] },
  ]);
  const { sauceId: salsa } = await seedSauce(burrito.id, "莎莎醬", { replace: "莎莎醬" });

  await openLibrary(page);
  const section = page.getByRole("region", { name: "菜裡的調料" });
  const chips = section.getByRole("button", { name: /^(建立|全部連上)「/ });
  await expect(chips.first()).toHaveAccessibleName("建立「醬油」（3 道菜）");
  await expect(chips).toHaveCount(8);
  await section.getByRole("button", { name: "全部 11" }).click();
  // 醬油、冰糖、八角、蔥、薑、五香粉、蒜、鹽、糖、莎莎醬（炒飯仍是文字）、白胡椒
  await expect(chips).toHaveCount(11);

  // 建立醬油：三道菜都連上，必要性照舊
  await section.getByRole("button", { name: "建立「醬油」" }).click();
  await expect(page.getByText("已建立醬油，3 道菜已連結")).toBeVisible();
  const { data: soy } = await admin.from("sauces").select("id").eq("household_id", householdId).eq("name", "醬油").single();
  const { data: links } = await admin.from("dish_sauces").select("dish_id, required").eq("sauce_id", soy!.id);
  expect(new Map(links!.map((l) => [l.dish_id, l.required]))).toEqual(new Map([[pork.id, true], [tofu.id, true], [egg.id, false]]));
  await expect(row(page, "醬油")).toBeVisible();

  // 已有莎莎醬：全部連上，不建立新的
  await section.getByRole("button", { name: "全部連上「莎莎醬」" }).click();
  await expect(page.getByText("已連上莎莎醬，1 道菜已連結")).toBeVisible();
  expect((await admin.from("dish_sauces").select("dish_id").eq("sauce_id", salsa)).data).toHaveLength(2);
  expect((await admin.from("sauces").select("id").eq("household_id", householdId).eq("name", "莎莎醬")).data).toHaveLength(1);
  expect((await admin.from("dishes").select("seasonings").eq("id", salsaRice.id).single()).data!.seasonings).toEqual(["白胡椒"]);
});
