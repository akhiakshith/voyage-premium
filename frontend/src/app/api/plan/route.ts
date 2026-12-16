import { NextResponse } from "next/server";
import { errorBody, plannerBackendUrl, plannerHeaders } from "@/lib/server/plannerProxy";

// Destination discovery is a single model call; FastAPI caps it at ~75 s.
export const maxDuration = 90;

export async function POST(request: Request) {
  const backendUrl = plannerBackendUrl();
  if (!backendUrl) {
    return NextResponse.json(
      { error: "The Python planning service is not connected. Configure VOYAGE_API_URL in Vercel." },
      { status: 503 },
    );
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "We couldn't read your request. Please try again." }, { status: 400 });
  }

  try {
    const upstream = await fetch(`${backendUrl}/api/v1/plan`, {
      method: "POST",
      headers: await plannerHeaders(request),
      body: JSON.stringify(body),
      cache: "no-store",
      signal: AbortSignal.timeout(85_000),
    });
    const payload = await upstream.json().catch(() => null);
    if (!upstream.ok) {
      const response = NextResponse.json(
        errorBody(payload, "The planning service could not complete this request."),
        { status: upstream.status },
      );
      const retryAfter = upstream.headers.get("retry-after");
      if (retryAfter) response.headers.set("Retry-After", retryAfter);
      return response;
    }
    return NextResponse.json(payload ?? { error: "The planning service returned an invalid response." }, {
      status: payload ? 200 : 502,
    });
  } catch (error) {
    console.error("Python planner proxy failed:", error instanceof Error ? error.name : "unknown");
    return NextResponse.json(
      { error: error instanceof Error && (error.name === "TimeoutError" || error.name === "AbortError")
        ? "The itinerary is taking longer than expected. Please try again."
        : "The planning service is temporarily unreachable. Please try again." },
      { status: 503 },
    );
  }
}
