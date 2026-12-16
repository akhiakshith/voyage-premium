"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { getTrip, type StoredTrip } from "@/lib/supabase/data";
import { computeBudget } from "@/lib/plan/budget";
import { formatMoney, plural } from "@/lib/plan/format";
import { upsertPlan, getPlan, type PlanTrip } from "@/lib/plan/store";
import planStyles from "../../plan/plan.module.css";
import styles from "./tripDetail.module.css";

type Activity = { period?: string; time?: string; title?: string; description?: string; duration?: string; estimatedCost?: string; localTip?: string };
type Day = { day?: string; location?: string; title?: string; activities?: (string | Activity)[]; transport?: string; stay?: string; stayCost?: string; transportCost?: string };

/** A saved trip from the account, read-only, with a way back into the planner. */
export default function TripDetail() {
  const params = useParams<{ id: string }>();
  const router = useRouter();
  const id = params?.id ?? "";
  const [trip, setTrip] = useState<StoredTrip | null>(null);
  const [state, setState] = useState<"loading" | "ready" | "error">("loading");
  const [error, setError] = useState("");
  const [open, setOpen] = useState(0);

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
  const breakdown = computeBudget(days.map((d) => ({ activities: (d.activities ?? []) as (string | { estimatedCost?: string })[], stayCost: d.stayCost, transportCost: d.transportCost })), "");
  const dates = trip.start_date ? `${trip.start_date}${trip.end_date ? ` → ${trip.end_date}` : ""}` : "Dates not set";
  const localId = `trip-${trip.id}`;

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
    });
    return localId;
  }

  return (
    <div className={styles.page}>
      <header className={styles.header}>
        <div>
          <Link href="/trips" className={styles.back}>← Your trips</Link>
          <span className={styles.eyebrow}>{trip.status.toUpperCase()}{trip.access_role !== "owner" ? ` · SHARED WITH YOU (${trip.access_role.toUpperCase()})` : ""}</span>
          <h1>{trip.title}</h1>
          <p>{trip.destination} · {plural(days.length, "day")} · {plural(trip.travellers, "traveller")} · {dates}</p>
          {itinerary.overview && <p className={styles.overview}>{itinerary.overview}</p>}
        </div>
        <div className={styles.actions}>
          {trip.access_role !== "viewer" && (
            <button type="button" className={styles.primary} onClick={() => { openInPlanner(); router.push("/plan"); }}>Open in planner</button>
          )}
          <button type="button" className={styles.action} onClick={() => { const pid = openInPlanner(); router.push(`/stays?plan=${pid}`); }}>Stays ↗</button>
          <button type="button" className={styles.action} onClick={() => { const pid = openInPlanner(); router.push(`/explore?plan=${pid}`); }}>Places ↗</button>
          <button type="button" className={styles.action} onClick={() => { const pid = openInPlanner(); router.push(`/maps?plan=${pid}`); }}>Map ↗</button>
        </div>
      </header>

      <div className={styles.layout}>
        <section className={styles.days} aria-label="Itinerary">
          {days.length === 0 && <p className={styles.notice}>This trip has no saved itinerary.</p>}
          {days.map((day, index) => (
            <article className={planStyles.dayCard} key={index}>
              <button type="button" className={planStyles.dayToggle} onClick={() => setOpen(open === index ? -1 : index)} aria-expanded={open === index}>
                <span className={planStyles.dayNumber}>{String(index + 1).padStart(2, "0")}</span>
                <span className={planStyles.dayTitle}><small>{day.day} · {day.location}</small><strong>{day.title}</strong></span>
                <span className={planStyles.dayChevron}>{open === index ? "−" : "+"}</span>
              </button>
              {open === index && (
                <div className={planStyles.dayDetails}>
                  <div className={planStyles.experienceCards}>
                    {(day.activities ?? []).map((a, i) => typeof a === "string" ? (
                      <article className={planStyles.experienceCard} key={i}><p>{a}</p></article>
                    ) : (
                      <article className={planStyles.experienceCard} key={i}>
                        <div className={planStyles.experienceMeta}>{a.time && <span>{a.time}</span>}{a.duration && <span>{a.duration}</span>}</div>
                        <h5>{a.title}</h5>
                        <p>{a.description}</p>
                        <div className={planStyles.experienceFooter}><span>Est. cost for the group</span><strong>{formatMoney(a.estimatedCost, currency) || "Not estimated"}</strong></div>
                        {a.localTip && <div className={planStyles.localTip}><strong>Local tip</strong><span>{a.localTip}</span></div>}
                      </article>
                    ))}
                  </div>
                  <div className={planStyles.dayLogistics}>
                    <span><b>Getting around</b>{day.transport}</span>
                    <span><b>Stay</b>{day.stay}</span>
                  </div>
                </div>
              )}
            </article>
          ))}
        </section>

        <aside className={styles.side}>
          {breakdown.itemised && (
            <section className={styles.card}>
              <span className={styles.eyebrow}>ITEMISED BUDGET</span>
              <dl>
                <div><dt>Stays</dt><dd>{formatMoney(String(breakdown.stays), currency)}</dd></div>
                <div><dt>Activities &amp; food</dt><dd>{formatMoney(String(breakdown.activities), currency)}</dd></div>
                <div><dt>Local transport</dt><dd>{formatMoney(String(breakdown.transport), currency)}</dd></div>
                <div><dt>Buffer (10%)</dt><dd>{formatMoney(String(breakdown.buffer), currency)}</dd></div>
                <div className={styles.total}><dt>Total</dt><dd>{formatMoney(String(breakdown.total), currency)}</dd></div>
              </dl>
            </section>
          )}
          {trip.budget && (
            <section className={styles.card}>
              <span className={styles.eyebrow}>SAVED ESTIMATE</span>
              <strong className={styles.big}>{formatMoney(trip.budget, currency)}</strong>
            </section>
          )}
          {itinerary.practicalNotes && itinerary.practicalNotes.length > 0 && (
            <section className={styles.card}>
              <span className={styles.eyebrow}>GOOD TO KNOW</span>
              <ul>{itinerary.practicalNotes.map((n, i) => <li key={i}>{n}</li>)}</ul>
            </section>
          )}
        </aside>
      </div>
    </div>
  );
}
