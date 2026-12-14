// FILE: src/app/plan/PlanStudio.tsx

"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import Link from "next/link";
import styles from "./plan.module.css";
import { saveTrip } from "@/lib/supabase/data";

type PlanStudioProps = { initialPrompt: string };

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
    activities: string[];
    transport: string;
    stay: string;
  }[];
  practicalNotes: string[];
};

type ChatMessage = { role: "user" | "assistant"; content: string };

const cityImages: Record<string, string> = {
  kyoto: "https://images.unsplash.com/photo-1493976040374-85c8e12f0c0e?auto=format&fit=crop&w=1000&q=85",
  tokyo: "https://images.unsplash.com/photo-1540959733332-eab4deabeeaf?auto=format&fit=crop&w=1000&q=85",
  osaka: "https://images.unsplash.com/photo-1590559899731-a382839e5549?auto=format&fit=crop&w=1000&q=85",
};

const plannerNavigation = [
  { label: "Create Trip", icon: "＋", target: "plan-prompt" },
  { label: "AI Trip Planner", icon: "✧", target: "plan-prompt" },
  { label: "Itinerary Builder", icon: "▤", target: "plan-itinerary" },
  { label: "Budget Planner", icon: "₹", target: "plan-budget" },
  { label: "Travel Essentials", icon: "◇", target: "plan-essentials" },
  { label: "Saved Plans", icon: "☆", target: "plan-saved" },
] as const;

const quickTools = [
  { label: "Flights", icon: "✈", target: "plan-essentials" },
  { label: "Stays", icon: "▱", target: "plan-essentials" },
  { label: "Activities", icon: "◎", target: "plan-itinerary" },
  { label: "Itinerary", icon: "▤", target: "plan-itinerary" },
  { label: "Budget", icon: "₹", target: "plan-budget" },
] as const;

