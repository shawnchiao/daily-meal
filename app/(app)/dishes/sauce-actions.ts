"use server";

import { refresh } from "next/cache";
import { getSession } from "@/lib/auth/session";
import { parseVersionInput, sauceNameSchema, versionLabelSchema, type VersionInput } from "@/lib/sauces/schema";
import { createHouseholdSauce, createSauceForDish, type CreateSauceResult } from "@/lib/sauces/create";
import { generateSauceLists } from "@/lib/ai/sauce";

type Result<T = object> = ({ ok: true } & T) | { ok: false; error: string };
type DbError = { code?: string; message?: string } | null;

/** 把資料庫錯誤轉成給使用者看的訊息；成功時回傳 null */
function failure(error: DbError, duplicate = "名稱重複"): Result | null {
  if (!error) return null;
  const msg = error.message ?? "";
  if (error.code === "23505" || msg.includes("sauce_exists")) return { ok: false, error: duplicate };
  if (msg.includes("default_version")) return { ok: false, error: "預設版本不能刪除，請先把其他版本設為預設" };
  if (msg.includes("item_not_found")) return { ok: false, error: "找不到要取代的調料" };
  return { ok: false, error: "儲存失敗，請稍後再試" };
}

function done(): Result {
  refresh();
  return { ok: true };
}

/** 連結既有醬料（使用預設版本）；replace 為要取代的調料文字，null 表示不取代 */
export async function linkSauce(dishId: string, sauceId: string, replace: string | null, required: boolean): Promise<Result> {
  const { supabase } = await getSession();
  const { error } = await supabase.rpc("link_sauce", { p_dish: dishId, p_sauce: sauceId, p_replace: replace ?? undefined, p_required: required });
  return failure(error, "這道菜已經有這份醬料") ?? done();
}

/** 取消連結，類別名稱放回調料 */
export async function unlinkSauce(dishId: string, sauceId: string): Promise<Result> {
  const { supabase } = await getSession();
  const { error } = await supabase.rpc("unlink_sauce", { p_dish: dishId, p_sauce: sauceId });
  return failure(error) ?? done();
}

export async function setDishSauceVersion(dishId: string, sauceId: string, versionId: string): Promise<Result> {
  const { supabase } = await getSession();
  const { data, error } = await supabase
    .from("dish_sauces")
    .update({ version_id: versionId })
    .eq("dish_id", dishId)
    .eq("sauce_id", sauceId)
    .select("dish_id");
  return failure(error) ?? (data?.length ? done() : { ok: false, error: "儲存失敗，請稍後再試" });
}

export async function setDishSauceRequired(dishId: string, sauceId: string, required: boolean): Promise<Result> {
  const { supabase } = await getSession();
  const { data, error } = await supabase
    .from("dish_sauces")
    .update({ required })
    .eq("dish_id", dishId)
    .eq("sauce_id", sauceId)
    .select("dish_id");
  return failure(error) ?? (data?.length ? done() : { ok: false, error: "儲存失敗，請稍後再試" });
}

/** 換成其他醬料的預設版本；類別與必備或可加不變 */
export async function swapDishSauce(dishId: string, fromSauceId: string, toSauceId: string): Promise<Result> {
  const { supabase } = await getSession();
  const { data: target } = await supabase.from("sauces").select("default_version_id").eq("id", toSauceId).maybeSingle();
  if (!target) return { ok: false, error: "找不到這份醬料" };
  const { data, error } = await supabase
    .from("dish_sauces")
    .update({ sauce_id: toSauceId, version_id: target.default_version_id })
    .eq("dish_id", dishId)
    .eq("sauce_id", fromSauceId)
    .select("dish_id");
  return failure(error, "這道菜已經有這份醬料") ?? (data?.length ? done() : { ok: false, error: "儲存失敗，請稍後再試" });
}

export async function renameSauce(sauceId: string, name: string): Promise<Result> {
  const parsed = sauceNameSchema.safeParse(name);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0].message };
  const { supabase } = await getSession();
  const { error } = await supabase.rpc("rename_sauce", { p_sauce: sauceId, p_name: parsed.data });
  return failure(error, "已經有同名的醬料") ?? done();
}

export async function updateSauceVersion(versionId: string, input: VersionInput): Promise<Result> {
  const parsed = parseVersionInput(input);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0]?.message ?? "資料格式不正確" };
  const { supabase } = await getSession();
  const { data, error } = await supabase.from("sauce_versions").update(parsed.data).eq("id", versionId).select("id");
  return failure(error, "已經有同名的版本") ?? (data?.length ? done() : { ok: false, error: "儲存失敗，請稍後再試" });
}

