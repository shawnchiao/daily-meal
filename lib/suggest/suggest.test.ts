import { describe, expect, it } from "vitest";
import { addDays } from "@/lib/dates";
import { DEFAULT_ROLES } from "@/lib/dishes/meta";
import { findConflict } from "./conflict";
import { seededRng } from "./random";
import {
  balance,
  candidatePool,
  dishWeight,
  freshPool,
  baseOptions,
  missingNutrients,
  pickerOptions,
  pickInCombo,
  replaceInCombo,
  setBase,
  suggestCombos,
  type SuggestDish,
} from "./suggest";

const TODAY = "2026-10-10";
const ago = (days: number) => addDays(TODAY, -days);
let n = 0;
function dish(partial: Partial<SuggestDish> = {}): SuggestDish {
  n += 1;
  return { ...DEFAULT_ROLES, id: `d${n}`, name: `菜${n}`, methods: [], rating: "unrated", lastEaten: null, ...partial };
}

const rice = () => dish({ name: "白飯", is_staple: true, is_quick: true });

function menu() {
  return [
    dish({ name: "蕃茄炒蛋", protein: 1, veg: 0.5 }),
    dish({ name: "紅燒肉", protein: 1 }),
    dish({ name: "三杯雞", protein: 1 }),
    dish({ name: "炒高麗菜", veg: 1 }),
    dish({ name: "燙青菜", veg: 1, is_quick: true }),
    dish({ name: "番茄白菜蒸蝦滑", protein: 0.5, veg: 1 }),
    dish({ name: "豚汁", protein: 0.5, veg: 0.5, is_soup: true }),
    dish({ name: "蛤蜊湯", protein: 0.5, is_soup: true }),
    rice(),
  ];
}

describe("道數與組合", () => {
  it.each([2, 3, 4])("選 %i 道時每組剛好 %i 道、不含主食基底，且有 3 組", (count) => {
    const combos = suggestCombos(menu(), TODAY, seededRng(count), count);
    expect(combos).toHaveLength(3);
    for (const c of combos) {
      expect(c.dishes).toHaveLength(count);
      expect(c.dishes.some((d) => d.name === "白飯")).toBe(false);
      expect(new Set(c.dishes.map((d) => d.id)).size).toBe(count);
    }
  });

  it("達標的組合蛋白質與蔬菜都至少一份", () => {
    for (let s = 0; s < 30; s++) {
      for (const c of suggestCombos(menu(), TODAY, seededRng(s), 3)) {
        expect(c.passes).toBe(true);
        expect(c.totals.protein).toBeGreaterThanOrEqual(1);
        expect(c.totals.veg).toBeGreaterThanOrEqual(1);
      }
    }
  });

  it("合計份量：豚汁 + 蕃茄炒蛋 = 蛋白質 1.5、蔬菜 1", () => {
    const tonjiru = dish({ protein: 0.5, veg: 0.5, is_soup: true });
    const egg = dish({ protein: 1, veg: 0.5 });
    const [c] = suggestCombos([tonjiru, egg], TODAY, seededRng(1), 2, 1);
    expect(c.totals).toEqual({ protein: 1.5, veg: 1 });
    expect(c.passes).toBe(true);
  });

  it("最多一道湯、最多一道可當主食", () => {
    const dishes = [
      ...menu(),
      dish({ name: "炒飯", is_staple: true, protein: 0.5, veg: 0.5 }),
      dish({ name: "牛肉麵", is_staple: true, protein: 1, veg: 0.5 }),
      dish({ name: "玉米濃湯", is_soup: true, veg: 0.5 }),
    ];
    for (let s = 0; s < 50; s++) {
      for (const c of suggestCombos(dishes, TODAY, seededRng(s), 4)) {
        expect(c.dishes.filter((d) => d.is_soup).length).toBeLessThanOrEqual(1);
        expect(c.dishes.filter((d) => d.is_staple).length).toBeLessThanOrEqual(1);
      }
    }
  });

  it("沒有湯類菜色時照常推薦", () => {
    const combos = suggestCombos(
      menu().filter((d) => !d.is_soup),
      TODAY,
      seededRng(3),
      3,
    );
    expect(combos.length).toBeGreaterThan(0);
    expect(combos.flatMap((c) => c.dishes).some((d) => d.is_soup)).toBe(false);
  });
});

