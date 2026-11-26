# Beyond Borders

A study-abroad platform that helps students (starting with Pakistan) plan study in Germany, Italy,
Hungary, China and the United States, without relying on paid agents.

**Stack:** React + Tailwind (mobile-first) · Node.js + Express + Prisma · PostgreSQL · Python (FastAPI) + Grok for the AI assistant.

## Quick start (Windows)

You need **Node.js**, **PostgreSQL** (pgAdmin is fine) and, for the AI assistant, **Python 3.11+**.

```powershell
cd beyond_borders_v2
powershell -ExecutionPolicy Bypass -File .\setup.ps1
```

The script creates your settings, sets up the database, loads the data, runs every test and opens the app
at http://localhost:5173. Log in as `ali.khan@example.com` with the demo password you choose. Run it again
after pulling updates: it keeps your settings and only adds new ones.

## The 11 modules

| # | Module | Pages | Login? |
|---|--------|-------|--------|
| 1 | Accounts & student profile | `/register` `/login` `/dashboard` `/profile` | Yes |
| 2 | Country Explorer | `/countries` | No |
| 3 | University Explorer | `/universities` | No |
| 4 | Scholarship Finder + eligibility matching | `/scholarships` | Browse: no. Matching/saving: yes |
| 5 | Professor Finder + email drafts | `/professors` | No (drafts use your profile if logged in) |
| 6 | Step-by-step Application Guide | `/guides` | Read: no. Track progress: yes |
| 7 | Document Assistant | `/documents` | Read: no. Progress/drafts: yes |
| 8 | Application Tracker | `/tracker` | Yes |
| 9 | AI Assistant (Python service) | `/assistant` | Yes |
| 10 | Visa & Pre-Departure | `/visa` | Read: no. Checklist: yes |
| 11 | Peer Community + moderation | `/community` | Read: no. Post/reply/report: yes |

## Project layout

```
beyond_borders_v2/
├── client/          React + Vite + Tailwind (all pages)
├── server/          Express API + Prisma (PostgreSQL)
│   ├── prisma/      schema.prisma, migrations, seed.ts, data/*.json (seed data)
│   ├── src/routes/  one file per module
│   ├── src/services/ rules and logic, kept testable
│   └── tests/       automated tests (npm test)
├── ai-assistant/    Python FastAPI service: retrieval + Grok (see its README)
└── setup.ps1        one-step setup / update
```

## Settings (`server/.env`)

| Setting | What it's for |
|---------|---------------|
| `DATABASE_URL` | Your PostgreSQL database |
| `SECRET_KEY` | Signs login sessions. The server won't start without it |
| `DEMO_STUDENT_PASSWORD` | Password for the demo student created by the seed |
| `MODERATOR_EMAILS` | Comma-separated emails of community moderators (`/community/moderation`) |
| `SEED_DEMO_DATA` | `true` adds fictional demo professors and sample applications (never in production) |
| `AI_SERVICE_URL` / `AI_SERVICE_TOKEN` | Where the Python AI service runs, and its shared password |

Never commit `.env` files. `.gitignore` already excludes them.

## Data you must check before going live

All information is stored as **"Needs rechecking"** and shown that way on every page, because it
hasn't been confirmed against official sources yet. Before launch, someone should check each record:
countries, scholarships (amounts, dates, eligibility), visa guides (amounts, embassies) and guides.

**Professors:** no real professors are included. The old data named real people with claims nobody
had checked (for example "actively recruiting"). Add real professors only after checking their
official faculty pages. Until then the site shows three clearly fictional demo profiles in development only.

## Tests

```powershell
cd server;       npm test                      # API and rules
cd client;       npm run build                 # type-check and build the app
cd ai-assistant; .\.venv\Scripts\python -m pytest
```

## Security built in

- Passwords hashed with argon2id; sessions stored in PostgreSQL in httpOnly cookies, renewed at login
- The logged-in user always comes from the session, never from the browser
- Every input checked on the server; login and sign-up rate-limited
- Community posts screened for scams; links and contact details held for a moderator
- AI service reachable only by the server, with a shared token; AI answers cite real records only

Planned next: roles (student / moderator / admin), an admin console, audit logs.
