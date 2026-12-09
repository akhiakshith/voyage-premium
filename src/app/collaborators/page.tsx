// FILE: src/app/collaborators/page.tsx

import type { Metadata } from "next";
import AppShell from "@/components/layout/AppShell";
import CollaboratorsContent from "./CollaboratorsContent";
export const metadata: Metadata = { title: "Shared Trips", description: "Plan journeys together with your travel companions." };
export default function CollaboratorsPage() { return <AppShell><CollaboratorsContent /></AppShell>; }
