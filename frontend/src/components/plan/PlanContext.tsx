"use client";

// Plan-aware panels for Stays, Explore and Maps. Each page reads ?plan=<id>,
// finds that plan on this device, and shows what the plan needs from it.

import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import Link from "next/link";
import type { Map as LeafletMap } from "leaflet";
import { formatMoney, plural } from "@/lib/plan/format";
import { bookingSearchUrl, googleHotelsUrl, googleMapsSearchUrl, stayBases } from "@/lib/plan/links";
import { onPlansChanged, planActivities, planFromLocation, travellerCount, type SavedPlan } from "@/lib/plan/store";
import styles from "./planContext.module.css";

function planKey(): string {
  const plan = planFromLocation();
  return plan ? `${plan.id}@${plan.updatedAt}` : "none";
}

/** The plan named in ?plan=<id>, read from this device. `ready` is false during server rendering. */
export function usePlanFromUrl(): { plan: SavedPlan | null; ready: boolean } {
  const key = useSyncExternalStore(onPlansChanged, planKey, () => "server");
  const plan = useMemo(() => (key === "server" || key === "none" ? null : planFromLocation()), [key]);
  return { plan, ready: key !== "server" };
}

function PlanHeader({ plan, eyebrow, title, note }: { plan: SavedPlan; eyebrow: string; title: string; note: string }) {
  const { trip, inputs } = plan;
  const dates = inputs.startDate && inputs.endDate ? `${inputs.startDate} → ${inputs.endDate}` : "Dates flexible";
  return (
    <header className={styles.header}>
      <div>
        <span className={styles.eyebrow}>{eyebrow}</span>
        <h2>{title}</h2>
        <p>
          {trip.destination} · {plural(trip.dailyItinerary.length, "day")} · {inputs.travellers} · {dates}
        </p>
        <p className={styles.note}>{note}</p>
      </div>
      <Link href="/plan" className={styles.back}>← Back to the plan</Link>
    </header>
  );
}

/* ------------------------------------------------------------------ Stays */

export function StaysForPlan() {
  const { plan } = usePlanFromUrl();
  if (!plan) return null;
  const { trip, inputs } = plan;
  const adults = travellerCount(inputs.travellers);
  const bases = stayBases(trip.dailyItinerary, inputs.startDate);
  const hasDates = Boolean(inputs.startDate && inputs.endDate);

  return (
    <section className={styles.panel} aria-label="Stays for your plan">
      <PlanHeader
        plan={plan}
        eyebrow="STAYS FOR YOUR PLAN"
        title={`Where to stay for ${trip.title}`}
        note={
          hasDates
            ? "Each search opens with your dates and party size filled in. Prices and availability come from the booking site."
            : "Add travel dates to the plan to search with exact nights. Prices and availability come from the booking site."
        }
      />
      <div className={styles.grid}>
        {bases.map((base, index) => (
          <article className={styles.card} key={`${base.area}-${index}`}>
            <span className={styles.cardMeta}>
              {base.dayNumbers.length > 1 ? `Nights ${base.dayNumbers[0]}–${base.dayNumbers[base.dayNumbers.length - 1]}` : `Night ${base.dayNumbers[0]}`}
              {" · "}{plural(base.nights, "night")}
            </span>
            <h3>{base.area}</h3>
            <p>{base.location}</p>
            <div className={styles.actions}>
              <a
                className={styles.primary}
                href={bookingSearchUrl({ place: `${base.area}, ${base.location}`, checkin: base.checkin, checkout: base.checkout, adults })}
                target="_blank"
                rel="noopener noreferrer"
              >
                Search on Booking.com ↗
              </a>
              <a className={styles.secondary} href={googleHotelsUrl(`${base.area}, ${base.location}`)} target="_blank" rel="noopener noreferrer">
                Google Hotels ↗
              </a>
            </div>
          </article>
        ))}
      </div>
      <p className={styles.footnote}>Below: VOYAGE&apos;s own collection, not filtered to this trip.</p>
    </section>
  );
}

/* ---------------------------------------------------------------- Explore */

export function PlacesForPlan() {
  const { plan } = usePlanFromUrl();
  if (!plan) return null;
  const days = plan.trip.dailyItinerary;

  return (
    <section className={styles.panel} aria-label="Places in your plan">
      <PlanHeader
        plan={plan}
        eyebrow="PLACES IN YOUR PLAN"
        title={`Everything you'll see on ${plan.trip.title}`}
        note="Open any place in Google Maps for photos, reviews and opening hours."
      />
      <div className={styles.dayColumns}>
        {days.map((day, index) => (
          <div className={styles.dayColumn} key={`${day.day}-${index}`}>
            <span className={styles.cardMeta}>{day.day} · {day.location}</span>
            <h3>{day.title}</h3>
            <ul>
              {day.activities.filter((a) => typeof a !== "string").map((activity, i) => {
                const a = activity as Exclude<typeof activity, string>;
                return (
                  <li key={`${a.title}-${i}`}>
                    <a href={googleMapsSearchUrl(`${a.title}, ${day.location}`)} target="_blank" rel="noopener noreferrer">
                      <strong>{a.title}</strong>
                      <small>{[a.time, formatMoney(a.estimatedCost, plan.trip.currency)].filter(Boolean).join(" · ")}</small>
                    </a>
                  </li>
                );
              })}
            </ul>
          </div>
        ))}
      </div>
      <p className={styles.footnote}>Below: VOYAGE&apos;s destination collection.</p>
    </section>
  );
}

