/** 份量：無、半份、一份（以一道正常份量的菜為基準） */
export const PORTIONS = [0, 0.5, 1] as const;
export type Portion = (typeof PORTIONS)[number];

export const PORTION_LABELS: Record<Portion, string> = { 0: "無", 0.5: "半份", 1: "一份" };

/** 點一下時的下一個份量：無 -> 半份 -> 一份 -> 無 */
export function nextPortion(p: number): Portion {
  return p >= 1 ? 0 : p >= 0.5 ? 1 : 0.5;
}

/** 把任意數字換成最接近的允許份量 */
export function snapPortion(value: unknown): Portion {
  const n = typeof value === "string" ? Number(value) : value;
  if (typeof n !== "number" || !Number.isFinite(n) || n < 0.25) return 0;
  return n < 0.75 ? 0.5 : 1;
}

export type DishRoles = {
  protein: number;
  veg: number;
  is_staple: boolean;
  is_soup: boolean;
  is_quick: boolean;
};

export const DEFAULT_ROLES: DishRoles = { protein: 0, veg: 0, is_staple: false, is_soup: false, is_quick: false };

/** 只能當主食的菜（白飯、薯條…）：不算道數，組合缺主食時自動加入 */
export function isStapleBase(d: DishRoles): boolean {
  return d.is_staple && d.protein === 0 && d.veg === 0 && !d.is_soup;
}

/** 分組與顯示用的主要角色 */
export const GROUPS = ["protein", "veg", "soup", "staple", "other"] as const;
export type Group = (typeof GROUPS)[number];

export const GROUP_LABELS: Record<Group, string> = {
  protein: "蛋白質",
  veg: "蔬菜",
  soup: "湯",
  staple: "主食",
  other: "其他",
};

export const GROUP_EMOJI: Record<Group, string> = {
  protein: "🍗",
  veg: "🥬",
  soup: "🍲",
  staple: "🍚",
  other: "🍽️",
};

/** 湯 -> 主食 -> 蛋白質（蛋白質 >= 蔬菜且 > 0）-> 蔬菜 -> 其他 */
export function primaryGroup(d: DishRoles): Group {
  if (d.is_soup) return "soup";
  if (d.is_staple) return "staple";
  if (d.protein > 0 && d.protein >= d.veg) return "protein";
  if (d.veg > 0) return "veg";
  return "other";
}

export const RATINGS = ["love", "ok", "never", "unrated"] as const;
export type Rating = (typeof RATINGS)[number];

export const RATING_LABELS: Record<Rating, string> = {
  love: "想再吃",
  ok: "普通",
  never: "不再做",
  unrated: "未評分",
};

export const RATING_EMOJI: Record<Rating, string> = {
  love: "😋",
  ok: "🙂",
  never: "🙅",
  unrated: "·",
};

export const DEFAULT_METHODS = ["炒鍋", "電鍋", "烤箱", "燉煮", "氣炸鍋", "水煮", "免開火"] as const;

/** 一次只能做一道菜、需要輪流使用的器具 */
export const OCCUPYING_EQUIPMENT = ["炒鍋", "電鍋", "烤箱", "氣炸鍋"] as const;

export type Nutrition = {
  kcal: number;
  protein: number;
  carbs: number;
  fat: number;
};

export function isRating(value: unknown): value is Rating {
  return typeof value === "string" && (RATINGS as readonly string[]).includes(value);
}
