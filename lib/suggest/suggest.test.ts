import { describe, expect, it } from "vitest";
import { addDays } from "@/lib/dates";
import { findConflict } from "./conflict";
import { seededRng } from "./random";
import {
  buildPools,
  candidates,
  dishWeight,
  missingSlots,
  replaceInCombo,
  suggestCombos,
  type SuggestDish,
} from "./suggest";

const TODAY = "2026-10-09";
let n = 0;
function dish(partial: Partial<SuggestDish> & Pick<SuggestDish, "category">): SuggestDish {
  n += 1;
  return {
    id: `d${n}`,
    name: `菜${n}`,
    methods: [],
    rating: "unrated",
    lastEaten: null,
    ...partial,
  };
}
const ago = (days: number) => addDays(TODAY, -days);

function menu() {
  return [
    dish({ category: "main" }),
    dish({ category: "main" }),
    dish({ category: "main" }),
    dish({ category: "veg" }),
    dish({ category: "veg" }),
    dish({ category: "veg" }),
    dish({ category: "soup" }),
    dish({ category: "soup" }),
    dish({ category: "staple" }),
  ];
}

describe("推薦晚餐組合", () => {
  it("菜夠多時回傳 3 組，每組主菜＋蔬菜＋湯，組內不重複", () => {
    const combos = suggestCombos(menu(), TODAY, seededRng(1));
    expect(combos).toHaveLength(3);
    for (const c of combos) {
      expect(c.dishes.map((d) => d.slot)).toEqual(["main", "veg", "soup"]);
      expect(c.dishes.map((d) => d.dish.category)).toEqual(["main", "veg", "soup"]);
      expect(new Set(c.dishes.map((d) => d.dish.id)).size).toBe(c.dishes.length);
    }
  });

  it("沒有湯類菜色時只有主菜與蔬菜", () => {
    const combos = suggestCombos(
      menu().filter((d) => d.category !== "soup"),
      TODAY,
      seededRng(2),
    );
    expect(combos.length).toBeGreaterThan(0);
    for (const c of combos) expect(c.dishes.map((d) => d.slot)).toEqual(["main", "veg"]);
  });

  it("主食不列入推薦", () => {
    const combos = suggestCombos(menu(), TODAY, seededRng(3));
    expect(combos.flatMap((c) => c.dishes).some((d) => d.dish.category === "staple")).toBe(false);
  });

  it("缺少主菜或蔬菜時回傳空陣列並指出缺少的分類", () => {
    const onlyMain = [dish({ category: "main" })];
    expect(suggestCombos(onlyMain, TODAY, seededRng(4))).toEqual([]);
    expect(missingSlots(buildPools(onlyMain, TODAY))).toEqual(["veg"]);
    expect(missingSlots(buildPools([], TODAY))).toEqual(["main", "veg"]);
  });
});

describe("推薦排序依據", () => {
  it("好吃且很久沒吃的菜被抽中的機率明顯較高", () => {
    const loved = dish({ category: "main", rating: "love", lastEaten: ago(30) });
    const meh = dish({ category: "main", rating: "ok", lastEaten: ago(5) });
    const veg = dish({ category: "veg" });
    const rng = seededRng(42);
    let lovedCount = 0;
    const trials = 2000;
    for (let i = 0; i < trials; i++) {
      const [combo] = suggestCombos([loved, meh, veg], TODAY, rng, 1);
      if (combo.dishes[0].dish.id === loved.id) lovedCount += 1;
    }
    expect(lovedCount / trials).toBeGreaterThan(0.85);
  });

  it("2 天前吃過的普通菜不會被推薦", () => {
    const loved = dish({ category: "main", rating: "love", lastEaten: ago(30) });
    const recent = dish({ category: "main", rating: "ok", lastEaten: ago(2) });
    expect(candidates([loved, recent], "main", TODAY).map((d) => d.id)).toEqual([loved.id]);
  });

  it("從未吃過的菜可以被推薦，並視為很久沒吃", () => {
    const fresh = dish({ category: "main" });
    const old = dish({ category: "main", lastEaten: ago(30) });
    expect(candidates([fresh], "main", TODAY)).toHaveLength(1);
    expect(dishWeight(fresh, TODAY)).toBe(dishWeight(old, TODAY));
  });

  it("隨機性：不同種子產生不同的組合", () => {
    const dishes = menu();
    const keys = new Set(
      Array.from({ length: 10 }, (_, i) =>
        suggestCombos(dishes, TODAY, seededRng(100 + i), 1)[0]
          .dishes.map((d) => d.dish.id)
          .join(),
      ),
    );
    expect(keys.size).toBeGreaterThan(1);
  });
});

