import { describe, expect, it } from "vitest";
import { parseDishInput, splitDishItems, type DishInput } from "./schema";

describe("splitDishItems", () => {
  it("各自去重，同名只保留在必備", () => {
    expect(splitDishItems(["生菜", "沙拉醬", "生菜"], ["番茄", "生菜", "番茄", " 小黃瓜 "])).toEqual({
      ingredients: ["生菜", "沙拉醬"],
      optional_ingredients: ["番茄", "小黃瓜"],
      seasonings: [],
      optional_seasonings: [],
    });
  });

  it("調料與食材重複時只留在食材", () => {
    expect(splitDishItems(["豬五花", "蔥"], ["香菇"], ["醬油", "蔥", "香菇", "醬油", " 八角 "], ["辣椒", "八角", "蔥"])).toEqual({
      ingredients: ["豬五花", "蔥"],
      optional_ingredients: ["香菇"],
      seasonings: ["醬油", "八角"],
      optional_seasonings: ["辣椒"],
    });
  });
});

describe("parseDishInput", () => {
  const base = { name: "涼拌沙拉" } as DishInput;

  it("只填名稱時使用預設角色", () => {
    const r = parseDishInput(base);
    expect(r.success && r.data).toMatchObject({ protein: 0, veg: 0, is_staple: false, is_soup: false, is_quick: false });
  });

  it("儲存時調料與食材重複只留在食材", () => {
    const r = parseDishInput({ ...base, ingredients: ["蔥"], seasonings: ["蔥", "醬油"], optional_seasonings: ["醬油", "白胡椒"] });
    expect(r.success && r.data).toMatchObject({ ingredients: ["蔥"], seasonings: ["醬油"], optional_seasonings: ["白胡椒"] });
  });

  it("拒絕不允許的份量", () => {
    expect(parseDishInput({ ...base, veg: 0.3 }).success).toBe(false);
    expect(parseDishInput({ ...base, veg: 0.5 }).success).toBe(true);
  });
});
