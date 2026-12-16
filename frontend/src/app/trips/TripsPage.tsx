"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { deleteTrip, listTrips, updateTrip, type StoredTrip } from "@/lib/supabase/data";
import styles from "./trips.module.css";

type Filter = "All Trips" | "Upcoming" | "Completed" | "Planned" | "Drafts" | "Archived";
const filters: Filter[] = ["All Trips", "Upcoming", "Completed", "Planned", "Drafts", "Archived"];
const imageFor = (destination: string) => {
  const value = destination.toLowerCase();
  // Must be wrapped in url(): a bare URL is an invalid `background` value, so these images never rendered.
  if (value.includes("japan") || value.includes("kyoto") || value.includes("tokyo")) return 'url("https://images.unsplash.com/photo-1493976040374-85c8e12f0c0e?auto=format&fit=crop&w=1200&q=88")';
  if (value.includes("bali") || value.includes("indonesia")) return 'url("https://images.unsplash.com/photo-1537996194471-e657df975ab4?auto=format&fit=crop&w=1200&q=88")';
  if (value.includes("vietnam")) return 'url("https://images.unsplash.com/photo-1528127269322-539801943592?auto=format&fit=crop&w=1200&q=88")';
  return "linear-gradient(135deg,#244c43,#b79a77)";
};
const dateLabel = (start: string | null, end: string | null) => {
  if (!start) return "Dates not set";
  const fmt = (value: string) => new Date(value + "T12:00:00").toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" });
  return end ? `${fmt(start)} – ${fmt(end)}` : fmt(start);
};
const statusLabel = (status: StoredTrip["status"]) => status.charAt(0).toUpperCase() + status.slice(1);