describe("主食", () => {
  it("沒有可當主食的菜時自動加白飯，有的話就不加", () => {
    const r = rice();
    const egg = dish({ name: "蕃茄炒蛋", protein: 1 });
    const salad = dish({ name: "涼拌沙拉", veg: 1, is_quick: true });
    const noodles = dish({ name: "牛肉麵", is_staple: true, protein: 1, veg: 0.5 });

    const [withRice] = suggestCombos([r, egg, salad], TODAY, seededRng(1), 2, 1);
    expect(withRice.base?.name).toBe("白飯");

    const combos = suggestCombos([r, noodles, salad], TODAY, seededRng(2), 2, 1);
    expect(combos[0].dishes.map((d) => d.name).sort()).toEqual(["涼拌沙拉", "牛肉麵"].sort());
    expect(combos[0].base).toBeNull();
  });

  it("主食基底不會被當成道數之一", () => {
    expect(candidatePool([rice()])).toEqual([]);
  });

  it("菜單沒有主食基底時不顯示主食", () => {
    const [c] = suggestCombos([dish({ protein: 1 }), dish({ veg: 1 })], TODAY, seededRng(4), 2, 1);
    expect(c.base).toBeNull();
    expect(c.passes).toBe(true);
  });
});

describe("快速補一道", () => {
  it("用沙拉補足牛肉麵缺的蔬菜", () => {
    const noodles = dish({ name: "牛肉麵", is_staple: true, protein: 1, veg: 0.5, rating: "love" });
    const salad = dish({ name: "涼拌沙拉", veg: 1, is_quick: true });
    const pork = dish({ name: "紅燒肉", protein: 1 });
    let saladCount = 0;
    for (let s = 0; s < 200; s++) {
      const [c] = suggestCombos([noodles, salad, pork], TODAY, seededRng(s), 2, 1);
      expect(c.passes).toBe(true);
      if (c.dishes.some((d) => d.id === salad.id)) saladCount++;
    }
    expect(saladCount).toBe(200);
  });

  it("昨天吃過的快速補一道仍可推薦，且不受多久沒吃影響", () => {
    const salad = dish({ veg: 1, is_quick: true, lastEaten: ago(1) });
    expect(freshPool([salad], TODAY)).toEqual([salad]);
    expect(dishWeight(salad, TODAY)).toBe(dishWeight({ ...salad, lastEaten: ago(30) }, TODAY));
  });

  it("少推薦全是快速補一道、沒有主角的組合", () => {
    const quickEgg = dish({ name: "荷包蛋", protein: 1, is_quick: true });
    const salad = dish({ name: "涼拌沙拉", veg: 1, is_quick: true });
    const pork = dish({ name: "紅燒肉", protein: 1 });
    const cabbage = dish({ name: "炒高麗菜", veg: 1 });
    const rng = seededRng(9);
    let allQuick = 0;
    for (let i = 0; i < 1000; i++) {
      const [c] = suggestCombos([quickEgg, salad, pork, cabbage], TODAY, rng, 2, 1);
      if (c.dishes.every((d) => d.is_quick)) allQuick++;
    }
    expect(allQuick / 1000).toBeLessThan(0.15);
  });
});

describe("均衡", () => {
  it("balance 越接近 1:1 越高", () => {
    expect(balance({ protein: 2, veg: 2 })).toBe(1);
    expect(balance({ protein: 3, veg: 1 })).toBe(0.5);
    expect(balance({ protein: 0, veg: 0 })).toBe(0);
  });

  it("兩組都達標時，均衡的組合較常被推薦", () => {
    const meats = [dish({ protein: 1 }), dish({ protein: 1 })];
    const veg1 = dish({ veg: 1 });
    const veg2 = dish({ veg: 1 });
    const rng = seededRng(11);
    let balanced = 0;
    const trials = 1500;
    for (let i = 0; i < trials; i++) {
      const [c] = suggestCombos([...meats, veg1, veg2, dish({ protein: 1 })], TODAY, rng, 4, 1);
      if (c.totals.protein === 2 && c.totals.veg === 2) balanced++;
    }
    // 只有 3 肉 1 菜與 2 肉 2 菜兩種形狀；均衡的應明顯多於一半
    expect(balanced / trials).toBeGreaterThan(0.5);
  });
});

