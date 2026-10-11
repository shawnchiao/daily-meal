import { daysBetween } from "@/lib/dates";
import { GROUPS, isStapleBase, primaryGroup, type DishRoles, type Group } from "@/lib/dishes/meta";
import { findConflict, type Conflict } from "./conflict";
import { weightedPick, type Rng } from "./random";

export type SuggestDish = DishRoles & {
  id: string;
  name: string;
  methods: string[];
  rating: string;
  lastEaten: string | null;
};

export type Nutrients = { protein: number; veg: number };

/** 主食基底的選擇：自動、這餐不加、指定某道主食基底 */
export type BaseChoice = "auto" | "none" | { id: string };

export type Combo<T extends SuggestDish = SuggestDish> = {
  dishes: T[];
  /** 自動加入的主食基底（白飯等），不算道數 */
  base: T | null;
  /** 使用者對主食基底的選擇；換單道菜時保留，重新產生組合時為 auto */
  baseChoice: BaseChoice;
  totals: Nutrients;
  /** 距離各一份還差多少；選 1 道時一律為 0 */
  shortfall: Nutrients;
  passes: boolean;
  conflict: Conflict;
};

export const DISH_COUNTS = [1, 2, 3, 4] as const;
export const DEFAULT_DISH_COUNT = 3;

const RECENT_DAYS = 3;
const RECENCY_CAP = 30;
const ATTEMPTS = 60;
const QUICK_GAP_BOOST = 3;
const QUICK_IDLE_FACTOR = 0.3;
const RATING_WEIGHT: Record<string, number> = { love: 3, unrated: 1.5, ok: 1, never: 0 };

export function daysSince(dish: SuggestDish, today: string): number {
  return dish.lastEaten ? daysBetween(dish.lastEaten, today) : RECENCY_CAP;
}

/** 評分分數 x 時間因子；快速補一道不受多久沒吃影響 */
export function dishWeight(dish: SuggestDish, today: string): number {
  const rating = RATING_WEIGHT[dish.rating] ?? 1;
  if (dish.is_quick) return rating;
  return (rating * Math.max(1, Math.min(daysSince(dish, today), RECENCY_CAP))) / RECENCY_CAP;
}

/** 可以被推薦為道數之一的菜：不是「不再做」、不是主食基底 */
export function candidatePool<T extends SuggestDish>(dishes: T[]): T[] {
  return dishes.filter((d) => d.rating !== "never" && !isStapleBase(d));
}

/** 排除 3 天內吃過、且不是快速補一道的菜 */
export function freshPool<T extends SuggestDish>(pool: T[], today: string): T[] {
  return pool.filter((d) => d.is_quick || daysSince(d, today) > RECENT_DAYS);
}

export function sumNutrients(dishes: DishRoles[]): Nutrients {
  return dishes.reduce((t, d) => ({ protein: t.protein + d.protein, veg: t.veg + d.veg }), { protein: 0, veg: 0 });
}

/** 蛋白質與蔬菜越接近 1:1 越接近 1 */
export function balance({ protein, veg }: Nutrients): number {
  return protein + veg === 0 ? 0 : 1 - Math.abs(protein - veg) / (protein + veg);
}

/** 選 2 道以上時，菜單中完全沒有的營養 */
export function missingNutrients(dishes: SuggestDish[], count: number): (keyof Nutrients)[] {
  if (count < 2) return [];
  const pool = candidatePool(dishes);
  const missing: (keyof Nutrients)[] = [];
  if (!pool.some((d) => d.protein > 0)) missing.push("protein");
  if (!pool.some((d) => d.veg > 0)) missing.push("veg");
  return missing;
}

/** 加入後仍符合「最多一道可當主食、最多一道湯」 */
function fitsCaps(picks: SuggestDish[], d: SuggestDish) {
  if (picks.some((p) => p.id === d.id)) return false;
  if (d.is_staple && picks.some((p) => p.is_staple)) return false;
  if (d.is_soup && picks.some((p) => p.is_soup)) return false;
  return true;
}

function gaps(picks: SuggestDish[]): (keyof Nutrients)[] {
  const t = sumNutrients(picks);
  return (["protein", "veg"] as const).filter((k) => t[k] < 1);
}

function fillsGap(d: SuggestDish, open: (keyof Nutrients)[]) {
  return open.some((k) => d[k] > 0);
}

function chooseBase<T extends SuggestDish>(picks: T[], allDishes: T[], choice: BaseChoice, rng: Rng): T | null {
  if (picks.some((d) => d.is_staple) || choice === "none") return null;
  if (choice !== "auto") {
    const chosen = allDishes.find((d) => d.id === choice.id);
    if (chosen) return chosen;
  }
  return weightedPick(
    allDishes.filter((d) => isStapleBase(d) && d.rating !== "never"),
    (d) => RATING_WEIGHT[d.rating] ?? 1,
    rng,
  );
}

