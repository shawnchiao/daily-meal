import { describe, expect, it } from "vitest";
import { parseDishInput, splitIngredients, type DishInput } from "./schema";

describe("splitIngredients", () => {
  it("各自去重，同名只保留在必備", () => {
    expect(splitIngredients(["生菜", "沙拉醬", "生菜"], ["番茄", "生菜", "番茄", " 小黃瓜 "])).toEqual({
      ingredients: ["生菜", "沙拉醬"],
      optional_ingredients: ["番茄", "小黃瓜"],
    });
  });
});

describe("parseDishInput", () => {
  const base = { name: "涼拌沙拉" } as DishInput;

  it("只填名稱時使用預設角色", () => {
    const r = parseDishInput(base);
    expect(r.success && r.data).toMatchObject({ protein: 0, veg: 0, is_staple: false, is_soup: false, is_quick: false });
  });

  it("拒絕不允許的份量", () => {
    expect(parseDishInput({ ...base, veg: 0.3 }).success).toBe(false);
    expect(parseDishInput({ ...base, veg: 0.5 }).success).toBe(true);
  });
});
