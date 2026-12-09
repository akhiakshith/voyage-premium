// FILE: src/app/not-found.tsx

import type { Metadata } from "next";
import Link from "next/link";
import styles from "@/components/system/status.module.css";

export const metadata: Metadata = {
  title: "Page not found",
  description: "The page you're looking for isn't here.",
};

export default function NotFound() {
  return (
    <main className={styles.page}>
      <div className={styles.card}>
        <p className={styles.eyebrow}>404 · OFF THE MAP</p>
        <h1 className={styles.title}>This route leads nowhere yet.</h1>
        <p className={styles.body}>
          The page you&apos;re looking for may have moved. Let&apos;s get you back on course.
        </p>
        <div className={styles.actions}>
          <Link href="/" className={styles.primary}>
            Go home
          </Link>
          <Link href="/explore" className={styles.secondary}>
            Explore destinations
          </Link>
        </div>
      </div>
    </main>
  );
}
