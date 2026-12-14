"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import AppShell from "@/components/layout/AppShell";
import { createClient } from "@/lib/supabase/client";

export default function AcceptInvitation({token}:{token:string}) {
  const router=useRouter();
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState("");
  const [accepted,setAccepted]=useState(false);
  async function accept(){
    if(!token){setError("This invitation link is incomplete.");return;}
    setBusy(true);setError("");
    try{
      const supabase=createClient();
      const {data:{user},error:authError}=await supabase.auth.getUser();
      if(authError||!user){throw new Error("Please sign in with the email address that received this invitation, then reopen this link.");}
      const {data,error:rpcError}=await supabase.rpc("accept_trip_invitation",{p_token:token});
      if(rpcError)throw rpcError;
      setAccepted(true);
      window.setTimeout(()=>router.push("/trips"),900);
    }catch(e){setError(e instanceof Error?e.message:"The invitation could not be accepted.");}
    finally{setBusy(false);}
  }
  return <AppShell><main style={{maxWidth:680,margin:"8vh auto",padding:24}}><section style={{padding:32,border:"1px solid var(--voyage-border,#e5ddd1)",borderRadius:24,background:"var(--voyage-surface,#fffdfa)"}}>
    <p style={{letterSpacing:".14em",fontSize:12}}>VOYAGE · SHARED JOURNEY</p>
    <h1 style={{fontSize:32,margin:"12px 0"}}>You’re invited to a trip.</h1>
    <p>Accept this private invitation to join a VOYAGE itinerary. You must be signed in with the email address the trip owner invited.</p>
    {error&&<p role="alert" style={{marginTop:18}}>{error}</p>}
    {accepted?<p role="status" style={{marginTop:18}}>Invitation accepted. Opening your trips…</p>:<button type="button" onClick={()=>void accept()} disabled={busy||!token} style={{marginTop:22,padding:"12px 20px",borderRadius:999,background:"#092D29",color:"#fff"}}>{busy?"Accepting…":"Accept invitation"}</button>}
    <p style={{marginTop:18}}><Link href="/trips">Back to My Trips ↗</Link></p>
  </section></main></AppShell>;
}
