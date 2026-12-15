import { spawnSync } from "node:child_process";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { parseEnv } from "node:util";

const root = new URL("../", import.meta.url);
const output = new URL(".env.local", root);

export function localConfig(template, status) {
  const { API_URL, PUBLISHABLE_KEY, ANON_KEY, SECRET_KEY, SERVICE_ROLE_KEY } = parseEnv(status);
  if (!/^https?:\/\/(127\.0\.0\.1|localhost|\[::1\]):\d+$/.test(API_URL ?? "")) {
    throw new Error("Expected the local Supabase CLI URL. No configuration written.");
  }

  const settings = {
    NEXT_PUBLIC_SUPABASE_URL: API_URL,
    NEXT_PUBLIC_SUPABASE_ANON_KEY: PUBLISHABLE_KEY || ANON_KEY,
    SUPABASE_SERVICE_ROLE_KEY: SECRET_KEY || SERVICE_ROLE_KEY,
    OPENROUTER_API_KEY: "",
    AI_MOCK: "1",
  };
  const valid = (key) => typeof key === "string" && /^[A-Za-z0-9._-]+$/.test(key);
  if (!valid(settings.NEXT_PUBLIC_SUPABASE_ANON_KEY) || !valid(settings.SUPABASE_SERVICE_ROLE_KEY)) {
    throw new Error("The local Supabase CLI did not return both required keys.");
  }

  // Copy only app settings. CLI output also includes credentials for other services.
  for (const [name, value] of Object.entries(settings)) {
    const assignment = new RegExp("^" + name + "=.*$", "gm");
    if (template.match(assignment)?.length !== 1) throw new Error("Check .env.example for " + name);
    template = template.replace(assignment, name + "=" + value);
  }
  return template;
}

function cli(args) {
  const result = spawnSync("supabase", args, {
    cwd: root,
    encoding: "utf8",
    shell: process.platform === "win32",
    stdio: ["ignore", "pipe", "pipe"],
    maxBuffer: 16 * 1024 * 1024,
  });
  if (result.status !== 0) {
    throw new Error("Check Docker and run npx supabase " + args[0] + " for diagnostics.");
  }
  return result.stdout;
}

function prepare() {
  if (existsSync(output)) {
    throw new Error(".env.local already exists. Kept it unchanged. Use npx supabase start to restart your local stack.");
  }
  if (Object.keys(process.env).some((key) => /^(NEXT_PUBLIC_SUPABASE_URL|NEXT_PUBLIC_SUPABASE_ANON_KEY|SUPABASE_SERVICE_ROLE_KEY|AI_MOCK)$/.test(key))) {
    throw new Error("Use a shell without exported Supabase or AI_MOCK settings. They take priority over .env.local.");
  }
  const template = readFileSync(new URL(".env.example", root), "utf8");
  console.log("Starting Supabase in Docker. The first run may take a few minutes.");
  cli(["start"]);
  const config = localConfig(template, cli(["status", "-o", "env"]));
  writeFileSync(output, config, { flag: "wx", mode: 0o600 });
  console.log("Created .env.local for local Supabase with mock AI. Run npm run dev.");
}

if (import.meta.main) {
  try {
    prepare();
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
}
