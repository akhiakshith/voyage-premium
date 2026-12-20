import assert from "node:assert/strict";
import test from "node:test";
import {
  EMPTY_FOLDER_STATE, MAX_FOLDERS, addFolder, deleteFolder, movePlace, movePlan, parseFolderState, removePlace, renameFolder, savePlace,
} from "./folders.ts";

const japan = addFolder(EMPTY_FOLDER_STATE, "f1", "  Japan   2027 ");

test("folder names are tidied and must be unique ignoring case", () => {
  assert.equal(japan.folders[0].name, "Japan 2027");
  assert.equal(addFolder(japan, "f2", "japan 2027").folders.length, 1);
  assert.equal(addFolder(japan, "f2", "   ").folders.length, 1);
});

test("folder count is capped", () => {
  let state = EMPTY_FOLDER_STATE;
  for (let i = 0; i < MAX_FOLDERS + 3; i++) state = addFolder(state, `f${i}`, `Folder ${i}`);
  assert.equal(state.folders.length, MAX_FOLDERS);
});

test("rename keeps names unique", () => {
  const two = addFolder(japan, "f2", "Weekends");
  assert.equal(renameFolder(two, "f2", "Japan 2027").folders[1].name, "Weekends");
  assert.equal(renameFolder(two, "f2", "Goa").folders[1].name, "Goa");
});

test("plans move into and out of folders; unknown folders are ignored", () => {
  const filed = movePlan(japan, "p1", "f1");
  assert.equal(filed.planFolder.p1, "f1");
  assert.equal(movePlan(filed, "p1", null).planFolder.p1, undefined);
  assert.equal(movePlan(japan, "p1", "nope").planFolder.p1, undefined);
});

test("places are saved once and can move or be removed", () => {
  const saved = savePlace(japan, { slug: "kyoto", name: "Kyoto", country: "Japan" }, "f1");
  assert.equal(saved.places[0].folderId, "f1");
  assert.equal(savePlace(saved, { slug: "kyoto", name: "Kyoto", country: "Japan" }).places.length, 1);
  assert.equal(movePlace(saved, "kyoto", null).places[0].folderId, null);
  assert.equal(removePlace(saved, "kyoto").places.length, 0);
});

test("deleting a folder keeps its plans and places, now unfiled", () => {
  let state = movePlan(japan, "p1", "f1");
  state = savePlace(state, { slug: "kyoto", name: "Kyoto", country: "Japan" }, "f1");
  const after = deleteFolder(state, "f1");
  assert.equal(after.folders.length, 0);
  assert.equal(after.planFolder.p1, undefined);
  assert.equal(after.places.length, 1);
  assert.equal(after.places[0].folderId, null);
});

test("bad or hand-edited storage never throws and drops broken entries", () => {
  assert.deepEqual(parseFolderState("not json"), EMPTY_FOLDER_STATE);
  assert.deepEqual(parseFolderState(null), EMPTY_FOLDER_STATE);
  const parsed = parseFolderState(JSON.stringify({
    folders: [{ id: "a", name: "Ok" }, { id: "a", name: "Dup" }, { name: "no id" }, 5],
    planFolder: { p1: "a", p2: "ghost" },
    places: [{ slug: "x", name: "X", folderId: "ghost" }, { slug: "x", name: "again" }, {}],
  }));
  assert.equal(parsed.folders.length, 1);
  assert.deepEqual(parsed.planFolder, { p1: "a" });
  assert.equal(parsed.places.length, 1);
  assert.equal(parsed.places[0].folderId, null);
});
