export const maxDuration = 90;

export async function POST(request: Request) {
  const backendUrl = (
    process.env.VOYAGE_API_URL ||
    (process.env.NODE_ENV === "development" ? "http://localhost:8000" : "")
  ).trim();

  if (!backendUrl) {
    return Response.json(
      { error: "The Python planning service is not connected." },
      { status: 503 }
    );
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return Response.json(
      { error: "We couldn't read your request." },
      { status: 400 }
    );
  }

  try {
    const upstream = await fetch(
      `${backendUrl.replace(/\/$/, "")}/api/v1/plan/stream`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
        cache: "no-store",
        signal: AbortSignal.timeout(85_000),
      }
    );

    if (!upstream.ok || !upstream.body) {
      const payload = await upstream.json().catch(() => ({}));
      return Response.json(payload, { status: upstream.status || 503 });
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
    console.error("VOYAGE streaming planner proxy failed:", error);
    return Response.json(
      {
        error: error instanceof Error && error.name === "TimeoutError"
          ? "The itinerary took too long. Please try again."
          : "The planning service is temporarily unreachable.",
      },
      { status: 503 }
    );
  }
}
