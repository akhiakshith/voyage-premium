import type { Metadata } from "next";
import { Suspense } from "react";
import AppShell from "@/components/layout/AppShell";
import { getSharedTripPreview, previewDateRange } from "@/lib/server/sharedTripPreview";
import SharedTripView from "./SharedTripView";

type Props = { params: Promise<{ token: string }> };

/** Link previews show the trip's title, place and dates only, and the page stays out of search engines. */
export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { token } = await params;
  const trip = await getSharedTripPreview(token);
  // A share link is for the people it was sent to, not for search engines.
  const robots = { index: false, follow: false };
  if (!trip) return { title: "Shared trip", robots };
  const dates = previewDateRange(trip.startDate, trip.endDate);
  const description = [trip.destination, trip.duration, dates].filter(Boolean).join(" · ");
  return {
    title: trip.title,
    description,
    robots,
    openGraph: { title: trip.title, description, type: "website" },
    twitter: { card: "summary_large_image", title: trip.title, description },
  };
}

export default function SharedTripRoute() {
  return (
    <Suspense fallback={<div aria-label="Loading trip" style={{ minHeight: "60vh" }} />}>
      <AppShell>
        <SharedTripView />
      </AppShell>
    </Suspense>
  );
}
