// FILE: src/app/notifications/page.tsx

import type { Metadata } from "next";
import AppShell from "@/components/layout/AppShell";
import NotificationsContent from "./NotificationsContent";
export const metadata: Metadata = { title: "Notifications", description: "Travel reminders and updates from VOYAGE." };
export default function NotificationsPage() { return <AppShell><NotificationsContent /></AppShell>; }
