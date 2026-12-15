import { readFileSync } from "node:fs";
import { parseEnv } from "node:util";
import { describe, expect, test } from "vitest";
import { localConfig } from "../scripts/setup-local.mjs";

const template = readFileSync(new URL("../.env.example", import.meta.url), "utf8");
const base = 'API_URL="http://127.0.0.1:56601"';
const keys = 'PUBLISHABLE_KEY="local-public"\nSECRET_KEY="local-private"';

describe("fresh local setup", () => {
  test("uses the CLI port and keys, enables mocks and drops unrelated settings", () => {
    const result = localConfig(template, [base, keys, "DB_URL=not-for-the-app", "OPENROUTER_API_KEY=unexpected"].join("\n"));
    expect(parseEnv(result)).toMatchObject({
      NEXT_PUBLIC_SUPABASE_URL: "http://127.0.0.1:56601",
      NEXT_PUBLIC_SUPABASE_ANON_KEY: "local-public",
      SUPABASE_SERVICE_ROLE_KEY: "local-private",
      AI_MOCK: "1",
      OPENROUTER_API_KEY: "",
    });
    expect(result).not.toContain("not-for-the-app");
    expect(result).not.toContain("unexpected");
  });

  test("supports older CLI output", () => {
    const result = localConfig(template, [base, "ANON_KEY=local.anon", "SERVICE_ROLE_KEY=local.admin"].join("\n"));
    expect(parseEnv(result).SUPABASE_SERVICE_ROLE_KEY).toBe("local.admin");
  });

  test.each(["https://other.supabase.co", "http://localhost.attacker.invalid:54321", "http://127.0.0.1:54321@other.invalid", ""])(
    "refuses a missing or non-local project URL (%s)",
    (url) => expect(() => localConfig(template, "API_URL=" + url + "\n" + keys)).toThrow(/local Supabase CLI URL/),
  );

  test("requires both keys without echoing them", () => {
    expect(() => localConfig(template, base + "\nSECRET_KEY=private")).toThrow("The local Supabase CLI did not return both required keys.");
  });
});
