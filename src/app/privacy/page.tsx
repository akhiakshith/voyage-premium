// FILE: src/app/privacy/page.tsx

import type { Metadata } from "next";
import Link from "next/link";
import styles from "@/components/system/status.module.css";

export const metadata: Metadata = {
  title: "Privacy policy",
  description: "How VOYAGE collects, uses and protects account and travel-planning information.",
};

export default function PrivacyPage() {
  return (
    <main className={styles.page}>
      <article className={styles.legal}>
        <p className={styles.eyebrow}>LEGAL</p>
        <h1 className={styles.title}>Privacy policy</h1>
        <div className={styles.notice}>
          This page explains the main categories of information processed by the current VOYAGE application. Before a public commercial launch, publish a reviewed policy with the operating entity, contact details, retention periods and applicable legal rights.
        </div>
        <h2>What stays in your browser</h2>
        <p>
          Your theme choice and some guest preferences may be stored in your browser. When you are signed in, profile details and travel preferences are stored in Supabase. Documents uploaded to Travel Wallet are stored in a private Supabase Storage bucket associated with your account. Support requests, saved items, trips, trip invitations and in-app notifications are also stored in the application database.
        </p>
        <h2>How information is used and stored</h2>
        <p>
          When you use the AI planner, the prompt, selected trip details and recent conversation are sent to the VOYAGE server and forwarded to the configured AI provider. Do not submit passport numbers, payment-card details or other sensitive identifiers. The application also relies on hosting, authentication, database, storage and mapping services to provide its features. Their processing is subject to their own terms and privacy notices.
        </p>
        <p>
          You can request help with your account or stored information through <Link href="/help">Help &amp; support</Link>. This page is a product disclosure, not legal advice; complete the formal policy and retention/deletion procedures before a public launch.
        </p>
        <p>
          <Link href="/help">Visit Help &amp; support</Link> with any questions.
        </p>
      </article>
    </main>
  );
}
