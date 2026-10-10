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
  optional_seasonings: z.array(tag).max(40).default([]),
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

/**
 * 整理食材與調料的四個清單：各自去重，同名只保留一處，
 * 優先順序為 必備食材 > 可加食材 > 必備調料 > 可加調料
 */
export function splitDishItems(
  required: string[],
  optional: string[],
  seasonings: string[] = [],
  optionalSeasonings: string[] = [],
) {
  const seen = new Set<string>();
  const take = (values: string[]) => {
    const out = uniqueTags(values).filter((v) => !seen.has(v));
    for (const v of out) seen.add(v);
    return out;
  };
  return {
    ingredients: take(required),
    optional_ingredients: take(optional),
    seasonings: take(seasonings),
    optional_seasonings: take(optionalSeasonings),
  };
}

/** 輸入資料正規化後驗證 */
export function parseDishInput(input: DishInput) {
  return dishInputSchema.safeParse({
    ...input,
    methods: uniqueTags(input.methods ?? []),
    ...splitDishItems(
      input.ingredients ?? [],
      input.optional_ingredients ?? [],
      input.seasonings ?? [],
      input.optional_seasonings ?? [],
    ),
  });
}
