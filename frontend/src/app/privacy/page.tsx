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
        <h2>Who runs VOYAGE</h2>
        <p>
          VOYAGE is run by Voyage. For any privacy question or request, email <a href="mailto:akshithakhi25@gmail.com">akshithakhi25@gmail.com</a> or use <Link href="/help">Help &amp; support</Link>.
        </p>
        <h2>What stays in your browser</h2>
        <p>
          Your theme choice and some guest preferences may be stored in your browser. When you are signed in, profile details and travel preferences are stored in Supabase. Documents uploaded to Travel Wallet are stored in a private Supabase Storage bucket associated with your account. Support requests, saved items, trips, trip invitations and in-app notifications are also stored in the application database.
        </p>
        <h2>How information is used and stored</h2>
        <p>
          When you use the AI planner, the prompt, selected trip details and recent conversation are sent to the VOYAGE server and forwarded to the configured AI provider. Do not submit passport numbers, payment-card details or other sensitive identifiers. The application also relies on hosting, authentication, database, storage and mapping services to provide its features. Their processing is subject to their own terms and privacy notices.
        </p>
        <h2>Your rights and deleting your data</h2>
        <p>
          You can ask us to show you the information we hold about you, correct it, or delete it, and you can withdraw consent for anything that depends on it. You can delete trips, saved items, wallet documents and shared links yourself inside the app, and you can email us to delete your account and everything linked to it. We aim to reply within 30 days. Depending on where you live, laws such as India&apos;s Digital Personal Data Protection Act or the EU GDPR may give you these rights; if you are unhappy with our reply, you can complain to your local data protection authority. We keep account data until you ask us to delete it, and we do not sell personal data.
        </p>
        <h2>Cookies and tracking</h2>
        <p>
          VOYAGE does not use advertising or analytics cookies, and it does not load third-party trackers. The only cookies are the ones needed to keep you signed in. Your theme, saved folders, plan tabs and similar choices are kept in your browser&apos;s local storage on this device only, and clearing your browser data removes them. Because nothing beyond this is used, there is no cookie banner; if analytics or advertising are ever added, a consent choice will be added first.
        </p>
        <h2>Tickets, bookings and documents you add to the planner</h2>
        <p>
          When you add a photo, PDF or text file in the Plan chat, it is sent to the AI provider only to be read into a short list of trip details, and VOYAGE does not store the file. We ask the AI to leave out names, booking or ticket numbers, phone numbers, emails and payment details, and we remove emails and long number strings again on the server, but you should still avoid uploading documents with sensitive identifiers. Documents saved in Travel Wallet are different: they stay private to your account.
        </p>
        <h2>Shared trip links</h2>
        <p>
          A shared trip link can be opened by anyone who has it. A link preview (for example in WhatsApp) only shows the trip title, place, length and dates, never the itinerary. You can turn a link off at any time.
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
