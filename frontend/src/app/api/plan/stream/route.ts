import { errorBody, plannerBackendUrl, plannerHeaders } from "@/lib/server/plannerProxy";

// The itinerary is generated one day at a time (up to 21 model calls), which can
// run well past 90 s. Vercel Functions with Fluid compute allow up to 300 s on
// every plan; the API enforces its own budget (PLANNER_STREAM_BUDGET_SECONDS).
export const maxDuration = 300;

const HEADERS_TIMEOUT_MS = 30_000;

export async function POST(request: Request) {
  const backendUrl = plannerBackendUrl();
  if (!backendUrl) {
    return Response.json({ error: "The Python planning service is not connected." }, { status: 503 });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return Response.json({ error: "We couldn't read your request." }, { status: 400 });
  }

  // Only the wait for response headers is time-boxed. The stream itself must not
  // share a fixed deadline, otherwise long trips were cut off mid-way at 85 s.
  // The browser disconnecting (request.signal) still cancels the upstream call.
  const controller = new AbortController();
  const headersTimer = setTimeout(() => controller.abort(new DOMException("Timed out", "TimeoutError")), HEADERS_TIMEOUT_MS);
  request.signal.addEventListener("abort", () => controller.abort(), { once: true });

  try {
    const upstream = await fetch(`${backendUrl}/api/v1/plan/stream`, {
      method: "POST",
      headers: await plannerHeaders(request),
      body: JSON.stringify(body),
      cache: "no-store",
      signal: controller.signal,
    });
    clearTimeout(headersTimer);

    if (!upstream.ok || !upstream.body) {
      const payload = await upstream.json().catch(() => null);
      return Response.json(errorBody(payload, "The planning service could not start this itinerary."), {
        status: upstream.ok ? 502 : upstream.status,
        headers: upstream.headers.get("retry-after") ? { "Retry-After": upstream.headers.get("retry-after")! } : undefined,
      });
    }

    return new Response(upstream.body, {
      status: 200,
      headers: {
        "Content-Type": "application/x-ndjson; charset=utf-8",
        "Cache-Control": "no-cache, no-transform",
        "X-Accel-Buffering": "no",
      },
    });
  } catch (error) {
    clearTimeout(headersTimer);
    const timedOut = error instanceof Error && (error.name === "TimeoutError" || error.name === "AbortError");
    console.error("VOYAGE streaming planner proxy failed:", error instanceof Error ? error.name : "unknown");
    return Response.json(
      { error: timedOut ? "The planning service took too long to respond. Please try again." : "The planning service is temporarily unreachable." },
      { status: 503 },
    );
  }
}
