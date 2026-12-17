import fs from "node:fs";
import { SERVICE_ROLE_KEY, TRIPS_FILE, USERS_FILE } from "./config";
import { adminDeleteUser, adminFindUsers, passwordToken, readState, trackedTrips, voyageApi } from "./supabase";

export default async function globalTeardown() {
  if (!fs.existsSync(USERS_FILE)) return;
  const state = readState();

  // Trips a test created but didn't get to delete (a failed test, for example).
  for (const { ownerEmail, tripId } of trackedTrips()) {
    const owner = state.users.find((u) => u.email === ownerEmail);
    if (!owner) continue;
    try {
      const token = await passwordToken(owner);
      await voyageApi(token, "DELETE", `/trips/${tripId}`);
    } catch {
      // The user may already be gone; deleting the user below removes the trip too.
    }
  }

  if (state.createdUsers && SERVICE_ROLE_KEY) {
    for (const user of state.users) if (user.id) await adminDeleteUser(user.id);
    for (const user of await adminFindUsers("voyage-e2e-signup-")) await adminDeleteUser(user.id);
  }
  fs.rmSync(TRIPS_FILE, { force: true });
  fs.rmSync(USERS_FILE, { force: true });
}
