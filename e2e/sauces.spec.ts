import { expect, test, type Page } from "@playwright/test";
import { admin, newHousehold, seedDishes, seedLink, seedSauce, seedSauceVersion } from "./helpers";

const seasonings = (page: Page) => page.getByRole("region", { name: "調料" });
const contents = (page: Page) => page.getByRole("region", { name: "醬料內容" });
const drawer = (page: Page) => page.getByRole("dialog");

async function renameInLibrary(page: Page, from: string, to: string) {
  await page.goto("/dishes?tab=sauces");
  await page.waitForLoadState("networkidle");
  await page.getByRole("region", { name: "家裡的醬料" }).getByRole("button", { name: from, exact: true }).click();
  await drawer(page).getByRole("button", { name: "醬料改名" }).click();
  await drawer(page).getByLabel("醬料名稱").fill(to);
  await drawer(page).getByRole("button", { name: "儲存" }).click();
  await expect(page.getByText("已改名")).toBeVisible();
}

async function openDish(page: Page, id: string) {
  await page.goto(`/dishes/${id}`);
  await page.waitForLoadState("networkidle");
}

async function dishRow(id: string) {
  const { data } = await admin.from("dishes").select("seasonings, optional_seasonings").eq("id", id).single();
  return data!;
}

async function linkRow(dishId: string) {
  const { data } = await admin.from("dish_sauces").select("sauce_id, version_id, required, item_name").eq("dish_id", dishId);
  return data ?? [];
}

test.describe("顯示", () => {
  test("類別 → 醬料 · 版本；同名通用版只顯示名稱；可加的醬料在可加那一行；沒有醬料只看到加入醬料", async ({ page }) => {
    const { householdId } = await newHousehold(page);
    const [salad, salsa, chicken, rice] = await seedDishes(householdId, [
      { name: "涼拌沙拉", seasonings: ["沙拉醬", "鹽"] },
      { name: "莎莎醬炒飯", seasonings: ["莎莎醬"] },
      { name: "炸雞", optional_seasonings: ["辣醬"] },
      { name: "白飯" },
    ]);
    const { versionId } = await seedSauce(salad.id, "和風醬", { replace: "沙拉醬", seasonings: ["醬油"] });
    await seedSauceVersion(salad.id, versionId, "我家版", { seasonings: ["醬油", "味醂"], ingredients: ["洋蔥"] });
    await seedSauce(salsa.id, "莎莎醬", { replace: "莎莎醬" });
    await seedSauce(chicken.id, "是拉差醬", { replace: "辣醬" });

    await openDish(page, salad.id);
    await expect(seasonings(page).getByRole("button", { name: "沙拉醬 → 和風醬 · 我家版" })).toBeVisible();
    await expect(seasonings(page)).toContainText("鹽");
    await expect(contents(page)).toContainText("醬油、味醂");
    await expect(contents(page)).toContainText("洋蔥");

    await openDish(page, salsa.id);
    await expect(seasonings(page).getByRole("button", { name: "莎莎醬", exact: true })).toBeVisible();

    await openDish(page, chicken.id);
    await expect(seasonings(page).getByText("可加：")).toContainText("辣醬 → 是拉差醬");

    await openDish(page, rice.id);
    await expect(page.getByRole("button", { name: "加入醬料" })).toBeVisible();
    await expect(contents(page)).toHaveCount(0);
  });
});

