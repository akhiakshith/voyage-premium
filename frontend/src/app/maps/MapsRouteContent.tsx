"use client";

import { PlanMap, usePlanFromUrl } from "@/components/plan/PlanContext";
import MapsPage from "./MapsPage";

/** /maps?plan=<id> shows that plan's stops; plain /maps keeps the sample journey. */
export default function MapsRouteContent() {
  const { plan, ready } = usePlanFromUrl();
  if (!ready) return <div aria-label="Loading map" style={{ minHeight: "60vh" }} />;
  return plan ? <PlanMap plan={plan} /> : <MapsPage />;
}
