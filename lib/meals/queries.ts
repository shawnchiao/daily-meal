import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/supabase/database.types";
import { addDays } from "@/lib/dates";

type Client = SupabaseClient<Database>;

export type MealDish = {
  id: string;
  dishId: string | null;
  name: string;
  rating: string | null;
  note: string | null;
};

export type Meal = {
  id: string;
  date: string;
  kind: "cooked" | "eat_out";
  eatOutNote: string | null;
  ratingPromptDismissed: boolean;
  dishes: MealDish[];
};

const MEAL_SELECT =
  "id, date, kind, eat_out_note, rating_prompt_dismissed, meal_dishes(id, dish_id, dish_name_snapshot, rating, note, dishes(name))";

type MealRow = {
  id: string;
  date: string;
  kind: string;
  eat_out_note: string | null;
  rating_prompt_dismissed: boolean;
  meal_dishes: {
    id: string;
    dish_id: string | null;
    dish_name_snapshot: string;
    rating: string | null;
    note: string | null;
    dishes: { name: string } | null;
  }[];
};

function toMeal(row: MealRow): Meal {
  return {
    id: row.id,
    date: row.date,
    kind: row.kind as Meal["kind"],
    eatOutNote: row.eat_out_note,
    ratingPromptDismissed: row.rating_prompt_dismissed,
    dishes: row.meal_dishes.map((md) => ({
      id: md.id,
      dishId: md.dish_id,
      // 菜被改名時顯示目前名稱；被刪除時顯示當時的名稱
      name: md.dishes?.name ?? md.dish_name_snapshot,
      rating: md.rating,
      note: md.note,
    })),
  };
}

export async function getMealByDate(supabase: Client, householdId: string, date: string) {
  const { data } = await supabase
    .from("meals")
    .select(MEAL_SELECT)
    .eq("household_id", householdId)
    .eq("date", date)
    .maybeSingle();
  return data ? toMeal(data as unknown as MealRow) : null;
}

export async function listMeals(supabase: Client, householdId: string, limit = 60): Promise<Meal[]> {
  const { data } = await supabase
    .from("meals")
    .select(MEAL_SELECT)
    .eq("household_id", householdId)
    .order("date", { ascending: false })
    .limit(limit);
  return ((data ?? []) as unknown as MealRow[]).map(toMeal);
}

/** 昨天自己煮、還沒評分也沒略過的那一餐 */
export async function getPendingRatingMeal(supabase: Client, householdId: string, today: string) {
  const meal = await getMealByDate(supabase, householdId, addDays(today, -1));
  if (!meal || meal.kind !== "cooked" || meal.ratingPromptDismissed) return null;
  const unrated = meal.dishes.filter((d) => d.dishId && !d.rating);
  return unrated.length ? { ...meal, dishes: unrated } : null;
}
