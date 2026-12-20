import { NextResponse } from "next/server";
import { errorBody, plannerBackendUrl, plannerHeaders } from "@/lib/server/plannerProxy";

// One model call that reads the files; FastAPI caps it at ~70 s.
export const maxDuration = 90;

/** Hosts reject request bodies over a few MB, so refuse early with a clear message. */
const MAX_BODY_BYTES = 4_400_000;

export async function POST(request: Request) {
  const backendUrl = plannerBackendUrl();
  if (!backendUrl) {
    return NextResponse.json(
      { error: "The Python planning service is not connected. Configure VOYAGE_API_URL in Vercel." },
      { status: 503 },
    );
  }

  const declared = Number(request.headers.get("content-length") ?? 0);
  if (declared > MAX_BODY_BYTES) {
    return NextResponse.json({ error: "These files are too large together. Try fewer or smaller files." }, { status: 413 });
  }

  let raw: string;
  try {
    raw = await request.text();
  } catch {
    return NextResponse.json({ error: "We couldn't read your files. Please try again." }, { status: 400 });
  }
  if (raw.length > MAX_BODY_BYTES) {
    return NextResponse.json({ error: "These files are too large together. Try fewer or smaller files." }, { status: 413 });
  }

  try {
    const upstream = await fetch(`${backendUrl}/api/v1/plan/read-documents`, {
      method: "POST",
      headers: await plannerHeaders(request),
      body: raw,
      cache: "no-store",
      signal: AbortSignal.timeout(85_000),
    });
    const payload = await upstream.json().catch(() => null);
    if (!upstream.ok) {
      const response = NextResponse.json(
        errorBody(payload, "These files could not be read right now."),
        { status: upstream.status },
      );
      const retryAfter = upstream.headers.get("retry-after");
      if (retryAfter) response.headers.set("Retry-After", retryAfter);
      return response;
    }
    return NextResponse.json(payload ?? { error: "The service returned an invalid response." }, { status: payload ? 200 : 502 });
  } catch (error) {
    console.error("Document reader proxy failed:", error instanceof Error ? error.name : "unknown");
    return NextResponse.json(
      { error: error instanceof Error && (error.name === "TimeoutError" || error.name === "AbortError")
        ? "Reading the files is taking longer than expected. Please try again."
        : "The planning service is temporarily unreachable. Please try again." },
      { status: 503 },
    );
  }
}
