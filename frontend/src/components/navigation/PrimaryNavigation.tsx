// FILE: src/components/navigation/PrimaryNavigation.tsx

"use client";

import { useEffect, useMemo, useRef, useState, type FormEvent, type ReactNode } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import styles from "./PrimaryNavigation.module.css";

type IconName =
  | "home"
  | "compass"
  | "stays"
  | "plan"
  | "trips"
  | "maps"
  | "search"
  | "notifications"
  | "profile"
  | "calendar"
  | "arrow"
  | "close"
  | "settings"
  | "sparkle"
  | "menu";

type SearchCategory = "Page" | "Destination" | "Stay" | "Action";

type SearchSuggestion = {
  title: string;
  subtitle: string;
  category: SearchCategory;
  href?: string;
  action?: "notifications";
};

const searchItems: SearchSuggestion[] = [
  { title: "Home", subtitle: "Your travel dashboard", category: "Page", href: "/" },
  { title: "Explore destinations", subtitle: "Discover places and experiences", category: "Page", href: "/explore" },
  { title: "Find stays", subtitle: "Hotels, villas and unique stays", category: "Page", href: "/stays" },
  { title: "Plan a journey", subtitle: "Open the trip planning studio", category: "Action", href: "/plan" },
  { title: "My trips", subtitle: "Manage upcoming and completed journeys", category: "Page", href: "/trips" },
  { title: "Journey maps", subtitle: "Explore routes and itinerary stops", category: "Page", href: "/maps" },
  { title: "Settings", subtitle: "Preferences, appearance and account", category: "Page", href: "/settings" },
  { title: "Appearance settings", subtitle: "Change light, dark or system theme", category: "Action", href: "/settings#appearance" },
  { title: "Account settings", subtitle: "Manage profile and account preferences", category: "Action", href: "/settings#account" },
  { title: "Notifications", subtitle: "Open your journey updates", category: "Action", action: "notifications" },
  { title: "Kyoto, Japan", subtitle: "Culture · Temples · Slow travel", category: "Destination", href: "/explore/kyoto" },
  { title: "Bali, Indonesia", subtitle: "Island escapes · Villas · Nature", category: "Destination", href: "/explore/bali" },
  { title: "Amalfi Coast, Italy", subtitle: "Coastal escapes · Food · Views", category: "Destination", href: "/explore/amalfi-coast" },
  { title: "Jaipur, India", subtitle: "Forts · Palaces · Bazaars", category: "Destination", href: "/explore/jaipur" },
  { title: "Kerala Backwaters, India", subtitle: "Houseboats · Nature", category: "Destination", href: "/explore/kerala-backwaters" },
  { title: "Ladakh, India", subtitle: "Mountains · Monasteries", category: "Destination", href: "/explore/ladakh" },
  { title: "Goa, India", subtitle: "Beaches · Food", category: "Destination", href: "/explore/goa" },
  { title: "Boutique hotels", subtitle: "Distinctive places to stay", category: "Stay", href: "/stays?search=Boutique" },
  { title: "Private villas", subtitle: "Space, privacy and character", category: "Stay", href: "/stays?search=Villa" },
  { title: "Mountain cabins", subtitle: "Quiet stays surrounded by nature", category: "Stay", href: "/stays?search=Nature" },
];

const navigationItems: { label: string; href: string; icon: IconName }[] = [
  { label: "Home", href: "/", icon: "home" },
  { label: "Explore", href: "/explore", icon: "compass" },
  { label: "Stays", href: "/stays", icon: "stays" },
  { label: "Plan", href: "/plan", icon: "plan" },
  { label: "Trips", href: "/trips", icon: "trips" },
  { label: "Maps", href: "/maps", icon: "maps" },
];

