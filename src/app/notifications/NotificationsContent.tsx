// FILE: src/app/notifications/NotificationsContent.tsx

"use client";

import { useMemo, useState } from "react";
import AccountLayout from "@/components/account/AccountLayout";
import styles from "@/components/account/account.module.css";

type Notice = { id: number; title: string; detail: string; category: "Trip" | "Planning" | "Product"; time: string; unread: boolean };
const seed: Notice[] = [
  { id: 1, title: "Your Bali journey is coming together", detail: "Your sample itinerary has 5 planned stages. Review the route before departure.", category: "Trip", time: "Today", unread: true },
  { id: 2, title: "Complete your travel profile", detail: "Add your preferred currency and travel pace to improve recommendations.", category: "Planning", time: "Yesterday", unread: true },
  { id: 3, title: "A new planning space is available", detail: "Use the trip planner to organise destinations, stays and your estimated budget.", category: "Product", time: "Earlier", unread: false },
];
export default function NotificationsContent() {
  const [items, setItems] = useState(seed);
  const [filter, setFilter] = useState("All");
  const visible = useMemo(() => items.filter((item) => filter === "All" || (filter === "Unread" ? item.unread : item.category === filter)), [items, filter]);
  const unread = items.filter((item) => item.unread).length;
  return <AccountLayout active="notifications" title="Notifications" description="A quiet place for the updates that matter to your journeys.">
    <div className={styles.contentStack}>
      <section className={styles.panel}><div className={styles.panelHeader}><div><h2>Journey updates</h2><p>{unread ? `${unread} unread update${unread === 1 ? "" : "s"}` : "You're all caught up."}</p></div><button className={`${styles.button} ${styles.buttonSecondary}`} type="button" onClick={() => setItems((current) => current.map((item) => ({ ...item, unread: false })))} disabled={!unread}>Mark all as read</button></div><div className={styles.segmented}>{["All", "Unread", "Trip", "Planning", "Product"].map((item) => <button className={`${styles.segment} ${filter === item ? styles.segmentActive : ""}`} key={item} type="button" onClick={() => setFilter(item)}>{item}</button>)}</div><div className={styles.itemList}>{visible.map((item) => <article className={styles.listItem} key={item.id}><span className={styles.itemIcon}>{item.category === "Trip" ? "✈" : item.category === "Planning" ? "✧" : "◈"}</span><span className={styles.itemCopy}><strong>{item.title}</strong><small>{item.detail}</small></span><span className={styles.itemMeta}>{item.time}</span><button className={`${styles.button} ${styles.buttonSecondary}`} type="button" onClick={() => setItems((current) => current.map((notice) => notice.id === item.id ? { ...notice, unread: !notice.unread } : notice))}>{item.unread ? "Mark read" : "Read"}</button></article>)}</div>{visible.length === 0 ? <div className={styles.empty}><span className={styles.emptyIcon}>✓</span><h3>Nothing to see here</h3><p>There are no notifications in this view.</p></div> : null}</section>
      <div className={styles.notice}>These are sample in-app notifications. Push notifications, email delivery and live booking alerts will require notification services and connected trip data.</div>
    </div>
  </AccountLayout>;
}
