import type { Metadata } from "next";
import { Suspense } from "react";
import AppShell from "@/components/layout/AppShell";
import TripDetail from "./TripDetail";

export const metadata: Metadata = { title: "Trip | VOYAGE" };

// The whole route reads the URL (trip id, and AppShell's current path), so it
// renders inside Suspense rather than being prerendered.
export default function TripDetailRoute() {
  return (
    <Suspense fallback={<div aria-label="Loading trip" style={{ minHeight: "60vh" }} />}>
      <AppShell>
        <TripDetail />
      </AppShell>
    </Suspense>
  );
}
