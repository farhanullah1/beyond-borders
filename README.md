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

### Every day after that

Double-click **`Start Beyond Borders`**. It checks PostgreSQL, starts the server, the website and the
AI assistant (if set up) in minimized windows, and opens the browser. Double-click **`Stop Beyond Borders`**
when you're done. Starting twice is safe: it notices the app is already running and won't open duplicates.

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
| `ADMIN_EMAILS` | Emails that become **admin** when they log in. Used once to create the first admin; after that, manage roles in `/admin/users` |
| `MODERATOR_EMAILS` | Optional, older way to name moderators. Prefer giving the Moderator role in the admin console |
| `SEED_DEMO_DATA` | `true` adds fictional demo professors and sample applications (never in production) |
| `AI_SERVICE_URL` / `AI_SERVICE_TOKEN` | Where the Python AI service runs, and its shared password (leave both empty on Render: the server starts the assistant itself) |
| `GEMINI_API_KEY` (free), `ANTHROPIC_API_KEY` or `XAI_API_KEY` | Optional, recommended. The AI writes the assistant's answers, checks the web, and runs the automatic scholarship updates. An admin can also paste a key in Admin -> AI assistant instead |
| `GROQ_API_KEY` or `OPENAI_API_KEY` | Optional. The AI writes answers and reads official pages for the updates, without web search. Without any key the assistant answers straight from the platform's records |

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
- Every input checked on the server; login and sign-up rate-limited per network, plus 5 wrong passwords per account → 15-minute pause (the login page shows the tries left)
- Show/hide eye on password boxes; live password-strength meter with tips at sign-up
- Community posts screened for scams; links and contact details held for a moderator
- AI service reachable only by the server, with a shared token; AI answers cite real records only

- **Roles (RBAC):** student, moderator, admin. The role is read from the database on every request,
  so a change applies immediately. Admins can't change their own role, and the last admin can't be removed
- **Suspensions** log the user out everywhere at once and block future logins
- **Audit log** records sign-ups, logins (including failed ones), role changes, suspensions, every content
  edit (with before/after values), deletions (with a full copy of the record) and moderation decisions.
  Passwords and secrets are never written to it
- Admin area has its own rate limit; content input is validated strictly (unknown fields rejected,
  only http/https links, real calendar dates)

## Putting it online

Free: **DEPLOY_RENDER.md** (Render + Neon). Paid option: **DEPLOY_RAILWAY.md**.

## AI assistant

The Python assistant (`ai-assistant/`) answers students' questions from the platform's own
records (countries, scholarships, visa guides, application guides and universities) and from
each student's scholarship matches, with links to the pages it used.

- **On Render** the build installs its packages and the server starts it on a private port, so
  nothing extra is needed. Admin -> Overview shows whether it is running.
- **Without an AI key** it still answers each question directly from the records
  (`ai-assistant/app/direct.py`): money for the visa, work rights, life after graduating, English
  tests, visa times and documents, intakes, costs, the cheapest countries, comparisons, named
  scholarships and their dates, lists of open scholarships, universities and application steps.
  Follow-ups such as "and Canada?" keep the topic. Questions outside the records get the closest
  records instead. With a key, the same worked-out facts are given to the AI.
- **Connecting a key from the website:** Admin -> AI assistant. Paste a key (a free Gemini key
  from aistudio.google.com/apikey is enough); it is checked with the provider, stored encrypted
  with a key derived from `SECRET_KEY`, never shown again (only its last four characters), and the
  assistant restarts with it in a few seconds. A key saved there wins over one set on Render.
- **With an AI key** the AI writes the answers from the student's matches and the records. Three
  kinds of key also check the web for anything newer (deadlines, new rounds, fees) and list
  every web page they used under the answer:
  - `GEMINI_API_KEY` (free, from aistudio.google.com): web checks use Grounding with Google
    Search on Gemini 2.5 Flash-Lite, free up to 500 a day; Google's search suggestions are shown
    with those answers, as Google requires. If Google doesn't open that model to a new key, the
    answers still work, without the web checks.
  - `ANTHROPIC_API_KEY` (Claude, paid in the Claude Console, separate from a Claude Pro plan).
  - `XAI_API_KEY` (Grok, paid).
  - `GROQ_API_KEY` (free) and `OPENAI_API_KEY` write answers without web checks.
- The assistant picks a current model automatically; set `AI_MODEL` to choose one yourself.
  `AI_WEB_SEARCH_MAX` (default 3) caps the web searches per answer, `AI_WEB_SEARCH=off` turns
  them off, and `AI_WEB_MODEL` picks Gemini's web model.

## Automatic scholarship updates

Admin -> Scholarship updates.

- **Closed scholarships leave the site by themselves**: every public list shows only
  scholarships whose deadline hasn't passed. Each check lists which ones closed.
- **Next rounds** (any AI key): for a closed scholarship the server downloads its official page
  and the AI reads the next round's dates from it. When found, the scholarship gets the new
  dates and comes back.
- **Official pages to watch** (any AI key): the server reads new scholarship announcements on
  the pages listed in the settings; the Higher Education Commission's announcements page is
  there to start with.
- **Web search** (Gemini, Claude or Grok keys): the AI also searches the web for scholarships
  open to students from Pakistan in the platform's destinations.
- Every finding is checked by the server before it is saved: its official link must be a page
  the AI actually saw (not a listing or news site) and must open, the deadline must be real and
  in the future, and it must not already be listed. Finds from sites that aren't clearly
  official (government, university or a known funder) wait for an admin to publish them.
- Everything added or re-dated is marked "Needs rechecking". New finds go on the site straight
  away, or all wait for an admin to publish them (a setting).
- Checks run every 3 days by default (1, 3, 7 or 14 days), whenever the server is awake and a
  check is due, or when an admin presses Check now. `SCHOLARSHIP_UPDATES=off` stops the schedule.

## Starter data

`server/prisma/data/*.json` holds the starter records: 17 destinations with visa and
application guides, 80 universities and 26 scholarships. On every deploy, records that the
database doesn't have yet are added once (`prisma/syncContent.ts`); records already there are
never changed, and a record an admin deletes is not added back. New records start as "Needs
rechecking" until an admin verifies them in the admin console.

## Admin console (`/admin`)

| Section | Who | What it does |
|---------|-----|--------------|
| Overview | Moderator, admin | Users, moderation queue, records that need rechecking, recent activity |
| Content | Admin | Add, edit, verify and delete **every** public record: countries, intakes, universities, scholarships and eligibility rules, professors, research areas, publications, guides, steps, step documents, visa guides and checklist items |
| Users & roles | Admin | Search users, change roles, suspend or restore accounts |
| Moderation | Moderator, admin | Approve or remove community posts and replies |
| Audit log | Admin | Filter the full history by type of activity or by person |

**Getting your first admin:** put your email in `ADMIN_EMAILS` in `server/.env` (setup asks for it),
restart the server, and log in. You'll see **Admin** in the menu.

The content screens are built from the database schema (`server/scripts/gen-content-registry.mjs`),
so when a column is added to a content table, run `node scripts/gen-content-registry.mjs` in `server`
and it appears in the console automatically.
