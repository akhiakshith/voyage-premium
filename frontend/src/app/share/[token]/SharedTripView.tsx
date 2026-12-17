"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { getSharedTrip } from "@/lib/supabase/data";
import { plural } from "@/lib/plan/format";
import { viewFromTrip, type PlanView } from "@/lib/plan/view";
import ExportActions from "@/components/plan/ExportActions";
import { TripDays, TripSide } from "@/components/plan/TripView";
import styles from "../../trips/[id]/tripDetail.module.css";

/** Read-only view of a trip someone shared by link. No sign-in needed. */
export default function SharedTripView() {
  const params = useParams<{ token: string }>();
  const token = params?.token ?? "";
  const [view, setView] = useState<PlanView | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    getSharedTrip(token)
      .then((trip) => { if (active) setView(viewFromTrip(trip)); })
      .catch((e: unknown) => { if (active) setError(e instanceof Error ? e.message : "This trip could not be loaded."); });
    return () => { active = false; };
  }, [token]);

  if (error) {
    return (
      <div className={styles.notice} role="alert">
        <p>{error}</p>
        <Link className={styles.action} href="/plan">Plan your own trip</Link>
      </div>
    );
  }
  if (!view) return <p className={styles.notice} role="status">Loading the shared trip…</p>;

  const dates = view.startDate ? `${view.startDate}${view.endDate ? ` → ${view.endDate}` : ""}` : "Dates not set";
  return (
    <div className={styles.page}>
      <header className={styles.header}>
        <div>
          <span className={styles.eyebrow}>SHARED TRIP · VIEW ONLY</span>
          <h1>{view.title}</h1>
          <p>{view.destination} · {plural(view.days.length, "day")}{view.travellers ? ` · ${plural(view.travellers, "traveller")}` : ""} · {dates}</p>
          {view.overview && <p className={styles.overview}>{view.overview}</p>}
        </div>
        <div className={styles.actions}>
          <Link className={styles.primary} href="/plan">Plan your own with VOYAGE</Link>
        </div>
      </header>
      <div className={styles.layout}>
        <section className={styles.days} aria-label="Itinerary">
          <TripDays days={view.days} currency={view.currency} />
        </section>
        <aside className={styles.side}>
          <section className={styles.card}>
            <span className={styles.eyebrow}>TAKE IT WITH YOU</span>
            <div style={{ marginTop: 10 }}>
              <ExportActions
                plan={{ title: view.title, destination: view.destination, dailyItinerary: view.days }}
                startDate={view.startDate}
                printHref={`/print?share=${encodeURIComponent(token)}`}
                compact
              />
            </div>
          </section>
          <TripSide days={view.days} currency={view.currency} budget={view.budget} notes={view.notes} />
        </aside>
      </div>
    </div>
  );
}
