
// FILE: src/app/plan/page.tsx

import type { Metadata } from "next";
import { Suspense } from "react";
import AppShell from "@/components/layout/AppShell";
import PlanPageContent from "./PlanPageContent";

export const metadata: Metadata = {
  title: "AI Travel Planner",
  description: "Plan thoughtful journeys with VOYAGE AI.",
};

function PlanLoading() {
  return (
    <div
      style={{
        minHeight: "60vh",
        display: "grid",
        placeItems: "center",
        color: "var(--text-secondary)",
        fontFamily: "var(--font-interface)",
      }}
    >
      Preparing your journey...
    </div>
  );
}

export default function PlanPage() {
  return (
    <AppShell>
      <Suspense fallback={<PlanLoading />}>
        <PlanPageContent />
      </Suspense>
    </AppShell>
  );
}
