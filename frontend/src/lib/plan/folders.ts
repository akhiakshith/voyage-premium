// Folders for plans and saved places. Pure state functions, no browser access,
// so they can be tested. The browser storage lives in folderStore.ts.
// One level only: a folder holds plans and places, never other folders.

export type Folder = { id: string; name: string };
export type SavedPlace = { slug: string; name: string; country: string; folderId: string | null };
export type FolderState = {
  folders: Folder[];
  /** plan id -> folder id. A plan with no entry is unfiled. */
  planFolder: Record<string, string>;
  places: SavedPlace[];
};

export const MAX_FOLDERS = 12;
export const MAX_PLACES = 40;
export const MAX_NAME = 40;

export const EMPTY_FOLDER_STATE: FolderState = { folders: [], planFolder: {}, places: [] };

export function cleanName(name: string): string {
  return name.replace(/\s+/g, " ").trim().slice(0, MAX_NAME);
}

function str(value: unknown): string | null {
  return typeof value === "string" && value ? value : null;
}

/** Reads whatever is in storage and keeps only well-formed entries. Never throws. */
export function parseFolderState(raw: string | null | undefined): FolderState {
  try {
    const data = JSON.parse(raw ?? "") as Partial<FolderState> | null;
    if (!data || typeof data !== "object") return EMPTY_FOLDER_STATE;
    const folders: Folder[] = [];
    for (const item of Array.isArray(data.folders) ? data.folders : []) {
      const id = str(item?.id);
      const name = cleanName(str(item?.name) ?? "");
      if (id && name && !folders.some((f) => f.id === id)) folders.push({ id, name });
    }
    const ids = new Set(folders.map((f) => f.id));
    const planFolder: Record<string, string> = {};
    for (const [planId, folderId] of Object.entries(data.planFolder && typeof data.planFolder === "object" ? data.planFolder : {})) {
      if (typeof folderId === "string" && ids.has(folderId)) planFolder[planId] = folderId;
    }
    const places: SavedPlace[] = [];
    for (const item of Array.isArray(data.places) ? data.places : []) {
      const slug = str(item?.slug);
      const name = str(item?.name);
      if (!slug || !name || places.some((p) => p.slug === slug)) continue;
      const folderId = typeof item.folderId === "string" && ids.has(item.folderId) ? item.folderId : null;
      places.push({ slug, name, country: str(item.country) ?? "", folderId });
    }
    return { folders, planFolder, places: places.slice(0, MAX_PLACES) };
  } catch {
    return EMPTY_FOLDER_STATE;
  }
}

export function addFolder(state: FolderState, id: string, name: string): FolderState {
  const clean = cleanName(name);
  if (!clean || state.folders.length >= MAX_FOLDERS) return state;
  if (state.folders.some((f) => f.name.toLowerCase() === clean.toLowerCase())) return state;
  return { ...state, folders: [...state.folders, { id, name: clean }] };
}

export function renameFolder(state: FolderState, id: string, name: string): FolderState {
  const clean = cleanName(name);
  if (!clean) return state;
  if (state.folders.some((f) => f.id !== id && f.name.toLowerCase() === clean.toLowerCase())) return state;
  return { ...state, folders: state.folders.map((f) => (f.id === id ? { ...f, name: clean } : f)) };
}

/** Deleting a folder never deletes what is inside it: plans and places become unfiled. */
export function deleteFolder(state: FolderState, id: string): FolderState {
  return {
    folders: state.folders.filter((f) => f.id !== id),
    planFolder: Object.fromEntries(Object.entries(state.planFolder).filter(([, folderId]) => folderId !== id)),
    places: state.places.map((p) => (p.folderId === id ? { ...p, folderId: null } : p)),
  };
}

export function movePlan(state: FolderState, planId: string, folderId: string | null): FolderState {
  const planFolder = { ...state.planFolder };
  if (folderId && state.folders.some((f) => f.id === folderId)) planFolder[planId] = folderId;
  else delete planFolder[planId];
  return { ...state, planFolder };
}

export function savePlace(state: FolderState, place: Omit<SavedPlace, "folderId">, folderId: string | null = null): FolderState {
  if (state.places.some((p) => p.slug === place.slug) || state.places.length >= MAX_PLACES) return state;
  const target = folderId && state.folders.some((f) => f.id === folderId) ? folderId : null;
  return { ...state, places: [...state.places, { ...place, folderId: target }] };
}

export function removePlace(state: FolderState, slug: string): FolderState {
  return { ...state, places: state.places.filter((p) => p.slug !== slug) };
}

export function movePlace(state: FolderState, slug: string, folderId: string | null): FolderState {
  const target = folderId && state.folders.some((f) => f.id === folderId) ? folderId : null;
  return { ...state, places: state.places.map((p) => (p.slug === slug ? { ...p, folderId: target } : p)) };
}

/** Plan ids that still exist, grouped by folder; anything pointing at a deleted plan is ignored. */
export function folderOfPlan(state: FolderState, planId: string): string | null {
  return state.planFolder[planId] ?? null;
}
