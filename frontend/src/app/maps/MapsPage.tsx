// FILE: src/app/maps/MapsPage.tsx

"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import type { FormEvent, ReactNode } from "react";
import type { LayerGroup, Map as LeafletMap, LatLngTuple } from "leaflet";
import styles from "./maps.module.css";

type MapLevel = "Global" | "Country" | "Region" | "City";
type SidebarSection =
  | "Journey Map"
  | "Plan on Map"
  | "Saved Maps"
  | "My Routes"
  | "Offline Maps";
type DetailTab = "Overview" | "Route" | "Transport" | "Stops";
type MapLayer = "current" | "saved" | "places";

type Place = {
  name: string;
  subtitle: string;
  date: string;
  coordinates: LatLngTuple;
  kind: "Airport" | "Culture" | "Coast" | "Stay" | "Island";
  note: string;
};

const BENGALURU: LatLngTuple = [12.9716, 77.5946];
const DENPASAR: LatLngTuple = [-8.7482, 115.1672];

const BALI_PLACES: Place[] = [
  {
    name: "Denpasar Airport",
    subtitle: "Ngurah Rai International Airport",
    date: "24 Dec",
    coordinates: DENPASAR,
    kind: "Airport",
    note: "Arrival point for your Bali journey",
  },
  {
    name: "Ubud",
    subtitle: "Central Bali",
    date: "25 Dec",
    coordinates: [-8.5069, 115.2625],
    kind: "Culture",
    note: "Rice terraces, temples and art markets",
  },
  {
    name: "Canggu",
    subtitle: "South-west coast",
    date: "27 Dec",
    coordinates: [-8.6478, 115.1385],
    kind: "Coast",
    note: "Beach cafés, surf breaks and sunset spots",
  },
  {
    name: "Seminyak",
    subtitle: "South-west Bali",
    date: "28 Dec",
    coordinates: [-8.6913, 115.168],
    kind: "Stay",
    note: "Restaurants, boutiques and beach clubs",
  },
  {
    name: "Uluwatu",
    subtitle: "Bukit Peninsula",
    date: "30 Dec",
    coordinates: [-8.8291, 115.0849],
    kind: "Coast",
    note: "Clifftop views and ocean temples",
  },
  {
    name: "Nusa Dua",
    subtitle: "South-east Bali",
    date: "31 Dec",
    coordinates: [-8.8000, 115.2300],
    kind: "Stay",
    note: "Resort coastline and calm beaches",
  },
  {
    name: "Nusa Penida",
    subtitle: "Island east of Bali",
    date: "1 Jan",
    coordinates: [-8.7273, 115.5440],
    kind: "Island",
    note: "Island day trip and coastal viewpoints",
  },
];

const TIMELINE = [
  {
    date: "24 Dec",
    title: "Bengaluru → Denpasar",
    detail: "Flight · India to Bali",
    place: "Denpasar Airport",
    mode: "Flight",
  },
  {
    date: "25 Dec",
    title: "Denpasar → Ubud",
    detail: "Ground transfer · approx. 1.5 hours",
    place: "Ubud",
    mode: "Car",
  },
  {
    date: "27 Dec",
    title: "Ubud → Canggu",
    detail: "Ground transfer · west coast",
    place: "Canggu",
    mode: "Car",
  },
  {
    date: "30 Dec",
    title: "Explore the Bukit Peninsula",
    detail: "Uluwatu · Nusa Dua",
    place: "Uluwatu",
    mode: "Car",
  },
  {
    date: "1 Jan",
    title: "Nusa Penida day trip",
    detail: "Harbour transfer · ferry crossing",
    place: "Nusa Penida",
    mode: "Ferry",
  },
];

const SIDEBAR_ITEMS: { label: SidebarSection; icon: string }[] = [
  { label: "Journey Map", icon: "map" },
  { label: "Plan on Map", icon: "route" },
  { label: "Saved Maps", icon: "bookmark" },
  { label: "My Routes", icon: "routes" },
  { label: "Offline Maps", icon: "download" },
];

