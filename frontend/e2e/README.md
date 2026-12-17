# End-to-end tests

Real browser, real Supabase, your real backend code. 20 checks in about 2 minutes:

- **Pages:** every page opens without a crash or server error, signed out and signed in.
- **Sign-in:** sign in, wrong password, sign out (and sign-up if you opt in).
- **Journey:** plan a Kyoto trip, regenerate Day 2 only, save to Trips, open the trip page, download the calendar file, print the PDF, create a share link, open it as a stranger, check a second account can't read, share or delete the trip, stop sharing, delete the trip.

The AI is a built-in stand-in by default (free, same plan every time). Everything else is real.

## One-time setup (Mac)

```bash
cd ~/Documents/Cline/voyage/VOYAGE-premium/frontend
npm install
npx playwright install chromium
cp e2e/e2e.env.example e2e/.env.e2e
open -e e2e/.env.e2e        # fill in Option A or Option B
```

Also apply every file in `supabase/migrations/` to your Supabase project, including `202612170001_trip_share_links.sql`. Without it, the share tests are skipped with a message.

## Run

Stop your own `npm run dev` / `uvicorn` first (the tests start their own copies on ports 3100, 8100 and 9100).

```bash
cd ~/Documents/Cline/voyage/VOYAGE-premium/frontend
npm run test:e2e            # headless
npm run test:e2e:headed     # watch it click through
npm run test:e2e:report     # open the report: screenshots and a trace of any failure
```

Test users (Option A) and any trips the tests made are deleted at the end, even after a failure.

## Settings

| Setting | Where | What it does |
|---|---|---|
| `SUPABASE_SERVICE_ROLE_KEY` | `e2e/.env.e2e` | Creates and deletes test users |
| `E2E_EMAIL`, `E2E_PASSWORD` (+ `_2`) | `e2e/.env.e2e` | Use your own test accounts instead |
| `E2E_SIGNUP_EMAIL` | `e2e/.env.e2e` | Also test sign-up |
| `E2E_REAL_AI=1` | `e2e/.env.e2e` or shell | Use the real model (slow, uses quota) |
| `E2E_UVICORN` | shell | Path to uvicorn if not `backend/.venv/bin/uvicorn` |
| `E2E_CHROME_PATH` | shell | Use an installed Chrome instead of Playwright's |
| `E2E_VIDEO=off` | shell | No video of failures |
