export const IMPORT_LIMIT = 50;

/**
 * 把貼上的文字切成菜名：以換行、頓號、逗號分隔，去除編號、空白與重複。
 * 超過上限時只保留前 IMPORT_LIMIT 道。
 */
export function splitDishNames(text: string): { names: string[]; truncated: number } {
  const seen = new Set<string>();
  const names: string[] = [];
  for (const raw of text.split(/[\n\r、，,；;]+/)) {
    const name = raw
      .replace(/^\s*(?:[-*•·]|\d+[.)、．])\s*/, "")
      .trim()
      .slice(0, 60);
    if (name && !seen.has(name)) {
      seen.add(name);
      names.push(name);
    }
  }
  return { names: names.slice(0, IMPORT_LIMIT), truncated: Math.max(0, names.length - IMPORT_LIMIT) };
}
