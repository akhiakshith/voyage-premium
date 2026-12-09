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
