"use client";

import { useEffect, useState, type FormEvent } from "react";
import Link from "next/link";
import AccountLayout from "@/components/account/AccountLayout";
import styles from "@/components/account/account.module.css";
import { loadProfile, updateProfile } from "@/lib/supabase/data";
import { setHomeCity } from "@/lib/homeCity";

export default function ProfileContent() {
  const [name,setName]=useState(""); const [email,setEmail]=useState(""); const [home,setHome]=useState("");
  const [language,setLanguage]=useState("English"); const [preferences,setPreferences]=useState<Record<string,unknown>>({});
  const [loading,setLoading]=useState(true); const [saving,setSaving]=useState(false); const [error,setError]=useState(""); const [notice,setNotice]=useState("");
  useEffect(()=>{ let active=true; void loadProfile().then(({profile,email})=>{if(!active)return;setEmail(email);setName(profile?.full_name??"");setHome(profile?.home_city??"");setHomeCity(profile?.home_city);setLanguage(profile?.preferred_language??"English");setPreferences((profile?.travel_preferences??{}) as Record<string,unknown>);}).catch(e=>{if(active)setError(e instanceof Error?e.message:"Could not load your profile.");}).finally(()=>{if(active)setLoading(false);}); return ()=>{active=false;};},[]);
  async function submit(event:FormEvent<HTMLFormElement>){event.preventDefault();setSaving(true);setError("");setNotice("");try{await updateProfile({full_name:name.trim()||null,home_city:home.trim()||null,preferred_language:language,travel_preferences:preferences});setHomeCity(home);setNotice("Your profile has been saved to your account.");}catch(e){setError(e instanceof Error?e.message:"Your profile could not be saved.");}finally{setSaving(false);}}
  return <AccountLayout active="profile" title="Your profile" description="A personal space for the way you like to travel.">
    <div className={styles.contentStack}>
      <section className={styles.panel}><div className={styles.panelHeader}><div><h2>Personal details</h2><p>These details are stored securely in your VOYAGE profile.</p></div><span className={styles.chip}>{loading?"Loading":"Account profile"}</span></div>
        {error&&<p className={styles.notice} role="alert">{error}</p>}
        <form onSubmit={submit}><div className={styles.twoCol}>
          <div className={styles.field}><label htmlFor="profile-name">Full name</label><input id="profile-name" value={name} onChange={e=>setName(e.target.value)} placeholder="Your full name" disabled={loading}/></div>
          <div className={styles.field}><label htmlFor="profile-email">Email address</label><input id="profile-email" type="email" value={email} readOnly disabled/></div>
          <div className={styles.field}><label htmlFor="profile-home">Home city</label><input id="profile-home" value={home} onChange={e=>setHome(e.target.value)} placeholder="City, country" disabled={loading}/></div>
          <div className={styles.field}><label htmlFor="profile-language">Preferred language</label><select id="profile-language" value={language} onChange={e=>setLanguage(e.target.value)} disabled={loading}><option>English</option><option>Hindi</option><option>Telugu</option></select></div>
        </div><div style={{display:"flex",alignItems:"center",gap:12,flexWrap:"wrap"}}><button className={styles.button} type="submit" disabled={loading||saving}>{saving?"Saving…":"Save profile"}</button>{notice&&<span className={styles.small} role="status">{notice}</span>}</div></form>
      </section>
      <section className={styles.panel}><div className={styles.panelHeader}><div><h2>Travel preferences</h2><p>Choose your preferences to help shape future recommendations.</p></div><Link className={styles.button} href="/onboarding">Open onboarding ↗</Link></div><p className={styles.small}>{Object.keys(preferences).length? "Your saved travel preferences are attached to your profile.": "Complete onboarding to add travel preferences to your account."}</p></section>
    </div>
  </AccountLayout>;
}
