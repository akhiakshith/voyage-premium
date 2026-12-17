"use client";

import { useEffect, useState } from "react";
import { buildIcs, downloadIcs, isIsoDate, type IcsPlan } from "@/lib/plan/ics";
import { createTripShare, getTripShare, stopTripShare } from "@/lib/supabase/data";
import styles from "./exportActions.module.css";

type Props = {
  plan: IcsPlan;
  startDate?: string | null;
  /** Page that prints this plan (opens in a new tab). */
  printHref: string;
  /** Account trip id when the viewer owns a saved trip; null hides sharing. */
  shareTripId?: string | null;
  /** Shown instead of the share button when there is no saved trip yet. */
  shareHint?: string;
  compact?: boolean;
};

/** Calendar, PDF and share-link actions for one plan. */
export default function ExportActions({ plan, startDate, printHref, shareTripId, shareHint, compact }: Props) {
  const [askDate, setAskDate] = useState(false);
  const [date, setDate] = useState(isIsoDate(startDate ?? undefined) ? startDate! : "");
  const [calendarError, setCalendarError] = useState("");

  const [share, setShare] = useState<{ token: string | null; state: "idle" | "loading" | "ready" | "error"; message: string }>({ token: null, state: "idle", message: "" });
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!shareTripId) return;
    let active = true;
    // Defer so the first render never sets state synchronously inside the effect.
    const frame = requestAnimationFrame(() => {
      setShare((s) => ({ ...s, state: "loading" }));
      getTripShare(shareTripId)
        .then((r) => { if (active) setShare({ token: r.shareToken, state: "ready", message: "" }); })
        .catch((e: unknown) => { if (active) setShare({ token: null, state: "error", message: e instanceof Error ? e.message : "Sharing is unavailable." }); });
    });
    return () => { active = false; cancelAnimationFrame(frame); };
  }, [shareTripId]);

  const shareUrl = share.token && typeof window !== "undefined" ? `${window.location.origin}/share/${share.token}` : "";

  function downloadCalendar(day: string) {
    try {
      downloadIcs(plan.title, buildIcs(plan, day));
      setCalendarError("");
      setAskDate(false);
    } catch (e) {
      setCalendarError(e instanceof Error ? e.message : "The calendar file could not be made.");
    }
  }

  async function createLink() {
    if (!shareTripId) return;
    setShare((s) => ({ ...s, state: "loading", message: "" }));
    try {
      const r = await createTripShare(shareTripId);
      setShare({ token: r.shareToken, state: "ready", message: "" });
    } catch (e) {
      setShare({ token: null, state: "error", message: e instanceof Error ? e.message : "The share link could not be created." });
    }
  }

  async function stopSharing() {
    if (!shareTripId || !window.confirm("Stop sharing? The link will stop working for everyone who has it.")) return;
    setShare((s) => ({ ...s, state: "loading" }));
    try {
      await stopTripShare(shareTripId);
      setShare({ token: null, state: "ready", message: "Sharing stopped. The old link no longer works." });
    } catch (e) {
      setShare((s) => ({ ...s, state: "error", message: e instanceof Error ? e.message : "Sharing could not be stopped." }));
    }
  }

  async function copy() {
    try {
      await navigator.clipboard.writeText(shareUrl);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      setCopied(false);
    }
  }

  return (
    <div className={`${styles.box} ${compact ? styles.compact : ""}`}>
      <div className={styles.row}>
        <button type="button" className={styles.button} onClick={() => (date ? downloadCalendar(date) : setAskDate(true))}>
          Add to calendar
        </button>
        <a className={styles.button} href={printHref} target="_blank" rel="noopener">Save as PDF</a>
      </div>
      {askDate && (
        <div className={styles.dateAsk}>
          <label>
            <span>First day of the trip</span>
            <input type="date" value={date} onChange={(e) => setDate(e.target.value)} />
          </label>
          <button type="button" className={styles.primary} disabled={!isIsoDate(date)} onClick={() => downloadCalendar(date)}>Download</button>
        </div>
      )}
      {calendarError && <p className={styles.error} role="alert">{calendarError}</p>}
      <p className={styles.note}>Calendar times are local to the destination.</p>

      {shareTripId ? (
        <div className={styles.share}>
          {share.token ? (
            <>
              <label className={styles.linkLabel}>
                <span>Anyone with this link can view the trip</span>
                <input readOnly value={shareUrl} onFocus={(e) => e.currentTarget.select()} />
              </label>
              <div className={styles.row}>
                <button type="button" className={styles.primary} onClick={copy}>{copied ? "Copied" : "Copy link"}</button>
                <button type="button" className={styles.button} onClick={stopSharing} disabled={share.state === "loading"}>Stop sharing</button>
              </div>
            </>
          ) : (
            <button type="button" className={styles.primary} onClick={createLink} disabled={share.state === "loading"}>
              {share.state === "loading" ? "Working…" : "Create share link"}
            </button>
          )}
          {share.message && <p className={share.state === "error" ? styles.error : styles.note} role={share.state === "error" ? "alert" : "status"}>{share.message}</p>}
        </div>
      ) : shareHint ? (
        <p className={styles.note}>{shareHint}</p>
      ) : null}
    </div>
  );
}
