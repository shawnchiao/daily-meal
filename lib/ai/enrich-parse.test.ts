import { describe, expect, it } from "vitest";
import { parseEnrichment } from "./enrich-parse";

describe("parseEnrichment", () => {
  it("正常結果", () => {
    const r = parseEnrichment(
      JSON.stringify({
        name: "番茄炒蛋",
        category: "main",
        methods: ["炒鍋"],
        ingredients: ["番茄", "雞蛋", "蔥", "番茄"],
        nutrition: { kcal: 250.4, protein: 14, carbs: 10, fat: 17 },
      }),
      "番茄炒蛋",
    );
    expect(r).toEqual({
      name: "番茄炒蛋",
      category: "main",
      methods: ["炒鍋"],
      ingredients: ["番茄", "雞蛋", "蔥"],
      nutrition: { kcal: 250, protein: 14, carbs: 10, fat: 17 },
    });
  });

  it("無效分類降級為 other", () => {
    const r = parseEnrichment(JSON.stringify({ name: "x", category: "dessert" }), "x");
    expect(r.category).toBe("other");
  });

  it("缺欄位與錯誤型別時丟棄無效欄位", () => {
    const r = parseEnrichment(
      JSON.stringify({ category: "soup", methods: "電鍋", ingredients: [1, "蛤蜊"], nutrition: { kcal: -5 } }),
      "蛤蜊湯",
    );
    expect(r).toEqual({ name: "蛤蜊湯", category: "soup", methods: [], ingredients: ["蛤蜊"], nutrition: null });
  });

  it("接受被 code fence 包住的 JSON", () => {
    const r = parseEnrichment('```json\n{"name":"滷肉","category":"main"}\n```', "滷肉");
    expect(r.name).toBe("滷肉");
  });

  it("無法解析的內容丟出錯誤", () => {
    expect(() => parseEnrichment("not json", "x")).toThrow("無法解析");
    expect(() => parseEnrichment("[1,2]", "x")).toThrow("無法解析");
  });
});
