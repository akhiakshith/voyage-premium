// FILE: src/app/profile/page.tsx

import type { Metadata } from "next";
import AppShell from "@/components/layout/AppShell";
import ProfileContent from "./ProfileContent";

export const metadata: Metadata = { title: "Profile", description: "Your VOYAGE profile and travel preferences." };
export default function ProfilePage() { return <AppShell><ProfileContent /></AppShell>; }
