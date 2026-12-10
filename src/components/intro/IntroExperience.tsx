"use client";

import { useCallback, useEffect, useState } from "react";
import type { ReactNode } from "react";
import styles from "./IntroExperience.module.css";

const EXIT_DURATION = 1280;

export default function IntroExperience({ children }: { children: ReactNode }) {
  const [showIntro, setShowIntro] = useState(true);
  const [isExiting, setIsExiting] = useState(false);

  const finishIntro = useCallback(() => {
    try {
      window.sessionStorage.setItem("voyage-intro-seen", "true");
      document.documentElement.dataset.voyageIntroSeen = "true";
    } catch {
      // The intro still exits normally when session storage is unavailable.
    }
    setIsExiting(true);
  }, []);

  useEffect(() => {
    // Skip the cinematic opening entirely when the visitor requests reduced motion.
    // The matching CSS rule also prevents a pre-hydration flash of the intro.
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      setShowIntro(false);
      return;
    }

    let alreadySeen = false;
    try {
      alreadySeen = window.sessionStorage.getItem("voyage-intro-seen") === "true";
    } catch {
      // If storage is unavailable, keep the opening available for this visit.
    }

    if (!alreadySeen) return;
    const frame = window.requestAnimationFrame(() => setShowIntro(false));
    return () => window.cancelAnimationFrame(frame);
  }, []);

  useEffect(() => {
    if (!isExiting) return;

    const timer = window.setTimeout(() => {
      setShowIntro(false);
    }, EXIT_DURATION);

    return () => window.clearTimeout(timer);
  }, [isExiting]);

  const homeClassName = [
    styles.homeShell,
    showIntro && !isExiting ? styles.homeShellBehindIntro : "",
    isExiting ? styles.dashboardRevealing : "",
  ].filter(Boolean).join(" ");

  return (
    <>
      <div className={homeClassName}>{children}</div>
      {showIntro && (
        <main
          className={`${styles.intro} ${isExiting ? styles.introExiting : ""}`}
          aria-label="VOYAGE cinematic opening"
        >
          <video
            key="voyage-intro"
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

          {!isExiting && (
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
    </>
  );
}
