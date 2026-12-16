"use client";

import { useCallback, useEffect, useState, type ReactNode } from "react";
import { usePathname } from "next/navigation";
import PrimaryNavigation from "@/components/navigation/PrimaryNavigation";
import GlobalAIChat, { isHiddenRoute } from "@/components/ai/GlobalAIChat";
import AuthExperience from "@/app/login/AuthExperience";
import styles from "./AppShell.module.css";

export default function AppShell({ children }: { children: ReactNode }) {
  const [authOpen, setAuthOpen] = useState(false);
  const assistantVisible = !isHiddenRoute(usePathname() ?? "/");

  const closeAuth = useCallback(() => setAuthOpen(false), []);

  // Any page can ask for the sign-in modal (e.g. "Save to Trips" while signed out)
  // without navigating away and losing what the person was doing.
  useEffect(() => {
    const open = () => setAuthOpen(true);
    window.addEventListener("voyage:open-auth", open);
    return () => window.removeEventListener("voyage:open-auth", open);
  }, []);

  return (
    <div className={styles.shell}>
      <PrimaryNavigation onOpenAuth={() => setAuthOpen(true)} />

      <main
        className={[styles.main, assistantVisible ? styles.mainWithAssistant : ""].filter(Boolean).join(" ")}
        data-ai-scroll-content
      >
        {children}
      </main>

      <GlobalAIChat />

      {authOpen && (
        <AuthExperience
          modal
          onClose={closeAuth}
        />
      )}
    </div>
  );
}
