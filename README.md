# VOYAGE

A premium travel-planning application built with Next.js 16 (App Router), React 19 and TypeScript, with a separate Express API.

## Getting started

```bash
npm install
npm run dev        # http://localhost:3000
```

## Backend API

The Express API lives in `backend/`.

```bash
cd backend
npm install
npm run dev        # http://localhost:4000
```

Configure the backend environment (never commit secrets):

```bash
PORT=4000
FRONTEND_URL=http://localhost:3000
SUPABASE_URL=https://YOUR_PROJECT.supabase.co
SUPABASE_ANON_KEY=YOUR_SUPABASE_PUBLISHABLE_OR_ANON_KEY
```

For the existing Next.js Supabase setup, `SUPABASE_URL` may fall back to
`NEXT_PUBLIC_SUPABASE_URL`, and `SUPABASE_ANON_KEY` may fall back to
`NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`. The API verifies each bearer token with Supabase Auth and
uses that same user's token for database requests. Row Level Security remains the data boundary;
the API does not use or require a service-role key.

### Trip endpoints

All trip endpoints require `Authorization: Bearer <Supabase access token>`.

| Method | Endpoint | Purpose |
| --- | --- | --- |
| GET | `/api/v1/profile` | Read the signed-in user's profile |
| PATCH | `/api/v1/profile` | Update profile details and travel preferences |
| GET | `/api/v1/saved-items` | List saved destinations, stays and plans |
| POST | `/api/v1/saved-items` | Save or update a saved item |
| DELETE | `/api/v1/saved-items/:id` | Remove a saved item |
| GET | `/api/v1/trips` | List the signed-in user's trips |
| POST | `/api/v1/trips` | Create a trip |
| GET | `/api/v1/trips/:id` | Read one owned trip |
| PATCH | `/api/v1/trips/:id` | Update an owned trip |
| DELETE | `/api/v1/trips/:id` | Delete an owned trip |

Example create request:

```json
{
  "title": "Japan Adventure",
  "destination": "Tokyo, Japan",
  "duration": "7 days",
  "travellers": 2,
  "budget": "₹150,000",
  "currency": "INR",
  "status": "draft",
  "itinerary": {
    "dailyItinerary": []
  }
}
```

The API never accepts a client-supplied `user_id`; ownership is derived from the verified
Supabase session. Run `supabase/migrations/202612100001_create_trips.sql` in the Supabase
project before using the trip endpoints.

### Environment

The AI trip planner currently calls Google's Gemini API from
`src/app/api/plan/route.ts`. Configure `GEMINI_API_KEY` in the Next.js environment.
Optional `GEMINI_MODELS` overrides the model fallback order.

## Scripts

| Command | Purpose |
| --- | --- |
| `npm run dev` | Next.js development server |
| `npm run build` | Next.js production build |
| `npm run start` | Serve the Next.js production build |
| `npm run lint` | ESLint |
| `npm run typecheck` | TypeScript without emitting files |

## Database and security

The trip schema is in `supabase/migrations/202612100001_create_trips.sql`. Profile and saved-item
schemas, the automatic auth-user profile trigger, and their user-scoped Row Level Security policies
are in `supabase/migrations/202612100002_create_profiles_and_saved_items.sql`. Apply both migrations
in order before using these endpoints. Never expose a Supabase service-role key to the browser or commit it to Git.

## Current limitations

- The profile, saved-item and trip APIs provide persistence endpoints; the existing account, Trips and Plan screens still need to be connected to these endpoints.
- The AI planner uses Gemini but does not yet persist generated plans automatically.
- Stays, destinations, live weather, flight inventory, bookings and payments are not connected.
- The Maps page uses OpenStreetMap tiles and the public OSRM demo router; production traffic needs
  a suitable provider or self-hosted services.