describe("不足與菜太少", () => {
  it("組不出達標組合時推薦最接近的並標示缺多少", () => {
    const combos = suggestCombos([dish({ protein: 1 }), dish({ protein: 1, veg: 0.5 })], TODAY, seededRng(5), 2);
    expect(combos[0].passes).toBe(false);
    expect(combos[0].shortfall).toEqual({ protein: 0, veg: 0.5 });
  });

  it("選 2 道以上時指出完全沒有的營養", () => {
    expect(missingNutrients([dish({ protein: 1 })], 3)).toEqual(["veg"]);
    expect(missingNutrients([dish({ veg: 1 })], 2)).toEqual(["protein"]);
    expect(missingNutrients([dish({ protein: 1 })], 1)).toEqual([]);
  });

  it("空菜單回傳空陣列", () => {
    expect(suggestCombos([], TODAY, seededRng(1), 3)).toEqual([]);
  });
});

describe("一道", () => {
  it("不套用達標條件，牛肉麵比蕃茄炒蛋常被推薦且不加白飯", () => {
    const noodles = dish({ name: "牛肉麵", is_staple: true, protein: 1, veg: 0.5 });
    const egg = dish({ name: "蕃茄炒蛋", protein: 1 });
    const rng = seededRng(13);
    let noodleCount = 0;
    for (let i = 0; i < 1000; i++) {
      const [c] = suggestCombos([noodles, egg, rice()], TODAY, rng, 1, 1);
      expect(c.passes).toBe(true);
      expect(c.shortfall).toEqual({ protein: 0, veg: 0 });
      if (c.dishes[0].id === noodles.id) {
        noodleCount++;
        expect(c.base).toBeNull();
      } else {
        expect(c.base?.name).toBe("白飯");
      }
    }
    expect(noodleCount / 1000).toBeGreaterThan(0.6);
  });
});

describe("推薦排序與排除", () => {
  it("好吃且很久沒吃的菜機率明顯較高", () => {
    const loved = dish({ protein: 1, rating: "love", lastEaten: ago(30) });
    const meh = dish({ protein: 1, rating: "ok", lastEaten: ago(5) });
    const veg = dish({ veg: 1 });
    const rng = seededRng(42);
    let lovedCount = 0;
    for (let i = 0; i < 2000; i++) {
      const [c] = suggestCombos([loved, meh, veg], TODAY, rng, 2, 1);
      if (c.dishes.some((d) => d.id === loved.id)) lovedCount++;
    }
    expect(lovedCount / 2000).toBeGreaterThan(0.85);
  });

  it("從未吃過視為很久沒吃", () => {
    const fresh = dish({ protein: 1 });
    expect(dishWeight(fresh, TODAY)).toBe(dishWeight({ ...fresh, lastEaten: ago(30) }, TODAY));
  });

  it("不再做的菜永遠不出現", () => {
    const never = dish({ protein: 1, rating: "never" });
    for (let s = 0; s < 50; s++) {
      const combos = suggestCombos([never, dish({ protein: 1 }), dish({ veg: 1 })], TODAY, seededRng(s), 2);
      expect(combos.flatMap((c) => c.dishes).some((d) => d.id === never.id)).toBe(false);
    }
  });

  it("昨天吃過、且不需要它也能達標的菜不出現", () => {
    const yesterday = dish({ veg: 1, lastEaten: ago(1) });
    const other = dish({ veg: 1, lastEaten: ago(10) });
    const meat = dish({ protein: 1 });
    for (let s = 0; s < 50; s++) {
      const combos = suggestCombos([yesterday, other, meat], TODAY, seededRng(s), 2);
      expect(combos.flatMap((c) => c.dishes).some((d) => d.id === yesterday.id)).toBe(false);
    }
  });

  it("唯一的蔬菜昨天剛吃過時仍會推薦（放寬 3 天）", () => {
    const onlyVeg = dish({ veg: 1, lastEaten: ago(1) });
    const [c] = suggestCombos([onlyVeg, dish({ protein: 1 })], TODAY, seededRng(6), 2);
    expect(c.dishes.map((d) => d.id)).toContain(onlyVeg.id);
    expect(c.passes).toBe(true);
  });

  it("不同種子產生不同組合", () => {
    const dishes = menu();
    const keys = new Set(
      Array.from({ length: 10 }, (_, i) =>
        suggestCombos(dishes, TODAY, seededRng(100 + i), 3, 1)[0]
          .dishes.map((d) => d.id)
          .sort()
          .join(),
      ),
    );
    expect(keys.size).toBeGreaterThan(1);
  });
});

