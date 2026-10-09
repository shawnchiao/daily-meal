import { beforeAll, describe, expect, it } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import { admin, newUserClient } from "./helpers";

let a: SupabaseClient; // 家庭 1
let b: SupabaseClient; // 加入家庭 1
let c: SupabaseClient; // 家庭 2
let household1: string;
let household2: string;
let dishA: string;

beforeAll(async () => {
  ({ client: a } = await newUserClient());
  ({ client: b } = await newUserClient());
  ({ client: c } = await newUserClient());

  const r1 = await a.rpc("create_household", { household_name: "家庭一" });
  expect(r1.error).toBeNull();
  household1 = r1.data as string;

  const r2 = await c.rpc("create_household", { household_name: "家庭二" });
  expect(r2.error).toBeNull();
  household2 = r2.data as string;

  const { data: hh } = await a.from("households").select("invite_code").single();
  const join = await b.rpc("join_household", { code: hh!.invite_code.toLowerCase() });
  expect(join.error).toBeNull();
  expect(join.data).toBe(household1);

  const { data: dish, error } = await a
    .from("dishes")
    .insert({ household_id: household1, name: "三杯雞" })
    .select("id")
    .single();
  expect(error).toBeNull();
  dishA = dish!.id;
});

describe("家庭與邀請", () => {
  it("無效邀請碼回傳錯誤", async () => {
    const { client } = await newUserClient();
    const { error } = await client.rpc("join_household", { code: "ZZZZZZ" });
    expect(error?.message).toContain("invalid_invite_code");
  });

  it("已有家庭的人不能再加入或建立", async () => {
    const { data: hh } = await a.from("households").select("invite_code").single();
    const join = await c.rpc("join_household", { code: hh!.invite_code });
    expect(join.error?.message).toContain("already_member");
    const create = await a.rpc("create_household", {});
    expect(create.error?.message).toContain("already_member");
  });

  it("未登入不能建立家庭", async () => {
    const { createClient } = await import("@supabase/supabase-js");
    const anon = createClient(
      process.env.NEXT_PUBLIC_SUPABASE_URL!,
      process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
      { auth: { persistSession: false } },
    );
    const { error } = await anon.rpc("create_household", {});
    expect(error).not.toBeNull();
  });
});

describe("同家庭成員共享", () => {
  it("B 看得到 A 新增的菜", async () => {
    const { data } = await b.from("dishes").select("id, name");
    expect(data?.map((d) => d.id)).toContain(dishA);
  });

  it("B 可以修改 A 的菜", async () => {
    const { data, error } = await b
      .from("dishes")
      .update({ rating: "love" })
      .eq("id", dishA)
      .select("rating");
    expect(error).toBeNull();
    expect(data?.[0]?.rating).toBe("love");
  });
});

describe("跨家庭隔離", () => {
  it("C 讀不到家庭一的菜、家庭與成員", async () => {
    expect((await c.from("dishes").select("id").eq("id", dishA)).data).toEqual([]);
    expect((await c.from("households").select("id").eq("id", household1)).data).toEqual([]);
    expect(
      (await c.from("household_members").select("user_id").eq("household_id", household1)).data,
    ).toEqual([]);
  });

  it("C 改不了也刪不了家庭一的菜", async () => {
    const upd = await c.from("dishes").update({ name: "被改了" }).eq("id", dishA).select();
    expect(upd.data).toEqual([]);
    const del = await c.from("dishes").delete().eq("id", dishA).select();
    expect(del.data).toEqual([]);
    const { data } = await admin.from("dishes").select("name").eq("id", dishA).single();
    expect(data?.name).toBe("三杯雞");
  });

  it("C 不能在家庭一新增菜或紀錄", async () => {
    const dish = await c.from("dishes").insert({ household_id: household1, name: "入侵" });
    expect(dish.error).not.toBeNull();
    const meal = await c
      .from("meals")
      .insert({ household_id: household1, date: "2026-01-01", kind: "cooked" });
    expect(meal.error).not.toBeNull();
  });

  it("C 不能把家庭一的菜加到自己家庭的紀錄", async () => {
    const { data: meal } = await c
      .from("meals")
      .insert({ household_id: household2, date: "2026-01-02", kind: "cooked" })
      .select("id")
      .single();
    const md = await c
      .from("meal_dishes")
      .insert({ meal_id: meal!.id, dish_id: dishA, dish_name_snapshot: "三杯雞" });
    expect(md.error).not.toBeNull();
  });

  it("C 讀不到也上傳不了家庭一的圖片", async () => {
    const path = `${household1}/${dishA}.webp`;
    const up = await a.storage
      .from("dish-images")
      .upload(path, new Blob(["x"], { type: "image/webp" }), { upsert: true });
    expect(up.error).toBeNull();

    const read = await c.storage.from("dish-images").download(path);
    expect(read.error).not.toBeNull();
    const write = await c.storage
      .from("dish-images")
      .upload(`${household1}/evil.webp`, new Blob(["x"], { type: "image/webp" }));
    expect(write.error).not.toBeNull();

    const own = await b.storage.from("dish-images").download(path);
    expect(own.error).toBeNull();
  });
});
