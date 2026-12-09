// FILE: src/app/stays/page.tsx

import type { Metadata } from "next";
import { Suspense } from "react";
import AppShell from "@/components/layout/AppShell";
import StaysPage from "./StaysPage";

export const metadata: Metadata = {
  title: "Stays",
  description:
    "Discover considered stays, beautiful hotels, private villas and distinctive places to stay with VOYAGE.",
};

export default function StaysRoute() {
  return (
    <AppShell>
      <Suspense fallback={<div aria-label="Loading stays" />}>
        <StaysPage />
      </Suspense>
    </AppShell>
  );
}