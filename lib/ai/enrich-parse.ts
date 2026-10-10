import { snapPortion, type DishRoles, type Nutrition } from "@/lib/dishes/meta";
import { uniqueTags } from "@/lib/dishes/schema";

/** 食材與調料的四個清單（種類 x 必要性） */
export type DishItemLists = {
  ingredients: string[];
  optional_ingredients: string[];
  seasonings: string[];
  optional_seasonings: string[];
};

export type Enrichment = DishRoles &
  DishItemLists & {
    name: string;
    methods: string[];
    nutrition: Nutrition | null;
  };

/** 文字模型的結果：項目只分必備與可加，還沒分食材或調料 */
export type EnrichmentDraft = Omit<Enrichment, keyof DishItemLists> & {
  required_items: string[];
  optional_items: string[];
};

/** 給模型的 JSON Schema（strict 模式） */
export const ENRICHMENT_JSON_SCHEMA = {
  type: "object",
  additionalProperties: false,
  required: [
    "name",
    "protein",
    "veg",
    "is_staple",
    "is_soup",
    "is_quick",
    "methods",
    "required_items",
    "optional_items",
    "nutrition",
  ],
  properties: {
    name: { type: "string", description: "繁體中文菜名" },
    protein: { type: "number", description: "蛋白質份量：0、0.5 或 1" },
    veg: { type: "number", description: "蔬菜份量：0、0.5 或 1" },
    is_staple: { type: "boolean", description: "本身含飯、麵、麵包、馬鈴薯等，可以當主食" },
    is_soup: { type: "boolean" },
    is_quick: { type: "boolean", description: "10 分鐘內能做好、常拿來補一道的簡單菜" },
    methods: { type: "array", items: { type: "string" } },
    required_items: {
      type: "array",
      items: { type: "string" },
      description: "必備：一般做這道菜都會放的食材與調料，不分種類",
    },
    optional_items: {
      type: "array",
      items: { type: "string" },
      description: "可加：看個人喜好的食材與調料，不分種類",
    },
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

/** 同名項目只留在必備 */
function splitRequired(required: string[], optional: string[]) {
  const set = new Set(required);
  return { required_items: required, optional_items: optional.filter((i) => !set.has(i)) };
}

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
 * 解析模型輸出並降級處理：份量 snap 到 0／0.5／1、同名項目只留在必備、忽略未知欄位。
 * 無法解析成物件時丟出錯誤。
 */
export function parseEnrichment(raw: string, fallbackName: string): EnrichmentDraft {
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
    protein: snapPortion(obj.protein),
    veg: snapPortion(obj.veg),
    is_staple: obj.is_staple === true,
    is_soup: obj.is_soup === true,
    is_quick: obj.is_quick === true,
    methods: strings(obj.methods, 10),
    ...splitRequired(strings(obj.required_items, 60), strings(obj.optional_items, 60)),
    nutrition,
  };
}
