import { describe, expect, it } from "vitest";
import { filterDishes } from "./filter";

const base = { methods: [] as string[], ingredients: [] as string[], rating: "unrated", category: "other" };
const dishes = [
  { ...base, name: "麻婆豆腐", category: "main", methods: ["炒鍋"], ingredients: ["豆腐", "絞肉"] },
  { ...base, name: "皮蛋拌豆腐", category: "veg", methods: ["免開火"], ingredients: ["豆腐", "皮蛋"] },
  { ...base, name: "味噌湯", category: "soup", methods: ["水煮"], ingredients: ["嫩豆腐", "海帶芽"] },
  { ...base, name: "電鍋滷肉", category: "main", methods: ["電鍋"], ingredients: ["五花肉"], rating: "love" },
];

describe("filterDishes", () => {
  it("依名稱或食材搜尋", () => {
    expect(filterDishes(dishes, { query: "豆腐" }).map((d) => d.name)).toEqual([
      "麻婆豆腐",
      "皮蛋拌豆腐",
      "味噌湯",
    ]);
  });

  it("組合篩選", () => {
    expect(filterDishes(dishes, { category: "main", method: "電鍋" }).map((d) => d.name)).toEqual(["電鍋滷肉"]);
    expect(filterDishes(dishes, { category: "main", rating: "love" }).map((d) => d.name)).toEqual(["電鍋滷肉"]);
  });

  it("全部分類不篩選", () => {
    expect(filterDishes(dishes, { category: "all" })).toHaveLength(4);
  });
});
