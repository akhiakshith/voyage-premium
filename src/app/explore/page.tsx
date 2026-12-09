
 // FILE: src/app/explore/page.tsx

import { Suspense } from "react";
import AppShell from "@/components/layout/AppShell";
import ExplorePage from "./ExplorePage";

export default function Explore() {
  return (
    <AppShell>
      <Suspense fallback={<div aria-label="Loading Explore" />}>
        <ExplorePage />
      </Suspense>
    </AppShell>
  );
}
