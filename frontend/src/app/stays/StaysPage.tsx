
// FILE: src/app/stays/StaysPage.tsx

"use client";

import FolderPanel from "@/components/folders/FolderPanel";
import { bookingSearchUrl, googleHotelsUrl, googleMapsSearchUrl } from "@/lib/plan/links";
import { useEffect, useMemo, useState } from "react";
import { listSavedItems, removeSavedItem, saveSavedItem } from "@/lib/supabase/data";
import { useSearchParams } from "next/navigation";
import Image from "next/image";
import Link from "next/link";
import { StaysForPlan } from "@/components/plan/PlanContext";
import { indiaStays } from "@/lib/stays/indiaStays";
import styles from "./stays.module.css";

type Stay = {
  id: number;
  name: string;
  location: string;
  category: string;
  price: number | null;
  rating: number | null;
  reviews: string;
  image: string;
  tag: string;
  website?: string;
  note?: string;
};

const sampleStays: Stay[] = [
  {
    id: 1,
    name: "The Audo",
    location: "Copenhagen, Denmark",
    category: "Hotels",
    price: 18500,
    rating: 4.92,
    reviews: "1.2k",
    image:
      "https://images.unsplash.com/photo-1611892440504-42a792e24d32?auto=format&fit=crop&w=1100&q=85",
    tag: "Design-led stay",
  },
  {
    id: 2,
    name: "Casa Cook",
    location: "Rhodes, Greece",
    category: "Resorts",
    price: 22400,
    rating: 4.96,
    reviews: "982",
    image:
      "https://images.unsplash.com/photo-1571896349842-33c89424de2d?auto=format&fit=crop&w=1100&q=85",
    tag: "Slow living",
  },
  {
    id: 3,
    name: "Villa Solara",
    location: "Ubud, Bali",
    category: "Villas",
    price: 16800,
    rating: 4.89,
    reviews: "864",
    image:
      "https://images.unsplash.com/photo-1613490493576-7fde63acd811?auto=format&fit=crop&w=1100&q=85",
    tag: "Private pool",
  },
  {
    id: 4,
    name: "Aman Kyoto",
    location: "Kyoto, Japan",
    category: "Hotels",
    price: 78500,
    rating: 4.98,
    reviews: "2.4k",
    image:
      "https://images.unsplash.com/photo-1542314831-068cd1dbfeeb?auto=format&fit=crop&w=1100&q=85",
    tag: "Editor's choice",
  },
  {
    id: 5,
    name: "The Wild Retreat",
    location: "Wayanad, India",
    category: "Unique Stays",
    price: 12900,
    rating: 4.87,
    reviews: "664",
    image:
      "https://images.unsplash.com/photo-1445019980597-93fa8acb246c?auto=format&fit=crop&w=1100&q=85",
    tag: "Nature escape",
  },
  {
    id: 6,
    name: "Casa Mami",
    location: "Amalfi Coast, Italy",
    category: "Boutique",
    price: 31200,
    rating: 4.94,
    reviews: "1.1k",
    image:
      "https://images.unsplash.com/photo-1602343168117-bb8ffe3e2e9f?auto=format&fit=crop&w=1100&q=85",
    tag: "Coastal hideaway",
  },
];

const categories = [
  { label: "All Stays", icon: "▱", value: "All Stays" },
  { label: "Hotels", icon: "▥", value: "Hotels" },
  { label: "Villas", icon: "⌂", value: "Villas" },
  { label: "Resorts", icon: "♧", value: "Resorts" },
  { label: "Homestays", icon: "⌂", value: "Homestays" },
  { label: "Apartments", icon: "▦", value: "Apartments" },
  { label: "Unique Stays", icon: "◇", value: "Unique Stays" },
];

const verifiedStays: Stay[] = indiaStays.map((v) => ({
  id: v.id,
  name: v.name,
  location: v.location,
  category: v.category,
  price: null,
  rating: null,
  reviews: "",
  image: v.image,
  tag: v.tag,
  website: v.website,
  note: v.note,
}));

const stays: Stay[] = [...sampleStays, ...verifiedStays];

const formatPrice = (price: number) =>
  `₹${price.toLocaleString("en-IN")}`;

