
// FILE: src/lib/design-tokens.ts

export const VOYAGE_BRAND = {
  name: "VOYAGE",
  tagline: "Travel, thoughtfully planned",
} as const;

/* =========================================
   LIGHT THEME COLOURS
   ========================================= */

export const VOYAGE_COLORS = {
  ivory: "#F4EFE6",
  forest: "#092D29",
  copper: "#F45B16",
  champagne: "#B89A72",

  surface: "#F4EFE6",
  surfaceSecondary: "#EDE7DC",
  surfaceElevated: "#FFFDFA",

  textPrimary: "#092D29",
  textSecondary: "#64716B",
  textMuted: "#929991",

  border: "#E4E0D7",
  borderStrong: "#D4CEC2",

  success: "#26734D",
  warning: "#B97928",
  error: "#B94A42",
} as const;

/* =========================================
   DARK THEME COLOURS
   ========================================= */

export const VOYAGE_DARK_COLORS = {
  /* Midnight Luxury — official VOYAGE dark identity */
  midnight: "#0B1220",
  navy: "#141E2E",
  surface: "#1B2738",
  champagne: "#D6C6A5",
  silver: "#B5BFCD",
  textPrimary: "#EDE6D6",
  textSecondary: "#B5BFCD",
  textMuted: "#8996A9",
  border: "rgba(214, 198, 165, 0.15)",
  borderStrong: "rgba(214, 198, 165, 0.27)",
  success: "#8EBAA6",
  warning: "#D6C6A5",
  error: "#D88F8F",
} as const;

/* =========================================
   TYPOGRAPHY
   ========================================= */

export const VOYAGE_TYPOGRAPHY = {
  interface: "Satoshi",
  editorial: "Canela",

  weights: {
    light: 300,
    regular: 400,
    medium: 500,
    semibold: 600,
    bold: 700,
  },

  sizes: {
    display: "clamp(2.75rem, 5.5vw, 5rem)",
    pageHeading: "clamp(2rem, 3.5vw, 3.25rem)",
    sectionHeading: "clamp(1.4rem, 2vw, 2rem)",
    body: "1rem",
    small: "0.875rem",
    caption: "0.75rem",
  },
} as const;

/* =========================================
   SPACING
   ========================================= */

export const VOYAGE_SPACING = {
  pagePadding: "clamp(1.25rem, 4vw, 4.5rem)",
  sectionGap: "4rem",
  cardGap: "1.25rem",
} as const;

/* =========================================
   BORDER RADIUS
   ========================================= */

export const VOYAGE_RADIUS = {
  small: "0.625rem",
  medium: "1rem",
  large: "1.5rem",
  extraLarge: "2rem",
  pill: "999px",
} as const;

/* =========================================
   MOTION
   ========================================= */

export const VOYAGE_MOTION = {
  duration: {
    micro: 150,
    interaction: 220,
    component: 320,
    page: 360,
    cinematic: 8000,
  },

  easing: {
    standard: "cubic-bezier(0.22, 1, 0.36, 1)",
    entrance: "cubic-bezier(0.16, 1, 0.3, 1)",
    exit: "cubic-bezier(0.4, 0, 1, 1)",
  },
} as const;

/* =========================================
   NAVIGATION
   ========================================= */

export const VOYAGE_NAVIGATION = [
  { label: "Home", href: "/", icon: "house" },
  { label: "Explore", href: "/explore", icon: "compass" },
  { label: "Stays", href: "/stays", icon: "bed-double" },
  { label: "Plan", href: "/plan", icon: "route" },
  { label: "Trips", href: "/trips", icon: "luggage" },
  { label: "Maps", href: "/maps", icon: "map" },
] as const;
