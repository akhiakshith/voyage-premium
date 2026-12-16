"use client";

import { useCallback, useEffect, useState } from "react";
import type { ReactNode } from "react";
import styles from "./IntroExperience.module.css";

const EXIT_DURATION = 1280;
// Slightly longer than the dashboard's reveal transition (1380 ms).
const SETTLE_DURATION = 1450;
const SEEN_KEY = "voyage-intro-seen";

type Phase = "intro" | "exiting" | "done";

function markSeen(seen: boolean) {
  try {
    if (seen) {
      window.sessionStorage.setItem(SEEN_KEY, "true");
      document.documentElement.dataset.voyageIntroSeen = "true";
    } else {
      window.sessionStorage.removeItem(SEEN_KEY);
      delete document.documentElement.dataset.voyageIntroSeen;
    }
  } catch {
    // The intro still works for this visit when session storage is unavailable.
  }
}

export default function IntroExperience({ children }: { children: ReactNode }) {
  const [phase, setPhase] = useState<Phase>("intro");
  const [showIntro, setShowIntro] = useState(true);
  const [playCount, setPlayCount] = useState(0);

  const finishIntro = useCallback(() => {
    markSeen(true);
    setPhase((current) => (current === "intro" ? "exiting" : current));
  }, []);

  const replayIntro = useCallback(() => {
    markSeen(false);
    window.scrollTo({ top: 0 });
    setPlayCount((count) => count + 1);
    setShowIntro(true);
    setPhase("intro");
  }, []);

  useEffect(() => {
    let alreadySeen = false;
    try {
      alreadySeen = window.sessionStorage.getItem(SEEN_KEY) === "true";
    } catch {
      // If storage is unavailable, keep the opening available for this visit.
    }
    const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (!alreadySeen && !reducedMotion) return;
    const frame = window.requestAnimationFrame(() => {
      if (reducedMotion) markSeen(true);
      setShowIntro(false);
      setPhase("done");
    });
    return () => window.cancelAnimationFrame(frame);
  }, []);

  useEffect(() => {
    if (phase !== "exiting") return;
    const hide = window.setTimeout(() => setShowIntro(false), EXIT_DURATION);
    // Drop the reveal class once the transition has finished. A lingering
    // transform on this wrapper makes it the containing block for every
    // position:fixed descendant (header, AI dock), so they stopped being fixed.
    const settle = window.setTimeout(() => setPhase("done"), SETTLE_DURATION);
    return () => {
      window.clearTimeout(hide);
      window.clearTimeout(settle);
    };
  }, [phase]);

  const homeClassName = [
    styles.homeShell,
    phase === "intro" && showIntro ? styles.homeShellBehindIntro : "",
    phase === "exiting" ? styles.dashboardRevealing : "",
  ].filter(Boolean).join(" ");

  return (
    <>
      <div className={homeClassName} inert={phase === "intro" && showIntro ? true : undefined}>{children}</div>
      {showIntro && (
        <main
          className={`${styles.intro} ${phase !== "intro" ? styles.introExiting : ""}`}
          aria-label="VOYAGE cinematic opening"
        >
          <video
            key={`voyage-intro-${playCount}`}
            className={styles.introVideo}
            src="/videos/voyage-intro.mp4"
            poster="/images/voyage-intro-poster.webp"
            autoPlay
            muted
            playsInline
            preload="auto"
            onEnded={finishIntro}
            onError={finishIntro}
            aria-hidden="true"
          />

          <div className={styles.videoVignette} aria-hidden="true" />

          {phase === "intro" && (
            <button
              type="button"
              className={styles.skipButton}
              onClick={finishIntro}
              aria-label="Skip opening sequence"
            >
              Skip
            </button>
          )}
        </main>
      )}

      {phase === "done" && !showIntro && (
        <button
          type="button"
          className={styles.replayButton}
          onClick={replayIntro}
          aria-label="Replay the VOYAGE opening"
        >
          <span aria-hidden="true">↻</span> Replay intro
        </button>
      )}
    </>
  );
}
