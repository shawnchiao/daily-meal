export const CATEGORIES = ["main", "veg", "soup", "staple", "other"] as const;
export type Category = (typeof CATEGORIES)[number];

export const CATEGORY_LABELS: Record<Category, string> = {
  staple: "主食",
  main: "主菜",
  veg: "蔬菜",
  soup: "湯",
  other: "其他",
};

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

export function isCategory(value: unknown): value is Category {
  return typeof value === "string" && (CATEGORIES as readonly string[]).includes(value);
}

export function isRating(value: unknown): value is Rating {
  return typeof value === "string" && (RATINGS as readonly string[]).includes(value);
}

export const CATEGORY_EMOJI: Record<Category, string> = {
  main: "🍗",
  veg: "🥬",
  soup: "🍲",
  staple: "🍚",
  other: "🍽️",
};
