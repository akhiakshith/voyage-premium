"use client";

import { useId, useRef, useState } from "react";
import {
  MAX_FILES, MAX_IMAGES, MAX_PDFS, MAX_PDF_BYTES, MAX_TEXT_CHARS, MAX_TOTAL_BYTES,
  composeFixedPoints, dataUrlBytes, describeItem, type ComposeMode, type DocumentResult,
} from "@/lib/plan/documents";
import styles from "./attachDocs.module.css";

type Prepared =
  | { name: string; kind: "image" | "pdf"; dataUrl: string }
  | { name: string; kind: "text"; text: string };

type Step = "idle" | "preparing" | "confirm" | "reading" | "result" | "added";

const TEXT_TYPES = /\.(txt|md|csv|ics|eml)$/i;

/** Shrinks a photo so it uploads quickly and fits the request limit. */
async function prepareImage(file: File): Promise<Prepared> {
  const url = URL.createObjectURL(file);
  try {
    const image = await new Promise<HTMLImageElement>((resolve, reject) => {
      const element = new Image();
      element.onload = () => resolve(element);
      element.onerror = () => reject(new Error(`${file.name} could not be opened. Save it as a JPEG or PNG and try again.`));
      element.src = url;
    });
    const scale = Math.min(1, 1600 / Math.max(image.naturalWidth, image.naturalHeight));
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(image.naturalWidth * scale));
    canvas.height = Math.max(1, Math.round(image.naturalHeight * scale));
    const context = canvas.getContext("2d");
    if (!context) throw new Error("This browser cannot prepare images.");
    context.fillStyle = "#fff";
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.drawImage(image, 0, 0, canvas.width, canvas.height);
    let quality = 0.82;
    let dataUrl = canvas.toDataURL("image/jpeg", quality);
    while (dataUrlBytes(dataUrl) > 700_000 && quality > 0.45) {
      quality -= 0.1;
      dataUrl = canvas.toDataURL("image/jpeg", quality);
    }
    if (dataUrlBytes(dataUrl) > 900_000) throw new Error(`${file.name} is too detailed to send. Try a smaller screenshot.`);
    return { name: file.name, kind: "image", dataUrl };
  } finally {
    URL.revokeObjectURL(url);
  }
}

function readAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error(`${file.name} could not be read.`));
    reader.readAsDataURL(file);
  });
}

async function prepare(file: File): Promise<Prepared> {
  if (file.type.startsWith("image/")) return prepareImage(file);
  if (file.type === "application/pdf" || /\.pdf$/i.test(file.name)) {
    if (file.size > MAX_PDF_BYTES) throw new Error(`${file.name} is larger than 2 MB. Try a shorter PDF or a screenshot of the page.`);
    return { name: file.name, kind: "pdf", dataUrl: await readAsDataUrl(file) };
  }
  if (file.type.startsWith("text/") || TEXT_TYPES.test(file.name)) {
    return { name: file.name, kind: "text", text: (await file.text()).slice(0, MAX_TEXT_CHARS) };
  }
  throw new Error(`${file.name} is not a type VOYAGE can read. Use a photo, screenshot, PDF or text file.`);
}

/**
 * Lets a traveller add tickets, bookings or plans in the chat. The AI reads them, the traveller
 * confirms what it found, and the confirmed items go into the message box as fixed points.
 */
