"use client";

import { useCallback, useEffect, useState } from "react";
import type { ReactNode } from "react";
import styles from "./IntroExperience.module.css";

const EXIT_DURATION = 900;

export default function IntroExperience({ children }: { children: ReactNode }) {
  const [showIntro, setShowIntro] = useState(true);
  const [isExiting, setIsExiting] = useState(false);

  const finishIntro = useCallback(() => {
    setIsExiting(true);
  }, []);

  const replayIntro = useCallback(() => {
    setIsExiting(false);
    setShowIntro(true);
  }, []);

  useEffect(() => {
    if (!isExiting) return;

    const timer = window.setTimeout(() => {
      setShowIntro(false);
    }, EXIT_DURATION);

    return () => window.clearTimeout(timer);
  }, [isExiting]);

  if (!showIntro) {
    return (
      <div className={styles.homeShell}>
        {children}
        <button
          type="button"
          className={styles.replayButton}
          onClick={replayIntro}
          aria-label="Replay opening sequence"
        >
          Replay
        </button>
      </div>
    );
  }

  return (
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

      <button
        type="button"
        className={styles.skipButton}
        onClick={finishIntro}
        aria-label="Skip opening sequence"
      >
        Skip
      </button>
    </main>
  );
}
