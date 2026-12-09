
// FILE: src/app/plan/PlanPageContent.tsx

"use client";

import { useSearchParams } from "next/navigation";
import PlanStudio from "./PlanStudio";

export default function PlanPageContent() {
  const searchParams = useSearchParams();
  const prompt = searchParams.get("q") ?? "";

  return <PlanStudio initialPrompt={prompt} />;
}
