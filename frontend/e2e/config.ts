// Settings for the end-to-end tests, read from (first match wins):
//   1. the shell environment
//   2. frontend/e2e/.env.e2e      (test-only settings; git-ignored)
//   3. the repo root .env          (your normal backend settings)
//   4. frontend/.env.local         (your normal frontend settings)
// Values are parsed here instead of being loaded into process.env, so private
// keys are never passed on to the servers the tests start.
import fs from "node:fs";
import path from "node:path";

export const FRONTEND_DIR = path.resolve(__dirname, "..");
export const ROOT_DIR = path.resolve(FRONTEND_DIR, "..");

function parseEnv(file: string): Record<string, string> {
  if (!fs.existsSync(file)) return {};
  const out: Record<string, string> = {};
  for (const raw of fs.readFileSync(file, "utf8").split(/\r?\n/)) {
    const line = raw.trim();
    if (!line || line.startsWith("#")) continue;
    const eq = line.indexOf("=");
    if (eq < 1) continue;
    const key = line.slice(0, eq).replace(/^export\s+/, "").trim();
    let value = line.slice(eq + 1).trim();
    if ((value.startsWith('"') && value.endsWith('"')) || (value.startsWith("'") && value.endsWith("'"))) value = value.slice(1, -1);
    out[key] = value;
  }
  return out;
}

const sources = [
  parseEnv(path.join(__dirname, ".env.e2e")),
  parseEnv(path.join(ROOT_DIR, ".env")),
  parseEnv(path.join(FRONTEND_DIR, ".env.local")),
];

export function setting(name: string): string {
  if (process.env[name]) return process.env[name] as string;
  for (const source of sources) if (source[name]) return source[name];
  return "";
}

export const ROOT_ENV_FILE = path.join(ROOT_DIR, ".env");

export const SUPABASE_URL = (setting("SUPABASE_URL") || setting("NEXT_PUBLIC_SUPABASE_URL")).replace(/\/$/, "");
export const SUPABASE_ANON_KEY = setting("SUPABASE_ANON_KEY") || setting("NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY") || setting("NEXT_PUBLIC_SUPABASE_ANON_KEY");
export const SUPABASE_PUBLISHABLE_KEY = setting("NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY") || SUPABASE_ANON_KEY;
export const SERVICE_ROLE_KEY = setting("SUPABASE_SERVICE_ROLE_KEY");

/** "1" uses the real OpenRouter model from your .env instead of the stand-in. */
export const REAL_AI = setting("E2E_REAL_AI") === "1";

export const PORTS = { web: 3100, api: 8100, ai: 9100 };
export const WEB_URL = `http://localhost:${PORTS.web}`;
export const API_URL = `http://localhost:${PORTS.api}`;
export const PROXY_SECRET = "voyage-e2e-proxy-secret";

export const STATE_DIR = path.join(__dirname, ".state");
export const USERS_FILE = path.join(STATE_DIR, "users.json");
export const TRIPS_FILE = path.join(STATE_DIR, "trips.json");

export type TestUser = { email: string; password: string; id?: string };
export type TestState = { createdUsers: boolean; users: TestUser[] };