export async function setDefaultVersion(sauceId: string, versionId: string): Promise<Result> {
  const { supabase } = await getSession();
  const { data, error } = await supabase.from("sauces").update({ default_version_id: versionId }).eq("id", sauceId).select("id");
  return failure(error) ?? (data?.length ? done() : { ok: false, error: "儲存失敗，請稍後再試" });
}

/** 從現有版本複製出新版本，這道菜改連到新版本 */
export async function createSauceVersion(dishId: string, sourceVersionId: string, label: string): Promise<Result<{ id: string }>> {
  const parsed = versionLabelSchema.safeParse(label);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0].message };
  const { supabase } = await getSession();
  const { data, error } = await supabase.rpc("create_sauce_version", { p_dish: dishId, p_source: sourceVersionId, p_label: parsed.data });
  const fail = failure(error, "已經有同名的版本");
  if (fail || !data) return (fail as { ok: false; error: string }) ?? { ok: false, error: "儲存失敗，請稍後再試" };
  refresh();
  return { ok: true, id: data };
}

/** 刪除非預設版本；回傳改用預設版本的菜數 */
export async function deleteSauceVersion(versionId: string): Promise<Result<{ moved: number }>> {
  const { supabase } = await getSession();
  const { data, error } = await supabase.rpc("delete_sauce_version", { p_version: versionId });
  const fail = failure(error);
  if (fail) return fail as { ok: false; error: string };
  refresh();
  return { ok: true, moved: data ?? 0 };
}

export async function deleteSauce(sauceId: string): Promise<Result> {
  const { supabase } = await getSession();
  const { error } = await supabase.rpc("delete_sauce", { p_sauce: sauceId });
  return failure(error) ?? done();
}

/** 新增醬料：AI 產生通用版後建立並連到這道菜；同名時回傳既有醬料的 id */
export async function createSauce(
  dishId: string,
  name: string,
  replace: string | null,
  required: boolean,
): Promise<CreateSauceResult> {
  const parsed = sauceNameSchema.safeParse(name);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0].message };
  const { supabase, householdId } = await getSession();
  const result = await createSauceForDish(
    supabase,
    householdId,
    { dishId, name: parsed.data, replace, required },
    generateSauceLists,
  );
  if (result.ok) refresh();
  return result;
}

/** 新增不連結任何菜的醬料（醬料分頁與編輯頁使用）；同名時回傳既有醬料的 id */
export async function createLibrarySauce(name: string): Promise<CreateSauceResult> {
  const parsed = sauceNameSchema.safeParse(name);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0].message };
  const { supabase, householdId } = await getSession();
  const result = await createHouseholdSauce(supabase, householdId, parsed.data, generateSauceLists);
  if (result.ok) refresh();
  return result;
}

/** 從醬料分頁複製版本：只複製，不改任何菜的連結 */
export async function copySauceVersion(sourceVersionId: string, label: string): Promise<Result<{ id: string }>> {
  const parsed = versionLabelSchema.safeParse(label);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0].message };
  const { supabase } = await getSession();
  const { data, error } = await supabase.rpc("copy_sauce_version", { p_source: sourceVersionId, p_label: parsed.data });
  const fail = failure(error, "已經有同名的版本");
  if (fail || !data) return (fail as { ok: false; error: string }) ?? { ok: false, error: "儲存失敗，請稍後再試" };
  refresh();
  return { ok: true, id: data };
}

/** 把醬料連上所有用到這段調料文字的菜；回傳連上的菜數 */
export async function linkSauceToAll(sauceId: string, item: string): Promise<Result<{ linked: number }>> {
  const { supabase } = await getSession();
  const { data, error } = await supabase.rpc("link_sauce_to_all", { p_sauce: sauceId, p_item: item });
  const fail = failure(error);
  if (fail) return fail as { ok: false; error: string };
  refresh();
  return { ok: true, linked: data ?? 0 };
}

/** 把菜裡的調料升級成醬料：建立（AI 通用版）後連上所有用到這段文字的菜；已有同名醬料時直接連上 */
export async function createSauceFromSeasoning(item: string): Promise<Result<{ linked: number; aiFailed: boolean }>> {
  const parsed = sauceNameSchema.safeParse(item);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0].message };
  const { supabase, householdId } = await getSession();
  const created = await createHouseholdSauce(supabase, householdId, parsed.data, generateSauceLists);
  const sauceId = created.ok ? created.id : created.existingId;
  if (!sauceId) return { ok: false, error: created.ok ? "儲存失敗，請稍後再試" : created.error };
  const { data, error } = await supabase.rpc("link_sauce_to_all", { p_sauce: sauceId, p_item: item });
  refresh();
  if (error) return { ok: false, error: "醬料已建立，但連結失敗，可以再按一次「全部連上」" };
  return { ok: true, linked: data ?? 0, aiFailed: created.ok && created.aiFailed };
}
