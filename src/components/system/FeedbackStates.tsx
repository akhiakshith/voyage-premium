// FILE: src/components/system/FeedbackStates.tsx

import Link from "next/link";
import styles from "./feedback-states.module.css";

export function LoadingState({ title = "Preparing your journey", detail = "Gathering the details for your next step." }: { title?: string; detail?: string }) {
  return <section className={styles.state} aria-live="polite"><span className={styles.spinner} aria-hidden="true"/><h2>{title}</h2><p>{detail}</p></section>;
}

export function EmptyState({ title, detail, actionLabel, actionHref }: { title: string; detail: string; actionLabel?: string; actionHref?: string }) {
  return <section className={styles.state}><span className={styles.stateIcon} aria-hidden="true">✧</span><h2>{title}</h2><p>{detail}</p>{actionLabel && actionHref ? <Link className={styles.action} href={actionHref}>{actionLabel} ↗</Link> : null}</section>;
}

export function ErrorState({ title = "Something didn't work", detail = "Please try again. Your saved journey details haven't been changed.", onRetry }: { title?: string; detail?: string; onRetry?: () => void }) {
  return <section className={styles.state} role="alert"><span className={styles.stateIcon} aria-hidden="true">!</span><h2>{title}</h2><p>{detail}</p>{onRetry ? <button className={styles.action} type="button" onClick={onRetry}>Try again ↻</button> : null}</section>;
}

export function OfflineState({ onRetry }: { onRetry?: () => void }) {
  return <section className={styles.state}><span className={styles.stateIcon} aria-hidden="true">⌁</span><h2>You’re offline</h2><p>Reconnect to refresh live travel information. Any locally saved itinerary details remain available in this session.</p>{onRetry ? <button className={styles.action} type="button" onClick={onRetry}>Try again ↻</button> : null}</section>;
}

export function SuccessState({ title = "Trip saved", detail = "Your journey has been added to your travel space.", actionHref = "/trips" }: { title?: string; detail?: string; actionHref?: string }) {
  return <section className={styles.state}><span className={styles.successIcon} aria-hidden="true">✓</span><h2>{title}</h2><p>{detail}</p><Link className={styles.action} href={actionHref}>Continue ↗</Link></section>;
}
