import fs from "node:fs";
import crypto from "node:crypto";
import { SERVICE_ROLE_KEY, SUPABASE_ANON_KEY, SUPABASE_URL, TRIPS_FILE, setting, type TestUser } from "./config";
import { adminCreateUser, passwordToken, writeState } from "./supabase";

export default async function globalSetup() {
  if (!SUPABASE_URL || !SUPABASE_ANON_KEY) {
    throw new Error("Supabase isn't configured: set SUPABASE_URL and SUPABASE_ANON_KEY in the repo .env (or frontend/.env.local).");
  }
  if (fs.existsSync(TRIPS_FILE)) fs.rmSync(TRIPS_FILE);

  if (SERVICE_ROLE_KEY) {
    // Two fresh, confirmed users; global-teardown deletes them and everything they own.
    const stamp = `${Date.now()}-${crypto.randomBytes(3).toString("hex")}`;
    const password = `Voyage-${crypto.randomBytes(9).toString("base64url")}9!`;
    const users = [
      await adminCreateUser(`voyage-e2e-${stamp}-a@example.com`, password),
      await adminCreateUser(`voyage-e2e-${stamp}-b@example.com`, password),
    ];
    writeState({ createdUsers: true, users });
    return;
  }

  const users: TestUser[] = [];
  for (const suffix of ["", "_2"]) {
    const email = setting(`E2E_EMAIL${suffix}`);
    const password = setting(`E2E_PASSWORD${suffix}`);
    if (email && password) users.push({ email, password });
  }
  if (users.length === 0) {
    throw new Error(
      "No test accounts. Either add SUPABASE_SERVICE_ROLE_KEY to frontend/e2e/.env.e2e (tests then create and delete their own users), " +
      "or create a confirmed test user in Supabase (Authentication > Users > Add user, auto-confirm) and set E2E_EMAIL and E2E_PASSWORD there.",
    );
  }
  // Fail early, with Supabase's own reason, if an account can't sign in.
  for (const user of users) await passwordToken(user);
  writeState({ createdUsers: false, users });
}
