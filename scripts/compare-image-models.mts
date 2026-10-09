// 比較生圖模型（先用文字模型補齊食材，與 app 流程相同）：
// npx tsx --env-file=.env.local scripts/compare-image-models.mts <輸出資料夾> <菜名,菜名> <模型> [模型...]
import fs from "node:fs";
import path from "node:path";
import { ENRICHMENT_JSON_SCHEMA, parseEnrichment } from "../lib/ai/enrich-parse.ts";
import { DEFAULT_METHODS } from "../lib/dishes/meta.ts";

const [out, dishArg, ...models] = process.argv.slice(2);
const key = process.env.OPENROUTER_API_KEY;
const TEXT_MODEL = process.env.OPENROUTER_TEXT_MODEL ?? "google/gemini-2.5-flash-lite";

async function call(body: Record<string, unknown>) {
  const res = await fetch("https://openrouter.ai/api/v1/chat/completions", {
    method: "POST",
    headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
    body: JSON.stringify({ ...body, usage: { include: true } }),
    signal: AbortSignal.timeout(120_000),
  });
  return res.json();
}

async function ingredients(name: string) {
  const data = await call({
    model: TEXT_MODEL,
    temperature: 0.3,
    messages: [
      {
        role: "system",
        content: `你是台灣家常菜助手。所有文字使用繁體中文。methods 優先從 ${DEFAULT_METHODS.join("、")} 選擇。ingredients 列出主要食材（不含基本調味）。nutrition 估算一人份。`,
      },
      { role: "user", content: name },
    ],
    response_format: { type: "json_schema", json_schema: { name: "dish", strict: true, schema: ENRICHMENT_JSON_SCHEMA } },
  });
  return parseEnrichment(data.choices[0].message.content, name).ingredients;
}

// 與 lib/ai/dish-image.ts 的 buildImagePrompt 相同
function prompt(name: string, ings: string[]) {
  const main = ings.slice(0, 5).join("、");
  return [
    `一道台灣家常菜「${name}」${main ? `，主要食材：${main}` : ""}。`,
    "盛在家用的盤子或碗裡，放在木頭餐桌上，俯拍角度約 45 度，自然窗光，溫暖的家常感，真實照片風格。",
    "畫面中不要有任何文字、浮水印或人物。正方形構圖。",
  ].join("");
}

const results: Record<string, unknown>[] = [];
for (const [i, dish] of dishArg.split(",").entries()) {
  const ings = await ingredients(dish);
  console.log(`${dish} 食材：${ings.join("、")}`);
  await Promise.all(
    models.map(async (model) => {
      const t0 = Date.now();
      const data = await call({ model, messages: [{ role: "user", content: prompt(dish, ings) }], modalities: ["image", "text"] });
      const secs = (Date.now() - t0) / 1000;
      const url: string | undefined = data?.choices?.[0]?.message?.images?.[0]?.image_url?.url;
      if (!url) return console.log(`  ${model} 失敗`, JSON.stringify(data).slice(0, 150));
      const [, type, b64] = /^data:image\/([a-z+]+);base64,(.+)$/i.exec(url)!;
      const file = `${model.replace(/\//g, "_")}__r2_${i}.${type === "jpeg" ? "jpg" : type}`;
      fs.writeFileSync(path.join(out, file), Buffer.from(b64, "base64"));
      results.push({ model, dish, ingredients: ings, secs, cost: data?.usage?.cost, file });
      console.log(`  ${model.padEnd(36)} ${secs.toFixed(1)}s $${data?.usage?.cost?.toFixed(4)}`);
    }),
  );
}
fs.writeFileSync(path.join(out, "results.json"), JSON.stringify(results, null, 2));
