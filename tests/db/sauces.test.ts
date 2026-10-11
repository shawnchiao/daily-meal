import { beforeAll, describe, expect, it } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import { admin, newUserClient } from "./helpers";

let a: SupabaseClient; // 家庭 1
let c: SupabaseClient; // 家庭 2
let household1: string;
let household2: string;

const emptyLists = { p_ingredients: [], p_optional_ingredients: [], p_seasonings: [], p_optional_seasonings: [] };

async function newDish(client: SupabaseClient, household: string, fields: Record<string, unknown>) {
  const { data, error } = await client.from("dishes").insert({ household_id: household, ...fields }).select("id").single();
  expect(error).toBeNull();
  return data!.id as string;
}

async function dishItems(id: string) {
  const { data } = await admin.from("dishes").select("seasonings, optional_seasonings").eq("id", id).single();
  return data!;
}

async function link(dish: string, sauce: string) {
  const { data } = await admin.from("dish_sauces").select("version_id, required, item_name").eq("dish_id", dish).eq("sauce_id", sauce).maybeSingle();
  return data;
}

/** 建立醬料並連到 dish，回傳醬料 id 與預設版本 id */
async function createSauce(dish: string, name: string, extra: Record<string, unknown> = {}) {
  const { data, error } = await a.rpc("create_sauce", {
    p_dish: dish,
    p_name: name,
    ...emptyLists,
    p_replace: null,
    p_required: true,
    ...extra,
  });
  expect(error).toBeNull();
  const { data: sauce } = await a.from("sauces").select("id, default_version_id").eq("id", data).single();
  return { sauce: sauce!.id as string, version: sauce!.default_version_id as string };
}

beforeAll(async () => {
  ({ client: a } = await newUserClient());
  ({ client: c } = await newUserClient());
  household1 = (await a.rpc("create_household", { household_name: "家庭一" })).data as string;
  household2 = (await c.rpc("create_household", { household_name: "家庭二" })).data as string;
});

describe("建立醬料", () => {
  it("create_sauce 建立通用版、設為預設，並取代同名的必備調料", async () => {
    const dish = await newDish(a, household1, { name: "莎莎醬炒飯", seasonings: ["莎莎醬", "鹽"] });
    const { data: id, error } = await a.rpc("create_sauce", {
      p_dish: dish,
      p_name: "莎莎醬",
      p_ingredients: ["番茄", "洋蔥"],
      p_optional_ingredients: [],
      p_seasonings: ["檸檬汁"],
      p_optional_seasonings: ["辣椒"],
      p_replace: "莎莎醬",
      p_required: null,
    });
    expect(error).toBeNull();
    const { data: sauce } = await a.from("sauces").select("name, default_version_id, sauce_versions!sauce_versions_sauce_id_fkey(id, label, ingredients, optional_seasonings)").eq("id", id).single();
    expect(sauce!.sauce_versions).toHaveLength(1);
    expect(sauce!.sauce_versions[0]).toMatchObject({ id: sauce!.default_version_id, label: "通用版", ingredients: ["番茄", "洋蔥"], optional_seasonings: ["辣椒"] });
    expect(await link(dish, id)).toMatchObject({ version_id: sauce!.default_version_id, required: true, item_name: "莎莎醬" });
    expect(await dishItems(dish)).toEqual({ seasonings: ["鹽"], optional_seasonings: [] });
  });

  it("同名醬料（含空白與大小寫差異）被拒絕", async () => {
    const dish = await newDish(a, household1, { name: "黑胡椒豬排" });
    await createSauce(dish, "Pesto 醬");
    const dup = await a.rpc("create_sauce", { p_dish: dish, p_name: "  pesto 醬 ", ...emptyLists, p_replace: null, p_required: true });
    expect(dup.error?.message).toContain("sauce_exists");
    const direct = await a.from("sauces").update({ name: "PESTO 醬" }).eq("name", "Pesto 醬");
    expect(direct.error).toBeNull(); // 同一份醬料改大小寫可以
  });
});