function finish<T extends SuggestDish>(
  picks: T[],
  count: number,
  allDishes: T[],
  rng: Rng,
  baseChoice: BaseChoice = "auto",
): Combo<T> {
  const base = chooseBase(picks, allDishes, baseChoice, rng);
  const totals = sumNutrients(picks);
  const shortfall =
    count === 1
      ? { protein: 0, veg: 0 }
      : { protein: Math.max(0, 1 - totals.protein), veg: Math.max(0, 1 - totals.veg) };
  return {
    dishes: picks,
    base,
    baseChoice,
    totals,
    shortfall,
    passes: shortfall.protein === 0 && shortfall.veg === 0,
    conflict: findConflict(picks),
  };
}

/** 依序挑 count 道：前面以主角為主，剩下的位置不夠補缺口時只挑能補缺口的菜 */
function buildPicks<T extends SuggestDish>(pool: T[], count: number, today: string, rng: Rng): T[] | null {
  const picks: T[] = [];
  for (let i = 0; i < count; i++) {
    const allowed = pool.filter((d) => fitsCaps(picks, d));
    const open = count === 1 ? [] : gaps(picks);
    const mustFill = open.length > 0 && count - i <= open.length;
    const fillers = mustFill ? allowed.filter((d) => fillsGap(d, open)) : [];
    const choices = fillers.length ? fillers : allowed;
    const pick = weightedPick(
      choices,
      (d) => {
        let w = dishWeight(d, today);
        if (count === 1) w *= 1 + (d.is_staple ? 2 : 0) + d.protein + d.veg;
        // 第一道一定是主角；之後才用快速補一道補缺口
        else if (d.is_quick) w *= picks.length > 0 && fillers.length ? QUICK_GAP_BOOST : QUICK_IDLE_FACTOR;
        return w;
      },
      rng,
    );
    if (!pick) return null;
    picks.push(pick);
  }
  return picks;
}

const comboKey = (c: Combo) => c.dishes.map((d) => d.id).sort().join("|");

function generate<T extends SuggestDish>(
  pool: T[],
  count: number,
  allDishes: T[],
  today: string,
  rng: Rng,
  seen: Set<string>,
): Combo<T>[] {
  const out: Combo<T>[] = [];
  for (let i = 0; i < ATTEMPTS; i++) {
    const picks = buildPicks(pool, count, today, rng);
    if (!picks) continue;
    const combo = finish(picks, count, allDishes, rng);
    const key = comboKey(combo);
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(combo);
  }
  return out;
}

/** 各菜權重相乘（保留評分與多久沒吃的差距）x 均衡度；2 道以上全是快速補一道（沒有主角）時降低 */
function comboScore(c: Combo, today: string) {
  const product = c.dishes.reduce((p, d) => p * dishWeight(d, today), 1);
  const noMain = c.dishes.length > 1 && c.dishes.every((d) => d.is_quick);
  return product * (0.5 + balance(c.totals)) * (noMain ? QUICK_IDLE_FACTOR : 1);
}

/** 依組合分數不放回抽樣 */
function sampleCombos<T extends SuggestDish>(combos: Combo<T>[], k: number, today: string, rng: Rng): Combo<T>[] {
  const left = [...combos];
  const out: Combo<T>[] = [];
  while (out.length < k && left.length) {
    const pick = weightedPick(left, (c) => comboScore(c, today), rng) ?? left[0];
    out.push(pick);
    left.splice(left.indexOf(pick), 1);
  }
  return out;
}

/** 產生推薦：達標且無器具衝突的優先，其次達標有衝突，最後是缺口最小的未達標組 */
export function suggestCombos<T extends SuggestDish>(
  dishes: T[],
  today: string,
  rng: Rng,
  count: number = DEFAULT_DISH_COUNT,
  k = 3,
): Combo<T>[] {
  const pool = candidatePool(dishes);
  if (pool.length === 0) return [];
  const seen = new Set<string>();
  let combos = generate(freshPool(pool, today), count, dishes, today, rng, seen);
  if (!combos.some((c) => c.passes)) {
    combos = [...combos, ...generate(pool, count, dishes, today, rng, seen)];
  }

  const clean = combos.filter((c) => c.passes && !c.conflict);
  const conflicted = combos.filter((c) => c.passes && c.conflict);
  const failing = combos
    .filter((c) => !c.passes)
    .sort((a, b) => a.shortfall.protein + a.shortfall.veg - (b.shortfall.protein + b.shortfall.veg));

  const out = sampleCombos(clean, k, today, rng);
  if (out.length < k) out.push(...sampleCombos(conflicted, k - out.length, today, rng));
  if (out.length < k) out.push(...failing.slice(0, k - out.length));
  return out;
}

/** 每次請求產生新的推薦（不固定種子） */
export function suggestTonight<T extends SuggestDish>(dishes: T[], today: string, count = DEFAULT_DISH_COUNT) {
  return suggestCombos(dishes, today, Math.random, count);
}

