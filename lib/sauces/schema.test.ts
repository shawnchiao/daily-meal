import { describe, expect, it } from "vitest";
import { parseVersionInput, sauceLabel, sauceNameSchema } from "./schema";

describe("sauceLabel", () => {
  it("類別與醬料同名、通用版時只顯示醬料名稱", () => {
    expect(sauceLabel("莎莎醬", "莎莎醬", "通用版")).toBe("莎莎醬");
  });
  it("同名、其他版本時加上版本", () => {
    expect(sauceLabel("黑胡椒汁", "黑胡椒汁", "阿基師版")).toBe("黑胡椒汁 · 阿基師版");
  });
  it("類別不同、通用版時顯示箭頭", () => {
    expect(sauceLabel("辣醬", "是拉差醬", "通用版")).toBe("辣醬 → 是拉差醬");
  });
  it("類別不同、其他版本時顯示完整格式", () => {
    expect(sauceLabel("沙拉醬", "和風醬", "我家版")).toBe("沙拉醬 → 和風醬 · 我家版");
  });
});

describe("名稱與版本驗證", () => {
  it("拒絕空白與過長的名稱", () => {
    expect(sauceNameSchema.safeParse("   ").success).toBe(false);
    expect(sauceNameSchema.safeParse("醬".repeat(41)).success).toBe(false);
    expect(sauceNameSchema.parse(" 和風醬 ")).toBe("和風醬");
  });

  it("四個清單去重，同名只留一處，空白備註為 null", () => {
    const r = parseVersionInput({
      label: " 我家版 ",
      ingredients: ["黑胡椒粒", "洋蔥", "黑胡椒粒"],
      optional_ingredients: ["洋蔥", "蘑菇"],
      seasonings: ["醬油", "奶油"],
      optional_seasonings: ["奶油", "糖"],
      notes: "  ",
    });
    expect(r.success && r.data).toEqual({
      label: "我家版",
      ingredients: ["黑胡椒粒", "洋蔥"],
      optional_ingredients: ["蘑菇"],
      seasonings: ["醬油", "奶油"],
      optional_seasonings: ["糖"],
      notes: null,
    });
  });
});