describe("連結與取消連結", () => {
  it("取代可加調料時承接可加，取消連結時還原且不重複", async () => {
    const owner = await newDish(a, household1, { name: "薯條" });
    const { sauce } = await createSauce(owner, "是拉差醬");
    const dish = await newDish(a, household1, { name: "炸雞", seasonings: ["鹽"], optional_seasonings: ["辣醬"] });

    expect((await a.rpc("link_sauce", { p_dish: dish, p_sauce: sauce, p_replace: "辣醬", p_required: true })).error).toBeNull();
    expect(await link(dish, sauce)).toMatchObject({ required: false, item_name: "辣醬" });
    expect(await dishItems(dish)).toEqual({ seasonings: ["鹽"], optional_seasonings: [] });

    expect((await a.rpc("unlink_sauce", { p_dish: dish, p_sauce: sauce })).error).toBeNull();
    expect(await link(dish, sauce)).toBeNull();
    expect(await dishItems(dish)).toEqual({ seasonings: ["鹽"], optional_seasonings: ["辣醬"] });

    // 文字已存在時不重複加
    await a.rpc("link_sauce", { p_dish: dish, p_sauce: sauce, p_replace: null, p_required: false });
    expect(await link(dish, sauce)).toMatchObject({ required: false, item_name: "是拉差醬" });
    await a.from("dishes").update({ optional_seasonings: ["辣醬", "是拉差醬"] }).eq("id", dish);
    await a.rpc("unlink_sauce", { p_dish: dish, p_sauce: sauce });
    expect(await dishItems(dish)).toEqual({ seasonings: ["鹽"], optional_seasonings: ["辣醬", "是拉差醬"] });
  });

  it("不取代時用傳入的必備或可加；要取代的文字不存在時回傳錯誤；同一道菜不能重複連結", async () => {
    const dish = await newDish(a, household1, { name: "涼拌沙拉", seasonings: ["沙拉醬"] });
    const { sauce } = await createSauce(dish, "和風醬", { p_replace: "沙拉醬" });
    expect(await link(dish, sauce)).toMatchObject({ required: true, item_name: "沙拉醬" });

    const other = await newDish(a, household1, { name: "生菜捲" });
    const missing = await a.rpc("link_sauce", { p_dish: other, p_sauce: sauce, p_replace: "不存在", p_required: true });
    expect(missing.error?.message).toContain("item_not_found");
    const dup = await a.rpc("link_sauce", { p_dish: dish, p_sauce: sauce, p_replace: null, p_required: true });
    expect(dup.error).not.toBeNull();
  });
});

describe("版本", () => {
  it("create_sauce_version 複製四個清單與備註並改連", async () => {
    const dish = await newDish(a, household1, { name: "黑胡椒牛排" });
    const { sauce, version } = await createSauce(dish, "黑胡椒汁", { p_ingredients: ["黑胡椒粒"], p_seasonings: ["醬油"] });
    await a.from("sauce_versions").update({ notes: "小火煮" }).eq("id", version);

    const { data: copy, error } = await a.rpc("create_sauce_version", { p_dish: dish, p_source: version, p_label: "阿基師版" });
    expect(error).toBeNull();
    const { data: v } = await a.from("sauce_versions").select("label, ingredients, seasonings, notes").eq("id", copy).single();
    expect(v).toEqual({ label: "阿基師版", ingredients: ["黑胡椒粒"], seasonings: ["醬油"], notes: "小火煮" });
    expect((await link(dish, sauce))!.version_id).toBe(copy);
  });

  it("delete_sauce_version 拒絕刪預設版本，刪其他版本時改連預設並只計未刪除的菜", async () => {
    const d1 = await newDish(a, household1, { name: "菜一" });
    const { sauce, version: def } = await createSauce(d1, "蘑菇醬");
    const { data: other } = await a.rpc("create_sauce_version", { p_dish: d1, p_source: def, p_label: "我家版" });
    const d2 = await newDish(a, household1, { name: "菜二" });
    const d3 = await newDish(a, household1, { name: "菜三" });
    for (const d of [d2, d3]) {
      await a.rpc("link_sauce", { p_dish: d, p_sauce: sauce, p_replace: null, p_required: true });
      await a.from("dish_sauces").update({ version_id: other }).eq("dish_id", d).eq("sauce_id", sauce);
    }
    await a.from("dishes").update({ deleted_at: new Date().toISOString() }).eq("id", d3);

    const refused = await a.rpc("delete_sauce_version", { p_version: def });
    expect(refused.error?.message).toContain("default_version");

    const { data: count, error } = await a.rpc("delete_sauce_version", { p_version: other });
    expect(error).toBeNull();
    expect(count).toBe(2); // d1、d2；d3 已刪除
    for (const d of [d1, d2, d3]) expect((await link(d, sauce))!.version_id).toBe(def);
  });

  it("版本與醬料不符的連結被拒絕", async () => {
    const dish = await newDish(a, household1, { name: "菜四" });
    const { sauce } = await createSauce(dish, "照燒醬");
    const { version: otherVersion } = await createSauce(await newDish(a, household1, { name: "菜五" }), "沙茶醬");
    const { error } = await a.from("dish_sauces").update({ version_id: otherVersion }).eq("dish_id", dish).eq("sauce_id", sauce);
    expect(error).not.toBeNull();
  });
});

