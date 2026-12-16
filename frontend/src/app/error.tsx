// FILE: src/app/error.tsx

"use client";

import { useEffect } from "react";
import Link from "next/link";
import styles from "@/components/system/status.module.css";

export default function GlobalError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    console.error(error);
  }, [error]);

  return (
    <main className={styles.page}>
      <div className={styles.card}>
        <p className={styles.eyebrow}>SOMETHING WENT WRONG</p>
        <h1 className={styles.title}>We lost the thread for a moment.</h1>
        <p className={styles.body}>
          This page couldn&apos;t be displayed. Your saved details haven&apos;t been changed.
        </p>
        <div className={styles.actions}>
          <button type="button" className={styles.primary} onClick={reset}>
            Try again ↻
          </button>
          <Link href="/" className={styles.secondary}>
            Return home
          </Link>
        </div>
      </div>
    </main>
  );
}
