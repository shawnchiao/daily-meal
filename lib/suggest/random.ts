export type Rng = () => number;

/** 可設定種子的亂數產生器（mulberry32） */
export function seededRng(seed: number): Rng {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** 依權重抽一個；全部權重為 0 時回傳 null */
export function weightedPick<T>(items: T[], weight: (item: T) => number, rng: Rng): T | null {
  const weights = items.map(weight);
  const total = weights.reduce((s, w) => s + w, 0);
  if (items.length === 0 || total <= 0) return null;
  let r = rng() * total;
  for (let i = 0; i < items.length; i++) {
    r -= weights[i];
    if (r < 0) return items[i];
  }
  return items[items.length - 1];
}
