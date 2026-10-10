import { splitDishItems } from "@/lib/dishes/schema";

/** 決策模型（Jev）判斷每一項的種類 */
export const ITEM_KINDS = ["ingredient", "seasoning", "omit"] as const;
export type ItemKind = (typeof ITEM_KINDS)[number];

/** 種類的信心低於這個值時沿用文字模型的分類 */
export const KIND_THRESHOLD = 0.6;
/** 必備的機率高於這個值為必備、低於 1 - 這個值為可加，中間沿用文字模型的判斷 */
export const REQUIRED_THRESHOLD = 0.65;

/** 種類的判斷標準（與 enrich-prompt 的分界規則一致） */
export const KIND_CRITERIA: Record<ItemKind, string> = {
  ingredient: "食材：吃進去、份量是主體的東西（肉、魚、蛋、豆腐、蔬菜、菇、飯麵、配料）；辛香料被當成蔬菜吃時也算（例如蔥爆牛肉的蔥、蒜苗炒臘肉的蒜苗）",
  seasoning:
    "調料：用來調味的東西，包括調味料與醬料（醬油、糖、米酒、醋、八角、五香粉、沙拉醬、莎莎醬、味噌等）、蔥薑蒜辣椒等辛香料、香油麻油辣油等有味道的油",
  omit: "不列：水、高湯、用來煎炒炸的一般食用油",
};

export const REQUIRED_CRITERIA = {
  true: "必備：一般做這道菜都會放，是標準做法的一部分（例如紅燒肉的醬油、冰糖、八角，麻油雞的麻油，涼拌沙拉的沙拉醬，豚汁的白蘿蔔）",
  false: "可加：看個人喜好，很多人不放也很正常（例如滷豆腐的辣椒、麻油雞的白胡椒、涼拌沙拉的玉米粒）",
};

type DishItems = {
  ingredients: string[];
  optional_ingredients: string[];
  seasonings: string[];
  optional_seasonings: string[];
};

type Item = { name: string; kind: Exclude<ItemKind, "omit">; required: boolean };

export type DecisionAnswer = { choice?: unknown; confidence?: unknown; noul?: unknown };

/** 依序列出四個清單的所有項目與文字模型的分類（題目編號與這個順序對應） */
export function listItems(d: DishItems): Item[] {
  const tag = (names: string[], kind: Item["kind"], required: boolean) => names.map((name) => ({ name, kind, required }));
  return [
    ...tag(d.ingredients, "ingredient", true),
    ...tag(d.optional_ingredients, "ingredient", false),
    ...tag(d.seasonings, "seasoning", true),
    ...tag(d.optional_seasonings, "seasoning", false),
  ];
}

/** 組成決策請求的 state 與 questions：每個項目問種類（Choice）與是否必備（Noul） */
export function classifyRequest(dish: string, d: DishItems) {
  const items = listItems(d);
  const questions: Record<string, unknown> = {};
  items.forEach(({ name }, i) => {
    questions[`kind_${i}`] = {
      type: "choice",
      instructions: `「${name}」在「${dish}」這道台灣家常菜裡是食材還是調料？`,
      criteria: KIND_CRITERIA,
    };
    questions[`required_${i}`] = {
      type: "noul",
      instructions: `「${name}」是「${dish}」的必備項目嗎？`,
      criteria: REQUIRED_CRITERIA,
    };
  });
  return { state: { dish, items: items.map((it) => it.name).join("、") }, questions };
}

function decidedKind(a: DecisionAnswer | undefined): ItemKind | null {
  const ok =
    typeof a?.confidence === "number" &&
    a.confidence >= KIND_THRESHOLD &&
    (ITEM_KINDS as readonly unknown[]).includes(a.choice);
  return ok ? (a!.choice as ItemKind) : null;
}

function decidedRequired(a: DecisionAnswer | undefined): boolean | null {
  if (typeof a?.noul !== "number") return null;
  if (a.noul >= REQUIRED_THRESHOLD) return true;
  if (a.noul <= 1 - REQUIRED_THRESHOLD) return false;
  return null;
}

/**
 * 依決策結果重新分配四個清單：種類與必要性各自在信心足夠時採用決策模型的判斷
 * （種類為 omit 時移除），否則（含缺答案、答案無效）沿用文字模型原本的分類。
 */
export function applyClassification<T extends DishItems>(d: T, answers: Record<string, DecisionAnswer | undefined>): T {
  const out = { ingredient: { true: [] as string[], false: [] as string[] }, seasoning: { true: [] as string[], false: [] as string[] } };
  listItems(d).forEach((item, i) => {
    const kind = decidedKind(answers[`kind_${i}`]) ?? item.kind;
    if (kind === "omit") return;
    const required = decidedRequired(answers[`required_${i}`]) ?? item.required;
    out[kind][`${required}`].push(item.name);
  });
  return {
    ...d,
    ...splitDishItems(out.ingredient.true, out.ingredient.false, out.seasoning.true, out.seasoning.false),
  };
}
