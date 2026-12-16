import { createClient } from "@/lib/supabase/server";

/** Base URL of the FastAPI service, or "" when it is not configured. */
export function plannerBackendUrl(): string {
  const url = (
    process.env.VOYAGE_API_URL ||
    (process.env.NODE_ENV === "development" ? "http://localhost:8000" : "")
  ).trim();
  return url.replace(/\/$/, "");
}

/**
 * Headers for server-to-server planner calls.
 *
 * - The browser's IP is forwarded with a shared secret so the API can rate-limit
 *   per visitor instead of treating every request as coming from Vercel.
 * - The signed-in user's access token is forwarded when present, so the API can
 *   enforce PLANNER_REQUIRE_AUTH without a separate browser round-trip.
 */
export async function plannerHeaders(request: Request): Promise<Headers> {
  const headers = new Headers({ "Content-Type": "application/json" });

  const secret = process.env.VOYAGE_PROXY_SECRET;
  const clientIp =
    request.headers.get("x-real-ip") ||
    request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ||
    "";
  if (secret && clientIp) {
    headers.set("X-Voyage-Proxy-Secret", secret);
    headers.set("X-Voyage-Client-IP", clientIp.slice(0, 64));
  }

  try {
    const supabase = await createClient();
    const { data } = await supabase.auth.getSession();
    if (data.session?.access_token) {
      headers.set("Authorization", `Bearer ${data.session.access_token}`);
    }
  } catch {
    // Planning remains available to signed-out visitors unless the API requires auth.
  }

  const requestId = request.headers.get("x-vercel-id") || crypto.randomUUID();
  headers.set("X-Request-ID", requestId.slice(0, 128));
  return headers;
}

/** Normalises FastAPI ({detail}) and proxy ({error}) error bodies to {error}. */
export function errorBody(payload: unknown, fallback: string) {
  const body = (payload ?? {}) as { detail?: unknown; error?: unknown };
  const detail = Array.isArray(body.detail)
    ? "Some trip details are invalid. Please review them and try again."
    : body.detail;
  const message = typeof detail === "string" ? detail : typeof body.error === "string" ? body.error : fallback;
  return { error: message };
}
