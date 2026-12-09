// FILE: src/app/trips/page.tsx

import type { Metadata } from "next";
import AppShell from "@/components/layout/AppShell";
import TripsPage from "./TripsPage";

export const metadata: Metadata = {
  title: "Trips | VOYAGE",
  description: "Track, manage and relive all your journeys in one place.",
};

export default function TripsRoute() {
  return (
    <AppShell>
      <TripsPage />
    </AppShell>
  );
}
