// FILE: src/app/plan/PlanStudio.tsx

"use client";

import AttachDocs from "@/components/plan/AttachDocs";
import { dayLoad } from "@/lib/plan/load";
import { useHomeCity } from "@/lib/homeCity";
import { useEffect, useMemo, useRef, useState, useSyncExternalStore, type FormEvent } from "react";
import Link from "next/link";
import ExportActions from "@/components/plan/ExportActions";
import styles from "./plan.module.css";
import { saveTrip } from "@/lib/supabase/data";
import { budgetFromText, daysLabel, durationFromText, escapeHtml, hasNamedDestination, inclusiveDays, isValidCoordinate, travellersFromText } from "@/lib/plan/intent";
import { formatMoney, hasBudget, plural } from "@/lib/plan/format";
import { computeBudget } from "@/lib/plan/budget";
import {
  deletePlan, getActivePlanId, getPlan, newPlanId, onPlansChanged, parsePlans, plansSnapshot, setActivePlanId, upsertPlan,
  type PlanInputs, type SavedPlan,
} from "@/lib/plan/store";
import { createClient } from "@/lib/supabase/client";
import type { Map as LeafletMap } from "leaflet";
import { findDestinationByName } from "@/lib/catalogue";

// The stream is aborted only if nothing arrives for this long (each day is one
// model call). A fixed total deadline used to cut long trips off part-way.
const STREAM_IDLE_TIMEOUT_MS = 75_000;
const PERIODS = ["morning", "afternoon", "evening", "flexible"] as const;

type LastAction =
  | { kind: "itinerary"; text: string; conversation: ChatMessage[] }
  | { kind: "discover"; text: string };

type PlanStudioProps = { initialPrompt: string };

type TripActivity = {
  period: "morning" | "afternoon" | "evening" | "flexible";
  time: string;
  title: string;
  description: string;
  duration: string;
  estimatedCost: string;
  localTip: string;
  why?: string;
};

type Trip = {
  title: string;
  destination: string;
  overview: string;
  duration: string;
  estimatedBudget: string;
  currency: string;
  cities: {
    name: string;
    days: string;
    description: string;
    highlights: string[];
  }[];
  dailyItinerary: {
    day: string;
    location: string;
    title: string;
    activities: (string | TripActivity)[];
    transport: string;
    stay: string;
    stayCost?: string;
    transportCost?: string;
  }[];
  practicalNotes: string[];
};

type ChatMessage = { role: "user" | "assistant"; content: string };

type Destination = {
  name: string;
  country: string;
  tagline: string;
  description: string;
  whyItFits: string;
  estimatedBudget: string;
  currency: string;
  bestFor: string[];
  highlights: string[];
  latitude: number;
  longitude: number;
};

const destinationImages = [
  "https://images.unsplash.com/photo-1516483638261-f4dbaf036963?auto=format&fit=crop&w=1000&q=85",
  "https://images.unsplash.com/photo-1500530855697-b586d89ba3ee?auto=format&fit=crop&w=1000&q=85",
  "https://images.unsplash.com/photo-1470770841072-f978cf4d019e?auto=format&fit=crop&w=1000&q=85",
  "https://images.unsplash.com/photo-1464822759023-fed622ff2c3b?auto=format&fit=crop&w=1000&q=85",
  "https://images.unsplash.com/photo-1501785888041-af3ef285b470?auto=format&fit=crop&w=1000&q=85",
];

const currencyOptions = [
  { code: "INR", label: "INR · Indian Rupee" },
  { code: "USD", label: "USD · US Dollar" },
  { code: "EUR", label: "EUR · Euro" },
  { code: "GBP", label: "GBP · British Pound" },
];

const cityImages: Record<string, string> = {
  kyoto: "https://images.unsplash.com/photo-1493976040374-85c8e12f0c0e?auto=format&fit=crop&w=1000&q=85",
  tokyo: "https://images.unsplash.com/photo-1540959733332-eab4deabeeaf?auto=format&fit=crop&w=1000&q=85",
  osaka: "https://images.unsplash.com/photo-1590559899731-a382839e5549?auto=format&fit=crop&w=1000&q=85",
};

/** Shown only if the first answer is slow, e.g. the free-tier planner service is waking up. */
function SlowStartHint() {
  const [slow, setSlow] = useState(false);
  useEffect(() => {
    const timer = window.setTimeout(() => setSlow(true), 8000);
    return () => window.clearTimeout(timer);
  }, []);
  if (!slow) return null;
  return <p>The planner is waking up after a quiet spell. The first trip can take up to a minute.</p>;
}

const FALLBACK_GRADIENT = "linear-gradient(135deg,#244c43,#b79a77)";

/** Photo for a city: the planner's own list, then the curated catalogue, else a plain gradient (never a wrong place). */
function cityPhoto(name: string | undefined): string | null {
  if (!name) return null;
  const key = name.toLowerCase();
  return cityImages[key] || findDestinationByName(name)?.image || null;
}
function cityBackground(name: string | undefined): string {
  const photo = cityPhoto(name);
  return photo ? `url("${photo}")` : FALLBACK_GRADIENT;
}


// Quick tools: two jumps within the page, three links to real pages.
const quickTools: ReadonlyArray<{ label: string; icon: string; target?: string; href?: string }> = [
  { label: "Itinerary", icon: "▤", target: "plan-itinerary" },
  { label: "Trip details", icon: "✎", target: "plan-budget" },
  { label: "Find stays", icon: "▱", href: "/stays" },
  { label: "Explore places", icon: "◎", href: "/explore" },
  { label: "Journey map", icon: "⌖", href: "/maps" },
];

const ARRIVAL_OPTIONS = ["Not sure", "Morning", "Afternoon", "Evening", "Already there"];
const DEPARTURE_OPTIONS = ["Not sure", "Morning", "Afternoon", "Evening"];
type MissingDetail = "travellers" | "budget";
type RequiredDetails = { travellers: string; budget: string };
type PendingRequest = { kind: "submit"; text: string } | { kind: "confirmed" };

// One-tap starting points. Each names a place, a party and a budget so the
// planner can run straight away instead of asking follow-up questions.
const STARTER_PROMPTS = [
  "3 days in Jaipur for 2 people under ₹20,000",
  "3 days in Goa for 4 friends, ₹40,000 total",
  "4 days in Udaipur for 2 people, romantic, under ₹30,000",
  "4 days in Kerala for 4 people, family trip, ₹80,000",
  "5 days in Kyoto for 2 people, first time, ₹3 lakh",
];

// Style chips are folded into the request as plain words the planner understands.
const STYLE_GROUPS: { label: string; options: string[] }[] = [
  { label: "Pace", options: ["relaxed pace", "packed days"] },
  { label: "Travelling", options: ["solo", "as a couple", "with friends", "with family", "with parents"] },
  { label: "Food", options: ["vegetarian food", "vegan food", "halal food"] },
];

