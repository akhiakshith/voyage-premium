import { useSyncExternalStore } from "react";

// The city the traveller starts from, remembered on this device after they save it in their
// profile. Used to prefill "from" fields. It is a convenience, never required.
const KEY = "voyage-home-city";

export function getHomeCity(): string {
  try {
    return (window.localStorage.getItem(KEY) ?? "").slice(0, 80);
  } catch {
    return "";
  }
}

export function setHomeCity(city: string | null | undefined) {
  try {
    const value = (city ?? "").trim().slice(0, 80);
    if (value) window.localStorage.setItem(KEY, value);
    else window.localStorage.removeItem(KEY);
  } catch {
    /* storage can be blocked; the feature just stays off */
  }
}

function subscribe(callback: () => void) {
  window.addEventListener("storage", callback);
  return () => window.removeEventListener("storage", callback);
}

/** The saved home city, "" on the server and before it is known. Safe to render during hydration. */
export function useHomeCity(): string {
  return useSyncExternalStore(subscribe, getHomeCity, () => "");
}
