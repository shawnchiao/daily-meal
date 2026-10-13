import { describe, expect, it } from "vitest";
import { librarySauces, seasoningCandidates, versionSummary } from "./library";
import type { Sauce } from "./queries";

const version = (seasonings: string[] = []) => ({
  id: "v",
  label: "通用版",
  ingredients: [],
  optional_ingredients: [],
  seasonings,
  optional_seasonings: [],
  notes: null,
});
const sauce = (id: string, name: string, usage = 0): Sauce => ({ id, name, defaultVersionId: "v", versions: [version()], usage });
const dish = (id: string) => ({ id, name: `菜${id}` });

describe("librarySauces", () => {
  const sauces = [sauce("wafu", "和風醬", 3), sauce("vin", "油醋醬 A", 1), sauce("salsa", "莎莎醬", 1), sauce("pepper", "黑胡椒汁")];
  const list = librarySauces(sauces, [
    { sauceId: "wafu", itemName: "沙拉醬", dish: dish("1") },
    { sauceId: "wafu", itemName: "沙拉醬", dish: dish("2") },
    { sauceId: "vin", itemName: "沙拉醬", dish: dish("3") },
    { sauceId: "wafu", itemName: "沾醬", dish: dish("4") },
    { sauceId: "wafu", itemName: "和風醬", dish: dish("1") },
    { sauceId: "salsa", itemName: " 莎莎醬 ", dish: dish("5") },
  ]);
  const byId = (id: string) => list.find((s) => s.id === id)!;

  it("每份醬料只列一次，即使用在多個調料上", () => {
    expect(list.map((s) => s.id).sort()).toEqual(["pepper", "salsa", "vin", "wafu"]);
  });

  it("categories 列出用在哪些調料，不含與醬料同名的", () => {
    expect(byId("wafu").categories).toEqual(["沙拉醬", "沾醬"].sort((a, b) => a.localeCompare(b, "zh-Hant")));
    expect(byId("salsa").categories).toEqual([]);
  });

  it("dishes 不重複列出在用的菜", () => {
    expect(byId("wafu").dishes.map((d) => d.id)).toEqual(["1", "2", "4"]);
  });

  it("有菜在用的依名稱排序在前，沒有菜在用的放最後", () => {
    expect(list.at(-1)).toMatchObject({ name: "黑胡椒汁", dishes: [] });
    const used = list.slice(0, -1).map((s) => s.name);
    expect(used).toEqual([...used].sort((a, b) => a.localeCompare(b, "zh-Hant")));
  });

  it("沒有醬料時回傳空陣列", () => {
    expect(librarySauces([], [])).toEqual([]);
  });
});

describe("versionSummary", () => {
  it("先列食材與必備調料，超過上限時省略", () => {
    expect(versionSummary({ ...version(["醬油", "味醂"]), ingredients: ["洋蔥"] })).toBe("洋蔥、醬油、味醂");
    expect(versionSummary(version(["a", "b", "c", "d", "e", "f", "g"]), 3)).toBe("a、b、c…");
    expect(versionSummary(version())).toBe("還沒有內容");
  });
});

describe("seasoningCandidates", () => {
  const dishes = [
    { id: "1", name: "紅燒肉", seasonings: ["醬油", "冰糖"], optional_seasonings: [] },
    { id: "2", name: "滷豆腐", seasonings: ["醬油"], optional_seasonings: ["辣椒"] },
    { id: "3", name: "蕃茄炒蛋", seasonings: [], optional_seasonings: ["醬油", "糖"] },
    { id: "4", name: "莎莎醬炒飯", seasonings: ["Salsa"], optional_seasonings: [] },
  ];
  const result = seasoningCandidates(dishes, [{ id: "s1", name: " salsa " }]);

  it("必備與可加合併計數，依菜數再依名稱排序", () => {
    expect(result[0]).toEqual({ name: "醬油", dishes: [{ id: "1", name: "紅燒肉" }, { id: "2", name: "滷豆腐" }, { id: "3", name: "蕃茄炒蛋" }] });
    const rest = result.slice(1).map((c) => c.name);
    expect(rest).toEqual([...rest].sort((a, b) => a.localeCompare(b, "zh-Hant")));
  });

  it("同名醬料（不分大小寫、忽略空白）標記 existingSauceId", () => {
    expect(result.find((c) => c.name === "Salsa")).toMatchObject({ existingSauceId: "s1" });
    expect(result.find((c) => c.name === "醬油")).not.toHaveProperty("existingSauceId");
  });
});
