import { authenticatedSupabase } from "@/lib/supabase/data";

export type TripMember = { id: string; trip_id: string; user_id: string; email: string; role: "editor" | "viewer"; created_at: string };
export type TripInvitation = { id: string; trip_id: string; invited_email: string; role: "editor" | "viewer"; expires_at: string; accepted_at: string | null; created_at: string };

async function hashToken(token: string) {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(token));
  return Array.from(new Uint8Array(digest)).map((byte) => byte.toString(16).padStart(2, "0")).join("");
}

export async function createTripInvitation(tripId: string, email: string, role: "editor" | "viewer") {
  const { supabase, user } = await authenticatedSupabase();
  const token = crypto.randomUUID() + crypto.randomUUID();
  const tokenHash = await hashToken(token);
  const { error } = await supabase.from("trip_invitations").insert({
    trip_id: tripId, invited_email: email.trim().toLowerCase(), role,
    token_hash: tokenHash, invited_by: user.id,
  });
  if (error) throw new Error(error.message);
  return `${window.location.origin}/collaborators/accept?token=${encodeURIComponent(token)}`;
}

export async function listTripMembers(tripId: string) {
  const { supabase } = await authenticatedSupabase();
  const { data, error } = await supabase.from("trip_members")
    .select("id,trip_id,user_id,email,role,created_at").eq("trip_id", tripId).order("created_at");
  if (error) throw new Error(error.message);
  return (data ?? []) as TripMember[];
}

export async function listTripInvitations(tripId: string) {
  const { supabase } = await authenticatedSupabase();
  const { data, error } = await supabase.from("trip_invitations")
    .select("id,trip_id,invited_email,role,expires_at,accepted_at,created_at").eq("trip_id", tripId).order("created_at", { ascending: false });
  if (error) throw new Error(error.message);
  return (data ?? []) as TripInvitation[];
}

export async function revokeTripInvitation(id: string) {
  const { supabase } = await authenticatedSupabase();
  const { error } = await supabase.from("trip_invitations").delete().eq("id", id);
  if (error) throw new Error(error.message);
}
