# Li-Fi — a proactive personal assistant

Li-Fi is a proactive, Indonesian-language personal assistant built as an iPhone-first Progressive Web App.
It tracks money, keeps an eye on tasks and class schedules, sends reminders before you forget, and is
pleasant to just chat with. Instead of waiting to be asked, it sends morning/evening briefings, weather
warnings, and nudges as push notifications.

Besides the owner, Li-Fi supports separate accounts for family and friends, each with its own
permissions and a strict boundary around the owner's private data.

> **About this repository:** this is a cleaned showcase copy of a personal project. Personal data,
> Notion IDs, and credentials have been removed. All names, places, and sample data are fictional.

## Screenshots

<!-- Put real screenshots in docs/screenshots/ with these file names (or update the paths). -->

| Chat | Dashboard | 3D "Home" view |
|---|---|---|
| ![Chat](docs/screenshots/chat.png) | ![Dashboard](docs/screenshots/dashboard.png) | ![Home](docs/screenshots/home.png) |

## Key features

- **AI chat with tools:** Claude (with Gemini as a fallback) can read and write Notion data, Google
  Calendar events, reminders, and its own memory through function calling.
- **Confirm-before-delete receipts:** writes can be undone for 10 minutes, and deletions only
  happen after you tap *Confirm* on a receipt card.
- **Finance dashboard:** balances, budgets, bills, and spending pulled from Notion, plus prayer times
  from an ICS feed.
- **Proactive agent:** a cron-driven agent plans work sessions around classes, guards habits and
  budgets, and learns from feedback.
- **Push notifications:** morning/evening briefings, rain alerts (BMKG), weekly recaps, and monthly
  bill reminders via Web Push.
- **Multiple roles:** owner, parent, partner, partner's parent, friends, and a read-only preview mode.
  Each role has its own AI persona, its own data scope, and its own consent screen.
- **Long-term memory:** Li-Fi proposes facts to remember, you approve them, and only relevant memories
  are attached to each conversation.
- **Skills:** switchable prompt procedures (e.g. critical thinking, project planning, academic
  writing) that load automatically when a message matches their trigger.
- **3D "Home" view:** an animated Three.js room where the mascot follows your daily routine.
- **Privacy modes:** you can hide money amounts or identity details before anything is sent to the AI.
- **Passkey login** (WebAuthn), plus password login with rate limiting.

## Tech stack

| Layer | Technology |
|---|---|
| Frontend | Vanilla JS PWA, Tailwind CSS, Three.js, service worker, Web Push |
| Backend | Cloudflare Workers (ES modules), Cloudflare D1 (SQLite), cron triggers |
| AI | Anthropic Claude (Haiku / Sonnet, auto-routed with a monthly cost cap), Google Gemini |
| Data sources | Notion API, Google Calendar API, BMKG weather API, ICS feeds |
| Automation | Python 3 scripts on GitHub Actions (briefings, patrols, recaps, bills) |
| Testing | Node unit tests, Python API tests against a mock server, Playwright UI tests |

```mermaid
flowchart LR
  P["iPhone<br/>Li-Fi PWA"] <-->|chat, dashboard, receipts| W["Cloudflare Worker<br/>+ D1"]
  W <--> AI["Claude / Gemini"]
  W <--> N["Notion<br/>money, tasks, bills"]
  W <--> G["Google Calendar"]
  W -->|cron: trigger| GA["GitHub Actions<br/>scripts/*.py"]
  GA -->|notifications| W
  W -->|Web Push| P
```

## Repository layout

| Path | Contents |
|---|---|
| `pwa/src/` | Worker: API routes, AI tools, agent, roles, cron jobs (`index.js` is the entry point) |
| `pwa/public/` | PWA front end: `index.html`, `app.js`, service worker, icons, fonts, mascot art |
| `pwa/ui/` | Tailwind sources and Three.js scene sources (bundled into `public/`) |
| `pwa/migrations/` | D1 schema migrations |
| `pwa/uji/` | Tests (`unit/`, `api/`, `ui/`, `mutu/`) and a mock server for Notion, AI, and calendar APIs |
| `scripts/` | Python automation run by GitHub Actions, with tests in `scripts/uji/` |
| `prototipe/suara/` | Standalone speech-to-text prototype for the chat box (browser Web Speech API with Web Audio silence detection), no dependencies, separate from the main app |
| `memori/` | Runtime state written by the automation scripts (fake sample data in this repo) |
| `.github/workflows/` | Deploy, briefing, event, recap, bill, and test workflows |

> Code comments and identifiers are in Indonesian, the project's working language.

## Getting started

### Prerequisites

- Node.js 22+ and npm
- Python 3.11+
- A Cloudflare account (only for deploying; local development runs fully offline)

### Configure environment variables

All configuration comes from environment variables. [`.env.example`](.env.example) lists every
variable name with an empty value.

```bash
cp .env.example pwa/.dev.vars     # then fill in the values you need
```

At minimum, the Worker needs:

- `LIFI_SANDI`: login password, at least 10 characters
- `LIFI_SESI_RAHASIA`: session secret, at least 32 characters
- An AI key: `ANTHROPIC_API_KEY` or `GEMINI_API_KEY`
- `NOTION_TOKEN`, plus the `NOTION_DB_*` / `NOTION_PAGE_*` IDs from your own Notion workspace

### Run locally

```bash
cd pwa
npm ci
npx wrangler d1 migrations apply DB --local
npx wrangler dev --port 8787        # open http://localhost:8787
```

### Run locally with fake data (no API keys needed)

The test setup ships with a mock server that stands in for Notion, Claude, Gemini, Google Calendar,
and GitHub:

```bash
cd pwa
npm ci
cp uji/.dev.vars.uji.contoh .dev.vars      # fake values that point to the mock server
python3 uji/alat/semua.py                  # starts the mock server + wrangler and runs all tests
```

To browse the app against the mock server, start `python3 uji/alat/mock.py` and `npx wrangler dev`,
then log in with the test password (`LIFI_SANDI`) from `.dev.vars`.

If you are behind an HTTP proxy, set `NO_PROXY=127.0.0.1,localhost` so the Worker can reach the
local mock server.

### Deploy

Pushing to `main` runs the **Li-Fi · Deploy** workflow (`.github/workflows/lifi-pwa.yml`). It applies D1
migrations, deploys the Worker, and uploads the secrets. Before that, add the variables from
`.env.example` as GitHub Actions secrets.

## License

No license has been chosen yet, so all rights are reserved unless stated otherwise. The fonts in
`pwa/public/fonts/` are under the SIL Open Font License, and Three.js is under the MIT license
(see the bundled license files).
