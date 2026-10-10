import { splitDishItems } from "@/lib/dishes/schema";

/** 決策模型（Jev）把補齊出來的每一項分到哪一類 */
export const ITEM_KINDS = ["required", "optional", "seasoning", "omit"] as const;
export type ItemKind = (typeof ITEM_KINDS)[number];

/** 低於這個信心時沿用文字模型的分類 */
export const CLASSIFY_THRESHOLD = 0.6;

/** 四個選項的判斷標準（與 enrich-prompt 的分界規則一致） */
export const ITEM_CRITERIA: Record<ItemKind, string> = {
  required:
    "必備食材：少了就不是這道菜的食材。辛香料、油、醬只有在它是這道菜的主角時才算：出現在菜名裡、或是這道菜的主體（例如蔥爆牛肉的蔥、麻油雞的麻油、蔥油拌麵的蔥油、莎莎醬炒飯的莎莎醬、涼拌沙拉的沙拉醬、豚汁的味噌）",
  optional: "可加食材：可有可無的食材（肉、菜、蛋、菇、豆製品、配料）",
  seasoning:
    "調料：調味料與醬料（醬油、糖、米酒、醋、八角、五香粉等）、蔥薑蒜辣椒等辛香料、香油麻油辣油等提味的油，不是這道菜的主角",
  omit: "不列：水、高湯、用來煎炒炸的一般食用油",
};

type DishItems = { ingredients: string[]; optional_ingredients: string[]; seasonings: string[] };

export type ChoiceAnswer = { choice?: unknown; confidence?: unknown };

/** 依序列出三個清單的所有項目（題目編號與這個順序對應） */
export function listItems(d: DishItems): string[] {
  return [...d.ingredients, ...d.optional_ingredients, ...d.seasonings];
}

/** 組成決策請求的 state 與 questions：每個項目一題 Choice */
export function classifyRequest(dish: string, d: DishItems) {
  const items = listItems(d);
  return {
    state: { dish, items: items.join("、") },
    questions: Object.fromEntries(
      items.map((item, i) => [
        `item_${i}`,
        { type: "choice", instructions: `「${item}」在「${dish}」這道台灣家常菜裡屬於哪一類？`, criteria: ITEM_CRITERIA },
      ]),
    ),
  };
}

function kindOf(d: DishItems, item: string): ItemKind {
  if (d.ingredients.includes(item)) return "required";
  if (d.optional_ingredients.includes(item)) return "optional";
  return "seasoning";
}

/**
 * 依決策結果重新分配：信心達門檻的採用決策模型的分類（omit 直接移除），
 * 否則（含缺答案、答案無效）沿用文字模型原本的分類。
 */
export function applyClassification<T extends DishItems>(d: T, answers: Record<string, ChoiceAnswer | undefined>): T {
  const out: Record<ItemKind, string[]> = { required: [], optional: [], seasoning: [], omit: [] };
  listItems(d).forEach((item, i) => {
    const a = answers[`item_${i}`];
    const confident =
      typeof a?.confidence === "number" &&
      a.confidence >= CLASSIFY_THRESHOLD &&
      (ITEM_KINDS as readonly unknown[]).includes(a.choice);
    out[confident ? (a!.choice as ItemKind) : kindOf(d, item)].push(item);
  });
  return { ...d, ...splitDishItems(out.required, out.optional, out.seasoning) };
}
