import { CATEGORIES, isCategory, type Category, type Nutrition } from "@/lib/dishes/meta";
import { uniqueTags } from "@/lib/dishes/schema";

export type Enrichment = {
  name: string;
  category: Category;
  methods: string[];
  ingredients: string[];
  nutrition: Nutrition | null;
};

/** 給模型的 JSON Schema（strict 模式） */
export const ENRICHMENT_JSON_SCHEMA = {
  type: "object",
  additionalProperties: false,
  required: ["name", "category", "methods", "ingredients", "nutrition"],
  properties: {
    name: { type: "string", description: "繁體中文菜名" },
    category: { type: "string", enum: [...CATEGORIES] },
    methods: { type: "array", items: { type: "string" } },
    ingredients: { type: "array", items: { type: "string" } },
    nutrition: {
      type: "object",
      additionalProperties: false,
      required: ["kcal", "protein", "carbs", "fat"],
      properties: {
        kcal: { type: "number" },
        protein: { type: "number" },
        carbs: { type: "number" },
        fat: { type: "number" },
      },
    },
  },
} as const;

function num(value: unknown, max: number): number | null {
  const n = typeof value === "string" ? Number(value) : value;
  if (typeof n !== "number" || !Number.isFinite(n) || n < 0 || n > max) return null;
  return Math.round(n);
}

function strings(value: unknown, limit: number): string[] {
  if (!Array.isArray(value)) return [];
  return uniqueTags(value.filter((v): v is string => typeof v === "string").map((v) => v.slice(0, 40))).slice(0, limit);
}

/**
 * 解析模型輸出並降級處理：無效分類設為 other、丟棄無效欄位。
 * 無法解析成物件時丟出錯誤。
 */
export function parseEnrichment(raw: string, fallbackName: string): Enrichment {
  let data: unknown;
  try {
    data = JSON.parse(raw.replace(/^```(?:json)?\s*|\s*```$/g, ""));
  } catch {
    throw new Error("AI 回傳的內容無法解析");
  }
  if (!data || typeof data !== "object" || Array.isArray(data)) {
    throw new Error("AI 回傳的內容無法解析");
  }
  const obj = data as Record<string, unknown>;

  const name = typeof obj.name === "string" && obj.name.trim() ? obj.name.trim().slice(0, 60) : fallbackName;
  const category = isCategory(obj.category) ? obj.category : "other";

  let nutrition: Nutrition | null = null;
  if (obj.nutrition && typeof obj.nutrition === "object") {
    const n = obj.nutrition as Record<string, unknown>;
    const kcal = num(n.kcal, 5000);
    const protein = num(n.protein, 500);
    const carbs = num(n.carbs, 500);
    const fat = num(n.fat, 500);
    if (kcal !== null && protein !== null && carbs !== null && fat !== null) {
      nutrition = { kcal, protein, carbs, fat };
    }
  }

  return {
    name,
    category,
    methods: strings(obj.methods, 10),
    ingredients: strings(obj.ingredients, 40),
    nutrition,
  };
}
