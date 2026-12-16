// FILE: src/app/maps/page.tsx

import type { Metadata } from "next";
import "leaflet/dist/leaflet.css";
import AppShell from "@/components/layout/AppShell";
import MapsRouteContent from "./MapsRouteContent";

export const metadata: Metadata = {
  title: "Maps | VOYAGE",
  description:
    "Explore your actual journey on a live map, from the flight route to each stop in Bali.",
};

export default function MapsRoute() {
  return (
    <AppShell>
      <MapsRouteContent />
    </AppShell>
  );
}
