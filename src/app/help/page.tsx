// FILE: src/app/help/page.tsx

import type { Metadata } from "next";
import AppShell from "@/components/layout/AppShell";
import HelpContent from "./HelpContent";
export const metadata: Metadata = { title: "Help & Support", description: "Find answers and get help with VOYAGE." };
export default function HelpPage() { return <AppShell><HelpContent /></AppShell>; }
