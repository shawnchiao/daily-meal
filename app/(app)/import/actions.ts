"use server";

import { refresh } from "next/cache";
import { getSession } from "@/lib/auth/session";
import { mapLimit } from "@/lib/async";
import { enrichDish } from "@/lib/ai/enrich";
import { scheduleDishImages } from "@/lib/ai/dish-image";
import { listMethods } from "@/lib/dishes/queries";
import { DEFAULT_METHODS } from "@/lib/dishes/meta";
import { parseDishInput, type DishInput } from "@/lib/dishes/schema";
import { splitDishNames } from "@/lib/import/split";

const ENRICH_CONCURRENCY = 8;

export type ImportItem = DishInput & { exists: boolean; enrichFailed: boolean };

export async function prepareImport(
  text: string,
): Promise<{ ok: true; items: ImportItem[]; truncated: number } | { ok: false; error: string }> {
  const { names, truncated } = splitDishNames(text);
  if (names.length === 0) return { ok: false, error: "請貼上至少一道菜名" };

  const { supabase, householdId } = await getSession();
  const [methods, { data: existing }] = await Promise.all([
    listMethods(supabase, householdId),
    supabase.from("dishes").select("name").eq("household_id", householdId).is("deleted_at", null),
  ]);
  const existingNames = new Set((existing ?? []).map((d) => d.name));

  const items = await mapLimit(names, ENRICH_CONCURRENCY, async (name): Promise<ImportItem> => {
    try {
      const e = await enrichDish(name, methods);
      return { ...e, name, rating: "unrated", exists: existingNames.has(name), enrichFailed: false };
    } catch (error) {
      console.error(`[import] enrich "${name}" failed:`, error);
      return {
        name,
        protein: 0,
        veg: 0,
        is_staple: false,
        is_soup: false,
        is_quick: false,
        methods: [],
        ingredients: [],
        optional_ingredients: [],
        seasonings: [],
        optional_seasonings: [],
        nutrition: null,
        rating: "unrated",
        exists: existingNames.has(name),
        enrichFailed: true,
      };
    }
  });
  return { ok: true, items, truncated };
}

export async function saveImport(
  items: DishInput[],
): Promise<{ ok: true; count: number } | { ok: false; error: string }> {
  const parsed = items.map((item) => parseDishInput(item));
  if (parsed.length === 0) return { ok: false, error: "沒有要儲存的菜" };
  const invalid = parsed.findIndex((p) => !p.success);
  if (invalid >= 0) return { ok: false, error: `第 ${invalid + 1} 道的資料不正確` };

  const { supabase, householdId } = await getSession();
  const now = new Date().toISOString();
  const rows = parsed.map((p) => ({
    ...p.data!,
    household_id: householdId,
    image_status: "pending",
    image_requested_at: now,
  }));
  const { data, error } = await supabase.from("dishes").insert(rows).select("id");
  if (error || !data) return { ok: false, error: "儲存失敗，請稍後再試" };

  const custom = [...new Set(rows.flatMap((r) => r.methods))].filter(
    (m) => !(DEFAULT_METHODS as readonly string[]).includes(m),
  );
  if (custom.length) {
    await supabase
      .from("custom_methods")
      .upsert(custom.map((name) => ({ household_id: householdId, name })), { ignoreDuplicates: true });
  }

  scheduleDishImages(data.map((d) => d.id));
  refresh();
  return { ok: true, count: data.length };
}
