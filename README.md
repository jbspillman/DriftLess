# DriftLess

A single source of truth for NetApp ONTAP and Dell OneFS (PowerScale) configuration standards — a layered, "Group Policy"-style engine over Region / Site / UseCase / Product / Product Version / Environment.

File Engineering authors the standard. End users and automation query DriftLess to know what to build, and get back the exact API call or CLI command to do it. SRE/Risk own live drift detection and remediation tracking against the standard DriftLess publishes — DriftLess itself never talks to a live cluster.

See `docs/architecture.md` for the full design, and `_ideas.txt` for the original requirements.

## Repo layout

```
api/     FastAPI backend (SQLAlchemy + Alembic, SQLite for now)
web/     React + TypeScript frontend (Vite)
docs/    Architecture notes
```

## Backend

```
cd api
../.venv/Scripts/python.exe -m uvicorn app.main:app --reload
```

Runs on `http://localhost:8000` by default. `GET /health` is a liveness check. Config is read from environment variables prefixed `DRIFTLESS_` (see `app/core/config.py`), or an optional `api/.env` file — e.g. `DRIFTLESS_ADMIN_USERNAMES=alice,bob`.

Database migrations (Alembic):

```
cd api
../.venv/Scripts/python.exe -m alembic upgrade head
```

Seed the catalog with the example Regions/UseCases/Environments/Products from `_ideas.txt` (idempotent, safe to re-run):

```
cd api
PYTHONPATH=. ../.venv/Scripts/python.exe scripts/seed.py
```

Run tests:

```
cd api
../.venv/Scripts/python.exe -m pytest
```

### Auth

Every endpoint except `/health` requires a logged-in session. Accounts are self-service
(`POST /api/auth/register`) - whether an account can write is purely based on whether its
username is in `DRIFTLESS_ADMIN_USERNAMES` (comma-separated), not anything stored per-user.
Everyone else who logs in is read-only automatically.

```
DRIFTLESS_ADMIN_USERNAMES=alice,bob ../.venv/Scripts/python.exe -m uvicorn app.main:app
```

## Frontend

```
cd web
npm install   # first time only
npm run dev
```

Runs on `http://localhost:5173`. Copy `.env.example` to `.env` to point it at a non-default API URL.

**Important:** use `localhost` (not `127.0.0.1`) for both the frontend and `VITE_API_BASE` - browsers
treat those as different *sites*, so the session cookie set on login gets silently dropped by
`SameSite=Lax` on the next request if the two don't match (surfaces as "Not authenticated" right
after a successful login).

## Status

Early scaffold. See task list / `docs/architecture.md` for the phased build-out plan (catalog CRUD → config settings catalog → layered resolution engine → auth → audit → frontend UI → polish).
