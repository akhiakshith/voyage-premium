// FILE: src/app/saved/page.tsx

import type { Metadata } from "next";
import AppShell from "@/components/layout/AppShell";
import SavedContent from "./SavedContent";
export const metadata: Metadata = { title: "Saved Places", description: "Your saved destinations, stays and trip ideas." };
export default function SavedPage() { return <AppShell><SavedContent /></AppShell>; }
