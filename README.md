# Garden Platform

A platform for landscape and garden designers to plan gardens for their clients. Version 1 is for Bulgaria and is used by a single designer role.

## Structure

- `apps/web`: React + TypeScript front end (Vite). Mobile-friendly, English UI.
- `apps/api`: Node + TypeScript API (Express).
- `db/`: database setup, including PostgreSQL with PostGIS.
- `docs/`: the v1 plan and decisions.

## Getting started

Requirements: Node 22+, Docker (for the database).

```bash
cp .env.example .env
docker compose up -d db
npm install --prefix apps/api
npm install --prefix apps/web
npm run db:migrate --prefix apps/api
npm run dev --prefix apps/api   # API on http://localhost:3001
npm run dev --prefix apps/web   # web on http://localhost:5173
```

Open http://localhost:5173 to go straight to client briefs.

## Milestone 1: client briefs

- Create, list and edit client briefs: client, household, lifestyle, zones wanted, budget range (EUR), and maintenance tolerance.
- Single-user mode: `SKIP_AUTH=true` in `.env` skips sign-in. The API refuses to start with it set in production.
- Sign-in is built but not in the flow: a password (scrypt-hashed) and a 30-day session cookie, with `create-designer` to set the password. To turn it back on, set `SKIP_AUTH=false` and add the sign-in screen back into `App.tsx`.
- Single designer role. Homeowner accounts are out of scope for v1.
- All budgets are in EUR.

## Data sources and licences

Every plant attribute and climate reading must record its source and licence. Version 1 uses free, non-commercial sources. Check licences before any commercial launch.
