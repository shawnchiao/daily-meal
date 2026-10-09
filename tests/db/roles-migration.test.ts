import { execFileSync } from "node:child_process";
import { describe, expect, it } from "vitest";

function psql(sql: string) {
  return execFileSync("docker", ["exec", "-i", "supabase_db_daily_meal", "psql", "-U", "postgres", "-At", "-c", sql], {
    encoding: "utf8",
  }).trim();
}

describe("角色欄位", () => {
  it("舊的 category 欄位已移除", () => {
    const out = psql(
      "select count(*) from information_schema.columns where table_schema = 'public' and table_name = 'dishes' and column_name = 'category';",
    );
    expect(out).toBe("0");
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
