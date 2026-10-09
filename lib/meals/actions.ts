"use server";

import { refresh } from "next/cache";
import { z } from "zod";
import { getSession } from "@/lib/auth/session";
import { RATINGS } from "@/lib/dishes/meta";

type Result<T = object> = ({ ok: true } & T) | { ok: false; error: string };

const dateSchema = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);

/** 找到（或建立）某天的紀錄並設定類型，回傳 meal id */
async function upsertMeal(date: string, kind: "cooked" | "eat_out", eatOutNote: string | null) {
  const { supabase, householdId } = await getSession();
  const { data, error } = await supabase
    .from("meals")
    .upsert(
      { household_id: householdId, date, kind, eat_out_note: eatOutNote },
      { onConflict: "household_id,date" },
    )
    .select("id")
    .single();
  if (error || !data) throw new Error(error?.message ?? "upsert failed");
  return data.id;
}

export async function saveMeal(input: { date: string; dishIds: string[] }): Promise<Result<{ id: string }>> {
  if (!dateSchema.safeParse(input.date).success) return { ok: false, error: "日期不正確" };
  const dishIds = [...new Set(input.dishIds)];
  if (dishIds.length === 0) return { ok: false, error: "請至少選一道菜" };

  const { supabase } = await getSession();
  const { data: dishes } = await supabase.from("dishes").select("id, name").in("id", dishIds);
  if (!dishes || dishes.length !== dishIds.length) return { ok: false, error: "找不到選擇的菜" };

  try {
    const mealId = await upsertMeal(input.date, "cooked", null);
    // 保留仍在清單中的菜（連同評分與備註），移除不在的，加入新的
    const { data: current } = await supabase.from("meal_dishes").select("id, dish_id").eq("meal_id", mealId);
    const keep = new Set((current ?? []).map((c) => c.dish_id));
    const toRemove = (current ?? []).filter((c) => !c.dish_id || !dishIds.includes(c.dish_id)).map((c) => c.id);
    if (toRemove.length) await supabase.from("meal_dishes").delete().in("id", toRemove);
    const toAdd = dishes.filter((d) => !keep.has(d.id));
    if (toAdd.length) {
      const { error } = await supabase
        .from("meal_dishes")
        .insert(toAdd.map((d) => ({ meal_id: mealId, dish_id: d.id, dish_name_snapshot: d.name })));
      if (error) throw error;
    }
    refresh();
    return { ok: true, id: mealId };
  } catch (error) {
    console.error("[saveMeal]", error);
    return { ok: false, error: "儲存失敗，請稍後再試" };
  }
}

export async function logEatOut(input: { date: string; note?: string }): Promise<Result> {
  if (!dateSchema.safeParse(input.date).success) return { ok: false, error: "日期不正確" };
  const { supabase } = await getSession();
  try {
    const mealId = await upsertMeal(input.date, "eat_out", input.note?.trim().slice(0, 100) || null);
    await supabase.from("meal_dishes").delete().eq("meal_id", mealId);
    refresh();
    return { ok: true };
  } catch (error) {
    console.error("[logEatOut]", error);
    return { ok: false, error: "儲存失敗，請稍後再試" };
  }
}

export async function deleteMeal(id: string): Promise<Result> {
  const { supabase } = await getSession();
  const { data, error } = await supabase.from("meals").delete().eq("id", id).select("id");
  if (error || !data?.length) return { ok: false, error: "刪除失敗，請稍後再試" };
  refresh();
  return { ok: true };
}

const rateSchema = z.object({
  mealDishId: z.string().uuid(),
  rating: z.enum(RATINGS).exclude(["unrated"]),
});

/** 為這一餐的某道菜評分，同時更新菜的評分 */
export async function rateMealDish(input: { mealDishId: string; rating: string }): Promise<Result> {
  const parsed = rateSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: "評分不正確" };
  const { supabase } = await getSession();
  const { data, error } = await supabase
    .from("meal_dishes")
    .update({ rating: parsed.data.rating })
    .eq("id", parsed.data.mealDishId)
    .select("dish_id")
    .single();
  if (error || !data) return { ok: false, error: "評分失敗，請稍後再試" };
  if (data.dish_id) {
    await supabase.from("dishes").update({ rating: parsed.data.rating }).eq("id", data.dish_id);
  }
  refresh();
  return { ok: true };
}

export async function setMealDishNote(input: { mealDishId: string; note: string }): Promise<Result> {
  const { supabase } = await getSession();
  const note = input.note.trim().slice(0, 200) || null;
  const { data, error } = await supabase
    .from("meal_dishes")
    .update({ note })
    .eq("id", input.mealDishId)
    .select("id");
  if (error || !data?.length) return { ok: false, error: "儲存備註失敗" };
  refresh();
  return { ok: true };
}

export async function dismissRatingPrompt(mealId: string): Promise<Result> {
  const { supabase } = await getSession();
  const { data, error } = await supabase
    .from("meals")
    .update({ rating_prompt_dismissed: true })
    .eq("id", mealId)
    .select("id");
  if (error || !data?.length) return { ok: false, error: "操作失敗" };
  refresh();
  return { ok: true };
}
