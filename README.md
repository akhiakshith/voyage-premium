# VOYAGE


[![Portfolio](https://img.shields.io/badge/Portfolio-Visit%20Website-111111?style=for-the-badge&logo=google-chrome&logoColor=white)](https://akshith-portfolio-tau.vercel.app)

A premium travel-planning front end built with Next.js 16 (App Router), React 19 and TypeScript.


## Live Deployments

- **Production application:** https://voyage-premium-as04.onrender.com
- **Development preview:** https://voyage-development.vercel.app

## Getting started

```bash
npm install
npm run dev        # http://localhost:3000
```

### Environment

The AI trip planner calls Google's Gemini API from the server route `src/app/api/plan/route.ts`.
Create `.env.local` in the project root:

```bash
GEMINI_API_KEY=your-key-here
# Optional: override the model fallback order (comma-separated)
# GEMINI_MODELS=model-a,model-b
# Optional: canonical site URL used for metadata and social previews
# NEXT_PUBLIC_SITE_URL=https://your-domain.example
```

Never commit `.env.local`. The planner route is rate limited per client (best effort, per instance);
use a shared store such as Redis when you deploy to several instances.

## Scripts

| Command | Purpose |
| --- | --- |
| `npm run dev` | Development server |
| `npm run build` | Production build (includes type-checking) |
| `npm start` | Serve the production build |
| `npm run lint` | ESLint (Next.js core-web-vitals + TypeScript rules) |
| `npm run typecheck` | TypeScript without emitting files |

## Project structure

```
src/
  app/                 Routes (App Router). Each route folder pairs a server page.tsx with a client component.
  components/          Shared UI: layout shell, navigation, AI dock, theme, system states, account layout.
  lib/design-tokens.ts  Brand tokens (colours, type scale, spacing, motion).
public/
  images/              Optimised WebP imagery.
  videos/              Opening sequence (H.264, muted, shown once per page load).
```

## Design system

Colours, typography and radii are defined as CSS custom properties in `src/app/globals.css`, with a
"Midnight Luxury" dark theme selected via `data-theme`. Theme preference is stored in `localStorage`
under `voyage-theme` and applied before first paint to avoid a flash of the wrong theme.

## Known limitations (preview)

- Authentication, account storage, booking and payments are not connected yet; the forms show
  "coming soon" states rather than pretending to work.
- Stays, destinations and trips are sample data. Live weather and flight data are not connected.
- The Maps page uses OpenStreetMap tiles and the public OSRM demo router. Both are fine for
  development but need a commercial provider or self-hosted services for production traffic.
