// FILE: src/app/trips/TripsPage.tsx

"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import styles from "./trips.module.css";

type TripStatus = "Upcoming" | "Ongoing" | "Completed" | "Draft" | "Archived";
type Trip = {
  id: number;
  start: string; // ISO date, used for sorting
  name: string;
  destination: string;
  dates: string;
  travellers: number;
  status: TripStatus;
  image: string;
  days: number;
};

const trips: Trip[] = [
  { id: 1, start: "2026-12-24", name: "Japan Adventure", destination: "Tokyo · Hakone · Kyoto", dates: "24 Dec – 30 Dec 2026", travellers: 5, status: "Upcoming", image: "https://images.unsplash.com/photo-1493976040374-85c8e12f0c0e?auto=format&fit=crop&w=1200&q=88", days: 7 },
  { id: 2, start: "2027-01-10", name: "Vietnam Escape", destination: "Da Nang · Hoi An · Phu Quoc", dates: "10 Jan – 17 Jan 2027", travellers: 4, status: "Draft", image: "https://images.unsplash.com/photo-1528127269322-539801943592?auto=format&fit=crop&w=1200&q=88", days: 8 },
  { id: 3, start: "2027-03-15", name: "Bali Getaway", destination: "Ubud · Uluwatu", dates: "15 Mar – 21 Mar 2027", travellers: 2, status: "Upcoming", image: "https://images.unsplash.com/photo-1537996194471-e657df975ab4?auto=format&fit=crop&w=1200&q=88", days: 7 },
  { id: 4, start: "2026-10-12", name: "Switzerland Trails", destination: "Interlaken · Zermatt", dates: "12 Oct – 20 Oct 2026", travellers: 3, status: "Completed", image: "https://images.unsplash.com/photo-1531366936337-7c912a4589a7?auto=format&fit=crop&w=1200&q=88", days: 9 },
  { id: 5, start: "2026-09-02", name: "Hong Kong & Macau", destination: "Hong Kong · Macau", dates: "02 Sep – 06 Sep 2026", travellers: 5, status: "Completed", image: "https://images.unsplash.com/photo-1506973035872-a4ec16b8e8d9?auto=format&fit=crop&w=1200&q=88", days: 5 },
  { id: 6, start: "2026-02-28", name: "Kullu Manali", destination: "Manali · Solang Valley", dates: "28 Feb – 04 Mar 2026", travellers: 5, status: "Archived", image: "https://images.unsplash.com/photo-1519681393784-d120267933ba?auto=format&fit=crop&w=1200&q=88", days: 5 },
];

const filters = ["All Trips", "Upcoming", "Ongoing", "Completed", "Drafts"] as const;
type Filter = (typeof filters)[number];

function Icon({ name }: { name: "grid" | "plane" | "circle" | "check" | "bookmark" | "archive" | "calendar" | "users" | "arrow" | "plus" | "heart" | "list" | "globe" | "briefcase" | "mountain" | "hotel" }) {
  const paths: Record<string, React.ReactNode> = {
    grid: <><rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/><rect x="14" y="14" width="7" height="7" rx="1"/></>,
    plane: <><path d="m2 16 20-8-8 14-2-7-10 1Z"/><path d="m12 15 4-4"/></>,
    circle: <><circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="3"/></>,
    check: <><circle cx="12" cy="12" r="9"/><path d="m7 12 3 3 7-7"/></>,
    bookmark: <path d="M6 4a1 1 0 0 1 1-1h10a1 1 0 0 1 1 1v17l-6-4-6 4V4Z"/>,
    archive: <><rect x="3" y="4" width="18" height="5" rx="1"/><path d="M5 9v11h14V9M10 13h4"/></>,
    calendar: <><rect x="3" y="5" width="18" height="16" rx="2"/><path d="M16 3v4M8 3v4M3 10h18"/></>,
    users: <><path d="M16 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"/><circle cx="10" cy="7" r="4"/><path d="M20 21v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75"/></>,
    arrow: <><path d="M5 12h14M13 6l6 6-6 6"/></>,
    plus: <><path d="M12 5v14M5 12h14"/></>,
    heart: <path d="M20.8 8.8c0 5.4-8.8 11-8.8 11s-8.8-5.6-8.8-11A4.8 4.8 0 0 1 12 6.2a4.8 4.8 0 0 1 8.8 2.6Z"/>,
    list: <><path d="M8 6h13M8 12h13M8 18h13"/><path d="M3 6h.01M3 12h.01M3 18h.01"/></>,
    globe: <><circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3a15 15 0 0 1 0 18M12 3a15 15 0 0 0 0 18"/></>,
    briefcase: <><rect x="3" y="7" width="18" height="14" rx="2"/><path d="M8 7V4h8v3M3 12h18"/></>,
    mountain: <path d="m2 20 7-13 4 7 3-5 6 11H2Z"/>,
    hotel: <><path d="M3 20V6h18v14M3 13h18M7 10h3M14 10h3"/></>,
  };
  return <svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">{paths[name]}</svg>;
}