describe("換這道", () => {
  it("換掉蔬菜時維持蔬菜至少一份，其他菜不變", () => {
    const dishes = [dish({ protein: 1 }), dish({ veg: 1 }), dish({ veg: 1 }), dish({ protein: 0.5 }), dish({ veg: 0.5 })];
    const rng = seededRng(7);
    for (let i = 0; i < 30; i++) {
      const [combo] = suggestCombos(dishes, TODAY, rng, 2, 1);
      const vegIndex = combo.dishes.findIndex((d) => d.veg === 1);
      const next = replaceInCombo(combo, vegIndex, dishes, TODAY, rng)!;
      expect(next.dishes[1 - vegIndex].id).toBe(combo.dishes[1 - vegIndex].id);
      expect(next.dishes[vegIndex].id).not.toBe(combo.dishes[vegIndex].id);
      expect(next.totals.veg).toBeGreaterThanOrEqual(1);
    }
  });

  it("換掉炒飯後自動加白飯", () => {
    const friedRice = dish({ name: "炒飯", is_staple: true, protein: 1 });
    const pork = dish({ name: "紅燒肉", protein: 1 });
    const salad = dish({ name: "涼拌沙拉", veg: 1 });
    const combo = suggestCombos([friedRice, salad, rice()], TODAY, seededRng(8), 2, 1)[0];
    expect(combo.base).toBeNull();
    const index = combo.dishes.findIndex((d) => d.id === friedRice.id);
    const next = replaceInCombo(combo, index, [friedRice, pork, salad, rice()], TODAY, seededRng(9))!;
    expect(next.dishes[index].id).toBe(pork.id);
    expect(next.base?.name).toBe("白飯");
  });

  it("沒有其他菜可換時回傳 null", () => {
    const dishes = [dish({ protein: 1 }), dish({ veg: 1 })];
    const [combo] = suggestCombos(dishes, TODAY, seededRng(10), 2, 1);
    expect(replaceInCombo(combo, 0, dishes, TODAY, seededRng(11))).toBeNull();
  });
});

describe("器具衝突", () => {
  it("兩道都只能用炒鍋時有衝突，有替代就沒有", () => {
    expect(findConflict([{ methods: ["炒鍋"] }, { methods: ["炒鍋"] }])).toEqual({ equipment: "炒鍋" });
    expect(findConflict([{ methods: ["炒鍋", "電鍋"] }, { methods: ["炒鍋"] }])).toBeNull();
  });

  it("優先推薦沒有衝突的達標組合", () => {
    const dishes = [
      dish({ protein: 1, methods: ["炒鍋"] }),
      dish({ protein: 1, methods: ["電鍋"] }),
      dish({ veg: 1, methods: ["炒鍋"] }),
      dish({ veg: 1, methods: ["烤箱"] }),
    ];
    for (let s = 0; s < 30; s++) {
      const combos = suggestCombos(dishes, TODAY, seededRng(s), 2);
      expect(combos[0].conflict).toBeNull();
      const firstConflict = combos.findIndex((c) => c.conflict);
      if (firstConflict >= 0) expect(combos.slice(firstConflict).every((c) => c.conflict || !c.passes)).toBe(true);
    }
  });
});

