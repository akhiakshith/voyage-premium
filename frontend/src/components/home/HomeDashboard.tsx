
// FILE: src/components/home/HomeDashboard.tsx

"use client";

import { useCallback, useEffect, useMemo, useState, useSyncExternalStore, type FormEvent } from "react";
import { onPlansChanged, parsePlans, plansSnapshot } from "@/lib/plan/store";
import { listSavedItems, removeSavedItem, saveSavedItem } from "@/lib/supabase/data";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { destinationPath, destinations as catalogue } from "@/lib/catalogue";
import styles from "./HomeDashboard.module.css";

const destinations = [
  {
    name: "Kamikōchi",
    country: "JAPAN",
    category: "ALPINE ESCAPE",
    description:
      "Alpine peaks, crystal rivers and a timeless escape into nature's untouched beauty.",
    image:
      "/images/kamikochi-hero.webp",
    location: "Kamikochi, Japan",
  },
  {
    name: "Amalfi Coast",
    country: "ITALY",
    category: "COASTLINES",
    description:
      "Discover sunlit villages, dramatic cliffs and the timeless beauty of the Mediterranean.",
    image:
      "https://images.unsplash.com/photo-1516483638261-f4dbaf036963?auto=format&fit=crop&w=1800&q=90",
    location: "Amalfi Coast, Italy",
  },
  {
    name: "Kyoto",
    country: "JAPAN",
    category: "CULTURE",
    description:
      "Wander through ancient temples, quiet gardens and streets framed by cherry blossoms.",
    image:
      "https://images.unsplash.com/photo-1493976040374-85c8e12f0c0e?auto=format&fit=crop&w=1800&q=90",
    location: "Kyoto, Japan",
  },
  {
    name: "Bora Bora",
    country: "FRENCH POLYNESIA",
    category: "ISLANDS",
    description:
      "Escape to turquoise lagoons, overwater villas and extraordinary island horizons.",
    image:
      "https://images.unsplash.com/photo-1500375592092-40eb2168fd21?auto=format&fit=crop&w=1800&q=90",
    location: "Bora Bora, French Polynesia",
  },
];

const escapes = [
  {
    name: "Amalfi Coast",
    country: "ITALY · COASTLINES",
    image: imageFor("Amalfi Coast"),
  },
  {
    name: "Bora Bora",
    country: "FRENCH POLYNESIA · ISLANDS",
    image: imageFor("Bora Bora"),
  },
  {
    name: "Kyoto",
    country: "JAPAN · CULTURE",
    image: imageFor("Kyoto"),
  },
];

function imageFor(name: string) {
  return destinations.find((destination) => destination.name === name)?.image ?? "";
}

function destinationHref(name: string) {
  return destinationPath(name);
}

const ASK_EXAMPLES = [
  "2 days in Goa for 4 friends, ₹30,000 total",
  "3 days in Jaipur for 2 people under ₹20,000",
  "4 days in Kerala for 4 people, family trip, ₹80,000",
];