test.describe("加入、切換與移除", () => {
  test("加入既有醬料：同名預先選好取代、名稱不同時選擇取代哪一項、不取代並選可加", async ({ page }) => {
    const { householdId } = await newHousehold(page);
    const [owner, fried, salad, fries] = await seedDishes(householdId, [
      { name: "墨西哥捲餅" },
      { name: "莎莎醬炒飯", seasonings: ["莎莎醬", "鹽"] },
      { name: "涼拌沙拉", seasonings: ["沙拉醬"] },
      { name: "薯條" },
    ]);
    const { sauceId: salsa } = await seedSauce(owner.id, "莎莎醬");
    await seedSauce(owner.id, "和風醬");
    await seedSauce(owner.id, "是拉差醬");

    // 同名預先選好
    await openDish(page, fried.id);
    await page.getByRole("button", { name: "加入醬料" }).click();
    await drawer(page).getByRole("button", { name: "莎莎醬" }).click();
    await expect(drawer(page).getByRole("radio", { name: /取代「莎莎醬」/ })).toHaveAttribute("aria-checked", "true");
    await drawer(page).getByRole("button", { name: "加入", exact: true }).click();
    await expect(seasonings(page).getByRole("button", { name: "莎莎醬", exact: true })).toBeVisible();
    expect((await dishRow(fried.id)).seasonings).toEqual(["鹽"]);
    expect(await linkRow(fried.id)).toMatchObject([{ sauce_id: salsa, required: true, item_name: "莎莎醬" }]);

    // 名稱不同：選擇取代沙拉醬
    await openDish(page, salad.id);
    await page.getByRole("button", { name: "加入醬料" }).click();
    await drawer(page).getByRole("button", { name: "和風醬" }).click();
    await expect(drawer(page).getByRole("radio", { name: /不取代/ })).toHaveAttribute("aria-checked", "true");
    await drawer(page).getByRole("radio", { name: /取代「沙拉醬」/ }).click();
    await drawer(page).getByRole("button", { name: "加入", exact: true }).click();
    await expect(seasonings(page).getByRole("button", { name: "沙拉醬 → 和風醬" })).toBeVisible();

    // 不取代並選可加
    await openDish(page, fries.id);
    await page.getByRole("button", { name: "加入醬料" }).click();
    await drawer(page).getByRole("button", { name: "是拉差醬" }).click();
    await drawer(page).getByRole("radio", { name: "可加" }).click();
    await drawer(page).getByRole("button", { name: "加入", exact: true }).click();
    await expect(seasonings(page).getByText("可加：")).toContainText("是拉差醬");
  });

  test("選單：換版本、換成其他醬料、切換可加、移除後還原文字", async ({ page }) => {
    const { householdId } = await newHousehold(page);
    const [salad, other] = await seedDishes(householdId, [
      { name: "涼拌沙拉", seasonings: ["沙拉醬"] },
      { name: "生菜捲" },
    ]);
    const { versionId } = await seedSauce(salad.id, "和風醬", { replace: "沙拉醬" });
    await seedSauceVersion(salad.id, versionId, "我家版");
    await admin.from("dish_sauces").update({ version_id: versionId }).eq("dish_id", salad.id); // 先連回通用版
    await seedSauce(other.id, "凱薩醬");

    await openDish(page, salad.id);
    await seasonings(page).getByRole("button", { name: "沙拉醬 → 和風醬" }).click();
    // 換版本後選單留著，直接看到新版本
    await drawer(page).getByRole("radio", { name: "我家版" }).click();
    await expect(drawer(page).getByRole("radio", { name: "我家版" })).toHaveAttribute("aria-checked", "true");
    await page.keyboard.press("Escape");
    await expect(drawer(page)).toBeHidden();
    await expect(seasonings(page).getByRole("button", { name: "沙拉醬 → 和風醬 · 我家版" })).toBeVisible();
    await page.reload();
    await expect(seasonings(page).getByRole("button", { name: "沙拉醬 → 和風醬 · 我家版" })).toBeVisible();

    await seasonings(page).getByRole("button", { name: "沙拉醬 → 和風醬 · 我家版" }).click();
    await drawer(page).getByRole("button", { name: "換成其他醬料" }).click();
    await drawer(page).getByRole("button", { name: "凱薩醬" }).click();
    await expect(seasonings(page).getByRole("button", { name: "沙拉醬 → 凱薩醬" })).toBeVisible();
    expect(await linkRow(salad.id)).toMatchObject([{ required: true, item_name: "沙拉醬" }]);

    await seasonings(page).getByRole("button", { name: "沙拉醬 → 凱薩醬" }).click();
    await drawer(page).getByRole("radiogroup", { name: "這道菜裡" }).getByRole("radio", { name: "可加" }).click();
    await expect(drawer(page).getByRole("radio", { name: "可加" })).toHaveAttribute("aria-checked", "true");
    await page.keyboard.press("Escape");
    await expect(drawer(page)).toBeHidden();
    await expect(seasonings(page).getByText("可加：")).toContainText("沙拉醬 → 凱薩醬");

    await seasonings(page).getByRole("button", { name: "沙拉醬 → 凱薩醬" }).click();
    await drawer(page).getByRole("button", { name: "從這道菜移除" }).click();
    await expect(seasonings(page).getByText("可加：")).toContainText("沙拉醬");
    await expect(seasonings(page).locator("button[aria-haspopup]")).toHaveCount(0);
    await expect.poll(async () => (await dishRow(salad.id)).optional_seasonings).toEqual(["沙拉醬"]);

    // 移除後醬料仍可在其他菜選到
    await openDish(page, other.id);
    await page.getByRole("button", { name: "加入醬料" }).click();
    await expect(drawer(page).getByRole("button", { name: "和風醬" })).toBeVisible();
  });

  test("加入醬料連到目前的預設版本；改預設不影響已連結的菜", async ({ page }) => {
    const { householdId } = await newHousehold(page);
    const [a, b, c] = await seedDishes(householdId, [{ name: "豬排" }, { name: "牛排" }, { name: "雞排" }]);
    const { sauceId, versionId } = await seedSauce(a.id, "黑胡椒汁");
    await seedLink(b.id, sauceId);
    const mine = await seedSauceVersion(b.id, versionId, "我家版"); // b 改連我家版

    // 在 b 的選單把我家版設為預設
    await openDish(page, b.id);
    await seasonings(page).getByRole("button", { name: "黑胡椒汁 · 我家版" }).click();
    await drawer(page).getByRole("button", { name: "設為預設" }).click();
    await expect(page.getByText("已把我家版設為預設")).toBeVisible();

    await openDish(page, c.id);
    await page.getByRole("button", { name: "加入醬料" }).click();
    await drawer(page).getByRole("button", { name: "黑胡椒汁" }).click();
    await drawer(page).getByRole("button", { name: "加入", exact: true }).click();
    await expect(seasonings(page).getByRole("button", { name: "黑胡椒汁 · 我家版" })).toBeVisible();
    expect((await linkRow(c.id))[0].version_id).toBe(mine);
    expect((await linkRow(a.id))[0].version_id).toBe(versionId);
  });
});

