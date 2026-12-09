// FILE: src/app/terms/page.tsx

import type { Metadata } from "next";
import Link from "next/link";
import styles from "@/components/system/status.module.css";

export const metadata: Metadata = {
  title: "Terms of use",
  description: "The terms that will govern your use of VOYAGE.",
};

export default function TermsPage() {
  return (
    <main className={styles.page}>
      <article className={styles.legal}>
        <p className={styles.eyebrow}>LEGAL</p>
        <h1 className={styles.title}>Terms of use</h1>
        <div className={styles.notice}>
          VOYAGE is currently a preview. These terms are a placeholder and are not yet a binding
          agreement. The final terms will be published before accounts, bookings or payments go live.
        </div>
        <h2>What the preview includes</h2>
        <p>
          The preview lets you explore destinations, browse sample stays, draft itineraries with the
          AI planner and review sample trips. Stays, prices and itineraries are illustrative and are
          not confirmed offers or bookings.
        </p>
        <h2>Your responsibilities</h2>
        <p>
          Confirm prices, availability, entry requirements and travel documents directly with
          providers before you travel. Do not rely on AI-generated itineraries as professional advice.
        </p>
        <p>
          <Link href="/help">Visit Help &amp; support</Link> with any questions.
        </p>
      </article>
    </main>
  );
}
