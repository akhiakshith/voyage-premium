// FILE: src/app/onboarding/page.tsx

import type { Metadata } from "next";
import OnboardingExperience from "./OnboardingExperience";
export const metadata: Metadata = { title: "Welcome to VOYAGE", description: "Set your travel preferences to personalise VOYAGE." };
export default function OnboardingPage() { return <OnboardingExperience />; }
