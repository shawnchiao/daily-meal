import "server-only";
import { CATEGORY_LABELS } from "@/lib/dishes/meta";
import { chatJson, isAiMock } from "./openrouter";
import { ENRICHMENT_JSON_SCHEMA, parseEnrichment, type Enrichment } from "./enrich-parse";

function systemPrompt(methods: string[]) {
  const categories = Object.entries(CATEGORY_LABELS)
    .map(([code, label]) => `${code}（${label}）`)
    .join("、");
  return [
    "你是台灣家常菜助手。根據使用者給的菜名或食譜文字，整理出這道菜的資料。",
    "所有文字一律使用繁體中文，菜名與食材用台灣常用的說法（例如「白蘿蔔」而不是「大根」、「豬五花」而不是「豚五花」）。",
    `category 只能是以下代碼之一：${categories}。主菜指以肉、海鮮、蛋、豆腐等蛋白質為主的菜。`,
    `methods 是主要的烹飪方式，優先從這個清單選擇（可多選）：${methods.join("、")}。只有清單中真的沒有合適選項時才使用其他詞。`,
    "ingredients 列出主要食材（不含鹽、糖、水等基本調味），每項只寫食材名稱，不寫份量。",
    "nutrition 估算一人份的熱量（kcal）與蛋白質、碳水化合物、脂肪（公克），取整數。",
    "如果輸入是食譜文字，name 用文字中的菜名；如果只有菜名，name 就用該菜名（必要時轉為繁體）。",
  ].join("\n");
}

function mockEnrichment(input: string): Enrichment {
  const name = input.split("\n")[0].trim().slice(0, 60) || "未命名";
  const isSoup = name.includes("湯");
  const isVeg = /菜|筍|瓜|豆芽|花椰/.test(name) && !/肉|雞|豬|牛|魚|蝦/.test(name);
  return {
    name,
    category: isSoup ? "soup" : isVeg ? "veg" : "main",
    methods: isSoup ? ["電鍋"] : ["炒鍋"],
    ingredients: [name.slice(0, 2), "蒜頭"],
    nutrition: { kcal: 320, protein: 18, carbs: 12, fat: 20 },
  };
}

/** 從菜名或食譜文字補齊欄位 */
export async function enrichDish(input: string, methods: string[]): Promise<Enrichment> {
  const fallbackName = input.split("\n")[0].trim().slice(0, 60);
  if (isAiMock()) {
    if (input.includes("[fail]")) throw new Error("mock failure");
    return mockEnrichment(input);
  }
  const raw = await chatJson(
    [
      { role: "system", content: systemPrompt(methods) },
      { role: "user", content: input.slice(0, 4000) },
    ],
    "dish",
    ENRICHMENT_JSON_SCHEMA,
  );
  return parseEnrichment(raw, fallbackName);
}