describe("排除不適合的菜", () => {
  it("不再做的菜不會出現", () => {
    const never = dish({ category: "main", rating: "never" });
    const ok = dish({ category: "main" });
    const veg = dish({ category: "veg" });
    for (let s = 0; s < 50; s++) {
      const combos = suggestCombos([never, ok, veg], TODAY, seededRng(s));
      expect(combos.flatMap((c) => c.dishes).some((d) => d.dish.id === never.id)).toBe(false);
    }
  });

  it("昨天吃過的菜不出現在今天的推薦", () => {
    const yesterday = dish({ category: "veg", lastEaten: ago(1) });
    const other = dish({ category: "veg", lastEaten: ago(10) });
    expect(candidates([yesterday, other], "veg", TODAY).map((d) => d.id)).toEqual([other.id]);
  });

  it("該分類只剩最近吃過的菜時放寬限制", () => {
    const onlySoup = dish({ category: "soup", lastEaten: ago(1) });
    expect(candidates([onlySoup], "soup", TODAY)).toEqual([onlySoup]);
    const combos = suggestCombos([dish({ category: "main" }), dish({ category: "veg" }), onlySoup], TODAY, seededRng(5));
    expect(combos[0].dishes.map((d) => d.dish.id)).toContain(onlySoup.id);
  });

  it("放寬時仍排除不再做", () => {
    const never = dish({ category: "soup", rating: "never", lastEaten: ago(20) });
    expect(candidates([never], "soup", TODAY)).toEqual([]);
  });
});

describe("換這道", () => {
  it("以同分類的菜取代，其他菜不變", () => {
    const dishes = menu();
    const rng = seededRng(7);
    const [combo] = suggestCombos(dishes, TODAY, rng, 1);
    const next = replaceInCombo(combo, "veg", dishes, TODAY, rng)!;
    const before = Object.fromEntries(combo.dishes.map((d) => [d.slot, d.dish.id]));
    const after = Object.fromEntries(next.dishes.map((d) => [d.slot, d.dish.id]));
    expect(after.main).toBe(before.main);
    expect(after.soup).toBe(before.soup);
    expect(after.veg).not.toBe(before.veg);
    expect(next.dishes.find((d) => d.slot === "veg")!.dish.category).toBe("veg");
  });

  it("沒有其他同分類的菜時回傳 null", () => {
    const dishes = [dish({ category: "main" }), dish({ category: "veg" })];
    const [combo] = suggestCombos(dishes, TODAY, seededRng(8), 1);
    expect(replaceInCombo(combo, "veg", dishes, TODAY, seededRng(9))).toBeNull();
  });
});

describe("器具衝突", () => {
  it("兩道都只能用炒鍋時有衝突", () => {
    expect(findConflict([{ methods: ["炒鍋"] }, { methods: ["炒鍋"] }])).toEqual({ equipment: "炒鍋" });
  });

  it("其中一道可用電鍋就不算衝突", () => {
    expect(findConflict([{ methods: ["炒鍋", "電鍋"] }, { methods: ["炒鍋"] }])).toBeNull();
  });

  it("不占器具的做法或未設定做法的菜不參與衝突", () => {
    expect(findConflict([{ methods: ["炒鍋"] }, { methods: ["炒鍋", "免開火"] }])).toBeNull();
    expect(findConflict([{ methods: ["炒鍋"] }, { methods: [] }])).toBeNull();
    expect(findConflict([{ methods: ["炒鍋"] }, { methods: ["燉煮"] }])).toBeNull();
  });

  it("三道菜無法分配到不同器具時有衝突", () => {
    expect(findConflict([{ methods: ["炒鍋"] }, { methods: ["炒鍋", "電鍋"] }, { methods: ["電鍋"] }])).not.toBeNull();
  });

  it("優先推薦沒有衝突的組合", () => {
    const dishes = [
      dish({ category: "main", methods: ["炒鍋"] }),
      dish({ category: "main", methods: ["電鍋"] }),
      dish({ category: "veg", methods: ["炒鍋"] }),
      dish({ category: "veg", methods: ["烤箱"] }),
    ];
    for (let s = 0; s < 30; s++) {
      const combos = suggestCombos(dishes, TODAY, seededRng(s));
      const firstConflict = combos.findIndex((c) => c.conflict);
      const lastClean = combos.map((c) => !c.conflict).lastIndexOf(true);
      if (firstConflict >= 0) expect(lastClean).toBeLessThan(firstConflict);
      expect(combos[0].conflict).toBeNull();
    }
  });
});
