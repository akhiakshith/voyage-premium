import { NextResponse } from "next/server";
import { errorBody, plannerBackendUrl, plannerHeaders } from "@/lib/server/plannerProxy";

// Regenerates only the affected days: a routing call plus one call per day.
export const maxDuration = 120;

export async function POST(request: Request) {
  const backendUrl = plannerBackendUrl();
  if (!backendUrl) {
    return NextResponse.json({ error: "The Python planning service is not connected." }, { status: 503 });
  }
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "We couldn't read your request." }, { status: 400 });
  }
  try {
    const upstream = await fetch(`${backendUrl}/api/v1/plan/refine`, {
      method: "POST",
      headers: await plannerHeaders(request),
      body: JSON.stringify(body),
      cache: "no-store",
      signal: AbortSignal.timeout(115_000),
    });
    const payload = await upstream.json().catch(() => null);
    if (!upstream.ok || !payload) {
      return NextResponse.json(errorBody(payload, "The plan could not be updated."), { status: upstream.ok ? 502 : upstream.status });
    }
    return NextResponse.json(payload);
  } catch (error) {
    const timedOut = error instanceof Error && (error.name === "TimeoutError" || error.name === "AbortError");
    return NextResponse.json(
      { error: timedOut ? "Updating the plan took too long. Try changing fewer days at once." : "The planning service is temporarily unreachable." },
      { status: 503 },
    );
  }
}
