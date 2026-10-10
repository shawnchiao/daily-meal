import "server-only";

const ENDPOINT = "https://openrouter.ai/api/v1/chat/completions";
const DECISIONS_ENDPOINT = "https://openrouter.ai/api/alpha/decisions";
const TIMEOUT_MS = 45_000;
const DECISIONS_TIMEOUT_MS = 10_000;

export class AiError extends Error {}

export function isAiMock() {
  return process.env.AI_MOCK === "1";
}

type Message = { role: "system" | "user"; content: string };

async function post(body: Record<string, unknown>, url = ENDPOINT, timeout = TIMEOUT_MS) {
  const key = process.env.OPENROUTER_API_KEY;
  if (!key) throw new AiError("OPENROUTER_API_KEY 未設定");
  const res = await fetch(url, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${key}`,
      "Content-Type": "application/json",
      "X-Title": "daily-meal",
    },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(timeout),
  });
  if (!res.ok) {
    throw new AiError(`OpenRouter ${res.status}: ${(await res.text()).slice(0, 300)}`);
  }
  return res.json();
}

/** 以 JSON Schema 結構化輸出呼叫文字模型，回傳模型輸出的原始字串 */
export async function chatJson(
  messages: Message[],
  schemaName: string,
  schema: Record<string, unknown>,
): Promise<string> {
  const data = await post({
    model: process.env.OPENROUTER_TEXT_MODEL,
    messages,
    temperature: 0.3,
    response_format: {
      type: "json_schema",
      json_schema: { name: schemaName, strict: true, schema },
    },
  });
  const content = data?.choices?.[0]?.message?.content;
  if (typeof content !== "string") throw new AiError("模型沒有回傳內容");
  return content;
}

/** 呼叫決策模型（Jev），回傳各題的答案；沒有設定 OPENROUTER_DECISION_MODEL 時回傳 null */
export async function decide(
  state: Record<string, unknown>,
  questions: Record<string, unknown>,
): Promise<Record<string, unknown> | null> {
  const model = process.env.OPENROUTER_DECISION_MODEL;
  if (!model) return null;
  const data = await post({ model, state, questions }, DECISIONS_ENDPOINT, DECISIONS_TIMEOUT_MS);
  if (!data?.answers || typeof data.answers !== "object") throw new AiError("決策模型沒有回傳答案");
  return data.answers;
}

export type GeneratedImage = { bytes: Uint8Array; contentType: string };

/** 呼叫支援圖片輸出的模型，回傳第一張圖 */
export async function generateImage(prompt: string): Promise<GeneratedImage> {
  const data = await post({
    model: process.env.OPENROUTER_IMAGE_MODEL,
    messages: [{ role: "user", content: prompt }],
    modalities: ["image", "text"],
  });
  const url: unknown = data?.choices?.[0]?.message?.images?.[0]?.image_url?.url;
  if (typeof url !== "string") throw new AiError("模型沒有回傳圖片");
  return decodeDataUrl(url);
}

export function decodeDataUrl(url: string): GeneratedImage {
  const match = /^data:(image\/[a-z+]+);base64,(.+)$/i.exec(url);
  if (!match) throw new AiError("圖片格式無法解析");
  return { contentType: match[1].toLowerCase(), bytes: Uint8Array.from(Buffer.from(match[2], "base64")) };
}