test.describe("建立與編輯", () => {
  test("新增醬料（mock）：取代同名調料並顯示通用版；AI 失敗仍建立空白通用版；同名改為選用", async ({ page }) => {
    const { householdId } = await newHousehold(page);
    const [pork, steak] = await seedDishes(householdId, [
      { name: "黑胡椒豬排", seasonings: ["黑胡椒汁"] },
      { name: "蘑菇牛排", seasonings: ["蘑菇醬[fail]"] },
    ]);

    await openDish(page, pork.id);
    await page.getByRole("button", { name: "加入醬料" }).click();
    await drawer(page).getByLabel("新增醬料").fill("黑胡椒汁");
    await drawer(page).getByRole("button", { name: "下一步" }).click();
    await expect(drawer(page).getByRole("radio", { name: /取代「黑胡椒汁」/ })).toHaveAttribute("aria-checked", "true");
    await drawer(page).getByRole("button", { name: "加入", exact: true }).click();
    await expect(seasonings(page).getByRole("button", { name: "黑胡椒汁", exact: true })).toBeVisible();
    await expect(contents(page)).toContainText("黑胡椒粒、洋蔥");
    await expect(contents(page)).toContainText("醬油、奶油");

    await openDish(page, steak.id);
    await page.getByRole("button", { name: "加入醬料" }).click();
    await drawer(page).getByLabel("新增醬料").fill("蘑菇醬[fail]");
    await drawer(page).getByRole("button", { name: "下一步" }).click();
    await drawer(page).getByRole("button", { name: "加入", exact: true }).click();
    await expect(page.getByText("AI 沒有產生內容")).toBeVisible();
    await expect(contents(page)).toContainText("還沒有內容");

    // 已存在的名稱：改為選用，不會重複建立
    await page.getByRole("button", { name: "加入醬料" }).click();
    await drawer(page).getByLabel("新增醬料").fill(" 黑胡椒汁 ");
    await expect(drawer(page).getByRole("button", { name: "選用這份" })).toBeVisible();
    await drawer(page).getByRole("button", { name: "選用這份" }).click();
    await drawer(page).getByRole("button", { name: "加入", exact: true }).click();
    await expect(seasonings(page).getByRole("button", { name: "黑胡椒汁", exact: true })).toBeVisible();
    const { data: sauces } = await admin.from("sauces").select("id").eq("household_id", householdId).eq("name", "黑胡椒汁");
    expect(sauces).toHaveLength(1);
  });

  test("從通用版建立阿基師版並修改，通用版不變", async ({ page }) => {
    const { householdId } = await newHousehold(page);
    const [pork] = await seedDishes(householdId, [{ name: "黑胡椒豬排", seasonings: ["黑胡椒汁"] }]);
    const { versionId } = await seedSauce(pork.id, "黑胡椒汁", { replace: "黑胡椒汁", seasonings: ["醬油"] });

    await openDish(page, pork.id);
    await seasonings(page).getByRole("button", { name: "黑胡椒汁", exact: true }).click();
    await drawer(page).getByRole("button", { name: "新增版本" }).click();
    await drawer(page).getByLabel("版本名稱").fill("阿基師版");
    await expect(drawer(page).getByLabel("從哪個版本複製")).toHaveValue(versionId);
    await drawer(page).getByRole("button", { name: "建立版本" }).click();

    // 建立後直接進入編輯，加入必備調料「奶油」
    await expect(drawer(page).getByRole("button", { name: "儲存版本" })).toBeVisible();
    await expect(drawer(page).getByLabel("版本名稱")).toHaveValue("阿基師版");
    await drawer(page).getByRole("textbox", { name: "調料" }).fill("奶油、");
    await expect(drawer(page).getByRole("button", { name: "奶油（必備），點一下切換" })).toBeVisible();
    await drawer(page).getByRole("button", { name: "儲存版本" }).click();
    await expect(page.getByText("已儲存")).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(seasonings(page).getByRole("button", { name: "黑胡椒汁 · 阿基師版" })).toBeVisible();
    await expect(contents(page)).toContainText("醬油、奶油");

    const { data: generic } = await admin.from("sauce_versions").select("seasonings").eq("id", versionId).single();
    expect(generic!.seasonings).toEqual(["醬油"]);
  });

  test("共用的版本修改後兩道菜都更新；改名：同名跟著改、有類別的保留類別", async ({ page }) => {
    const { householdId } = await newHousehold(page);
    const [pork, steak, salad] = await seedDishes(householdId, [
      { name: "黑胡椒豬排", seasonings: ["黑胡椒汁"] },
      { name: "牛排", seasonings: ["醬汁"] },
      { name: "涼拌沙拉", seasonings: ["沙拉醬"] },
    ]);
    const { sauceId, versionId } = await seedSauce(pork.id, "黑胡椒汁", { replace: "黑胡椒汁" });
    await seedLink(steak.id, sauceId, "醬汁");
    await seedSauce(salad.id, "和風醬", { replace: "沙拉醬" });

    await openDish(page, pork.id);
    await seasonings(page).getByRole("button", { name: "黑胡椒汁", exact: true }).click();
    await drawer(page).getByRole("button", { name: "編輯「通用版」" }).click();
    await drawer(page).getByRole("textbox", { name: "調料" }).fill("奶油、");
    await drawer(page).getByRole("button", { name: "儲存版本" }).click();
    await expect(page.getByText("已儲存")).toBeVisible();
    await openDish(page, steak.id);
    await expect(contents(page)).toContainText("奶油");
    expect((await admin.from("sauce_versions").select("seasonings").eq("id", versionId).single()).data!.seasonings).toEqual(["奶油"]);

    // 菜的選單裡沒有改名，改名在醬料分頁
    await seasonings(page).getByRole("button", { name: "醬汁 → 黑胡椒汁" }).click();
    await expect(drawer(page).getByRole("button", { name: "醬料改名" })).toHaveCount(0);
    await page.keyboard.press("Escape");

    // 改名：牛排的「醬汁 → 黑胡椒汁」保留類別
    await renameInLibrary(page, "黑胡椒汁", "黑胡椒醬");
    await openDish(page, steak.id);
    await expect(seasonings(page).getByRole("button", { name: "醬汁 → 黑胡椒醬" })).toBeVisible();
    await openDish(page, pork.id);
    await expect(seasonings(page).getByRole("button", { name: "黑胡椒醬", exact: true })).toBeVisible();

    await renameInLibrary(page, "和風醬", "日式和風醬");
    await openDish(page, salad.id);
    await expect(seasonings(page).getByRole("button", { name: "沙拉醬 → 日式和風醬" })).toBeVisible();
  });
});

