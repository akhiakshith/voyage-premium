import { apiJson, apiRequest } from "@/lib/api";

export type TripMember = { id: string; trip_id: string; user_id: string; email: string; role: "editor" | "viewer"; created_at: string };
export type TripInvitation = { id: string; trip_id: string; invited_email: string; role: "editor" | "viewer"; expires_at: string; accepted_at: string | null; created_at: string };

export async function createTripInvitation(tripId: string, email: string, role: "editor" | "viewer") {
  const result = await apiRequest<{ token: string }>(
    `/trips/${encodeURIComponent(tripId)}/invitations`,
    apiJson("POST", { email: email.trim().toLowerCase(), role }),
  );
  return `${window.location.origin}/collaborators/accept?token=${encodeURIComponent(result.token)}`;
}

export async function listTripMembers(tripId: string) {
  const result = await apiRequest<{ members: TripMember[] }>(`/trips/${encodeURIComponent(tripId)}/members`);
  return result.members;
}

export async function listTripInvitations(tripId: string) {
  const result = await apiRequest<{ invitations: TripInvitation[] }>(`/trips/${encodeURIComponent(tripId)}/invitations`);
  return result.invitations;
}

export async function revokeTripInvitation(tripId: string, id: string) {
  await apiRequest<void>(
    `/trips/${encodeURIComponent(tripId)}/invitations/${encodeURIComponent(id)}`,
    { method: "DELETE" },
  );
}

export async function acceptTripInvitation(token: string) {
  const result = await apiRequest<{ trip_id: string }>("/trips/invitations/accept", apiJson("POST", { token }));
  return result.trip_id;
}
