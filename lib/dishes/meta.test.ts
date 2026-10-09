import { describe, expect, it } from "vitest";
import { DEFAULT_ROLES, isStapleBase, nextPortion, primaryGroup, snapPortion } from "./meta";

const r = (p: Partial<typeof DEFAULT_ROLES>) => ({ ...DEFAULT_ROLES, ...p });

describe("份量", () => {
  it("點一下循環 無 -> 半份 -> 一份 -> 無", () => {
    expect(nextPortion(0)).toBe(0.5);
    expect(nextPortion(0.5)).toBe(1);
    expect(nextPortion(1)).toBe(0);
  });

  it("snap 到最接近的允許值", () => {
    expect(snapPortion(0.3)).toBe(0.5);
    expect(snapPortion(2)).toBe(1);
    expect(snapPortion(-1)).toBe(0);
    expect(snapPortion(0.2)).toBe(0);
    expect(snapPortion("0.5")).toBe(0.5);
    expect(snapPortion(null)).toBe(0);
  });
});

describe("主食基底", () => {
  it("白飯是基底，滷肉飯、湯麵不是", () => {
    expect(isStapleBase(r({ is_staple: true }))).toBe(true);
    expect(isStapleBase(r({ is_staple: true, protein: 1 }))).toBe(false);
    expect(isStapleBase(r({ is_staple: true, is_soup: true }))).toBe(false);
    expect(isStapleBase(r({ protein: 1 }))).toBe(false);
  });
});

describe("primaryGroup", () => {
  it("依 湯 -> 主食 -> 蛋白質 -> 蔬菜 -> 其他 的順序", () => {
    expect(primaryGroup(r({ is_soup: true, protein: 1 }))).toBe("soup");
    expect(primaryGroup(r({ is_staple: true, protein: 1 }))).toBe("staple");
    expect(primaryGroup(r({ protein: 0.5, veg: 0.5 }))).toBe("protein");
    expect(primaryGroup(r({ protein: 0.5, veg: 1 }))).toBe("veg");
    expect(primaryGroup(r({}))).toBe("other");
  });
});
