# Putting Beyond Borders online with Railway

You'll end up with **3 pieces** in one Railway project:

| Piece | What it is | Public? |
|-------|------------|---------|
| **web** | The website + API (one address, e.g. `beyond-borders.up.railway.app`) | Yes |
| **ai-assistant** | The Python AI service | No, only the web piece can reach it |
| **Postgres** | The database | No |

Before you start: the latest code must be in your **private** GitHub repository, and `.env` must
**not** be in it.

## 0. Make two random passwords (once)
Open PowerShell and paste this. Run it **twice** and keep both results in Notepad for a few minutes:

```powershell
$b = New-Object byte[] 48; [Security.Cryptography.RandomNumberGenerator]::Create().GetBytes($b); ($b | % { $_.ToString("x2") }) -join ""
```

The first is your **SECRET_KEY**, the second your **AI_SERVICE_TOKEN**. Never share them or put
them on GitHub.

## 1. Create the project
1. Go to **railway.com**, click **Login**, and sign in **with GitHub**.
2. **New Project** -> **Deploy from GitHub repo** -> pick `beyond-borders`.
   (If it isn't listed, click **Configure GitHub App** and give Railway access to that repository.)
3. Railway starts building straight away. The first deploy will fail because settings are missing.
   That's expected.
4. Click the new box, open **Settings**:
   - rename it to `web`;
   - you don't need to set build or start commands: Railway reads them from `package.json`
     (`npm run build` and `npm start`);
   - under **Deploy -> Healthcheck Path**, enter `/api/health`.

## 2. Add the database
1. In the project, click **+ Create** (or **+ New**) -> **Database** -> **PostgreSQL**.
2. Wait until it shows as running. Its name should be `Postgres`.

## 3. Settings for `web`
Open **web** -> **Variables** -> **Raw Editor**, paste this, and fill in your email:

```
NODE_ENV=production
DATABASE_URL=${{Postgres.DATABASE_URL}}
SECRET_KEY=paste-your-first-random-password
ADMIN_EMAILS=your-email@example.com
SEED_DEMO_DATA=false
CLIENT_ORIGIN=https://${{RAILWAY_PUBLIC_DOMAIN}}
AI_SERVICE_URL=http://${{ai-assistant.RAILWAY_PRIVATE_DOMAIN}}:8000
AI_SERVICE_TOKEN=paste-your-second-random-password
```

Then **Settings -> Networking -> Generate Domain**. This is your public link.

No `DEMO_STUDENT_PASSWORD` here on purpose: the live site has no demo account.

## 4. Add the AI assistant
1. **+ Create** -> **GitHub Repo** -> pick `beyond-borders` again.
2. Open it -> **Settings**:
   - Rename it to `ai-assistant` (exactly this, the web piece looks for this name).
   - **Root Directory**: `/ai-assistant`
   - **Custom Start Command**: `python -m uvicorn app.main:app --host :: --port $PORT`
   - **Healthcheck Path**: `/health`
   - Don't generate a domain. It stays private.
3. **Variables -> Raw Editor**:

```
PORT=8000
DATABASE_URL=${{Postgres.DATABASE_URL}}
AI_SERVICE_TOKEN=paste-your-second-random-password
XAI_API_KEY=your-grok-key-or-leave-empty
XAI_MODEL=current-grok-model-name
XAI_BASE_URL=https://api.x.ai/v1
```

Without a Grok key, the assistant still works and lists matching records instead of writing answers.

## 5. Deploy and first login
1. Click **Deploy** (top of the screen) to apply all changes. Deploy **web** again if it failed earlier.
2. Watch **web -> Deployments -> View logs**. On the first run you'll see:
   - the database tables being created,
   - `Empty database - loading starting data...`,
   - `Beyond Borders API server listening ...`.
3. Open your public link, **sign up with the email you put in ADMIN_EMAILS**, and you're the admin.
   Then give Hania and Ma'am their roles in **Admin -> Users & roles**.

## Updating the live site
Push to GitHub. Railway rebuilds automatically. Your data stays: the starting data is only loaded
when the database is empty, and table changes are applied on start.

## If something goes wrong
- **Build failed**: open the deployment -> **Build logs**, screenshot the red lines.
- **"Application failed to respond"**: open **Deploy logs**. Usually a missing variable
  (`SECRET_KEY` or `DATABASE_URL`).
- **Assistant says it's unavailable**: check that the AI piece is named exactly `ai-assistant`, it's running,
  and both pieces use the same `AI_SERVICE_TOKEN`.
- **Costs**: check **Usage** in your workspace after a week. The trial gives $5 for 30 days.
