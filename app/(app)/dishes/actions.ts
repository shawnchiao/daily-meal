"use server";

import { refresh } from "next/cache";
import { getSession } from "@/lib/auth/session";
import { DEFAULT_METHODS, isRating, type Rating } from "@/lib/dishes/meta";
import { parseDishInput, type DishInput } from "@/lib/dishes/schema";
import { listMethods } from "@/lib/dishes/queries";
import { enrichDish } from "@/lib/ai/enrich";
import type { Enrichment } from "@/lib/ai/enrich-parse";
import { scheduleDishImages } from "@/lib/ai/dish-image";

type Result<T = object> = ({ ok: true } & T) | { ok: false; error: string };

async function saveCustomMethods(householdId: string, methods: string[]) {
  const { supabase } = await getSession();
  const custom = methods.filter((m) => !(DEFAULT_METHODS as readonly string[]).includes(m));
  if (custom.length === 0) return;
  await supabase
    .from("custom_methods")
    .upsert(custom.map((name) => ({ household_id: householdId, name })), { ignoreDuplicates: true });
}

function parseInput(input: DishInput): { ok: true; data: DishInput } | { ok: false; error: string } {
  const parsed = parseDishInput(input);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0]?.message ?? "資料格式不正確" };
  return { ok: true, data: parsed.data };
}

export async function createDish(
  input: DishInput,
  options: { withPhoto?: boolean } = {},
): Promise<Result<{ id: string }>> {
  const parsed = parseInput(input);
  if (!parsed.ok) return parsed;
  const { supabase, householdId } = await getSession();

  const { data, error } = await supabase
    .from("dishes")
    .insert({
      ...parsed.data,
      household_id: householdId,
      image_status: options.withPhoto ? "none" : "pending",
      image_requested_at: options.withPhoto ? null : new Date().toISOString(),
    })
    .select("id")
    .single();
  if (error || !data) return { ok: false, error: "儲存失敗，請稍後再試" };

  await saveCustomMethods(householdId, parsed.data.methods);
  if (!options.withPhoto) scheduleDishImages([data.id]);
  refresh();
  return { ok: true, id: data.id };
}

type SauceLinkInput = { sauceId: string; replace: string | null; required: boolean };

export async function updateDish(
  id: string,
  input: DishInput,
  options: { clearSauces?: boolean; links?: SauceLinkInput[] } = {},
): Promise<Result> {
  const parsed = parseInput(input);
  if (!parsed.ok) return parsed;
  const { supabase, householdId } = await getSession();
  const { data, error } = await supabase
    .from("dishes")
    .update(parsed.data)
    .eq("id", id)
    .is("deleted_at", null)
    .select("id");
  if (error || !data?.length) return { ok: false, error: "儲存失敗，請稍後再試" };
  await saveCustomMethods(householdId, parsed.data.methods);
  // AI 重新判斷後儲存：當成全新的菜，移除所有醬料連結（不還原文字，醬料本身保留）
  if (options.clearSauces) {
    const { error: unlinkError } = await supabase.from("dish_sauces").delete().eq("dish_id", id);
    if (unlinkError) return { ok: false, error: "醬料連結移除失敗，請再儲存一次" };
  }
  // 編輯頁加入的醬料：在菜更新後才連結，由 link_sauce 移除被取代的調料文字
  for (const link of options.links ?? []) {
    const { error: linkError } = await supabase.rpc("link_sauce", {
      p_dish: id,
      p_sauce: link.sauceId,
      p_replace: link.replace ?? undefined,
      p_required: link.required,
    });
    // 重新儲存時已連結的會撞到主鍵，視為成功
    if (linkError && linkError.code !== "23505") return { ok: false, error: "醬料連結失敗，請再儲存一次" };
  }
  refresh();
  return { ok: true };
}

export async function deleteDish(id: string): Promise<Result> {
  const { supabase } = await getSession();
  const { data, error } = await supabase
    .from("dishes")
    .update({ deleted_at: new Date().toISOString() })
    .eq("id", id)
    .select("id");
  if (error || !data?.length) return { ok: false, error: "刪除失敗，請稍後再試" };
  refresh();
  return { ok: true };
}

export async function setDishRating(id: string, rating: Rating): Promise<Result> {
  if (!isRating(rating)) return { ok: false, error: "評分不正確" };
  const { supabase } = await getSession();
  const { data, error } = await supabase.from("dishes").update({ rating }).eq("id", id).select("id");
  if (error || !data?.length) return { ok: false, error: "更新失敗，請稍後再試" };
  refresh();
  return { ok: true };
}

/** 照片已由瀏覽器上傳到 Storage 後，把它設為這道菜的圖片 */
export async function setDishPhoto(id: string, path: string): Promise<Result> {
  const { supabase, householdId } = await getSession();
  if (!path.startsWith(`${householdId}/`)) return { ok: false, error: "圖片路徑不正確" };
  const { data: dish } = await supabase.from("dishes").select("image_path").eq("id", id).maybeSingle();
  if (!dish) return { ok: false, error: "找不到這道菜" };

  const { error } = await supabase
    .from("dishes")
    .update({ image_path: path, image_source: "photo", image_status: "ready" })
    .eq("id", id);
  if (error) return { ok: false, error: "儲存照片失敗" };
  if (dish.image_path && dish.image_path !== path) {
    await supabase.storage.from("dish-images").remove([dish.image_path]);
  }
  refresh();
  return { ok: true };
}

export async function regenerateDishImage(id: string): Promise<Result> {
  const { supabase } = await getSession();
  // 透過 RLS 確認這道菜屬於使用者的家庭；已上傳照片的菜不重新生成
  const { data, error } = await supabase
    .from("dishes")
    .update({ image_status: "pending", image_requested_at: new Date().toISOString() })
    .eq("id", id)
    .or("image_source.is.null,image_source.eq.ai")
    .select("id");
  if (error || !data?.length) return { ok: false, error: "無法重新生成圖片" };
  scheduleDishImages([id]);
  refresh();
  return { ok: true };
}

export async function enrichDishInput(input: string): Promise<Result<{ enrichment: Enrichment }>> {
  const text = input.trim();
  if (!text) return { ok: false, error: "請先輸入菜名或食譜文字" };
  const { supabase, householdId } = await getSession();
  try {
    const methods = await listMethods(supabase, householdId);
    const enrichment = await enrichDish(text, methods);
    return { ok: true, enrichment };
  } catch (error) {
    console.error("[enrich] failed:", error);
    return { ok: false, error: "自動補齊失敗" };
  }
}

/** 給前端輪詢：回傳 pending 的菜是否已有結果 */
export async function refreshIfImagesSettled(ids: string[]): Promise<{ settled: boolean }> {
  if (ids.length === 0) return { settled: true };
  const { supabase } = await getSession();
  const { data } = await supabase.from("dishes").select("id").in("id", ids).eq("image_status", "pending");
  return { settled: (data?.length ?? 0) === 0 };
}
