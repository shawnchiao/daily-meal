import { describe, expect, it } from "vitest";
import { IMPORT_LIMIT, splitDishNames } from "./split";

describe("splitDishNames", () => {
  it("以頓號、逗號、換行分隔", () => {
    expect(splitDishNames("三杯雞、麻婆豆腐,蛤蜊湯\n番茄炒蛋，滷肉").names).toEqual([
      "三杯雞",
      "麻婆豆腐",
      "蛤蜊湯",
      "番茄炒蛋",
      "滷肉",
    ]);
  });

  it("去除空白、編號、項目符號與重複", () => {
    expect(splitDishNames("1. 三杯雞\n2) 滷肉\n- 三杯雞\n  • 燙青菜  \n\n").names).toEqual([
      "三杯雞",
      "滷肉",
      "燙青菜",
    ]);
  });

  it("超過上限只保留前 50 道並回報剩餘數量", () => {
    const text = Array.from({ length: 53 }, (_, i) => `菜${i + 1}`).join("\n");
    const { names, truncated } = splitDishNames(text);
    expect(names).toHaveLength(IMPORT_LIMIT);
    expect(names.at(-1)).toBe("菜50");
    expect(truncated).toBe(3);
  });

  it("空字串", () => {
    expect(splitDishNames("  \n ")).toEqual({ names: [], truncated: 0 });
  });
});
