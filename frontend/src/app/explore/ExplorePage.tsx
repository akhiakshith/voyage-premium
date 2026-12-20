
// FILE: src/app/explore/ExplorePage.tsx

"use client";

import { useEffect, useMemo, useState, type FormEvent } from "react";
import { listSavedItems, removeSavedItem, saveSavedItem } from "@/lib/supabase/data";
import { useRouter, useSearchParams } from "next/navigation";
import styles from "./explore.module.css";
import FolderPanel from "@/components/folders/FolderPanel";
import { PlacesForPlan } from "@/components/plan/PlanContext";
import Link from "next/link";
import { destinations } from "@/lib/catalogue";
import { destinationFacts, formatBudget, formatMonths, MONTH_LONG } from "@/lib/catalogueFacts";

const categories = [
  { name: "Beaches", symbol: "♧" },
  { name: "Mountains", symbol: "△" },
  { name: "City Escapes", symbol: "⌂" },
  { name: "Nature & Wildlife", symbol: "♧" },
  { name: "Culture & Heritage", symbol: "⌘" },
  { name: "Adventure", symbol: "◇" },
  { name: "Food Trails", symbol: "♨" },
  { name: "Wellness Retreats", symbol: "✳" },
];

const sidebarItems = [
  { label: "All Destinations", symbol: "◎" },
  { label: "India", symbol: "◈" },
  { label: "Trending Now", symbol: "⌁" },
  { label: "By Interest", symbol: "♡" },
  { label: "By Season", symbol: "▦" },
  { label: "Hidden Gems", symbol: "◇" },
  { label: "Experiences", symbol: "✳" },
];

const destinationsCatalog = destinations.slice(0, 6).map((item) => item.name); // legacy numeric saved keys 1-6

type SortMode = "Featured" | "A–Z" | "Saved first";