export default function PlanStudio({ initialPrompt }: PlanStudioProps) {
  const [prompt, setPrompt] = useState(initialPrompt);
  const [message, setMessage] = useState("");
  const [travellers, setTravellers] = useState("To confirm");
  const [budget, setBudget] = useState("To confirm");
  const [duration, setDuration] = useState("7 days");
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");
  const [ageGroup, setAgeGroup] = useState("Not specified");
  const [departureCity, setDepartureCity] = useState("");
  const [trip, setTrip] = useState<Trip | null>(null);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [activeNavigation, setActiveNavigation] = useState("Create Trip");
  const [activeTool, setActiveTool] = useState("Itinerary");
  const [expandedDay, setExpandedDay] = useState<number | null>(0);
  const [copied, setCopied] = useState(false);
  const [savingTrip, setSavingTrip] = useState(false);
  const [hasSavedTrip, setHasSavedTrip] = useState(false);
  const [saveNotice, setSaveNotice] = useState("");
  const autoStarted = useRef(false);
  const promptInputRef = useRef<HTMLInputElement>(null);

  async function sendPrompt(text: string, conversation: ChatMessage[] = messages) {
    const cleanText = text.trim();
    if (!cleanText || loading) return;

    const userMessage: ChatMessage = { role: "user", content: cleanText };
    const updatedMessages = [...conversation, userMessage];
    setPrompt(cleanText);
    setMessages(updatedMessages);
    setMessage("");
    setError("");
    setLoading(true);

    try {
      const response = await fetch("/api/plan", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          prompt: departureCity.trim() ? `Starting city: ${departureCity.trim()}. ${cleanText}` : cleanText,
          messages: conversation,
          duration,
          travellers,
          budget,
          startDate,
          endDate,
          ageGroup,
        }),
        signal: AbortSignal.timeout(55_000),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Unable to generate your itinerary.");
      setTrip(data.trip as Trip);
      setHasSavedTrip(false);
      setExpandedDay(0);
      setMessages([
        ...updatedMessages,
        { role: "assistant", content: data.trip.overview },
      ]);
    } catch (err) {
      // Roll back the optimistic message so a retry never duplicates it.
      setMessages(conversation);
      setMessage(cleanText);
      setError(err instanceof Error && (err.name === "TimeoutError" || err.name === "AbortError") ? "Planning took too long. Please try again; your request has been stopped." : err instanceof Error ? err.message : "Something went wrong. Please try again.");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    if (initialPrompt.trim() && !autoStarted.current) {
      autoStarted.current = true;
      void sendPrompt(initialPrompt, []);
    }
    // The URL prompt is intentionally handled once when the planner opens.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialPrompt]);

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    void sendPrompt(message);
  }

  function scrollToSection(target: string) {
    document.getElementById(target)?.scrollIntoView({ behavior: "smooth", block: "start" });
  }

  function handleNavigation(label: string, target: string) {
    setActiveNavigation(label);
    scrollToSection(target);
    if (label === "Create Trip" || label === "AI Trip Planner") {
      window.setTimeout(() => promptInputRef.current?.focus(), 350);
    }
  }

  function handleQuickTool(label: string, target: string) {
    setActiveTool(label);
    scrollToSection(target);
  }

  function handleNewTrip() {
    setPrompt("");
    setMessage("");
    setTrip(null);
    setHasSavedTrip(false);
    setMessages([]);
    setError("");
    setTravellers("To confirm");
    setBudget("To confirm");
    setDuration("7 days");
    setStartDate("");
    setEndDate("");
    setAgeGroup("Not specified");
    setDepartureCity("");
    setExpandedDay(0);
    setActiveNavigation("Create Trip");
    autoStarted.current = true;
    window.setTimeout(() => promptInputRef.current?.focus(), 60);
  }

  async function persistTrip() {
    if (!trip || savingTrip || hasSavedTrip) return;
    if (travellers === "To confirm") { setSaveNotice("Choose the number of travellers before saving this trip."); return; }
    setSavingTrip(true); setSaveNotice(""); setError("");
    try {
      const travellerCount = Number.parseInt(travellers, 10);
      await saveTrip({
        title: trip.title, destination: trip.destination, duration: trip.duration,
        travellers: Math.min(50, Math.max(1, travellerCount)), budget: trip.estimatedBudget,
        currency: trip.currency, status: "planned", start_date: startDate || null, end_date: endDate || null,
        itinerary: { overview: trip.overview, cities: trip.cities, dailyItinerary: trip.dailyItinerary, practicalNotes: trip.practicalNotes },
      });
      setHasSavedTrip(true);
      setSaveNotice("Your itinerary is saved to My Trips.");
    } catch (err) {
      setSaveNotice(err instanceof Error ? err.message : "Please sign in before saving this trip.");
    } finally { setSavingTrip(false); }
  }

  async function copyItinerary() {
    if (!trip) return;
    const text = [
      trip.title,
      trip.destination,
      trip.duration,
      trip.estimatedBudget,
      ...trip.dailyItinerary.map((day) => `${day.day} · ${day.location}\n${day.title}\n${day.activities.join("\n")}`),
    ].join("\n\n");
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      setError("Clipboard access is unavailable in this browser.");
    }
  }

  return (
    <div className={styles.studio}>
      <div className={styles.workspace}>
        <aside className={styles.sidebar} aria-label="Trip planning navigation">
          <div className={styles.sidebarIntro}>
            <span className={styles.sidebarEyebrow}>YOUR PLANNING SPACE</span>
            <h1>Plan<span>.</span></h1>
            <p>Build, customise and perfect your next journey.</p>
          </div>

          <nav className={styles.sidebarNavigation}>
            {plannerNavigation.map((item) => (
              <button
                type="button"
                key={item.label}
                className={activeNavigation === item.label ? styles.sidebarActive : styles.sidebarLink}
                onClick={() => handleNavigation(item.label, item.target)}
              >
                <span>{item.icon}</span>{item.label}
              </button>
            ))}
          </nav>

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

          <section className={styles.hero} id="plan-prompt">
            <div className={styles.heroImage} />
            <div className={styles.heroOverlay} />
            <div className={styles.heroCopy}>
              <span>YOUR PERSONAL TRAVEL COMPANION</span>
              <h3>Turn an idea<br /><em>into a journey.</em></h3>
              <p>Tell VOYAGE what matters to you. We’ll shape a thoughtful starting itinerary.</p>
            </div>
            <form className={styles.heroPrompt} onSubmit={handleSubmit}>
              <span className={styles.promptSpark}>✧</span>
              <input
                ref={promptInputRef}
                value={message}
                onChange={(event) => setMessage(event.target.value)}
                placeholder="Plan a 7-day Japan trip for 5 people under ₹10 lakh…"
                aria-label="Describe the trip you want to plan"
                disabled={loading}
              />
              <button type="submit" disabled={!message.trim() || loading} aria-label="Generate trip plan">{loading ? "…" : "→"}</button>
            </form>
          </section>

          <nav className={styles.quickTools} aria-label="Trip planning tools">
            {quickTools.map((tool) => (
              <button
                type="button"
                key={tool.label}
                className={activeTool === tool.label ? styles.quickToolActive : styles.quickTool}
                onClick={() => handleQuickTool(tool.label, tool.target)}
              >
                <span>{tool.icon}</span>{tool.label}
              </button>
            ))}
          </nav>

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
                <div className={styles.tripThumb} style={{ backgroundImage: `url("${cityImages[trip.cities[0]?.name.toLowerCase()] || "https://images.unsplash.com/photo-1493976040374-85c8e12f0c0e?auto=format&fit=crop&w=500&q=80"}")` }} />
                <div className={styles.tripOverviewCopy}>
                  <strong>{trip.title}</strong>
                  <span>{trip.destination}</span>
                  <div className={styles.tripMeta}><span>▦ {trip.duration}</span><span>♙ {travellers}</span><span>{trip.estimatedBudget}</span></div>
                </div>
                <div style={{display:"flex",gap:8,alignItems:"center"}}><button type="button" className={styles.copyButton} onClick={copyItinerary}>{copied ? "Copied" : "Copy plan"}</button><button type="button" className={styles.copyButton} onClick={()=>void persistTrip()} disabled={savingTrip || hasSavedTrip}>{savingTrip ? "Saving…" : hasSavedTrip ? "Saved to Trips" : "Save to Trips"}</button></div>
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
              <span className={styles.helperText}>Changes apply to your next AI refinement.</span>
            </div>
            <div className={styles.detailsGrid}>
              <label className={styles.detailField}>
                <span>Starting city / airport</span>
                <input type="text" value={departureCity} onChange={(event) => setDepartureCity(event.target.value)} placeholder="e.g. Bengaluru (BLR)" maxLength={100} />
              </label>
              <label className={styles.detailField}>
                <span>Duration</span>
                <select value={duration} onChange={(event) => setDuration(event.target.value)}>
                  <option>4 days</option><option>5 days</option><option>7 days</option><option>10 days</option><option>14 days</option>
                </select>
              </label>
              <label className={styles.detailField}>
                <span>Travellers</span>
                <select value={travellers} onChange={(event) => setTravellers(event.target.value)}>
                  <option>To confirm</option><option>1 traveller</option><option>2 travellers</option><option>3 travellers</option><option>4 travellers</option><option>5 travellers</option><option>6+ travellers</option>
                </select>
              </label>
              <label className={styles.detailField}>
                <span>Budget range</span>
                <select value={budget} onChange={(event) => setBudget(event.target.value)}>
                  <option>To confirm</option><option>Under ₹50,000</option><option>₹50,000 – ₹1 lakh</option><option>₹1 lakh – ₹2 lakh</option><option>₹2 lakh – ₹5 lakh</option><option>₹5 lakh+</option>
                </select>
              </label>
              <label className={styles.detailField}>
                <span>Departure date</span>
                <input type="date" value={startDate} max={endDate || undefined} onChange={(event) => setStartDate(event.target.value)} />
              </label>
              <label className={styles.detailField}>
                <span>Return date</span>
                <input type="date" value={endDate} min={startDate || undefined} onChange={(event) => setEndDate(event.target.value)} />
              </label>
              <label className={styles.detailField}>
                <span>Traveller age group</span>
                <select value={ageGroup} onChange={(event) => setAgeGroup(event.target.value)}>
                  <option>Not specified</option><option>Adults only</option><option>Families with children</option><option>Mixed ages</option><option>Senior travellers</option>
                </select>
              </label>
            </div>
          </section>

          <section className={styles.itinerarySection} id="plan-itinerary">
            <div className={styles.sectionHeaderCompact}>
              <div><span className={styles.sectionEyebrow}>DAY BY DAY</span><h3>Build your itinerary</h3></div>
              {trip && <span className={styles.helperText}>{trip.dailyItinerary.length} planned days</span>}
            </div>

            {loading && (
              <div className={styles.loadingCard} role="status" aria-live="polite">
                <span className={styles.loadingSpark}>✧</span>
                <div><strong>Planning your journey…</strong><p>Considering destinations, travel time and the details you shared.</p></div>
              </div>
            )}

            {error && (
              <div className={styles.errorCard} role="alert">
                <strong>We couldn’t complete your plan.</strong>
                <p>{error}</p>
                <button type="button" onClick={() => void sendPrompt(prompt)}>Try again</button>
              </div>
            )}

            {!loading && trip && (
              <>
                <div className={styles.cityGrid}>
                  {trip.cities.map((city) => {
                    const image = cityImages[city.name.toLowerCase()];
                    return (
                      <article className={styles.cityCard} key={city.name}>
                        <div className={styles.cityImage} style={{ backgroundImage: image ? `url("${image}")` : "linear-gradient(135deg,#244c43,#b79a77)" }}>
                          <span>{city.days}</span><h4>{city.name}</h4>
                        </div>
                        <div className={styles.cityCopy}><p>{city.description}</p><span>{city.highlights.join(" · ")}</span></div>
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
                          <ul>{day.activities.map((activity, activityIndex) => <li key={activityIndex}>{activity}</li>)}</ul>
                          <div className={styles.dayLogistics}><span><b>Getting around</b>{day.transport}</span><span><b>Stay</b>{day.stay}</span></div>
                        </div>
                      )}
                    </article>
                  ))}
                </div>
              </>
            )}

            {!loading && !trip && !error && (
              <div className={styles.emptyItinerary}>
                <span>▤</span><strong>Your itinerary will appear here.</strong><p>Start with the prompt above to build a day-by-day plan.</p>
              </div>
            )}
          </section>

          <section className={styles.essentialsSection} id="plan-essentials">
            <div className={styles.sectionHeaderCompact}>
              <div><span className={styles.sectionEyebrow}>BEFORE YOU GO</span><h3>Travel essentials</h3></div>
              <span className={styles.helperText}>A space for the details that complete the journey</span>
            </div>
            <div className={styles.essentialGrid}>
              <article><span>✈</span><strong>Flights</strong><p>Keep flight options and confirmation details with your trip.</p></article>
              <article><span>▱</span><strong>Stays</strong><p>Collect accommodation choices for each stop.</p><Link href="/stays">Explore stays ↗</Link></article>
              <article><span>◎</span><strong>Places & activities</strong><p>Save the experiences you want to make time for.</p><Link href="/explore">Explore places ↗</Link></article>
            </div>
            {trip?.practicalNotes?.length ? <div className={styles.practicalNotes}><strong>Good to know</strong><ul>{trip.practicalNotes.map((note, index) => <li key={index}>{note}</li>)}</ul></div> : null}
          </section>

          <section className={styles.savedSection} id="plan-saved">
            <span className={styles.sectionEyebrow}>YOUR COLLECTION</span>
            <h3>Saved plans</h3>
            <p>Plans you choose to save will be collected here. You can refine any itinerary before adding it to Trips.</p>
            <Link href="/trips" className={styles.textLink}>Go to My Trips ↗</Link>
          </section>

          {messages.length > 0 && (
            <section className={styles.conversation} aria-label="Planning conversation">
              <span className={styles.sectionEyebrow}>YOUR CONVERSATION</span>
              {messages.map((item, index) => (
                <div key={index} className={item.role === "user" ? styles.userMessage : styles.assistantMessage}>
                  <small>{item.role === "user" ? "YOU" : "VOYAGE AI"}</small>{item.content}
                </div>
              ))}
              <form className={styles.refineForm} onSubmit={handleSubmit}>
                <span>✧</span>
                <input value={message} onChange={(event) => setMessage(event.target.value)} placeholder="Refine your journey…" aria-label="Refine your trip" disabled={loading}/>
                <button type="submit" disabled={!message.trim() || loading}>{loading ? "…" : "→"}</button>
              </form>
            </section>
          )}
        </div>

        <aside className={styles.summaryRail}>
          <section className={styles.summaryCard}>
            <span className={styles.sectionEyebrow}>TRIP SUMMARY</span>
            {trip ? (
              <>
                <div className={styles.summaryImageStrip}>
                  {trip.cities.slice(0, 3).map((city) => <span key={city.name} style={{ backgroundImage: `url("${cityImages[city.name.toLowerCase()] || "https://images.unsplash.com/photo-1493976040374-85c8e12f0c0e?auto=format&fit=crop&w=400&q=75"}")` }} />)}
                </div>
                <h3>{trip.title}</h3>
                <p className={styles.summaryDestination}>{trip.destination}</p>
                <div className={styles.summaryFacts}><span>▦ {trip.duration}</span><span>♙ {travellers}</span><span>⌖ {trip.cities.length} stops</span></div>
              </>
            ) : (
              <div className={styles.summaryEmpty}><span>✧</span><strong>Your journey starts with an idea.</strong><p>Generate a plan to see its summary here.</p></div>
            )}
          </section>

          <section className={styles.budgetCard}>
            <span className={styles.sectionEyebrow}>ESTIMATED BUDGET</span>
            <strong>{trip?.estimatedBudget || budget}</strong>
            <p>{trip ? "Estimate returned for this itinerary. Confirm current prices before booking." : "Choose a budget range to guide your plan."}</p>
          </section>

          <section className={styles.summaryActions}>
            <button type="button" onClick={() => { setActiveNavigation("AI Trip Planner"); scrollToSection("plan-prompt"); promptInputRef.current?.focus(); }}>Refine your plan <span>↗</span></button>
            <Link href="/maps">Open journey map <span>↗</span></Link>
            <Link href="/trips">View your trips <span>↗</span></Link>
          </section>
        </aside>
      </div>
    </div>
  );
}
