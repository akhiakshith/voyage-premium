import { NextResponse } from "next/server";

// Keep the browser contract while the planner runs in FastAPI.
export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

export async function POST(request: Request) {
  // A deployment env override is preferred; this is the currently configured
  // Render service URL so previews do not silently point at localhost.
  const backendUrl = (process.env.VOYAGE_API_URL || "https://voyage-backend-3tce.onrender.com").trim();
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
    const upstream = await fetch(`${backendUrl.replace(/\/$/, "")}/api/v1/plan`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
      cache: "no-store",
      // The Python service allows up to 45 seconds for the model response.
      signal: AbortSignal.timeout(60_000),
    });
    const payload = await upstream.json().catch(() => ({ error: "The planning service returned an invalid response." }));
    return NextResponse.json(payload, { status: upstream.status });
  } catch (error) {
    console.error("Python planner proxy failed:", error);
    return NextResponse.json(
      { error: error instanceof Error && (error.name === "TimeoutError" || error.name === "AbortError")
        ? "The itinerary is taking longer than expected. Please try again."
        : "The planning service is temporarily unreachable. Please try again." },
      { status: 503 },
    );
  }
}