import { z } from "zod";
import { CATEGORIES, RATINGS } from "./meta";

const tag = z.string().trim().min(1).max(40);

export const nutritionSchema = z.object({
  kcal: z.number().nonnegative().max(5000),
  protein: z.number().nonnegative().max(500),
  carbs: z.number().nonnegative().max(500),
  fat: z.number().nonnegative().max(500),
});

export const dishInputSchema = z.object({
  name: z.string().trim().min(1, "請輸入菜名").max(60),
  category: z.enum(CATEGORIES).default("other"),
  methods: z.array(tag).max(10).default([]),
  ingredients: z.array(tag).max(40).default([]),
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
