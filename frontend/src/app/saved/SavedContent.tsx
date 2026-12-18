"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { destinationPath } from "@/lib/catalogue";
import AccountLayout from "@/components/account/AccountLayout";
import styles from "@/components/account/account.module.css";
import { listSavedItems, removeSavedItem } from "@/lib/supabase/data";

type SavedItem = {id:string;title:string;subtitle:string|null;item_type:"destination"|"stay"|"plan";item_key:string;metadata?:Record<string,unknown>};
export default function SavedContent() {
  const [items,setItems]=useState<SavedItem[]>([]); const [filter,setFilter]=useState("All");
  const [loading,setLoading]=useState(true); const [error,setError]=useState(""); const [busy,setBusy]=useState<string|null>(null);
  useEffect(() => {
    let active = true;
    void listSavedItems().then((rows) => { if (active) setItems(rows as SavedItem[]); })
      .catch((e: unknown) => { if (active) setError(e instanceof Error ? e.message : "Saved items could not be loaded."); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, []);
  const visible=useMemo(()=>filter==="All"?items:items.filter(item=>item.item_type===filter.toLowerCase()),[filter,items]);
  async function remove(id:string){setBusy(id);setError("");try{await removeSavedItem(id);setItems(rows=>rows.filter(row=>row.id!==id));}catch(e){setError(e instanceof Error?e.message:"Could not remove saved item.");}finally{setBusy(null);}}
  return <AccountLayout active="saved" title="Saved for later" description="A collection of places and ideas worth coming back to.">
    <div className={styles.contentStack}><section className={styles.panel}>
      <div className={styles.panelHeader}><div><h2>Your collection</h2><p>Your saved items sync with your signed-in account.</p></div><Link className={styles.button} href="/explore">Explore places ↗</Link></div>
      {error&&<p className={styles.notice} role="alert">{error}</p>}
      <div className={styles.segmented}>{["All","Destination","Stay","Plan"].map(item=><button key={item} type="button" className={`${styles.segment} ${filter===item?styles.segmentActive:""}`} onClick={()=>setFilter(item)}>{item==="All"?"Everything":`${item}s`}</button>)}</div>
      {loading?<p className={styles.notice} role="status">Loading your collection…</p>:visible.length?<div className={styles.threeCol} style={{marginTop:16}}>{visible.map(item=><article className={styles.destinationCard} key={item.id}><div className={styles.destinationImage} role={item.item_type==="destination"?"img":undefined} aria-label={item.title} style={{background:typeof item.metadata?.image === "string" ? `linear-gradient(180deg,transparent,rgba(0,0,0,.12)),url("${item.metadata.image}") center/cover` : "linear-gradient(135deg,#d6b7a2,#516b60)"}}/><div className={styles.destinationBody}><strong>{item.item_type==="destination"?<Link href={destinationPath(item.title)} style={{color:"inherit",textDecoration:"none"}}>{item.title}</Link>:item.title}</strong><small>{item.subtitle||item.item_key}</small><span className={styles.chip} style={{marginTop:10}}>{item.item_type}</span><button type="button" disabled={busy===item.id} onClick={()=>void remove(item.id)}>{busy===item.id?"Removing…":"Remove"}</button></div></article>)}</div>:<div className={styles.empty}><span className={styles.emptyIcon}>♡</span><h3>Nothing saved here yet</h3><p>Save destinations, stays or plans while exploring VOYAGE.</p></div>}
    </section></div>
  </AccountLayout>;
}