export default function AttachDocs({ onUse, disabled = false, mode = "new" }: { onUse: (text: string) => void; disabled?: boolean; mode?: ComposeMode }) {
  const inputId = useId();
  const inputRef = useRef<HTMLInputElement>(null);
  const [step, setStep] = useState<Step>("idle");
  const [files, setFiles] = useState<Prepared[]>([]);
  const [error, setError] = useState("");
  const [result, setResult] = useState<DocumentResult | null>(null);
  const [selected, setSelected] = useState<Set<number>>(new Set());

  function reset() {
    setStep("idle");
    setFiles([]);
    setResult(null);
    setSelected(new Set());
    setError("");
    if (inputRef.current) inputRef.current.value = "";
  }

  async function onPick(list: FileList | null) {
    const picked = Array.from(list ?? []);
    if (picked.length === 0) return;
    setError("");
    if (picked.length > MAX_FILES) {
      setError(`Choose up to ${MAX_FILES} files at a time.`);
      return;
    }
    setStep("preparing");
    try {
      const prepared = await Promise.all(picked.map(prepare));
      if (prepared.filter((f) => f.kind === "image").length > MAX_IMAGES) throw new Error(`Up to ${MAX_IMAGES} photos at a time.`);
      if (prepared.filter((f) => f.kind === "pdf").length > MAX_PDFS) throw new Error(`Up to ${MAX_PDFS} PDFs at a time.`);
      const bytes = prepared.reduce((sum, f) => sum + (f.kind === "text" ? f.text.length : dataUrlBytes(f.dataUrl)), 0);
      if (bytes > MAX_TOTAL_BYTES) throw new Error("These files are too large together. Try fewer or smaller files.");
      setFiles(prepared);
      setStep("confirm");
    } catch (e) {
      setError(e instanceof Error ? e.message : "These files could not be prepared.");
      setStep("idle");
      if (inputRef.current) inputRef.current.value = "";
    }
  }

  async function read() {
    setStep("reading");
    setError("");
    const text = files.filter((f) => f.kind === "text").map((f) => (f.kind === "text" ? `[${f.name}]\n${f.text}` : "")).join("\n\n");
    try {
      const response = await fetch("/api/plan/documents", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          text,
          images: files.flatMap((f) => (f.kind === "image" ? [f.dataUrl] : [])),
          pdfs: files.flatMap((f) => (f.kind === "pdf" ? [{ filename: f.name, data: f.dataUrl }] : [])),
        }),
      });
      const payload = (await response.json().catch(() => null)) as (DocumentResult & { error?: string }) | null;
      if (!response.ok || !payload || payload.error) {
        throw new Error(payload?.error || "These files could not be read right now. Please try again.");
      }
      setResult(payload);
      setSelected(new Set(payload.items.map((_, index) => index)));
      setStep("result");
    } catch (e) {
      setError(e instanceof Error ? e.message : "These files could not be read right now. Please try again.");
      setStep("confirm");
    }
  }

  function use() {
    if (!result) return;
    const text = composeFixedPoints(result, selected, mode);
    if (!text) return;
    onUse(text);
    setStep("added");
    setFiles([]);
    setResult(null);
    if (inputRef.current) inputRef.current.value = "";
  }

  function toggle(index: number) {
    setSelected((current) => {
      const next = new Set(current);
      if (next.has(index)) next.delete(index);
      else next.add(index);
      return next;
    });
  }

  const busy = step === "preparing" || step === "reading";

  return (
    <div className={styles.wrap}>
      <input
        id={inputId}
        ref={inputRef}
        className={styles.file}
        type="file"
        multiple
        accept="image/png,image/jpeg,image/webp,application/pdf,.pdf,.txt,.md,.csv,.ics,.eml"
        onChange={(event) => void onPick(event.target.files)}
        tabIndex={-1}
        aria-hidden="true"
      />
      {(step === "idle" || step === "added") && (
        <button type="button" className={styles.attach} onClick={() => inputRef.current?.click()} disabled={disabled}>
          📎 Add a ticket, booking or plan
        </button>
      )}
      {step === "added" && <p className={styles.note} role="status">Added to the message box. Edit it if you like, then send.</p>}
      {error && <p className={styles.error} role="alert">{error}</p>}
      {step === "preparing" && <p className={styles.note} role="status">Preparing your files…</p>}

      {step === "confirm" && (
        <section className={styles.panel} aria-label="Files to read">
          <ul className={styles.files}>
            {files.map((file) => <li key={file.name}>{file.kind === "image" ? "🖼" : file.kind === "pdf" ? "📄" : "📝"} {file.name}</li>)}
          </ul>
          <p className={styles.note}>
            VOYAGE sends these to its AI service to read them. They are not stored. Leave out anything you would rather not share, like passport pages.
          </p>
          <div className={styles.actions}>
            <button type="button" className={styles.primary} onClick={() => void read()} disabled={busy}>Read {files.length === 1 ? "file" : "files"}</button>
            <button type="button" className={styles.ghost} onClick={reset}>Cancel</button>
          </div>
        </section>
      )}

      {step === "reading" && <p className={styles.note} role="status">Reading your files. This can take up to a minute…</p>}

      {step === "result" && result && (
        <section className={styles.panel} aria-label="What VOYAGE found">
          {result.summary && <p className={styles.summary}>{result.summary}</p>}
          {result.items.length === 0 ? (
            <>
              <p className={styles.note}>Nothing here to plan around. Try a clearer photo or paste the details into the chat.</p>
              <div className={styles.actions}><button type="button" className={styles.ghost} onClick={reset}>Close</button></div>
            </>
          ) : (
            <>
              <p className={styles.note}>Untick anything that is wrong or that you do not want kept.</p>
              <ul className={styles.items}>
                {result.items.map((item, index) => (
                  <li key={`${item.title}-${index}`}>
                    <label>
                      <input type="checkbox" checked={selected.has(index)} onChange={() => toggle(index)} />
                      <span>{describeItem(item)}</span>
                    </label>
                  </li>
                ))}
              </ul>
              <div className={styles.actions}>
                <button type="button" className={styles.primary} onClick={use} disabled={selected.size === 0}>Use in my plan</button>
                <button type="button" className={styles.ghost} onClick={reset}>Cancel</button>
              </div>
            </>
          )}
        </section>
      )}
    </div>
  );
}
