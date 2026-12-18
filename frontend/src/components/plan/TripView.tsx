"use client";

import { dayLoad } from "@/lib/plan/load";
import { useState } from "react";
import { computeBudget } from "@/lib/plan/budget";
import { formatMoney } from "@/lib/plan/format";
import planStyles from "@/app/plan/plan.module.css";
import styles from "@/app/trips/[id]/tripDetail.module.css";

export type ViewActivity = { period?: string; time?: string; title?: string; description?: string; duration?: string; estimatedCost?: string; localTip?: string; why?: string };
export type ViewDay = { day?: string; location?: string; title?: string; activities?: (string | ViewActivity)[]; transport?: string; stay?: string; stayCost?: string; transportCost?: string };

/** Day-by-day itinerary, one day open at a time. Used by saved and shared trips. */
export function TripDays({ days, currency }: { days: ViewDay[]; currency: string }) {
  const [open, setOpen] = useState(0);
  if (days.length === 0) return <p className={styles.notice}>This trip has no saved itinerary.</p>;
  return (
    <>
      {days.map((day, index) => (
        <article className={planStyles.dayCard} key={index}>
          <button type="button" className={planStyles.dayToggle} onClick={() => setOpen(open === index ? -1 : index)} aria-expanded={open === index}>
            <span className={planStyles.dayNumber}>{String(index + 1).padStart(2, "0")}</span>
            <span className={planStyles.dayTitle}><small>{day.day} · {day.location}</small><strong>{day.title}</strong></span>
            <span className={planStyles.dayChevron}>{open === index ? "−" : "+"}</span>
          </button>
          {open === index && (
            <div className={planStyles.dayDetails}>
              {dayLoad(day.activities ?? []).warning && <p className={planStyles.loadWarning} role="note">⚠ {dayLoad(day.activities ?? []).warning}</p>}
              <div className={planStyles.experienceCards}>
                {(day.activities ?? []).map((a, i) => typeof a === "string" ? (
                  <article className={planStyles.experienceCard} key={i}><p>{a}</p></article>
                ) : (
                  <article className={planStyles.experienceCard} key={i}>
                    <div className={planStyles.experienceMeta}>{a.time && <span>{a.time}</span>}{a.duration && <span>{a.duration}</span>}</div>
                    <h5>{a.title}</h5>
                    <p>{a.description}</p>
                    {a.why && <p className={planStyles.whyLine}><b>Why this:</b> {a.why}</p>}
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
    </>
  );
}

/** Itemised budget, saved estimate and practical notes. */
export function TripSide({ days, currency, budget, notes }: { days: ViewDay[]; currency: string; budget?: string | null; notes?: string[] }) {
  const breakdown = computeBudget(days.map((d) => ({ activities: (d.activities ?? []) as (string | { estimatedCost?: string })[], stayCost: d.stayCost, transportCost: d.transportCost })), "");
  return (
    <>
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
      {!breakdown.itemised && budget && (
        <section className={styles.card}>
          <span className={styles.eyebrow}>SAVED ESTIMATE</span>
          <strong className={styles.big}>{formatMoney(budget, currency)}</strong>
        </section>
      )}
      {notes && notes.length > 0 && (
        <section className={styles.card}>
          <span className={styles.eyebrow}>GOOD TO KNOW</span>
          <ul>{notes.map((n, i) => <li key={i}>{n}</li>)}</ul>
        </section>
      )}
    </>
  );
}
