"use client";

import { useEffect, useMemo, useState, type FormEvent } from "react";
import AccountLayout from "@/components/account/AccountLayout";
import styles from "@/components/account/account.module.css";
import { authenticatedSupabase, listTrips, type StoredTrip } from "@/lib/supabase/data";
import { createTripInvitation, listTripInvitations, listTripMembers, revokeTripInvitation, type TripInvitation, type TripMember } from "@/lib/supabase/collaboration";

export default function CollaboratorsContent() {
  const [trips,setTrips]=useState<StoredTrip[]>([]);
  const [userId,setUserId]=useState("");
  const [tripId,setTripId]=useState("");
  const [members,setMembers]=useState<TripMember[]>([]);
  const [invitations,setInvitations]=useState<TripInvitation[]>([]);
  const [email,setEmail]=useState("");
  const [role,setRole]=useState<"editor"|"viewer">("editor");
  const [inviteLink,setInviteLink]=useState("");
  const [loading,setLoading]=useState(true);
  const [saving,setSaving]=useState(false);
  const [error,setError]=useState("");
  const [notice,setNotice]=useState("");

  useEffect(()=>{
    let active=true;
    void Promise.all([listTrips(),authenticatedSupabase()]).then(([rows,{user}])=>{if(!active)return;setTrips(rows);setUserId(user.id);if(rows[0])setTripId(rows[0].id);})
      .catch(e=>{if(active)setError(e instanceof Error?e.message:"Your trips could not be loaded.");})
      .finally(()=>{if(active)setLoading(false);});
    return()=>{active=false;};
  },[]);

  const selectedTrip=useMemo(()=>trips.find(trip=>trip.id===tripId),[trips,tripId]);
  const isOwner=selectedTrip?.user_id===userId;

  useEffect(()=>{
    if(!tripId)return;
    let active=true;
    void Promise.all([listTripMembers(tripId),isOwner?listTripInvitations(tripId):Promise.resolve([])]).then(([people,invites])=>{
      if(!active)return;setMembers(people);setInvitations(invites);
    }).catch(e=>{if(active)setError(e instanceof Error?e.message:"Trip sharing details could not be loaded.");});
    return()=>{active=false;};
  },[tripId,isOwner]);

  async function invite(event:FormEvent<HTMLFormElement>){
    event.preventDefault();if(!tripId||!email.trim())return;
    setSaving(true);setError("");setNotice("");setInviteLink("");
    try{
      const link=await createTripInvitation(tripId,email,role);
      setInviteLink(link);setNotice("Invitation created. Copy the private link and send it to the invited email address.");
      setEmail("");
      setInvitations(await listTripInvitations(tripId));
    }catch(e){setError(e instanceof Error?e.message:"Invitation could not be created.");}
    finally{setSaving(false);}
  }
  async function copyLink(){
    if(!inviteLink)return;
    try{await navigator.clipboard.writeText(inviteLink);setNotice("Invitation link copied. Share it only with the invited person.");}
    catch{setError("Clipboard access is unavailable. Copy the link from the field.");}
  }
  async function revoke(id:string){
    try{await revokeTripInvitation(tripId,id);setInvitations(rows=>rows.filter(row=>row.id!==id));setNotice("Invitation revoked.");}
    catch(e){setError(e instanceof Error?e.message:"Invitation could not be revoked.");}
  }

  return <AccountLayout active="collaborators" title="Shared journeys" description="Invite people to view or edit a trip with a private, email-bound link.">
    <div className={styles.contentStack}>
      <section className={styles.panel}>
        <div className={styles.panelHeader}><div><h2>Invite a traveller</h2><p>Invitations expire after seven days and can only be accepted by the matching email account.</p></div><span className={styles.chip}>Private invitation</span></div>
        {error&&<p className={styles.notice} role="alert">{error}</p>}
        {notice&&<p className={styles.notice} role="status">{notice}</p>}
        {loading?<p className={styles.small}>Loading your trips…</p>:trips.length===0?<div className={styles.empty}><h3>Create a trip first</h3><p>Save an itinerary to My Trips before inviting someone.</p></div>:!isOwner?<p className={styles.notice}>You can collaborate on this trip, but only its owner can invite additional travellers.</p>:<form onSubmit={invite}>
          <div className={styles.twoCol}>
            <div className={styles.field}><label htmlFor="invite-trip">Trip</label><select id="invite-trip" value={tripId} onChange={e=>{setTripId(e.target.value);setInviteLink("");}}>{trips.map(trip=><option key={trip.id} value={trip.id}>{trip.title} · {trip.destination}</option>)}</select></div>
            <div className={styles.field}><label htmlFor="invite-email">Invitee email</label><input id="invite-email" type="email" value={email} onChange={e=>setEmail(e.target.value)} placeholder="traveller@example.com" required/></div>
          </div>
          <div className={styles.field}><label htmlFor="invite-role">Permission</label><select id="invite-role" value={role} onChange={e=>setRole(e.target.value as "editor"|"viewer")}><option value="editor">Editor — can update the itinerary</option><option value="viewer">Viewer — read-only access</option></select></div>
          <button className={styles.button} type="submit" disabled={saving||!tripId}>{saving?"Creating invitation…":"Create private invitation"}</button>
          {inviteLink&&<div className={styles.field} style={{marginTop:16}}><label htmlFor="invite-link">Private invitation link</label><input id="invite-link" value={inviteLink} readOnly/><button className={styles.button} type="button" onClick={()=>void copyLink()}>Copy invitation link</button></div>}
        </form>}
      </section>
      {selectedTrip&&<section className={styles.panel}>
        <div className={styles.panelHeader}><div><h2>People on this trip</h2><p>{selectedTrip.title} · {members.length} accepted collaborator{members.length===1?"":"s"}</p></div></div>
        {members.length?<div className={styles.itemList}>{members.map(member=><div className={styles.listItem} key={member.id}><span className={styles.itemIcon}>{member.role==="editor"?"E":"V"}</span><span className={styles.itemCopy}><strong>{member.email}</strong><small>Joined {new Date(member.created_at).toLocaleDateString()}</small></span><span className={styles.itemMeta}>{member.role}</span></div>)}</div>:<div className={styles.empty}><h3>No collaborators yet</h3><p>Create an invitation link above to share this journey.</p></div>}
      </section>}
      {selectedTrip&&isOwner&&<section className={styles.panel}>
        <div className={styles.panelHeader}><div><h2>Invitations</h2><p>Review or revoke invitations for this trip.</p></div></div>
        {invitations.length?<div className={styles.itemList}>{invitations.map(item=><div className={styles.listItem} key={item.id}><span className={styles.itemIcon}>✉</span><span className={styles.itemCopy}><strong>{item.invited_email}</strong><small>{item.accepted_at?"Accepted":new Date(item.expires_at)<new Date()?"Expired":`Expires ${new Date(item.expires_at).toLocaleDateString()}`}</small></span><span className={styles.itemMeta}>{item.role}</span>{!item.accepted_at&&<button className={styles.buttonSecondary} type="button" onClick={()=>void revoke(item.id)}>Revoke</button>}</div>)}</div>:<p className={styles.small}>No invitations have been created for this trip.</p>}
        <p className={styles.notice}>VOYAGE creates and validates invitation links here. It does not send email automatically; share the copied link yourself. The invited person must sign in with the email address you entered.</p>
      </section>}
    </div>
  </AccountLayout>;
}
