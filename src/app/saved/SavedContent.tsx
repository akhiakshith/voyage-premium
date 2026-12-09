// FILE: src/app/saved/SavedContent.tsx

"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import AccountLayout from "@/components/account/AccountLayout";
import styles from "@/components/account/account.module.css";

const savedItems = [
  { title: "Kyoto", subtitle: "Japan · Culture & heritage", type: "Destination", tone: "linear-gradient(135deg,#d6b7a2,#516b60)" },
  { title: "Amalfi Coast", subtitle: "Italy · Coastlines", type: "Destination", tone: "linear-gradient(135deg,#e6c09b,#6f9eaa)" },
  { title: "Villa Solara", subtitle: "Ubud, Bali · Private villa", type: "Stay", tone: "linear-gradient(135deg,#b9c3a1,#315c4d)" },
  { title: "Japan Adventure", subtitle: "7 days · 5 travellers", type: "Plan", tone: "linear-gradient(135deg,#e7b3a1,#8c4f3a)" },
  { title: "Bora Bora", subtitle: "French Polynesia · Islands", type: "Destination", tone: "linear-gradient(135deg,#9ed2d2,#477e88)" },
  { title: "Casa Cook", subtitle: "Rhodes, Greece · Resort", type: "Stay", tone: "linear-gradient(135deg,#d5bda0,#62786c)" },
];
export default function SavedContent() {
  const [filter, setFilter] = useState("All");
  const visible = useMemo(() => filter === "All" ? savedItems : savedItems.filter((item) => item.type === filter), [filter]);
  return <AccountLayout active="saved" title="Saved for later" description="A collection of places and ideas worth coming back to.">
    <div className={styles.contentStack}>
      <section className={styles.panel}><div className={styles.panelHeader}><div><h2>Your collection</h2><p>Keep destinations, stays and trip plans together.</p></div><Link className={styles.button} href="/explore">Explore places ↗</Link></div><div className={styles.segmented}>{["All", "Destination", "Stay", "Plan"].map((item) => <button key={item} type="button" className={`${styles.segment} ${filter === item ? styles.segmentActive : ""}`} onClick={() => setFilter(item)}>{item === "All" ? "Everything" : `${item}s`}</button>)}</div><div className={styles.threeCol} style={{marginTop:16}}>{visible.map((item) => <article className={styles.destinationCard} key={item.title}><div className={styles.destinationImage} style={{backgroundImage:item.tone}}/><div className={styles.destinationBody}><strong>{item.title}</strong><small>{item.subtitle}</small><span className={styles.chip} style={{marginTop:10}}>{item.type}</span></div></article>)}</div>{visible.length === 0 ? <div className={styles.empty}><span className={styles.emptyIcon}>♡</span><h3>Nothing saved in this collection yet</h3><p>Explore destinations and stays to start your collection.</p></div> : null}</section>
      <div className={styles.notice}>Saved items are sample content for this interface. Connecting saved collections to your account will make them persist across devices and sync with Trips and Maps.</div>
    </div>
  </AccountLayout>;
}
