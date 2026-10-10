import "server-only";
import { chatJson, decide, isAiMock } from "./openrouter";
import { applyClassification, classifyRequest, type DecisionAnswer } from "./classify-items";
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
  // 重新判斷時保留輸入中的「目前調料」
  const current = input.match(/^目前調料：(.+)$/m)?.[1].split("、") ?? [];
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
    seasonings: [...new Set([...current, ...(isSoup ? ["鹽"] : ["醬油", "米酒"])])],
    optional_seasonings: ["白胡椒粉"],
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
  let enrichment: Enrichment;
  try {
    enrichment = await call();
  } catch {
    enrichment = await call();
  }
  return classifyItems(enrichment);
}

/** 由決策模型重新判斷每一項是必備、可加還是調料；失敗時沿用文字模型的分類 */
async function classifyItems(e: Enrichment): Promise<Enrichment> {
  const { state, questions } = classifyRequest(e.name, e);
  if (Object.keys(questions).length === 0) return e;
  try {
    const answers = await decide(state, questions);
    return answers ? applyClassification(e, answers as Record<string, DecisionAnswer>) : e;
  } catch (error) {
    console.warn("[enrich] classify failed, keeping text model result:", error);
    return e;
  }
}
