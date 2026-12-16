// FILE: src/app/onboarding/OnboardingExperience.tsx

"use client";

import { useState } from "react";
import { authenticatedSupabase } from "@/lib/supabase/data";
import Link from "next/link";
import { useRouter } from "next/navigation";
import styles from "./onboarding.module.css";

const steps = [
  { eyebrow: "01 · YOUR TRAVEL STYLE", title: "What kind of journeys do you love?", intro: "Choose the experiences you'd like VOYAGE to prioritise.", options: ["Culture & heritage", "Nature & wildlife", "Coastal escapes", "Food & local life", "Adventure", "Slow & wellness"] },
  { eyebrow: "02 · YOUR COMFORT ZONE", title: "What feels right for your budget?", intro: "This helps us shape realistic suggestions. You can change it for every trip.", options: ["Under ₹50,000", "₹50,000 – ₹1 lakh", "₹1 – 2 lakh", "₹2 – 5 lakh", "₹5 lakh+", "Flexible"] },
  { eyebrow: "03 · YOUR PACE", title: "How do you like to explore?", intro: "Your pace helps determine how much we fit into each day.", options: ["Slow and unhurried", "A balanced mix", "See as much as possible", "Spontaneous and flexible"] },
  { eyebrow: "04 · YOUR COMPANY", title: "Who do you usually travel with?", intro: "We'll use this as a starting point, never a restriction.", options: ["Solo", "Partner", "Friends", "Family", "Groups", "It depends on the trip"] },
];
export default function OnboardingExperience() {
  const router = useRouter();
  const [step, setStep] = useState(0);
  const [answers, setAnswers] = useState<string[][]>([[], [], [], []]);
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState("");
  const current = steps[step];
  function toggle(option: string) { setAnswers((old) => old.map((list, index) => index === step ? list.includes(option) ? list.filter((item) => item !== option) : [...list, option] : list)); }
  async function finish() { const preferences = { style: answers[0], budget: answers[1], pace: answers[2], company: answers[3] }; setSaving(true); setFeedback(""); try { localStorage.setItem("voyage-onboarding-preferences", JSON.stringify(preferences)); } catch {} try { const { supabase, user } = await authenticatedSupabase(); const { error } = await supabase.from("profiles").upsert({ id: user.id, travel_preferences: preferences }, { onConflict: "id" }); if (error) throw error; router.push("/"); } catch (error) { const message = error instanceof Error ? error.message : "Your preferences could not be saved."; if (message.includes("Please sign in")) { setFeedback("Your preferences are saved on this device. Sign in later to sync them across devices."); router.push("/"); } else { setFeedback(message); } } finally { setSaving(false); } }
  return <main className={styles.page}>
    <aside className={styles.story}><Link href="/" className={styles.brand} style={{color:"inherit",textDecoration:"none"}}>VOYAGE</Link><div className={styles.storyCopy}><span>TRAVEL, THOUGHTFULLY PLANNED</span><h1>A little more you in every journey.</h1><p>Tell us what makes a trip feel special. We’ll use your choices to personalise your planning space.</p></div><span className={styles.storyFoot}>YOUR JOURNEY · YOUR PACE · YOUR VOYAGE</span></aside>
    <section className={styles.formSide}><div className={styles.formWrap}><div className={styles.topline}><span className={styles.stepLabel}>GETTING TO KNOW YOU</span><Link href="/">Skip for now ↗</Link></div><div className={styles.progress}>{steps.map((_, index) => <span key={index} className={index <= step ? styles.done : ""}/>)}</div><span className={styles.stepLabel}>{current.eyebrow}</span><h2>{current.title}</h2><p className={styles.intro}>{current.intro}</p><div className={styles.options}>{current.options.map((option) => <button type="button" key={option} onClick={() => toggle(option)} className={`${styles.option} ${answers[step].includes(option) ? styles.optionActive : ""}`} aria-pressed={answers[step].includes(option)}><span className={styles.optionMark}>{answers[step].includes(option) ? "✓" : "＋"}</span><strong>{option}</strong></button>)}</div><div className={styles.actions}><button className={styles.button} type="button" onClick={() => setStep((value) => Math.max(0, value - 1))} disabled={step === 0}>Back</button>{step < steps.length - 1 ? <button className={`${styles.button} ${styles.primary}`} type="button" onClick={() => setStep((value) => value + 1)}>Continue →</button> : <button className={`${styles.button} ${styles.primary}`} type="button" onClick={()=>void finish()} disabled={saving}>{saving?"Saving…":"Finish setup →"}</button>}</div><p className={styles.note}>{feedback || "Your choices are saved to your VOYAGE account when you are signed in."}</p></div></section>
  </main>;
}
