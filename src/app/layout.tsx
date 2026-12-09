// FILE: src/app/layout.tsx

import type { Metadata, Viewport } from "next";
import type { ReactNode } from "react";
import localFont from "next/font/local";

import "./globals.css";
import { ThemeProvider } from "@/components/theme/ThemeProvider";

/*
 * Temporary interface fallback.
 *
 * Satoshi remains available until the licensed
 * Söhne font files are added to the project.
 */

const satoshi = localFont({
  src: [
    {
      path: "../assets/fonts/satoshi/Satoshi-Variable.woff2",
      weight: "300 900",
      style: "normal",
    },
    {
      path: "../assets/fonts/satoshi/Satoshi-VariableItalic.woff2",
      weight: "300 900",
      style: "italic",
    },
  ],
  variable: "--font-satoshi",
  display: "swap",
  preload: true,
});

const siteUrl = process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000";

export const metadata: Metadata = {
  metadataBase: new URL(siteUrl),
  title: {
    default: "VOYAGE — Travel, thoughtfully planned",
    template: "%s | VOYAGE",
  },
  description:
    "Discover extraordinary destinations, find unique stays, and plan meaningful journeys with VOYAGE.",
  applicationName: "VOYAGE",
  openGraph: {
    title: "VOYAGE — Travel, thoughtfully planned",
    description:
      "Discover extraordinary destinations, find unique stays, and plan meaningful journeys with VOYAGE.",
    siteName: "VOYAGE",
    type: "website",
  },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#F4EFE6" },
    { media: "(prefers-color-scheme: dark)", color: "#0B1220" },
  ],
};

const themeBootstrap = `
(function () {
  try {
    if (sessionStorage.getItem("voyage-intro-seen") === "true") {
      document.documentElement.dataset.voyageIntroSeen = "true";
    }
  } catch (_) {}

  try {
    var preference = localStorage.getItem("voyage-theme") || "light";

    var resolved = preference === "system"
      ? (window.matchMedia("(prefers-color-scheme: dark)").matches
          ? "dark"
          : "light")
      : (preference === "dark" ? "dark" : "light");

    document.documentElement.dataset.theme = resolved;
    document.documentElement.style.colorScheme = resolved;
  } catch (_) {}
})();
`;

export default function RootLayout({
  children,
}: Readonly<{
  children: ReactNode;
}>) {
  return (
    <html data-scroll-behavior="smooth"
      lang="en"
      className={satoshi.variable}
      suppressHydrationWarning
    >
      <head>
        <script
          dangerouslySetInnerHTML={{
            __html: themeBootstrap,
          }}
        />
      </head>

      <body>
        <ThemeProvider>{children}</ThemeProvider>
      </body>
    </html>
  );
}
