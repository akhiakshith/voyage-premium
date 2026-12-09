// FILE: src/app/profile/ProfileContent.tsx

"use client";

import { useState, type FormEvent } from "react";
import Link from "next/link";
import AccountLayout from "@/components/account/AccountLayout";
import styles from "@/components/account/account.module.css";

export default function ProfileContent() {
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [home, setHome] = useState("");
  const [saved, setSaved] = useState(false);
  function submit(event: FormEvent<HTMLFormElement>) { event.preventDefault(); setSaved(true); }
  return (
    <AccountLayout active="profile" title="Your profile" description="A personal space for the way you like to travel.">
      <div className={styles.contentStack}>
        <section className={styles.panel}>
          <div className={styles.panelHeader}><div><h2>Personal details</h2><p>Keep the basics of your traveller profile up to date.</p></div><span className={styles.chip}>Profile preview</span></div>
          <form onSubmit={submit}>
            <div className={styles.twoCol}>
              <div className={styles.field}><label htmlFor="profile-name">Full name</label><input id="profile-name" value={name} onChange={(e) => { setName(e.target.value); setSaved(false); }} placeholder="Your full name" /></div>
              <div className={styles.field}><label htmlFor="profile-email">Email address</label><input id="profile-email" type="email" value={email} onChange={(e) => { setEmail(e.target.value); setSaved(false); }} placeholder="you@example.com" /></div>
              <div className={styles.field}><label htmlFor="profile-home">Home city</label><input id="profile-home" value={home} onChange={(e) => { setHome(e.target.value); setSaved(false); }} placeholder="City, country" /></div>
              <div className={styles.field}><label htmlFor="profile-language">Preferred language</label><select id="profile-language"><option>English</option><option>Hindi</option><option>Telugu</option></select></div>
            </div>
            <div style={{display:"flex",alignItems:"center",gap:12,flexWrap:"wrap"}}><button className={styles.button} type="submit">Save profile</button>{saved ? <span className={styles.small} role="status">Saved in this preview session.</span> : null}</div>
          </form>
        </section>
        <div className={styles.stats}>
          <div className={styles.stat}><strong>—</strong><span>Trips created</span></div><div className={styles.stat}><strong>—</strong><span>Saved places</span></div><div className={styles.stat}><strong>—</strong><span>Countries explored</span></div>
        </div>
        <section className={styles.panel}><div className={styles.panelHeader}><div><h2>Travel preferences</h2><p>Help VOYAGE tailor suggestions to your style.</p></div><Link className={styles.button} href="/onboarding">Set preferences ↗</Link></div><div className={styles.chipRow}><span className={styles.chip}>Your travel pace</span><span className={styles.chip}>Preferred climate</span><span className={styles.chip}>Accommodation style</span><span className={styles.chip}>Typical budget</span></div></section>
        <div className={styles.notice}><strong>Account connection:</strong> profile changes currently stay in this browser session. Secure sign-in and cross-device profile storage will be connected with the authentication and database layer.</div>
      </div>
    </AccountLayout>
  );
}
