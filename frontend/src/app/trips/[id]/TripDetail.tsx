"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { getTrip, type StoredTrip } from "@/lib/supabase/data";
import { plural } from "@/lib/plan/format";
import ExportActions from "@/components/plan/ExportActions";
import { TripDays, TripSide, type ViewDay } from "@/components/plan/TripView";
import { upsertPlan, getPlan, type PlanTrip } from "@/lib/plan/store";
import styles from "./tripDetail.module.css";

type Day = ViewDay;

/** A saved trip from the account, read-only, with a way back into the planner. */
export default function TripDetail() {
  const params = useParams<{ id: string }>();
  const router = useRouter();
  const id = params?.id ?? "";
  const [trip, setTrip] = useState<StoredTrip | null>(null);
  const [state, setState] = useState<"loading" | "ready" | "error">("loading");
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    getTrip(id)
      .then((row) => { if (active) { setTrip(row); setState("ready"); } })
      .catch((e: unknown) => { if (active) { setError(e instanceof Error ? e.message : "This trip could not be loaded."); setState("error"); } });
    return () => { active = false; };
  }, [id]);

  if (state === "loading") return <p className={styles.notice} role="status">Loading your trip…</p>;
  if (state === "error" || !trip) {
    const signedOut = /sign in/i.test(error);
    return (
      <div className={styles.notice} role="alert">
        <p>{signedOut ? "Sign in to see this trip." : error || "This trip could not be found."}</p>
        {signedOut
          ? <button type="button" className={styles.action} onClick={() => window.dispatchEvent(new Event("voyage:open-auth"))}>Sign in</button>
          : <Link className={styles.action} href="/trips">Back to your trips</Link>}
      </div>
    );
  }

  const itinerary = (trip.itinerary ?? {}) as { overview?: string; cities?: PlanTrip["cities"]; dailyItinerary?: Day[]; practicalNotes?: string[] };
  const days = Array.isArray(itinerary.dailyItinerary) ? itinerary.dailyItinerary : [];
  const currency = trip.currency || "INR";
  const dates = trip.start_date ? `${trip.start_date}${trip.end_date ? ` → ${trip.end_date}` : ""}` : "Dates not set";
  const localId = `trip-${trip.id}`;
  // Older API versions didn't send the role for a single trip; treat that as view-only.
  const role = trip.access_role ?? "viewer";

  function openInPlanner() {
    if (!trip) return;
    const existing = getPlan(localId);
    upsertPlan({
      id: localId,
      createdAt: existing?.createdAt ?? trip.created_at,
      updatedAt: new Date().toISOString(),
      trip: {
        title: trip.title,
        destination: trip.destination,
        overview: itinerary.overview ?? "",
        duration: trip.duration ?? plural(days.length, "day"),
        estimatedBudget: trip.budget ?? "",
        currency,
        cities: itinerary.cities ?? [],
        dailyItinerary: days as PlanTrip["dailyItinerary"],
        practicalNotes: itinerary.practicalNotes ?? [],
      },
      inputs: {
        prompt: `Saved trip: ${trip.title}`, travellers: plural(trip.travellers, "traveller"), budget: trip.budget ?? "To confirm",
        currency, duration: trip.duration ?? plural(days.length, "day"), startDate: trip.start_date ?? "", endDate: trip.end_date ?? "",
        arrivalTime: "Not sure", departureTime: "Not sure", departureCity: "", ageGroup: "Not specified", ageGroups: "",
      },
      messages: existing?.messages ?? [],
      savedToAccount: true,
      tripId: trip.id,
    });
    return localId;
  }

  return (
    <div className={styles.page}>
      <header className={styles.header}>
        <div>
          <Link href="/trips" className={styles.back}>← Your trips</Link>
          <span className={styles.eyebrow}>{(trip.status || "planned").toUpperCase()}{role !== "owner" ? ` · SHARED WITH YOU (${role.toUpperCase()})` : ""}</span>
          <h1>{trip.title}</h1>
          <p>{trip.destination} · {plural(days.length, "day")} · {plural(trip.travellers, "traveller")} · {dates}</p>
          {itinerary.overview && <p className={styles.overview}>{itinerary.overview}</p>}
        </div>
        <div className={styles.actions}>
          {role !== "viewer" && (
            <button type="button" className={styles.primary} onClick={() => { openInPlanner(); router.push("/plan"); }}>Open in planner</button>
          )}
          <button type="button" className={styles.action} onClick={() => { const pid = openInPlanner(); router.push(`/stays?plan=${pid}`); }}>Stays ↗</button>
          <button type="button" className={styles.action} onClick={() => { const pid = openInPlanner(); router.push(`/explore?plan=${pid}`); }}>Places ↗</button>
          <button type="button" className={styles.action} onClick={() => { const pid = openInPlanner(); router.push(`/maps?plan=${pid}`); }}>Map ↗</button>
        </div>
      </header>

      <div className={styles.layout}>
        <section className={styles.days} aria-label="Itinerary">
          <TripDays days={days} currency={currency} />
        </section>

        <aside className={styles.side}>
          <section className={styles.card}>
            <span className={styles.eyebrow}>TAKE IT WITH YOU</span>
            <div style={{ marginTop: 10 }}>
              <ExportActions
                plan={{ title: trip.title, destination: trip.destination, dailyItinerary: days }}
                startDate={trip.start_date}
                printHref={`/print?trip=${encodeURIComponent(trip.id)}`}
                shareTripId={role === "owner" ? trip.id : null}
                shareHint={role === "owner" ? undefined : "Only the owner can create a share link."}
                compact
              />
            </div>
          </section>
          <TripSide days={days} currency={currency} budget={trip.budget} notes={itinerary.practicalNotes} />
        </aside>
      </div>
    </div>
  );
}