function Icon({ name }: { name: string }) {
  const common = {
    viewBox: "0 0 24 24",
    fill: "none",
    stroke: "currentColor",
    strokeWidth: 1.7,
    strokeLinecap: "round" as const,
    strokeLinejoin: "round" as const,
    "aria-hidden": true as const,
  };

  const paths: Record<string, ReactNode> = {
    map: (
      <>
        <path d="m3 6 6-3 6 3 6-3v15l-6 3-6-3-6 3V6Z" />
        <path d="M9 3v15M15 6v15" />
      </>
    ),
    route: (
      <>
        <circle cx="6" cy="18" r="2" />
        <circle cx="18" cy="6" r="2" />
        <path d="M8 18h2a4 4 0 0 0 4-4v-4a4 4 0 0 1 4-4" />
      </>
    ),
    bookmark: <path d="M6 4a1 1 0 0 1 1-1h10a1 1 0 0 1 1 1v17l-6-4-6 4V4Z" />,
    routes: (
      <>
        <circle cx="5" cy="18" r="2" />
        <circle cx="19" cy="6" r="2" />
        <path d="M7 18c7 0 2-12 10-12" />
      </>
    ),
    download: (
      <>
        <path d="M12 3v12m-5-5 5 5 5-5M4 20h16" />
      </>
    ),
    layers: (
      <>
        <path d="m12 3 9 5-9 5-9-5 9-5Z" />
        <path d="m3 12 9 5 9-5M3 16l9 5 9-5" />
      </>
    ),
    pin: (
      <>
        <path d="M20 10c0 5-8 11-8 11S4 15 4 10a8 8 0 1 1 16 0Z" />
        <circle cx="12" cy="10" r="2.5" />
      </>
    ),
    plane: <path d="m2 16 20-8-6 14-4-7-10 1Zm10-1L9 4l3-2 5 11" />,
    calendar: (
      <>
        <rect x="3" y="5" width="18" height="16" rx="2" />
        <path d="M16 3v4M8 3v4M3 10h18" />
      </>
    ),
    people: (
      <>
        <circle cx="9" cy="8" r="3" />
        <path d="M3 20a6 6 0 0 1 12 0M16 5a3 3 0 0 1 0 6m2 3a5 5 0 0 1 3 5" />
      </>
    ),
    car: (
      <>
        <path d="m5 11 1.5-5h11L19 11" />
        <path d="M3 11h18v7H3zM6 18v2m12-2v2" />
        <circle cx="7" cy="15" r="1" />
        <circle cx="17" cy="15" r="1" />
      </>
    ),
    ferry: (
      <>
        <path d="M3 15h18l-2 5H5l-2-5ZM7 15V7h10v8M9 7V4h6v3" />
        <path d="m4 22 2-1 2 1 2-1 2 1 2-1 2 1 2-1 2 1" />
      </>
    ),
    chevron: <path d="m6 9 6 6 6-6" />,
    target: (
      <>
        <circle cx="12" cy="12" r="9" />
        <circle cx="12" cy="12" r="4" />
        <path d="M12 1v4M23 12h-4M12 23v-4M1 12h4" />
      </>
    ),
    plus: <path d="M12 5v14M5 12h14" />,
    expand: <path d="M8 3H3v5m13-5h5v5M3 16v5h5m13-5v5h-5" />,
    search: (
      <>
        <circle cx="10.8" cy="10.8" r="6.8" />
        <path d="m16 16 5 5" />
      </>
    ),
    arrow: <path d="M5 12h14m-6-6 6 6-6 6" />,
  };

  return <svg {...common}>{paths[name] ?? paths.map}</svg>;
}

