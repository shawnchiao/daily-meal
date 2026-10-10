import { describe, expect, it } from "vitest";
import { parseEnrichment } from "./enrich-parse";
import { mockSauceLists, SAUCE_JSON_SCHEMA } from "./sauce-parse";

describe("醬料通用版", () => {
  it("schema 只有兩個項目清單", () => {
    expect(SAUCE_JSON_SCHEMA.required).toEqual(["required_items", "optional_items"]);
    expect(Object.keys(SAUCE_JSON_SCHEMA.properties)).toEqual(["required_items", "optional_items"]);
  });

  it("沿用草稿解析，只取兩個項目清單並去重", () => {
    const d = parseEnrichment(JSON.stringify({ required_items: ["醬油", "糖", "醬油"], optional_items: ["糖", "辣椒"] }), "照燒醬");
    expect(d).toMatchObject({ name: "照燒醬", required_items: ["醬油", "糖"], optional_items: ["辣椒"] });
  });

  it("mock：黑胡椒汁回傳固定的四個清單，[fail] 丟錯", () => {
    expect(mockSauceLists("黑胡椒汁")).toEqual({
      ingredients: ["黑胡椒粒", "洋蔥"],
      optional_ingredients: ["蘑菇"],
      seasonings: ["醬油", "奶油"],
      optional_seasonings: ["糖"],
    });
    expect(() => mockSauceLists("蘑菇醬[fail]")).toThrow("mock failure");
  });
});
