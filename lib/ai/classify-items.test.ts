import { describe, expect, it } from "vitest";
import { applyClassification, classifyRequest, listItems } from "./classify-items";

const beef = {
  name: "蔥爆牛肉",
  ingredients: ["牛肉", "蔥"],
  optional_ingredients: ["洋蔥", "辣椒"],
  seasonings: ["醬油", "沙拉油"],
};

describe("classifyRequest", () => {
  it("每個項目一題，編號依必備、可加、調料的順序", () => {
    const { state, questions } = classifyRequest("蔥爆牛肉", beef);
    expect(listItems(beef)).toEqual(["牛肉", "蔥", "洋蔥", "辣椒", "醬油", "沙拉油"]);
    expect(state).toEqual({ dish: "蔥爆牛肉", items: "牛肉、蔥、洋蔥、辣椒、醬油、沙拉油" });
    expect(Object.keys(questions)).toEqual(["item_0", "item_1", "item_2", "item_3", "item_4", "item_5"]);
    expect(questions.item_3).toMatchObject({ type: "choice", instructions: expect.stringContaining("「辣椒」") });
  });
});

describe("applyClassification", () => {
  it("高信心時採用決策模型的分類，omit 移除", () => {
    const r = applyClassification(beef, {
      item_0: { choice: "required", confidence: 0.98 },
      item_1: { choice: "required", confidence: 0.9 },
      item_2: { choice: "optional", confidence: 0.8 },
      item_3: { choice: "seasoning", confidence: 0.95 },
      item_4: { choice: "seasoning", confidence: 0.99 },
      item_5: { choice: "omit", confidence: 0.9 },
    });
    expect(r).toEqual({ ...beef, optional_ingredients: ["洋蔥"], seasonings: ["辣椒", "醬油"] });
  });

  it("低信心時保留文字模型的分類", () => {
    const r = applyClassification(beef, { item_3: { choice: "seasoning", confidence: 0.4 } });
    expect(r.optional_ingredients).toEqual(["洋蔥", "辣椒"]);
  });

  it("缺答案或答案無效時沿用文字模型的分類", () => {
    expect(applyClassification(beef, {})).toEqual(beef);
    expect(applyClassification(beef, { item_0: { choice: "dessert", confidence: 0.99 }, item_1: { choice: "omit" } })).toEqual(beef);
  });
});