function statusClass(status: TripStatus) {
  return status.toLowerCase();
}

export default function TripsPage() {
  const [activeFilter, setActiveFilter] = useState<Filter>("All Trips");
  const [activeSidebar, setActiveSidebar] = useState("All Trips");
  const [saved, setSaved] = useState<number[]>([]);
  const [view, setView] = useState<"grid" | "list">("grid");
  const [sort, setSort] = useState("Recent");

  const visibleTrips = useMemo(() => {
    let result = trips.filter((trip) => {
      if (activeSidebar === "Upcoming") return trip.status === "Upcoming";
      if (activeSidebar === "Ongoing") return trip.status === "Ongoing";
      if (activeSidebar === "Completed") return trip.status === "Completed";
      if (activeSidebar === "Drafts") return trip.status === "Draft";
      if (activeSidebar === "Archived") return trip.status === "Archived";
      if (activeFilter === "All Trips") return true;
      if (activeFilter === "Drafts") return trip.status === "Draft";
      return trip.status === activeFilter;
    });
    if (sort === "A–Z") result = [...result].sort((a, b) => a.name.localeCompare(b.name));
    if (sort === "Oldest") result = [...result].sort((a, b) => a.start.localeCompare(b.start));
    if (sort === "Recent") result = [...result].sort((a, b) => b.start.localeCompare(a.start));
    return result;
  }, [activeFilter, activeSidebar, sort]);

  const toggleSaved = (id: number) => setSaved((current) => current.includes(id) ? current.filter((item) => item !== id) : [...current, id]);
  const draftCount = trips.filter((trip) => trip.status === "Draft").length;

  const sidebarItems = [
    { label: "All Trips", icon: "grid" },
    { label: "Upcoming", icon: "plane" },
    { label: "Ongoing", icon: "circle" },
    { label: "Completed", icon: "check" },
    { label: "Drafts", icon: "bookmark" },
    { label: "Archived", icon: "archive" },
  ] as const;

  return (
    <div className={styles.tripsPage}>
      <aside className={styles.leftRail} aria-label="Trips navigation">
        <div className={styles.sidebarIntro}>
          <h1>Trips</h1>
          <p>Every journey has a story. Keep them all in one place.</p>
        </div>
        <nav className={styles.sideNav}>
          {sidebarItems.map((item) => (
            <button key={item.label} className={`${styles.sideNavItem} ${activeSidebar === item.label ? styles.sideActive : ""}`} onClick={() => { setActiveSidebar(item.label); setActiveFilter("All Trips"); }}>
              <Icon name={item.icon} /><span>{item.label}</span>
            </button>
          ))}
        </nav>
      </aside>

      <div className={styles.contentGrid}>
        <div className={styles.mainColumn}>
          <header className={styles.pageHeader}>
            <div><p className={styles.eyebrow}>YOUR JOURNEYS</p><h2>Your Journeys<span>.</span></h2><p>Track, manage and relive all your trips in one place.</p></div>
            <Link href="/plan" className={styles.createButton}><Icon name="plus" />Create Trip</Link>
          </header>

          <section className={styles.featuredTrip} aria-label="Featured upcoming trip">
            <div className={styles.featuredImage} />
            <div className={styles.featuredShade} />
            <div className={styles.featuredContent}>
              <span className={styles.featuredPill}><Icon name="plane" />Upcoming Trip</span>
              <div className={styles.featuredBottom}><div><h3>Japan Adventure</h3><div className={styles.featuredMeta}><span><Icon name="calendar" />24 Dec – 30 Dec 2026</span><i /><span><Icon name="users" />5 Travellers</span></div></div><Link href="/plan" className={styles.viewTrip}>View Trip <Icon name="arrow" /></Link></div>
            </div>
          </section>

          <div className={styles.filterBar}>
            <div className={styles.filterTabs}>
              {filters.map((filter) => <button key={filter} className={activeFilter === filter && activeSidebar === "All Trips" ? styles.filterActive : ""} onClick={() => { setActiveFilter(filter); setActiveSidebar("All Trips"); }}>{filter}</button>)}
            </div>
            <div className={styles.viewControls}><label>Sort by <select value={sort} onChange={(event) => setSort(event.target.value)}><option value="Recent">Recent</option><option value="Oldest">Oldest</option><option value="A–Z">A–Z</option></select></label><button aria-label="Grid view" className={view === "grid" ? styles.viewActive : ""} onClick={() => setView("grid")}><Icon name="grid" /></button><button aria-label="List view" className={view === "list" ? styles.viewActive : ""} onClick={() => setView("list")}><Icon name="list" /></button></div>
          </div>

          {visibleTrips.length ? <div className={view === "grid" ? styles.tripGrid : styles.tripList}>{visibleTrips.map((trip) => <article className={styles.tripCard} key={trip.id}>
            <div className={styles.cardImage} style={{ backgroundImage: `url("${trip.image}")` }}><button className={`${styles.saveButton} ${saved.includes(trip.id) ? styles.saved : ""}`} onClick={() => toggleSaved(trip.id)} aria-label={saved.includes(trip.id) ? "Unsave trip" : "Save trip"}><Icon name="heart" /></button></div>
            <div className={styles.cardBody}><h3>{trip.name}</h3><p className={styles.cardDestination}>{trip.destination}</p><div className={styles.cardMeta}><span><Icon name="calendar" />{trip.dates}</span><span><Icon name="users" />{trip.travellers} Travellers</span></div><div className={styles.cardFooter}><span className={`${styles.status} ${styles[statusClass(trip.status)]}`}>{trip.status}</span><span>{trip.days} days</span></div></div>
          </article>)}</div> : <div className={styles.emptyState}><h3>No trips here yet</h3><p>Your next journey can start whenever you are ready.</p><Link href="/plan">Start planning <Icon name="arrow" /></Link></div>}
        </div>

        <aside className={styles.rightRail}>
          <section className={styles.overviewPanel}><h3>Travel Overview</h3><div className={styles.statsGrid}><div><Icon name="briefcase"/><strong>{trips.length}</strong><span>Trips</span></div><div><Icon name="plane"/><strong>{trips.filter((trip) => trip.status === "Upcoming").length}</strong><span>Upcoming</span></div><div><Icon name="calendar"/><strong>{trips.reduce((sum, trip) => sum + trip.days, 0)}</strong><span>Travel Days</span></div></div></section>
          <section className={styles.timelinePanel}><div className={styles.panelHeading}><h3><Icon name="calendar"/>Upcoming Timeline</h3><button onClick={() => { setActiveFilter("Upcoming"); setActiveSidebar("All Trips"); }}>View trips <Icon name="arrow"/></button></div><div className={styles.timelineItem}><span className={styles.timelineDot}/><div><strong>24 Dec – Tokyo, Japan</strong><p>Japan Adventure</p></div><span className={styles.timelineThumb} style={{backgroundImage:"url(https://images.unsplash.com/photo-1493976040374-85c8e12f0c0e?auto=format&fit=crop&w=240&q=80)"}}/></div><div className={styles.timelineItem}><span className={styles.timelineDot}/><div><strong>10 Jan – Hanoi, Vietnam</strong><p>Vietnam Escape</p></div><span className={styles.timelineThumb} style={{backgroundImage:"url(https://images.unsplash.com/photo-1528127269322-539801943592?auto=format&fit=crop&w=240&q=80)"}}/></div><div className={styles.timelineItem}><span className={styles.timelineDot}/><div><strong>15 Mar – Bali, Indonesia</strong><p>Bali Getaway</p></div><span className={styles.timelineThumb} style={{backgroundImage:"url(https://images.unsplash.com/photo-1537996194471-e657df975ab4?auto=format&fit=crop&w=240&q=80)"}}/></div></section>
          <Link href="/plan" className={styles.draftPanel}><span className={styles.draftIcon}><Icon name="mountain"/></span><span><strong>Continue Planning?</strong><small>{draftCount === 1 ? "1 draft trip waiting." : `${draftCount} draft trips waiting.`}</small></span><span className={styles.draftArrow}><Icon name="arrow"/></span></Link>
        </aside>
      </div>

    </div>
  );
}
