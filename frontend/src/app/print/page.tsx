import type { Metadata } from "next";
import { Suspense } from "react";
import PrintView from "./PrintView";

export const metadata: Metadata = { title: "Print plan | VOYAGE", robots: { index: false, follow: false } };

// No app chrome here: this page is the printable document itself.
export default function PrintRoute() {
  return (
    <Suspense fallback={<p style={{ padding: 40 }}>Preparing your plan…</p>}>
      <PrintView />
    </Suspense>
  );
}
