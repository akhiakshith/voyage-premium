// FILE: src/app/privacy/page.tsx

import type { Metadata } from "next";
import Link from "next/link";
import styles from "@/components/system/status.module.css";

export const metadata: Metadata = {
  title: "Privacy policy",
  description: "How VOYAGE handles your information in this preview.",
};

export default function PrivacyPage() {
  return (
    <main className={styles.page}>
      <article className={styles.legal}>
        <p className={styles.eyebrow}>LEGAL</p>
        <h1 className={styles.title}>Privacy policy</h1>
        <div className={styles.notice}>
          This summary describes the preview as it works today. The full policy will be published
          before accounts go live.
        </div>
        <h2>What stays in your browser</h2>
        <p>
          Your theme choice and onboarding preferences are stored in your browser&apos;s local
          storage. Wallet files and form entries are kept only for the current page session and are
          not uploaded anywhere.
        </p>
        <h2>What is sent to our servers</h2>
        <p>
          When you ask the AI planner for an itinerary, your request and the recent conversation are
          sent to our server, which forwards them to Google&apos;s Gemini API to generate the plan.
          Avoid entering passport numbers or other sensitive identifiers in the planner.
        </p>
        <p>
          <Link href="/help">Visit Help &amp; support</Link> with any questions.
        </p>
      </article>
    </main>
  );
}
