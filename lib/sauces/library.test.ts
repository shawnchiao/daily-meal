import { describe, expect, it } from "vitest";
import { groupSauceLibrary, seasoningCandidates, UNUSED_GROUP, versionSummary } from "./library";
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

describe("groupSauceLibrary", () => {
  const sauces = [sauce("wafu", "和風醬", 3), sauce("vin", "油醋醬 A", 1), sauce("salsa", "莎莎醬", 1), sauce("pepper", "黑胡椒汁")];
  const groups = groupSauceLibrary(sauces, [
    { sauceId: "wafu", itemName: "沙拉醬", dish: dish("1") },
    { sauceId: "wafu", itemName: "沙拉醬", dish: dish("2") },
    { sauceId: "vin", itemName: "沙拉醬", dish: dish("3") },
    { sauceId: "wafu", itemName: "沾醬", dish: dish("4") },
    { sauceId: "salsa", itemName: "莎莎醬", dish: dish("5") },
  ]);
  const names = groups.map((g) => [g.category, g.sauces.map((s) => s.name)]);

  it("同一類別的多份醬料、一份醬料在多個類別、同名自成一類", () => {
    expect(names).toContainEqual(["沙拉醬", ["和風醬", "油醋醬 A"].sort((a, b) => a.localeCompare(b, "zh-Hant"))]);
    expect(names).toContainEqual(["沾醬", ["和風醬"]]);
    expect(names).toContainEqual(["莎莎醬", ["莎莎醬"]]);
  });

  it("同一類別多道菜只列一次醬料，dishes 列出該類別的菜", () => {
    const salad = groups.find((g) => g.category === "沙拉醬")!;
    const wafu = salad.sauces.find((s) => s.id === "wafu")!;
    expect(salad.sauces.filter((s) => s.id === "wafu")).toHaveLength(1);
    expect(wafu.dishes.map((d) => d.id)).toEqual(["1", "2"]);
    expect(groups.find((g) => g.category === "沾醬")!.sauces[0].dishes.map((d) => d.id)).toEqual(["4"]);
  });

  it("沒有菜在用的放最後，類別依名稱排序", () => {
    expect(groups.at(-1)).toMatchObject({ category: UNUSED_GROUP, sauces: [{ name: "黑胡椒汁", dishes: [] }] });
    const categories = groups.slice(0, -1).map((g) => g.category);
    expect(categories).toEqual([...categories].sort((a, b) => a.localeCompare(b, "zh-Hant")));
  });

  it("沒有醬料時回傳空陣列", () => {
    expect(groupSauceLibrary([], [])).toEqual([]);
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
