import { splitDishItems } from "@/lib/dishes/schema";
import type { Enrichment, EnrichmentDraft } from "./enrich-parse";

/** 決策模型（Jev）判斷每一項的種類 */
export const ITEM_KINDS = ["ingredient", "seasoning", "omit"] as const;
export type ItemKind = (typeof ITEM_KINDS)[number];

/** 種類的判斷標準 */
export const KIND_CRITERIA: Record<ItemKind, string> = {
  ingredient:
    "食材：吃進去、份量是主體的東西（肉、魚、蛋、豆腐、蔬菜、菇、飯麵、配料）；辛香料被當成蔬菜吃時也算（例如蔥爆牛肉的蔥、蒜苗炒臘肉的蒜苗）",
  seasoning:
    "調料：用來調味的東西，包括調味料與醬料（醬油、糖、米酒、醋、八角、五香粉、沙拉醬、莎莎醬、味噌等）、蔥薑蒜辣椒等辛香料、香油麻油辣油等有味道的油",
  omit: "不列：水、高湯、用來煎炒炸的一般食用油",
};

export type DecisionAnswer = { choice?: unknown };

export class ClassifyError extends Error {}

/** 依序列出草稿的所有項目（題目編號與這個順序對應） */
export function draftItems(d: Pick<EnrichmentDraft, "required_items" | "optional_items">): string[] {
  return [...d.required_items, ...d.optional_items];
}

/** 組成決策請求的 state 與 questions：每個項目一題種類（Choice） */
export function classifyRequest(d: Pick<EnrichmentDraft, "name" | "required_items" | "optional_items">) {
  const items = draftItems(d);
  return {
    state: { dish: d.name, items: items.join("、") },
    questions: Object.fromEntries(
      items.map((item, i) => [
        `kind_${i}`,
        {
          type: "choice",
          instructions: `「${item}」在「${d.name}」這道台灣家常菜裡是食材還是調料？`,
          criteria: KIND_CRITERIA,
        },
      ]),
    ),
  };
}

/**
 * 合併成最終的四個清單：必要性來自文字模型、種類來自決策模型（取機率最高的選項），omit 移除。
 * 任何一題缺答案或答案無效時丟出 ClassifyError。
 */
export function applyKinds(draft: EnrichmentDraft, answers: Record<string, DecisionAnswer | undefined>): Enrichment {
  const { required_items, optional_items, ...rest } = draft;
  const lists = { ingredient: { true: [] as string[], false: [] as string[] }, seasoning: { true: [] as string[], false: [] as string[] } };
  const required = new Set(required_items);
  [...required_items, ...optional_items].forEach((item, i) => {
    const choice = answers[`kind_${i}`]?.choice;
    if (!(ITEM_KINDS as readonly unknown[]).includes(choice)) throw new ClassifyError(`決策模型沒有回答「${item}」的種類`);
    if (choice === "omit") return;
    lists[choice as Exclude<ItemKind, "omit">][`${required.has(item)}`].push(item);
  });
  return {
    ...rest,
    ...splitDishItems(lists.ingredient.true, lists.ingredient.false, lists.seasoning.true, lists.seasoning.false),
  };
}