function StaysContent({ initialSearch }: { initialSearch: string }) {
  const [activeCategory, setActiveCategory] = useState("All Stays");
  const [search, setSearch] = useState(initialSearch);
  const [saved, setSaved] = useState<number[]>([]);
  const [savedRows, setSavedRows] = useState<{id:string;item_key:string}[]>([]);
  const [saveError, setSaveError] = useState("");
  useEffect(() => { let active = true; void listSavedItems().then(rows => { if(!active)return; const stays = rows.filter(row=>row.item_type==="stay"); setSavedRows(stays.map(row=>({id:row.id,item_key:row.item_key}))); setSaved(stays.map(row=>Number(row.item_key)).filter(Number.isFinite)); }).catch(()=>{/* Signed-out browsing is allowed. */}); return ()=>{active=false;}; }, []);
  const [sort, setSort] = useState("Featured");
  const [maxBudget, setMaxBudget] = useState(100000);
  const [guests, setGuests] = useState("2 guests");
  const [checkIn, setCheckIn] = useState("");
  const [checkOut, setCheckOut] = useState("");
  const [expandedFilters, setExpandedFilters] = useState<string[]>([]);
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [selectedRating, setSelectedRating] = useState("Any rating");
  const [locationFilter, setLocationFilter] = useState("");
  const filteredStays = useMemo(() => {
    let result = stays.filter((stay) => {
      const matchesCategory =
        activeCategory === "All Stays" ||
        stay.category.toLowerCase() === activeCategory.toLowerCase();

      const searchableText = [
        stay.name,
        stay.location,
        stay.category,
        stay.tag,
      ]
        .join(" ")
        .toLowerCase();

      const matchesSearch = searchableText.includes(
        search.trim().toLowerCase(),
      );

      const matchesBudget = stay.price === null || stay.price <= maxBudget;

      const matchesLocation =
        !locationFilter ||
        stay.location.toLowerCase().includes(locationFilter.toLowerCase());

      const matchesRating =
        selectedRating === "Any rating" ||
        (stay.rating !== null && stay.rating >= Number(selectedRating));

      return (
        matchesCategory &&
        matchesSearch &&
        matchesBudget &&
        matchesLocation &&
        matchesRating
      );
    });

    if (sort === "Lowest price") {
      result = [...result].sort((a, b) => (a.price ?? Infinity) - (b.price ?? Infinity));
    } else if (sort === "Highest rated") {
      result = [...result].sort((a, b) => (b.rating ?? -1) - (a.rating ?? -1));
    } else if (sort === "Recently Added") {
      result = [...result].reverse();
    }

    return result;
  }, [
    activeCategory,
    search,
    maxBudget,
    sort,
    selectedRating,
    locationFilter,
  ]);

  async function toggleSaved(id: number) {
    const stay = stays.find((item) => item.id === id);
    if (!stay) return;
    setSaveError("");
    const existing = savedRows.find((row) => row.item_key === String(id));
    // Optimistic: flip the heart now, put it back if the server says no.
    setSaved((rows) => (existing ? rows.filter((item) => item !== id) : [...rows, id]));
    try {
      if (existing) {
        await removeSavedItem(existing.id);
        setSavedRows((rows) => rows.filter((row) => row.id !== existing.id));
      } else {
        const row = await saveSavedItem({ item_type: "stay", item_key: String(id), title: stay.name, subtitle: stay.location + " · " + stay.category, metadata: { image: stay.image, indicativePriceINR: stay.price, officialWebsite: stay.website ?? null } });
        setSavedRows((rows) => [...rows, { id: row.id, item_key: row.item_key }]);
      }
    } catch (error) {
      setSaved((rows) => (existing ? [...rows, id] : rows.filter((item) => item !== id)));
      setSaveError(error instanceof Error ? error.message : "Sign in to save stays.");
    }
  }

  function toggleFilter(name: string) {
    setExpandedFilters((current) =>
      current.includes(name)
        ? current.filter((item) => item !== name)
        : [...current, name],
    );
  }

  function clearFilters() {
    setSearch("");
    setActiveCategory("All Stays");
    setMaxBudget(100000);
    setSort("Featured");
    setSelectedRating("Any rating");
    setLocationFilter("");
    setCheckIn("");
    setCheckOut("");
    setGuests("2 guests");
  }

  function scrollToStays() {
    document.getElementById("stay-results")?.scrollIntoView({
      behavior: "smooth",
      block: "start",
    });
  }

  return (
    <div className={styles.staysPage}>
      {/* Left category sidebar */}

      <aside className={styles.categorySidebar}>
        <div className={styles.sidebarHeading}>
          <h1>Stays</h1>
          <p>Find the perfect place to stay</p>
        </div>

        <nav className={styles.categoryNavigation} aria-label="Stay categories">
          {categories.map((category) => (
            <button
              type="button"
              key={category.value}
              className={
                activeCategory === category.value
                  ? styles.categoryActive
                  : styles.categoryLink
              }
              onClick={() => setActiveCategory(category.value)}
            >
              <span>{category.icon}</span>
              {category.label}
            </button>
          ))}
        </nav>

        <FolderPanel />
      </aside>

      {/* Main discovery area */}

      <div className={styles.mainContent}>
        <StaysForPlan />
        <section className={styles.hero}>
          <div className={styles.heroImage} />
          <div className={styles.heroShade} />

          <div className={styles.heroContent}>
            <span className={styles.heroEyebrow}>VOYAGE STAYS</span>
            <h2>Find Your Perfect Stay</h2>
            <p>
              From boutique hotels to scenic villas,
              <br className={styles.desktopBreak} />
              discover stays that make your journey unforgettable.
            </p>
          </div>



          <div className={styles.heroCaption}>
            <span>THE ART OF STAYING</span>
            <span>DISCOVER · EXPERIENCE · UNWIND</span>
          </div>
        </section>

          <form
            className={styles.bookingBar}
            onSubmit={(event) => {
              event.preventDefault();
              scrollToStays();
            }}
          >
            <label className={styles.bookingField}>
              <span className={styles.bookingIcon}>⌕</span>
              <input
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                placeholder="Where do you want to stay?"
                aria-label="Destination or accommodation"
              />
            </label>

            <label className={styles.bookingField}>
              <span className={styles.bookingIcon}>▦</span>
              <span className={styles.bookingDates}>
                <span>Check-in</span>
                <input
                  type="date"
                  aria-label="Check-in date"
                  value={checkIn}
                  onChange={(event) => setCheckIn(event.target.value)}
                />
              </span>
              <span className={styles.dateSeparator}>–</span>
              <span className={styles.bookingDates}>
                <span>Check-out</span>
                <input
                  type="date"
                  aria-label="Check-out date"
                  min={checkIn || undefined}
                  value={checkOut}
                  onChange={(event) => setCheckOut(event.target.value)}
                />
              </span>
            </label>

            <label className={styles.bookingField}>
              <span className={styles.bookingIcon}>♙</span>
              <select
                aria-label="Number of guests"
                value={guests}
                onChange={(event) => setGuests(event.target.value)}
              >
                <option>1 guest</option>
                <option>2 guests</option>
                <option>3 guests</option>
                <option>4 guests</option>
                <option>5 guests</option>
                <option>6+ guests</option>
              </select>
            </label>

            <button type="submit" className={styles.bookingSubmit}>
              Search <span>→</span>
            </button>
          </form>

        {/* Stay type shortcuts */}

        <section className={styles.popularSection}>
          <div className={styles.sectionHeading}>
            <h2>Popular Stay Types</h2>
            <button
              type="button"
              onClick={() => setActiveCategory("All Stays")}
            >
              View all <span>→</span>
            </button>
          </div>

          <div className={styles.stayTypeGrid}>
            {[
              { label: "Hotels", icon: "▱" },
              { label: "Villas", icon: "⌂" },
              { label: "Resorts", icon: "♧" },
              { label: "Homestays", icon: "⌂" },
              { label: "Apartments", icon: "▦" },
              { label: "Unique Stays", icon: "◇" },
            ].map((item) => (
              <button
                type="button"
                key={item.label}
                className={
                  activeCategory === item.label
                    ? styles.stayTypeActive
                    : styles.stayType
                }
                onClick={() => setActiveCategory(item.label)}
              >
                <span>{item.icon}</span>
                {item.label}
              </button>
            ))}
          </div>
        </section>

        {/* Accommodation cards */}

        <section className={styles.resultsSection} id="stay-results">
          <div className={styles.resultsTitle}>
            <h2>Curated Stay Inspiration</h2>
            <span>{filteredStays.length} examples</span>
          </div>

          <p>Stays marked “Verified” are real properties checked against their own websites; we show no price or rating for them, so use the links for today’s rates. The other examples are illustrative, with indicative INR prices. Availability and booking are not connected here.</p>

          <div className={styles.sortTabs}>
            {["Featured", "Lowest price", "Highest rated", "Recently Added"].map(
              (option) => (
                <button
                  type="button"
                  key={option}
                  onClick={() => setSort(option)}
                  className={sort === option ? styles.sortActive : ""}
                >
                  {option}
                </button>
              ),
            )}
          </div>

          {saveError && <p role="alert">{saveError}</p>}
          {filteredStays.length > 0 ? (
            <div className={styles.stayGrid}>
              {filteredStays.map((stay) => (
                <article className={styles.stayCard} key={stay.id}>
                  <div className={styles.cardImageWrap}>
                    <Image
                      src={stay.image}
                      alt={`${stay.name} in ${stay.location}`}
                      fill
                      sizes="(max-width: 900px) 100vw, 33vw"
                      className={styles.cardImage}
                    />
                    <a
                      className={styles.cardLink}
                      href={googleMapsSearchUrl(`${stay.name}, ${stay.location}`)}
                      target="_blank"
                      rel="noopener noreferrer"
                      aria-label={`Find ${stay.name} on Google Maps (opens in a new tab)`}
                    />

                    <button
                      type="button"
                      className={`${styles.saveButton} ${
                        saved.includes(stay.id) ? styles.isSaved : ""
                      }`}
                      onClick={() => toggleSaved(stay.id)}
                      aria-label={
                        saved.includes(stay.id)
                          ? `Remove ${stay.name} from saved stays`
                          : `Save ${stay.name}`
                      }
                      aria-pressed={saved.includes(stay.id)}
                    >
                      {saved.includes(stay.id) ? "♥" : "♡"}
                    </button>
                  </div>

                  <div className={styles.cardDetails}>
                    <div className={styles.cardTitleRow}>
                      <div>
                        <h3>{stay.name}</h3>
                        <p>
                          <span>⌖</span> {stay.location}
                        </p>
                      </div>
                    </div>

                    <div className={styles.cardBottom}>
                      {stay.price === null ? (
                        <p>
                          <strong>Verified</strong>
                          <span> · check current price</span>
                        </p>
                      ) : (
                        <p>
                          <strong>{formatPrice(stay.price)}</strong>
                          <span> / night · indicative</span>
                        </p>
                      )}
                      <span className={styles.cardTag}>{stay.tag}</span>
                    </div>
                    {stay.website && (
                      <div className={styles.verifiedLinks}>
                        {stay.note && <p>{stay.note}</p>}
                        <a href={stay.website} target="_blank" rel="noopener noreferrer">Official site ↗</a>
                        <a href={bookingSearchUrl({ place: `${stay.name} ${stay.location}`, adults: 2 })} target="_blank" rel="noopener noreferrer">Booking.com ↗</a>
                        <a href={googleHotelsUrl(`${stay.name} ${stay.location}`)} target="_blank" rel="noopener noreferrer">Google Hotels ↗</a>
                        <small>Photo shows the area, not the property.</small>
                      </div>
                    )}
                  </div>
                </article>
              ))}
            </div>
          ) : (
            <div className={styles.emptyState}>
              <span>⌕</span>
              <h3>No stays found just yet.</h3>
              <p>Try another destination or broaden your filters.</p>
              <button type="button" onClick={clearFilters}>
                Clear all filters
              </button>
            </div>
          )}
        </section>

        <div className={styles.mobileMapButton}>
          <button
            type="button"
            onClick={() =>
              document.getElementById("stay-map")?.scrollIntoView({
                behavior: "smooth",
              })
            }
          >
            View stay map ↗
          </button>
        </div>
      </div>

      {/* Right map and filter panel */}

      <aside className={styles.filterSidebar}>
        <button
          type="button"
          className={styles.mapPreview}
          onClick={() =>
            document.getElementById("stay-map")?.scrollIntoView({
              behavior: "smooth",
            })
          }
        >
          <span className={styles.mapWater} />
          <span className={styles.mapLand} />
          <span className={`${styles.mapMarker} ${styles.markerOne}`}>⌖</span>
          <span className={`${styles.mapMarker} ${styles.markerTwo}`}>⌖</span>
          <span className={`${styles.mapMarker} ${styles.markerThree}`}>⌖</span>
          <span className={`${styles.mapMarker} ${styles.markerFour}`}>⌖</span>
          <span className={styles.mapViewLabel}>▱ &nbsp; View on Map</span>
        </button>

        {!filtersOpen && (
          <button
            type="button"
            className={styles.filterSummary}
            onClick={() => setFiltersOpen((current) => !current)}
            aria-expanded={filtersOpen}
            aria-controls="stays-filter-controls"
          >
            <span className={styles.filterSummaryCopy}>
              <strong>Filters</strong>
              <small>{filtersOpen ? "Refine your stay search" : "Price, dates, guests and more"}</small>
            </span>
            <span className={styles.filterSummaryAction}>{filtersOpen ? "Close −" : "Adjust +"}</span>
          </button>
        )}

        {filtersOpen && <div className={styles.filtersPanel} id="stays-filter-controls">
          <div className={styles.filterHeading}>
            <h2>Filters</h2>
            <div className={styles.filterHeadingActions}>
              <button type="button" onClick={clearFilters}>
                Clear all
              </button>
              <button type="button" onClick={() => setFiltersOpen(false)}>
                Close
              </button>
            </div>
          </div>

          <div className={styles.priceFilter}>
            <span>Price per night</span>
            <strong>₹10,000 – {formatPrice(maxBudget)}</strong>
            <input
              type="range"
              min="10000"
              max="100000"
              step="5000"
              value={maxBudget}
              onChange={(event) => setMaxBudget(Number(event.target.value))}
              aria-label="Maximum price per night"
            />
          </div>

          {[
            "Dates",
            "Guests",
            "Location",
            "Rating",
            "Amenities",
            "Stay Type",
          ].map((filter) => (
            <div className={styles.filterGroup} key={filter}>
              <button
                type="button"
                className={styles.filterGroupButton}
                onClick={() => toggleFilter(filter)}
                aria-expanded={expandedFilters.includes(filter)}
              >
                <span>
                  {filter === "Dates"
                    ? "▦"
                    : filter === "Guests"
                      ? "♙"
                      : filter === "Location"
                        ? "⌖"
                        : filter === "Rating"
                          ? "☆"
                          : filter === "Amenities"
                            ? "◇"
                            : "⌂"}
                  &nbsp; {filter}
                </span>
                <span>{expandedFilters.includes(filter) ? "−" : "+"}</span>
              </button>

              {expandedFilters.includes(filter) && (
                <div className={styles.filterGroupContent}>
                  {filter === "Dates" && (
                    <>
                      <label>
                        Check-in
                        <input
                          type="date"
                          value={checkIn}
                          onChange={(event) => setCheckIn(event.target.value)}
                        />
                      </label>
                      <label>
                        Check-out
                        <input
                          type="date"
                          value={checkOut}
                          onChange={(event) => setCheckOut(event.target.value)}
                        />
                      </label>
                    </>
                  )}

                  {filter === "Guests" && (
                    <select
                      value={guests}
                      onChange={(event) => setGuests(event.target.value)}
                    >
                      <option>1 guest</option>
                      <option>2 guests</option>
                      <option>3 guests</option>
                      <option>4 guests</option>
                      <option>5 guests</option>
                      <option>6+ guests</option>
                    </select>
                  )}

                  {filter === "Location" && (
                    <input
                      type="search"
                      placeholder="Enter a destination"
                      value={locationFilter}
                      onChange={(event) => setLocationFilter(event.target.value)}
                    />
                  )}

                  {filter === "Rating" && (
                    <select
                      value={selectedRating}
                      onChange={(event) => setSelectedRating(event.target.value)}
                    >
                      <option>Any rating</option>
                      <option value="4.5">4.5 and above</option>
                      <option value="4.8">4.8 and above</option>
                      <option value="4.9">4.9 and above</option>
                    </select>
                  )}

                  {filter === "Amenities" && (
                    <p className={styles.filterHint}>
                      Amenity filtering will be available when property
                      amenity data is connected.
                    </p>
                  )}

                  {filter === "Stay Type" && (
                    <div className={styles.filterTypeList}>
                      {categories.slice(1).map((category) => (
                        <button
                          type="button"
                          key={category.value}
                          onClick={() => setActiveCategory(category.value)}
                        >
                          {category.label}
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>
          ))}

          <button
            type="button"
            className={styles.applyFilters}
            onClick={scrollToStays}
          >
            Apply Filters
          </button>
        </div>}
      </aside>

      {/* Location discovery map — map content only, no promotional card. */}

      <section className={styles.mapSection} id="stay-map">
        <div className={styles.mapSectionHeader}>
          <div>
            <span>EXPLORE BY LOCATION</span>
            <h2>Find your place on the map.</h2>
          </div>
          <p>Compare stays across coastlines, quiet forests and vibrant cities.</p>
        </div>

        <div className={styles.largeMap} aria-label="Illustrative stay locations">
          <Link href="/stays?search=Amalfi" className={`${styles.largeMapPin} ${styles.mapPinAmalfi}`}>⌖ Amalfi Coast</Link>
          <Link href="/stays?search=Bali" className={`${styles.largeMapPin} ${styles.mapPinBali}`}>⌖ Bali</Link>
          <Link href="/stays?search=Kyoto" className={`${styles.largeMapPin} ${styles.mapPinKyoto}`}>⌖ Kyoto</Link>
        </div>
      </section>
    </div>
  );
}

export default function StaysPage() {
  const searchParams = useSearchParams();
  const initialSearch = searchParams.get("search") ?? "";

  return (
    <StaysContent
      key={searchParams.toString()}
      initialSearch={initialSearch}
    />
  );
}
