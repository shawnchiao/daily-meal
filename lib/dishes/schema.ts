import { z } from "zod";
import { PORTIONS, RATINGS } from "./meta";

const tag = z.string().trim().min(1).max(40);
const portion = z
  .number()
  .refine((n) => (PORTIONS as readonly number[]).includes(n), "份量只能是無、半份或一份");

export const nutritionSchema = z.object({
  kcal: z.number().nonnegative().max(5000),
  protein: z.number().nonnegative().max(500),
  carbs: z.number().nonnegative().max(500),
  fat: z.number().nonnegative().max(500),
});

export const dishInputSchema = z.object({
  name: z.string().trim().min(1, "請輸入菜名").max(60),
  protein: portion.default(0),
  veg: portion.default(0),
  is_staple: z.boolean().default(false),
  is_soup: z.boolean().default(false),
  is_quick: z.boolean().default(false),
  methods: z.array(tag).max(10).default([]),
  ingredients: z.array(tag).max(40).default([]),
  optional_ingredients: z.array(tag).max(40).default([]),
  seasonings: z.array(tag).max(40).default([]),
  rating: z.enum(RATINGS).default("unrated"),
  nutrition: nutritionSchema.nullable().default(null),
});

export type DishInput = z.infer<typeof dishInputSchema>;

/** 去除空白與重複，保留原本順序 */
export function uniqueTags(values: string[]): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const raw of values) {
    const v = raw.trim();
    if (v && !seen.has(v)) {
      seen.add(v);
      out.push(v);
    }
  }
  return out;
}

/** 整理必備食材、可加食材與調料：各自去重，同名依 必備 > 可加 > 調料 只保留一處 */
export function splitDishItems(required: string[], optional: string[], seasonings: string[] = []) {
  const ingredients = uniqueTags(required);
  const seen = new Set(ingredients);
  const optional_ingredients = uniqueTags(optional).filter((i) => !seen.has(i));
  for (const i of optional_ingredients) seen.add(i);
  return { ingredients, optional_ingredients, seasonings: uniqueTags(seasonings).filter((i) => !seen.has(i)) };
}

/** 輸入資料正規化後驗證 */
export function parseDishInput(input: DishInput) {
  return dishInputSchema.safeParse({
    ...input,
    methods: uniqueTags(input.methods ?? []),
    ...splitDishItems(input.ingredients ?? [], input.optional_ingredients ?? [], input.seasonings ?? []),
  });
}
