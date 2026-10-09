// 比較 AI 補齊用的文字模型（與 app 使用相同的 prompt 與解析）：
// npx tsx --env-file=.env.local scripts/compare-text-models.mts <模型> [模型...] [--dishes 菜名,菜名]
import { ENRICHMENT_JSON_SCHEMA, parseEnrichment } from "../lib/ai/enrich-parse.ts";
import { enrichmentSystemPrompt } from "../lib/ai/enrich-prompt.ts";
import { DEFAULT_METHODS, PORTION_LABELS, type Portion } from "../lib/dishes/meta.ts";

const args = process.argv.slice(2);
const dishFlag = args.indexOf("--dishes");
const DISHES = dishFlag >= 0 ? args[dishFlag + 1].split(",") : ["三杯雞", "番茄炒蛋", "蛤蜊湯", "炒高麗菜", "電鍋滷肉"];
const models = dishFlag >= 0 ? args.filter((_, i) => i !== dishFlag && i !== dishFlag + 1) : args;

async function run(model: string, dish: string) {
  const t0 = Date.now();
  const res = await fetch("https://openrouter.ai/api/v1/chat/completions", {
    method: "POST",
    headers: { Authorization: `Bearer ${process.env.OPENROUTER_API_KEY}`, "Content-Type": "application/json" },
    body: JSON.stringify({
      model,
      temperature: 0.3,
      usage: { include: true },
      messages: [
        { role: "system", content: enrichmentSystemPrompt([...DEFAULT_METHODS]) },
        { role: "user", content: dish },
      ],
      response_format: { type: "json_schema", json_schema: { name: "dish", strict: true, schema: ENRICHMENT_JSON_SCHEMA } },
    }),
  });
  const data = await res.json();
  const secs = (Date.now() - t0) / 1000;
  try {
    const e = parseEnrichment(data.choices[0].message.content, dish);
    const flags = [e.is_staple && "主食", e.is_soup && "湯", e.is_quick && "快速"].filter(Boolean).join(",");
    return {
      secs,
      cost: data.usage?.cost ?? 0,
      text: `蛋白${PORTION_LABELS[e.protein as Portion]} 蔬菜${PORTION_LABELS[e.veg as Portion]} [${flags}]｜必備 ${e.ingredients.join("、")}｜可加 ${e.optional_ingredients.join("、") || "-"}`,
    };
  } catch {
    return { secs, cost: data.usage?.cost ?? 0, text: `解析失敗 ${JSON.stringify(data).slice(0, 120)}` };
  }
}

for (const model of models) {
  const results = await Promise.all(DISHES.map((d) => run(model, d)));
  const avg = (k: "secs" | "cost") => results.reduce((s, r) => s + r[k], 0) / results.length;
  console.log(`\n## ${model}  平均 ${avg("secs").toFixed(1)}s  $${avg("cost").toFixed(5)}/道`);
  results.forEach((r, i) => console.log(`  ${DISHES[i]}: ${r.text}`));
}
