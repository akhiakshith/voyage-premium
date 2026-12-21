// FILE: src/app/terms/page.tsx

import type { Metadata } from "next";
import Link from "next/link";
import styles from "@/components/system/status.module.css";

export const metadata: Metadata = {
  title: "Terms of use",
  description: "Important conditions and limitations for using the VOYAGE travel-planning preview.",
};

export default function TermsPage() {
  return (
    <main className={styles.page}>
      <article className={styles.legal}>
        <p className={styles.eyebrow}>LEGAL</p>
        <h1 className={styles.title}>Terms of use</h1>
        <div className={styles.notice}>
          These product terms describe the current VOYAGE preview. They should be reviewed and completed by the operating entity before public commercial launch. Creating an account does not mean a travel booking or payment has been made.
        </div>
        <h2>Who we are</h2>
        <p>
          VOYAGE is run by Voyage. Contact us at <a href="mailto:akshithakhi25@gmail.com">akshithakhi25@gmail.com</a> or through <Link href="/help">Help &amp; support</Link>.
        </p>
        <h2>What the preview includes</h2>
        <p>
          VOYAGE lets users create accounts, save travel ideas, draft AI-assisted itineraries, manage trip records, store travel documents, collaborate on trips and submit support requests. Some destination, stay, map and price information is illustrative or estimated. Unless a live provider explicitly confirms otherwise, it is not an offer, availability guarantee, reservation or booking.
        </p>
        <h2>Accounts and user content</h2>
        <p>Keep your sign-in credentials secure and use only information you are authorised to share. You are responsible for the content you submit and for checking that shared-trip invitations go to the intended email address. Do not upload unlawful content or information belonging to another person without permission.</p>
        <h2>AI and travel information</h2>
        <p>
          AI-generated itineraries can be incomplete, inaccurate or out of date. Independently verify prices, availability, schedules, entry requirements, safety information and travel documents with authoritative providers before making decisions. VOYAGE does not currently process travel bookings or payments, so there is nothing to refund here. Any booking you make through a link goes to that provider, and its own cancellation and refund policy applies.
        </p>
        <h2>Photos, listings and claims</h2>
        <p>
          Destination photos come from Unsplash and are shown under the Unsplash licence; they illustrate the area and may not show the exact place named. Stays marked &ldquo;Verified&rdquo; are real properties whose names and locations were checked against their own websites on the date shown in our changelog. We show no price or rating for them, and other example listings are illustrative. We are not affiliated with these properties, and we do not publish reviews written by VOYAGE.
        </p>
        <p>
          Features may change while the service is being developed. Do not use VOYAGE as the sole record of essential travel documents or reservations. Formal liability, governing-law, termination and dispute provisions must be added and reviewed before commercial launch.
        </p>
        <p>
          <Link href="/help">Visit Help &amp; support</Link> with any questions.
        </p>
      </article>
    </main>
  );
}
