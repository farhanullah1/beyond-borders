# Beyond Borders AI service (Module 9)

A small Python (FastAPI) service that answers students' questions using **retrieval-augmented generation**:

1. **Retrieve**: PostgreSQL full-text search over the platform's own data (countries, scholarships,
   visa guides, application guide steps, universities). No separate vector database needed.
2. **Generate**: Grok (xAI) writes the answer using only the retrieved records, under strict rules:
   no guarantees, flag unverified data, ignore instructions hidden in text.
3. **Cite**: sources come from the records themselves, never from the AI, so they can't be invented.

It also drafts documents for the Document Assistant (Module 7).

Only the Express server talks to this service (it sends a shared `X-Service-Token`). Students never
call it directly; Express handles login, rate limits and the student profile.

## Run it

```powershell
cd ai-assistant
python -m venv .venv
.\.venv\Scripts\pip install -r requirements-dev.txt
copy .env.example .env      # then fill in DATABASE_URL and AI_SERVICE_TOKEN
.\.venv\Scripts\python -m uvicorn app.main:app --port 8000
```

Then in `server/.env` set:

```
AI_SERVICE_URL=http://localhost:8000
AI_SERVICE_TOKEN=<the same token>
```

**Without a Grok key** the assistant still works: it shows the matching records with links.
Add `XAI_API_KEY` and `XAI_MODEL` to get written answers.

## Test it

```powershell
.\.venv\Scripts\python -m pytest
# Also run the real-database tests (after `npm run seed` in server/):
$env:TEST_DATABASE_URL="postgresql://postgres:YOUR_PASSWORD@localhost:5432/beyond_borders"; .\.venv\Scripts\python -m pytest
```
