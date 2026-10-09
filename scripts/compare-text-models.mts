// 比較 AI 補齊用的文字模型：npx tsx --env-file=.env.local scripts/compare-text-models.mts model1 model2 ...
import { ENRICHMENT_JSON_SCHEMA, parseEnrichment } from "../lib/ai/enrich-parse.ts";
import { CATEGORY_LABELS, DEFAULT_METHODS } from "../lib/dishes/meta.ts";

const DISHES = ["三杯雞", "番茄炒蛋", "蛤蜊湯", "炒高麗菜", "電鍋滷肉"];

// 與 lib/ai/enrich.ts 的 systemPrompt 相同
function systemPrompt(methods: readonly string[]) {
  const categories = Object.entries(CATEGORY_LABELS).map(([c, l]) => `${c}（${l}）`).join("、");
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
        { role: "system", content: systemPrompt(DEFAULT_METHODS) },
        { role: "user", content: dish },
      ],
      response_format: { type: "json_schema", json_schema: { name: "dish", strict: true, schema: ENRICHMENT_JSON_SCHEMA } },
    }),
  });
  const data = await res.json();
  const secs = (Date.now() - t0) / 1000;
  try {
    const e = parseEnrichment(data.choices[0].message.content, dish);
    return { secs, cost: data.usage?.cost ?? 0, text: `${e.category}｜${e.methods.join("、")}｜${e.ingredients.join("、")}｜${e.nutrition?.kcal}kcal` };
  } catch {
    return { secs, cost: data.usage?.cost ?? 0, text: `解析失敗 ${JSON.stringify(data).slice(0, 120)}` };
  }
}

for (const model of process.argv.slice(2)) {
  const results = await Promise.all(DISHES.map((d) => run(model, d)));
  const avg = (k: "secs" | "cost") => results.reduce((s, r) => s + r[k], 0) / results.length;
  console.log(`\n## ${model}  平均 ${avg("secs").toFixed(1)}s  $${avg("cost").toFixed(5)}/道`);
  results.forEach((r, i) => console.log(`  ${DISHES[i]}: ${r.text}`));
}