describe("改名與刪除", () => {
  it("rename_sauce：類別等於舊名稱的連結一起改名，其他類別不變", async () => {
    const same = await newDish(a, household1, { name: "老虎豬排", seasonings: ["老虎醬"] });
    const { sauce } = await createSauce(same, "老虎醬", { p_replace: "老虎醬" });
    const cat = await newDish(a, household1, { name: "牛排", seasonings: ["醬汁"] });
    await a.rpc("link_sauce", { p_dish: cat, p_sauce: sauce, p_replace: "醬汁", p_required: null });

    expect((await a.rpc("rename_sauce", { p_sauce: sauce, p_name: " 老虎沾醬 " })).error).toBeNull();
    expect((await a.from("sauces").select("name").eq("id", sauce).single()).data!.name).toBe("老虎沾醬");
    expect((await link(same, sauce))!.item_name).toBe("老虎沾醬");
    expect((await link(cat, sauce))!.item_name).toBe("醬汁");
  });

  it("delete_sauce 還原所有連結的類別文字後刪除醬料與版本", async () => {
    const d1 = await newDish(a, household1, { name: "涼拌豆腐", seasonings: ["醬油膏"] });
    const { sauce, version } = await createSauce(d1, "蒜蓉醬油膏", { p_replace: "醬油膏" });
    const d2 = await newDish(a, household1, { name: "燙青菜", optional_seasonings: ["沾醬"] });
    await a.rpc("link_sauce", { p_dish: d2, p_sauce: sauce, p_replace: "沾醬", p_required: null });

    expect((await a.rpc("delete_sauce", { p_sauce: sauce })).error).toBeNull();
    expect(await dishItems(d1)).toEqual({ seasonings: ["醬油膏"], optional_seasonings: [] });
    expect(await dishItems(d2)).toEqual({ seasonings: [], optional_seasonings: ["沾醬"] });
    expect((await admin.from("sauces").select("id").eq("id", sauce)).data).toHaveLength(0);
    expect((await admin.from("sauce_versions").select("id").eq("id", version)).data).toHaveLength(0);
  });
});

describe("家庭隔離", () => {
  it("其他家庭讀不到醬料與版本，也不能把菜連到其他家庭的醬料", async () => {
    const dish = await newDish(a, household1, { name: "家庭一的菜" });
    const { sauce, version } = await createSauce(dish, "家傳醬");

    expect((await c.from("sauces").select("id").eq("id", sauce)).data).toHaveLength(0);
    expect((await c.from("sauce_versions").select("id").eq("id", version)).data).toHaveLength(0);
    expect((await c.from("dish_sauces").select("dish_id").eq("sauce_id", sauce)).data).toHaveLength(0);

    const theirDish = await newDish(c, household2, { name: "家庭二的菜" });
    const viaRpc = await c.rpc("link_sauce", { p_dish: theirDish, p_sauce: sauce, p_replace: null, p_required: true });
    expect(viaRpc.error?.message).toContain("sauce_not_found");
    const direct = await c.from("dish_sauces").insert({ dish_id: theirDish, sauce_id: sauce, version_id: version, required: true, item_name: "家傳醬" });
    expect(direct.error).not.toBeNull();
  });
});

describe("getDishSauces", () => {
  it("回傳連結（含標籤）與家庭所有醬料，使用數不含已刪除的菜", async () => {
    const { getDishSauces } = await import("@/lib/sauces/queries");
    const salad = await newDish(a, household1, { name: "凱撒沙拉", seasonings: ["沙拉醬"] });
    const { sauce, version } = await createSauce(salad, "凱撒醬", { p_replace: "沙拉醬" });
    const { data: mine } = await a.rpc("create_sauce_version", { p_dish: salad, p_source: version, p_label: "我家版" });
    const deleted = await newDish(a, household1, { name: "已刪除的菜" });
    await a.rpc("link_sauce", { p_dish: deleted, p_sauce: sauce, p_replace: null, p_required: true });
    await a.from("dishes").update({ deleted_at: new Date().toISOString() }).eq("id", deleted);

    const { links, sauces } = await getDishSauces(a as never, household1, salad);
    expect(links).toHaveLength(1);
    expect(links[0]).toMatchObject({ required: true, itemName: "沙拉醬", label: "沙拉醬 → 凱撒醬 · 我家版" });
    expect(links[0].version.id).toBe(mine);
    const caesar = sauces.find((s) => s.id === sauce)!;
    expect(caesar.usage).toBe(1);
    expect(caesar.versions.map((v) => v.label)).toEqual(["通用版", "我家版"]);
    expect(sauces.map((s) => s.name)).toEqual([...sauces.map((s) => s.name)].sort((x, y) => x.localeCompare(y, "zh-Hant")));
  });
});

