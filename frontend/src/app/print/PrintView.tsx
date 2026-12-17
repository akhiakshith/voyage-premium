"use client";

import { useEffect, useRef, useState } from "react";
import { useSearchParams } from "next/navigation";
import { getPlan } from "@/lib/plan/store";
import { getSharedTrip, getTrip } from "@/lib/supabase/data";
import { computeBudget } from "@/lib/plan/budget";
import { formatMoney, plural } from "@/lib/plan/format";
import { viewFromPlan, viewFromTrip, type PlanView } from "@/lib/plan/view";
import styles from "./print.module.css";

const PERIOD_LABEL: Record<string, string> = { morning: "Morning", afternoon: "Afternoon", evening: "Evening" };

async function loadView(params: URLSearchParams): Promise<PlanView> {
  const planId = params.get("plan");
  const tripId = params.get("trip");
  const share = params.get("share");
  if (planId) {
    const plan = getPlan(planId);
    if (!plan) throw new Error("This plan is not on this device any more.");
    return viewFromPlan(plan);
  }
  if (tripId) return viewFromTrip(await getTrip(tripId));
  if (share) return viewFromTrip(await getSharedTrip(share));
  throw new Error("Nothing to print: open this page from a plan.");
}

/** A clean, all-days-open version of a plan, made for "Save as PDF". */
export default function PrintView() {
  const params = useSearchParams();
  const query = params.toString();
  const [view, setView] = useState<PlanView | null>(null);
  const [error, setError] = useState("");
  const printed = useRef(false);

  useEffect(() => {
    let active = true;
    loadView(new URLSearchParams(query))
      .then((v) => { if (active) setView(v); })
      .catch((e: unknown) => { if (active) setError(e instanceof Error ? e.message : "This plan could not be loaded."); });
    return () => { active = false; };
  }, [query]);

  useEffect(() => {
    if (!view || printed.current || new URLSearchParams(query).get("auto") === "0") return;
    printed.current = true;
    document.title = `${view.title} | VOYAGE`;
    // Give fonts and layout a moment before opening the print dialog.
    const timer = window.setTimeout(() => window.print(), 600);
    return () => window.clearTimeout(timer);
  }, [view, query]);

  if (error) return <main className={styles.page}><p className={styles.error} role="alert">{error}</p></main>;
  if (!view) return <main className={styles.page}><p role="status">Preparing your plan…</p></main>;

  const budget = computeBudget(
    view.days.map((d) => ({ activities: (d.activities ?? []) as (string | { estimatedCost?: string })[], stayCost: d.stayCost, transportCost: d.transportCost })),
    "",
  );
  const money = (value: number | string | undefined) => formatMoney(String(value ?? ""), view.currency);
  const dates = view.startDate ? `${view.startDate}${view.endDate ? ` to ${view.endDate}` : ""}` : null;

  return (
    <main className={styles.page}>
      <div className={styles.toolbar}>
        <span>Choose “Save as PDF” as the printer to keep a copy.</span>
        <button type="button" onClick={() => window.print()}>Save as PDF</button>
      </div>

      <header className={styles.header}>
        <p className={styles.brand}>VOYAGE</p>
        <h1>{view.title}</h1>
        <p className={styles.meta}>
          {[view.destination, plural(view.days.length, "day"), view.travellers ? plural(view.travellers, "traveller") : null, dates].filter(Boolean).join(" · ")}
        </p>
        {view.overview && <p className={styles.overview}>{view.overview}</p>}
      </header>

      {budget.itemised && (
        <section className={styles.budget} aria-label="Budget">
          <div><span>Stays</span><b>{money(budget.stays)}</b></div>
          <div><span>Activities &amp; food</span><b>{money(budget.activities)}</b></div>
          <div><span>Local transport</span><b>{money(budget.transport)}</b></div>
          <div><span>Buffer (10%)</span><b>{money(budget.buffer)}</b></div>
          <div className={styles.total}><span>Estimated total</span><b>{money(budget.total)}</b></div>
        </section>
      )}

      {view.days.map((day, index) => (
        <section className={styles.day} key={index}>
          <h2><span>{String(index + 1).padStart(2, "0")}</span>{day.title || day.day}</h2>
          <p className={styles.dayMeta}>{[day.day, day.location].filter(Boolean).join(" · ")}</p>
          <ol className={styles.activities}>
            {(day.activities ?? []).map((a, i) => typeof a === "string" ? (
              <li key={i}><div className={styles.when} /><div><p className={styles.what}>{a}</p></div><div /></li>
            ) : (
              <li key={i}>
                <div className={styles.when}>{a.time || PERIOD_LABEL[(a.period || "").toLowerCase()] || ""}{a.duration && <small>{a.duration}</small>}</div>
                <div>
                  <p className={styles.what}>{a.title}</p>
                  {a.description && <p className={styles.desc}>{a.description}</p>}
                  {a.localTip && <p className={styles.tip}>Tip: {a.localTip}</p>}
                </div>
                <div className={styles.cost}>{money(a.estimatedCost)}</div>
              </li>
            ))}
          </ol>
          {(day.transport || day.stay) && (
            <p className={styles.logistics}>
              {day.transport && <><b>Getting around:</b> {day.transport}{day.transportCost ? ` (${money(day.transportCost)})` : ""}. </>}
              {day.stay && <><b>Stay:</b> {day.stay}{day.stayCost && day.stayCost !== "0" ? ` (${money(day.stayCost)})` : ""}.</>}
            </p>
          )}
        </section>
      ))}

      {view.notes.length > 0 && (
        <section className={styles.notes}>
          <h2>Good to know</h2>
          <ul>{view.notes.map((n, i) => <li key={i}>{n}</li>)}</ul>
        </section>
      )}

      <footer className={styles.footer}>
        Planned with VOYAGE. Costs are estimates for the whole group and exclude travel to the destination; check prices and opening hours before booking.
      </footer>
    </main>
  );
}