/* ------------------------------------------------------------------- Maps */

const DAY_COLORS = ["#F45B16", "#092D29", "#2F7D6D", "#B5651D", "#6B4FA0", "#1F6FB2", "#A23B5A"];

export function PlanMap({ plan }: { plan: SavedPlan }) {
  const [day, setDay] = useState<number | "all">("all");
  const [mapError, setMapError] = useState("");
  const elementRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<LeafletMap | null>(null);
  const layerRef = useRef<import("leaflet").LayerGroup | null>(null);

  const stops = useMemo(
    () => planActivities(plan.trip).filter((a) => typeof a.lat === "number" && typeof a.lng === "number"),
    [plan],
  );
  const visible = day === "all" ? stops : stops.filter((s) => s.dayIndex === day);

  useEffect(() => {
    if (!elementRef.current || !stops.length) return;
    let disposed = false;
    void (async () => {
      try {
        const L = await import("leaflet");
        if (disposed || !elementRef.current) return;
        if (!mapRef.current) {
          mapRef.current = L.map(elementRef.current, { zoom: 12, center: [stops[0].lat as number, stops[0].lng as number], scrollWheelZoom: false });
          L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
            maxZoom: 19,
            attribution: '&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">OpenStreetMap contributors</a>',
          }).addTo(mapRef.current);
          layerRef.current = L.layerGroup().addTo(mapRef.current);
        }
        const map = mapRef.current;
        const layer = layerRef.current!;
        layer.clearLayers();
        const bounds = L.latLngBounds([]);
        const byDay = new Map<number, [number, number][]>();
        visible.forEach((stop, index) => {
          const point: [number, number] = [stop.lat as number, stop.lng as number];
          bounds.extend(point);
          byDay.set(stop.dayIndex, [...(byDay.get(stop.dayIndex) ?? []), point]);
          const color = DAY_COLORS[stop.dayIndex % DAY_COLORS.length];
          const marker = L.circleMarker(point, { radius: 8, color: "#F4EFE6", weight: 3, fillColor: color, fillOpacity: 1 }).addTo(layer);
          const label = document.createElement("div");
          const strong = document.createElement("strong");
          strong.textContent = stop.title;
          const meta = document.createElement("div");
          meta.textContent = `${stop.dayLabel}${stop.time ? ` · ${stop.time}` : ""}`;
          label.append(strong, meta);
          marker.bindPopup(label);
          marker.bindTooltip(String(index + 1), { permanent: false, direction: "top" });
        });
        byDay.forEach((points, dayIndex) => {
          if (points.length > 1) L.polyline(points, { color: DAY_COLORS[dayIndex % DAY_COLORS.length], weight: 2, opacity: .7, dashArray: "4 6" }).addTo(layer);
        });
        if (bounds.isValid()) map.fitBounds(bounds, { padding: [40, 40], maxZoom: 14 });
        window.setTimeout(() => map.invalidateSize(), 120);
      } catch {
        setMapError("The map could not load. The list of stops below still works.");
      }
    })();
    return () => {
      disposed = true;
    };
  }, [stops, visible]);

  useEffect(() => () => {
    mapRef.current?.remove();
    mapRef.current = null;
  }, []);

  return (
    <section className={styles.panel} aria-label="Your plan on the map">
      <PlanHeader
        plan={plan}
        eyebrow="MAP OF YOUR PLAN"
        title={plan.trip.title}
        note={stops.length ? "Pins are approximate locations suggested by the AI. Check each place before you go." : "This plan has no map locations yet. Plans made from now on include them; use the links below meanwhile."}
      />
      <div className={styles.chips} role="tablist" aria-label="Filter by day">
        <button type="button" role="tab" aria-selected={day === "all"} className={day === "all" ? styles.chipActive : styles.chip} onClick={() => setDay("all")}>All days</button>
        {plan.trip.dailyItinerary.map((d, index) => (
          <button type="button" role="tab" key={index} aria-selected={day === index} className={day === index ? styles.chipActive : styles.chip} onClick={() => setDay(index)}>
            <i style={{ background: DAY_COLORS[index % DAY_COLORS.length] }} />{d.day}
          </button>
        ))}
      </div>
      {stops.length > 0 && <div ref={elementRef} className={styles.map} aria-label="Map of plan stops" />}
      {mapError && <p className={styles.footnote} role="alert">{mapError}</p>}
      <ol className={styles.stopList}>
        {planActivities(plan.trip).filter((s) => day === "all" || s.dayIndex === day).map((stop, index) => (
          <li key={`${stop.dayIndex}-${index}`}>
            <i style={{ background: DAY_COLORS[stop.dayIndex % DAY_COLORS.length] }} />
            <span>
              <strong>{stop.title}</strong>
              <small>{stop.dayLabel}{stop.time ? ` · ${stop.time}` : ""} · {stop.location}</small>
            </span>
            <a href={googleMapsSearchUrl(`${stop.title}, ${stop.location}`)} target="_blank" rel="noopener noreferrer">Directions ↗</a>
          </li>
        ))}
      </ol>
    </section>
  );
}