export default function TripsPage() {
  const [trips, setTrips] = useState<StoredTrip[]>([]);
  const [active, setActive] = useState<Filter>("All Trips");
  const [view, setView] = useState<"grid" | "list">("grid");
  const [sort, setSort] = useState("Recent");
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    void listTrips().then((rows) => { if (active) setTrips(rows); })
      .catch((e: unknown) => { if (active) setError(e instanceof Error ? e.message : "Your trips could not be loaded."); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, []);

  const visible = useMemo(() => {
    let rows = trips.filter((trip) => {
      if (active === "All Trips") return trip.status !== "archived";
      if (active === "Drafts") return trip.status === "draft";
      if (active === "Planned") return trip.status === "planned";
      if (active === "Archived") return trip.status === "archived";
      return trip.status === active.toLowerCase();
    });
    if (sort === "A–Z") rows = [...rows].sort((a,b) => a.title.localeCompare(b.title));
    else rows = [...rows].sort((a,b) => sort === "Oldest" ? a.updated_at.localeCompare(b.updated_at) : b.updated_at.localeCompare(a.updated_at));
    return rows;
  }, [trips, active, sort]);

  async function changeStatus(trip: StoredTrip, status: StoredTrip["status"]) {
    setBusyId(trip.id); setError("");
    try { const updated = await updateTrip(trip.id, { status }); setTrips((rows) => rows.map((row) => row.id === trip.id ? updated : row)); }
    catch (e) { setError(e instanceof Error ? e.message : "Trip could not be updated."); }
    finally { setBusyId(null); }
  }
  async function removeTrip(trip: StoredTrip) {
    if (!window.confirm(`Delete “${trip.title}”? This cannot be undone.`)) return;
    setBusyId(trip.id); setError("");
    try { await deleteTrip(trip.id); setTrips((rows) => rows.filter((row) => row.id !== trip.id)); }
    catch (e) { setError(e instanceof Error ? e.message : "Trip could not be deleted."); }
    finally { setBusyId(null); }
  }
  const upcoming = trips.filter((trip) => trip.status === "upcoming").length;
  const completed = trips.filter((trip) => trip.status === "completed").length;

  return (
    <div className={styles.tripsPage}>
      <aside className={styles.leftRail} aria-label="Trips navigation">
        <div className={styles.sidebarIntro}><h1>Trips</h1><p>Every journey has a story. Keep them all in one place.</p></div>
        <nav className={styles.sideNav}>
          {(["All Trips","Upcoming","Completed","Planned","Drafts","Archived"] as Filter[]).map((item) => (
            <button key={item} type="button" className={`${styles.sideNavItem} ${active === item ? styles.sideActive : ""}`} onClick={() => setActive(item)}>{item}</button>
          ))}
        </nav>
      </aside>
      <div className={styles.contentGrid}>
        <div className={styles.mainColumn}>
          <header className={styles.pageHeader}>
            <div><p className={styles.eyebrow}>YOUR JOURNEYS</p><h2>Your Journeys<span>.</span></h2><p>Trips you have actually saved to your account.</p></div>
            <Link href="/plan" className={styles.createButton}>＋ Create Trip</Link>
          </header>
          {error && <p className={styles.emptyState} role="alert">{error}</p>}
          <div className={styles.filterBar}>
            <div className={styles.filterTabs}>{filters.map((item) => <button type="button" key={item} className={active === item ? styles.filterActive : ""} onClick={() => setActive(item)}>{item}</button>)}</div>
            <div className={styles.viewControls}><label>Sort by <select value={sort} onChange={(e) => setSort(e.target.value)}><option>Recent</option><option>Oldest</option><option>A–Z</option></select></label><button type="button" aria-label="Grid view" className={view === "grid" ? styles.viewActive : ""} onClick={() => setView("grid")}>▦</button><button type="button" aria-label="List view" className={view === "list" ? styles.viewActive : ""} onClick={() => setView("list")}>☷</button></div>
          </div>
          {loading ? <div className={styles.emptyState} role="status">Loading your trips…</div> :
            visible.length ? <div className={view === "grid" ? styles.tripGrid : styles.tripList}>{visible.map((trip) => (
              <article className={styles.tripCard} key={trip.id}>
                <Link href={`/trips/${trip.id}`} aria-label={`Open ${trip.title}`} className={styles.cardImage} style={{ backgroundImage: imageFor(trip.destination), backgroundSize: "cover", backgroundPosition: "center", display: "block" }} />
                <div className={styles.cardBody}>
                  <h3><Link href={`/trips/${trip.id}`} className={styles.cardLink}>{trip.title}</Link></h3><p className={styles.cardDestination}>{trip.destination}</p>
                  <div className={styles.cardMeta}><span>▦ {dateLabel(trip.start_date, trip.end_date)}</span><span>♙ {trip.travellers} travellers</span></div>
                  <div className={styles.cardFooter}><span className={styles.status}>{statusLabel(trip.status)}</span><span>{trip.duration || "Duration not set"}</span></div>
                  {trip.access_role === "owner" ? <div className={styles.cardFooter}>
                    {trip.status !== "archived" ? <button type="button" disabled={busyId === trip.id} onClick={() => void changeStatus(trip,"archived")}>Archive</button> : <button type="button" disabled={busyId === trip.id} onClick={() => void changeStatus(trip,"planned")}>Restore</button>}
                    <button type="button" disabled={busyId === trip.id} onClick={() => void removeTrip(trip)}>Delete</button>
                  </div> : <div className={styles.cardFooter}><span className={styles.status}>Shared with you · {trip.access_role}</span></div>}
                </div>
              </article>
            ))}</div> : <div className={styles.emptyState}><h3>{active === "All Trips" ? "Your next journey starts here" : `No ${active.toLowerCase()} yet`}</h3><p>Generate an itinerary and save it to your account to see it here.</p><Link href="/plan">Start planning →</Link></div>}
        </div>
        <aside className={styles.rightRail}>
          <section className={styles.overviewPanel}><h3>Travel Overview</h3><div className={styles.statsGrid}><div><strong>{trips.length}</strong><span>Saved trips</span></div><div><strong>{upcoming}</strong><span>Upcoming</span></div><div><strong>{completed}</strong><span>Completed</span></div></div></section>
          <Link href="/plan" className={styles.draftPanel}><span><strong>Ready for another journey?</strong><small>Your next trip can start with one idea.</small></span><span>↗</span></Link>
        </aside>
      </div>
    </div>
  );
}
