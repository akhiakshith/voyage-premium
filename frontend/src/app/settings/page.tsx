"use client";

import Link from "next/link";
import AppShell from "@/components/layout/AppShell";
import { useTheme, type ThemePreference } from "@/components/theme/ThemeProvider";
import styles from "./page.module.css";

const themeOptions: {
  value: ThemePreference;
  title: string;
  description: string;
  icon: string;
}[] = [
  {
    value: "light",
    title: "Light",
    description: "Warm ivory, forest green and copper",
    icon: "☼",
  },
  {
    value: "dark",
    title: "Midnight Luxury",
    description: "Midnight navy, champagne and muted silver",
    icon: "☾",
  },
  {
    value: "system",
    title: "System",
    description: "Follow your device appearance",
    icon: "◐",
  },
];

export default function SettingsPage() {
  const { theme, resolvedTheme, setTheme } = useTheme();

  return (
    <AppShell>
      <div className={styles.page}>
        <header className={styles.pageHeader}>
          <p className={styles.eyebrow}>YOUR VOYAGE</p>
          <h1>Settings</h1>
          <p className={styles.intro}>
            Shape your space. Make VOYAGE feel like yours.
          </p>
        </header>

        <div className={styles.content}>
          <aside className={styles.sidebar}>
            <span className={styles.sidebarLabel}>PREFERENCES</span>
            <a className={styles.sidebarLink} href="#account" aria-current="page">
              <span>○</span> Account
            </a>
            <a className={styles.sidebarLink} href="#notifications">
              <span>♧</span> Notifications
            </a>
            <a className={styles.sidebarLink} href="#other">
              <span>◇</span> Other things
            </a>
            <a className={styles.sidebarLink} href="#appearance">
              <span>◐</span> Appearance
            </a>
            <a className={styles.sidebarLink} href="#help">
              <span>?</span> FAQ / Contact us
            </a>
          </aside>

          <section className={styles.secondaryPanel} id="account">
            <div>
              <p className={styles.eyebrow}>PROFILE</p>
              <h2>Account</h2>
              <p>Manage your personal details, travel preferences and account access.</p>
              <Link className={styles.settingsJump} href="/profile">Open profile ↗</Link>
            </div>
            <Link className={styles.settingsJump} href="/wallet">Travel wallet ↗</Link>
          </section>

          <section className={styles.secondaryPanel} id="notifications">
            <div>
              <p className={styles.eyebrow}>UPDATES</p>
              <h2>Notifications</h2>
              <p>Review trip reminders, planning updates and product notices.</p>
              <Link className={styles.settingsJump} href="/notifications">Open notification centre ↗</Link>
            </div>
            <Link className={styles.settingsJump} href="/collaborators">Shared trips ↗</Link>
          </section>

          <section className={styles.accountLinksPanel} id="other" aria-label="Other settings and travel spaces">
            <div>
              <p className={styles.eyebrow}>YOUR TRAVEL SPACE</p>
              <h2>Other things</h2>
              <p>Open your saved collection, shared journeys or support centre.</p>
            </div>
            <div className={styles.accountLinks}>
              <Link className={styles.settingsJump} href="/saved">Saved places ↗</Link>
              <Link className={styles.settingsJump} href="/collaborators">Shared trips ↗</Link>
              <Link className={styles.settingsJump} href="/help">Help & support ↗</Link>
              <Link className={styles.settingsJump} href="/login">Sign in / create account ↗</Link>
              <Link className={styles.settingsJump} href="/onboarding">Travel preferences ↗</Link>
            </div>
          </section>

          <section className={styles.panel} id="appearance">
            <div className={styles.sectionHeader}>
              <div>
                <p className={styles.eyebrow}>DISPLAY</p>
                <h2>Appearance</h2>
                <p>Choose the atmosphere you want to travel with.</p>
              </div>
              <span className={styles.currentTheme}>
                {resolvedTheme === "dark" ? "Midnight Luxury appearance" : "Light appearance"}
              </span>
            </div>

            <div className={styles.themeOptions} role="radiogroup" aria-label="Theme preference">
              {themeOptions.map((option) => {
                const selected = theme === option.value;
                return (
                  <button
                    className={`${styles.themeOption} ${selected ? styles.selected : ""}`}
                    type="button"
                    role="radio"
                    aria-checked={selected}
                    key={option.value}
                    onClick={() => setTheme(option.value)}
                  >
                    <span className={`${styles.preview} ${styles[option.value]}`}>
                      <span className={styles.previewTop} />
                      <span className={styles.previewBody}>
                        <span />
                        <span />
                        <span />
                      </span>
                    </span>
                    <span className={styles.optionDetails}>
                      <span className={styles.optionIcon}>{option.icon}</span>
                      <span>
                        <strong>{option.title}</strong>
                        <small>{option.description}</small>
                      </span>
                      <span className={styles.radioMark} />
                    </span>
                  </button>
                );
              })}
            </div>

            <div className={styles.note}>
              <span>✦</span>
              Your choice is saved automatically and will be used across VOYAGE.
            </div>
          </section>

          <section className={styles.secondaryPanel} id="help">
            <div>
              <p className={styles.eyebrow}>WE’RE HERE TO HELP</p>
              <h2>FAQ & Contact us</h2>
              <p>Find answers to common questions or reach the VOYAGE support centre.</p>
              <Link className={styles.settingsJump} href="/help">Visit help & support ↗</Link>
            </div>
          </section>
        </div>
      </div>
    </AppShell>
  );
}