function ExploreContent({ initialSearch }: { initialSearch: string }) {
  const router = useRouter();
  const [query, setQuery] = useState(initialSearch);
  const [activeCategory, setActiveCategory] = useState("All Destinations");
  const [sortMode, setSortMode] = useState<SortMode>("Featured");
  const [month, setMonth] = useState(0);
  const [maxBudget, setMaxBudget] = useState(0);
  const [saved, setSaved] = useState<string[]>([]);
  const [savedRows, setSavedRows] = useState<{id:string;item_key:string}[]>([]);
  const [saveError, setSaveError] = useState("");

  useEffect(() => { let active = true; void listSavedItems().then((rows) => { if (!active) return; const destinations = rows.filter((row) => row.item_type === "destination"); setSavedRows(destinations.map((row) => ({id:row.id,item_key:row.item_key}))); setSaved(destinations.map((row) => { const legacy = Number(row.item_key); return Number.isFinite(legacy) && legacy > 0 ? (destinationsCatalog[legacy - 1] ?? row.item_key) : row.item_key; })); }).catch(() => { /* Browsing remains available while signed out. */ }); return () => { active = false; }; }, []);
  const [showAll, setShowAll] = useState(false);

  const filteredDestinations = useMemo(() => {
    let result = [...destinations];

    if (activeCategory !== "All Destinations" && activeCategory !== "Trending Now") {
      result = result.filter((destination) =>
        activeCategory === "India"
          ? destination.country === "India"
          : destination.tags.includes(activeCategory) ||
            destination.category === activeCategory
      );
    }

    if (month) result = result.filter((destination) => destinationFacts[destination.slug]?.months.includes(month));
    if (maxBudget) result = result.filter((destination) => (destinationFacts[destination.slug]?.budget[0] ?? Infinity) <= maxBudget);

    if (query.trim()) {
      const search = query.toLowerCase();

      result = result.filter((destination) =>
        [
          destination.name,
          destination.country,
          destination.category,
          destination.description,
          ...destination.tags,
        ]
          .join(" ")
          .toLowerCase()
          .includes(search)
      );
    }

    if (sortMode === "A–Z") {
      result.sort((a, b) => a.name.localeCompare(b.name));
    }

    if (sortMode === "Saved first") {
      result.sort(
        (a, b) => Number(saved.includes(b.name)) - Number(saved.includes(a.name))
      );
    }

    return result;
  }, [activeCategory, query, sortMode, saved, month, maxBudget]);

  const visibleDestinations = showAll
    ? filteredDestinations
    : filteredDestinations.slice(0, 4);

  async function toggleSaved(name: string) {
    const destination = destinations.find((item) => item.name === name);
    if (!destination) return;
    setSaveError("");
    try {
      const existing = savedRows.find((row) => row.item_key === destination.name || row.item_key === String(destination.id));
      if (existing) {
        await removeSavedItem(existing.id);
        setSavedRows((rows) => rows.filter((row) => row.id !== existing.id));
        setSaved((rows) => rows.filter((item) => item !== destination.name));
      } else {
        const row = await saveSavedItem({ item_type: "destination", item_key: destination.name, title: destination.name, subtitle: destination.country + " · " + destination.category, metadata: { description: destination.description, image: destination.image } });
        setSavedRows((rows) => [...rows, { id: row.id, item_key: row.item_key }]);
        setSaved((rows) => [...rows, destination.name]);
      }
    } catch (error) {
      setSaveError(error instanceof Error ? error.message : "Sign in to save destinations.");
    }
  }

  function chooseCategory(category: string) {
    setActiveCategory(category);
    setShowAll(false);
  }

  function handleSidebarSelection(label: string) {
    if (label === "By Interest") {
      setActiveCategory("All Destinations");
      document.getElementById("explore-categories")?.scrollIntoView({ behavior: "smooth", block: "start" });
      return;
    }

    if (label === "By Season") {
      document.querySelector("[data-explore-hero]")?.scrollIntoView({ behavior: "smooth", block: "start" });
      return;
    }

    if (label === "Experiences") {
      setActiveCategory("Adventure");
      setShowAll(true);
      return;
    }

    chooseCategory(label);
  }

  function submitSearch(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setActiveCategory("All Destinations");
    setShowAll(true);
  }

  return (
    <div className={styles.explorePage}>
      <aside className={styles.sidebar}>
        <div className={styles.sidebarHeading}>
          <span className={styles.eyebrow}>DISCOVER · PLAN · EXPERIENCE</span>
          <h1>Explore</h1>
        </div>

        <nav className={styles.sideNavigation} aria-label="Explore categories">
          {sidebarItems.map((item) => (
            <button
              key={item.label}
              type="button"
              className={`${styles.sideItem} ${
                activeCategory === item.label ? styles.sideItemActive : ""
              }`}
              onClick={() => handleSidebarSelection(item.label)}
            >
              <span className={styles.sideIcon}>{item.symbol}</span>
              {item.label}
            </button>
          ))}
        </nav>

        <div className={styles.sidebarFeature}>
          <div className={styles.sidebarFeatureImage} />
          <div className={styles.sidebarFeatureContent}>
            <span>VOYAGE AI</span>
            <h3>Not Sure Where to Go?</h3>
            <p>Let us suggest a journey that feels like you.</p>
            <button type="button" onClick={() => router.push("/plan")}>
              Try AI Explorer <span>→</span>
            </button>
          </div>
        </div>

        <FolderPanel />
      </aside>

      <div className={styles.mainContent}>
        <PlacesForPlan />
        <section className={styles.hero} data-explore-hero>
          <div className={styles.heroImage} />
          <div className={styles.heroContent}>
            <span className={styles.eyebrow}>EXPLORE DESTINATIONS</span>
            <h2>
              Find Your
              <br />
              Next Escape
            </h2>
            <p>
              From iconic cities to hidden getaways,
              <br className={styles.desktopBreak} />
              discover places that match your travel style.
            </p>

            <form className={styles.searchForm} onSubmit={submitSearch}>
              <span className={styles.searchIcon}>⌕</span>
              <input
                id="explore-search"
                type="search"
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                placeholder="Where do you want to go?"
                aria-label="Search destinations"
              />
              <button type="submit" className={styles.searchSubmit}>
                Explore <span>→</span>
              </button>
            </form>

          </div>
        </section>

        <section className={styles.categorySection} id="explore-categories">
          <div className={styles.sectionHeading}>
            <h2>Popular Categories</h2>
            <span className={styles.headingRule} />
            <button
              type="button"
              onClick={() => chooseCategory("All Destinations")}
            >
              View all <span>→</span>
            </button>
          </div>

          <div className={styles.categoryGrid}>
            {categories.map((category) => (
              <button
                type="button"
                key={category.name}
                onClick={() => chooseCategory(category.name)}
                className={`${styles.categoryCard} ${
                  activeCategory === category.name
                    ? styles.categoryCardActive
                    : ""
                }`}
              >
                <span>{category.symbol}</span>
                <small>{category.name}</small>
              </button>
            ))}
          </div>
        </section>

        <section className={styles.trendingSection}>
          <div className={styles.sectionHeading}>
            <h2>
              {activeCategory === "All Destinations"
                ? "Featured Destinations"
                : activeCategory}
            </h2>

            <span className={styles.headingRule} />

            <div className={styles.sortControls}>
              {(["Featured", "A–Z", "Saved first"] as SortMode[]).map(
                (mode) => (
                  <button
                    type="button"
                    key={mode}
                    onClick={() => setSortMode(mode)}
                    className={sortMode === mode ? styles.sortActive : ""}
                  >
                    {mode}
                  </button>
                )
              )}
            </div>
          </div>

          <div className={styles.planFilters}>
            <label>
              <span>Going in</span>
              <select value={month} onChange={(event) => { setMonth(Number(event.target.value)); setShowAll(true); }}>
                <option value={0}>Any month</option>
                {MONTH_LONG.map((name, index) => <option key={name} value={index + 1}>{name}</option>)}
              </select>
            </label>
            <label>
              <span>Daily budget per person</span>
              <select value={maxBudget} onChange={(event) => { setMaxBudget(Number(event.target.value)); setShowAll(true); }}>
                <option value={0}>Any budget</option>
                <option value={5000}>Up to ₹5,000</option>
                <option value={10000}>Up to ₹10,000</option>
                <option value={20000}>Up to ₹20,000</option>
              </select>
            </label>
            {(month > 0 || maxBudget > 0) && <button type="button" onClick={() => { setMonth(0); setMaxBudget(0); }}>Clear</button>}
          </div>

          {saveError && <p className={styles.emptyState} role="alert">{saveError}</p>}

          {visibleDestinations.length > 0 ? (
            <div className={styles.destinationGrid}>
              {visibleDestinations.map((destination) => (
                <article className={styles.destinationCard} key={destination.id}>
                  <div
                    className={styles.destinationImage}
                    style={{
                      backgroundImage: destination.image
                        ? `linear-gradient(180deg, transparent 35%, rgba(0,0,0,.68) 100%), url("${destination.image}")`
                        : `linear-gradient(180deg, transparent 35%, rgba(0,0,0,.55) 100%), linear-gradient(135deg, hsl(${(destination.id * 47) % 360} 28% 30%), hsl(${(destination.id * 47 + 40) % 360} 32% 22%))`,
                    }}
                  >
                    <Link
                      href={`/explore/${destination.slug}`}
                      className={styles.cardLink}
                      aria-label={`View ${destination.name}, ${destination.country}`}
                    />
                    <button
                      type="button"
                      className={`${styles.saveButton} ${
                        saved.includes(destination.name) ? styles.saved : ""
                      }`}
                      onClick={() => toggleSaved(destination.name)}
                      aria-label={
                        saved.includes(destination.name)
                          ? `Remove ${destination.name} from saved destinations`
                          : `Save ${destination.name}`
                      }
                      aria-pressed={saved.includes(destination.name)}
                    >
                      {saved.includes(destination.name) ? "♥" : "♡"}
                    </button>

                    <div className={styles.destinationInfo}>
                      <span>{destination.country.toUpperCase()} · {destination.category.toUpperCase()}</span>
                      <h3>{destination.name}</h3>
                      <p>{destination.description}</p>
                      {destinationFacts[destination.slug] && (
                        <p className={styles.cardFacts}>{formatMonths(destinationFacts[destination.slug].months)} · {formatBudget(destinationFacts[destination.slug].budget)}/day</p>
                      )}
                    </div>

                    <button
                      type="button"
                      className={styles.destinationArrow}
                      aria-label={`Plan a trip to ${destination.name}`}
                      title={`Plan a trip to ${destination.name}`}
                      onClick={() => router.push(`/plan?q=${encodeURIComponent(`Plan a 5-day trip to ${destination.name}, ${destination.country}`)}`)}
                    >
                      →
                    </button>
                  </div>
                </article>
              ))}
            </div>
          ) : (
            <div className={styles.emptyState}>
              <span>⌕</span>
              <h3>No destinations found</h3>
              <p>Try another destination or travel category.</p>
              <button
                type="button"
                onClick={() => {
                  setQuery("");
                  setActiveCategory("All Destinations");
                }}
              >
                Clear search
              </button>
            </div>
          )}

          {filteredDestinations.length > 4 && (
            <button
              type="button"
              className={styles.viewMore}
              onClick={() => setShowAll((value) => !value)}
            >
              {showAll ? "Show less" : "Discover more destinations"} <span>→</span>
            </button>
          )}
        </section>


      </div>
    </div>
  );
}

export default function ExplorePage() {
  const searchParams = useSearchParams();
  const initialSearch =
    searchParams.get("search") ?? searchParams.get("destination") ?? "";

  return (
    <ExploreContent
      key={searchParams.toString()}
      initialSearch={initialSearch}
    />
  );
}
