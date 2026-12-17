import { createClient } from "@/lib/supabase/client";
import { apiJson, apiRequest, publicRequest } from "@/lib/api";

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
  const result = await apiRequest<{ trips: StoredTrip[] }>("/trips");
  return result.trips;
}

export async function getTrip(id: string) {
  const result = await apiRequest<{ trip: StoredTrip }>(`/trips/${encodeURIComponent(id)}`);
  return result.trip;
}

export async function saveTrip(input: {
  title: string; destination: string; duration: string; travellers: number;
  budget?: string; currency?: string; status?: StoredTrip["status"];
  start_date?: string | null; end_date?: string | null; itinerary: Record<string, unknown>;
}) {
  const result = await apiRequest<{ trip: StoredTrip }>("/trips", apiJson("POST", input));
  return result.trip;
}

export async function updateTrip(id: string, patch: Partial<Pick<StoredTrip,
  "status" | "title" | "destination" | "duration" | "travellers" | "budget" |
  "currency" | "start_date" | "end_date" | "itinerary">>) {
  const result = await apiRequest<{ trip: StoredTrip }>(`/trips/${encodeURIComponent(id)}`, apiJson("PATCH", patch));
  return result.trip;
}

export async function deleteTrip(id: string) {
  await apiRequest<void>(`/trips/${encodeURIComponent(id)}`, { method: "DELETE" });
}

export async function listSavedItems() {
  const result = await apiRequest<{ items: Array<{
    id: string; item_type: "destination" | "stay" | "plan"; item_key: string;
    title: string; subtitle: string | null; metadata: Record<string, unknown>; created_at: string;
  }> }>("/saved-items");
  return result.items;
}

export async function removeSavedItem(id: string) {
  await apiRequest<void>(`/saved-items/${encodeURIComponent(id)}`, { method: "DELETE" });
}

export async function loadProfile() {
  const [{ profile }, { data, error }] = await Promise.all([
    apiRequest<{ profile: {
      id: string; full_name: string | null; home_city: string | null;
      preferred_language: string | null; travel_preferences: Record<string, unknown>;
    } | null }>("/profile"),
    createClient().auth.getUser(),
  ]);
  if (error || !data.user) throw new Error("Please sign in to access your profile.");
  return { profile, email: data.user.email ?? "" };
}

export async function updateProfile(input: {
  full_name: string | null; home_city: string | null;
  preferred_language: string; travel_preferences: Record<string, unknown>;
}) {
  const result = await apiRequest<{ profile: {
    id: string; full_name: string | null; home_city: string | null;
    preferred_language: string; travel_preferences: Record<string, unknown>;
  } }>("/profile", apiJson("PATCH", input));
  return result.profile;
}

export async function saveSavedItem(input: {
  item_type: "destination" | "stay" | "plan";
  item_key: string; title: string; subtitle?: string | null;
  metadata?: Record<string, unknown>;
}) {
  const result = await apiRequest<{ item: {
    id: string; item_type: string; item_key: string; title: string;
    subtitle: string | null; metadata: Record<string, unknown>; created_at: string;
  } }>("/saved-items", apiJson("POST", input));
  return result.item;
}

// ---- Share links -------------------------------------------------------------

export type TripShare = { shareToken: string | null; sharedAt: string | null };

export async function getTripShare(id: string) {
  return apiRequest<TripShare>(`/trips/${encodeURIComponent(id)}/share`);
}

export async function createTripShare(id: string) {
  return apiRequest<TripShare>(`/trips/${encodeURIComponent(id)}/share`, { method: "POST" });
}

export async function stopTripShare(id: string) {
  await apiRequest<void>(`/trips/${encodeURIComponent(id)}/share`, { method: "DELETE" });
}

export type SharedTrip = {
  title: string; destination: string; duration: string | null; travellers: number;
  budget: string | null; currency: string | null; start_date: string | null; end_date: string | null;
  shared_at: string | null; itinerary: Record<string, unknown>;
};

/** Public: anyone with the link can read a shared trip, signed in or not. */
export async function getSharedTrip(token: string) {
  const result = await publicRequest<{ trip: SharedTrip }>(`/shared/${encodeURIComponent(token)}`);
  return result.trip;
}