function NavigationIcon({ name }: { name: IconName }) {
  const common = {
    width: 19,
    height: 19,
    viewBox: "0 0 24 24",
    fill: "none",
    stroke: "currentColor",
    strokeWidth: 1.7,
    strokeLinecap: "round" as const,
    strokeLinejoin: "round" as const,
    "aria-hidden": true as const,
  };

  const paths: Record<IconName, ReactNode> = {
    home: <><path d="m3 10 9-7 9 7"/><path d="M5 9v12h14V9"/><path d="M9 21v-7h6v7"/></>,
    compass: <><circle cx="12" cy="12" r="9"/><path d="m15.5 8.5-2.2 4.8-4.8 2.2 2.2-4.8 4.8-2.2Z"/></>,
    stays: <><path d="M3 21V8a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2v13"/><path d="M3 14h18"/><path d="M7 10h3v4H7zM14 10h3v4h-3z"/></>,
    plan: <><rect x="3" y="5" width="18" height="16" rx="2"/><path d="M16 3v4M8 3v4M3 10h18M8 14h3M8 17h6"/></>,
    trips: <><rect x="3" y="7" width="18" height="14" rx="2"/><path d="M8 7V5a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/><path d="M3 12h18M10 12v2h4v-2"/></>,
    maps: <><path d="m3 6 6-3 6 3 6-3v15l-6 3-6-3-6 3V6Z"/><path d="M9 3v15M15 6v15"/></>,
    search: <><circle cx="10.8" cy="10.8" r="6.8"/><path d="m16 16 5 5"/></>,
    notifications: <><path d="M18 9a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9Z"/><path d="M10 21h4"/></>,
    profile: <><circle cx="12" cy="8" r="4"/><path d="M4 21a8 8 0 0 1 16 0"/></>,
    calendar: <><rect x="3" y="5" width="18" height="16" rx="2"/><path d="M16 3v4M8 3v4M3 10h18"/></>,
    arrow: <path d="M5 12h14m-6-6 6 6-6 6"/>,
    close: <path d="m18 6-12 12M6 6l12 12"/>,
    menu: <><path d="M4 7h16M4 12h16M4 17h16"/></>,
    settings: <><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.9l.1.1-1.7 2.9-.2-.1a1.7 1.7 0 0 0-1.8-.2 1.7 1.7 0 0 0-1 1.5v.2h-3.3v-.2a1.7 1.7 0 0 0-1-1.5 1.7 1.7 0 0 0-1.8.2l-.2.1-1.7-2.9.1-.1a1.7 1.7 0 0 0 .3-1.9 1.7 1.7 0 0 0-1.5-1H5.8v-3.3H6a1.7 1.7 0 0 0 1.5-1 1.7 1.7 0 0 0-.3-1.9l-.1-.1 1.7-2.9.2.1a1.7 1.7 0 0 0 1.8.2 1.7 1.7 0 0 0 1-1.5v-.2h3.3v.2a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.2l.2-.1 1.7 2.9-.1.1a1.7 1.7 0 0 0-.3 1.9 1.7 1.7 0 0 0 1.5 1h.2V14H21a1.7 1.7 0 0 0-1.6 1Z"/></>,
    sparkle: <><path d="m12 2 1.5 6.5L20 10l-6.5 1.5L12 18l-1.5-6.5L4 10l6.5-1.5L12 2Z"/><path d="m19 16 .8 2.2L22 19l-2.2.8L19 22l-.8-2.2L16 19l2.2-.8L19 16Z"/></>,
  };

  return <svg {...common}>{paths[name]}</svg>;
}

function NavigationItems({ mobile = false }: { mobile?: boolean }) {
  const pathname = usePathname();

  return (
    <>
      {navigationItems.map((item) => {
        const isActive = pathname === item.href || (item.href !== "/" && pathname.startsWith(`${item.href}/`));
        return (
          <Link
            key={item.label}
            href={item.href}
            className={`${styles.navItem} ${isActive ? styles.active : ""} ${mobile ? styles.mobileItem : ""}`}
            aria-current={isActive ? "page" : undefined}
          >
            <NavigationIcon name={item.icon} />
            <span className={styles.navLabel}>{item.label}</span>
          </Link>
        );
      })}
    </>
  );
}

