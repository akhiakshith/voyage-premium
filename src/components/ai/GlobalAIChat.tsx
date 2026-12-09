// FILE: src/components/ai/GlobalAIChat.tsx

"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import styles from "./GlobalAIChat.module.css";

const routesWithoutAssistant = [
  "/plan",
  "/settings",
  "/login",
  "/onboarding",
  "/profile",
  "/wallet",
  "/notifications",
  "/collaborators",
  "/saved",
  "/help",
  "/terms",
  "/privacy",
];

function isHiddenRoute(pathname: string) {
  return routesWithoutAssistant.some(
    (route) => pathname === route || pathname.startsWith(`${route}/`),
  );
}

export default function GlobalAIChat() {
  const pathname = usePathname();

  if (isHiddenRoute(pathname)) return null;

  // Keyed by pathname so the dock collapses again after each navigation.
  return <AssistantDock key={pathname} page={pathname === "/stays" ? "stays" : pathname === "/trips" ? "trips" : pathname === "/maps" ? "maps" : "default"} />;
}

function AssistantDock({ page }: { page: "stays" | "trips" | "maps" | "default" }) {
  const [expanded, setExpanded] = useState(false);
  const [atPageBottom, setAtPageBottom] = useState(false);

  useEffect(() => {
    let frame = 0;
    const updatePagePosition = () => {
      window.cancelAnimationFrame(frame);
      frame = window.requestAnimationFrame(() => {
        const root = document.documentElement;
        const distanceToBottom = root.scrollHeight - (window.scrollY + window.innerHeight);
        setAtPageBottom(distanceToBottom > 56 ? distanceToBottom <= 56 : false);
      });
    };

    updatePagePosition();
    window.addEventListener("scroll", updatePagePosition, { passive: true });
    window.addEventListener("resize", updatePagePosition);
    const resizeObserver = new ResizeObserver(updatePagePosition);
    resizeObserver.observe(document.documentElement);
    if (document.body) resizeObserver.observe(document.body);
    const mutationObserver = new MutationObserver(updatePagePosition);
    mutationObserver.observe(document.body, { childList: true, subtree: true, attributes: true });
    return () => {
      window.cancelAnimationFrame(frame);
      window.removeEventListener("scroll", updatePagePosition);
      window.removeEventListener("resize", updatePagePosition);
      resizeObserver.disconnect();
      mutationObserver.disconnect();
    };
  }, []);

  const pageClass = page === "stays" ? styles.aiPlannerStays : page === "trips" ? styles.aiPlannerTrips : page === "maps" ? styles.aiPlannerMaps : "";
  const className = [styles.aiPlanner, pageClass, expanded ? styles.aiPlannerExpanded : "", atPageBottom ? styles.aiPlannerFooter : ""]
    .filter(Boolean)
    .join(" ");

  return (
    <div className={`${styles.aiDockHost} ${atPageBottom ? styles.aiDockHostFooter : ""}`}>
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
