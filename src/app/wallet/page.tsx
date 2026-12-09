// FILE: src/app/wallet/page.tsx

import type { Metadata } from "next";
import AppShell from "@/components/layout/AppShell";
import WalletContent from "./WalletContent";
export const metadata: Metadata = { title: "Travel Wallet", description: "Keep your travel documents and booking references together." };
export default function WalletPage() { return <AppShell><WalletContent /></AppShell>; }
