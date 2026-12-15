# VOYAGE

VOYAGE is a premium travel-planning application built with Next.js 16, React 19, TypeScript and Supabase. The main web application uses Supabase Auth and Row Level Security for user-owned data. A separate Express API remains available for integrations that need a server-to-server API.

## Local development

1. Copy `.env.example` to `.env.local`.
2. Add the Supabase project URL and publishable key.
3. Apply every SQL migration in `supabase/migrations/` in filename order (or use the Supabase CLI).
4. Install and start the website:

```bash
npm ci
npm run dev
```

The site runs at http://localhost:3000.

## Supabase setup

The migrations create:
- `trips`: private trip records, itinerary JSON and optional travel dates.
- `profiles`: per-user profile and travel preferences.
- `saved_items`: per-user saved destinations, stays and plans.
- `travel_documents`: metadata for private travel-wallet files.
- `notifications`: per-user in-app notifications, including a trigger when a trip is saved.
- `trip_members` and `trip_invitations`: owner-controlled, email-bound sharing with viewer/editor roles and expiring invitation links.
- `support_requests`: persistent support tickets submitted by signed-in users.
- A private `travel-documents` Storage bucket with user-folder access policies.

Run every migration in filename order before using these screens. The migration set is cumulative; do not skip the trip/profile/saved-item migrations. User data is accessed with the signed-in user's Supabase session and RLS; the browser never receives a service-role key. Profile, Saved, Trips, Wallet, Notifications and trip collaboration are connected to Supabase. Generated itineraries can be explicitly saved to Trips. Destinations and stays can be saved from their respective discovery screens. Collaboration links must be shared manually; no email delivery provider is configured. Support requests are stored in Supabase; outbound support email and an operator dashboard are not configured.

## Optional Express API

The Express service is in `backend/`. It verifies Supabase bearer tokens and uses the same user token for database operations. Deploy it as a separate Render web service with:
- Root directory: `backend`
- Build command: `npm ci && npm run build`
- Start command: `npm start`
- Health check path: `/health`

Configure `PORT`, `FRONTEND_URL`, `SUPABASE_URL`, `SUPABASE_ANON_KEY` and optionally `REDIS_URL` in that service. Do not add a service-role key. The current Next.js account and trip screens use Supabase directly with RLS and do not depend on the Express service being available.

## Scripts

| Command | Purpose |
| --- | --- |
| `npm run dev` | Start Next.js development server |
| `npm run build` | Production build |
| `npm run start` | Start production server |
| `npm run lint` | ESLint |
| `npm run typecheck` | TypeScript validation |

For the backend, run `npm ci && npm run build && npm test` from `backend/`.

Database policy smoke tests are in `supabase/tests/`. After applying the migrations to a local Supabase stack, run `supabase test db` from the repository root. These checks verify the expected schema and that key tables have Row Level Security enabled; they do not replace multi-user end-to-end tests against a staging project.

## Deployment

Deploy the Next.js project from the repository root on Vercel. Set `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` in the Vercel project for every environment used. AI provider secrets are server-only and must be configured separately in the hosting platform.

If using the optional Express API, deploy the `backend/` directory as its own Render service using the settings above.

## Current external integrations

Live flight inventory, hotel availability, booking, payment processing, live weather and production navigation require their own provider integrations. VOYAGE must label estimates and sample/demo content clearly and must not imply a booking or live availability has been confirmed when it has not.

## Python backend migration

A FastAPI service is being introduced in `backend-python/` as the target backend. It currently implements authenticated profile, saved-item and trip APIs plus the AI planning/discovery endpoint. The existing planner URL is retained as a Next.js proxy and forwards to `VOYAGE_API_URL` when configured.

This branch is an incremental migration, not a production cutover. The legacy Express service and direct browser Supabase integrations remain in place until collaboration, support, travel-wallet, notifications, auth/session flows and all frontend data access have Python equivalents and pass authenticated end-to-end tests. Do not remove the legacy service or switch production before that gate is met. See `backend-python/README.md` for setup and deployment.
