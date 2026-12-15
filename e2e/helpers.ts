import { expect, type Page } from "@playwright/test";
import { createClient } from "@supabase/supabase-js";
import { config } from "dotenv";

config({ path: ".env.local" });

export const admin = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.SUPABASE_SERVICE_ROLE_KEY!,
  { auth: { persistSession: false, autoRefreshToken: false } },
);

export function uniqueEmail() {
  return `e2e-${Date.now()}-${Math.random().toString(36).slice(2, 8)}@example.com`;
}

// 僅供本機測試。每個 worker 使用獨立的測試密碼。
const testPassword = crypto.randomUUID();

/** 註冊後停在建立／加入家庭頁 */
export async function signUp(page: Page, email = uniqueEmail(), password = testPassword) {
  await page.goto("/login");
  await page.getByRole("tab", { name: "註冊" }).click();
  const panel = page.getByRole("tabpanel", { name: "註冊" });
  await panel.getByLabel("Email").fill(email);
  await panel.getByLabel("密碼").fill(password);
  await panel.getByRole("button", { name: "註冊" }).click();
  await expect(page).toHaveURL(/\/household$/, { timeout: 20_000 });
  return email;
}

export async function logIn(page: Page, email: string, password = testPassword) {
  await page.goto("/login");
  const panel = page.getByRole("tabpanel", { name: "登入" });
  await panel.getByLabel("Email").fill(email);
  await panel.getByLabel("密碼").fill(password);
  await panel.getByRole("button", { name: "登入" }).click();
}

export async function logOut(page: Page) {
  await page.goto("/settings");
  await page.getByRole("button", { name: "登出" }).click();
  await expect(page).toHaveURL(/\/login$/, { timeout: 20_000 });
}

export async function createHousehold(page: Page, name = "測試家") {
  await page.getByLabel("家庭名稱").fill(name);
  await page.getByRole("button", { name: "建立家庭" }).click();
  await expect(page).toHaveURL(/\/$/, { timeout: 20_000 });
}

/** 註冊並建立家庭，回傳 email 與 householdId */
export async function newHousehold(page: Page) {
  const email = await signUp(page);
  await createHousehold(page);
  const { data } = await admin
    .from("household_members")
    .select("household_id, user_id")
    .order("joined_at", { ascending: false })
    .limit(1)
    .single();
  return { email, householdId: data!.household_id as string };
}

export async function expectNoHorizontalScroll(page: Page) {
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  );
  expect(overflow).toBeLessThanOrEqual(0);
}

type SeedDish = {
  name: string;
  /** 簡寫：依舊分類轉成角色（main -> 蛋白質一份、veg -> 蔬菜一份、soup -> 湯、staple -> 可當主食） */
  category?: "main" | "veg" | "soup" | "staple" | "other";
  protein?: number;
  veg?: number;
  is_staple?: boolean;
  is_soup?: boolean;
  is_quick?: boolean;
  methods?: string[];
  ingredients?: string[];
  optional_ingredients?: string[];
  seasonings?: string[];
  optional_seasonings?: string[];
  rating?: string;
  nutrition?: { kcal: number; protein: number; carbs: number; fat: number } | null;
};

function toRow({ category, ...d }: SeedDish) {
  const fromCategory = {
    ...(category === "main" && { protein: 1 }),
    ...(category === "veg" && { veg: 1 }),
    ...(category === "soup" && { is_soup: true }),
    ...(category === "staple" && { is_staple: true }),
  };
  return { ...fromCategory, ...d };
}

export async function seedDishes(householdId: string, dishes: SeedDish[]) {
  const { data, error } = await admin
    .from("dishes")
    .insert(dishes.map((d) => ({ household_id: householdId, ...toRow(d) })), { defaultToNull: false })
    .select("id, name");
  if (error) throw error;
  return data as { id: string; name: string }[];
}

/** 建立一筆自己煮的紀錄 */
export async function seedMeal(
  householdId: string,
  date: string,
  dishes: { id: string; name: string; note?: string; rating?: string }[],
) {
  const { data: meal, error } = await admin
    .from("meals")
    .insert({ household_id: householdId, date, kind: "cooked" })
    .select("id")
    .single();
  if (error) throw error;
  if (dishes.length) {
    const { error: mdError } = await admin.from("meal_dishes").insert(
      dishes.map((d) => ({
        meal_id: meal.id,
        dish_id: d.id,
        dish_name_snapshot: d.name,
        note: d.note ?? null,
        rating: d.rating ?? null,
      })),
    );
    if (mdError) throw mdError;
  }
  return meal.id as string;
}

/** 台北時區今天往前 n 天的日期字串 */
export function daysAgo(n: number) {
  const d = new Date(Date.now() + 8 * 3600_000 - n * 86_400_000);
  return d.toISOString().slice(0, 10);
}

type SeedLists = { ingredients?: string[]; optional_ingredients?: string[]; seasonings?: string[]; optional_seasonings?: string[] };

/** 建立醬料（通用版）並連到 dishId；replace 為要取代的調料文字。回傳醬料與通用版 id */
export async function seedSauce(dishId: string, name: string, opts: SeedLists & { replace?: string; required?: boolean } = {}) {
  const { data: id, error } = await admin.rpc("create_sauce", {
    p_dish: dishId,
    p_name: name,
    p_ingredients: opts.ingredients ?? [],
    p_optional_ingredients: opts.optional_ingredients ?? [],
    p_seasonings: opts.seasonings ?? [],
    p_optional_seasonings: opts.optional_seasonings ?? [],
    p_replace: opts.replace ?? null,
    p_required: opts.required ?? true,
  });
  if (error) throw error;
  const { data } = await admin.from("sauces").select("default_version_id").eq("id", id).single();
  return { sauceId: id as string, versionId: data!.default_version_id as string };
}

/** 從 sourceVersionId 複製出新版本，並把 dishId 改連到新版本 */
export async function seedSauceVersion(dishId: string, sourceVersionId: string, label: string, patch: SeedLists = {}) {
  const { data: id, error } = await admin.rpc("create_sauce_version", { p_dish: dishId, p_source: sourceVersionId, p_label: label });
  if (error) throw error;
  if (Object.keys(patch).length) await admin.from("sauce_versions").update(patch).eq("id", id);
  return id as string;
}

/** 把 dishId 連到既有醬料的預設版本 */
export async function seedLink(dishId: string, sauceId: string, replace?: string, required = true) {
  const { error } = await admin.rpc("link_sauce", { p_dish: dishId, p_sauce: sauceId, p_replace: replace ?? null, p_required: required });
  if (error) throw error;
}
