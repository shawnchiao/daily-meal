import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/supabase/database.types";
import { sauceLabel } from "./schema";

type Client = SupabaseClient<Database>;

export type SauceVersion = {
  id: string;
  label: string;
  ingredients: string[];
  optional_ingredients: string[];
  seasonings: string[];
  optional_seasonings: string[];
  notes: string | null;
};

export type Sauce = {
  id: string;
  name: string;
  defaultVersionId: string;
  /** 依建立時間排序，預設版本不一定在第一個 */
  versions: SauceVersion[];
  /** 連結這份醬料的未刪除菜數 */
  usage: number;
};

export type DishSauce = {
  sauce: Sauce;
  version: SauceVersion;
  required: boolean;
  itemName: string;
  label: string;
};

/** 這道菜連結的醬料，以及家庭中所有醬料（依名稱排序，含版本與使用數） */
export async function getDishSauces(
  supabase: Client,
  householdId: string,
  dishId: string,
): Promise<{ links: DishSauce[]; sauces: Sauce[] }> {
  const [{ data: sauceRows, error }, { data: linkRows }] = await Promise.all([
    supabase
      .from("sauces")
      .select(
        "id, name, default_version_id, sauce_versions!sauce_versions_sauce_id_fkey(id, label, ingredients, optional_ingredients, seasonings, optional_seasonings, notes, created_at)",
      )
      .eq("household_id", householdId),
    supabase
      .from("dish_sauces")
      .select("sauce_id, version_id, required, item_name")
      .eq("dish_id", dishId)
      .order("created_at"),
  ]);
  if (error) throw error;

  const ids = (sauceRows ?? []).map((s) => s.id);
  const { data: usageRows } = ids.length
    ? await supabase.from("dish_sauces").select("sauce_id, dishes!inner(id)").in("sauce_id", ids).is("dishes.deleted_at", null)
    : { data: [] as { sauce_id: string }[] };
  const usage = new Map<string, number>();
  for (const row of usageRows ?? []) usage.set(row.sauce_id, (usage.get(row.sauce_id) ?? 0) + 1);

  const sauces: Sauce[] = (sauceRows ?? [])
    .map((s) => ({
      id: s.id,
      name: s.name,
      defaultVersionId: s.default_version_id,
      versions: [...s.sauce_versions]
        .sort((a, b) => a.created_at.localeCompare(b.created_at))
        .map((v) => ({
          id: v.id,
          label: v.label,
          ingredients: v.ingredients,
          optional_ingredients: v.optional_ingredients,
          seasonings: v.seasonings,
          optional_seasonings: v.optional_seasonings,
          notes: v.notes,
        })),
      usage: usage.get(s.id) ?? 0,
    }))
    .sort((a, b) => a.name.localeCompare(b.name, "zh-Hant"));

  const byId = new Map(sauces.map((s) => [s.id, s]));
  const links = (linkRows ?? []).flatMap((l): DishSauce[] => {
    const sauce = byId.get(l.sauce_id);
    const version = sauce?.versions.find((v) => v.id === l.version_id);
    if (!sauce || !version) return [];
    return [{ sauce, version, required: l.required, itemName: l.item_name, label: sauceLabel(l.item_name, sauce.name, version.label) }];
  });
  return { links, sauces };
}
