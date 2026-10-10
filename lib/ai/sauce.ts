import "server-only";
import { chatJson, isAiMock } from "./openrouter";
import { parseEnrichment, type DishItemLists } from "./enrich-parse";
import { classifyItems, retryOnce } from "./enrich";
import { mockSauceLists, SAUCE_JSON_SCHEMA, sauceSystemPrompt } from "./sauce-parse";

/**
 * 只依醬料名稱產生「通用版」的四個清單：文字模型列出項目與必備／可加，決策模型判斷種類。
 * 各階段失敗時重試一次，仍失敗則丟錯。
 */
export async function generateSauceLists(name: string): Promise<DishItemLists> {
  if (isAiMock()) return mockSauceLists(name);
  const draft = await retryOnce(async () =>
    parseEnrichment(
      await chatJson(
        [
          { role: "system", content: sauceSystemPrompt() },
          { role: "user", content: name.slice(0, 40) },
        ],
        "sauce",
        SAUCE_JSON_SCHEMA,
      ),
      name,
    ),
  );
  // 醬料只取兩個項目清單，角色與營養等欄位不需要
  const e = await retryOnce(() => classifyItems({ ...draft, name }));
  return {
    ingredients: e.ingredients,
    optional_ingredients: e.optional_ingredients,
    seasonings: e.seasonings,
    optional_seasonings: e.optional_seasonings,
  };
}
