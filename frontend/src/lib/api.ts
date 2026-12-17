import { createClient } from "@/lib/supabase/client";

type ApiError = { detail?: string; error?: string; message?: string };

export async function apiRequest<T>(
  path: string,
  init: RequestInit = {},
): Promise<T> {
  const supabase = createClient();
  const { data, error } = await supabase.auth.getSession();
  if (error || !data.session?.access_token) {
    throw new Error("Please sign in to access your travel data.");
  }

  const base = process.env.NEXT_PUBLIC_VOYAGE_API_URL?.replace(/\/$/, "");
  const url = base ? `${base}/api/v1${path}` : `/api/v1${path}`;
  const headers = new Headers(init.headers);
  headers.set("Authorization", `Bearer ${data.session.access_token}`);
  if (init.body && !headers.has("Content-Type")) {
    headers.set("Content-Type", "application/json");
  }

  let response: Response;
  try {
    response = await fetch(url, { ...init, headers, cache: "no-store" });
  } catch {
    throw new Error("VOYAGE could not reach its API. Please try again.");
  }

  if (response.status === 204) return undefined as T;
  const payload = await response.json().catch(() => ({} as ApiError));
  if (!response.ok) {
    const message = (payload as ApiError).detail
      || (payload as ApiError).error
      || (payload as ApiError).message
      || "The request could not be completed.";
    throw new Error(message);
  }
  return payload as T;
}

export function apiJson(method: string, body?: unknown): RequestInit {
  return {
    method,
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  };
}

/** Request to a public endpoint: no sign-in, no Authorization header. */
export async function publicRequest<T>(path: string): Promise<T> {
  const base = process.env.NEXT_PUBLIC_VOYAGE_API_URL?.replace(/\/$/, "");
  const url = base ? `${base}/api/v1${path}` : `/api/v1${path}`;
  let response: Response;
  try {
    response = await fetch(url, { cache: "no-store" });
  } catch {
    throw new Error("VOYAGE could not reach its API. Please try again.");
  }
  const payload = await response.json().catch(() => ({} as ApiError));
  if (!response.ok) {
    throw new Error((payload as ApiError).detail || "The request could not be completed.");
  }
  return payload as T;
}
