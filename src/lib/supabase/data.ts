import { createClient } from "@/lib/supabase/client";

export async function authenticatedSupabase() {
  const supabase = createClient();
  const { data, error } = await supabase.auth.getUser();
  if (error || !data.user) throw new Error("Please sign in to access your travel data.");
  return { supabase, user: data.user };
}

export type StoredTrip = {
  id: string;
  user_id: string;
  title: string;
  destination: string;
  duration: string | null;
  travellers: number;
  budget: string | null;
  currency: string | null;
  status: "draft" | "planned" | "upcoming" | "completed" | "archived";
  start_date: string | null;
  end_date: string | null;
  itinerary: Record<string, unknown>;
  created_at: string;
  updated_at: string;
  access_role: "owner" | "editor" | "viewer";
};

export async function listTrips() {
  const { supabase, user } = await authenticatedSupabase();
  const { data, error } = await supabase.from("trips")
    .select("id,user_id,title,destination,duration,travellers,budget,currency,status,start_date,end_date,itinerary,created_at,updated_at")
    .order("updated_at", { ascending: false });
  if (error) throw new Error(error.message);
  const rows = data ?? [];
  const sharedIds = rows.filter((row) => row.user_id !== user.id).map((row) => row.id);
  const roles = new Map<string, "editor" | "viewer">();
  if (sharedIds.length) {
    const { data: memberships, error: membershipError } = await supabase.from("trip_members")
      .select("trip_id,role").eq("user_id", user.id).in("trip_id", sharedIds);
    if (membershipError) throw new Error(membershipError.message);
    for (const membership of memberships ?? []) roles.set(membership.trip_id, membership.role as "editor" | "viewer");
  }
  return rows.map((row) => ({ ...row, access_role: row.user_id === user.id ? "owner" : roles.get(row.id) ?? "viewer" })) as StoredTrip[];
}

export async function saveTrip(input: {
  title: string; destination: string; duration: string; travellers: number;
  budget?: string; currency?: string; status?: StoredTrip["status"];
  start_date?: string | null; end_date?: string | null; itinerary: Record<string, unknown>;
}) {
  const { supabase, user } = await authenticatedSupabase();
  const { data, error } = await supabase.from("trips")
    .insert({ ...input, user_id: user.id, status: input.status ?? "planned" })
    .select("id,title,destination,duration,travellers,budget,currency,status,start_date,end_date,itinerary,created_at,updated_at")
    .single();
  if (error) throw new Error(error.message);
  return data as StoredTrip;
}

export async function updateTrip(id: string, patch: Partial<Pick<StoredTrip, "status" | "title" | "destination" | "duration" | "travellers" | "budget" | "currency" | "start_date" | "end_date" | "itinerary">>) {
  const { supabase, user } = await authenticatedSupabase();
  const { data, error } = await supabase.from("trips").update(patch).eq("id", id)
    .select("id,user_id,title,destination,duration,travellers,budget,currency,status,start_date,end_date,itinerary,created_at,updated_at").single();
  if (error) throw new Error(error.message);
  return { ...data, access_role: data.user_id === user.id ? "owner" : "editor" } as StoredTrip;
}

export async function deleteTrip(id: string) {
  const { supabase } = await authenticatedSupabase();
  const { error } = await supabase.from("trips").delete().eq("id", id);
  if (error) throw new Error(error.message);
}

export async function listSavedItems() {
  const { supabase } = await authenticatedSupabase();
  const { data, error } = await supabase.from("saved_items")
    .select("id,item_type,item_key,title,subtitle,metadata,created_at")
    .order("created_at", { ascending: false });
  if (error) throw new Error(error.message);
  return data ?? [];
}

export async function removeSavedItem(id: string) {
  const { supabase } = await authenticatedSupabase();
  const { error } = await supabase.from("saved_items").delete().eq("id", id);
  if (error) throw new Error(error.message);
}

export async function loadProfile() {
  const { supabase, user } = await authenticatedSupabase();
  const { data, error } = await supabase.from("profiles")
    .select("id,full_name,home_city,preferred_language,travel_preferences")
    .eq("id", user.id).maybeSingle();
  if (error) throw new Error(error.message);
  return { profile: data, email: user.email ?? "" };
}

export async function updateProfile(input: {
  full_name: string | null; home_city: string | null;
  preferred_language: string; travel_preferences: Record<string, unknown>;
}) {
  const { supabase, user } = await authenticatedSupabase();
  const { data, error } = await supabase.from("profiles")
    .upsert({ id: user.id, ...input }, { onConflict: "id" })
    .select("id,full_name,home_city,preferred_language,travel_preferences").single();
  if (error) throw new Error(error.message);
  return data;
}

export async function saveSavedItem(input: {
  item_type: "destination" | "stay" | "plan";
  item_key: string;
  title: string;
  subtitle?: string | null;
  metadata?: Record<string, unknown>;
}) {
  const { supabase, user } = await authenticatedSupabase();
  const { data, error } = await supabase.from("saved_items")
    .upsert({ ...input, user_id: user.id, metadata: input.metadata ?? {} }, { onConflict: "user_id,item_type,item_key" })
    .select("id,item_type,item_key,title,subtitle,metadata,created_at").single();
  if (error) throw new Error(error.message);
  return data;
}
