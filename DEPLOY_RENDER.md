# Putting Beyond Borders online with Render (free)

Two free accounts:

| Where | What | Notes |
|-------|------|-------|
| **Neon** (neon.tech) | The PostgreSQL database | Free plan, the data doesn't expire |
| **Render** (render.com) | The website + API, one link like `beyond-borders.onrender.com` | Free plan sleeps after 15 minutes without visitors; the first visit after that takes about a minute |

The project already contains `render.yaml`, so Render sets itself up. Render even creates the
`SECRET_KEY` by itself. You only paste **two things**: the database link and your admin email.

## 1. Create the database on Neon (5 minutes)
1. Go to **neon.tech** -> **Sign up** -> **Continue with GitHub**.
2. Create a project:
   - Name: `beyond-borders`
   - Postgres version: leave the default
   - Region: the one closest to you (for Pakistan: **Singapore** or **Frankfurt**)
3. On the project page click **Connect**.
4. **Turn OFF "Connection pooling"** (the switch in that box). The link must **not** contain `-pooler`.
5. Click **Copy snippet / copy the connection string**. It looks like:
   `postgresql://neondb_owner:...@ep-xxxx.region.aws.neon.tech/neondb?sslmode=require`
6. Keep it in Notepad. It contains the database password: never post it anywhere.

## 2. Create the website on Render (5 minutes + build time)
1. Go to **render.com** -> **Get Started** -> **GitHub**. Allow access to **beyond-borders**.
2. In the dashboard: **New** -> **Blueprint**.
3. Pick **farhanullah1/beyond-borders**. Render finds `render.yaml` and shows one service: `beyond-borders`.
4. It asks for two values:
   - **DATABASE_URL**: paste the Neon link from step 1
   - **ADMIN_EMAILS**: the email you'll sign up with (for example `24mdbcs689@uetmardan.edu.pk`)
5. Click **Apply** / **Deploy Blueprint**.
6. Open the service and watch **Logs**. The first build takes 5-10 minutes. It's finished when you see:
   - `Empty database - loading starting data...`
   - `Beyond Borders API server listening ...`

## 3. First login
1. Open your link (top of the service page, e.g. `https://beyond-borders.onrender.com`).
2. **Sign up** with the email you put in ADMIN_EMAILS, then **log out and log in once**.
   You'll see **Admin** in the menu.
3. Give Hania and Ma'am roles in **Admin -> Users & roles**.

## Updating
Push to GitHub. Render rebuilds by itself. Your data stays: starting data is only loaded into an
empty database, and table changes are added without deleting anything.

## The AI assistant
Not included in the free setup at first: the site works fully without it (the Ask page says it
isn't switched on). It can be added later as a second Render service.

## If something goes wrong
- **Build failed**: open **Events -> the failed deploy -> Logs**, screenshot the red lines.
- **"Can't reach database server"**: check the Neon link was copied whole and has no `-pooler`.
- **Page takes a minute to open**: normal on the free plan after it has been idle.
