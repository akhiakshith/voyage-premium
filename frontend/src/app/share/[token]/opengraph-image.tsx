import { ImageResponse } from "next/og";
import { getSharedTripPreview, previewDateRange } from "@/lib/server/sharedTripPreview";

export const alt = "A trip shared on VOYAGE";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

type Props = { params: Promise<{ token: string }> };

/** Link-preview card for a shared trip: title, place, length and dates. Falls back to a plain brand card. */
export default async function Image({ params }: Props) {
  const { token } = await params;
  const trip = await getSharedTripPreview(token);
  const dates = trip ? previewDateRange(trip.startDate, trip.endDate) : "";
  const facts = trip
    ? [trip.duration, trip.travellers ? `${trip.travellers} ${trip.travellers === 1 ? "traveller" : "travellers"}` : null, dates]
        .filter(Boolean)
        .join("  ·  ")
    : "";

  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          flexDirection: "column",
          justifyContent: "space-between",
          background: "#092D29",
          color: "#F4EFE6",
          padding: 72,
        }}
      >
        <div style={{ display: "flex", fontSize: 34, letterSpacing: 10, color: "#F45B16", fontWeight: 700 }}>VOYAGE</div>
        <div style={{ display: "flex", flexDirection: "column", alignItems: "flex-start", width: "100%" }}>
          {trip ? (
            <div style={{ display: "flex", flexDirection: "column", alignItems: "flex-start", width: "100%" }}>
              <div style={{ display: "flex", fontSize: 30, color: "#F4EFE6", opacity: 0.7, marginBottom: 18 }}>{trip.destination}</div>
              <div style={{ display: "flex", fontSize: trip.title.length > 48 ? 56 : 72, fontWeight: 700, lineHeight: 1.1 }}>{trip.title}</div>
              {facts ? <div style={{ display: "flex", fontSize: 32, marginTop: 28, opacity: 0.85 }}>{facts}</div> : null}
            </div>
          ) : (
            <div style={{ display: "flex", fontSize: 72, fontWeight: 700, lineHeight: 1.1 }}>Someone shared a trip with you</div>
          )}
        </div>
        <div style={{ display: "flex", fontSize: 26, opacity: 0.6 }}>Open the link to see the day-by-day plan</div>
      </div>
    ),
    { ...size },
  );
}