/** 換掉組合中的第 index 道：優先換上仍達標的菜；沒有其他可換的菜時回傳 null */
export function replaceInCombo<T extends SuggestDish>(
  combo: Combo<T>,
  index: number,
  dishes: T[],
  today: string,
  rng: Rng,
): Combo<T> | null {
  const count = combo.dishes.length;
  const others = combo.dishes.filter((_, i) => i !== index);
  const inCombo = new Set(combo.dishes.map((d) => d.id));
  const pool = candidatePool(dishes).filter((d) => !inCombo.has(d.id) && fitsCaps(others, d));
  const fresh = freshPool(pool, today);
  const choices = fresh.length ? fresh : pool;
  if (choices.length === 0) return null;

  const keepsPassing = (d: T) => {
    if (count === 1) return true;
    const t = sumNutrients([...others, d]);
    return t.protein >= 1 && t.veg >= 1;
  };
  const passing = choices.filter(keepsPassing);
  const next = weightedPick(passing.length ? passing : choices, (d) => dishWeight(d, today), rng);
  if (!next) return null;
  const picks = combo.dishes.map((d, i) => (i === index ? next : d));
  return finish(picks, count, dishes, rng, combo.baseChoice);
}

/** 手動把第 index 道換成指定的菜：其他菜不變，不檢查上限與 3 天限制，保留主食選擇 */
export function pickInCombo<T extends SuggestDish>(combo: Combo<T>, index: number, dish: T, dishes: T[], rng: Rng): Combo<T> {
  const picks = combo.dishes.map((d, i) => (i === index ? dish : d));
  return finish(picks, picks.length, dishes, rng, combo.baseChoice);
}

/** 設定主食基底的選擇並重新計算 */
export function setBase<T extends SuggestDish>(combo: Combo<T>, choice: BaseChoice, dishes: T[], rng: Rng): Combo<T> {
  return finish(combo.dishes, combo.dishes.length, dishes, rng, choice);
}

export type PickerItem<T extends SuggestDish = SuggestDish> = { dish: T; notes: string[] };
export type PickerGroup<T extends SuggestDish = SuggestDish> = { group: Group; items: PickerItem<T>[] };

/** 原本足夠、換上後不足的份量 */
function nutrientNotes(before: Nutrients, after: Nutrients): string[] {
  const label = { protein: "蛋白質", veg: "蔬菜" } as const;
  return (["protein", "veg"] as const).filter((k) => before[k] >= 1 && after[k] < 1).map((k) => `換上後${label[k]}不夠`);
}

/**
 * 換菜選單：依主要角色分五組（固定順序，空組也回傳），預設停在被換掉那道菜的組別；
 * 各組依推薦權重排序（同分依名稱）。排除組合中已有的菜、「不再做」與主食基底；
 * 違反推薦規則的菜照樣列出並附註原因。
 */
export function pickerOptions<T extends SuggestDish>(
  combo: Combo<T>,
  index: number,
  dishes: T[],
  today: string,
): { defaultGroup: Group; groups: PickerGroup<T>[] } {
  const others = combo.dishes.filter((_, i) => i !== index);
  const inCombo = new Set(combo.dishes.map((d) => d.id));
  const count = combo.dishes.length;
  const before = sumNutrients(combo.dishes);
  const othersConflict = findConflict(others);

  const items = dishes
    .filter((d) => !inCombo.has(d.id) && d.rating !== "never" && !isStapleBase(d))
    .map((dish): PickerItem<T> => {
      const notes: string[] = [];
      if (count > 1) notes.push(...nutrientNotes(before, sumNutrients([...others, dish])));
      if (dish.is_soup && others.some((o) => o.is_soup)) notes.push("已經有湯了");
      if (dish.is_staple && others.some((o) => o.is_staple)) notes.push("已經有主食了");
      const conflict = othersConflict ? null : findConflict([...others, dish]);
      if (conflict) notes.push(`${conflict.equipment}要輪流用`);
      return { dish, notes };
    })
    .sort((a, b) => dishWeight(b.dish, today) - dishWeight(a.dish, today) || a.dish.name.localeCompare(b.dish.name, "zh-Hant"));

  return {
    defaultGroup: primaryGroup(combo.dishes[index]),
    groups: GROUPS.map((group) => ({ group, items: items.filter((i) => primaryGroup(i.dish) === group) })),
  };
}

/** 主食選單：不是「不再做」的主食基底，依評分（同分依名稱）排序；「這餐不加主食」由介面加在最後 */
export function baseOptions<T extends SuggestDish>(dishes: T[]): T[] {
  return dishes
    .filter((d) => isStapleBase(d) && d.rating !== "never")
    .sort((a, b) => (RATING_WEIGHT[b.rating] ?? 1) - (RATING_WEIGHT[a.rating] ?? 1) || a.name.localeCompare(b.name, "zh-Hant"));
}