describe("createSauceForDish", () => {
  it("AI 失敗時仍以空白通用版建立並連結；同名時回傳既有醬料", async () => {
    const { createSauceForDish } = await import("@/lib/sauces/create");
    const dish = await newDish(a, household1, { name: "蘑菇豬排", seasonings: ["松露醬"] });
    const failing = async () => {
      throw new Error("timeout");
    };
    const r = await createSauceForDish(a as never, household1, { dishId: dish, name: "松露醬", replace: "松露醬", required: true }, failing);
    expect(r).toMatchObject({ ok: true, aiFailed: true });
    const id = (r as { id: string }).id;
    const { data: v } = await a.from("sauce_versions").select("label, ingredients, seasonings").eq("sauce_id", id).single();
    expect(v).toEqual({ label: "通用版", ingredients: [], seasonings: [] });
    expect(await link(dish, id)).toMatchObject({ required: true, item_name: "松露醬" });

    const ok = async () => ({ ingredients: ["蘑菇"], optional_ingredients: [], seasonings: ["奶油"], optional_seasonings: [] });
    const dup = await createSauceForDish(a as never, household1, { dishId: dish, name: " 松露醬 ", replace: null, required: true }, ok);
    expect(dup).toEqual({ ok: false, error: "已經有同名的醬料", existingId: id });
  });
});

describe("醬料分頁的建立與複製", () => {
  it("create_household_sauce 建立通用版且不連結任何菜；同名被拒絕；其他家庭不能建立到這個家庭", async () => {
    const { data: id, error } = await a.rpc("create_household_sauce", {
      p_household: household1,
      p_name: "油醋醬 A",
      p_ingredients: [],
      p_optional_ingredients: [],
      p_seasonings: ["橄欖油", "紅酒醋"],
      p_optional_seasonings: [],
    });
    expect(error).toBeNull();
    const { data: sauce } = await a
      .from("sauces")
      .select("default_version_id, sauce_versions!sauce_versions_sauce_id_fkey(id, label, seasonings)")
      .eq("id", id)
      .single();
    expect(sauce!.sauce_versions).toEqual([{ id: sauce!.default_version_id, label: "通用版", seasonings: ["橄欖油", "紅酒醋"] }]);
    expect((await admin.from("dish_sauces").select("dish_id").eq("sauce_id", id)).data).toHaveLength(0);

    const dup = await a.rpc("create_household_sauce", { p_household: household1, p_name: "油醋醬 a ", ...emptyLists });
    expect(dup.error?.message).toContain("sauce_exists");
    const foreign = await c.rpc("create_household_sauce", { p_household: household1, p_name: "入侵醬", ...emptyLists });
    expect(foreign.error).not.toBeNull();
    expect((await admin.from("sauces").select("id").eq("name", "入侵醬")).data).toHaveLength(0);
  });

  it("copy_sauce_version 只複製，不改任何連結", async () => {
    const dish = await newDish(a, household1, { name: "油醋沙拉" });
    const { sauce, version } = await createSauce(dish, "巴薩米克醬", { p_seasonings: ["巴薩米克醋"] });
    const { data: copy, error } = await a.rpc("copy_sauce_version", { p_source: version, p_label: "少糖版" });
    expect(error).toBeNull();
    const { data: v } = await a.from("sauce_versions").select("label, seasonings").eq("id", copy).single();
    expect(v).toEqual({ label: "少糖版", seasonings: ["巴薩米克醋"] });
    expect((await link(dish, sauce))!.version_id).toBe(version);
  });
});

