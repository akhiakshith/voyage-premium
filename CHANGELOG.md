# VOYAGE — AI pill, plan tabs, plan-aware pages, sign-in fixes (16 Dec 2026)

## Unreleased (phones and tablets)
- Checked every main page at 13 screen sizes (320 to 1920 px, the Chrome DevTools phone, tablet and laptop presets): no sideways scrolling anywhere after fixing the Kyoto page at 320 px. On touch screens, buttons, selects and text fields are now at least 40 px tall, and the new verified-stay links are easier to tap. Small heart and arrow icon buttons keep their size.

## Unreleased (fresh audit)
- Added a Strict-Transport-Security header (HTTPS only, one year). Audit found no secrets in the repo, no known vulnerable frontend packages, row-level security on all 8 tables, and all backend, lint, type and build checks passing.

## Unreleased (contact details and rights)
- Privacy policy and terms now say who runs VOYAGE, give a contact email, and include a section on user rights and deleting data. Small copper text uses a darker copper (#BD3E0A) so it passes contrast; the brand copper is unchanged elsewhere.

## Unreleased (accessibility and honesty pass)
- Grey body and label text darkened so it passes the 4.5:1 contrast minimum on the ivory background (light theme only). Stay sort tabs renamed "Lowest price" and "Highest rated" (they no longer promise deals). Saving a stay now fills the heart straight away and undoes it if the save fails.

## Unreleased (legal wording)
- Privacy policy now covers cookies and local storage (no analytics or ad trackers, sign-in cookies only, so no banner), what happens to files added in the Plan chat, and shared-link previews. Terms now cover Unsplash photos, "Verified" stays and the no-invented-reviews rule. Audit found no N+1 queries, missing indexes or unlabeled inputs to fix.

## Unreleased (verified India stays)
- Eight real India properties added to the Stays page (Jaisalmer, Ladakh, Meghalaya, Darjeeling, Coorg, Kochi, Pondicherry, Udaipur), each checked against the property's own website on 20 Dec 2026. They show no price or rating (those would be invented); cards say "check current price" and link to the official site, Booking.com and Google Hotels. Photos show the area, and the card says so. The original six example listings are unchanged.

## Unreleased (upload in the Plan chat)
- "Add a ticket, booking or plan" in the Plan chat: photos, screenshots, PDFs and text/calendar/email files (up to 4 at a time, photos are shrunk in the browser). The AI reads them into a short list of fixed points (flights, hotels, events, dates), the traveller unticks anything wrong, and the confirmed items are put in the message box to build or change the plan around. Files are sent to the AI service to be read and are not stored; names, booking/ticket numbers, phone numbers, emails and payment details are excluded by instruction and scrubbed again on the server. New endpoint `POST /api/v1/plan/read-documents` (counts toward the planner limits). Needs an AI model that can read images; PDFs and text work with any model.

## Unreleased (destination photos)
- Photos for every destination in Explore, including all of the "Discover more destinations" places. Each was picked from Unsplash and checked on screen against the place it represents.

## Unreleased (folders)
- Folders for plans and saved places, kept on the device (no sign-in). Panel at the bottom of the Explore and Stays side panels: create, rename and delete folders (deleting keeps the contents), move items with a Move menu. Destination pages have an "Add to my folders" button. Separate from the account Saved page.

## Unreleased (share link previews)
- Shared trip links now show a preview card (title, place, length, dates) in WhatsApp, iMessage and similar apps. The itinerary is never included; if the backend is asleep or the link is off, a plain VOYAGE card is shown. Pages stay out of search engines.

## Unreleased (smoke check)
- Tools: `python3 scripts/smoke.py` checks the backend is awake, eight pages load and the website reaches the planner, without using AI quota. Passed 10/10 against a local copy; not run against the live sites from here.

## Unreleased (keep-awake ping)
- CI: a scheduled workflow pings the backend health endpoint every 10 minutes so Render's free plan rarely goes to sleep. It runs only once merged to main.

## Unreleased (per-user AI limit)
- Backend: signed-in users are capped at PLANNER_DAILY_LIMIT_PER_USER (default 40) planner requests a day, on top of the per-visitor hourly limit. 0 turns it off. 5 new tests.

## Unreleased (planning guide)
- Destination pages: a strip with best months, ideal stay and a rough daily budget per person (hand-written guidance, labelled as such).
- Explore: month and daily-budget filters, and best months and budget on each card.
- Tests: facts cover every catalogue entry; two e2e tests for the strip and the filters.

## Unreleased (slow start hint)
- Plan: after 8 seconds of waiting, a note explains the planner service may be waking up.

## Unreleased (planner photos)
- Plan: trip photos now come from the curated catalogue; unknown cities get a plain gradient instead of a Kyoto photo.

## Unreleased (planner errors)
- Plan: errors now show at the top of the itinerary area instead of far down the page.
- Plan: friendlier message when the planner service is unavailable (503).

## Plan page: chat on the left, itinerary beside it; Home box removed
- **Plan:** the left panel is now the conversation. You describe the trip there, tap an idea, and later change the plan by typing ("make Day 2 slower"). The itinerary, trip details, budget and summary sit beside it. All existing features are kept (regenerate a day, fit to budget, save, share, compare, your plans list). The old left menu of jump links is gone.
- **Plan, empty state:** before you start, the itinerary area explains what will appear instead of showing blank cards.
- **Phone:** on small screens the chat comes first, then the itinerary, with a "See your itinerary" button after a plan is made. Checked at 390px wide: no sideways scrolling on Home, Plan, Explore, a destination page, Stays or Trips.
- **Home:** the "Where to next?" section is removed completely. The Plan page and the "Plan with VOYAGE AI" button are the ways in.

## Planner: "Why this" notes, a travel-load check, home city prefill
- **Why this:** each activity now carries one short sentence on why it suits the traveller (asked of the AI, kept at 240 characters, optional so older plans still open). Shown in the planner and on trip pages.
- **Travel-load check:** a day shows a note when stops are far apart (more than about 3 hours of travel between them, estimated from straight-line distance at 25 km/h) or has more than 6 activities. It is an estimate, not a route.
- **Home city:** the city saved on your profile pre-fills "Starting city" in the planner and the origin on the Getting there card. You can still change it.

## From the product review: planner chips, a front-door Home, copyable shared trips
- **Planner:** one-tap starter plans under the prompt box (Jaipur, Goa, Udaipur, Kerala, Kyoto), and style chips for pace, who you travel with and food. Chips are added to your request as a short note, one choice per group.
- **Home:** opens with a "Where to next?" box that starts the planner, plus three example plans. The always-Japan weather card is now a weekend-plan starter, the "not connected" Flights card now opens the getting-there options for the destination on show, and "The Global Atlas" is "Your trip map".
- **Shared trips:** a visitor can press "Make this trip mine" to copy the itinerary into their own planner, no sign-in needed. Nothing is saved to any account.
- **Trips:** the "Travel Overview" counters no longer show when you have no trips at all.

## Getting there: every mode of travel
- Each destination page has a "Getting there" card: pick where you start (10 Indian cities, or type any city), a date and the number of travellers. Options are grouped by mode: air (Skyscanner, Google Flights), train (IRCTC for India, public transport on Google Maps, Rome2Rio), bus (redBus for India, Rome2Rio), road (Google Maps driving, hidden for island destinations), sea (Rome2Rio) and an all-modes Rome2Rio search. Skyscanner needs an airport code, so it only shows for places where one is set.
- These are hand-offs to those sites. VOYAGE does not show prices or availability itself; an in-app results screen needs a flights/hotels data provider and its API keys.

## Working links on every picture, plus more of India
- **Destination pages:** every place now has its own page at `/explore/<name>` with a short write-up, three things worth seeing, and buttons to plan a trip there, find stays, or open it in Google Maps. Related places are listed below.
- **Pictures that were not links now are:** Explore cards open the destination page; Home's "Explore Journey" button and Escapes images open it too (they used to point to an Explore address that ignored the place, so they went nowhere useful); Stays photos open that stay on Google Maps in a new tab; names in Saved open the destination; the search bar's Kyoto, Bali and Amalfi results open the pages.
- **India:** the catalogue is now 35 places, 16 of them in India (added Hampi, Varanasi, Munnar, Andaman Islands, Darjeeling, Meghalaya, Coorg, Pondicherry, Spiti Valley, Amritsar plus the earlier six). Explore has an "India" filter in the left menu, Home has a "Closer to home" row of Indian places, and the search bar finds Jaipur, Kerala, Ladakh and Goa.
- Destination pages also link to hotel searches on Booking.com and Google Hotels, using the same link builders as the planner.
- Write-ups are general editorial notes, not live information. Places without a photo still show a coloured card.

## Explore: shared catalogue of 24 destinations
- Explore's destination list now lives in one file (`frontend/src/lib/catalogue.ts`) and grows from 6 to 24 hand-picked places, including 7 in India. They are editorial picks with a short description and interest tags: no prices, ratings or availability.
- Places without a photo show a coloured card instead of a broken image. Add a photo only when you hold the rights to it.
- Saving a destination, search and the interest filters work for all 24. Earlier saved items still resolve.
- **Explore cards:** the arrow on each destination used to just re-filter the list to the same place. It now opens the planner with "Plan a 5-day trip to <place>" filled in; nothing is generated until you press go.
- Home's hero carousel and the Stays sample listings are unchanged (Stays is still labelled as illustrative).

## QA pass: layout and dark-mode fixes
- **Settings:** the left menu was pinned over the page title and subtitle. It now scrolls with the page (sticky) and the heading is fully visible.
- **My Account button:** the label sat at the top of the pill when you were signed in. It is now centred.
- **Dark mode:** buttons with a forest-green background turn tan in dark mode, but their text stayed white and was hard to read (Save to Trips, Compare, export, sign-in and others). A new `--on-forest` colour fixes this in 31 places.
- Checked in a browser: profile save survives a reload, support form, saving a destination, wallet upload. Invitation acceptance runs inside Postgres and was not exercised in the browser here.

## Home: journey panel shows your own plans
- "Your journey at a glance" used to count the sample catalogue and show a fixed "03 Continents". It now counts the plans kept on this device: plans, distinct destinations, days planned.


- **AI box:** replaced the dock with a small floating pill ("Plan with VOYAGE AI ⌘K"). It grows into a prompt box on hover, focus, tap or ⌘K/Ctrl+K and shrinks back when the pointer leaves (unless you are typing). Kept inside the centre column on laptops; pages reserve less space for it.
- **Plan tabs:** every finished plan is kept on this device and listed under "Your plans" in the left panel. Switch between plans, remove them, or open "Compare plans" for a side-by-side table (length, travellers, your budget, AI estimate, fits budget, activity costs, cities). A new prompt opens a new tab; "Refine" updates the current one. Returning to /plan restores the plan you were on.
- **Save:** "Save to Trips" sits at the top of the right panel. Signed out, it opens the sign-in modal on the same page and finishes saving after sign-in.
- **Plan-aware pages:** from a plan, Stays shows one booking search per base (nights, dates and party filled in, Booking.com and Google Hotels); Explore lists every place in the plan by day with Google Maps links; Maps shows the plan's stops as day-coloured pins with a day filter. Planner now returns approximate coordinates for each activity.
- **Sign in / sign up:** signing in from the modal keeps you on the current page (it always jumped to Home). Escape closes the modal; errors are written for people ("We couldn't reach the sign-in service…"); the non-working Apple button is removed. Google and email-confirmation links return to the page you started from.
- Fixes: budget field stayed red after filling it; a party size or budget stated in a new prompt now overrides the previous plan's values; the Plan page map was missing Leaflet's stylesheet.

# VOYAGE — P0: Plan page you can show people (16 Dec 2026)

- Itinerary activities are styled (time and duration chips, group cost, local-tip callout). The 9 classes the page used were never defined, so activities showed as raw text.
- Days appear as they are generated, with a "Day N is being planned" row, instead of only after the whole trip finishes.
- Planning needs travellers and a total budget. Both are read from the prompt when stated ("for 4 people under ₹2 lakh"); otherwise the fields are highlighted and "Continue planning" resumes the request. The duration box follows a duration stated in the prompt.
- New "Arriving on day 1" and "Leaving on the last day" fields. When unknown, the AI is told to keep the first and last day light and never invent flights or check-in times.
- Costs are numbers for the whole group, shown as money in the trip currency (₹1,20,000 / $120,000). Plurals fixed ("1 stop", "1 day planned").
- Sidebar and quick tools only show actions that do what they say: page sections, plus real links to Stays, Explore and Maps. The Flights card points to the wallet instead of implying flight search.

# VOYAGE — technical audit fixes (16 Dec 2026)

## End-to-end tests, and two bugs they found

- **`npm run test:e2e`** (frontend): 20 browser checks against your real Supabase: every page loads, sign-in/out, wrong password, optional sign-up, and the full journey (plan, regenerate a day, save, trip page, calendar, PDF, share link, stranger view, second account locked out, stop sharing, delete). Test users and trips are cleaned up automatically. See `frontend/e2e/README.md`.
- **Fixed: saved trip pages crashed.** `GET /api/v1/trips/{id}` didn't return `access_role`, and the trip page read it. The API now returns the caller's role, and the page treats a missing role as view-only.
- **Fixed: missing trips returned 500 instead of 404.** supabase-py returns `None` (not an empty response) when a single-row query finds nothing; every such lookup now handles that. Opening a deleted trip, a wrong id, or someone else's trip now says "not found".

## Share, PDF and calendar export

- **Share link:** trip owners can create a read-only link from a saved trip (Trips page) or from the planner once the plan is saved. Anyone with the link sees the plan at `/share/<token>` without signing in; "Stop sharing" kills the link at once. Editors and viewers can't create or stop links.
- **Database:** migration `202612170001_trip_share_links.sql` adds `share_token`/`shared_at`, an owner-only trigger, and a `get_shared_trip()` function. The trips table stays private. **Apply this migration in Supabase before using share links**; until then the API answers with a clear "apply the migration" message.
- **API:** `GET/POST/DELETE /api/v1/trips/{id}/share` (owner only) and public `GET /api/v1/shared/{token}`, which returns only the plan (no prompt, chat or account details).
- **Save as PDF:** new `/print` page with every day open, budget, tips and logistics, laid out for A4; opens the print dialog automatically.
- **Add to calendar:** downloads an `.ics` file with one all-day event per day and one event per activity (times local to the destination); asks for a start date when the plan has none.
- Tests: 7 new database checks, 7 API tests, 4 calendar tests; browser-tested end to end with a mocked API.

## Planner evaluation

- `backend/evals/`: 30 realistic trip requests (India and abroad, solo to families, INR/USD/EUR/GBP/CHF/KRW/ZAR, arrival and departure times, multi-city, diet and access needs) run through the real streaming planner.
- 13 automatic checks per plan: 6 hard (day count, destination, currency, no invented flights or bookings, nothing before arrival, map pins in the right place) and 7 soft (activities per day, pins present, plain-number costs, budget fit, departure, repeats, stated needs reflected).
- `python -m evals.run` writes a Markdown and JSON report; `--rescore` re-checks saved plans without model calls; exits 1 below the pass-rate threshold.
- Provider rate limits mark a trip "not tested" (left out of the pass rate) instead of failed; the run stops calling the model after two refusals in a row, and `--untested` reruns only those trips later.
- New GitHub workflow "Planner evaluation" (manual + weekly, needs the `OPENROUTER_API_KEY` secret). The checks have their own unit tests in normal CI.

## P1 — Budget you can trust, edits in place, saved trip pages

- Itemised budget on every plan: stays, activities & food, local transport and a 10% buffer, compared to the traveller's budget (within / tight / over). Flights or trains to get there are excluded and say so.
- "Make it fit my budget" appears when a plan runs over.
- Changing a plan no longer rebuilds it: new `POST /api/v1/plan/refine` (proxied at `/api/plan/refine`) regenerates only the days the request touches ("day 2", "last day", or routed by the model for "make it cheaper"). Each day also has its own "Regenerate Day N" box.
- Refined plans stay in the same tab and keep their local save; the planner reminds you to save to Trips again.
- New saved-trip page at `/trips/[id]` with day cards, itemised budget, and Open in planner / Stays / Places / Map. Trip cards link to it.
- Fix: after filling in travellers and budget, "Continue planning" no longer disappears. The box turns to "All set" with the button, and Enter in the budget field continues too.
- Trips now lists plans kept on this device (“On this device”) next to account trips, with a Sign in button when signed out; the list reloads after signing in.
- Compare view uses the itemised total; the AI's single rough estimate is hidden when an itemised one exists.

## Security
- Collaboration RLS: editors could never update shared trips (policy compared `trip_members.id` to itself). Fixed in `202612160001_fix_editor_update_policy.sql`, which also blocks owner reassignment — once editors can update, the owner policy's WITH CHECK would otherwise let an editor set `user_id` to themselves.
- AI planner abuse: per-visitor hourly limit for `/plan` and `/plan/stream`; the Next.js proxy forwards the browser IP with a shared secret (`VOYAGE_PROXY_SECRET`) so all Vercel traffic is no longer one rate-limit bucket. Optional `PLANNER_REQUIRE_AUTH`.
- Rate-limit buckets and cache are now bounded (previously grew without limit).
- Planner inputs are length-limited and `mode` is validated (all of it is sent to the model).
- Destination map popups escape model output (Leaflet popups are innerHTML).
- `/docs` and `/openapi.json` are off unless `EXPOSE_API_DOCS=true`. Docker image runs as a non-root user. pytest moved to `requirements-dev.txt` and bumped past PYSEC-2026-1845.

## Planner correctness
- Streaming planner crashed on any invalid day (`logger` was undefined), cutting the stream with no error; it now sends an `error` event.
- Travel dates now decide the number of days (Dec 23 – Jan 2 produced a 7-day plan before). Dates are validated (format, order, not in the past).
- Model output is normalised (activity periods, list/string fields, coordinates) so one malformed field can no longer crash the page or hide activities.
- Plan page: the “named destination” check never matched (escaped regex), so “Plan a 5-day trip to Kyoto” went to generic discovery. Fixed and unit tested.
- Long trips were cut off by a fixed 85 s limit in the browser and proxy; now an idle timeout plus `maxDuration = 300`. Verified a 21-day trip at ~89 s.
- Retry repeats the failed action; “New trip” cancels an in-flight generation.

## UI
- AI dock no longer covers fixed side rails at 1024–1360 px, no longer covers the last section of each page, and drops a backdrop blur that was recomputed on every scroll frame.
- Home: after the intro, a leftover transform turned the header and AI dock into non-fixed elements; returning visitors saw a blank page until hydration. Both fixed. Replay-intro button restored.
- Trips: card images never rendered (bare URL in `background`).

## Housekeeping
- Removed gitignored `.bak`/`.backup` source copies, `.voyage-backup-*`, test caches and `supabase/.temp` (local stack secrets) from the working tree.
- README/back-end README paths corrected (`backend/`, `frontend/`); CI runs unit tests, a production `npm audit`, and the RLS behaviour check.

# VOYAGE — audit and premium pass

## Performance
- Intro video re-encoded: 10.2 MB → 1.4 MB (H.264, 720p, muted, faststart) with a poster frame so the first paint is never blank.
- Hero and signup imagery converted to WebP and resized: 7.2 MB → 0.5 MB.
- Removed 5 unreferenced image assets and 5 unused create-next-app SVGs.
- Removed three.js, @react-three/fiber and @types/three: installed but never imported.
- Stays cards now use `next/image` (lazy, responsive, optimised).

## Correctness and bugs
- Home destination links use `?destination=`, which Explore ignored. Explore now reads it.
- "Explore Journey" and "Try AI Explorer" now work as described.
- Explore "Most Saved" / "Recently Added" sorted by internal ID, not saves or dates. Replaced with real sorts: Featured, A–Z, Saved first.
- Explore season/budget filter popover controlled nothing. Removed rather than shipping dead controls.
- Home weather card showed a fabricated "17°" reading. Replaced with honest seasonal copy.
- Home stats showed "01/02/03" labels with no data. Now derived from the destination data.
- Trips stats were hard-coded ("8 trips", "2 drafts") and contradicted the data. Now derived. "Oldest" sort reversed array order; it now sorts by start date.
- Mobile navigation drawer had no trigger (dead code). Added a menu button on small screens.
- Planner: a failed request duplicated the user's message on retry. The message now rolls back and returns to the input.
- Planner: the budget showed a "₹" prefix even when the model returned another currency. Removed the prefix.
- Stays: check-out can no longer be set before check-in. The "Mountain cabins" nav link returned zero results; it now matches real stays.
- Dead routes: the sign-up form linked to /terms and /privacy, which did not exist. Both pages now exist.
- Hakone reused Kyoto's photo; removed the duplicate entry.
- Profile showed "Your name" as a real value; now empty with a placeholder.
- Auth messages were developer-facing ("Connect an authentication provider"); rewritten as user-facing "coming soon" copy.

## Accessibility and semantics
- Nested `<main>` landmarks (invalid HTML) fixed on 9 pages and in the auth modal and account layout. Each page has one `<main>`.
- Invalid `aria-expanded` on a region removed; state is exposed on the actual toggle button.
- Typographic apostrophes replace straight quotes in JSX text (lint errors).

## Code quality
- All ESLint errors and warnings resolved (previously 5 errors, 3 warnings). `npm run lint` is clean.
- The assistant dock no longer calls setState inside an effect; it resets via a keyed component on navigation.
- Unused variables removed; `npm run typecheck` script added.
- The stale `VOYAGE-Refresh-Intro-Fix/` folder (duplicate component with missing CSS classes) and `INSTALL.txt` were removed.
- Double-encoded UTF-8 ("Ã¢â‚¬â€") corrupted in 11 stylesheets repaired.
- README rewritten for this project; boilerplate removed.

## Planner API (`src/app/api/plan/route.ts`)
- Input validation: rejects malformed JSON, empty or >4,000-character prompts; caps history length and each field to prevent prompt bloat.
- Malformed history entries are skipped instead of throwing.
- Per-client rate limit (20 requests / 10 minutes, best effort per instance).
- Model output is validated against the exact shape the UI renders before reaching the client. Markdown code fences are tolerated.
- Network failures and timeouts fall through to the next model.
- Upstream error details are logged server-side, not sent to the browser. Bad keys stop immediately.
- Model IDs are configurable with `GEMINI_MODELS` without a code change.

## Platform
- Security headers: nosniff, DENY framing, strict referrer policy, restricted permissions policy; `X-Powered-By` removed.
- Global error boundary (`error.tsx`) and branded 404 (`not-found.tsx`).
- Viewport and theme colour metadata; Open Graph defaults; `metadataBase` via `NEXT_PUBLIC_SITE_URL`.

## Not changed (needs a decision or a backend)
- Authentication, accounts, saved items, bookings and payments are not connected. Saved state is in-memory.
- Gemini model IDs in the original code (`gemini-3.5-flash-lite`, `gemini-3.8-flash`) could not be verified from this environment. Confirm them against your Google AI Studio account, or set `GEMINI_MODELS`.
- Maps uses the public OSRM demo router and the OpenStreetMap tile service. Both are fine for development; production needs a commercial provider.
- Remote Unsplash imagery: consider self-hosting for licensing and performance control.
- No Content-Security-Policy yet. It needs an allow-list for Unsplash, OpenStreetMap and OSRM, and the inline theme script needs a nonce.
- Font licensing: Söhne and Canela are referenced in comments and CSS but not bundled. Satoshi is the active face.
