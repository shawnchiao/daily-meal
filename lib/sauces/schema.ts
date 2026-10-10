import { z } from "zod";
import { splitDishItems, uniqueTags } from "@/lib/dishes/schema";

/** AI 建立第一個版本時使用的名稱；顯示時省略 */
export const GENERIC_VERSION = "通用版";

const tag = z.string().trim().min(1).max(40);
const list = z.array(tag).max(40).default([]);

export const sauceNameSchema = z.string().trim().min(1, "請輸入醬料名稱").max(40, "醬料名稱最多 40 字");
export const versionLabelSchema = z.string().trim().min(1, "請輸入版本名稱").max(40, "版本名稱最多 40 字");

export const versionInputSchema = z.object({
  label: versionLabelSchema,
  ingredients: list,
  optional_ingredients: list,
  seasonings: list,
  optional_seasonings: list,
  notes: z
    .string()
    .trim()
    .max(500, "備註最多 500 字")
    .nullable()
    .default(null)
    .transform((v) => v || null),
});

export type VersionInput = z.input<typeof versionInputSchema>;

/** 版本內容正規化後驗證：四個清單去重，同名只留一處 */
export function parseVersionInput(input: VersionInput) {
  return versionInputSchema.safeParse({
    ...input,
    ...splitDishItems(
      uniqueTags(input.ingredients ?? []),
      uniqueTags(input.optional_ingredients ?? []),
      uniqueTags(input.seasonings ?? []),
      uniqueTags(input.optional_seasonings ?? []),
    ),
  });
}

/**
 * 醬料在菜的調料中的顯示名稱：「類別 → 醬料 · 版本」。
 * 類別與醬料同名時省略「類別 →」，通用版省略「· 版本」。
 */
export function sauceLabel(itemName: string, sauceName: string, versionLabel: string) {
  const head = itemName === sauceName ? sauceName : `${itemName} → ${sauceName}`;
  return versionLabel === GENERIC_VERSION ? head : `${head} · ${versionLabel}`;
}
