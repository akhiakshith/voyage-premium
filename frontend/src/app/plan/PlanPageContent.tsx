
// FILE: src/app/plan/PlanPageContent.tsx

import PlanStudio from "./PlanStudio";

type PlanPageContentProps = { prompt: string };

export default function PlanPageContent({ prompt }: PlanPageContentProps) {
  return <PlanStudio key={prompt} initialPrompt={prompt} />;
}
