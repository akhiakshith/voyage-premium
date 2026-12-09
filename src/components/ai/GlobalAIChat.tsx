// FILE: src/components/ai/GlobalAIChat.tsx

"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import styles from "./GlobalAIChat.module.css";

const routesWithoutAssistant = ["/login", "/onboarding"];

function isHiddenRoute(pathname: string) {
  return routesWithoutAssistant.some(
    (route) => pathname === route || pathname.startsWith(`${route}/`),
  );
}

export default function GlobalAIChat() {
  const pathname = usePathname();

  if (isHiddenRoute(pathname)) return null;

  // Keep one dock instance across route changes so its layout and state
  // do not remount or flicker while navigating between pages.
  return <AssistantDock />;
}

function AssistantDock({ page }: { page: "stays" | "trips" | "maps" | "default" }) {
  const [expanded, setExpanded] = useState(false);
  const [atPageBottom, setAtPageBottom] = useState(false);
  const footerSentinelRef = useRef<HTMLSpanElement>(null);

  useEffect(() => {
    const sentinel = footerSentinelRef.current;
    if (!sentinel) return;

    const observer = new IntersectionObserver(
      ([entry]) => setAtPageBottom(entry.isIntersecting),
      {
        root: null,
        rootMargin: "0px 0px 36px 0px",
        threshold: 0,
      },
    );

    observer.observe(sentinel);
    return () => observer.disconnect();
  }, []);

  const className = [
    styles.aiPlanner,
    expanded ? styles.aiPlannerExpanded : "",
    atPageBottom ? styles.aiPlannerFooter : "",
  ].filter(Boolean).join(" ");

  return (
    <div className={`${styles.aiDockHost} ${atPageBottom ? styles.aiDockHostFooter : ""}`}>
      <span ref={footerSentinelRef} className={styles.aiFooterSentinel} aria-hidden="true" />
      <section className={className} aria-label="VOYAGE AI travel assistant">
      <div className={styles.aiBrand}>
        <p>VOYAGE AI</p>
        <h2>
          Your Personal
          <br />
          Travel Planner
        </h2>
        <span>One companion for every journey.</span>
      </div>

      <div className={styles.aiInputArea}>
        <form action="/plan" method="get" className={styles.aiForm}>
          <button
            type="button"
            className={styles.aiToggle}
            onClick={() => setExpanded((current) => !current)}
            aria-label={expanded ? "Minimise VOYAGE AI" : "Expand VOYAGE AI"}
            aria-expanded={expanded}
          >
            ✧
          </button>

          <input
            type="search"
            name="q"
            placeholder="Tell us where, when and how you want to travel…"
            aria-label="Describe your travel plans"
          />

          <button type="submit" aria-label="Start planning">
            →
          </button>
        </form>

        <div className={styles.aiSuggestions}>
          <Link href="/plan?q=Plan%20a%207-day%20Japan%20trip">✈ &nbsp; Plan a 7-day Japan trip</Link>
          <Link href="/plan?q=Snow%20getaway%20in%20December">❄ &nbsp; Snow getaway in December</Link>
          <Link href="/plan?q=Island%20escape%20for%205%20people">♧ &nbsp; Island escape for 5 people</Link>
        </div>
      </div>
      </section>
    </div>
  );
}
