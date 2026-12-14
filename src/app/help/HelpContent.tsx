// FILE: src/app/help/HelpContent.tsx

"use client";

import { useState, type FormEvent } from "react";
import AccountLayout from "@/components/account/AccountLayout";
import styles from "@/components/account/account.module.css";
import { authenticatedSupabase } from "@/lib/supabase/data";
const faqs = [
  ["How do I start a new trip?", "Open Plan, choose Create Trip and begin with a destination, travel dates and traveller count. You can refine the itinerary and estimated budget as you go."],
  ["Can I change a saved destination?", "Open Saved Places to review your collection. The current interface uses sample data; account-backed saving will be connected in a later integration pass."],
  ["Are map routes live navigation?", "The Maps prototype uses geographic map tiles and sample route data. It is not live traffic, turn-by-turn navigation or flight tracking."],
  ["Can I invite friends to a trip?", "The Shared Journeys screen lets you prepare an invitation and choose a role. Sending invitations and synchronising edits require the collaboration backend."],
  ["Where can I find booking documents?", "The Travel Wallet provides a place for flight, stay and document records. Secure persistent uploads are not connected in this prototype."],
];
export default function HelpContent() {
  const [query, setQuery] = useState("");
  const [email, setEmail] = useState("");
  const [message, setMessage] = useState("");
  const [sent, setSent] = useState(false);
  const [sending, setSending] = useState(false);
  const [ticketId, setTicketId] = useState("");
  const filtered = faqs.filter(([q, a]) => `${q} ${a}`.toLowerCase().includes(query.toLowerCase()));
  async function submit(event: FormEvent<HTMLFormElement>) { event.preventDefault(); setSending(true); setSent(false); setTicketId(""); try { const {supabase,user}=await authenticatedSupabase(); const {data,error}=await supabase.from("support_requests").insert({user_id:user.id,email:email.trim(),message:message.trim()}).select("id").single(); if(error)throw error; setTicketId(data.id); setSent(true); setMessage(""); } catch(error) { setQuery(query); setMessage(message); window.alert(error instanceof Error ? error.message : "Your support request could not be submitted."); } finally { setSending(false); } }
  return <AccountLayout active="help" title="How can we help?" description="A little guidance for smoother journeys with VOYAGE.">
    <div className={styles.contentStack}>
      <section className={styles.panel}><div className={styles.panelHeader}><div><h2>Frequently asked questions</h2><p>Search the essentials or open a topic below.</p></div></div><div className={styles.field}><label htmlFor="faq-search">Search help articles</label><input id="faq-search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Try maps, bookings, trips or saved places…"/></div><div className={styles.faq}>{filtered.map(([question, answer]) => <details key={question}><summary>{question}</summary><p>{answer}</p></details>)}</div>{filtered.length === 0 ? <div className={styles.empty}><h3>No matching article</h3><p>Try a different search phrase or send us a message.</p></div> : null}</section>
      <section className={styles.panel}><div className={styles.panelHeader}><div><h2>Contact support</h2><p>Describe the issue and the page where you encountered it.</p></div><span className={styles.chip}>Support request</span></div><form onSubmit={submit}><div className={styles.field}><label htmlFor="support-email">Your email</label><input id="support-email" type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="you@example.com" required/></div><div className={styles.field}><label htmlFor="support-message">How can we help?</label><textarea id="support-message" value={message} onChange={(e) => setMessage(e.target.value)} placeholder="Tell us what happened…" required/></div><button className={styles.button} type="submit">Send support request</button>{sent ? <p className={styles.notice} role="status">Your request is captured in this preview. A real support ticket and email workflow will be connected later.</p> : null}</form></section>
    </div>
  </AccountLayout>;
}
