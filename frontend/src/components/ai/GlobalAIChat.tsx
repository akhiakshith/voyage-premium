"use client";

import { useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import styles from "./GlobalAIChat.module.css";

const routesWithoutAssistant = ["/login", "/onboarding", "/plan"];
export function isHiddenRoute(pathname: string) {
  return routesWithoutAssistant.some((route) => pathname === route || pathname.startsWith(route + "/"));
}
export default function GlobalAIChat() {
  const pathname = usePathname();
  if (isHiddenRoute(pathname)) return null;
  return <AssistantDock />;
}
function AssistantDock() {
  const [expanded, setExpanded] = useState(false);
  return (
    <div className={styles.aiDockHost}>
      <section
        className={[styles.aiPlanner, expanded ? styles.aiPlannerExpanded : ""].filter(Boolean).join(" ")}
        aria-label="VOYAGE AI travel assistant"
        onMouseEnter={() => {
          if (window.matchMedia("(hover: hover) and (pointer: fine)").matches) {
            setExpanded(true);
          }
        }}
        onMouseLeave={() => {
          if (window.matchMedia("(hover: hover) and (pointer: fine)").matches) {
            setExpanded(false);
          }
        }}
      >
        <div className={styles.aiBrand}><p>VOYAGE AI</p><h2>Your Personal<br />Travel Planner</h2><span>One companion for every journey.</span></div>
        <div className={styles.aiInputArea}>
          <form action="/plan" method="get" className={styles.aiForm}>
            <button type="button" className={styles.aiToggle} onClick={() => setExpanded((v) => !v)} aria-label={expanded ? "Minimise VOYAGE AI" : "Expand VOYAGE AI"} aria-expanded={expanded}>✧</button>
            <input type="search" name="q" placeholder="Tell us where, when and how you want to travel…" aria-label="Describe your travel plans" autoComplete="off" spellCheck={false} onFocus={() => setExpanded(true)} />
            <button type="submit" aria-label="Start planning">→</button>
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
