import type { DishItemLists } from "./enrich-parse";

/** 醬料通用版的 system prompt（app 與 scripts 共用） */
export function sauceSystemPrompt() {
  return [
    "你是台灣家常料理助手。使用者會給一個醬料名稱，請列出一般家庭常見做法會用到的所有東西。",
    "所有文字一律使用繁體中文，用台灣常用的說法。只寫名稱，不寫份量，不需要區分食材或調料。",
    "  - required_items 是必備：一般做這份醬都會放，是標準做法的一部分。",
    "  - optional_items 是可加：看個人喜好，很多人不放也很正常。",
    "  - 其他現成的醬料（例如醬油膏、番茄醬、美乃滋）直接寫醬名，不要拆成它的原料。",
    "  - 水、高湯、用來煎炒炸的一般食用油不要列。",
    "  - 同一樣東西只寫一次；只有真的同時用到兩種型態時（例如整顆和磨成粉的）才分開寫。",
  ].join("\n");
}

/** 給模型的 JSON Schema（strict 模式）：只有兩個項目清單 */
export const SAUCE_JSON_SCHEMA = {
  type: "object",
  additionalProperties: false,
  required: ["required_items", "optional_items"],
  properties: {
    required_items: {
      type: "array",
      items: { type: "string" },
      description: "必備：一般做這份醬都會放的食材與調料，不分種類",
    },
    optional_items: {
      type: "array",
      items: { type: "string" },
      description: "可加：看個人喜好的食材與調料，不分種類",
    },
  },
} as const;

export const EMPTY_LISTS: DishItemLists = {
  ingredients: [],
  optional_ingredients: [],
  seasonings: [],
  optional_seasonings: [],
};

/** mock 模式：依名稱回傳固定內容；名稱含 [fail] 時丟錯 */
export function mockSauceLists(name: string): DishItemLists {
  if (name.includes("[fail]")) throw new Error("mock failure");
  if (name.includes("黑胡椒")) {
    return { ingredients: ["黑胡椒粒", "洋蔥"], optional_ingredients: ["蘑菇"], seasonings: ["醬油", "奶油"], optional_seasonings: ["糖"] };
  }
  return { ingredients: [name.slice(0, 2)], optional_ingredients: [], seasonings: ["鹽"], optional_seasonings: ["糖"] };
}
