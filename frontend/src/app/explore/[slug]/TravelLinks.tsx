"use client";

import { useState } from "react";
import { IRCTC_TRAIN_SEARCH_URL, ORIGINS, googleFlightsUrl, rome2rioUrl, skyscannerFlightsUrl } from "@/lib/plan/links";
import styles from "./destination.module.css";

type Props = { name: string; country: string; airport?: string };

export default function TravelLinks({ name, country, airport }: Props) {
  const [origin, setOrigin] = useState<string>(ORIGINS[0].code);
  const [date, setDate] = useState("");
  const [adults, setAdults] = useState(2);
  const from = ORIGINS.find((item) => item.code === origin) ?? ORIGINS[0];
  const domestic = country === "India";
  const link = (href: string, label: string) => (
    <a className={styles.secondary} href={href} target="_blank" rel="noopener noreferrer">{label} ↗</a>
  );

  return (
    <section className={styles.card} aria-label="Getting there">
      <h2>Getting there</h2>
      <div className={styles.travelForm}>
        <label>From
          <select value={origin} onChange={(event) => setOrigin(event.target.value)}>
            {ORIGINS.map((item) => <option key={item.code} value={item.code}>{item.name}</option>)}
          </select>
        </label>
        <label>Date
          <input type="date" value={date} onChange={(event) => setDate(event.target.value)} />
        </label>
        <label>Travellers
          <input type="number" min={1} max={9} value={adults} onChange={(event) => setAdults(Math.min(9, Math.max(1, Number(event.target.value) || 1)))} />
        </label>
      </div>
      <div className={styles.travelButtons}>
        {airport && link(skyscannerFlightsUrl({ from: from.code, to: airport, date, adults }), "Flights on Skyscanner")}
        {link(googleFlightsUrl({ from: from.name, to: name, date }), "Flights on Google")}
        {link(rome2rioUrl(from.name, name), "Trains, buses and flights on Rome2Rio")}
        {domestic && link(IRCTC_TRAIN_SEARCH_URL, "Indian Railways (IRCTC)")}
      </div>
      <p className={styles.note}>These open each site with your route filled in. Prices and availability are theirs, not ours.</p>
    </section>
  );
}
