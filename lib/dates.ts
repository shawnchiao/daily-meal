const TZ = "Asia/Taipei";

const dateFormatter = new Intl.DateTimeFormat("en-CA", {
  timeZone: TZ,
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});

/** 台北時區的日期字串 YYYY-MM-DD */
export function taipeiDate(at: Date = new Date()): string {
  return dateFormatter.format(at);
}

/** 台北時區的「今天」 */
export function today(now: Date = new Date()): string {
  return taipeiDate(now);
}

/** 日期字串加減天數 */
export function addDays(date: string, days: number): string {
  const d = new Date(`${date}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

/** 兩個日期字串相差幾天（to - from） */
export function daysBetween(from: string, to: string): number {
  const a = Date.parse(`${from}T00:00:00Z`);
  const b = Date.parse(`${to}T00:00:00Z`);
  return Math.round((b - a) / 86_400_000);
}

/** 「N 天前吃過」的顯示文字 */
export function lastEatenLabel(lastEaten: string | null | undefined, todayDate: string): string {
  if (!lastEaten) return "還沒吃過";
  const days = daysBetween(lastEaten, todayDate);
  if (days <= 0) return "今天吃過";
  if (days === 1) return "昨天吃過";
  return `${days} 天前吃過`;
}

const displayFormatter = new Intl.DateTimeFormat("zh-TW", {
  timeZone: "UTC",
  month: "numeric",
  day: "numeric",
  weekday: "short",
});

/** 顯示用日期，例如「10/9（週五）」 */
export function formatDate(date: string): string {
  return displayFormatter.format(new Date(`${date}T00:00:00Z`));
}