function greatCirclePoints(
  start: LatLngTuple,
  end: LatLngTuple,
  steps = 90,
): LatLngTuple[] {
  const toRadians = (degrees: number) => (degrees * Math.PI) / 180;
  const toDegrees = (radians: number) => (radians * 180) / Math.PI;

  const lat1 = toRadians(start[0]);
  const lon1 = toRadians(start[1]);
  const lat2 = toRadians(end[0]);
  const lon2 = toRadians(end[1]);

  const vector = (lat: number, lon: number): [number, number, number] => [
    Math.cos(lat) * Math.cos(lon),
    Math.cos(lat) * Math.sin(lon),
    Math.sin(lat),
  ];

  const a = vector(lat1, lon1);
  const b = vector(lat2, lon2);
  const dot = Math.min(1, Math.max(-1, a[0] * b[0] + a[1] * b[1] + a[2] * b[2]));
  const omega = Math.acos(dot);
  const sinOmega = Math.sin(omega);

  return Array.from({ length: steps + 1 }, (_, index) => {
    const t = index / steps;
    const scaleA =
      sinOmega === 0 ? 1 - t : Math.sin((1 - t) * omega) / sinOmega;
    const scaleB = sinOmega === 0 ? t : Math.sin(t * omega) / sinOmega;

    const x = scaleA * a[0] + scaleB * b[0];
    const y = scaleA * a[1] + scaleB * b[1];
    const z = scaleA * a[2] + scaleB * b[2];

    return [
      toDegrees(Math.atan2(z, Math.sqrt(x * x + y * y))),
      toDegrees(Math.atan2(y, x)),
    ] as LatLngTuple;
  });
}

function midpoint(points: LatLngTuple[]): LatLngTuple {
  return points[Math.floor(points.length / 2)];
}


const roadRouteCache = new Map<string, LatLngTuple[]>();

async function getRoadRoute(
  start: LatLngTuple,
  end: LatLngTuple,
): Promise<LatLngTuple[]> {
  const key = `${start.join(",")}|${end.join(",")}`;
  const cached = roadRouteCache.get(key);
  if (cached) return cached;

  const fallback: LatLngTuple[] = [start, end];
  const controller = new AbortController();
  const timeout = window.setTimeout(() => controller.abort(), 7000);

  try {
    const url =
      `https://router.project-osrm.org/route/v1/driving/` +
      `${start[1]},${start[0]};${end[1]},${end[0]}` +
      "?overview=full&geometries=geojson&steps=false";

    const response = await fetch(url, { signal: controller.signal });
    if (!response.ok) {
      roadRouteCache.set(key, fallback);
      return fallback;
    }

    const data = (await response.json()) as {
      routes?: Array<{
        geometry?: { coordinates?: Array<[number, number]> };
      }>;
    };

    const coordinates = data.routes?.[0]?.geometry?.coordinates;
    if (!coordinates?.length) {
      roadRouteCache.set(key, fallback);
      return fallback;
    }

    const result = coordinates.map(
      ([longitude, latitude]) => [latitude, longitude] as LatLngTuple,
    );

    roadRouteCache.set(key, result);
    return result;
  } catch {
    roadRouteCache.set(key, fallback);
    return fallback;
  } finally {
    window.clearTimeout(timeout);
  }
}

