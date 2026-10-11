import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/supabase/database.types";
import type { DishItemLists } from "@/lib/ai/enrich-parse";
import { EMPTY_LISTS } from "@/lib/ai/sauce-parse";

type Client = SupabaseClient<Database>;
type Generate = (name: string) => Promise<DishItemLists>;

export type CreateSauceResult =
  | { ok: true; id: string; aiFailed: boolean }
  | { ok: false; error: string; existingId?: string };

const DUPLICATE = "已經有同名的醬料";

/** 同名檢查與 AI 產生通用版：同名時回傳既有醬料的 id；AI 失敗時以空白清單繼續 */
async function prepare(
  supabase: Client,
  householdId: string,
  name: string,
  generate: Generate,
): Promise<{ ok: false; error: string; existingId: string } | { ok: true; lists: DishItemLists; aiFailed: boolean }> {
  const { data: sauces } = await supabase.from("sauces").select("id, name").eq("household_id", householdId);
  const key = name.trim().toLowerCase();
  const existing = (sauces ?? []).find((s) => s.name.trim().toLowerCase() === key);
  if (existing) return { ok: false, error: DUPLICATE, existingId: existing.id };
  try {
    return { ok: true, lists: await generate(name), aiFailed: false };
  } catch (error) {
    console.error(`[sauce] generate "${name}" failed:`, error);
    return { ok: true, lists: EMPTY_LISTS, aiFailed: true };
  }
}

function lists(l: DishItemLists) {
  return {
    p_ingredients: l.ingredients,
    p_optional_ingredients: l.optional_ingredients,
    p_seasonings: l.seasonings,
    p_optional_seasonings: l.optional_seasonings,
  };
}

function rpcFailure(error: { message: string } | null): CreateSauceResult | null {
  if (!error) return null;
  if (error.message.includes("sauce_exists")) return { ok: false, error: DUPLICATE };
  if (error.message.includes("item_not_found")) return { ok: false, error: "找不到要取代的調料" };
  return { ok: false, error: "儲存失敗，請稍後再試" };
}

/**
 * 建立醬料並連到這道菜。先產生通用版內容，再呼叫 create_sauce，AI 不佔住資料庫交易。
 */
export async function createSauceForDish(
  supabase: Client,
  householdId: string,
  input: { dishId: string; name: string; replace: string | null; required: boolean },
  generate: Generate,
): Promise<CreateSauceResult> {
  const prep = await prepare(supabase, householdId, input.name, generate);
  if (!prep.ok) return prep;
  const { data, error } = await supabase.rpc("create_sauce", {
    p_dish: input.dishId,
    p_name: input.name,
    ...lists(prep.lists),
    p_replace: input.replace ?? undefined,
    p_required: input.required,
  });
  return rpcFailure(error) ?? (data ? { ok: true, id: data, aiFailed: prep.aiFailed } : { ok: false, error: "儲存失敗，請稍後再試" });
}

/** 建立不連結任何菜的醬料（醬料分頁與編輯頁使用） */
export async function createHouseholdSauce(
  supabase: Client,
  householdId: string,
  name: string,
  generate: Generate,
): Promise<CreateSauceResult> {
  const prep = await prepare(supabase, householdId, name, generate);
  if (!prep.ok) return prep;
  const { data, error } = await supabase.rpc("create_household_sauce", { p_household: householdId, p_name: name, ...lists(prep.lists) });
  return rpcFailure(error) ?? (data ? { ok: true, id: data, aiFailed: prep.aiFailed } : { ok: false, error: "儲存失敗，請稍後再試" });
}
