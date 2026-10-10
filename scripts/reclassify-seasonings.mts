// 用 AI 重新分配既有菜的食材與調料，以及各自的必備或可加（一次性整理）。
// 預覽：npx tsx --env-file=.env.local [--env-file=.env.production.local] scripts/reclassify-seasonings.mts <計畫檔.json>
//   對每道菜呼叫補齊（與 app 相同的 prompt、解析與 Jev 分類），印出差異並把結果存成計畫檔，不寫入資料庫。
// 寫入：同樣的指令加上 --apply，只依計畫檔寫入這四個清單；預覽後被改過的菜（updated_at 不同）會略過。
import { readFileSync, writeFileSync } from "node:fs";
import { createClient } from "@supabase/supabase-js";
import { mapLimit } from "../lib/async.ts";
import { applyKinds, classifyRequest } from "../lib/ai/classify-items.ts";
import { ENRICHMENT_JSON_SCHEMA, parseEnrichment, type EnrichmentDraft } from "../lib/ai/enrich-parse.ts";
import { enrichmentSystemPrompt } from "../lib/ai/enrich-prompt.ts";
import { DEFAULT_METHODS } from "../lib/dishes/meta.ts";

type Items = { ingredients: string[]; optional_ingredients: string[]; seasonings: string[]; optional_seasonings: string[] };
type PlanEntry = { id: string; name: string; updated_at: string; before: Items; after: Items };

const args = process.argv.slice(2);
const apply = args.includes("--apply");
const planPath = args.find((a) => !a.startsWith("--"));
if (!planPath) {
  console.error("用法：scripts/reclassify-seasonings.mts <計畫檔.json> [--apply]");
  process.exit(1);
}

const db = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!, {
  auth: { persistSession: false, autoRefreshToken: false },
});
const headers = { Authorization: `Bearer ${process.env.OPENROUTER_API_KEY}`, "Content-Type": "application/json" };

async function enrich(input: string, fallbackName: string): Promise<EnrichmentDraft> {
  const res = await fetch("https://openrouter.ai/api/v1/chat/completions", {
    method: "POST",
    headers,
    body: JSON.stringify({
      model: process.env.OPENROUTER_TEXT_MODEL,
      temperature: 0.3,
      messages: [
        { role: "system", content: enrichmentSystemPrompt([...DEFAULT_METHODS]) },
        { role: "user", content: input },
      ],
      response_format: { type: "json_schema", json_schema: { name: "dish", strict: true, schema: ENRICHMENT_JSON_SCHEMA } },
    }),
  });
  return parseEnrichment((await res.json()).choices[0].message.content, fallbackName);
}

/** 與 app 相同：決策模型判斷食材或調料；失敗時重試一次 */
async function classify(draft: EnrichmentDraft): Promise<Items> {
  const once = async () => {
    const res = await fetch("https://openrouter.ai/api/alpha/decisions", {
      method: "POST",
      headers,
      body: JSON.stringify({ model: process.env.OPENROUTER_DECISION_MODEL, ...classifyRequest(draft) }),
    });
    return applyKinds(draft, (await res.json()).answers ?? {});
  };
  try {
    return await once();
  } catch {
    return once();
  }
}

/** 與編輯頁「AI 重新判斷」相同的輸入 */
function reviewInput(name: string, d: Items) {
  const current = [...d.ingredients, ...d.optional_ingredients];
  const seasonings = [...d.seasonings, ...d.optional_seasonings];
  return [name, current.length ? `目前食材：${current.join("、")}` : "", seasonings.length ? `目前調料：${seasonings.join("、")}` : ""]
    .filter(Boolean)
    .join("\n");
}

const pick = (d: Items): Items => ({
  ingredients: d.ingredients,
  optional_ingredients: d.optional_ingredients,
  seasonings: d.seasonings,
  optional_seasonings: d.optional_seasonings,
});

function printDiff(p: PlanEntry) {
  console.log(`\n${p.name}`);
  const rows: [string, keyof Items][] = [
    ["食材", "ingredients"],
    ["可加食材", "optional_ingredients"],
    ["調料", "seasonings"],
    ["可加調料", "optional_seasonings"],
  ];
  for (const [label, key] of rows) {
    const before = p.before[key].join("、") || "-";
    const after = p.after[key].join("、") || "-";
    console.log(before === after ? `  ${label} ${after}` : `  ${label} ${before}\n    ->  ${after}`);
  }
}

async function preview() {
  const { data, error } = await db
    .from("dishes")
    .select("id, name, updated_at, ingredients, optional_ingredients, seasonings, optional_seasonings")
    .is("deleted_at", null)
    .order("name");
  if (error) throw error;
  const plan = await mapLimit(data, 4, async (d): Promise<PlanEntry> => {
    const before = pick(d);
    const after = pick(await classify({ ...(await enrich(reviewInput(d.name, before), d.name)), name: d.name }));
    return { id: d.id, name: d.name, updated_at: d.updated_at, before, after };
  });
  plan.forEach(printDiff);
  writeFileSync(planPath!, JSON.stringify(plan, null, 2));
  console.log(`\n共 ${plan.length} 道，計畫已存到 ${planPath}。確認後加上 --apply 寫入。`);
}

async function applyPlan() {
  const plan: PlanEntry[] = JSON.parse(readFileSync(planPath!, "utf8"));
  const skipped: string[] = [];
  for (const p of plan) {
    const { data, error } = await db
      .from("dishes")
      .update(p.after)
      .eq("id", p.id)
      .eq("updated_at", p.updated_at)
      .select("id");
    if (error) throw error;
    if (!data?.length) skipped.push(p.name);
  }
  console.log(`已寫入 ${plan.length - skipped.length} 道。`);
  if (skipped.length) console.log(`預覽後被修改或刪除而略過：${skipped.join("、")}`);
}

await (apply ? applyPlan() : preview());