test.describe("刪除", () => {
  test("刪除版本：預設不能刪；刪除阿基師版後兩道菜改用通用版", async ({ page }) => {
    const { householdId } = await newHousehold(page);
    const [a, b] = await seedDishes(householdId, [{ name: "豬排" }, { name: "牛排" }]);
    const { sauceId, versionId } = await seedSauce(a.id, "黑胡椒汁");
    const chef = await seedSauceVersion(a.id, versionId, "阿基師版");
    await seedLink(b.id, sauceId);
    await admin.from("dish_sauces").update({ version_id: chef }).eq("dish_id", b.id);

    await openDish(page, a.id);
    // 刪除版本在編輯版本畫面最下面；預設版本只有說明
    await seasonings(page).getByRole("button", { name: "黑胡椒汁 · 阿基師版" }).click();
    await drawer(page).getByRole("radio", { name: /^通用版/ }).click();
    await drawer(page).getByRole("button", { name: "編輯「通用版」" }).click();
    await expect(drawer(page)).toContainText("預設版本，不能刪除");
    await expect(drawer(page).getByRole("button", { name: /^刪除/ })).toHaveCount(0);
    await drawer(page).getByRole("button", { name: "返回" }).click();
    await drawer(page).getByRole("radio", { name: "阿基師版" }).click();

    await drawer(page).getByRole("button", { name: "編輯「阿基師版」" }).click();
    await drawer(page).getByRole("button", { name: "刪除「阿基師版」這個版本" }).click();
    await page.getByRole("alertdialog").getByRole("button", { name: "刪除" }).click();
    await expect(page.getByText("2 道菜已改用通用版")).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(seasonings(page).getByRole("button", { name: "黑胡椒汁", exact: true })).toBeVisible();
    await openDish(page, b.id);
    await expect(seasonings(page).getByRole("button", { name: "黑胡椒汁", exact: true })).toBeVisible();
  });

  test("刪除醬料：顯示還有幾道菜在用（不含已刪除的菜），取消不變，確認後還原為文字", async ({ page }) => {
    const { householdId } = await newHousehold(page);
    const [a, b, gone] = await seedDishes(householdId, [
      { name: "豬排", seasonings: ["黑胡椒汁"] },
      { name: "牛排", optional_seasonings: ["醬汁"] },
      { name: "已刪除的排" },
    ]);
    const { sauceId } = await seedSauce(a.id, "黑胡椒汁", { replace: "黑胡椒汁" });
    await seedLink(b.id, sauceId, "醬汁");
    await seedLink(gone.id, sauceId);
    await admin.from("dishes").update({ deleted_at: new Date().toISOString() }).eq("id", gone.id);

    // 刪除整個醬料在醬料分頁
    await page.goto("/dishes?tab=sauces");
    await page.waitForLoadState("networkidle");
    await page.getByRole("region", { name: "家裡的醬料" }).getByRole("button", { name: "黑胡椒汁" }).click();
    await drawer(page).getByRole("button", { name: "刪除醬料「黑胡椒汁」" }).click();
    const dialog = page.getByRole("alertdialog");
    await expect(dialog).toContainText("還有 2 道菜在用");
    await dialog.getByRole("button", { name: "取消" }).click();
    expect(await admin.from("sauces").select("id").eq("id", sauceId).then((r) => r.data)).toHaveLength(1);

    await drawer(page).getByRole("button", { name: "刪除醬料「黑胡椒汁」" }).click();
    await page.getByRole("alertdialog").getByRole("button", { name: "刪除" }).click();
    await expect(page.getByText("已刪除黑胡椒汁")).toBeVisible();
    await openDish(page, a.id);
    await expect(seasonings(page).locator("button[aria-haspopup]")).toHaveCount(0);
    await expect(seasonings(page)).toContainText("黑胡椒汁");
    await openDish(page, b.id);
    await expect(seasonings(page).getByText("可加：")).toContainText("醬汁");
    await expect(seasonings(page).locator("button[aria-haspopup]")).toHaveCount(0);
  });
});

