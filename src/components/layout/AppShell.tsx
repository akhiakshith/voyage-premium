"use client";

import { useState, type ReactNode } from "react";
import PrimaryNavigation from "@/components/navigation/PrimaryNavigation";
import GlobalAIChat from "@/components/ai/GlobalAIChat";
import AuthExperience from "@/app/login/AuthExperience";
import styles from "./AppShell.module.css";

export default function AppShell({ children }: { children: ReactNode }) {
  const [authOpen, setAuthOpen] = useState(false);

  return (
    <div className={styles.shell}>
      <PrimaryNavigation onOpenAuth={() => setAuthOpen(true)} />

      <main className={styles.main} data-ai-scroll-content>
        {children}
        <GlobalAIChat />
      </main>

      {authOpen && (
        <AuthExperience
          modal
          onClose={() => setAuthOpen(false)}
        />
      )}
    </div>
  );
}
