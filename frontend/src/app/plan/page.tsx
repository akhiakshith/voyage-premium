
// FILE: src/app/plan/page.tsx

import type { Metadata } from "next";
import "leaflet/dist/leaflet.css";
import AppShell from "@/components/layout/AppShell";
import PlanPageContent from "./PlanPageContent";

export const metadata: Metadata = {
  title: "AI Travel Planner",
  description: "Plan thoughtful journeys with VOYAGE AI.",
};

export const instant = false;

export default async function PlanPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string | string[] }>;
}) {
  const query = await searchParams;
  const prompt = typeof query.q === "string" ? query.q : "";

  return (
    <AppShell>
      <PlanPageContent prompt={prompt} />
    </AppShell>
  );
}