export default function HomeDashboard() {
  const router = useRouter();
  const [ask, setAsk] = useState("");
  function submitAsk(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const text = ask.trim();
    router.push(text ? `/plan?q=${encodeURIComponent(text)}` : "/plan");
  }
  const plansRaw = useSyncExternalStore(onPlansChanged, plansSnapshot, () => "[]");
  const journey = useMemo(() => {
    const plans = parsePlans(plansRaw);
    const places = new Set(
      plans.map((plan) => (plan.trip?.destination ?? "").trim().toLowerCase()).filter(Boolean),
    );
    const days = plans.reduce((sum, plan) => sum + (plan.trip?.dailyItinerary?.length ?? 0), 0);
    return { plans: plans.length, destinations: places.size, days };
  }, [plansRaw]);
  const [activeSlide, setActiveSlide] = useState(0);
  const [paused, setPaused] = useState(false);
  const [savedEscapes, setSavedEscapes] = useState<string[]>([]);
  const [savedRows, setSavedRows] = useState<{id:string;item_key:string}[]>([]);
  useEffect(() => { let active=true; void listSavedItems().then(rows=>{if(!active)return;const items=rows.filter(row=>row.item_type==="destination");setSavedRows(items.map(row=>({id:row.id,item_key:row.item_key})));setSavedEscapes(items.map(row=>row.item_key));}).catch(()=>{/* Public home remains usable without an account. */});return()=>{active=false;};},[]);

  const currentDestination = destinations[activeSlide];

  const nextSlide = useCallback(() => {
    setActiveSlide((current) => (current + 1) % destinations.length);
  }, []);

  useEffect(() => {
    if (paused) return;

    const timer = window.setInterval(nextSlide, 5000);
    return () => window.clearInterval(timer);
  }, [paused, nextSlide]);

  async function toggleSaved(name: string) {
    try {
      const existing = savedRows.find((row) => row.item_key === name);
      if (existing) {
        await removeSavedItem(existing.id);
        setSavedRows((rows) => rows.filter((row) => row.id !== existing.id));
        setSavedEscapes((rows) => rows.filter((item) => item !== name));
      } else {
        const destination = destinations.find((item) => item.name === name);
        if (!destination) return;
        const row = await saveSavedItem({ item_type: "destination", item_key: name, title: name, subtitle: destination.country + " · " + destination.category, metadata: { image: destination.image, description: destination.description } });
        setSavedRows((rows) => [...rows, { id: row.id, item_key: row.item_key }]);
        setSavedEscapes((rows) => [...rows, name]);
      }
    } catch (error) {
      window.alert(error instanceof Error ? error.message : "Sign in to save destinations.");
    }
  }

  return (
    <div className={styles.page}>
      <section className={styles.askBar} aria-label="Plan a trip">
        <div>
          <h2 className={styles.askTitle}>Where to next?</h2>
          <p className={styles.askHint}>Say it like you would to a friend. We plan the days, the map and the budget.</p>
        </div>
        <form className={styles.askForm} onSubmit={submitAsk}>
          <input
            value={ask}
            onChange={(event) => setAsk(event.target.value)}
            placeholder="3 days in Jaipur for 2 people under ₹20,000"
            aria-label="Describe the trip you want to plan"
            maxLength={300}
          />
          <button type="submit">Plan it →</button>
        </form>
        <div className={styles.askExamples}>
          {ASK_EXAMPLES.map((text) => (
            <Link key={text} href={`/plan?q=${encodeURIComponent(text)}`}>{text}</Link>
          ))}
        </div>
      </section>

      <section className={styles.dashboardGrid}>
        <article
          className={styles.featured}
          onMouseEnter={() => setPaused(true)}
          onMouseLeave={() => setPaused(false)}
        >
          <div
            className={styles.featuredImage}
            style={{ backgroundImage: `url("${currentDestination.image}")` }}
            key={currentDestination.name}
          />

          <div className={styles.featuredShade} />

          <div className={styles.featuredLocation}>
            <span>⌖</span>
            {currentDestination.location}
          </div>

          <div className={styles.thumbnailRail}>
            {destinations.map((destination, index) => (
              <button
                type="button"
                key={destination.name}
                className={`${styles.thumbnail} ${
                  activeSlide === index ? styles.thumbnailActive : ""
                }`}
                onClick={() => setActiveSlide(index)}
                aria-label={`Show ${destination.name}`}
                aria-pressed={activeSlide === index}
                style={{ backgroundImage: `url("${destination.image}")` }}
              />
            ))}

            <span className={styles.slideCounter}>
              {activeSlide + 1} / {destinations.length}
            </span>
          </div>

          <div className={styles.featuredContent}>
            <p className={styles.featuredEyebrow}>FEATURED DESTINATION</p>
            <h1>{currentDestination.name}</h1>
            <p className={styles.featuredCountry}>
              {currentDestination.country}
            </p>
            <p className={styles.featuredDescription}>
              {currentDestination.description}
            </p>
            <Link
              className={styles.exploreButton}
              href={destinationHref(currentDestination.name)}
            >
              Explore Journey <span>→</span>
            </Link>
          </div>

          <div className={styles.featuredBottomActions}>
            <button
              type="button"
              aria-label="Save featured destination"
              aria-pressed={savedEscapes.includes(currentDestination.name)}
              onClick={() => toggleSaved(currentDestination.name)}
            >
              {savedEscapes.includes(currentDestination.name) ? "♥" : "♡"}
            </button>
          </div>
        </article>

        <div className={styles.rightColumn}>
          <div className={styles.topCards}>
            <Link
              href={`/plan?q=${encodeURIComponent("2 days in Goa for 2 people under ₹15,000")}`}
              className={styles.weatherCard}
            >
              <div className={styles.widgetHeading}>
                <span className={styles.weatherIcon}>✧</span>
                <div>
                  <h2>WEEKEND ESCAPE</h2>
                  <p>A quick plan to start from</p>
                </div>
              </div>
              <div className={styles.weatherReading}>
                <span>Goa</span>
                <small>2 days · 2 people · under ₹15,000</small>
              </div>
              <div className={styles.weatherRange}>
                Plan it in a minute →
              </div>
            </Link>

            <Link href={destinationPath(currentDestination.name)} className={styles.flightsCard}>
              <div className={styles.widgetTitle}>
                <span>✈</span>
                <h2>GETTING THERE</h2>
              </div>
              <p className={styles.widgetHint}>Air, train, bus and road options with your route filled in.</p>
              <div className={styles.flightRoute}>
                <span>{currentDestination.name}</span>
              </div>
              <div className={styles.flightCaption}>
                See how to get there ↗
              </div>
            </Link>
          </div>

          <Link href="/maps" className={styles.atlasCard}>
            <div className={styles.atlasHeading}>
              <h2>YOUR TRIP MAP</h2>
              <p>EVERY STOP OF EVERY PLAN</p>
            </div>
            <div className={styles.atlasGraphic} aria-hidden="true">
              <span className={styles.atlasArcOne} />
              <span className={styles.atlasArcTwo} />
              <span className={styles.atlasPointOne} />
              <span className={styles.atlasPointTwo} />
              <span className={styles.atlasPointThree} />
              <span className={styles.atlasRoute}>✦</span>
            </div>
            <div className={styles.atlasDestination}>
              <span className={styles.atlasDestinationIcon}>⌖</span>
              <span>
                <strong>See your plans on a map</strong>
                <small>Day-coloured pins for each stop</small>
              </span>
              <span className={styles.atlasArrow}>›</span>
            </div>
          </Link>
        </div>
      </section>

      <section className={styles.lowerGrid}>
        <div className={styles.escapesPanel}>
          <div className={styles.sectionHeading}>
            <div>
              <p className={styles.sectionEyebrow}>CURATED</p>
              <h2>Escapes</h2>
            </div>
            <p className={styles.sectionDescription}>
              Handpicked destinations for your next great journey.
            </p>
            <Link href="/explore" className={styles.viewAll}>
              View all <span>→</span>
            </Link>
          </div>

          <div className={styles.indiaRow}>
            <span>Closer to home</span>
            {catalogue.filter((item) => item.country === "India").slice(0, 8).map((item) => (
              <Link key={item.slug} href={`/explore/${item.slug}`}>{item.name}</Link>
            ))}
            <Link href="/explore" className={styles.indiaAll}>All of India →</Link>
          </div>

          <div className={styles.escapeCards}>
            {escapes.map((escape) => {
              const isSaved = savedEscapes.includes(escape.name);

              return (
                <article className={styles.escapeCard} key={escape.name}>
                  <Link
                    href={destinationHref(escape.name)}
                    className={styles.escapeImage}
                    style={{ backgroundImage: `url("${escape.image}")` }}
                    aria-label={`Explore ${escape.name}`}
                  />
                  <button
                    type="button"
                    className={styles.saveButton}
                    aria-label={
                      isSaved
                        ? `Unsave ${escape.name}`
                        : `Save ${escape.name}`
                    }
                    aria-pressed={isSaved}
                    onClick={() => toggleSaved(escape.name)}
                  >
                    {isSaved ? "♥" : "♡"}
                  </button>
                  <Link
                    href={destinationHref(escape.name)}
                    className={styles.escapeInfo}
                  >
                    <strong>{escape.name}</strong>
                    <span>{escape.country}</span>
                  </Link>
                </article>
              );
            })}
          </div>
        </div>

        <div className={styles.journeyPanel}>
          <p className={styles.sectionEyebrow}>
            YOUR JOURNEY AT A GLANCE
          </p>
          <div className={styles.statsGrid}>
            <div className={styles.stat}>
              <span>{String(journey.plans).padStart(2, "0")}</span>
              <strong>Plans</strong>
            </div>
            <div className={styles.stat}>
              <span>{String(journey.destinations).padStart(2, "0")}</span>
              <strong>Destinations</strong>
            </div>
            <div className={styles.stat}>
              <span>{String(journey.days).padStart(2, "0")}</span>
              <strong>Days planned</strong>
            </div>
          </div>
          <div className={styles.travelGoal}>
            <div>
              <strong>⌁ &nbsp; Your plans</strong>
              <span>
                {journey.plans
                  ? "Counted from the plans kept on this device."
                  : "Plan your first trip and it shows up here."}
              </span>
            </div>
          </div>
          <Link href="/trips" className={styles.goalLink}>
            View your journeys →
          </Link>
        </div>
      </section>

    </div>
  );
}
