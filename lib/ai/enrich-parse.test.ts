import { describe, expect, it } from "vitest";
import { parseEnrichment } from "./enrich-parse";

describe("parseEnrichment", () => {
  it("正常結果", () => {
    const r = parseEnrichment(
      JSON.stringify({
        name: "涼拌沙拉",
        protein: 0,
        veg: 1,
        is_staple: false,
        is_soup: false,
        is_quick: true,
        methods: ["免開火"],
        ingredients: ["生菜"],
        optional_ingredients: ["小黃瓜", "番茄", "玉米粒"],
        seasonings: ["沙拉醬"],
        optional_seasonings: ["黑胡椒"],
        nutrition: { kcal: 150.4, protein: 3, carbs: 10, fat: 11 },
      }),
      "涼拌沙拉",
    );
    expect(r).toEqual({
      name: "涼拌沙拉",
      protein: 0,
      veg: 1,
      is_staple: false,
      is_soup: false,
      is_quick: true,
      methods: ["免開火"],
      ingredients: ["生菜"],
      optional_ingredients: ["小黃瓜", "番茄", "玉米粒"],
      seasonings: ["沙拉醬"],
      optional_seasonings: ["黑胡椒"],
      nutrition: { kcal: 150, protein: 3, carbs: 10, fat: 11 },
    });
  });

  it("份量 snap：0.3 -> 半份、2 -> 一份、負數 -> 無", () => {
    expect(parseEnrichment(JSON.stringify({ protein: 0.3, veg: 2 }), "x")).toMatchObject({ protein: 0.5, veg: 1 });
    expect(parseEnrichment(JSON.stringify({ protein: -1, veg: "abc" }), "x")).toMatchObject({ protein: 0, veg: 0 });
  });

  it("同一項食材同時在必備與可加時只留在必備", () => {
    const r = parseEnrichment(JSON.stringify({ ingredients: ["番茄", "雞蛋"], optional_ingredients: ["番茄", "蔥"] }), "x");
    expect(r.ingredients).toEqual(["番茄", "雞蛋"]);
    expect(r.optional_ingredients).toEqual(["蔥"]);
  });

  it("調料與食材重複時只留在食材、必備優先於可加；缺少調料時為空陣列", () => {
    const r = parseEnrichment(
      JSON.stringify({
        ingredients: ["蒜苗", "蒜頭"],
        optional_ingredients: ["辣椒"],
        seasonings: ["蒜頭", "辣椒", "醬油"],
        optional_seasonings: ["醬油", "白胡椒"],
      }),
      "x",
    );
    expect(r.ingredients).toEqual(["蒜苗", "蒜頭"]);
    expect(r.seasonings).toEqual(["醬油"]);
    expect(r.optional_seasonings).toEqual(["白胡椒"]);
    expect(parseEnrichment(JSON.stringify({ name: "白飯" }), "x")).toMatchObject({ seasonings: [], optional_seasonings: [] });
  });

  it("忽略舊的 category 與其他未知欄位", () => {
    const r = parseEnrichment(JSON.stringify({ name: "蛤蜊湯", category: "soup", foo: 1, is_soup: true }), "x");
    expect(r).not.toHaveProperty("category");
    expect(r).not.toHaveProperty("foo");
    expect(r.is_soup).toBe(true);
  });

  it("缺欄位與錯誤型別時丟棄無效欄位", () => {
    const r = parseEnrichment(JSON.stringify({ methods: "電鍋", ingredients: [1, "蛤蜊"], nutrition: { kcal: -5 }, is_quick: "yes" }), "蛤蜊湯");
    expect(r).toMatchObject({ name: "蛤蜊湯", methods: [], ingredients: ["蛤蜊"], nutrition: null, is_quick: false });
  });

  it("接受被 code fence 包住的 JSON", () => {
    expect(parseEnrichment('```json\n{"name":"滷肉"}\n```', "滷肉").name).toBe("滷肉");
  });

  it("無法解析的內容丟出錯誤", () => {
    expect(() => parseEnrichment("not json", "x")).toThrow("無法解析");
    expect(() => parseEnrichment("[1,2]", "x")).toThrow("無法解析");
  });
});