export default function PrimaryNavigation({
  onOpenAuth,
}: {
  onOpenAuth: () => void;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const [searchOpen, setSearchOpen] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [activeUtility, setActiveUtility] = useState<"notifications" | null>(null);
  const [authenticated, setAuthenticated] = useState(false);
  const desktopSearchRef = useRef<HTMLInputElement>(null);
  const mobileSearchRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    let active = true;
    const supabase = createClient();
    void supabase.auth.getSession().then(({ data }) => {
      if (active) setAuthenticated(Boolean(data.session));
    });
    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, session) => {
      setAuthenticated(Boolean(session));
    });

    return () => {
      active = false;
      subscription.unsubscribe();
    };
  }, []);

  const filteredItems = useMemo(() => {
    const query = searchQuery.trim().toLowerCase();
    if (!query) return searchItems.slice(0, 8);
    return searchItems.filter((item) =>
      `${item.title} ${item.subtitle} ${item.category}`.toLowerCase().includes(query),
    );
  }, [searchQuery]);

  useEffect(() => {
    if (!searchOpen) return;
    if (window.matchMedia("(max-width: 900px)").matches) {
      mobileSearchRef.current?.focus();
    } else {
      desktopSearchRef.current?.focus();
    }
  }, [searchOpen]);

  useEffect(() => {
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        setMobileMenuOpen(false);
        setSearchOpen(false);
        setActiveUtility(null);
      }
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        setSearchOpen(true);
        setActiveUtility(null);
      }
    }
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, []);

  function openSearch() {
    setSearchOpen(true);
    setActiveUtility(null);
  }

  function goToItem(item: SearchSuggestion) {
    if (item.action === "notifications") {
      setActiveUtility("notifications");
      setSearchOpen(false);
      return;
    }
    if (item.href) router.push(item.href);
    setSearchOpen(false);
    setSearchQuery("");
  }

  function submitSearch(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const query = searchQuery.trim();
    if (!query) return;

    const exactOrFirstMatch = filteredItems[0];
    if (exactOrFirstMatch) {
      goToItem(exactOrFirstMatch);
      return;
    }
    router.push(`/explore?search=${encodeURIComponent(query)}`);
    setSearchOpen(false);
  }

  return (
    <>
      <header className={styles.header}>
        <div className={styles.headerInner}>
          <Link href="/" className={styles.wordmark} aria-label="VOYAGE Home">
            <span className={styles.wordmarkName}>VOYAGE</span>
          </Link>

          <nav className={styles.desktopNavigation} aria-label="Main navigation">
            <NavigationItems />
          </nav>

          <div className={styles.headerActions}>
            <form className={styles.headerSearch} onSubmit={submitSearch} role="search">
              <button type="button" className={styles.searchIconButton} onClick={openSearch} aria-label="Open VOYAGE command search">
                <NavigationIcon name="search" />
              </button>
              <input
                ref={desktopSearchRef}
                value={searchQuery}
                onChange={(event) => { setSearchQuery(event.target.value); setSearchOpen(true); setActiveUtility(null); }}
                onFocus={() => { setSearchOpen(true); setActiveUtility(null); }}
                placeholder="Search or jump to…"
                aria-label="Search pages, destinations, stays and actions"
              />
            </form>

            <div className={styles.utilities}>
              <button
                type="button"
                className={styles.mobileMenuButton}
                onClick={() => setMobileMenuOpen(true)}
                aria-label="Open navigation menu"
                aria-expanded={mobileMenuOpen}
                aria-controls="voyage-mobile-drawer"
              >
                <NavigationIcon name="menu" />
              </button>
              <button type="button" className={styles.mobileSearchButton} onClick={openSearch} aria-label="Search">
                <NavigationIcon name="search" />
              </button>
              <button
                type="button"
                className={styles.utilityButton}
                onClick={() => setActiveUtility((current) => current === "notifications" ? null : "notifications")}
                aria-label="Notifications"
                aria-expanded={activeUtility === "notifications"}
              >
                <NavigationIcon name="notifications" />
              </button>
              {authenticated ? (
                <Link href="/profile" className={styles.authTrigger}>
                  My Account
                </Link>
              ) : (
                <button
                  type="button"
                  className={styles.authTrigger}
                  onClick={() => {
                    setActiveUtility(null);
                    setSearchOpen(false);
                    onOpenAuth();
                  }}
                >
                  Sign In
                </button>
              )}
              <Link href="/settings" className={styles.profileButton} aria-label="Open profile and settings" onClick={() => setActiveUtility(null)}>
                <NavigationIcon name="profile" />
              </Link>
            </div>
          </div>
        </div>

        {searchOpen && (
          <>
            <button type="button" className={styles.dismissLayer} onClick={() => setSearchOpen(false)} aria-label="Close search" />
            <section className={styles.searchPanel} role="dialog" aria-label="VOYAGE command search">
              <div className={styles.searchPanelTop}>
                <div>
                  <span className={styles.panelEyebrow}>VOYAGE COMMAND</span>
                  <h2>{searchQuery.trim() ? "Search results" : "Where would you like to go?"}</h2>
                  <p>Find a page, destination, stay or action.</p>
                </div>
                <button type="button" className={styles.closeButton} onClick={() => setSearchOpen(false)} aria-label="Close search">
                  <NavigationIcon name="close" />
                </button>
              </div>

              <form className={styles.mobileSearchForm} onSubmit={submitSearch}>
                <NavigationIcon name="search" />
                <input ref={mobileSearchRef} value={searchQuery} onChange={(event) => setSearchQuery(event.target.value)} placeholder="Search VOYAGE…" aria-label="Search VOYAGE" />
                <button type="submit" aria-label="Submit search"><NavigationIcon name="arrow" /></button>
              </form>

              <div className={styles.suggestionList}>
                {filteredItems.length ? filteredItems.map((item) => (
                  <button type="button" key={`${item.category}-${item.title}`} className={styles.suggestion} onClick={() => goToItem(item)}>
                    <span className={styles.suggestionIcon}>
                      <NavigationIcon name={item.category === "Stay" ? "stays" : item.category === "Destination" ? "compass" : item.action === "notifications" ? "notifications" : item.title.toLowerCase().includes("setting") ? "settings" : item.title.toLowerCase().includes("map") ? "maps" : item.title.toLowerCase().includes("trip") ? "trips" : "calendar"} />
                    </span>
                    <span className={styles.suggestionCopy}>
                      <strong>{item.title}</strong>
                      <small>{item.subtitle}</small>
                    </span>
                    <span className={styles.suggestionCategory}>{item.category}</span>
                    <NavigationIcon name="arrow" />
                  </button>
                )) : (
                  <div className={styles.noSuggestions}>
                    <span>No exact match found.</span>
                    <button type="button" onClick={() => { router.push(`/explore?search=${encodeURIComponent(searchQuery.trim())}`); setSearchOpen(false); }}>
                      Search destinations for “{searchQuery}”
                    </button>
                  </div>
                )}
              </div>
              <div className={styles.searchPanelFooter}>
                <span>Pages · Destinations · Stays · Actions</span>
                <span>ESC to close</span>
              </div>
            </section>
          </>
        )}

        {activeUtility === "notifications" && (
          <div className={styles.utilityPanel} role="status">
            <strong>You&apos;re all caught up.</strong>
            <p>Trip reminders, booking updates and travel alerts will appear here.</p>
          </div>
        )}
      </header>

      {mobileMenuOpen && (
        <div className={styles.mobileDrawerLayer}>
          <button
            type="button"
            className={styles.mobileDrawerBackdrop}
            onClick={() => setMobileMenuOpen(false)}
            aria-label="Close navigation menu"
          />
          <aside
            id="voyage-mobile-drawer"
            className={styles.mobileDrawer}
            role="dialog"
            aria-modal="true"
            aria-label="VOYAGE navigation"
          >
            <div className={styles.drawerHeader}>
              <div>
                <span className={styles.drawerEyebrow}>YOUR JOURNEY, BEAUTIFULLY PLANNED</span>
                <span className={styles.drawerWordmark}>VOYAGE</span>
              </div>
              <button
                type="button"
                className={styles.drawerClose}
                onClick={() => setMobileMenuOpen(false)}
                aria-label="Close navigation menu"
              >
                <NavigationIcon name="close" />
              </button>
            </div>
            <p className={styles.drawerSectionLabel}>DISCOVER</p>
            <nav className={styles.drawerNavigation} aria-label="Mobile main navigation">
              {navigationItems.map((item, index) => {
                const isActive = pathname === item.href || (item.href !== "/" && pathname.startsWith(`${item.href}/`));
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    className={`${styles.drawerLink} ${isActive ? styles.drawerLinkActive : ""}`}
                    aria-current={isActive ? "page" : undefined}
                    onClick={() => setMobileMenuOpen(false)}
                  >
                    <span className={styles.drawerLinkIcon}><NavigationIcon name={item.icon} /></span>
                    <span className={styles.drawerLinkLabel}>{item.label}</span>
                    <span className={styles.drawerLinkNumber}>{String(index + 1).padStart(2, "0")}</span>
                    <NavigationIcon name="arrow" />
                  </Link>
                );
              })}
            </nav>
            <div className={styles.drawerFooter}>
              <div className={styles.drawerFooterMark}><NavigationIcon name="sparkle" /></div>
              <div>
                <strong>Make room for wonder.</strong>
                <span>Your next story starts somewhere new.</span>
              </div>
            </div>
            {authenticated ? (
              <Link href="/profile" className={styles.drawerAuth} onClick={() => setMobileMenuOpen(false)}>
                My Account
                <NavigationIcon name="arrow" />
              </Link>
            ) : (
              <button
                type="button"
                className={styles.drawerAuth}
                onClick={() => {
                  setMobileMenuOpen(false);
                  onOpenAuth();
                }}
              >
                Sign In / Create Account
                <NavigationIcon name="arrow" />
              </button>
            )}
            <Link href="/settings" className={styles.drawerSettings} onClick={() => setMobileMenuOpen(false)}>
              <NavigationIcon name="settings" />
              <span>Settings & preferences</span>
              <NavigationIcon name="arrow" />
            </Link>
          </aside>
        </div>
      )}

      <nav className={styles.mobileNavigation} aria-label="Mobile navigation">
        <NavigationItems mobile />
      </nav>
    </>
  );
}
