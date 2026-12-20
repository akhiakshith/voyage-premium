"use client";

import { useMemo, useSyncExternalStore } from "react";
import { foldersSnapshot, onFoldersChanged, updateFolders } from "@/lib/plan/folderStore";
import { MAX_PLACES, parseFolderState, removePlace, savePlace } from "@/lib/plan/folders";
import styles from "./destination.module.css";

/** Keeps this destination in the visitor's folders on this device. No sign-in; separate from the account "Saved" page. */
export default function SavePlaceButton({ slug, name, country }: { slug: string; name: string; country: string }) {
  const raw = useSyncExternalStore(onFoldersChanged, foldersSnapshot, () => "");
  const state = useMemo(() => parseFolderState(raw), [raw]);
  const saved = state.places.some((place) => place.slug === slug);
  const full = !saved && state.places.length >= MAX_PLACES;

  return (
    <button
      type="button"
      className={styles.secondary}
      disabled={full}
      aria-pressed={saved}
      onClick={() => updateFolders((current) => (saved ? removePlace(current, slug) : savePlace(current, { slug, name, country })))}
    >
      {saved ? "✓ In your folders · Remove" : full ? "Folders are full" : "＋ Add to my folders"}
    </button>
  );
}
