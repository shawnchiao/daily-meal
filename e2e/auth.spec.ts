import { expect, test } from "@playwright/test";
import { admin, createHousehold, logIn, logOut, signUp, uniqueEmail } from "./helpers";

test.describe("登入與註冊", () => {
  test("不預填密碼，停用瀏覽器驗證後伺服器仍拒絕空白及過短的密碼", async ({ page }) => {
    const email = uniqueEmail();
    await page.goto("/login");
    await page.getByRole("tab", { name: "註冊" }).click();
    const form = page.getByRole("tabpanel", { name: "註冊" }).locator("form");
    const password = form.getByLabel("密碼");
    await expect(password).toHaveValue("");
    await expect(password).toHaveAttribute("type", "password");
    await expect(password).toHaveAttribute("minlength", "8");
    await expect(password).toHaveAttribute("required", "");
    await form.evaluate((node: HTMLFormElement) => { node.noValidate = true; });
    for (const value of ["", "        ", "short-7"]) {
      await form.getByLabel("Email").fill(email);
      await password.fill(value);
      await form.getByRole("button", { name: "註冊" }).click();
      await expect(form.getByRole("alert")).toHaveText("密碼至少需要 8 個字元");
      await expect(form.getByLabel("Email")).toHaveValue("");
    }
    await signUp(page, email, "eight-08");
    await createHousehold(page);
    await expect(page.getByText(/舊版預設密碼/)).toHaveCount(0);
    await logOut(page);
    await logIn(page, email, "eight-08");
    await expect(page).toHaveURL(/\/$/);
  });

  test("舊帳號能登入，建立家庭後看到提醒並自行更換密碼", async ({ page }) => {
    const email = uniqueEmail();
    const legacyPassword = crypto.randomUUID().slice(0, 6);
    const { error } = await admin.auth.admin.createUser({ email, password: legacyPassword, email_confirm: true });
    if (error) throw error;
    await logIn(page, email, legacyPassword);
    await expect(page.getByRole("heading", { name: "建立新家庭" })).toBeVisible();
    await createHousehold(page);
    await page.getByRole("link", { name: "到設定修改密碼" }).click();
    const input = page.getByLabel("新密碼");
    await expect(input).toHaveAttribute("minlength", "8");
    const form = page.locator("#password form");
    await form.evaluate((node: HTMLFormElement) => { node.noValidate = true; });
    await input.fill("short-7");
    await page.getByRole("button", { name: "更新密碼" }).click();
    await expect(form.getByRole("alert")).toHaveText("密碼至少需要 8 個字元");
    await input.fill("changed-for-test");
    await page.getByRole("button", { name: "更新密碼" }).click();
    await expect(page.getByText("密碼已更新")).toBeVisible();
    await page.goto("/");
    await expect(page.getByRole("heading", { name: "先把做過的菜放進來吧" })).toBeVisible();
    await expect(page.getByText(/舊版預設密碼/)).toHaveCount(0);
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
    await panel.getByLabel("密碼").fill(crypto.randomUUID());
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

  await logIn(page, email);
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