describe("主食基底的選擇", () => {
  const brown = () => dish({ name: "糙米飯", is_staple: true });
  const pork = () => dish({ name: "紅燒肉", protein: 1 });
  const cabbage = () => dish({ name: "炒高麗菜", veg: 1 });

  it("指定糙米飯後換單道菜仍是糙米飯；none 不加；組合中有可當主食的菜時不加；指定的 id 不存在時退回自動", () => {
    const white = rice();
    const br = brown();
    const p = pork();
    const c1 = cabbage();
    const c2 = dish({ name: "燙青菜", veg: 1 });
    const dishes = [p, c1, c2, white, br];
    const [combo] = suggestCombos(dishes, TODAY, seededRng(1), 2, 1);
    expect(combo.baseChoice).toBe("auto");

    const chosen = setBase(combo, { id: br.id }, dishes, seededRng(2));
    expect(chosen.base?.id).toBe(br.id);
    const vegIndex = chosen.dishes.findIndex((d) => d.veg > 0);
    const replaced = replaceInCombo(chosen, vegIndex, dishes, TODAY, seededRng(3))!;
    expect(replaced.base?.id).toBe(br.id);
    expect(replaced.baseChoice).toEqual({ id: br.id });

    expect(setBase(combo, "none", dishes, seededRng(4)).base).toBeNull();

    const friedRice = dish({ name: "炒飯", is_staple: true, protein: 1 });
    const withStaple = pickInCombo(chosen, chosen.dishes.findIndex((d) => d.protein > 0), friedRice, [...dishes, friedRice], seededRng(5));
    expect(withStaple.base).toBeNull();

    const missing = setBase(combo, { id: "nope" }, dishes, seededRng(6));
    expect([white.id, br.id]).toContain(missing.base?.id);
  });

  it("baseOptions：排除不再做，依評分再依名稱排序", () => {
    const a = dish({ name: "白飯", is_staple: true });
    const b = dish({ name: "糙米飯", is_staple: true, rating: "love" });
    const c = dish({ name: "麵包", is_staple: true, rating: "never" });
    const fried = dish({ name: "炒飯", is_staple: true, protein: 1 });
    expect(baseOptions([a, b, c, fried, pork()]).map((d) => d.name)).toEqual(["糙米飯", "白飯"]);
  });
});

describe("手動選菜", () => {
  it("手動換上第二道湯成功，totals、shortfall 與衝突重新計算", () => {
    const tonjiru = dish({ name: "豚汁", protein: 0.5, veg: 0.5, is_soup: true, methods: ["炒鍋"] });
    const pork = dish({ name: "紅燒肉", protein: 1, methods: ["炒鍋"] });
    const cabbage = dish({ name: "炒高麗菜", veg: 1, methods: ["電鍋"] });
    const clam = dish({ name: "蛤蜊湯", protein: 0.5, is_soup: true, methods: ["炒鍋"] });
    const dishes = [tonjiru, pork, cabbage, clam, rice()];
    const combo = { ...suggestCombos(dishes, TODAY, seededRng(1), 2, 1)[0] };
    const base = pickInCombo(pickInCombo(combo, 0, tonjiru, dishes, seededRng(2)), 1, cabbage, dishes, seededRng(3));
    const next = pickInCombo(base, 1, clam, dishes, seededRng(4));
    expect(next.dishes.map((d) => d.name)).toEqual(["豚汁", "蛤蜊湯"]);
    expect(next.totals).toEqual({ protein: 1, veg: 0.5 });
    expect(next.shortfall).toEqual({ protein: 0, veg: 0.5 });
    expect(next.passes).toBe(false);
    expect(next.conflict).toEqual({ equipment: "炒鍋" });
  });

  it("換掉炒飯、換上不可當主食的菜時自動加主食基底", () => {
    const friedRice = dish({ name: "炒飯", is_staple: true, protein: 1 });
    const salad = dish({ name: "涼拌沙拉", veg: 1 });
    const pork = dish({ name: "紅燒肉", protein: 1 });
    const white = rice();
    const dishes = [friedRice, salad, pork, white];
    const combo = suggestCombos([friedRice, salad, white], TODAY, seededRng(8), 2, 1)[0];
    expect(combo.base).toBeNull();
    const next = pickInCombo(combo, combo.dishes.findIndex((d) => d.id === friedRice.id), pork, dishes, seededRng(9));
    expect(next.base?.id).toBe(white.id);
  });
});

