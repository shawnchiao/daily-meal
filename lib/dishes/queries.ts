import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/supabase/database.types";
import type { DishRow } from "@/lib/supabase/types";
import { DEFAULT_METHODS } from "./meta";

type Client = SupabaseClient<Database>;

/** pending 超過這個時間就視為失敗 */
export const IMAGE_PENDING_TIMEOUT_MS = 5 * 60 * 1000;
const SIGNED_URL_TTL = 60 * 60;

export type ImageState = "none" | "pending" | "ready" | "failed";

export type Dish = DishRow & {
  lastEaten: string | null;
  imageUrl: string | null;
  imageState: ImageState;
};

export function effectiveImageState(dish: DishRow, now = Date.now()): ImageState {
  if (dish.image_status === "pending" && dish.image_requested_at) {
    const age = now - Date.parse(dish.image_requested_at);
    if (age > IMAGE_PENDING_TIMEOUT_MS) return "failed";
  }
  return dish.image_status as ImageState;
}

async function signImages(supabase: Client, paths: string[]) {
  const map = new Map<string, string>();
  if (paths.length === 0) return map;
  const { data } = await supabase.storage.from("dish-images").createSignedUrls(paths, SIGNED_URL_TTL);
  for (const item of data ?? []) {
    if (item.path && item.signedUrl) map.set(item.path, item.signedUrl);
  }
  return map;
}

async function decorate(supabase: Client, rows: DishRow[]): Promise<Dish[]> {
  const ids = rows.map((d) => d.id);
  const [{ data: eaten }, urls] = await Promise.all([
    ids.length
      ? supabase.from("dish_last_eaten").select("dish_id, last_eaten").in("dish_id", ids)
      : Promise.resolve({ data: [] as { dish_id: string | null; last_eaten: string | null }[] }),
    signImages(
      supabase,
      rows.map((d) => d.image_path).filter((p): p is string => Boolean(p)),
    ),
  ]);
  const lastEaten = new Map((eaten ?? []).map((e) => [e.dish_id, e.last_eaten]));
  const now = Date.now();
  return rows.map((d) => ({
    ...d,
    lastEaten: lastEaten.get(d.id) ?? null,
    imageUrl: d.image_path ? (urls.get(d.image_path) ?? null) : null,
    imageState: effectiveImageState(d, now),
  }));
}

export async function listDishes(supabase: Client, householdId: string): Promise<Dish[]> {
  const { data, error } = await supabase
    .from("dishes")
    .select("*")
    .eq("household_id", householdId)
    .is("deleted_at", null)
    .order("created_at", { ascending: false });
  if (error) throw error;
  return decorate(supabase, data ?? []);
}

export async function getDish(supabase: Client, id: string): Promise<Dish | null> {
  const { data } = await supabase
    .from("dishes")
    .select("*")
    .eq("id", id)
    .is("deleted_at", null)
    .maybeSingle();
  if (!data) return null;
  const [dish] = await decorate(supabase, [data]);
  return dish;
}

export type DishHistoryEntry = { date: string; note: string | null; rating: string | null };

export async function getDishHistory(supabase: Client, dishId: string): Promise<DishHistoryEntry[]> {
  const { data } = await supabase
    .from("meal_dishes")
    .select("note, rating, meals!inner(date, kind)")
    .eq("dish_id", dishId)
    .eq("meals.kind", "cooked");
  return (data ?? [])
    .map((row) => ({ date: row.meals.date, note: row.note, rating: row.rating }))
    .sort((a, b) => b.date.localeCompare(a.date));
}

/** 預設烹飪方式加上家庭的自訂方式 */
export async function listMethods(supabase: Client, householdId: string): Promise<string[]> {
  const { data } = await supabase
    .from("custom_methods")
    .select("name")
    .eq("household_id", householdId)
    .order("name");
  const custom = (data ?? []).map((m) => m.name).filter((m) => !(DEFAULT_METHODS as readonly string[]).includes(m));
  return [...DEFAULT_METHODS, ...custom];
}