export default function MapsPage() {
  const mapElementRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<LeafletMap | null>(null);
  const leafletRef = useRef<typeof import("leaflet") | null>(null);
  const routeLayerRef = useRef<LayerGroup | null>(null);
  const markerLayerRef = useRef<LayerGroup | null>(null);

  const [mapReady, setMapReady] = useState(false);
  const [mapLevel, setMapLevel] = useState<MapLevel>("Global");
  const [zoomLevel, setZoomLevel] = useState(3);
  const [section, setSection] = useState<SidebarSection>("Journey Map");
  const [detailTab, setDetailTab] = useState<DetailTab>("Overview");
  const [selectedPlace, setSelectedPlace] = useState("Ubud");
  const [layers, setLayers] = useState<Record<MapLayer, boolean>>({
    current: true,
    saved: false,
    places: true,
  });
  const [layersOpen, setLayersOpen] = useState(true);
  const [search, setSearch] = useState("");
  const [notice, setNotice] = useState("");

  const selectedPlaceData = useMemo(
    () => BALI_PLACES.find((place) => place.name === selectedPlace) ?? BALI_PLACES[1],
    [selectedPlace],
  );

  const filteredPlaces = useMemo(() => {
    const normalized = search.trim().toLowerCase();
    if (!normalized) return BALI_PLACES;
    return BALI_PLACES.filter(
      (place) =>
        place.name.toLowerCase().includes(normalized) ||
        place.subtitle.toLowerCase().includes(normalized) ||
        place.note.toLowerCase().includes(normalized),
    );
  }, [search]);

  useEffect(() => {
    let disposed = false;
    let map: LeafletMap | null = null;

    async function initialiseMap() {
      if (!mapElementRef.current) return;

      const L = await import("leaflet");
      if (disposed || !mapElementRef.current) return;

      leafletRef.current = L;

      map = L.map(mapElementRef.current, {
        center: [4.5, 96.5],
        zoom: 3,
        minZoom: 2,
        maxZoom: 18,
        zoomControl: false,
        scrollWheelZoom: true,
        preferCanvas: true,
      });

      L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
        maxZoom: 19,
        attribution:
          '&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">OpenStreetMap contributors</a>',
      }).addTo(map);

      routeLayerRef.current = L.layerGroup().addTo(map);
      markerLayerRef.current = L.layerGroup().addTo(map);
      mapRef.current = map;

      map.on("zoomend", () => {
        const nextZoom = map?.getZoom() ?? 3;
        setZoomLevel(nextZoom);
        if (nextZoom < 4.5) setMapLevel("Global");
        else if (nextZoom < 7) setMapLevel("Country");
        else if (nextZoom < 10) setMapLevel("Region");
        else setMapLevel("City");
      });

      map.on("moveend", () => {
        if (map && map.getZoom() >= 7) {
          setMapLevel(map.getZoom() >= 10 ? "City" : "Region");
        }
      });

      setMapReady(true);
      window.setTimeout(() => map?.invalidateSize(), 120);
    }

    void initialiseMap().catch((error: unknown) => {
      console.error("Unable to initialise VOYAGE map:", error);
      setNotice("The map couldn't load. Check your internet connection and refresh.");
    });

    return () => {
      disposed = true;
      map?.remove();
      mapRef.current = null;
      routeLayerRef.current = null;
      markerLayerRef.current = null;
      leafletRef.current = null;
    };
  }, []);

  useEffect(() => {
    if (
      !mapReady ||
      !leafletRef.current ||
      !routeLayerRef.current ||
      !markerLayerRef.current
    ) {
      return;
    }

    let cancelled = false;
    const L = leafletRef.current;
    const routes = routeLayerRef.current;
    const markers = markerLayerRef.current;
    const map = mapRef.current;

    routes.clearLayers();
    markers.clearLayers();

    const flightPath = greatCirclePoints(BENGALURU, DENPASAR);

    if (layers.current) {
      L.polyline(flightPath, {
        color: "#092D29",
        weight: 8,
        opacity: 0.22,
        lineCap: "round",
      }).addTo(routes);

      L.polyline(flightPath, {
        color: "#fffdf8",
        weight: 3.5,
        opacity: 0.98,
        dashArray: "9 10",
        lineCap: "round",
      }).addTo(routes);

      const planeIcon = L.divIcon({
        className: "voyage-plane-marker",
        html: '<span class="voyage-plane-glyph" aria-label="Flight route">✈</span>',
        iconSize: [42, 42],
        iconAnchor: [21, 21],
      });

      L.marker(midpoint(flightPath), { icon: planeIcon, keyboard: false })
        .addTo(markers)
        .bindTooltip("Bengaluru → Bali · Flight route", {
          direction: "top",
          className: "voyage-map-tooltip",
        });

      L.circleMarker(BENGALURU, {
        radius: 8,
        color: "#fffdf8",
        weight: 3,
        fillColor: "#F45B16",
        fillOpacity: 1,
      })
        .addTo(markers)
        .bindTooltip("Bengaluru · BLR", {
          permanent: true,
          direction: "top",
          offset: [0, -8],
          className: "voyage-map-tooltip",
        });

      L.circleMarker(DENPASAR, {
        radius: 8,
        color: "#fffdf8",
        weight: 3,
        fillColor: "#F45B16",
        fillOpacity: 1,
      })
        .addTo(markers)
        .bindTooltip("Bali · DPS", {
          permanent: true,
          direction: "top",
          offset: [0, -8],
          className: "voyage-map-tooltip",
        });
    }

    if (layers.saved) {
      const japan = greatCirclePoints(BENGALURU, [35.6762, 139.6503], 70);
      const vietnam = greatCirclePoints(BENGALURU, [21.0285, 105.8542], 70);

      L.polyline(japan, {
        color: "#9471C8",
        weight: 3,
        opacity: 0.85,
        dashArray: "4 9",
      }).addTo(routes);

      L.polyline(vietnam, {
        color: "#D28A4B",
        weight: 3,
        opacity: 0.85,
        dashArray: "4 9",
      }).addTo(routes);
    }

    const isLocalZoom = zoomLevel >= 7;

    if (layers.current && layers.places && isLocalZoom) {
      const roadSegments: Array<[LatLngTuple, LatLngTuple]> = [
        [BALI_PLACES[0].coordinates, BALI_PLACES[1].coordinates],
        [BALI_PLACES[1].coordinates, BALI_PLACES[2].coordinates],
        [BALI_PLACES[2].coordinates, BALI_PLACES[3].coordinates],
        [BALI_PLACES[3].coordinates, BALI_PLACES[4].coordinates],
        [BALI_PLACES[4].coordinates, BALI_PLACES[5].coordinates],
      ];

      void Promise.all(
        roadSegments.map(([start, end]) => getRoadRoute(start, end)),
      ).then((routeShapes) => {
        if (cancelled || !routeLayerRef.current) return;
        routeShapes.forEach((shape) => {
          L.polyline(shape, {
            color: "#F45B16",
            weight: 4,
            opacity: 0.9,
            lineCap: "round",
            lineJoin: "round",
          }).addTo(routes);
        });
      });

      const ferryStart: LatLngTuple = [-8.68, 115.2626];
      const ferryEnd = BALI_PLACES[6].coordinates;

      L.polyline([ferryStart, ferryEnd], {
        color: "#277D91",
        weight: 3,
        opacity: 0.95,
        dashArray: "5 7",
        lineCap: "round",
      }).addTo(routes);

      BALI_PLACES.forEach((place, index) => {
        const isSelected = selectedPlace === place.name;
        const marker = L.circleMarker(place.coordinates, {
          radius: isSelected ? 9 : 6,
          color: "#fffdf8",
          weight: isSelected ? 4 : 2.5,
          fillColor: isSelected ? "#F45B16" : "#092D29",
          fillOpacity: 1,
        });

        marker
          .addTo(markers)
          .bindTooltip(place.name, {
            permanent: true,
            direction: "top",
            offset: [0, -7],
            className: isSelected
              ? "voyage-map-tooltip voyage-map-tooltip-selected"
              : "voyage-map-tooltip",
          })
          .on("click", () => {
            setSelectedPlace(place.name);
            setMapLevel("City");
            map?.flyTo(place.coordinates, 12, { duration: 0.9 });
          });

        if (index === 0) {
          marker.bindPopup("Arrival · Ngurah Rai International Airport");
        }
      });
    }

    return () => {
      cancelled = true;
    };
  }, [mapReady, layers, zoomLevel, selectedPlace]);

  function setMapView(level: MapLevel) {
    setMapLevel(level);
    const map = mapRef.current;
    if (!map) return;

    const targets: Record<MapLevel, { center: LatLngTuple; zoom: number }> = {
      Global: { center: [4.5, 96.5], zoom: 3 },
      Country: { center: [-2.2, 112.2], zoom: 5.2 },
      Region: { center: [-8.45, 115.28], zoom: 8 },
      City: { center: selectedPlaceData.coordinates, zoom: 12 },
    };

    map.flyTo(targets[level].center, targets[level].zoom, { duration: 1.15 });
  }

  function focusPlace(place: Place) {
    setSelectedPlace(place.name);
    setMapLevel("City");
    mapRef.current?.flyTo(place.coordinates, 12, { duration: 1.1 });
  }

  function handleSearch(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const match = filteredPlaces[0];
    if (match) {
      focusPlace(match);
      setNotice(`Showing ${match.name} on your Bali journey map.`);
    } else if (search.trim()) {
      setNotice("No matching stop in this sample itinerary. Try Ubud, Canggu or Uluwatu.");
    }
  }

  function handleSidebarSection(item: SidebarSection) {
    setSection(item);
    if (item === "Journey Map") {
      setNotice("");
      setMapView("Global");
    } else if (item === "Plan on Map") {
      setLayers((current) => ({ ...current, places: true }));
      setMapView("Region");
      setNotice("Select a place on the map to focus your trip plan.");
    } else if (item === "Saved Maps") {
      setLayers((current) => ({ ...current, saved: true }));
      setNotice("Saved plan routes are shown as violet and copper overlays.");
    } else if (item === "My Routes") {
      setLayers((current) => ({ ...current, current: true, places: true }));
      setNotice("Your current Bengaluru → Bali route is highlighted.");
      setMapView("Global");
    } else {
      setNotice("Offline map downloads are not connected in this prototype.");
    }
  }

  return (
    <div className={styles.mapsPage}>
      <aside className={styles.sidebar} aria-label="Maps sections">
        <div className={styles.sidebarIntro}>
          <p className={styles.eyebrow}>VOYAGE ATLAS</p>
          <h1>Maps</h1>
          <p>Follow your journey from take-off to every stop.</p>
        </div>

        <nav className={styles.sideNav}>
          {SIDEBAR_ITEMS.map((item) => (
            <button
              key={item.label}
              type="button"
              className={`${styles.sideNavItem} ${
                section === item.label ? styles.sideNavActive : ""
              }`}
              onClick={() => handleSidebarSection(item.label)}
            >
              <Icon name={item.icon} />
              <span>{item.label}</span>
            </button>
          ))}
        </nav>

        <div className={styles.sidebarNote}>
          <span className={styles.sidebarNoteEyebrow}>YOUR CURRENT JOURNEY</span>
          <strong>Bengaluru → Bali</strong>
          <span>24 Dec 2026 – 2 Jan 2027</span>
        </div>
      </aside>

      <div className={styles.workspace}>
        <header className={styles.pageHeader}>
          <div className={styles.pageHeaderCopy}>
            <p className={styles.eyebrow}>YOUR JOURNEY, IN ONE VIEW</p>
            <h2>Journey Map<span>.</span></h2>
            <p>Start with the flight. Zoom in to explore every place on your itinerary.</p>
          </div>

          <div className={styles.pageHeaderTools}>
            <form className={styles.mapSearch} onSubmit={handleSearch} role="search">
              <span className={styles.mapSearchIcon} aria-hidden="true">
                <Icon name="search" />
              </span>
              <input
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                list="voyage-map-places"
                placeholder="Find a stop on this map"
                aria-label="Find a place on your Bali itinerary map"
              />
              <datalist id="voyage-map-places">
                {BALI_PLACES.map((place) => <option key={place.name} value={place.name} />)}
              </datalist>
              <button type="submit" aria-label="Find place on map">
                <Icon name="search" />
              </button>
            </form>

            <div className={styles.headerMeta}>
              <span className={styles.liveDot} />
              <span>Interactive map</span>
            </div>
          </div>
        </header>

        <section className={styles.mapStage} aria-label="Interactive map of your Bali trip">
          <div className={styles.mapCanvas} ref={mapElementRef} />

          {!mapReady && !notice && (
            <div className={styles.mapLoading}>Loading your journey map…</div>
          )}

          <article className={styles.tripCard}>
            <div className={styles.tripCardTop}>
              <div className={styles.tripThumb} />
              <div>
                <span className={styles.cardEyebrow}>UPCOMING JOURNEY</span>
                <h3>Bali Escape</h3>
                <span className={styles.planBadge}>Current trip plan</span>
              </div>
            </div>
            <div className={styles.tripRouteTitle}>
              <strong>India <span>→</span> Bali</strong>
              <span>BLR → DPS</span>
            </div>
            <div className={styles.tripMeta}>
              <span><Icon name="calendar" />24 Dec 2026 – 2 Jan 2027</span>
              <span><Icon name="people" />5 travellers</span>
            </div>

            <div className={styles.tripTabs}>
              {(["Overview", "Route", "Transport", "Stops"] as DetailTab[]).map((tab) => (
                <button
                  key={tab}
                  type="button"
                  className={detailTab === tab ? styles.tripTabActive : ""}
                  onClick={() => setDetailTab(tab)}
                >
                  {tab}
                </button>
              ))}
            </div>

            {detailTab === "Overview" && (
              <div className={styles.tripStats}>
                <div><strong>1</strong><span>Flight</span></div>
                <div><strong>4</strong><span>Road legs</span></div>
                <div><strong>1</strong><span>Ferry</span></div>
                <div><strong>7</strong><span>Places</span></div>
              </div>
            )}
            {detailTab === "Route" && (
              <div className={styles.tabContent}>
                <strong>Bengaluru → Denpasar</strong>
                <span>Then continue around Bali and across to Nusa Penida.</span>
              </div>
            )}
            {detailTab === "Transport" && (
              <div className={styles.tabContent}>
                <strong>Flight · Car · Ferry</strong>
                <span>International arrival, island transfers and local journeys.</span>
              </div>
            )}
            {detailTab === "Stops" && (
              <div className={styles.tabContent}>
                <strong>{BALI_PLACES.length} mapped stops</strong>
                <span>Zoom into Bali to see each destination and select a place.</span>
              </div>
            )}

            <div className={styles.selectedPlace}>
              <span className={styles.selectedPlaceLabel}>SELECTED PLACE</span>
              <strong>{selectedPlaceData.name}</strong>
              <span>{selectedPlaceData.note}</span>
            </div>
          </article>

          <div className={styles.layersPanel}>
            <button
              type="button"
              className={styles.layersHeading}
              onClick={() => setLayersOpen((value) => !value)}
              aria-expanded={layersOpen}
            >
              <Icon name="layers" />
              <strong>Map layers</strong>
              <Icon name="chevron" />
            </button>

            {layersOpen && (
              <div className={styles.layerList}>
                <label>
                  <input
                    type="checkbox"
                    checked={layers.current}
                    onChange={() => setLayers((value) => ({ ...value, current: !value.current }))}
                  />
                  <span className={styles.layerSwatchCurrent} />
                  <span><b>Current trip</b><small>Bengaluru → Bali</small></span>
                </label>
                <label>
                  <input
                    type="checkbox"
                    checked={layers.places}
                    onChange={() => setLayers((value) => ({ ...value, places: !value.places }))}
                  />
                  <span className={styles.layerSwatchPlaces} />
                  <span><b>Itinerary places</b><small>Ubud · Canggu · Uluwatu…</small></span>
                </label>
                <label>
                  <input
                    type="checkbox"
                    checked={layers.saved}
                    onChange={() => setLayers((value) => ({ ...value, saved: !value.saved }))}
                  />
                  <span className={styles.layerSwatchSaved} />
                  <span><b>Saved plans</b><small>Japan · Vietnam routes</small></span>
                </label>
              </div>
            )}
          </div>

          <div className={styles.mapTools}>
            <button type="button" onClick={() => mapRef.current?.zoomIn()} aria-label="Zoom in">+</button>
            <button type="button" onClick={() => mapRef.current?.zoomOut()} aria-label="Zoom out">−</button>
            <button
              type="button"
              onClick={() => setMapView("Global")}
              aria-label="Return to global view"
            >
              <Icon name="target" />
            </button>
          </div>

          <div className={styles.viewSwitch} aria-label="Map zoom levels">
            {(["Global", "Country", "Region", "City"] as MapLevel[]).map((level) => (
              <button
                key={level}
                type="button"
                className={mapLevel === level ? styles.viewActive : ""}
                onClick={() => setMapView(level)}
              >
                {level}
              </button>
            ))}
          </div>

          <div className={styles.zoomHint}>
            <span className={styles.zoomHintDot} />
            {zoomLevel >= 7
              ? "Bali itinerary visible · Select a marker"
              : "Scroll or pinch to zoom into Bali"}
          </div>
        </section>

        {notice && <p className={styles.notice} role="status">{notice}</p>}

        <section className={styles.bottomGrid}>
          <article className={styles.timelinePanel}>
            <div className={styles.panelHeading}>
              <div>
                <span className={styles.cardEyebrow}>24 DEC 2026 — 2 JAN 2027</span>
                <h3>Trip route timeline</h3>
              </div>
              <span className={styles.timelineCount}>05 stages</span>
            </div>

            <div className={styles.timelineList}>
              {TIMELINE.map((item, index) => (
                <button
                  type="button"
                  className={`${styles.timelineItem} ${
                    item.place === selectedPlace ? styles.timelineItemActive : ""
                  }`}
                  key={`${item.date}-${item.title}`}
                  onClick={() => {
                    const match = BALI_PLACES.find((place) => place.name === item.place);
                    if (match) focusPlace(match);
                  }}
                >
                  <span className={styles.timelineRail}>
                    <i className={index === 0 ? styles.timelineFirstDot : ""} />
                  </span>
                  <span className={styles.timelineMode}>
                    {item.mode === "Flight" ? <Icon name="plane" /> : item.mode === "Ferry" ? <Icon name="ferry" /> : <Icon name="car" />}
                  </span>
                  <span className={styles.timelineText}>
                    <strong>{item.title}</strong>
                    <small>{item.detail}</small>
                  </span>
                  <time>{item.date}</time>
                </button>
              ))}
            </div>
          </article>

          <article className={styles.placePanel}>
            <div className={styles.panelHeading}>
              <div>
                <span className={styles.cardEyebrow}>MAP SELECTION</span>
                <h3>{selectedPlaceData.name}</h3>
              </div>
              <span className={styles.placeKind}>{selectedPlaceData.kind}</span>
            </div>
            <p>{selectedPlaceData.subtitle}</p>
            <p className={styles.placeDescription}>{selectedPlaceData.note}</p>
            <div className={styles.placePanelFooter}>
              <span><Icon name="calendar" /> {selectedPlaceData.date} 2026/27</span>
              <button
                type="button"
                onClick={() => {
                  setMapLevel("City");
                  mapRef.current?.flyTo(selectedPlaceData.coordinates, 12, { duration: 1 });
                }}
              >
                Focus on map <Icon name="arrow" />
              </button>
            </div>
          </article>
        </section>

        <p className={styles.mapAttributionNote}>
          Map tiles © OpenStreetMap contributors. The flight line is a great-circle guide; Bali road lines use sample routing data and are not live navigation.
        </p>
      </div>
    </div>
  );
}
