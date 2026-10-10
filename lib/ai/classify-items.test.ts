import { describe, expect, it } from "vitest";
import { applyKinds, ClassifyError, classifyRequest, draftItems } from "./classify-items";
import type { EnrichmentDraft } from "./enrich-parse";

const draft: EnrichmentDraft = {
  name: "麻油雞",
  protein: 1,
  veg: 0,
  is_staple: false,
  is_soup: true,
  is_quick: false,
  methods: ["燉煮"],
  required_items: ["雞肉", "麻油", "老薑", "米酒"],
  optional_items: ["高麗菜", "白胡椒", "沙拉油"],
  nutrition: null,
};

describe("classifyRequest", () => {
  it("每個項目一題種類，編號依必備、可加的順序", () => {
    const { state, questions } = classifyRequest(draft);
    expect(draftItems(draft)).toEqual(["雞肉", "麻油", "老薑", "米酒", "高麗菜", "白胡椒", "沙拉油"]);
    expect(state).toEqual({ dish: "麻油雞", items: "雞肉、麻油、老薑、米酒、高麗菜、白胡椒、沙拉油" });
    expect(Object.keys(questions)).toHaveLength(7);
    expect(questions.kind_1).toMatchObject({ type: "choice", instructions: expect.stringContaining("「麻油」") });
  });
});

describe("applyKinds", () => {
  const kinds = (...choices: string[]) => Object.fromEntries(choices.map((choice, i) => [`kind_${i}`, { choice }]));

  it("必要性來自草稿、種類來自決策模型，合併成四個清單，omit 移除", () => {
    const r = applyKinds(draft, kinds("ingredient", "seasoning", "seasoning", "seasoning", "ingredient", "seasoning", "omit"));
    expect(r).toMatchObject({
      name: "麻油雞",
      methods: ["燉煮"],
      ingredients: ["雞肉"],
      optional_ingredients: ["高麗菜"],
      seasonings: ["麻油", "老薑", "米酒"],
      optional_seasonings: ["白胡椒"],
    });
    expect(r).not.toHaveProperty("required_items");
  });

  it("缺答案或答案無效時丟出錯誤", () => {
    expect(() => applyKinds(draft, kinds("ingredient"))).toThrow(ClassifyError);
    expect(() => applyKinds(draft, kinds("ingredient", "dessert", "seasoning", "seasoning", "ingredient", "seasoning", "omit"))).toThrow(
      "「麻油」",
    );
  });

  it("沒有項目時不需要答案", () => {
    expect(applyKinds({ ...draft, required_items: [], optional_items: [] }, {})).toMatchObject({
      ingredients: [],
      seasonings: [],
    });
  });
});
