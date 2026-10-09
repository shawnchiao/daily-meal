import { daysBetween } from "@/lib/dates";
import { findConflict, type Conflict } from "./conflict";
import { weightedPick, type Rng } from "./random";

export type SuggestDish = {
  id: string;
  name: string;
  category: string;
  methods: string[];
  rating: string;
  lastEaten: string | null;
};

export type Slot = "main" | "veg" | "soup";
export const REQUIRED_SLOTS: Slot[] = ["main", "veg"];

export type Combo<T extends SuggestDish = SuggestDish> = {
  dishes: { slot: Slot; dish: T }[];
  conflict: Conflict;
};

const RECENT_DAYS = 3;
const RECENCY_CAP = 30;
const RATING_WEIGHT: Record<string, number> = { love: 3, unrated: 1.5, ok: 1, never: 0 };

export function daysSince(dish: SuggestDish, today: string): number {
  return dish.lastEaten ? daysBetween(dish.lastEaten, today) : RECENCY_CAP;
}

export function dishWeight(dish: SuggestDish, today: string): number {
  const recency = Math.max(1, Math.min(daysSince(dish, today), RECENCY_CAP)) / RECENCY_CAP;
  return (RATING_WEIGHT[dish.rating] ?? 1) * recency;
}

/** 某分類的候選菜：排除不再做與 3 天內吃過；若因此沒有候選菜則放寬 3 天的限制 */
export function candidates<T extends SuggestDish>(dishes: T[], category: Slot, today: string): T[] {
  const inCategory = dishes.filter((d) => d.category === category && d.rating !== "never");
  const fresh = inCategory.filter((d) => daysSince(d, today) > RECENT_DAYS);
  return fresh.length ? fresh : inCategory;
}

export type Pools<T extends SuggestDish> = Record<Slot, T[]>;

export function buildPools<T extends SuggestDish>(dishes: T[], today: string): Pools<T> {
  return {
    main: candidates(dishes, "main", today),
    veg: candidates(dishes, "veg", today),
    soup: candidates(dishes, "soup", today),
  };
}

/** 缺少可推薦菜的必要分類 */
export function missingSlots(pools: Pools<SuggestDish>): Slot[] {
  return REQUIRED_SLOTS.filter((s) => pools[s].length === 0);
}

function slotsFor(pools: Pools<SuggestDish>): Slot[] {
  return pools.soup.length ? ["main", "veg", "soup"] : ["main", "veg"];
}

function pick<T extends SuggestDish>(pool: T[], avoid: Set<string>, today: string, rng: Rng): T | null {
  const preferred = pool.filter((d) => !avoid.has(d.id));
  return weightedPick(preferred.length ? preferred : pool, (d) => dishWeight(d, today), rng);
}

function makeCombo<T extends SuggestDish>(dishes: { slot: Slot; dish: T }[]): Combo<T> {
  return { dishes, conflict: findConflict(dishes.map((d) => d.dish)) };
}

const comboKey = (c: Combo) => c.dishes.map((d) => d.dish.id).sort().join("|");

/** 產生 count 組推薦，盡量不重複用菜並優先沒有器具衝突的組合 */
export function suggestCombos<T extends SuggestDish>(
  dishes: T[],
  today: string,
  rng: Rng,
  count = 3,
): Combo<T>[] {
  const pools = buildPools(dishes, today);
  if (missingSlots(pools).length) return [];
  const slots = slotsFor(pools);

  const accepted: Combo<T>[] = [];
  const fallback: Combo<T>[] = [];
  const seen = new Set<string>();
  const used = new Set<string>();

  for (let attempt = 0; attempt < 60 && accepted.length < count; attempt++) {
    const chosen: { slot: Slot; dish: T }[] = [];
    for (const slot of slots) {
      const dish = pick(pools[slot], used, today, rng);
      if (dish) chosen.push({ slot, dish });
    }
    const combo = makeCombo(chosen);
    const key = comboKey(combo);
    if (seen.has(key)) continue;
    seen.add(key);
    if (combo.conflict) {
      fallback.push(combo);
      continue;
    }
    accepted.push(combo);
    combo.dishes.forEach((d) => used.add(d.dish.id));
  }
  return [...accepted, ...fallback].slice(0, count);
}

/** 以同分類的另一道菜取代組合中的某道菜；沒有其他選擇時回傳 null */
export function replaceInCombo<T extends SuggestDish>(
  combo: Combo<T>,
  slot: Slot,
  dishes: T[],
  today: string,
  rng: Rng,
): Combo<T> | null {
  const inCombo = new Set(combo.dishes.map((d) => d.dish.id));
  const pool = buildPools(dishes, today)[slot].filter((d) => !inCombo.has(d.id));
  const next = weightedPick(pool, (d) => dishWeight(d, today), rng);
  if (!next) return null;
  return makeCombo(combo.dishes.map((d) => (d.slot === slot ? { slot, dish: next } : d)));
}

/** 每次請求產生新的推薦（不固定種子） */
export function suggestTonight<T extends SuggestDish>(dishes: T[], today: string): Combo<T>[] {
  return suggestCombos(dishes, today, Math.random);
}
