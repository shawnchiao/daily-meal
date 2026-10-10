import type { DishRoles } from "./meta";

type Filterable = DishRoles & {
  name: string;
  methods: string[];
  ingredients: string[];
  optional_ingredients: string[];
  seasonings: string[];
  optional_seasonings: string[];
  rating: string;
};

export const ROLE_FILTERS = [
  { value: "all", label: "全部" },
  { value: "protein", label: "蛋白質" },
  { value: "veg", label: "蔬菜" },
  { value: "staple", label: "主食" },
  { value: "soup", label: "湯" },
  { value: "quick", label: "快速補一道" },
] as const;

export type RoleFilter = (typeof ROLE_FILTERS)[number]["value"];

function matchesRole(d: DishRoles, role: string | undefined) {
  switch (role) {
    case "protein":
      return d.protein > 0;
    case "veg":
      return d.veg > 0;
    case "staple":
      return d.is_staple;
    case "soup":
      return d.is_soup;
    case "quick":
      return d.is_quick;
    default:
      return true;
  }
}

export type DishFilter = { query?: string; role?: string; method?: string; rating?: string };

/** 依名稱／食材（必備或可加）／調料關鍵字、角色、烹飪方式、評分篩選；條件同時成立 */
export function filterDishes<T extends Filterable>(dishes: T[], filter: DishFilter): T[] {
  const q = filter.query?.trim().toLowerCase() ?? "";
  return dishes.filter(
    (d) =>
      (!q ||
        d.name.toLowerCase().includes(q) ||
        [...d.ingredients, ...d.optional_ingredients, ...d.seasonings, ...d.optional_seasonings].some((i) => i.toLowerCase().includes(q))) &&
      matchesRole(d, filter.role) &&
      (!filter.method || d.methods.includes(filter.method)) &&
      (!filter.rating || d.rating === filter.rating),
  );
}
