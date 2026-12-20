import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import AppShell from "@/components/layout/AppShell";
import { destinations, findDestinationBySlug, planPromptFor } from "@/lib/catalogue";
import { destinationFacts, formatBudget, formatMonths } from "@/lib/catalogueFacts";
import { bookingSearchUrl, googleHotelsUrl, googleMapsSearchUrl } from "@/lib/plan/links";
import SavePlaceButton from "./SavePlaceButton";
import TravelLinks from "./TravelLinks";
import styles from "./destination.module.css";

type Params = { params: Promise<{ slug: string }> };

export function generateStaticParams() {
  return destinations.map((item) => ({ slug: item.slug }));
}

export async function generateMetadata({ params }: Params): Promise<Metadata> {
  const item = findDestinationBySlug((await params).slug);
  if (!item) return { title: "Destination" };
  return { title: `${item.name}, ${item.country}`, description: item.description };
}

export default function DestinationPage({ params }: Params) {
  return (
    <Suspense fallback={<div aria-label="Loading destination" style={{ minHeight: "60vh" }} />}>
      <DestinationContent params={params} />
    </Suspense>
  );
}

async function DestinationContent({ params }: Params) {
  const item = findDestinationBySlug((await params).slug);
  if (!item) notFound();

  const related = destinations
    .filter((other) => other.id !== item.id && (other.country === item.country || other.tags.some((tag) => item.tags.includes(tag))))
    .sort((a, b) => Number(b.country === item.country) - Number(a.country === item.country))
    .slice(0, 4);
  const hue = (item.id * 47) % 360;
  const heroBackground = item.image
    ? `linear-gradient(180deg, rgba(0,0,0,.12) 20%, rgba(0,0,0,.68) 100%), url("${item.image}")`
    : `linear-gradient(180deg, rgba(0,0,0,.05) 20%, rgba(0,0,0,.55) 100%), linear-gradient(135deg, hsl(${hue} 28% 30%), hsl(${(hue + 40) % 360} 32% 22%))`;
  const place = `${item.name}, ${item.country}`;
  const facts = destinationFacts[item.slug];

  return (
    <AppShell>
        <main className={styles.page}>
          <Link className={styles.back} href="/explore">← All destinations</Link>
          <section className={styles.hero} style={{ backgroundImage: heroBackground }}>
            <span className={styles.eyebrow}>{item.country.toUpperCase()} · {item.category.toUpperCase()}</span>
            <h1>{item.name}</h1>
            <p>{item.description}</p>
          </section>

          {facts && (
            <section className={styles.facts} aria-label="Planning guide">
              <div><span>Best months</span><strong>{formatMonths(facts.months)}</strong></div>
              <div><span>Ideal stay</span><strong>{facts.days} days</strong></div>
              <div><span>Daily budget</span><strong>{formatBudget(facts.budget)} <small>per person</small></strong></div>
              <p>Rough hand-written guide, not live data. The budget is a mid-range day without flights.</p>
            </section>
          )}

          <div className={styles.grid}>
            <section className={styles.card}>
              <h2>About</h2>
              <p>{item.about}</p>
              <h3>Worth seeing</h3>
              <ul>{item.highlights.map((line) => <li key={line}>{line}</li>)}</ul>
              <p className={styles.note}>Editorial notes, not live information. Check opening times, entry rules and seasons before you travel.</p>
            </section>

            <aside className={styles.card}>
              <h2>Next steps</h2>
              <SavePlaceButton slug={item.slug} name={item.name} country={item.country} />
              <Link className={styles.primary} href={`/plan?q=${encodeURIComponent(planPromptFor(item))}`}>Plan a trip here →</Link>
              <Link className={styles.secondary} href={`/stays?search=${encodeURIComponent(item.name)}`}>Find stays</Link>
              <a className={styles.secondary} href={bookingSearchUrl({ place, checkin: "", checkout: "", adults: 2 })} target="_blank" rel="noopener noreferrer">Hotels on Booking.com ↗</a>
              <a className={styles.secondary} href={googleHotelsUrl(place)} target="_blank" rel="noopener noreferrer">Hotels on Google ↗</a>
              <a className={styles.secondary} href={googleMapsSearchUrl(place)} target="_blank" rel="noopener noreferrer">Open in Google Maps ↗</a>
              <div className={styles.tags}>{item.tags.map((tag) => <span key={tag}>{tag}</span>)}</div>
            </aside>
          </div>

          <TravelLinks place={place} name={item.name} country={item.country} airport={item.airport} island={item.category === "Islands" || ["Maldives", "French Polynesia"].includes(item.country)} />

          {related.length > 0 && (
            <section>
              <h2 className={styles.relatedTitle}>You might also like</h2>
              <div className={styles.related}>
                {related.map((other) => (
                  <Link key={other.id} href={`/explore/${other.slug}`} className={styles.relatedCard}>
                    <strong>{other.name}</strong>
                    <span>{other.country} · {other.category}</span>
                  </Link>
                ))}
              </div>
            </section>
          )}
        </main>
    </AppShell>
  );
}
