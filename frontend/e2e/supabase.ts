// Small helpers for Supabase Auth's REST API and the VOYAGE API, used outside
// the browser (setup, teardown, and checks that one user can't see another's data).
import fs from "node:fs";
import {
  API_URL, SERVICE_ROLE_KEY, SUPABASE_ANON_KEY, SUPABASE_URL, TRIPS_FILE, USERS_FILE, STATE_DIR,
  type TestState, type TestUser,
} from "./config";

export async function passwordToken(user: TestUser): Promise<string> {
  const response = await fetch(`${SUPABASE_URL}/auth/v1/token?grant_type=password`, {
    method: "POST",
    headers: { apikey: SUPABASE_ANON_KEY, "Content-Type": "application/json" },
    body: JSON.stringify({ email: user.email, password: user.password }),
  });
  const body = await response.json().catch(() => ({}));
  if (!response.ok || !body.access_token) {
    const reason = body.error_description || body.msg || body.error || `HTTP ${response.status}`;
    throw new Error(`Could not sign in ${user.email} through Supabase: ${reason}`);
  }
  return body.access_token as string;
}

function adminHeaders() {
  return { apikey: SERVICE_ROLE_KEY, Authorization: `Bearer ${SERVICE_ROLE_KEY}`, "Content-Type": "application/json" };
}

export async function adminCreateUser(email: string, password: string): Promise<TestUser> {
  const response = await fetch(`${SUPABASE_URL}/auth/v1/admin/users`, {
    method: "POST",
    headers: adminHeaders(),
    body: JSON.stringify({ email, password, email_confirm: true, user_metadata: { full_name: "VOYAGE test" } }),
  });
  const body = await response.json().catch(() => ({}));
  if (!response.ok || !body.id) throw new Error(`Could not create test user ${email}: ${body.msg || body.message || response.status}`);
  return { email, password, id: body.id };
}

export async function adminDeleteUser(id: string) {
  await fetch(`${SUPABASE_URL}/auth/v1/admin/users/${id}`, { method: "DELETE", headers: adminHeaders() });
}

/** Test users whose email starts with the prefix (for sign-up test cleanup). */
export async function adminFindUsers(prefix: string): Promise<{ id: string; email: string }[]> {
  const response = await fetch(`${SUPABASE_URL}/auth/v1/admin/users?per_page=1000`, { headers: adminHeaders() });
  const body = await response.json().catch(() => ({}));
  const users: { id: string; email: string }[] = body.users ?? [];
  return users.filter((u) => u.email?.startsWith(prefix));
}

export async function voyageApi(token: string | null, method: string, path: string, body?: unknown) {
  const headers: Record<string, string> = {};
  if (token) headers.Authorization = `Bearer ${token}`;
  if (body !== undefined) headers["Content-Type"] = "application/json";
  const response = await fetch(`${API_URL}/api/v1${path}`, { method, headers, body: body === undefined ? undefined : JSON.stringify(body) });
  const json = await response.json().catch(() => ({}));
  return { status: response.status, json };
}

export function readState(): TestState {
  return JSON.parse(fs.readFileSync(USERS_FILE, "utf8")) as TestState;
}

export function writeState(state: TestState) {
  fs.mkdirSync(STATE_DIR, { recursive: true });
  fs.writeFileSync(USERS_FILE, JSON.stringify(state, null, 2));
}

/** Remember a trip a test created, so teardown can delete it if the test fails part-way. */
export function trackTrip(ownerEmail: string, tripId: string) {
  fs.mkdirSync(STATE_DIR, { recursive: true });
  const list: { ownerEmail: string; tripId: string }[] = fs.existsSync(TRIPS_FILE) ? JSON.parse(fs.readFileSync(TRIPS_FILE, "utf8")) : [];
  list.push({ ownerEmail, tripId });
  fs.writeFileSync(TRIPS_FILE, JSON.stringify(list, null, 2));
}

export function trackedTrips(): { ownerEmail: string; tripId: string }[] {
  return fs.existsSync(TRIPS_FILE) ? JSON.parse(fs.readFileSync(TRIPS_FILE, "utf8")) : [];
}