test.describe("編輯頁與 AI 重新判斷", () => {
  test("編輯頁顯示唯讀的醬料；儲存其他修改後連結不變", async ({ page }) => {
    const { householdId } = await newHousehold(page);
    const [salad] = await seedDishes(householdId, [{ name: "涼拌沙拉", seasonings: ["沙拉醬"] }]);
    await seedSauce(salad.id, "和風醬", { replace: "沙拉醬" });

    await page.goto(`/dishes/${salad.id}/edit`);
    await page.waitForLoadState("networkidle");
    const sauces = page.getByLabel("醬料", { exact: true });
    await expect(sauces).toContainText("沙拉醬 → 和風醬");
    await expect(sauces).toContainText("醬料在菜的頁面管理");
    await page.getByRole("textbox", { name: "調料" }).fill("鹽、");
    await page.getByRole("button", { name: "儲存" }).click();
    await expect(seasonings(page).getByRole("button", { name: "沙拉醬 → 和風醬" })).toBeVisible();
    expect(await linkRow(salad.id)).toHaveLength(1);
  });

  test("有醬料時重新判斷先確認：取消不變、確認但不儲存仍保留、確認並儲存後移除連結；沒有醬料不跳確認", async ({ page }) => {
    const { householdId } = await newHousehold(page);
    const [salad, other, plain] = await seedDishes(householdId, [
      { name: "涼拌沙拉", seasonings: ["沙拉醬"] },
      { name: "生菜捲" },
      { name: "炒青菜" },
    ]);
    const { sauceId } = await seedSauce(salad.id, "和風醬", { replace: "沙拉醬" });

    const editUrl = `/dishes/${salad.id}/edit`;
    await page.goto(editUrl);
    await page.waitForLoadState("networkidle");
    await page.getByRole("button", { name: "AI 重新判斷" }).click();
    const dialog = page.getByRole("alertdialog");
    await expect(dialog).toContainText("沙拉醬 → 和風醬");
    await dialog.getByRole("button", { name: "取消" }).click();
    await expect(page.getByText("已重新判斷，確認後記得儲存")).toHaveCount(0);

    // 確認後不儲存就離開
    await page.getByRole("button", { name: "AI 重新判斷" }).click();
    await page.getByRole("alertdialog").getByRole("button", { name: "重新判斷" }).click();
    await expect(page.getByText("已重新判斷，確認後記得儲存")).toBeVisible();
    await expect(page.getByText("儲存後會移除原本的醬料連結")).toBeVisible();
    await openDish(page, salad.id);
    expect(await linkRow(salad.id)).toHaveLength(1);

    // 確認並儲存
    await page.goto(editUrl);
    await page.waitForLoadState("networkidle");
    await page.getByRole("button", { name: "AI 重新判斷" }).click();
    await page.getByRole("alertdialog").getByRole("button", { name: "重新判斷" }).click();
    await expect(page.getByText("已重新判斷，確認後記得儲存")).toBeVisible();
    await page.getByRole("button", { name: "儲存" }).click();
    await expect(page).toHaveURL(new RegExp(`/dishes/${salad.id}$`));
    await expect.poll(async () => (await linkRow(salad.id)).length).toBe(0);
    expect((await admin.from("sauces").select("id").eq("id", sauceId)).data).toHaveLength(1);

    await openDish(page, other.id);
    await page.getByRole("button", { name: "加入醬料" }).click();
    await expect(drawer(page).getByRole("button", { name: "和風醬" })).toBeVisible();

    // 沒有醬料的菜不跳確認
    await page.goto(`/dishes/${plain.id}/edit`);
    await page.waitForLoadState("networkidle");
    await page.getByRole("button", { name: "AI 重新判斷" }).click();
    await expect(page.getByText("已重新判斷，確認後記得儲存")).toBeVisible();
    await expect(page.getByRole("alertdialog")).toHaveCount(0);
  });
});

