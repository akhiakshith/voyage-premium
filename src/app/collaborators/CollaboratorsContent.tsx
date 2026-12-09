// FILE: src/app/collaborators/CollaboratorsContent.tsx

"use client";

import { useState, type FormEvent } from "react";
import AccountLayout from "@/components/account/AccountLayout";
import styles from "@/components/account/account.module.css";

type Invite = { id: number; email: string; trip: string; role: string };
const collaborators = [{ initials: "AP", name: "You", role: "Owner" }, { initials: "RK", name: "Riya K.", role: "Editor" }, { initials: "VS", name: "Vikram S.", role: "Viewer" }];
export default function CollaboratorsContent() {
  const [trip, setTrip] = useState("Japan Adventure");
  const [email, setEmail] = useState("");
  const [role, setRole] = useState("Editor");
  const [invites, setInvites] = useState<Invite[]>([]);
  const [message, setMessage] = useState("");
  function invite(event: FormEvent<HTMLFormElement>) { event.preventDefault(); if (!email.trim()) return; setInvites((current) => [...current, { id: Date.now(), email: email.trim(), trip, role }]); setMessage(`Invitation prepared for ${email.trim()}.`); setEmail(""); }
  return <AccountLayout active="collaborators" title="Shared journeys" description="Bring your travel companions into the planning process.">
    <div className={styles.contentStack}>
      <section className={styles.panel}><div className={styles.panelHeader}><div><h2>Invite a traveller</h2><p>Choose a trip and decide what your guest can do.</p></div><span className={styles.chip}>Collaboration preview</span></div><form onSubmit={invite}><div className={styles.twoCol}><div className={styles.field}><label htmlFor="invite-trip">Trip</label><select id="invite-trip" value={trip} onChange={(e) => setTrip(e.target.value)}><option>Japan Adventure</option><option>Bali Getaway</option><option>Vietnam Escape</option></select></div><div className={styles.field}><label htmlFor="invite-email">Email address</label><input id="invite-email" type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="traveller@example.com" required /></div></div><div className={styles.field}><label htmlFor="invite-role">Permission</label><select id="invite-role" value={role} onChange={(e) => setRole(e.target.value)}><option>Editor</option><option>Viewer</option></select></div><button className={styles.button} type="submit">＋ Prepare invitation</button>{message ? <p className={styles.notice} role="status">{message} Sending email invitations will be connected with the account backend.</p> : null}</form></section>
      <section className={styles.panel}><div className={styles.panelHeader}><div><h2>Trip collaborators</h2><p>People working on your shared journeys.</p></div><span className={styles.chip}>3 members · sample data</span></div><div className={styles.itemList}>{collaborators.map((person) => <div className={styles.listItem} key={person.initials}><span className={styles.itemIcon}>{person.initials}</span><span className={styles.itemCopy}><strong>{person.name}</strong><small>{trip}</small></span><span className={styles.itemMeta}>{person.role}</span></div>)}{invites.map((item) => <div className={styles.listItem} key={item.id}><span className={styles.itemIcon}>＋</span><span className={styles.itemCopy}><strong>{item.email}</strong><small>{item.trip} · Invitation prepared</small></span><span className={styles.itemMeta}>{item.role} · Pending</span></div>)}</div></section>
      <div className={styles.notice}>Shared editing, access control, invitation emails and real-time synchronisation are not connected yet. Current invitations are held only in this page session.</div>
    </div>
  </AccountLayout>;
}