export default function PlanStudio({ initialPrompt }: PlanStudioProps) {
  const [prompt, setPrompt] = useState(initialPrompt);
  const [message, setMessage] = useState(initialPrompt);
  const [styleChips, setStyleChips] = useState<string[]>([]);
  const [travellers, setTravellers] = useState("To confirm");
  const [budget, setBudget] = useState("To confirm");
  const [duration, setDuration] = useState("7 days");
  const [currency, setCurrency] = useState("INR");
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");
  const [ageGroup, setAgeGroup] = useState("Not specified");
  // Start from the home city saved in the profile unless the plan or the user has set one.
  const [departureCityInput, setDepartureCity] = useState("");
  const homeCity = useHomeCity();
  const departureCity = departureCityInput || homeCity;
  const [ageGroups, setAgeGroups] = useState("");
  const [destinations, setDestinations] = useState<Destination[]>([]);
  const [selectedDestination, setSelectedDestination] = useState<number | null>(null);
  const [confirmed, setConfirmed] = useState(false);
  const [trip, setTrip] = useState<Trip | null>(null);
  const [savingTrip, setSavingTrip] = useState(false);
  const [hasSavedTrip, setHasSavedTrip] = useState(false);
  const [saveNotice, setSaveNotice] = useState("");
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [plannerProgress, setPlannerProgress] = useState("Preparing your trip overview…");
  const [plannerCompleted, setPlannerCompleted] = useState(0);
  const [plannerTotal, setPlannerTotal] = useState(0);
  const [, setActiveNavigation] = useState("Describe your trip");
  const [arrivalTime, setArrivalTime] = useState("Not sure");
  const [departureTime, setDepartureTime] = useState("Not sure");
  const [missingDetails, setMissingDetails] = useState<MissingDetail[]>([]);
  const pendingRequestRef = useRef<PendingRequest | null>(null);
  // True while a request is parked waiting for travellers/budget. Kept apart from
  // missingDetails so the Continue button stays once every field is filled.
  const [awaitingDetails, setAwaitingDetails] = useState(false);
  // Plans kept on this device, shown as tabs in the left panel.
  const plansRaw = useSyncExternalStore(onPlansChanged, plansSnapshot, () => "[]");
  const plans = useMemo(() => parsePlans(plansRaw), [plansRaw]);
  const [activePlanId, setActivePlanIdState] = useState<string | null>(null);
  const activeTripId = plans.find((p) => p.id === activePlanId)?.tripId ?? null;
  const [compareOpen, setCompareOpen] = useState(false);
  // Editing an existing plan: which days are being rewritten, and any error.
  const [refining, setRefining] = useState<number[] | "routing" | null>(null);
  const [refineError, setRefineError] = useState("");
  const planIdRef = useRef<string | null>(null);
  const pendingAccountSaveRef = useRef(false);
  const persistRef = useRef<() => Promise<void>>(async () => {});
  const [activeTool, setActiveTool] = useState("Itinerary");
  const [expandedDay, setExpandedDay] = useState<number | null>(0);
  const [copied, setCopied] = useState(false);
  const promptInputRef = useRef<HTMLInputElement>(null);
  const mapElementRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<LeafletMap | null>(null);
  const leafletRef = useRef<typeof import("leaflet") | null>(null);
  const markerLayerRef = useRef<import("leaflet").LayerGroup | null>(null);
  const requestRef = useRef<AbortController | null>(null);
  const lastActionRef = useRef<LastAction | null>(null);
  const [retryKind, setRetryKind] = useState<LastAction["kind"] | null>(null);

  // Concrete travel dates decide the trip length; the selector is only used without dates.
  const datesDays = startDate && endDate ? inclusiveDays(startDate, endDate) : null;
  const effectiveDuration = datesDays ? daysLabel(datesDays) : duration;
  const durationOptions = ["4 days", "5 days", "7 days", "10 days", "14 days"];
  if (!durationOptions.includes(effectiveDuration)) durationOptions.push(effectiveDuration);

  function currentInputs(overrides?: RequiredDetails): PlanInputs {
    return {
      prompt, travellers: overrides?.travellers ?? travellers, budget: overrides?.budget ?? budget,
      currency, duration: effectiveDuration, startDate, endDate, arrivalTime, departureTime,
      departureCity, ageGroup, ageGroups,
    };
  }

  function selectPlanId(id: string | null) {
    planIdRef.current = id;
    setActivePlanIdState(id);
    setActivePlanId(id);
  }

  /** Show a saved plan: restores the trip, the details it was planned with and the conversation. */
  function loadPlan(plan: SavedPlan) {
    requestRef.current?.abort();
    requestRef.current = null;
    setLoading(false);
    const inputs = plan.inputs;
    setTrip(plan.trip);
    setPrompt(inputs.prompt);
    setMessage("");
    setTravellers(inputs.travellers || "To confirm");
    setBudget(inputs.budget || "To confirm");
    setCurrency(inputs.currency || "INR");
    setDuration(inputs.duration || "7 days");
    setStartDate(inputs.startDate || "");
    setEndDate(inputs.endDate || "");
    setArrivalTime(inputs.arrivalTime || "Not sure");
    setDepartureTime(inputs.departureTime || "Not sure");
    setDepartureCity(inputs.departureCity || "");
    setAgeGroup(inputs.ageGroup || "Not specified");
    setAgeGroups(inputs.ageGroups || "");
    setMessages(plan.messages ?? []);
    setDestinations([]);
    setSelectedDestination(null);
    setConfirmed(false);
    setError("");
    setMissingDetails([]);
    setAwaitingDetails(false);
    setExpandedDay(0);
    setHasSavedTrip(Boolean(plan.savedToAccount));
    setSaveNotice("");
    lastActionRef.current = null;
    setRetryKind(null);
    selectPlanId(plan.id);
  }

  function removePlan(plan: SavedPlan) {
    if (!window.confirm(`Remove “${plan.trip.title}” from this device?`)) return;
    deletePlan(plan.id);
    if (planIdRef.current === plan.id) handleNewTrip();
  }

  /**
   * Change the current plan in place. The API rewrites only the days the request
   * affects (named days, or the ones it picks for whole-trip requests).
   */
  async function refinePlan(instruction: string, dayNumbers: number[] = []) {
    const text = instruction.trim();
    if (!trip || !text || loading || refining) return;
    setRefineError("");
    setRefining(dayNumbers.length ? dayNumbers : "routing");
    const inputs = currentInputs();
    try {
      const response = await fetch("/api/plan/refine", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          mode: "itinerary",
          prompt: inputs.prompt || trip.title,
          duration: inputs.duration,
          travellers: inputs.travellers,
          budget: inputs.budget,
          currency: inputs.currency,
          startDate: inputs.startDate,
          endDate: inputs.endDate,
          arrivalTime: inputs.arrivalTime,
          departureTime: inputs.departureTime,
          ageGroup: inputs.ageGroup,
          ageGroups: inputs.ageGroups,
          trip,
          instruction: text,
          dayNumbers,
        }),
        signal: AbortSignal.timeout(120_000),
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok || !data.trip) throw new Error(data.error || data.detail || "The plan could not be updated.");
      const updated = data.trip as Trip;
      const changed: number[] = Array.isArray(data.changedDays) ? data.changedDays : [];
      const nextMessages: ChatMessage[] = [
        ...messages,
        { role: "user", content: dayNumbers.length ? `Day ${dayNumbers.join(", ")}: ${text}` : text },
        { role: "assistant", content: String(data.summary || "Plan updated.") },
      ];
      setTrip(updated);
      setMessages(nextMessages);
      setMessage("");
      setHasSavedTrip(false);
      setSaveNotice(changed.length ? `Updated ${changed.map((n) => `Day ${n}`).join(", ")}. Save to Trips again to keep this version in your account.` : "");
      if (changed.length) setExpandedDay(changed[0] - 1);
      const id = planIdRef.current ?? newPlanId();
      const existing = getPlan(id);
      upsertPlan({
        id,
        createdAt: existing?.createdAt ?? new Date().toISOString(),
        updatedAt: new Date().toISOString(),
        trip: updated,
        inputs: existing?.inputs ?? inputs,
        messages: nextMessages,
        savedToAccount: false,
      });
      selectPlanId(id);
      if (changed.length) window.setTimeout(() => scrollToSection("plan-itinerary"), 80);
    } catch (err) {
      setRefineError(
        err instanceof Error && (err.name === "TimeoutError" || err.name === "AbortError")
          ? "Updating the plan took too long. Try changing one day at a time."
          : err instanceof Error ? err.message : "The plan could not be updated.",
      );
    } finally {
      setRefining(null);
    }
  }

  function startRequest() {
    requestRef.current?.abort();
    const controller = new AbortController();
    requestRef.current = controller;
    return controller;
  }

  async function sendPrompt(text: string, conversation: ChatMessage[] = messages, details?: RequiredDetails) {
    const cleanText = text.trim();
    if (!cleanText || loading) return;
    if (datesDays !== null && datesDays > 21) {
      setError("For reliable planning, choose travel dates spanning 21 days or fewer.");
      return;
    }

    const userMessage: ChatMessage = { role: "user", content: cleanText };
    const updatedMessages = [...conversation, userMessage];
    const requestInputs = { ...currentInputs(details), prompt: cleanText };
    lastActionRef.current = { kind: "itinerary", text: cleanText, conversation };
    setRetryKind("itinerary");

    setPrompt(cleanText);
    setMessages(updatedMessages);
    setMessage("");
    setError("");
    setTrip(null);
    setPlannerProgress("Preparing your trip overview…");
    setPlannerCompleted(0);
    setPlannerTotal(0);
    setLoading(true);

    const controller = startRequest();
    let idleTimer = 0;
    const resetIdleTimer = () => {
      window.clearTimeout(idleTimer);
      idleTimer = window.setTimeout(
        () => controller.abort(new DOMException("Planner stream idle", "TimeoutError")),
        STREAM_IDLE_TIMEOUT_MS,
      );
    };
    resetIdleTimer();

    try {
      const response = await fetch("/api/plan/stream", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          mode: "itinerary",
          prompt: departureCity.trim()
            ? `Starting city: ${departureCity.trim()}. ${cleanText}`
            : cleanText,
          messages: conversation,
          duration: effectiveDuration,
          travellers: details?.travellers ?? travellers,
          budget: details?.budget ?? budget,
          currency,
          startDate,
          endDate,
          ageGroup,
          ageGroups,
          arrivalTime,
          departureTime,
        }),
        signal: controller.signal,
      });

      if (!response.ok) {
        const data = await response.json().catch(() => ({}));
        throw new Error(data.detail || data.error || "Unable to generate your itinerary.");
      }

      if (!response.body) {
        throw new Error("The planning service did not provide a response stream.");
      }

      const reader = response.body.getReader();
      const decoder = new TextDecoder();
      let buffer = "";
      let completed = false;

      const handleEvent = (event: Record<string, unknown>) => {
        const type = event.event;

        if (type === "progress") {
          setPlannerProgress(String(event.message || "Planning your journey…"));
          setPlannerCompleted(Number(event.completed || 0));
          setPlannerTotal(Number(event.total || 0));
          return;
        }

        if (type === "overview") {
          const overviewTrip = event.trip as Trip;
          if (!overviewTrip || !Array.isArray(overviewTrip.dailyItinerary)) {
            throw new Error("The planner returned an invalid trip overview.");
          }
          setTrip(overviewTrip);
          setPlannerProgress("Your overview is ready. Building the daily itinerary…");
          return;
        }

        if (type === "day") {
          const day = event.day as Trip["dailyItinerary"][number];
          if (!day || typeof day.day !== "string") {
            throw new Error("The planner returned an invalid itinerary day.");
          }

          setTrip((previous) => {
            if (!previous) return previous;
            const existing = previous.dailyItinerary.filter(
              (item) => item.day !== day.day
            );
            return {
              ...previous,
              dailyItinerary: [...existing, day].sort((a, b) => {
                const aNumber = Number(a.day.match(/\d+/)?.[0] || 0);
                const bNumber = Number(b.day.match(/\d+/)?.[0] || 0);
                return aNumber - bNumber;
              }),
            };
          });

          setPlannerCompleted(Number(event.completed || 0));
          setPlannerTotal(Number(event.total || 0));
          setPlannerProgress(String(event.message || `${day.day} is ready.`));
          return;
        }

        if (type === "complete") {
          const finalTrip = event.trip as Trip;
          if (
            !finalTrip ||
            !Array.isArray(finalTrip.dailyItinerary) ||
            finalTrip.dailyItinerary.length === 0
          ) {
            throw new Error("The planner returned an incomplete itinerary.");
          }

          setTrip(finalTrip);
          setHasSavedTrip(false);
          setExpandedDay(0);
          setPlannerCompleted(finalTrip.dailyItinerary.length);
          setPlannerTotal(finalTrip.dailyItinerary.length);
          setPlannerProgress("Your itinerary is ready.");
          const finalMessages: ChatMessage[] = [
            ...updatedMessages,
            { role: "assistant", content: finalTrip.overview },
          ];
          setMessages(finalMessages);
          // Keep every finished plan on this device as a tab.
          const id = planIdRef.current ?? newPlanId();
          const existing = getPlan(id);
          upsertPlan({
            id,
            createdAt: existing?.createdAt ?? new Date().toISOString(),
            updatedAt: new Date().toISOString(),
            trip: finalTrip,
            inputs: requestInputs,
            messages: finalMessages,
            savedToAccount: false,
          });
          selectPlanId(id);
          completed = true;
          return;
        }

        if (type === "error") {
          throw new Error(String(event.message || "Unable to complete your itinerary."));
        }
      };

      while (true) {
        const { value, done } = await reader.read();
        if (done) break;
        resetIdleTimer();

        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split("\n");
        buffer = lines.pop() || "";

        for (const line of lines) {
          if (!line.trim()) continue;
          let event: Record<string, unknown>;
          try {
            event = JSON.parse(line);
          } catch {
            throw new Error("The planning service sent an unreadable progress update.");
          }
          handleEvent(event);
        }
      }

      buffer += decoder.decode();
      if (buffer.trim()) {
        handleEvent(JSON.parse(buffer));
      }

      if (!completed) {
        throw new Error("The planning service ended before the itinerary was complete.");
      }
    } catch (err) {
      // A newer request or "New trip" replaced this one: leave the UI to it.
      if (requestRef.current !== controller || (controller.signal.aborted && controller.signal.reason?.name !== "TimeoutError")) {
        return;
      }
      setMessages(conversation);
      setMessage(cleanText);
      setError(
        err instanceof Error &&
        (err.name === "TimeoutError" || err.name === "AbortError")
          ? "Planning took too long. Your completed sections are still available; please retry."
          : err instanceof Error
            ? /not connected|503/i.test(err.message)
              ? "The planner is unavailable right now. Please try again in a few minutes."
              : err.message
            : "Something went wrong. Please try again."
      );
    } finally {
      window.clearTimeout(idleTimer);
      if (requestRef.current === controller) {
        requestRef.current = null;
        setLoading(false);
      }
    }
  }

  async function discoverDestinations(text: string, details?: RequiredDetails) {
    const cleanText = text.trim();
    if (!cleanText || loading) return;

    setPrompt(cleanText);
    setMessage("");
    setError("");
    setTrip(null);
    setDestinations([]);
    setSelectedDestination(null);
    setConfirmed(false);
    setHasSavedTrip(false);
    setSaveNotice("");
    setLoading(true);
    lastActionRef.current = { kind: "discover", text: cleanText };
    setRetryKind("discover");
    const controller = startRequest();
    const timer = window.setTimeout(
      () => controller.abort(new DOMException("Discovery timed out", "TimeoutError")),
      80_000,
    );

    try {
      const response = await fetch("/api/plan", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          mode: "discover",
          prompt: departureCity.trim() ? `Starting city: ${departureCity.trim()}. ${cleanText}` : cleanText,
          duration: effectiveDuration,
          travellers: details?.travellers ?? travellers,
          budget: details?.budget ?? budget,
          currency,
          startDate,
          endDate,
          ageGroup,
          ageGroups,
          arrivalTime,
          departureTime,
          messages,
        }),
        signal: controller.signal,
      });

      const data = await response.json().catch(() => ({}));
      if (!response.ok) {
        throw new Error(data.detail || data.error || "Unable to discover destinations.");
      }

      if (!Array.isArray(data.destinations) || data.destinations.length < 3) {
        throw new Error("VOYAGE could not find enough valid destination options. Please try again.");
      }

      setDestinations(data.destinations as Destination[]);
      setMessages((previous) => [
        ...previous,
        { role: "user", content: cleanText },
        { role: "assistant", content: `I found ${data.destinations.length} destinations to compare. Choose the one that interests you most.` },
      ]);
    } catch (err) {
      if (requestRef.current !== controller || (controller.signal.aborted && controller.signal.reason?.name !== "TimeoutError")) {
        return;
      }
      setMessage(cleanText);
      setError(
        err instanceof Error && (err.name === "TimeoutError" || err.name === "AbortError")
          ? "Finding destinations took too long. Please try again."
          : err instanceof Error ? err.message : "Unable to discover destinations.",
      );
    } finally {
      window.clearTimeout(timer);
      if (requestRef.current === controller) {
        requestRef.current = null;
        setLoading(false);
      }
    }
  }

  function retryLastAction() {
    const last = lastActionRef.current;
    if (!last || loading) return;
    const required = ensureRequiredDetails(last.text, { kind: "submit", text: last.text });
    if (!required) return;
    if (last.kind === "itinerary") void sendPrompt(last.text, last.conversation, required);
    else void discoverDestinations(last.text, required);
  }

  /**
   * Planning needs a party size and a budget. Fill them from the prompt when it
   * states them; otherwise ask, highlight the fields and keep the request so
   * one click continues it. Returns true when planning can go ahead.
   */
  function ensureRequiredDetails(text: string, pending: PendingRequest): RequiredDetails | null {
    let travellerValue = travellers;
    let budgetValue = budget;
    // Values stated in this request win over whatever the previous plan left in the fields.
    const statedTravellers = travellersFromText(text);
    if (statedTravellers) {
      travellerValue = statedTravellers >= 6 ? "6+ travellers" : plural(statedTravellers, "traveller");
      setTravellers(travellerValue);
    }
    const statedBudget = budgetFromText(text);
    if (statedBudget) {
      budgetValue = String(statedBudget);
      setBudget(budgetValue);
    }
    const statedDays = durationFromText(text);
    if (statedDays && !datesDays) setDuration(daysLabel(statedDays));
    const missing: MissingDetail[] = [];
    if (travellerValue === "To confirm") missing.push("travellers");
    if (!hasBudget(budgetValue)) missing.push("budget");
    if (!missing.length) {
      setMissingDetails([]);
      setAwaitingDetails(false);
      pendingRequestRef.current = null;
      return { travellers: travellerValue, budget: budgetValue };
    }
    setMissingDetails(missing);
    setAwaitingDetails(true);
    pendingRequestRef.current = pending;
    setActiveNavigation("Trip details");
    window.setTimeout(() => scrollToSection("plan-budget"), 50);
    return null;
  }

  // Runs in the latest render, so it sees the details the person just entered.
  function continuePendingRequest() {
    const pending = pendingRequestRef.current;
    if (!pending) return;
    if (pending.kind === "submit") submitText(pending.text);
    else generateConfirmedItinerary();
  }

  function generateConfirmedItinerary() {
    const selected = selectedDestination === null ? null : destinations[selectedDestination];
    if (!selected || !confirmed || loading) return;
    const required = ensureRequiredDetails(prompt, { kind: "confirmed" });
    if (!required) return;
    selectPlanId(null);

    const details = [
      `Plan a ${effectiveDuration} trip to ${selected.name}, ${selected.country}.`,
      `Travel dates: ${startDate || "Flexible"} to ${endDate || "Flexible"}.`,
      `Travellers: ${required.travellers}.`,
      `Age groups: ${ageGroups || "Not specified"}.`,
      `Total budget: ${required.budget} ${currency}.`,
      `Destination selected by the traveller after reviewing VOYAGE recommendations.`,
      `Destination preferences: ${selected.whyItFits}`,
      `Original request: ${prompt}`,
    ].join("\n");

    void sendPrompt(details, messages, required);
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>, refine = false) {
    event.preventDefault();
    if (!refine) selectPlanId(null);

    const cleanText = message.trim();
    if (!cleanText || loading) return;
    submitText(withStyle(cleanText));
  }

  /** Adds the chosen style chips to a request, once, as a short bracketed note. */
  function withStyle(text: string) {
    return styleChips.length && !/\([^)]*\)\s*$/.test(text) ? `${text} (${styleChips.join(", ")})` : text;
  }

  /** One choice per group: picking another option replaces it, picking the same one clears it. */
  function toggleStyle(option: string, group: string[]) {
    setStyleChips((current) => {
      const rest = current.filter((item) => !group.includes(item));
      return current.includes(option) ? rest : [...rest, option];
    });
  }

  function runStarter(text: string) {
    if (loading) return;
    selectPlanId(null);
    setMessage(text);
    submitText(withStyle(text));
  }

  function submitText(cleanText: string) {
    const required = ensureRequiredDetails(cleanText, { kind: "submit", text: cleanText });
    if (!required) return;

    // A clearly named place should go straight to itinerary generation.
    // (The previous inline regex was written with doubled backslashes inside a
    // regex literal, so it never matched and every request went to discovery.)
    if (hasNamedDestination(cleanText)) {
      setDestinations([]);
      setSelectedDestination(null);
      setConfirmed(false);
      setHasSavedTrip(false);
      setSaveNotice("");
      void sendPrompt(cleanText, messages, required);
      return;
    }

    // Keep destination discovery for open-ended travel requests.
    void discoverDestinations(cleanText, required);
  }

  useEffect(() => {
    const mapped = destinations
      .map((destination, index) => ({ destination, index }))
      .filter(({ destination }) => isValidCoordinate(destination.latitude, destination.longitude));
    if (!mapped.length || !mapElementRef.current) return;

    let disposed = false;

    async function initialiseDestinationMap() {
      const L = await import("leaflet");
      if (disposed || !mapElementRef.current) return;

      leafletRef.current = L;

      if (!mapRef.current) {
        const map = L.map(mapElementRef.current, {
          center: [mapped[0].destination.latitude, mapped[0].destination.longitude],
          zoom: 3,
          minZoom: 2,
          maxZoom: 12,
          scrollWheelZoom: true,
        });

        L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
          maxZoom: 19,
          attribution: '&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">OpenStreetMap contributors</a>',
        }).addTo(map);

        markerLayerRef.current = L.layerGroup().addTo(map);
        mapRef.current = map;
      }

      const map = mapRef.current;
      const markers = markerLayerRef.current;
      if (!map || !markers) return;

      markers.clearLayers();
      const bounds = L.latLngBounds([]);

      mapped.forEach(({ destination, index }) => {
        const point: [number, number] = [destination.latitude, destination.longitude];
        bounds.extend(point);

        const marker = L.circleMarker(point, {
          radius: selectedDestination === index ? 11 : 8,
          color: "#F4EFE6",
          weight: 3,
          fillColor: selectedDestination === index ? "#F45B16" : "#092D29",
          fillOpacity: 1,
        }).addTo(markers);

        // Model output is untrusted: Leaflet popups are set as innerHTML.
        marker.bindPopup(
          `<strong>${escapeHtml(destination.name)}</strong><br/>${escapeHtml(destination.country)}<br/>${escapeHtml(destination.estimatedBudget)} ${escapeHtml(destination.currency)}`
        );

        marker.on("click", () => setSelectedDestination(index));
      });

      if (bounds.isValid()) {
        map.fitBounds(bounds, { padding: [35, 35], maxZoom: 5 });
      }

      window.setTimeout(() => map.invalidateSize(), 120);
    }

    void initialiseDestinationMap().catch((err) => {
      console.error("Unable to initialise destination map:", err);
      setError("The destination map could not load. You can still select a destination from the cards.");
    });

    return () => {
      disposed = true;
    };
  }, [destinations, selectedDestination]);

  useEffect(() => {
    // Coming back to /plan (from Stays, Maps, or after Google sign-in) restores the
    // plan you were on, unless you arrived with a new prompt from the AI pill.
    // Restored on the next frame: this reads localStorage, an external store.
    const active = initialPrompt ? null : getPlan(getActivePlanId());
    const frame = active ? window.requestAnimationFrame(() => loadPlan(active)) : 0;
    let authSub: { unsubscribe: () => void } | null = null;
    try {
      authSub = createClient().auth.onAuthStateChange((event) => {
        if (event === "SIGNED_IN" && pendingAccountSaveRef.current) {
          pendingAccountSaveRef.current = false;
          window.setTimeout(() => void persistRef.current(), 300);
        }
      }).data.subscription;
    } catch {
      // Supabase not configured: account saving is unavailable, local plans still work.
    }
    return () => {
      window.cancelAnimationFrame(frame);
      authSub?.unsubscribe();
    };
    // Runs once on mount; loadPlan only sets state.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    return () => {
      requestRef.current?.abort();
      requestRef.current = null;
      mapRef.current?.remove();
      mapRef.current = null;
      markerLayerRef.current = null;
      leafletRef.current = null;
    };
  }, []);

  function scrollToSection(target: string) {
    document.getElementById(target)?.scrollIntoView({ behavior: "smooth", block: "start" });
  }

  function handleQuickTool(label: string, target: string) {
    setActiveTool(label);
    scrollToSection(target);
  }

  function handleNewTrip() {
    // Cancel any in-flight generation so late events cannot repopulate the reset form.
    selectPlanId(null);
    setCompareOpen(false);
    requestRef.current?.abort();
    requestRef.current = null;
    lastActionRef.current = null;
    setRetryKind(null);
    setLoading(false);
    setPrompt("");
    setMessage("");
    setTrip(null);
    setHasSavedTrip(false);
    setMessages([]);
    setError("");
    setTravellers("To confirm");
    setBudget("To confirm");
    setDuration("7 days");
    setCurrency("INR");
    setStartDate("");
    setEndDate("");
    setAgeGroup("Not specified");
    setDepartureCity("");
    setAgeGroups("");
    setArrivalTime("Not sure");
    setDepartureTime("Not sure");
    setMissingDetails([]);
    setAwaitingDetails(false);
    pendingRequestRef.current = null;
    setDestinations([]);
    setSelectedDestination(null);
    setConfirmed(false);
    setHasSavedTrip(false);
    setSaveNotice("");
    setExpandedDay(0);
    setActiveNavigation("Create Trip");

    window.setTimeout(() => promptInputRef.current?.focus(), 60);
  }

  async function persistTrip() {
    if (!trip || savingTrip || hasSavedTrip) return;
    if (travellers === "To confirm") { setSaveNotice("Choose the number of travellers before saving this trip."); return; }
    setSavingTrip(true); setSaveNotice(""); setError("");
    try {
      const travellerCount = Number.parseInt(travellers, 10);
      const savedTrip = await saveTrip({
        title: trip.title, destination: trip.destination, duration: trip.duration,
        travellers: Math.min(50, Math.max(1, travellerCount)), budget: trip.estimatedBudget,
        currency: trip.currency, status: "planned", start_date: startDate || null, end_date: endDate || null,
        itinerary: { overview: trip.overview, cities: trip.cities, dailyItinerary: trip.dailyItinerary, practicalNotes: trip.practicalNotes },
      });
      setHasSavedTrip(true);
      setSaveNotice("Saved to My Trips in your account.");
      const local = getPlan(planIdRef.current);
      if (local) upsertPlan({ ...local, savedToAccount: true, tripId: savedTrip.id });
    } catch (err) {
      const message = err instanceof Error ? err.message : "";
      if (/sign in/i.test(message)) {
        pendingAccountSaveRef.current = true;
        setSaveNotice("Sign in to save this plan to your account. It's already kept on this device.");
        window.dispatchEvent(new Event("voyage:open-auth"));
      } else {
        setSaveNotice(message || "This plan couldn't be saved. Please try again.");
      }
    } finally { setSavingTrip(false); }
  }
  useEffect(() => {
    persistRef.current = persistTrip;
  });

  async function copyItinerary() {
    if (!trip) return;
    const text = [
      trip.title,
      trip.destination,
      trip.duration,
      trip.estimatedBudget,
      ...trip.dailyItinerary.map((day) => {
        const activities = day.activities.map((activity) =>
          typeof activity === "string"
            ? activity
            : `${activity.time} · ${activity.title}\n${activity.description}\nDuration: ${activity.duration}\nEstimated cost (group): ${formatMoney(activity.estimatedCost, trip.currency || currency)}\nLocal tip: ${activity.localTip}`
        );
        return `${day.day} · ${day.location}\n${day.title}\n${activities.join("\n\n")}`;
      }),
    ].join("\n\n");
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      setError("Clipboard access is unavailable in this browser.");
    }
  }

  const breakdown = trip && !loading ? computeBudget(trip.dailyItinerary, budget) : null;
  const breakdownCurrency = trip?.currency || currency;

  return (
    <div className={styles.studio}>
      <div className={styles.workspace}>
        <aside className={styles.sidebar} aria-label="Trip planning navigation">
          <div className={styles.sidebarIntro}>
            <span className={styles.sidebarEyebrow}>YOUR PLANNING SPACE</span>
            <h1>Plan<span>.</span></h1>
            <p>Build, customise and perfect your next journey.</p>
          </div>

          <div className={styles.chatPane} id="plan-prompt">
            <div className={styles.chatScroll}>
              {messages.length === 0 ? (
                <>
                  <div className={styles.assistantMessage}>
                    <small>VOYAGE AI</small>Where would you like to go? Tell me in your own words: how many days, who is coming and roughly what you want to spend. I will build the plan next to this chat, and you can change it by chatting.
                  </div>
                  <div className={styles.quickStart} aria-label="Quick start">
            <div className={styles.chipRow}>
              <span className={styles.chipLabel}>Try</span>
              {STARTER_PROMPTS.map((text) => (
                <button type="button" key={text} className={styles.chip} onClick={() => runStarter(text)} disabled={loading}>{text}</button>
              ))}
            </div>
            {STYLE_GROUPS.map((group) => (
              <div className={styles.chipRow} key={group.label}>
                <span className={styles.chipLabel}>{group.label}</span>
                {group.options.map((option) => (
                  <button
                    type="button"
                    key={option}
                    className={`${styles.chip} ${styleChips.includes(option) ? styles.chipOn : ""}`}
                    aria-pressed={styleChips.includes(option)}
                    onClick={() => toggleStyle(option, group.options)}
                  >{option}</button>
                ))}
              </div>
            ))}
                  </div>
                </>
              ) : (
            <section className={styles.chatConversation} id="plan-conversation" aria-label="Planning conversation">
              {messages.map((item, index) => (
                <div key={index} className={item.role === "user" ? styles.userMessage : styles.assistantMessage}>
                  <small>{item.role === "user" ? "YOU" : "VOYAGE AI"}</small>{item.content}
                </div>
              ))}
              {refineError && <p className={styles.refineError} role="alert">{refineError}</p>}
              <form
                className={styles.refineForm}
                onSubmit={(event) => {
                  if (trip && !loading) {
                    event.preventDefault();
                    void refinePlan(message);
                  } else {
                    handleSubmit(event, true);
                  }
                }}
              >
                <span>✧</span>
                <input
                  value={message}
                  onChange={(event) => setMessage(event.target.value)}
                  placeholder={trip ? "Change something: “make Day 2 slower”, “cheaper stays”…" : "Refine your journey…"}
                  aria-label="Refine your trip"
                  disabled={loading || refining !== null}
                />
                <button type="submit" disabled={!message.trim() || loading || refining !== null}>{loading || refining ? "…" : "→"}</button>
              </form>
              <AttachDocs onUse={setMessage} disabled={loading || refining !== null} mode={trip ? "change" : "new"} />
              {refining && (
                <p className={styles.refineStatus} role="status">
                  {refining === "routing" ? "Working out which days to change…" : `Rewriting ${refining.map((n) => `Day ${n}`).join(", ")}…`}
                </p>
              )}
            </section>
              )}
            </div>
            {trip && !loading && (
              <button type="button" className={styles.jumpToPlan} onClick={() => scrollToSection("plan-overview")}>See your itinerary ↓</button>
            )}
            {messages.length === 0 && (
            <form className={styles.chatPrompt} onSubmit={handleSubmit}>
              <span className={styles.promptSpark}>✧</span>
              <input
                ref={promptInputRef}
                value={message}
                onChange={(event) => setMessage(event.target.value)}
                placeholder="Describe your trip…"
                aria-label="Describe the trip you want to plan"
                disabled={loading}
              />
              <button type="submit" disabled={!message.trim() || loading} aria-label="Discover destinations">{loading ? "…" : "→"}</button>
            </form>
            )}
            {messages.length === 0 && <AttachDocs onUse={setMessage} disabled={loading} />}
          </div>

          <section className={styles.planTabs} aria-label="Your plans">
            <div className={styles.planTabsHeader}>
              <span className={styles.sidebarEyebrow}>YOUR PLANS{plans.length ? ` · ${plans.length}` : ""}</span>
              <button type="button" className={styles.planTabsNew} onClick={handleNewTrip} aria-label="Start a new plan">＋ New</button>
            </div>
            {plans.length === 0 ? (
              <p className={styles.planTabsEmpty}>Plans you create stay here on this device, so you can switch between them and compare.</p>
            ) : (
              <ul className={styles.planTabList} role="tablist" aria-orientation="vertical">
                {plans.map((plan) => {
                  const active = plan.id === activePlanId;
                  return (
                    <li key={plan.id} className={active ? styles.planTabActive : styles.planTab}>
                      <button
                        type="button"
                        role="tab"
                        aria-selected={active}
                        className={styles.planTabButton}
                        onClick={() => { loadPlan(plan); setCompareOpen(false); scrollToSection("plan-overview"); }}
                        disabled={(loading || refining !== null) && !active}
                      >
                        <strong>{plan.trip.title}</strong>
                        <small>
                          {plural(plan.trip.dailyItinerary.length, "day")} · {formatMoney(plan.trip.estimatedBudget, plan.trip.currency)}
                          {plan.savedToAccount ? " · in Trips" : ""}
                        </small>
                      </button>
                      <button type="button" className={styles.planTabRemove} onClick={() => removePlan(plan)} aria-label={`Remove ${plan.trip.title}`}>×</button>
                    </li>
                  );
                })}
              </ul>
            )}
            {plans.length >= 2 && (
              <button
                type="button"
                className={compareOpen ? styles.compareToggleActive : styles.compareToggle}
                onClick={() => { setCompareOpen((open) => !open); window.setTimeout(() => scrollToSection("plan-compare"), 60); }}
              >
                ⇆ {compareOpen ? "Hide comparison" : `Compare ${Math.min(plans.length, 4)} plans`}
              </button>
            )}
          </section>
        </aside>

        <div className={styles.mainColumn}>
          <header className={styles.pageHeading}>
            <div>
              <p className={styles.eyebrow}>TRIP PLANNER</p>
              <h2>Plan Your Next Journey<span>.</span></h2>
              <p>A smarter way to plan trips — with AI, considered details and room to make it yours.</p>
            </div>
            <button type="button" className={styles.newTripButton} onClick={handleNewTrip}>＋ New trip</button>
          </header>



          {destinations.length > 0 && (
            <section className={styles.destinationSection} id="plan-destinations">
              <div className={styles.sectionHeaderCompact}>
                <div>
                  <span className={styles.sectionEyebrow}>DISCOVER YOUR OPTIONS</span>
                  <h3>Where would you like to go?</h3>
                  <p>Compare the destinations, then select one to continue.</p>
                </div>
                <span className={styles.helperText}>{destinations.length} destinations found</span>
              </div>

              <div className={styles.destinationGrid}>
                {destinations.map((destination, index) => (
                  <button
                    type="button"
                    key={`${destination.name}-${destination.country}`}
                    className={`${styles.destinationCard} ${selectedDestination === index ? styles.destinationCardSelected : ""}`}
                    onClick={() => {
                      setSelectedDestination(index);
                      setConfirmed(false);
                    }}
                    aria-pressed={selectedDestination === index}
                  >
                    <span
                      className={styles.destinationImage}
                      style={{ backgroundImage: `url("${destinationImages[index % destinationImages.length]}")` }}
                    >
                      <span className={styles.destinationNumber}>{String(index + 1).padStart(2, "0")}</span>
                      {selectedDestination === index && <span className={styles.destinationSelectedLabel}>Selected</span>}
                    </span>
                    <span className={styles.destinationCardBody}>
                      <strong>{destination.name}</strong>
                      <small>{destination.country} · {destination.tagline}</small>
                      <span>{destination.description}</span>
                      <span className={styles.destinationBudget}>
                        {destination.estimatedBudget} {destination.currency}
                        <small>Estimated trip budget</small>
                      </span>
                      <span className={styles.destinationReason}>{destination.whyItFits}</span>
                      <span className={styles.destinationTags}>
                        {(Array.isArray(destination.bestFor) ? destination.bestFor : typeof destination.bestFor === 'string' ? [destination.bestFor] : []).slice(0, 3).map((item) => <i key={item}>{item}</i>)}
                      </span>
                    </span>
                  </button>
                ))}
              </div>

              <div className={styles.destinationMapPanel}>
                <div className={styles.destinationMapHeading}>
                  <div>
                    <span className={styles.sectionEyebrow}>EXPLORE THE MAP</span>
                    <h4>Compare locations</h4>
                  </div>
                  <span>Choose a pin or a destination card</span>
                </div>
                <div ref={mapElementRef} className={styles.destinationMap} aria-label="Map showing recommended destinations" />
                <p className={styles.mapAttributionNote}>Map data © OpenStreetMap contributors. Pin locations are approximate.</p>
              </div>
            </section>
          )}

          <nav className={styles.quickTools} aria-label="Trip planning tools">
            {quickTools.map((tool) => tool.href ? (
              <Link key={tool.label} href={trip && activePlanId ? `${tool.href}?plan=${activePlanId}` : tool.href} className={styles.quickTool}>
                <span>{tool.icon}</span>{tool.label} <span aria-hidden="true">↗</span>
              </Link>
            ) : (
              <button
                type="button"
                key={tool.label}
                className={activeTool === tool.label ? styles.quickToolActive : styles.quickTool}
                onClick={() => handleQuickTool(tool.label, tool.target ?? "plan-itinerary")}
              >
                <span>{tool.icon}</span>{tool.label}
              </button>
            ))}
          </nav>

          {compareOpen && plans.length >= 2 && (
            <PlanComparison
              plans={plans.slice(0, 4)}
              activeId={activePlanId}
              onOpen={(plan) => { loadPlan(plan); setCompareOpen(false); window.setTimeout(() => scrollToSection("plan-overview"), 60); }}
            />
          )}

          {error && (
            <div className={styles.errorCard} role="alert">
              <strong>We couldn’t complete your plan.</strong>
              <p>{error}</p>
              {retryKind && (
                <button type="button" onClick={retryLastAction} disabled={loading}>
                  {retryKind === "itinerary" ? "Retry itinerary" : "Try destination search again"}
                </button>
              )}
            </div>
          )}

          {!trip && !loading && destinations.length === 0 && messages.length === 0 && (
            <section className={styles.emptyPlan} aria-label="Your itinerary will appear here">
              <span className={styles.sectionEyebrow}>YOUR ITINERARY</span>
              <h3>It builds here as you chat<span>.</span></h3>
              <p>Start in the chat with a sentence, or tap one of the ideas. You will see each day, the map and the budget fill in, and you can keep changing it by typing, like &ldquo;make Day 2 slower&rdquo; or &ldquo;cheaper stays&rdquo;.</p>
              <ol>
                <li>Say where, for how long and roughly what you can spend.</li>
                <li>Pick a destination if I show a few options.</li>
                <li>Read the days, then ask for any change.</li>
              </ol>
            </section>
          )}

          <section className={styles.planCard} id="plan-overview">
            <div className={styles.sectionHeader}>
              <div>
                <span className={styles.sectionEyebrow}>YOUR JOURNEY</span>
                <h3>{trip?.title || "Your trip plan"}</h3>
                <p>{trip?.overview || "Your personalised itinerary will take shape here."}</p>
              </div>
              <button type="button" className={styles.outlineButton} onClick={handleNewTrip}>＋ Start fresh</button>
            </div>

            {trip ? (
              <div className={styles.tripOverviewRow}>
                <div className={styles.tripThumb} style={{ backgroundImage: cityBackground(trip.cities[0]?.name) }} />
                <div className={styles.tripOverviewCopy}>
                  <strong>{trip.title}</strong>
                  <span>{trip.destination}</span>
                  <div className={styles.tripMeta}><span>▦ {trip.duration}</span><span>♙ {travellers}</span><span>{formatMoney(trip.estimatedBudget, trip.currency || currency)} est. total</span></div>
                </div>
                <div style={{display:"flex",gap:8,alignItems:"center"}}><button type="button" className={styles.copyButton} onClick={copyItinerary}>{copied ? "Copied" : "Copy plan"}</button><button type="button" className={styles.copyButton} onClick={()=>void persistTrip()} disabled={savingTrip || hasSavedTrip || loading}>{savingTrip ? "Saving…" : hasSavedTrip ? "Saved to Trips" : "Save to Trips"}</button></div>
              </div>
            ) : (
              <div className={styles.emptyPlan}>
                <span className={styles.emptySpark}>✧</span>
                <div>
                  <strong>Start with a destination, a date or an idea.</strong>
                  <p>Try “A relaxed week in Japan for five travellers” or “A beach escape in Bali”.</p>
                </div>
              </div>
            )}
            {saveNotice && <p className={styles.helperText} role="status">{saveNotice}</p>}
          </section>

          <section className={styles.tripDetails} id="plan-budget">
            <div className={styles.sectionHeaderCompact}>
              <div><span className={styles.sectionEyebrow}>MAKE IT YOURS</span><h3>Trip details</h3></div>
              <span className={styles.helperText}>Travellers and budget are needed to plan. The rest makes the plan sharper.</span>
            </div>
            {awaitingDetails && (
              <div className={`${styles.detailsNotice} ${missingDetails.length ? "" : styles.detailsNoticeReady}`} role="status">
                <span>✧</span>
                <div>
                  {missingDetails.length > 0 ? (
                    <>
                      <strong>Before VOYAGE plans this trip:</strong>{" "}
                      {missingDetails.map((item) => (item === "travellers" ? "how many people are travelling" : "your total budget")).join(" and ")}.
                      {" "}Fill in the highlighted {missingDetails.length === 1 ? "field" : "fields"}, then continue.
                    </>
                  ) : (
                    <><strong>All set.</strong> Continue to build your plan.</>
                  )}
                  <div style={{ marginTop: 8 }}>
                    <button
                      type="button"
                      className={missingDetails.length ? styles.copyButton : styles.continueReady}
                      onClick={continuePendingRequest}
                      disabled={loading || missingDetails.length > 0}
                    >
                      Continue planning →
                    </button>
                  </div>
                </div>
              </div>
            )}
            <div className={styles.detailsGrid}>
              <label className={styles.detailField}>
                <span>Starting city / airport</span>
                <input type="text" value={departureCity} onChange={(event) => setDepartureCity(event.target.value)} placeholder="e.g. Bengaluru (BLR)" maxLength={100} />
              </label>
              <label className={styles.detailField}>
                <span>Duration{datesDays ? " · set by your dates" : ""}</span>
                <select
                  value={effectiveDuration}
                  onChange={(event) => setDuration(event.target.value)}
                  disabled={datesDays !== null}
                  title={datesDays ? "Clear the travel dates to choose a duration manually." : undefined}
                >
                  {durationOptions.map((option) => <option key={option}>{option}</option>)}
                </select>
              </label>
              <label className={`${styles.detailField} ${missingDetails.includes("travellers") ? styles.detailFieldMissing : ""}`}>
                <span>Travellers · required</span>
                <select value={travellers} onChange={(event) => { setTravellers(event.target.value); setMissingDetails((items) => items.filter((item) => item !== "travellers" || event.target.value === "To confirm")); }}>
                  <option>To confirm</option><option>1 traveller</option><option>2 travellers</option><option>3 travellers</option><option>4 travellers</option><option>5 travellers</option><option>6+ travellers</option>
                </select>
              </label>
              <label className={`${styles.detailField} ${missingDetails.includes("budget") ? styles.detailFieldMissing : ""}`}>
                <span>Total budget · required</span>
                <input
                  type="text"
                  inputMode="numeric"
                  value={budget === "To confirm" ? "" : budget}
                  onChange={(event) => {
                    const value = event.target.value;
                    setBudget(value || "To confirm");
                    if (hasBudget(value)) setMissingDetails((items) => items.filter((item) => item !== "budget"));
                  }}
                  onKeyDown={(event) => {
                    if (event.key === "Enter" && awaitingDetails && hasBudget(event.currentTarget.value) && travellers !== "To confirm") {
                      event.preventDefault();
                      continuePendingRequest();
                    }
                  }}
                  placeholder="Total for everyone, e.g. 200000"
                />
              </label>
              <label className={styles.detailField}>
                <span>Currency</span>
                <select value={currency} onChange={(event) => setCurrency(event.target.value)}>
                  {currencyOptions.map((option) => <option key={option.code} value={option.code}>{option.label}</option>)}
                </select>
              </label>
              <label className={styles.detailField}>
                <span>Departure date</span>
                <input type="date" value={startDate} max={endDate || undefined} onChange={(event) => { setStartDate(event.target.value); setConfirmed(false); }} />
              </label>
              <label className={styles.detailField}>
                <span>Return date</span>
                <input type="date" value={endDate} min={startDate || undefined} onChange={(event) => { setEndDate(event.target.value); setConfirmed(false); }} />
              </label>
              <label className={styles.detailField}>
                <span>Arriving on day 1</span>
                <select value={arrivalTime} onChange={(event) => setArrivalTime(event.target.value)}>
                  {ARRIVAL_OPTIONS.map((option) => <option key={option}>{option}</option>)}
                </select>
              </label>
              <label className={styles.detailField}>
                <span>Leaving on the last day</span>
                <select value={departureTime} onChange={(event) => setDepartureTime(event.target.value)}>
                  {DEPARTURE_OPTIONS.map((option) => <option key={option}>{option}</option>)}
                </select>
              </label>
              <label className={styles.detailField}>
                <span>Traveller age group</span>
                <select value={ageGroup} onChange={(event) => setAgeGroup(event.target.value)}>
                  <option>Not specified</option><option>Adults only</option><option>Families with children</option><option>Mixed ages</option><option>Senior travellers</option>
                </select>
              </label>
              <label className={styles.detailField}>
                <span>Age groups</span>
                <input
                  type="text"
                  value={ageGroups}
                  onChange={(event) => { setAgeGroups(event.target.value); setConfirmed(false); }}
                  placeholder="e.g. Adults 25–40, children 8–12"
                />
              </label>
            </div>
          </section>

          {selectedDestination !== null && destinations[selectedDestination] && (
            <section className={styles.confirmationSection} id="plan-confirmation">
              <span className={styles.sectionEyebrow}>REVIEW BEFORE WE PLAN</span>
              <h3>Confirm your journey details</h3>
              <p>VOYAGE will only create your itinerary after you approve this summary.</p>
              <div className={styles.confirmationSummary}>
                <strong>{destinations[selectedDestination].name}, {destinations[selectedDestination].country}</strong>
                <span>{effectiveDuration} · {travellers}</span>
                <span>Arriving: {arrivalTime.toLowerCase()} · Leaving: {departureTime.toLowerCase()}</span>
                <span>{startDate || "Dates flexible"}{endDate ? ` to ${endDate}` : ""}</span>
                <span>Age groups: {ageGroups || "Not specified"}</span>
                <span>Budget: {hasBudget(budget) ? formatMoney(budget, currency) : "not set yet"}</span>
                <span>Estimated destination budget: {destinations[selectedDestination].estimatedBudget} {destinations[selectedDestination].currency}</span>
              </div>
              <label className={styles.confirmationCheck}>
                <input type="checkbox" checked={confirmed} onChange={(event) => setConfirmed(event.target.checked)} />
                <span>I have reviewed and approve this destination and trip information.</span>
              </label>
              <button
                type="button"
                className={styles.confirmationButton}
                disabled={!confirmed || loading}
                onClick={generateConfirmedItinerary}
              >
                {loading ? "Creating your itinerary…" : "Confirm & create my itinerary"}
              </button>
            </section>
          )}

          <section className={styles.itinerarySection} id="plan-itinerary">
            <div className={styles.sectionHeaderCompact}>
              <div><span className={styles.sectionEyebrow}>DAY BY DAY</span><h3>Build your itinerary</h3></div>
              {trip && <span className={styles.helperText}>{plural(trip.dailyItinerary.length, "day")} planned{loading && plannerTotal ? ` of ${plannerTotal}` : ""}</span>}
            </div>

            {loading && (
              <div className={`${styles.loadingCard} ${trip ? styles.loadingCardCompact : ""}`} role="status" aria-live="polite">
                <span className={styles.loadingSpark}>✧</span>
                <div>
                  <strong>{plannerProgress}</strong>
                  <p>
                    {plannerTotal > 0
                      ? `${plannerCompleted} of ${plannerTotal} days completed. Your itinerary is being assembled as each day is ready.`
                      : "Creating your trip overview and checking the details you shared."}
                  </p>
                  {plannerTotal === 0 && <SlowStartHint />}
                  {plannerTotal > 0 && (
                    <div
                      role="progressbar"
                      aria-label="Itinerary generation progress"
                      aria-valuemin={0}
                      aria-valuemax={plannerTotal}
                      aria-valuenow={plannerCompleted}
                      style={{
                        height: 5,
                        marginTop: 10,
                        borderRadius: 99,
                        overflow: "hidden",
                        background: "rgba(9,45,41,0.12)",
                      }}
                    >
                      <div
                        style={{
                          height: "100%",
                          width: `${Math.min(100, plannerCompleted / plannerTotal * 100)}%`,
                          background: "#092D29",
                          transition: "width 300ms ease",
                        }}
                      />
                    </div>
                  )}
                </div>
              </div>
            )}

            {/* Days render as soon as they stream in, not only when the whole trip is done. */}
            {trip && (
              <>
                <div className={styles.cityGrid}>
                  {trip.cities.map((city) => {
                    const image = cityPhoto(city.name);
                    return (
                      <article className={styles.cityCard} key={city.name}>
                        <div className={styles.cityImage} style={{ backgroundImage: image ? `url("${image}")` : "linear-gradient(135deg,#244c43,#b79a77)" }}>
                          <span>{city.days}</span><h4>{city.name}</h4>
                        </div>
                        <div className={styles.cityCopy}><p>{city.description}</p><span>{Array.isArray(city.highlights) ? city.highlights.join(" · ") : String(city.highlights ?? "")}</span></div>
                      </article>
                    );
                  })}
                </div>

                <div className={styles.dayList}>
                  {trip.dailyItinerary.map((day, index) => (
                    <article className={styles.dayCard} key={`${day.day}-${index}`}>
                      <button type="button" className={styles.dayToggle} onClick={() => setExpandedDay(expandedDay === index ? null : index)} aria-expanded={expandedDay === index}>
                        <span className={styles.dayNumber}>{String(index + 1).padStart(2, "0")}</span>
                        <span className={styles.dayTitle}><small>{day.day} · {day.location}</small><strong>{day.title}</strong></span>
                        <span className={styles.dayChevron}>{expandedDay === index ? "−" : "+"}</span>
                      </button>
                      {expandedDay === index && (
                        <div className={styles.dayDetails}>
                          {dayLoad(day.activities).warning && <p className={styles.loadWarning} role="note">⚠ {dayLoad(day.activities).warning}</p>}
                          <div className={styles.experienceTimeline}>
                            {PERIODS.map((period) => {
                              // Strings and unrecognised periods are shown once, under "Flexible time",
                              // instead of being repeated in every period or silently dropped.
                              const activities = day.activities.filter((activity) => {
                                const known = typeof activity !== "string" && (PERIODS as readonly string[]).includes(activity.period);
                                return known ? (activity as TripActivity).period === period : period === "flexible";
                              });

                              if (!activities.length) return null;

                              return (
                                <section className={styles.experiencePeriod} key={period}>
                                  <div className={styles.periodHeading}>
                                    <span className={styles.periodDot} />
                                    <h4>{period === "flexible" ? "Flexible time" : period}</h4>
                                  </div>
                                  <div className={styles.experienceCards}>
                                    {activities.map((activity, activityIndex) => (
                                      <article className={styles.experienceCard} key={`${period}-${activityIndex}`}>
                                        {typeof activity === "string" ? (
                                          <p>{activity}</p>
                                        ) : (
                                          <>
                                            <div className={styles.experienceMeta}>
                                              <span>{activity.time}</span>
                                              <span>{activity.duration}</span>
                                            </div>
                                            <h5>{activity.title}</h5>
                                            <p>{activity.description}</p>
                                            {activity.why && <p className={styles.whyLine}><b>Why this:</b> {activity.why}</p>}
                                            <div className={styles.experienceFooter}>
                                              <span>Est. cost for the group</span>
                                              <strong>{formatMoney(activity.estimatedCost, trip.currency || currency) || "Not estimated"}</strong>
                                            </div>
                                            {activity.localTip && activity.localTip !== "No special tip" && (
                                              <div className={styles.localTip}>
                                                <strong>Local tip</strong>
                                                <span>{activity.localTip}</span>
                                              </div>
                                            )}
                                          </>
                                        )}
                                      </article>
                                    ))}
                                  </div>
                                </section>
                              );
                            })}
                          </div>
                          <div className={styles.dayLogistics}>
                            <span><b>Getting around</b>{day.transport}{day.transportCost ? ` · ${formatMoney(day.transportCost, trip.currency || currency)}` : ""}</span>
                            <span><b>Stay</b>{day.stay}{day.stayCost && day.stayCost !== "0" ? ` · ${formatMoney(day.stayCost, trip.currency || currency)} for the night` : ""}</span>
                          </div>
                          {!loading && (
                            <form
                              className={styles.dayEdit}
                              onSubmit={(event) => {
                                event.preventDefault();
                                const field = event.currentTarget.elements.namedItem("change") as HTMLInputElement | null;
                                const value = field?.value.trim() || "Suggest a different, better version of this day.";
                                void refinePlan(value, [index + 1]).then(() => { if (field) field.value = ""; });
                              }}
                            >
                              <input name="change" placeholder={`Change Day ${index + 1}: slower pace, more food, kid-friendly…`} aria-label={`What should change on Day ${index + 1}`} disabled={refining !== null} />
                              <button type="submit" disabled={refining !== null}>
                                {Array.isArray(refining) && refining.includes(index + 1) ? "Rewriting…" : `Regenerate Day ${index + 1}`}
                              </button>
                            </form>
                          )}
                        </div>
                      )}
                    </article>
                  ))}
                  {loading && plannerTotal > trip.dailyItinerary.length && (
                    <div className={styles.dayPending} aria-hidden="true">
                      <span className={styles.dayNumber}>{String(trip.dailyItinerary.length + 1).padStart(2, "0")}</span>
                      <span>Day {trip.dailyItinerary.length + 1} is being planned…</span>
                    </div>
                  )}
                </div>
              </>
            )}

            {!loading && !trip && !error && (
              <div className={styles.emptyItinerary}>
                <span>▤</span><strong>Your itinerary will appear here.</strong><p>Discover destinations, choose your favourite and confirm your trip details to create an itinerary.</p>
              </div>
            )}
          </section>

          <section className={styles.essentialsSection} id="plan-essentials">
            <div className={styles.sectionHeaderCompact}>
              <div><span className={styles.sectionEyebrow}>BEFORE YOU GO</span><h3>Travel essentials</h3></div>
              <span className={styles.helperText}>A space for the details that complete the journey</span>
            </div>
            <div className={styles.essentialGrid}>
              <article><span>✈</span><strong>Flights</strong><p>Flight search isn’t connected yet. Upload your tickets to your travel wallet to keep them with your trip.</p><Link href="/wallet">Open wallet ↗</Link></article>
              <article><span>▱</span><strong>Stays</strong><p>Collect accommodation choices for each stop.</p><Link href={trip && activePlanId ? `/stays?plan=${activePlanId}` : "/stays"}>{trip ? "Stays for this plan ↗" : "Explore stays ↗"}</Link></article>
              <article><span>◎</span><strong>Places & activities</strong><p>Save the experiences you want to make time for.</p><Link href={trip && activePlanId ? `/explore?plan=${activePlanId}` : "/explore"}>{trip ? "Places in this plan ↗" : "Explore places ↗"}</Link></article>
            </div>
            {trip?.practicalNotes?.length ? <div className={styles.practicalNotes}><strong>Good to know</strong><ul>{trip.practicalNotes.map((note, index) => <li key={index}>{note}</li>)}</ul></div> : null}
          </section>

          <section className={styles.savedSection} id="plan-saved">
            <span className={styles.sectionEyebrow}>YOUR COLLECTION</span>
            <h3>Saved plans</h3>
            <p>
              {trip
                ? "Save this itinerary to your personal Trips collection."
                : "Discover destinations and confirm your trip before generating an itinerary."}
            </p>
            <div className={styles.savedActions}>
              <Link href="/trips" className={styles.textLink}>
                Go to My Trips <span aria-hidden="true">↗</span>
              </Link>
            </div>
          </section>
        </div>

        <aside className={styles.summaryRail}>
          <section className={styles.summaryCard}>
            <span className={styles.sectionEyebrow}>TRIP SUMMARY</span>
            {trip ? (
              <>
                <div className={styles.summaryImageStrip}>
                  {trip.cities.slice(0, 3).map((city) => <span key={city.name} style={{ backgroundImage: cityBackground(city.name) }} />)}
                </div>
                <h3>{trip.title}</h3>
                <p className={styles.summaryDestination}>{trip.destination}</p>
                <div className={styles.summaryFacts}><span>▦ {trip.duration}</span><span>♙ {travellers}</span><span>⌖ {plural(trip.cities.length, "stop")}</span></div>
              </>
            ) : (
              <div className={styles.summaryEmpty}><span>✧</span><strong>Your journey starts with an idea.</strong><p>Generate a plan to see its summary here.</p></div>
            )}
          </section>

          {breakdown && breakdown.itemised && (
              <section className={styles.breakdownCard} aria-label="Itemised budget">
                <span className={styles.sectionEyebrow}>ITEMISED BUDGET</span>
                <dl>
                  <div><dt>Stays</dt><dd>{formatMoney(String(breakdown.stays), breakdownCurrency)}</dd></div>
                  <div><dt>Activities &amp; food</dt><dd>{formatMoney(String(breakdown.activities), breakdownCurrency)}</dd></div>
                  <div><dt>Local transport</dt><dd>{formatMoney(String(breakdown.transport), breakdownCurrency)}</dd></div>
                  <div><dt>Buffer (10%)</dt><dd>{formatMoney(String(breakdown.buffer), breakdownCurrency)}</dd></div>
                  <div className={styles.breakdownTotal}><dt>Total</dt><dd>{formatMoney(String(breakdown.total), breakdownCurrency)}</dd></div>
                </dl>
                {breakdown.budget !== null && breakdown.difference !== null && (
                  <p className={breakdown.status === "over" ? styles.breakdownOver : breakdown.status === "tight" ? styles.breakdownTight : styles.breakdownOk}>
                    {breakdown.status === "over"
                      ? `Over your ${formatMoney(String(breakdown.budget), breakdownCurrency)} budget by ${formatMoney(String(-breakdown.difference), breakdownCurrency)}.`
                      : breakdown.status === "tight"
                        ? `Within budget, with ${formatMoney(String(breakdown.difference), breakdownCurrency)} to spare. That's tight.`
                        : `Within budget, with ${formatMoney(String(breakdown.difference), breakdownCurrency)} to spare.`}
                  </p>
                )}
                {breakdown.status === "over" && (
                  <button type="button" className={styles.copyButton} onClick={() => void refinePlan(`Bring the total under ${formatMoney(String(breakdown.budget), breakdownCurrency)}: cheaper stays and activities, keep the highlights.`)} disabled={refining !== null}>
                    {refining ? "Updating…" : "Make it fit my budget"}
                  </button>
                )}
                <p className={styles.breakdownNote}>Excludes flights or trains to get there. Estimates for {travellers}; check prices before booking.</p>
              </section>
          )}

          {/* The AI's single rough figure is only shown when there is no itemised total. */}
          {!(breakdown && breakdown.itemised) && (
          <section className={styles.budgetCard}>
            <span className={styles.sectionEyebrow}>ESTIMATED BUDGET</span>
            <strong>{trip ? formatMoney(trip.estimatedBudget, trip.currency || currency) : hasBudget(budget) ? formatMoney(budget, currency) : "Add your budget"}</strong>
            <p>
              {trip
                ? `AI estimate for ${travellers === "To confirm" ? "the whole trip" : travellers}${hasBudget(budget) ? `, against your budget of ${formatMoney(budget, currency)}` : ""}. Confirm current prices before booking.`
                : "Your total for everyone, in the currency you choose. Destination budgets are estimates, not live quotes."}
            </p>
          </section>
          )}

          <section className={styles.summaryActions}>
            {trip && !loading && (
              <>
                <button type="button" className={styles.summarySave} onClick={() => void persistTrip()} disabled={savingTrip || hasSavedTrip}>
                  {savingTrip ? "Saving…" : hasSavedTrip ? "Saved to Trips ✓" : "Save to Trips"} <span>{hasSavedTrip ? "" : "↗"}</span>
                </button>
                <p className={styles.summaryNote} role="status">
                  {saveNotice || (activePlanId ? "Kept on this device. Save to Trips to keep it in your account." : "")}
                </p>
                {activePlanId && (
                  <>
                    <Link href={`/stays?plan=${activePlanId}`}>Stays for this plan <span>↗</span></Link>
                    <Link href={`/explore?plan=${activePlanId}`}>Places in this plan <span>↗</span></Link>
                    <Link href={`/maps?plan=${activePlanId}`}>Map of this plan <span>↗</span></Link>
                    <div className={styles.exportBox}>
                      <ExportActions
                        plan={{ title: trip.title, destination: trip.destination, dailyItinerary: trip.dailyItinerary }}
                        startDate={startDate}
                        printHref={`/print?plan=${encodeURIComponent(activePlanId)}`}
                        shareTripId={activeTripId}
                        shareHint={activeTripId ? undefined : "Save to Trips to get a link you can share."}
                        compact
                      />
                      {activeTripId && <p className={styles.summaryNote}>The link shows the version saved in Trips.</p>}
                    </div>
                  </>
                )}
              </>
            )}
            <button
              type="button"
              onClick={() => {
                const target = trip && messages.length ? "plan-conversation" : "plan-prompt";
                setActiveNavigation(target === "plan-conversation" ? "Conversation" : "Describe your trip");
                scrollToSection(target);
                if (target === "plan-prompt") promptInputRef.current?.focus();
              }}
            >
              {trip ? "Refine this plan" : "Describe your trip"} <span>↗</span>
            </button>
            {!trip && <Link href="/trips">View your trips <span>↗</span></Link>}
          </section>
        </aside>
      </div>
    </div>
  );
}


