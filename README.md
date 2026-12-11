# Sabeeh Wasim — portfolio

The source of [sabeehwasim.vercel.app](https://sabeehwasim.vercel.app): a portfolio of working
demo projects (web apps, dashboards, automation tools and smaller utilities) built with
Next.js, React and Python. Every demo uses a fictional business and sample data.

## Layout

- `frontend/` — the Next.js site: home page, project pages and live demos.
- `backend/` — Python (FastAPI) services used by some demos, served under `/api/py/`.
- `vercel.json` — deploys both as one Vercel project.

## Run locally

Requirements: Node 24, Python 3.12, [uv](https://docs.astral.sh/uv/).

```bash
# website
cd frontend && npm install && npm run dev

# Python services and their tests
cd backend && uv sync --extra dev && uv run pytest

# both together, as on Vercel (from the repository root)
npx vercel dev -L
```

On Windows, `vercel dev` needs Developer Mode turned on (Settings → System → For developers),
because the Vercel CLI creates symlinks.

Checks: `npm run lint`, `npm run typecheck`, `npm test` and `npm run test:e2e` in `frontend/`.

## Database

Postgres on Neon, through Drizzle. The site builds and the home page runs without a database;
only features that store data need one.

```bash
# get DATABASE_URL and the other settings from Vercel (from the repository root)
npx vercel env pull frontend/.env.local

# apply new migrations
cd frontend && npm run db:migrate

# after changing db/schema, create the next migration (works offline)
npm run db:generate
```

Migrations only ever add tables and columns, so a preview and production can share one database.

Unfinished projects (status `hidden`) show on Vercel previews and in `npm run dev`, never in
production. A local production build hides them too, unless you build with
`SHOW_HIDDEN_PROJECTS=1` (CI does, so the browser tests cover every project row).
