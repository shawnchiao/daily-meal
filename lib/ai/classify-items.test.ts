import { describe, expect, it } from "vitest";
import { applyClassification, classifyRequest, listItems } from "./classify-items";

const chicken = {
  name: "麻油雞",
  ingredients: ["雞肉", "麻油"],
  optional_ingredients: ["高麗菜", "辣椒"],
  seasonings: ["老薑", "米酒"],
  optional_seasonings: ["沙拉油"],
};

describe("classifyRequest", () => {
  it("每個項目兩題，編號依必備食材、可加食材、必備調料、可加調料的順序", () => {
    const { state, questions } = classifyRequest("麻油雞", chicken);
    expect(listItems(chicken).map((it) => it.name)).toEqual(["雞肉", "麻油", "高麗菜", "辣椒", "老薑", "米酒", "沙拉油"]);
    expect(state).toEqual({ dish: "麻油雞", items: "雞肉、麻油、高麗菜、辣椒、老薑、米酒、沙拉油" });
    expect(Object.keys(questions)).toHaveLength(14);
    expect(questions.kind_1).toMatchObject({ type: "choice", instructions: expect.stringContaining("「麻油」") });
    expect(questions.required_3).toMatchObject({ type: "noul", instructions: expect.stringContaining("「辣椒」") });
  });
});

describe("applyClassification", () => {
  it("種類與必要性在信心足夠時採用決策模型，omit 移除", () => {
    const r = applyClassification(chicken, {
      kind_1: { choice: "seasoning", confidence: 0.9 }, // 麻油：必備食材 -> 調料
      required_1: { noul: 0.94 }, //                         仍是必備
      kind_3: { choice: "seasoning", confidence: 0.8 }, // 辣椒：可加食材 -> 調料
      required_3: { noul: 0.2 }, //                          仍是可加
      required_5: { noul: 0.1 }, //                          米酒：必備調料 -> 可加調料
      kind_6: { choice: "omit", confidence: 0.95 }, //      沙拉油：移除
    });
    expect(r).toEqual({
      ...chicken,
      ingredients: ["雞肉"],
      optional_ingredients: ["高麗菜"],
      seasonings: ["麻油", "老薑"],
      optional_seasonings: ["辣椒", "米酒"],
    });
  });

  it("信心不足時保留文字模型的分類", () => {
    const r = applyClassification(chicken, {
      kind_1: { choice: "seasoning", confidence: 0.34 },
      required_4: { noul: 0.5 },
    });
    expect(r).toEqual(chicken);
  });

  it("缺答案或答案無效時沿用文字模型的分類", () => {
    expect(applyClassification(chicken, {})).toEqual(chicken);
    expect(
      applyClassification(chicken, { kind_0: { choice: "dessert", confidence: 0.99 }, kind_2: { choice: "omit" }, required_0: { noul: "yes" } }),
    ).toEqual(chicken);
  });
});
