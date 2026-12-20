"use client";

import { useMemo, useState, useSyncExternalStore } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { foldersSnapshot, newFolderId, onFoldersChanged, updateFolders } from "@/lib/plan/folderStore";
import { MAX_FOLDERS, MAX_NAME, addFolder, deleteFolder, movePlace, movePlan, parseFolderState, removePlace, renameFolder, type Folder } from "@/lib/plan/folders";
import { onPlansChanged, parsePlans, plansSnapshot, setActivePlanId, type SavedPlan } from "@/lib/plan/store";
import styles from "./folderPanel.module.css";

type Item =
  | { kind: "plan"; key: string; label: string; meta: string; folderId: string | null; plan: SavedPlan }
  | { kind: "place"; key: string; label: string; meta: string; folderId: string | null; slug: string };

/** Folders for plans and saved places, kept on this device. Sits at the bottom of a side panel. */
export default function FolderPanel() {
  const router = useRouter();
  const foldersRaw = useSyncExternalStore(onFoldersChanged, foldersSnapshot, () => "");
  const plansRaw = useSyncExternalStore(onPlansChanged, plansSnapshot, () => "[]");
  const state = useMemo(() => parseFolderState(foldersRaw), [foldersRaw]);
  const plans = useMemo(() => parsePlans(plansRaw), [plansRaw]);
  const [adding, setAdding] = useState(false);
  const [name, setName] = useState("");
  const [renaming, setRenaming] = useState<string | null>(null);
  const [renameValue, setRenameValue] = useState("");
  const [confirmDelete, setConfirmDelete] = useState<string | null>(null);

  const items: Item[] = [
    ...plans.map((plan): Item => ({
      kind: "plan", key: `plan:${plan.id}`, label: plan.trip.title, plan,
      meta: `${plan.trip.dailyItinerary.length} ${plan.trip.dailyItinerary.length === 1 ? "day" : "days"}`,
      folderId: state.planFolder[plan.id] ?? null,
    })),
    ...state.places.map((place): Item => ({
      kind: "place", key: `place:${place.slug}`, label: place.name, slug: place.slug,
      meta: place.country || "Place", folderId: place.folderId,
    })),
  ];

  function createFolder() {
    updateFolders((current) => addFolder(current, newFolderId(), name));
    // Close the form either way; a duplicate name is simply ignored.
    setName("");
    setAdding(false);
  }

  function submitRename(folder: Folder) {
    updateFolders((current) => renameFolder(current, folder.id, renameValue));
    setRenaming(null);
  }

  function move(item: Item, folderId: string) {
    const target = folderId || null;
    if (item.kind === "plan") updateFolders((current) => movePlan(current, item.plan.id, target));
    else updateFolders((current) => movePlace(current, item.slug, target));
  }

  function openPlan(plan: SavedPlan) {
    setActivePlanId(plan.id);
    router.push("/plan");
  }

  function row(item: Item) {
    return (
      <li key={item.key} className={styles.row}>
        {item.kind === "plan" ? (
          <button type="button" className={styles.rowMain} onClick={() => openPlan(item.plan)}>
            <strong>{item.label}</strong>
            <small>Plan · {item.meta}</small>
          </button>
        ) : (
          <Link className={styles.rowMain} href={`/explore/${item.slug}`}>
            <strong>{item.label}</strong>
            <small>Place · {item.meta}</small>
          </Link>
        )}
        <select
          className={styles.move}
          value={item.folderId ?? ""}
          onChange={(event) => move(item, event.target.value)}
          aria-label={`Move ${item.label} to a folder`}
        >
          <option value="">No folder</option>
          {state.folders.map((folder) => <option key={folder.id} value={folder.id}>{folder.name}</option>)}
        </select>
        {item.kind === "place" && (
          <button type="button" className={styles.remove} onClick={() => updateFolders((current) => removePlace(current, item.slug))} aria-label={`Remove ${item.label} from saved places`}>×</button>
        )}
      </li>
    );
  }

  const unfiled = items.filter((item) => !item.folderId);
  const empty = items.length === 0 && state.folders.length === 0;

  return (
    <section className={styles.panel} aria-label="Your folders">
      <div className={styles.header}>
        <span className={styles.eyebrow}>YOUR FOLDERS{state.folders.length ? ` · ${state.folders.length}` : ""}</span>
        {state.folders.length < MAX_FOLDERS && (
          <button type="button" className={styles.add} onClick={() => setAdding((open) => !open)} aria-expanded={adding}>＋ Folder</button>
        )}
      </div>

      {adding && (
        <form className={styles.form} onSubmit={(event) => { event.preventDefault(); createFolder(); }}>
          <input
            value={name}
            onChange={(event) => setName(event.target.value)}
            maxLength={MAX_NAME}
            placeholder="e.g. Japan 2027"
            aria-label="Folder name"
            autoFocus
          />
          <button type="submit" disabled={!name.trim()}>Create</button>
        </form>
      )}

      {empty && !adding && (
        <p className={styles.empty}>
          Group your plans and saved places into folders, like “Japan 2027”. <Link href="/plan">Plan a trip →</Link>
        </p>
      )}

      {state.folders.map((folder) => {
        const inside = items.filter((item) => item.folderId === folder.id);
        return (
          <details key={folder.id} className={styles.folder} open={inside.length > 0}>
            <summary>
              <span className={styles.folderName}>{folder.name}</span>
              <span className={styles.count}>{inside.length}</span>
            </summary>
            <div className={styles.folderTools}>
              {renaming === folder.id ? (
                <form className={styles.form} onSubmit={(event) => { event.preventDefault(); submitRename(folder); }}>
                  <input value={renameValue} onChange={(event) => setRenameValue(event.target.value)} maxLength={MAX_NAME} aria-label="New folder name" autoFocus />
                  <button type="submit" disabled={!renameValue.trim()}>Save</button>
                </form>
              ) : confirmDelete === folder.id ? (
                <span className={styles.confirm}>
                  Delete folder? Its items stay.
                  <button type="button" onClick={() => { updateFolders((current) => deleteFolder(current, folder.id)); setConfirmDelete(null); }}>Delete</button>
                  <button type="button" onClick={() => setConfirmDelete(null)}>Keep</button>
                </span>
              ) : (
                <>
                  <button type="button" onClick={() => { setRenaming(folder.id); setRenameValue(folder.name); }}>Rename</button>
                  <button type="button" onClick={() => setConfirmDelete(folder.id)}>Delete</button>
                </>
              )}
            </div>
            {inside.length ? <ul className={styles.list}>{inside.map(row)}</ul> : <p className={styles.hint}>Empty. Use “Move” on a plan or place to add it.</p>}
          </details>
        );
      })}

      {unfiled.length > 0 && (
        <div className={styles.unfiled}>
          {state.folders.length > 0 && <span className={styles.eyebrow}>NOT IN A FOLDER</span>}
          <ul className={styles.list}>{unfiled.map(row)}</ul>
        </div>
      )}
    </section>
  );
}
