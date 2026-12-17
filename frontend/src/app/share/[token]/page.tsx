import type { Metadata } from "next";
import { Suspense } from "react";
import AppShell from "@/components/layout/AppShell";
import SharedTripView from "./SharedTripView";

export const metadata: Metadata = {
  title: "Shared trip | VOYAGE",
  // A share link is for the people it was sent to, not for search engines.
  robots: { index: false, follow: false },
};

export default function SharedTripRoute() {
  return (
    <Suspense fallback={<div aria-label="Loading trip" style={{ minHeight: "60vh" }} />}>
      <AppShell>
        <SharedTripView />
      </AppShell>
    </Suspense>
  );
}
