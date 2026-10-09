import "server-only";
import { chatJson, isAiMock } from "./openrouter";
import { ENRICHMENT_JSON_SCHEMA, parseEnrichment, type Enrichment } from "./enrich-parse";
import { enrichmentSystemPrompt } from "./enrich-prompt";

function mockEnrichment(input: string): Enrichment {
  const name = input.split("\n")[0].trim().slice(0, 60) || "未命名";
  const has = (re: RegExp) => re.test(name);
  const isSoup = has(/湯/);
  const isStaple = has(/飯|麵|麵包|薯/);
  const meat = has(/肉|雞|豬|牛|魚|蝦|蛋|豆腐/);
  const greens = has(/菜|筍|瓜|豆芽|花椰|沙拉/);
  const quick = has(/沙拉|荷包蛋|燙青菜|蛋花/);
  return {
    name,
    protein: meat ? (isSoup || isStaple ? 0.5 : 1) : 0,
    veg: greens ? 1 : 0,
    is_staple: isStaple,
    is_soup: isSoup,
    is_quick: quick,
    methods: isSoup ? ["電鍋"] : quick ? ["免開火"] : ["炒鍋"],
    ingredients: [name.slice(0, 2)],
    optional_ingredients: ["蔥"],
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
  const call = async () =>
    parseEnrichment(
      await chatJson(
        [
          { role: "system", content: enrichmentSystemPrompt(methods) },
          { role: "user", content: input.slice(0, 4000) },
        ],
        "dish",
        ENRICHMENT_JSON_SCHEMA,
      ),
      fallbackName,
    );
  // 模型偶爾回傳無法解析的內容，自動重試一次
  try {
    return await call();
  } catch {
    return call();
  }
}
