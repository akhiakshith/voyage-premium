"use client";

import { useEffect, useMemo, useRef, useState, type ChangeEvent } from "react";
import AccountLayout from "@/components/account/AccountLayout";
import styles from "@/components/account/account.module.css";
import { authenticatedSupabase } from "@/lib/supabase/data";

type Doc={id:string;file_name:string;object_path:string;mime_type:string|null;size_bytes:number;created_at:string};
const MAX_BYTES=15*1024*1024;
const ALLOWED=["application/pdf","image/jpeg","image/png","image/webp","text/plain"];
const filters=["All","PDF","Image","Other"];
export default function WalletContent(){
  const [docs,setDocs]=useState<Doc[]>([]);const [filter,setFilter]=useState("All");const [loading,setLoading]=useState(true);const [uploading,setUploading]=useState(false);const [error,setError]=useState("");const [notice,setNotice]=useState("");
  const inputRef=useRef<HTMLInputElement>(null);
  async function refresh() {
    try {
      const { supabase } = await authenticatedSupabase();
      const { data, error } = await supabase.from("travel_documents").select("id,file_name,object_path,mime_type,size_bytes,created_at").order("created_at", { ascending: false });
      if (error) throw error;
      setDocs((data ?? []) as Doc[]);
    } catch (e) { setError(e instanceof Error ? e.message : "Travel documents could not be loaded."); }
  }
  useEffect(() => {
    let active = true;
    void (async () => {
      try {
        const { supabase } = await authenticatedSupabase();
        const { data, error } = await supabase.from("travel_documents").select("id,file_name,object_path,mime_type,size_bytes,created_at").order("created_at", { ascending: false });
        if (error) throw error;
        if (active) setDocs((data ?? []) as Doc[]);
      } catch (e) { if (active) setError(e instanceof Error ? e.message : "Travel documents could not be loaded."); }
      finally { if (active) setLoading(false); }
    })();
    return () => { active = false; };
  }, []);
  const visible=useMemo(()=>docs.filter(doc=>filter==="All"||(filter==="PDF"?doc.mime_type==="application/pdf":filter==="Image"?doc.mime_type?.startsWith("image/"):!["application/pdf"].includes(doc.mime_type??"")&&!doc.mime_type?.startsWith("image/"))),[docs,filter]);
  async function addFiles(event:ChangeEvent<HTMLInputElement>){const selected=Array.from(event.target.files??[]);event.target.value="";if(!selected.length)return;setError("");setNotice("");for(const file of selected){if(file.size>MAX_BYTES){setError(`${file.name} exceeds the 15 MB file limit.`);return;}if(!ALLOWED.includes(file.type)){setError(`${file.name} has an unsupported file type.`);return;}}
    setUploading(true);try{const {supabase,user}=await authenticatedSupabase();for(const file of selected){const safeName=file.name.replace(/[^a-zA-Z0-9._-]/g,"_");const path=`${user.id}/${crypto.randomUUID()}-${safeName}`;const upload=await supabase.storage.from("travel-documents").upload(path,file,{contentType:file.type,upsert:false});if(upload.error)throw upload.error;const saved=await supabase.from("travel_documents").insert({user_id:user.id,file_name:file.name,object_path:path,mime_type:file.type,size_bytes:file.size});if(saved.error){await supabase.storage.from("travel-documents").remove([path]);throw saved.error;}}setNotice(`${selected.length} document${selected.length===1?"":"s"} uploaded securely.`);await refresh();}catch(e){setError(e instanceof Error?e.message:"Upload failed. Please try again.");}finally{setUploading(false);}}
  async function openDoc(doc:Doc){try{const {supabase}=await authenticatedSupabase();const {data,error}=await supabase.storage.from("travel-documents").createSignedUrl(doc.object_path,60);if(error)throw error;window.open(data.signedUrl,"_blank","noopener,noreferrer");}catch(e){setError(e instanceof Error?e.message:"Could not open document.");}}
  async function removeDoc(doc:Doc){if(!window.confirm(`Delete ${doc.file_name}?`))return;setError("");try{const {supabase}=await authenticatedSupabase();const storage=await supabase.storage.from("travel-documents").remove([doc.object_path]);if(storage.error)throw storage.error;const row=await supabase.from("travel_documents").delete().eq("id",doc.id);if(row.error)throw row.error;setDocs(rows=>rows.filter(row=>row.id!==doc.id));}catch(e){setError(e instanceof Error?e.message:"Could not delete document.");}}
  const size=(bytes:number)=>(bytes/1024/1024).toFixed(bytes<1024*1024?2:1)+" MB";
  return <AccountLayout active="wallet" title="Travel wallet" description="Keep the essentials of your journeys close at hand.">
    <div className={styles.contentStack}><section className={styles.panel}><div className={styles.panelHeader}><div><h2>Your travel documents</h2><p>Private files stored in your account. Maximum 15 MB per file.</p></div><button className={styles.button} type="button" disabled={uploading} onClick={()=>inputRef.current?.click()}>{uploading?"Uploading…":"＋ Add documents"}</button></div><input ref={inputRef} type="file" multiple hidden accept=".pdf,.jpg,.jpeg,.png,.webp,.txt" onChange={addFiles}/><div className={styles.stats}><div className={styles.stat}><strong>{docs.length}</strong><span>Documents</span></div><div className={styles.stat}><strong>{docs.filter(d=>d.mime_type==="application/pdf").length}</strong><span>PDF files</span></div><div className={styles.stat}><strong>{(docs.reduce((sum,d)=>sum+d.size_bytes,0)/1024/1024).toFixed(1)} MB</strong><span>Storage used</span></div></div>{error&&<p className={styles.notice} role="alert">{error}</p>}{notice&&<p className={styles.notice} role="status">{notice}</p>}</section>
      <section className={styles.panel}><div className={styles.panelHeader}><div><h2>Documents</h2><p>Only you can access files in your private wallet.</p></div><div className={styles.segmented}>{filters.map(item=><button type="button" key={item} className={`${styles.segment} ${filter===item?styles.segmentActive:""}`} onClick={()=>setFilter(item)}>{item}</button>)}</div></div>{loading?<p className={styles.notice}>Loading documents…</p>:visible.length?<div className={styles.itemList}>{visible.map(doc=><div className={styles.listItem} key={doc.id}><span className={styles.itemIcon}>▤</span><span className={styles.itemCopy}><strong>{doc.file_name}</strong><small>{size(doc.size_bytes)} · {new Date(doc.created_at).toLocaleDateString()}</small></span><button type="button" className={styles.button} onClick={()=>void openDoc(doc)}>Open</button><button type="button" className={styles.buttonSecondary} onClick={()=>void removeDoc(doc)}>Delete</button></div>)}</div>:<div className={styles.empty}><h3>Your wallet is ready</h3><p>Upload tickets, confirmations and travel documents to keep them together.</p></div>}</section></div>
  </AccountLayout>;
}
