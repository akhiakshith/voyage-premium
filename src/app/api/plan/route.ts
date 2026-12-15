import { NextResponse } from "next/server";

// The planner is hosted by the Python FastAPI service. The browser continues
// to call the same Next.js endpoint, so the UI contract does not change.
export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  const backendUrl = process.env.VOYAGE_API_URL?.trim();
  if (!backendUrl) {
    return NextResponse.json(
      { error: "The Python planning service is not connected yet. Configure VOYAGE_API_URL in the deployment environment." },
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
    const upstream = await fetch(`${backendUrl.replace(/\\/$/, "")}/api/v1/plan`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
      cache: "no-store",
      signal: AbortSignal.timeout(30_000),
    });
    const payload = await upstream.json().catch(() => ({ error: "The planning service returned an invalid response." }));
    return NextResponse.json(payload, { status: upstream.status });
  } catch (error) {
    console.error("Python planner proxy failed:", error);
    return NextResponse.json(
      { error: error instanceof Error && error.name === "TimeoutError"
        ? "The request took too long. Please try again."
        : "The planning service is temporarily unreachable. Please try again." },
      { status: 503 },
    );
  }
}
