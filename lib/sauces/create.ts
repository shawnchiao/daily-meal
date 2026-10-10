import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/supabase/database.types";
import type { DishItemLists } from "@/lib/ai/enrich-parse";
import { EMPTY_LISTS } from "@/lib/ai/sauce-parse";

type Client = SupabaseClient<Database>;

export type CreateSauceResult =
  | { ok: true; id: string; aiFailed: boolean }
  | { ok: false; error: string; existingId?: string };

/**
 * 建立醬料並連到這道菜：同名醬料已存在時回傳它的 id 讓介面改為選用；
 * 先產生通用版內容（失敗時以空白建立），再呼叫 create_sauce，AI 不佔住資料庫交易。
 */
export async function createSauceForDish(
  supabase: Client,
  householdId: string,
  input: { dishId: string; name: string; replace: string | null; required: boolean },
  generate: (name: string) => Promise<DishItemLists>,
): Promise<CreateSauceResult> {
  const { data: sauces } = await supabase.from("sauces").select("id, name").eq("household_id", householdId);
  const key = input.name.trim().toLowerCase();
  const existing = (sauces ?? []).find((s) => s.name.trim().toLowerCase() === key);
  if (existing) return { ok: false, error: "已經有同名的醬料", existingId: existing.id };

  let lists = EMPTY_LISTS;
  let aiFailed = false;
  try {
    lists = await generate(input.name);
  } catch (error) {
    console.error(`[sauce] generate "${input.name}" failed:`, error);
    aiFailed = true;
  }

  const { data, error } = await supabase.rpc("create_sauce", {
    p_dish: input.dishId,
    p_name: input.name,
    p_ingredients: lists.ingredients,
    p_optional_ingredients: lists.optional_ingredients,
    p_seasonings: lists.seasonings,
    p_optional_seasonings: lists.optional_seasonings,
    p_replace: input.replace ?? undefined,
    p_required: input.required,
  });
  if (error?.message.includes("sauce_exists")) return { ok: false, error: "已經有同名的醬料" };
  if (error?.message.includes("item_not_found")) return { ok: false, error: "找不到要取代的調料" };
  if (error || !data) return { ok: false, error: "儲存失敗，請稍後再試" };
  return { ok: true, id: data, aiFailed };
}