describe("listSauceLibrary", () => {
  it("已刪除的菜不出現在任何類別；使用數為不重複的菜數", async () => {
    const { listSauceLibrary } = await import("@/lib/sauces/library");
    const { client: d } = await newUserClient();
    const hh = (await d.rpc("create_household", { household_name: "分頁測試" })).data as string;
    const salad = await newDish(d, hh, { name: "涼拌沙拉", seasonings: ["沙拉醬"] });
    const hotpot = await newDish(d, hh, { name: "涮涮鍋", seasonings: ["沾醬"] });
    const gone = await newDish(d, hh, { name: "已刪除", seasonings: ["醬汁"] });
    const { data: wafu } = await d.rpc("create_sauce", { p_dish: salad, p_name: "和風醬", ...emptyLists, p_replace: "沙拉醬", p_required: true });
    await d.rpc("link_sauce", { p_dish: hotpot, p_sauce: wafu, p_replace: "沾醬", p_required: true });
    await d.rpc("link_sauce", { p_dish: gone, p_sauce: wafu, p_replace: "醬汁", p_required: true });
    await d.from("dishes").update({ deleted_at: new Date().toISOString() }).eq("id", gone);
    await d.rpc("create_household_sauce", { p_household: hh, p_name: "黑胡椒汁", ...emptyLists });

    const { groups, sauces } = await listSauceLibrary(d as never, hh);
    expect(groups.map((g) => [g.category, g.sauces.map((s) => s.name)])).toEqual([
      ["沙拉醬", ["和風醬"]],
      ["沾醬", ["和風醬"]],
      ["還沒有菜在用", ["黑胡椒汁"]],
    ].sort((x, y) => (x[0] === "還沒有菜在用" ? 1 : y[0] === "還沒有菜在用" ? -1 : (x[0] as string).localeCompare(y[0] as string, "zh-Hant"))));
    expect(sauces.find((s) => s.id === wafu)!.usage).toBe(2);
  });
});

describe("createHouseholdSauce", () => {
  it("AI 失敗時仍建立空白通用版且不連結任何菜；同名時回傳既有醬料的 id", async () => {
    const { createHouseholdSauce } = await import("@/lib/sauces/create");
    const failing = async () => {
      throw new Error("timeout");
    };
    const r = await createHouseholdSauce(a as never, household1, "XO 醬", failing);
    expect(r).toMatchObject({ ok: true, aiFailed: true });
    const id = (r as { id: string }).id;
    expect((await a.from("sauce_versions").select("label, seasonings").eq("sauce_id", id).single()).data).toEqual({ label: "通用版", seasonings: [] });
    expect((await admin.from("dish_sauces").select("dish_id").eq("sauce_id", id)).data).toHaveLength(0);
    const dup = await createHouseholdSauce(a as never, household1, "xo 醬", failing);
    expect(dup).toEqual({ ok: false, error: "已經有同名的醬料", existingId: id });
  });
});

describe("link_sauce_to_all", () => {
  it("連上所有用到同名文字的未刪除菜，必要性照舊，略過已連結與其他家庭的菜", async () => {
    const { client: d } = await newUserClient();
    const hh = (await d.rpc("create_household", { household_name: "全部連上" })).data as string;
    const pork = await newDish(d, hh, { name: "紅燒肉", seasonings: ["醬油", "冰糖"] });
    const tofu = await newDish(d, hh, { name: "滷豆腐", seasonings: ["醬油"] });
    const egg = await newDish(d, hh, { name: "蕃茄炒蛋", optional_seasonings: ["醬油"] });
    const gone = await newDish(d, hh, { name: "已刪除", seasonings: ["醬油"] });
    await d.from("dishes").update({ deleted_at: new Date().toISOString() }).eq("id", gone);
    const theirs = await newDish(c, household2, { name: "別家的菜", seasonings: ["醬油"] });

    const { data: soy } = await d.rpc("create_household_sauce", { p_household: hh, p_name: "醬油", ...emptyLists });
    await d.rpc("link_sauce", { p_dish: tofu, p_sauce: soy, p_replace: "醬油", p_required: null });

    const { data: count, error } = await d.rpc("link_sauce_to_all", { p_sauce: soy, p_item: "醬油" });
    expect(error).toBeNull();
    expect(count).toBe(2); // 紅燒肉、蕃茄炒蛋；滷豆腐已連結、已刪除的不算
    expect(await link(pork, soy)).toMatchObject({ required: true, item_name: "醬油" });
    expect(await link(egg, soy)).toMatchObject({ required: false, item_name: "醬油" });
    expect(await dishItems(pork)).toEqual({ seasonings: ["冰糖"], optional_seasonings: [] });
    expect(await dishItems(egg)).toEqual({ seasonings: [], optional_seasonings: [] });
    expect(await link(gone, soy)).toBeNull();
    expect(await dishItems(theirs)).toEqual({ seasonings: ["醬油"], optional_seasonings: [] });
  });
});
