"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import styles from "@/components/account/account.module.css";

export default function SignOutButton() {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  async function signOut() {
    if (busy) return;
    setBusy(true); setError("");
    try {
      const { error } = await createClient().auth.signOut();
      if (error) throw error;
      router.replace("/");
      router.refresh();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not sign out. Please try again.");
      setBusy(false);
    }
  }
  return <div style={{padding:"0 16px"}}><button type="button" className={styles.accountNavLink} onClick={() => void signOut()} disabled={busy} style={{width:"100%",textAlign:"left",border:0,background:"transparent",cursor:"pointer"}}>{busy ? "Signing out…" : "↗ Sign out"}</button>{error ? <p role="alert">{error}</p> : null}</div>;
}
