// FILE: src/components/account/AccountLayout.tsx

import type { ReactNode } from "react";
import Link from "next/link";
import styles from "./account.module.css";
import SignOutButton from "@/components/account/SignOutButton";

type AccountSection = "profile" | "saved" | "wallet" | "notifications" | "collaborators" | "help";

const links: { label: string; href: string; key: AccountSection | "settings"; glyph: string }[] = [
  { label: "Profile", href: "/profile", key: "profile", glyph: "◉" },
  { label: "Saved places", href: "/saved", key: "saved", glyph: "♡" },
  { label: "Travel wallet", href: "/wallet", key: "wallet", glyph: "▤" },
  { label: "Notifications", href: "/notifications", key: "notifications", glyph: "⌁" },
  { label: "Shared trips", href: "/collaborators", key: "collaborators", glyph: "◎" },
  { label: "Help & support", href: "/help", key: "help", glyph: "?" },
  { label: "Settings", href: "/settings", key: "settings", glyph: "⚙" },
];

export default function AccountLayout({
  active,
  eyebrow = "YOUR VOYAGE",
  title,
  description,
  children,
}: {
  active: AccountSection;
  eyebrow?: string;
  title: string;
  description: string;
  children: ReactNode;
}) {
  return (
    <div className={styles.accountPage}>
      <aside className={styles.accountRail} aria-label="Account navigation">
        <div className={styles.accountIdentity}>
          <span className={styles.avatar}>A</span>
          <div><strong>Your account</strong><small>Personal travel space</small></div>
        </div>
        <span className={styles.railLabel}>ACCOUNT</span>
        <nav className={styles.accountNav}>
          {links.map((link) => (
            <Link
              key={link.key}
              href={link.href}
              className={`${styles.accountNavLink} ${active === link.key ? styles.accountNavActive : ""}`}
              aria-current={active === link.key ? "page" : undefined}
            >
              <span aria-hidden="true">{link.glyph}</span>{link.label}
            </Link>
          ))}
        </nav>
        <SignOutButton />
        <div className={styles.accountRailNote}>
          <span>VOYAGE NOTE</span>
          <p>Your journeys, preferences and travel essentials in one place.</p>
        </div>
      </aside>

      <div className={styles.accountMain}>
        <header className={styles.accountHeader}>
          <p className={styles.eyebrow}>{eyebrow}</p>
          <h1>{title}</h1>
          <p>{description}</p>
        </header>
        {children}
      </div>
    </div>
  );
}
