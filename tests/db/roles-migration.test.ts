import { execFileSync } from "node:child_process";
import { describe, expect, it } from "vitest";

function psql(sql: string) {
  return execFileSync("docker", ["exec", "-i", "supabase_db_daily_meal", "psql", "-U", "postgres", "-At", "-c", sql], {
    encoding: "utf8",
  }).trim();
}

describe("migration A：分類轉為角色", () => {
  it("五種舊分類都轉成預期的值，其他欄位不變", () => {
    // 在交易中重跑回填邏輯，驗證後 rollback，不留下資料
    const out = psql(`
      begin;
      insert into public.households (id, name, invite_code) values ('00000000-0000-0000-0000-0000000000aa', 't', 'MIGRTS');
      insert into public.dishes (household_id, name, category, ingredients, rating) values
        ('00000000-0000-0000-0000-0000000000aa', 'm', 'main', '{肉}', 'love'),
        ('00000000-0000-0000-0000-0000000000aa', 'v', 'veg', '{}', 'ok'),
        ('00000000-0000-0000-0000-0000000000aa', 's', 'soup', '{}', 'unrated'),
        ('00000000-0000-0000-0000-0000000000aa', 'r', 'staple', '{}', 'unrated'),
        ('00000000-0000-0000-0000-0000000000aa', 'o', 'other', '{}', 'unrated');
      update public.dishes set
        protein = case when category = 'main' then 1 else 0 end,
        veg = case when category = 'veg' then 1 else 0 end,
        is_soup = category = 'soup',
        is_staple = category = 'staple'
      where household_id = '00000000-0000-0000-0000-0000000000aa';
      select string_agg(name || ':' || protein || ':' || veg || ':' || is_soup || ':' || is_staple || ':' || is_quick || ':' || array_to_string(ingredients, ',') || ':' || rating, ' ' order by name)
        from public.dishes where household_id = '00000000-0000-0000-0000-0000000000aa';
      rollback;`);
    const row = out.split("\n").find((l) => l.startsWith("m:"))!;
    expect(row.split(" ")).toEqual([
      "m:1.0:0.0:false:false:false:肉:love",
      "o:0.0:0.0:false:false:false::unrated",
      "r:0.0:0.0:false:true:false::unrated",
      "s:0.0:0.0:true:false:false::unrated",
      "v:0.0:1.0:false:false:false::ok",
    ]);
  });

  it("份量只接受 0、0.5、1", () => {
    expect(() =>
      psql(`begin;
        insert into public.households (id, name, invite_code) values ('00000000-0000-0000-0000-0000000000ab', 't', 'MIGRT2');
        insert into public.dishes (household_id, name, protein) values ('00000000-0000-0000-0000-0000000000ab', 'x', 0.3);
        rollback;`),
    ).toThrow();
  });
});