describe("pickerOptions", () => {
  const pork = dish({ name: "紅燒肉", protein: 1, methods: ["炒鍋"] });
  const cabbage = dish({ name: "炒高麗菜", veg: 1, methods: ["炒鍋", "電鍋"] });
  const tofu = dish({ name: "滷豆腐", protein: 1, rating: "love", lastEaten: ago(30), methods: ["炒鍋"] });
  const chicken = dish({ name: "三杯雞", protein: 1, rating: "ok", lastEaten: ago(5) });
  const greens = dish({ name: "燙青菜", veg: 1 });
  const tonjiru = dish({ name: "豚汁", protein: 0.5, veg: 0.5, is_soup: true });
  const clam = dish({ name: "蛤蜊湯", protein: 0.5, is_soup: true });
  const friedRice = dish({ name: "炒飯", is_staple: true, protein: 1 });
  const noodles = dish({ name: "牛肉麵", is_staple: true, protein: 1, veg: 0.5 });
  const never = dish({ name: "苦瓜", veg: 1, rating: "never" });
  const white = rice();
  const all = [pork, cabbage, tofu, chicken, greens, tonjiru, clam, friedRice, noodles, never, white];
  const comboOf = (...dishes: SuggestDish[]) => setBase(suggestCombos(dishes, TODAY, seededRng(1), dishes.length, 1)[0], "auto", all, seededRng(1));
  const make = (...ds: SuggestDish[]) => pickInCombo(pickInCombo(comboOf(pork, cabbage), 0, ds[0], all, seededRng(2)), 1, ds[1], all, seededRng(3));
  const notesOf = (opts: ReturnType<typeof pickerOptions>, name: string) =>
    opts.groups.flatMap((g) => g.items).find((i) => i.dish.name === name)?.notes;
  const namesIn = (opts: ReturnType<typeof pickerOptions>) => opts.groups.flatMap((g) => g.items.map((i) => i.dish.name));

  it("五組固定順序、預設停在被換掉那道菜的組別，排除組合中的菜、不再做與主食基底", () => {
    const combo = make(pork, cabbage);
    const opts = pickerOptions(combo, 0, all, TODAY);
    expect(opts.defaultGroup).toBe("protein");
    expect(opts.groups.map((g) => g.group)).toEqual(["protein", "veg", "soup", "staple", "other"]);
    const names = namesIn(opts);
    for (const excluded of ["紅燒肉", "炒高麗菜", "苦瓜", "白飯"]) expect(names).not.toContain(excluded);
    expect(opts.groups.find((g) => g.group === "staple")!.items.map((i) => i.dish.name).sort()).toEqual(["牛肉麵", "炒飯"].sort());
  });

  it("各組依推薦權重排序", () => {
    const opts = pickerOptions(make(pork, cabbage), 1, all, TODAY);
    const protein = opts.groups.find((g) => g.group === "protein")!.items.map((i) => i.dish.name);
    expect(protein.indexOf("滷豆腐")).toBeLessThan(protein.indexOf("三杯雞"));
  });

  it("附註：換上後蔬菜不夠、已經有湯了、已經有主食了、器具要輪流用", () => {
    // 紅燒肉＋炒高麗菜，換掉炒高麗菜
    const opts = pickerOptions(make(pork, cabbage), 1, all, TODAY);
    expect(notesOf(opts, "三杯雞")).toEqual(["換上後蔬菜不夠"]);
    expect(notesOf(opts, "燙青菜")).toEqual([]);
    expect(notesOf(opts, "滷豆腐")).toEqual(["換上後蔬菜不夠", "炒鍋要輪流用"]);

    // 豚汁＋炒飯，換掉其中一道
    const soupStaple = make(tonjiru, friedRice);
    expect(notesOf(pickerOptions(soupStaple, 1, all, TODAY), "蛤蜊湯")).toContain("已經有湯了");
    expect(notesOf(pickerOptions(soupStaple, 0, all, TODAY), "牛肉麵")).toContain("已經有主食了");
  });

  it("原本就不足時不附註份量；選 1 道時不附註份量", () => {
    // 紅燒肉＋三杯雞：蔬菜原本就不足
    const opts = pickerOptions(make(pork, chicken), 1, all, TODAY);
    expect(notesOf(opts, "滷豆腐")).not.toContain("換上後蔬菜不夠");
    const single = pickInCombo(comboOf(cabbage), 0, cabbage, all, seededRng(4));
    expect(notesOf(pickerOptions(single, 0, all, TODAY), "紅燒肉")).toEqual([]);
  });
});

