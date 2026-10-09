import { expect, test } from "@playwright/test";
import { createHousehold, logIn, logOut, signUp, uniqueEmail } from "./helpers";

test.describe("登入與註冊", () => {
  test("只填 email 註冊後，可用預設密碼重新登入", async ({ page }) => {
    const email = await signUp(page);
    await createHousehold(page);
    await logOut(page);
    await logIn(page, email);
    await expect(page).toHaveURL(/\/$/);
  });

  test("錯誤密碼被拒", async ({ page }) => {
    const email = await signUp(page);
    await page.context().clearCookies();
    await logIn(page, email, "wrong-password");
    await expect(page.locator("p[role=alert]")).toHaveText("email 或密碼錯誤");
    await expect(page).toHaveURL(/\/login$/);
  });

  test("已註冊的 email 無法再註冊", async ({ page }) => {
    const email = await signUp(page);
    await page.context().clearCookies();
    await page.goto("/login");
    await page.getByRole("tab", { name: "註冊" }).click();
    const panel = page.getByRole("tabpanel", { name: "註冊" });
    await panel.getByLabel("Email").fill(email);
    await panel.getByRole("button", { name: "註冊" }).click();
    await expect(page.locator("p[role=alert]")).toHaveText("該 email 已註冊，請直接登入");
  });
});

test.describe("導向", () => {
  test("未登入導向登入頁", async ({ page }) => {
    await page.goto("/dishes");
    await expect(page).toHaveURL(/\/login$/);
  });

  test("已登入但沒有家庭時導向家庭頁，有家庭後不能再進入家庭頁", async ({ page }) => {
    await signUp(page);
    await page.goto("/dishes");
    await expect(page).toHaveURL(/\/household$/);
    await createHousehold(page);
    await page.goto("/household");
    await expect(page).toHaveURL(/\/$/);
    await page.goto("/login");
    await expect(page).toHaveURL(/\/$/);
  });
});

test("修改密碼後舊密碼失效、新密碼可登入", async ({ page }) => {
  const email = await signUp(page);
  await createHousehold(page);
  await page.goto("/settings");
  await page.getByLabel("新密碼").fill("new-pass-789");
  await page.getByRole("button", { name: "更新密碼" }).click();
  await expect(page.getByText("密碼已更新")).toBeVisible();
  await logOut(page);

  await logIn(page, email, "123456");
  await expect(page.locator("p[role=alert]")).toHaveText("email 或密碼錯誤");
  await logIn(page, email, "new-pass-789");
  await expect(page).toHaveURL(/\/$/);
});

test("無效邀請碼", async ({ page }) => {
  await signUp(page, uniqueEmail());
  await page.getByLabel("邀請碼").fill("ZZZZZZ");
  await page.getByRole("button", { name: "加入家庭" }).click();
  await expect(page.locator("p[role=alert]")).toHaveText("邀請碼無效");
});
