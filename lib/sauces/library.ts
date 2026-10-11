import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/supabase/database.types";
import type { Sauce, SauceVersion } from "./queries";

type Client = SupabaseClient<Database>;

export const UNUSED_GROUP = "還沒有菜在用";

export type SauceUse = { sauceId: string; itemName: string; dish: { id: string; name: string } };
export type LibrarySauce = Sauce & { dishes: { id: string; name: string }[] };
export type LibraryGroup = { category: string; sauces: LibrarySauce[] };

const byName = (a: string, b: string) => a.localeCompare(b, "zh-Hant");

/**
 * 依類別分組：類別取自菜的連結（itemName）；同一類別中一份醬料只出現一次，
 * dishes 是該類別下用到它的菜；沒有任何連結的醬料放在最後的「還沒有菜在用」。
 * 傳入的 uses 只能包含未刪除的菜。
 */
export function groupSauceLibrary(sauces: Sauce[], uses: SauceUse[]): LibraryGroup[] {
  const byId = new Map(sauces.map((s) => [s.id, s]));
  const groups = new Map<string, Map<string, LibrarySauce>>();
  for (const use of uses) {
    const sauce = byId.get(use.sauceId);
    if (!sauce) continue;
    const group = groups.get(use.itemName) ?? new Map<string, LibrarySauce>();
    groups.set(use.itemName, group);
    const entry = group.get(sauce.id) ?? { ...sauce, dishes: [] };
    if (!entry.dishes.some((d) => d.id === use.dish.id)) entry.dishes.push(use.dish);
    group.set(sauce.id, entry);
  }
  const used = new Set(uses.map((u) => u.sauceId));
  const result: LibraryGroup[] = [...groups.entries()]
    .sort(([a], [b]) => byName(a, b))
    .map(([category, entries]) => ({
      category,
      sauces: [...entries.values()].sort((a, b) => byName(a.name, b.name)),
    }));
  const unused = sauces.filter((s) => !used.has(s.id)).sort((a, b) => byName(a.name, b.name));
  if (unused.length) result.push({ category: UNUSED_GROUP, sauces: unused.map((s) => ({ ...s, dishes: [] })) });
  return result;
}

export type SeasoningCandidate = { name: string; dishes: { id: string; name: string }[]; existingSauceId?: string };
type DishSeasonings = { id: string; name: string; seasonings: string[]; optional_seasonings: string[] };

/**
 * 菜裡所有的調料文字（必備與可加），可以升級成醬料：依使用的菜數由多到少、再依名稱排序；
 * 家裡已有同名醬料（trim、不分大小寫）時標記 existingSauceId。傳入的菜只能是未刪除的。
 */
export function seasoningCandidates(dishes: DishSeasonings[], sauces: Pick<Sauce, "id" | "name">[]): SeasoningCandidate[] {
  const key = (n: string) => n.trim().toLowerCase();
  const byName = new Map<string, SeasoningCandidate>();
  for (const d of dishes) {
    for (const item of new Set([...d.seasonings, ...d.optional_seasonings])) {
      const c = byName.get(item) ?? { name: item, dishes: [] };
      c.dishes.push({ id: d.id, name: d.name });
      byName.set(item, c);
    }
  }
  const existing = new Map(sauces.map((s) => [key(s.name), s.id]));
  return [...byName.values()]
    .map((c) => (existing.has(key(c.name)) ? { ...c, existingSauceId: existing.get(key(c.name)) } : c))
    .sort((a, b) => b.dishes.length - a.dishes.length || a.name.localeCompare(b.name, "zh-Hant"));
}

/** 預設版本的內容摘要：先必備再可加，食材在前 */
export function versionSummary(v: SauceVersion, max = 6): string {
  const items = [...v.ingredients, ...v.seasonings, ...v.optional_ingredients, ...v.optional_seasonings];
  if (items.length === 0) return "還沒有內容";
  return items.length > max ? `${items.slice(0, max).join("、")}…` : items.join("、");
}

/** 醬料分頁：家裡所有醬料（含版本、不重複的使用菜數）、依類別的分組，以及菜裡可以升級成醬料的調料 */
export async function listSauceLibrary(
  supabase: Client,
  householdId: string,
): Promise<{ groups: LibraryGroup[]; sauces: Sauce[]; candidates: SeasoningCandidate[] }> {
  const [{ data: sauceRows, error }, { data: useRows }, { data: dishRows }] = await Promise.all([
    supabase
      .from("sauces")
      .select(
        "id, name, default_version_id, sauce_versions!sauce_versions_sauce_id_fkey(id, label, ingredients, optional_ingredients, seasonings, optional_seasonings, notes, created_at)",
      )
      .eq("household_id", householdId),
    supabase
      .from("dish_sauces")
      .select("sauce_id, item_name, dishes!inner(id, name, household_id)")
      .eq("dishes.household_id", householdId)
      .is("dishes.deleted_at", null),
    supabase
      .from("dishes")
      .select("id, name, seasonings, optional_seasonings")
      .eq("household_id", householdId)
      .is("deleted_at", null),
  ]);
  if (error) throw error;
  const uses: SauceUse[] = (useRows ?? []).map((r) => ({ sauceId: r.sauce_id, itemName: r.item_name, dish: { id: r.dishes.id, name: r.dishes.name } }));
  const usage = new Map<string, Set<string>>();
  for (const u of uses) usage.set(u.sauceId, (usage.get(u.sauceId) ?? new Set()).add(u.dish.id));
  const sauces: Sauce[] = (sauceRows ?? []).map((s) => ({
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
    usage: usage.get(s.id)?.size ?? 0,
  }));
  return { groups: groupSauceLibrary(sauces, uses), sauces, candidates: seasoningCandidates(dishRows ?? [], sauces) };
}
