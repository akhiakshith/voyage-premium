"use client";

import { useEffect, useMemo, useState } from "react";
import AccountLayout from "@/components/account/AccountLayout";
import styles from "@/components/account/account.module.css";
import { authenticatedSupabase } from "@/lib/supabase/data";

type Notice={id:string;title:string;detail:string;category:"Trip"|"Planning"|"Product";created_at:string;read_at:string|null};
export default function NotificationsContent(){
  const [items,setItems]=useState<Notice[]>([]);const [filter,setFilter]=useState("All");const [loading,setLoading]=useState(true);const [error,setError]=useState("");
  useEffect(() => {
    let active = true;
    void (async () => {
      try {
        const { supabase } = await authenticatedSupabase();
        const { data, error } = await supabase.from("notifications").select("id,title,detail,category,created_at,read_at").order("created_at", { ascending: false }).limit(100);
        if (error) throw error;
        if (active) setItems((data ?? []) as Notice[]);
      } catch (e) {
        if (active) setError(e instanceof Error ? e.message : "Notifications could not be loaded.");
      } finally { if (active) setLoading(false); }
    })();
    return () => { active = false; };
  }, []);
  const visible=useMemo(()=>items.filter(item=>filter==="All"||(filter==="Unread"?!item.read_at:item.category===filter)),[items,filter]);
  const unread=items.filter(item=>!item.read_at).length;
  async function mark(ids:string[],read:boolean){try{const {supabase}=await authenticatedSupabase();const {error}=await supabase.from("notifications").update({read_at:read?new Date().toISOString():null}).in("id",ids);if(error)throw error;setItems(rows=>rows.map(row=>ids.includes(row.id)?{...row,read_at:read?new Date().toISOString():null}:row));}catch(e){setError(e instanceof Error?e.message:"Notification could not be updated.");}}
  return <AccountLayout active="notifications" title="Notifications" description="A quiet place for the updates that matter to your journeys.">
    <div className={styles.contentStack}><section className={styles.panel}><div className={styles.panelHeader}><div><h2>Journey updates</h2><p>{unread? `${unread} unread update${unread===1?"":"s"}`:"You're all caught up."}</p></div><button className={`${styles.button} ${styles.buttonSecondary}`} type="button" disabled={!unread} onClick={()=>void mark(items.filter(i=>!i.read_at).map(i=>i.id),true)}>Mark all as read</button></div>
      {error&&<p className={styles.notice} role="alert">{error}</p>}
      <div className={styles.segmented}>{["All","Unread","Trip","Planning","Product"].map(item=><button className={`${styles.segment} ${filter===item?styles.segmentActive:""}`} key={item} type="button" onClick={()=>setFilter(item)}>{item}</button>)}</div>
      {loading?<p className={styles.notice} role="status">Loading notifications…</p>:visible.length?<div className={styles.itemList}>{visible.map(item=><article className={styles.listItem} key={item.id}><span className={styles.itemIcon}>{item.category==="Trip"?"✈":item.category==="Planning"?"✧":"◈"}</span><span className={styles.itemCopy}><strong>{item.title}</strong><small>{item.detail}</small></span><span className={styles.itemMeta}>{new Date(item.created_at).toLocaleDateString()}</span><button className={`${styles.button} ${styles.buttonSecondary}`} type="button" onClick={()=>void mark([item.id],!item.read_at)}>{item.read_at?"Mark unread":"Mark read"}</button></article>)}</div>:<div className={styles.empty}><span className={styles.emptyIcon}>✓</span><h3>No notifications yet</h3><p>Updates about your saved trips will appear here.</p></div>}
    </section></div>
  </AccountLayout>;
}
