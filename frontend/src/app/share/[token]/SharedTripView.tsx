"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { setActivePlanId, upsertPlan, type PlanTrip } from "@/lib/plan/store";
import { getSharedTrip } from "@/lib/supabase/data";
import { plural } from "@/lib/plan/format";
import { viewFromTrip, type PlanView } from "@/lib/plan/view";
import ExportActions from "@/components/plan/ExportActions";
import { TripDays, TripSide } from "@/components/plan/TripView";
import styles from "../../trips/[id]/tripDetail.module.css";

/** Read-only view of a trip someone shared by link. No sign-in needed. */
export default function SharedTripView() {
  const router = useRouter();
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

  /** Copies the shared itinerary into the visitor's own planner. Nothing is saved to any account. */
  function makeItMine() {
    if (!view) return;
    const id = `copy-${token.slice(0, 10)}-${Date.now().toString(36)}`;
    const now = new Date().toISOString();
    const days = view.days as unknown as PlanTrip["dailyItinerary"];
    const duration = plural(days.length, "day");
    upsertPlan({
      id,
      createdAt: now,
      updatedAt: now,
      trip: {
        title: view.title,
        destination: view.destination,
        overview: view.overview,
        duration,
        estimatedBudget: view.budget ?? "",
        currency: view.currency,
        cities: [],
        dailyItinerary: days,
        practicalNotes: view.notes,
      },
      inputs: {
        prompt: `Copy of a shared trip: ${view.title}`,
        travellers: plural(view.travellers ?? 2, "traveller"),
        budget: view.budget ?? "To confirm",
        currency: view.currency,
        duration,
        startDate: view.startDate ?? "",
        endDate: view.endDate ?? "",
        arrivalTime: "Not sure",
        departureTime: "Not sure",
        departureCity: "",
        ageGroup: "Not specified",
        ageGroups: "",
      },
      messages: [],
    });
    setActivePlanId(id);
    router.push("/plan");
  }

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
          <button type="button" className={styles.primary} onClick={makeItMine}>Make this trip mine</button>
          <Link className={styles.action} href="/plan">Plan your own from scratch</Link>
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
