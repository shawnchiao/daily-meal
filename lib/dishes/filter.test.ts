import { describe, expect, it } from "vitest";
import { DEFAULT_ROLES } from "./meta";
import { filterDishes } from "./filter";

const base = { ...DEFAULT_ROLES, methods: [] as string[], ingredients: [] as string[], optional_ingredients: [] as string[], seasonings: [] as string[], optional_seasonings: [] as string[], rating: "unrated" };
const dishes = [
  { ...base, name: "麻婆豆腐", protein: 1, methods: ["炒鍋"], ingredients: ["豆腐", "絞肉"] },
  { ...base, name: "涼拌沙拉", veg: 1, is_quick: true, methods: ["免開火"], ingredients: ["生菜", "沙拉醬"], optional_ingredients: ["番茄"] },
  { ...base, name: "味噌湯", protein: 0.5, is_soup: true, methods: ["水煮"], ingredients: ["嫩豆腐"] },
  { ...base, name: "電鍋滷肉", protein: 1, methods: ["電鍋"], ingredients: ["五花肉"], rating: "love" },
  { ...base, name: "紅燒肉", protein: 1, methods: ["燉煮"], ingredients: ["豬五花"], seasonings: ["醬油", "冰糖", "八角"], optional_seasonings: ["白胡椒"] },
  { ...base, name: "白飯", is_staple: true, methods: ["電鍋"], ingredients: ["米"] },
];
const names = (r: { name: string }[]) => r.map((d) => d.name);

describe("filterDishes", () => {
  it("依名稱或食材搜尋，包含可加食材", () => {
    expect(names(filterDishes(dishes, { query: "豆腐" }))).toEqual(["麻婆豆腐", "味噌湯"]);
    expect(names(filterDishes(dishes, { query: "番茄" }))).toEqual(["涼拌沙拉"]);
  });

  it("依調料搜尋：搜八角找到紅燒肉", () => {
    expect(names(filterDishes(dishes, { query: "八角" }))).toEqual(["紅燒肉"]);
    expect(names(filterDishes(dishes, { query: "白胡椒" }))).toEqual(["紅燒肉"]);
  });

  it("角色篩選", () => {
    expect(names(filterDishes(dishes, { role: "protein" }))).toEqual(["麻婆豆腐", "味噌湯", "電鍋滷肉", "紅燒肉"]);
    expect(names(filterDishes(dishes, { role: "quick" }))).toEqual(["涼拌沙拉"]);
    expect(names(filterDishes(dishes, { role: "staple" }))).toEqual(["白飯"]);
    expect(filterDishes(dishes, { role: "all" })).toHaveLength(6);
  });

  it("組合篩選", () => {
    expect(names(filterDishes(dishes, { role: "protein", method: "電鍋" }))).toEqual(["電鍋滷肉"]);
    expect(names(filterDishes(dishes, { role: "protein", rating: "love" }))).toEqual(["電鍋滷肉"]);
  });
});
