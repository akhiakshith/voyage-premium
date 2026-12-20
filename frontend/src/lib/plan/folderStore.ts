// Browser storage for folders. Kept on this device, like plans. Nothing is sent anywhere.
import { EMPTY_FOLDER_STATE, parseFolderState, type FolderState } from "./folders.ts";

const KEY = "voyage-folders-v1";
const CHANGE_EVENT = "voyage:folders-changed";

export function foldersSnapshot(): string {
  try {
    return window.localStorage.getItem(KEY) ?? "";
  } catch {
    return "";
  }
}

export function onFoldersChanged(callback: () => void): () => void {
  const onStorage = (event: StorageEvent) => {
    if (event.key === KEY) callback();
  };
  window.addEventListener(CHANGE_EVENT, callback);
  window.addEventListener("storage", onStorage);
  return () => {
    window.removeEventListener(CHANGE_EVENT, callback);
    window.removeEventListener("storage", onStorage);
  };
}

/** Applies one change to the stored folders. If storage is blocked the change is simply not kept. */
export function updateFolders(change: (state: FolderState) => FolderState) {
  try {
    const next = change(parseFolderState(window.localStorage.getItem(KEY)));
    window.localStorage.setItem(KEY, JSON.stringify(next));
    window.dispatchEvent(new Event(CHANGE_EVENT));
  } catch {
    // Storage full or blocked.
  }
}

export function newFolderId(): string {
  return typeof crypto !== "undefined" && "randomUUID" in crypto
    ? crypto.randomUUID()
    : `f${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`;
}

export { EMPTY_FOLDER_STATE };