/** Itemised total when the plan has per-night costs, otherwise the AI's overall figure. */
function planTotal(plan: SavedPlan): number {
  const b = computeBudget(plan.trip.dailyItinerary, plan.inputs.budget);
  if (b.itemised) return b.total;
  return Number(String(plan.trip.estimatedBudget).replace(/[^\d.]/g, "")) || 0;
}

function costTotal(plan: SavedPlan): number {
  let total = 0;
  for (const day of plan.trip.dailyItinerary) {
    for (const activity of day.activities) {
      if (typeof activity === "string") continue;
      const value = Number(String(activity.estimatedCost ?? "").replace(/[^\d.]/g, ""));
      if (Number.isFinite(value)) total += value;
    }
  }
  return total;
}

/** Side-by-side view of up to four plans kept on this device. */
function PlanComparison({ plans, activeId, onOpen }: { plans: SavedPlan[]; activeId: string | null; onOpen: (plan: SavedPlan) => void }) {
  const rows: { label: string; value: (plan: SavedPlan) => string }[] = [
    { label: "Destination", value: (p) => p.trip.destination },
    { label: "Length", value: (p) => plural(p.trip.dailyItinerary.length, "day") },
    { label: "Travellers", value: (p) => p.inputs.travellers },
    { label: "Your budget", value: (p) => (hasBudget(p.inputs.budget) ? formatMoney(p.inputs.budget, p.inputs.currency) : "Not set") },
    { label: "Estimated total", value: (p) => (planTotal(p) ? formatMoney(String(planTotal(p)), p.trip.currency) : "Not estimated") },
    {
      label: "Fits the budget?",
      value: (p) => {
        const budget = Number(String(p.inputs.budget).replace(/[^\d.]/g, ""));
        const estimate = planTotal(p);
        if (!budget || !estimate) return "Can't tell";
        return estimate <= budget ? "Yes" : `Over by ${formatMoney(String(estimate - budget), p.trip.currency)}`;
      },
    },
    { label: "Activity costs listed", value: (p) => formatMoney(String(costTotal(p)), p.trip.currency) },
    { label: "Cities", value: (p) => p.trip.cities.map((c) => c.name).join(", ") || p.trip.destination },
    {
      label: "Activities",
      value: (p) => String(p.trip.dailyItinerary.reduce((n, d) => n + d.activities.length, 0)),
    },
    { label: "Arrive / leave", value: (p) => `${p.inputs.arrivalTime || "Not sure"} / ${p.inputs.departureTime || "Not sure"}` },
  ];
  return (
    <section className={styles.compareSection} id="plan-compare" aria-label="Compare plans">
      <div className={styles.sectionHeaderCompact}>
        <div>
          <span className={styles.sectionEyebrow}>SIDE BY SIDE</span>
          <h3>Compare your plans</h3>
        </div>
        <span className={styles.helperText}>Estimates from the AI. Confirm prices before booking.</span>
      </div>
      <div className={styles.compareScroll}>
        <table className={styles.compareTable}>
          <thead>
            <tr>
              <th scope="col"><span className={styles.srOnly}>Detail</span></th>
              {plans.map((plan) => (
                <th scope="col" key={plan.id} className={plan.id === activeId ? styles.compareActive : undefined}>
                  <strong>{plan.trip.title}</strong>
                  <button type="button" onClick={() => onOpen(plan)}>{plan.id === activeId ? "Showing" : "Open"}</button>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr key={row.label}>
                <th scope="row">{row.label}</th>
                {plans.map((plan) => <td key={plan.id} className={plan.id === activeId ? styles.compareActive : undefined}>{row.value(plan)}</td>)}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}
