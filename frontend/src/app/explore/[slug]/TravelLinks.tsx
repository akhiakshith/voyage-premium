"use client";

import { useState } from "react";
import { useHomeCity } from "@/lib/homeCity";
import {
  IRCTC_TRAIN_SEARCH_URL, ORIGINS, googleFlightsUrl, googleMapsDirectionsUrl, redbusUrl, rome2rioUrl, skyscannerFlightsUrl,
} from "@/lib/plan/links";
import styles from "./destination.module.css";

type Props = { place: string; name: string; country: string; airport?: string; island?: boolean };

const OTHER = "OTHER";

export default function TravelLinks({ place, name, country, airport, island }: Props) {
  // Start from the saved home city: a listed city is selected, any other is typed in.
  const home = useHomeCity();
  const homeMatch = ORIGINS.find((item) => item.name.toLowerCase() === home.toLowerCase());
  const [pickedOrigin, setOrigin] = useState<string | null>(null);
  const [typedCity, setCustom] = useState<string | null>(null);
  const origin: string = pickedOrigin ?? (homeMatch ? homeMatch.code : home ? OTHER : ORIGINS[0].code);
  const custom = typedCity ?? (homeMatch ? "" : home);
  const [date, setDate] = useState("");
  const [adults, setAdults] = useState(2);
  const preset = ORIGINS.find((item) => item.code === origin);
  const fromName = (origin === OTHER ? custom.trim() : preset?.name) || "";
  const fromCode = preset?.code; // Skyscanner needs an airport code, so a typed city has none
  const domestic = country === "India" && (origin !== OTHER || custom.trim().length > 0);
  const ready = fromName.length > 0;

  const link = (href: string, label: string, hint?: string) => (
    <a className={styles.travelLink} href={href} target="_blank" rel="noopener noreferrer">
      <strong>{label} ↗</strong>
      {hint && <span>{hint}</span>}
    </a>
  );

  return (
    <section className={styles.card} aria-label="Getting there">
      <h2>Getting there</h2>
      <div className={styles.travelForm}>
        <label>From
          <select value={origin} onChange={(event) => setOrigin(event.target.value)}>
            {ORIGINS.map((item) => <option key={item.code} value={item.code}>{item.name}</option>)}
            <option value={OTHER}>Another city…</option>
          </select>
        </label>
        {origin === OTHER && (
          <label>Your city
            <input type="text" value={custom} placeholder="e.g. Lucknow" maxLength={60} onChange={(event) => setCustom(event.target.value)} />
          </label>
        )}
        <label>Date
          <input type="date" value={date} onChange={(event) => setDate(event.target.value)} />
        </label>
        <label>Travellers
          <input type="number" min={1} max={9} value={adults} onChange={(event) => setAdults(Math.min(9, Math.max(1, Number(event.target.value) || 1)))} />
        </label>
      </div>

      {!ready ? (
        <p className={styles.note}>Type the city you are starting from to see travel options.</p>
      ) : (
        <div className={styles.modes}>
          <div className={styles.mode}>
            <h3>By air</h3>
            {airport && fromCode && link(skyscannerFlightsUrl({ from: fromCode, to: airport, date, adults }), "Skyscanner", "Compare airlines")}
            {link(googleFlightsUrl({ from: fromName, to: name, date }), "Google Flights", "Fares and calendar")}
          </div>
          <div className={styles.mode}>
            <h3>By train</h3>
            {domestic && link(IRCTC_TRAIN_SEARCH_URL, "Indian Railways (IRCTC)", "Enter your route on the site")}
            {link(googleMapsDirectionsUrl(fromName, place, "transit"), "Public transport on Google Maps", "Trains, metro and buses with timings")}
            {link(rome2rioUrl(fromName, name), "Rome2Rio", "Train routes worldwide")}
          </div>
          <div className={styles.mode}>
            <h3>By bus</h3>
            {domestic && link(redbusUrl(fromName, name), "redBus", "Intercity buses in India")}
            {link(rome2rioUrl(fromName, name), "Rome2Rio", "Bus routes worldwide")}
          </div>
          {!island && (
          <div className={styles.mode}>
            <h3>By road</h3>
            {link(googleMapsDirectionsUrl(fromName, place, "driving"), "Drive on Google Maps", "Distance, time and route")}
          </div>
          )}
          <div className={styles.mode}>
            <h3>By sea</h3>
            {link(rome2rioUrl(fromName, name), "Rome2Rio", "Ferries and combined routes")}
          </div>
          <div className={styles.mode}>
            <h3>Everything at once</h3>
            {link(rome2rioUrl(fromName, name), "Compare all modes on Rome2Rio", "Flights, trains, buses, ferries and driving")}
          </div>
        </div>
      )}
      <p className={styles.note}>These open each site with your route filled in. Prices, timings and availability are theirs, not ours.</p>
    </section>
  );
}