test("點調料文字直接加入醬料：預先選好取代這一項", async ({ page }) => {
  const { householdId } = await newHousehold(page);
  const [salad, other] = await seedDishes(householdId, [
    { name: "涼拌沙拉", seasonings: ["鹽", "沙拉醬"] },
    { name: "生菜捲" },
  ]);
  await seedSauce(other.id, "和風醬");

  await openDish(page, salad.id);
  await seasonings(page).getByRole("button", { name: "把「沙拉醬」連到醬料" }).click();
  await drawer(page).getByRole("button", { name: "和風醬" }).click();
  await expect(drawer(page).getByRole("radio", { name: /取代「沙拉醬」/ })).toHaveAttribute("aria-checked", "true");
  await drawer(page).getByRole("button", { name: "加入", exact: true }).click();
  await expect(seasonings(page).getByRole("button", { name: "沙拉醬 → 和風醬" })).toBeVisible();
  expect((await dishRow(salad.id)).seasonings).toEqual(["鹽"]);
});


test.describe("編輯頁加入醬料", () => {
  test("加入後顯示儲存後連結與刪除線，儲存前不連結；儲存後連結；不儲存就沒有連結", async ({ page }) => {
    const { householdId } = await newHousehold(page);
    const [salad, other] = await seedDishes(householdId, [
      { name: "涼拌沙拉", seasonings: ["沙拉醬", "鹽"] },
      { name: "生菜捲" },
    ]);
    await seedSauce(other.id, "和風醬");
    const editUrl = `/dishes/${salad.id}/edit`;

    // 不儲存就離開
    await page.goto(editUrl);
    await page.waitForLoadState("networkidle");
    await page.getByRole("button", { name: "加入醬料" }).click();
    await drawer(page).getByRole("button", { name: "和風醬" }).click();
    await drawer(page).getByRole("radio", { name: /取代「沙拉醬」/ }).click();
    await drawer(page).getByRole("button", { name: "加入", exact: true }).click();
    const sauces = page.getByLabel("醬料", { exact: true });
    await expect(sauces).toContainText("沙拉醬 → 和風醬");
    await expect(sauces).toContainText("儲存後連結");
    await expect(page.getByRole("button", { name: "沙拉醬（必備），點一下切換" }).locator("..")).toHaveClass(/line-through/);
    expect(await linkRow(salad.id)).toHaveLength(0);
    await openDish(page, salad.id);
    expect(await linkRow(salad.id)).toHaveLength(0);
    await expect(seasonings(page)).toContainText("沙拉醬");

    // 儲存
    await page.goto(editUrl);
    await page.waitForLoadState("networkidle");
    await page.getByRole("button", { name: "加入醬料" }).click();
    await drawer(page).getByRole("button", { name: "和風醬" }).click();
    await drawer(page).getByRole("radio", { name: /取代「沙拉醬」/ }).click();
    await drawer(page).getByRole("button", { name: "加入", exact: true }).click();
    await page.getByRole("button", { name: "儲存" }).click();
    await expect(page).toHaveURL(new RegExp(`/dishes/${salad.id}$`));
    await expect(seasonings(page).getByRole("button", { name: "沙拉醬 → 和風醬" })).toBeVisible();
    expect((await dishRow(salad.id)).seasonings).toEqual(["鹽"]);
  });

  test("在編輯頁新增全新的醬料並儲存後，菜頁面顯示它，醬料分頁的類別底下也有它", async ({ page }) => {
    const { householdId } = await newHousehold(page);
    const [caesar] = await seedDishes(householdId, [{ name: "凱撒沙拉", seasonings: ["沙拉醬"] }]);

    await page.goto(`/dishes/${caesar.id}/edit`);
    await page.waitForLoadState("networkidle");
    await page.getByRole("button", { name: "加入醬料" }).click();
    await drawer(page).getByLabel("新增醬料").fill("油醋醬 A");
    await drawer(page).getByRole("button", { name: "下一步" }).click();
    await drawer(page).getByRole("radio", { name: /取代「沙拉醬」/ }).click();
    await drawer(page).getByRole("button", { name: "加入", exact: true }).click();
    await expect(page.getByLabel("醬料", { exact: true })).toContainText("沙拉醬 → 油醋醬 A");
    await page.getByRole("button", { name: "儲存" }).click();
    await expect(page).toHaveURL(new RegExp(`/dishes/${caesar.id}$`));
    await expect(seasonings(page).getByRole("button", { name: "沙拉醬 → 油醋醬 A" })).toBeVisible();

    await page.goto("/dishes?tab=sauces");
    await expect(page.getByRole("region", { name: "家裡的醬料" }).getByRole("button", { name: "油醋醬 A" })).toContainText("沙拉醬");
  });
});
