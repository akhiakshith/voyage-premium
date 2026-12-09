// FILE: src/app/wallet/WalletContent.tsx

"use client";

import { useMemo, useRef, useState, type ChangeEvent } from "react";
import AccountLayout from "@/components/account/AccountLayout";
import styles from "@/components/account/account.module.css";

type Doc = { id: number; name: string; type: string; detail: string; date: string };
const initialDocs: Doc[] = [
  { id: 1, name: "Bengaluru → Denpasar", type: "Flight", detail: "Flight itinerary · Sample reference BLR-DPS", date: "24 Dec 2026" },
  { id: 2, name: "Bali accommodation", type: "Stay", detail: "Stay confirmation · Sample booking", date: "25 Dec 2026" },
  { id: 3, name: "Travel insurance", type: "Document", detail: "Policy document · Add your own file", date: "Not added" },
  { id: 4, name: "Passport details", type: "Identity", detail: "Identity document · Secure storage not connected", date: "Not added" },
];
const filters = ["All", "Flight", "Stay", "Document", "Identity"];
export default function WalletContent() {
  const [docs, setDocs] = useState(initialDocs);
  const [filter, setFilter] = useState("All");
  const [message, setMessage] = useState("");
  const inputRef = useRef<HTMLInputElement>(null);
  const visible = useMemo(() => filter === "All" ? docs : docs.filter((doc) => doc.type === filter), [docs, filter]);
  function addFiles(event: ChangeEvent<HTMLInputElement>) {
    const files = Array.from(event.target.files ?? []);
    if (!files.length) return;
    setDocs((current) => [...current, ...files.map((file, index) => ({ id: Date.now() + index, name: file.name, type: "Document", detail: `${(file.size / 1024).toFixed(0)} KB · Local preview only`, date: "Just added" }))]);
    setMessage(`${files.length} file${files.length === 1 ? "" : "s"} added to this preview.`);
    event.target.value = "";
  }
  return <AccountLayout active="wallet" title="Travel wallet" description="Keep the essentials of your journeys close at hand.">
    <div className={styles.contentStack}>
      <section className={styles.panel}><div className={styles.panelHeader}><div><h2>Your travel documents</h2><p>Tickets, confirmations and useful travel records.</p></div><button className={styles.button} type="button" onClick={() => inputRef.current?.click()}>＋ Add documents</button></div><input ref={inputRef} type="file" multiple hidden onChange={addFiles} /><div className={styles.stats}><div className={styles.stat}><strong>{docs.length}</strong><span>Items in wallet</span></div><div className={styles.stat}><strong>{docs.filter((d) => d.type === "Flight").length}</strong><span>Flight records</span></div><div className={styles.stat}><strong>{docs.filter((d) => d.type === "Stay").length}</strong><span>Stay records</span></div></div>{message ? <p className={styles.notice} role="status">{message}</p> : null}</section>
      <section className={styles.panel}><div className={styles.panelHeader}><div><h2>Documents</h2><p>Filter your travel records by type.</p></div><div className={styles.segmented}>{filters.map((item) => <button type="button" key={item} className={`${styles.segment} ${filter === item ? styles.segmentActive : ""}`} onClick={() => setFilter(item)}>{item}</button>)}</div></div><div className={styles.itemList}>{visible.map((doc) => <div className={styles.listItem} key={doc.id}><span className={styles.itemIcon}>{doc.type === "Flight" ? "✈" : doc.type === "Stay" ? "⌂" : "▤"}</span><span className={styles.itemCopy}><strong>{doc.name}</strong><small>{doc.detail}</small></span><span className={styles.itemMeta}>{doc.date}</span></div>)}</div></section>
      <div className={styles.notice}><strong>Privacy note:</strong> selected files are listed only in the current page session. Persistent encrypted document storage, access controls and secure upload processing are not connected yet. Avoid uploading sensitive identity documents to this prototype.</div>
    </div>
  </AccountLayout>;
}
