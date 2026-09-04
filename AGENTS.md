# AGENTS.md

> Guide for AI coding agents working in the **ventas-precios-app** repository.
> Full-stack app: FastAPI (Python) backend + React/Vite/TypeScript frontend.

---

## Project Overview

Internal sales-pricing management tool ("QK-VENTAS") for managing price
combinations, exchange rates, simulations, audit logs, and price history.
Backend serves the built frontend as a SPA from `frontend/dist/`.

- **Production server**: `10.55.1.160:4006` (Windows, PM2-managed)
- **Database**: MySQL at `10.55.1.20:3306/ventas_precios` (pymysql)
- **Deploy**: `deploy.bat` copies files to `\\10.55.1.160\C$\apps\QK-VENTAS\`
- **Start on server**: `start_server.bat` (creates venv, installs deps, starts PM2)
- **Stop on server**: `DETENER-SERVIDOR.bat` (stops PM2 process)

---

## Build / Lint / Test Commands

### Frontend (run from `frontend/`)

```bash
npm install            # install dependencies
npm run dev            # dev server on localhost:5173
npm run build          # tsc -b && vite build  →  dist/
npm run lint           # eslint .
npx tsc --noEmit       # type-check only (no output files)
npm run preview        # serve the production build locally
```

**No test framework is configured.** There are no test files in the repo.
If tests are added in the future, use `vitest` (aligns with Vite).

### Backend (run from `backend/`)

```bash
python -m venv venv
venv\Scripts\activate
pip install -r requirements.txt
python run.py                  # start uvicorn on 0.0.0.0:4006
python -c "import main"        # smoke-test imports work
python seed_demo.py            # populate demo price-history data
```

**No test framework is configured.** There are no pytest/test files.
If tests are added, use `pytest` and run a single test with:
```bash
pytest tests/test_foo.py::test_bar -v
```

### Deployment

```bash
deploy.bat                    # from repo root — copies to server 10.55.1.160
# Then on the server:
start_server.bat              # creates venv, installs deps, starts PM2
DETENER-SERVIDOR.bat          # stops PM2 process
```

---

## Code Style — Frontend (TypeScript / React)

### Formatting

- **No Prettier config** — follow existing file style.
- 2-space indentation, no semicolons, single quotes for strings.
- Lines wrap at ~120 chars; align related assignments vertically (see models).

### Imports

Order: React → third-party → local (services/stores/hooks) → types.
Use `import type` for type-only imports (required by `verbatimModuleSyntax`).

```typescript
import { useEffect, useState, useMemo } from 'react'
import { useNavigate } from 'react-router-dom'
import { Plus, TrendingUp } from 'lucide-react'
import api from '../../services/api'
import { useAuthStore } from '../../stores/authStore'
import type { FilterChip } from '../../stores/preciosFilterStore'
```

### Types & Naming

- All component props, API responses, and store shapes must be typed.
- Use `interface` for object shapes, `type` for unions/aliases.
- React components: PascalCase (`TablaPrecios`, `PrecioLineChart`).
- Hooks: camelCase prefixed with `use` (`useFiltrosFavoritos`).
- Stores: camelCase with `Store` suffix (`preciosFilterStore`).
- API numeric values arrive as strings (from Decimal); type them as `string | null`.

### Components & State

- Function components only — no class components.
- Zustand for global state; `useState`/`useMemo` for local.
- CSS: Tailwind v4 + CSS custom properties (`var(--c-accent)`, etc.) via `style={{}}`.
- Inline SVG charts — no charting library.
- Icons from `lucide-react`.
- Route protection via `<ProtectedRoute roles={[...]}>` wrapper.

### Strictness

`tsconfig.app.json` enforces:
- `noUnusedLocals`, `noUnusedParameters` — no dead variables/params.
- `noFallthroughCasesInSwitch` — no fallthrough in switch.
- `verbatimModuleSyntax` — must use `import type`.
- `erasableSyntaxOnly` — no enums in TS; use union types or `const` objects.

---

## Code Style — Backend (Python / FastAPI)

### Formatting

- 4-space indentation.
- No linter/formatter configured — follow existing file style.
- Align column definitions in models vertically for readability.

### Imports

Order: stdlib → third-party → local (models/schemas/services).
Group with blank lines between groups.

```python
from decimal import Decimal
from typing import Optional, List

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session

from database import get_db
from app.models.models import Usuario, TablaGeneral
from app.schemas.schemas import TablaGeneralCreate, TablaGeneralResponse
```

### Models (SQLAlchemy 2.0 typed style)

- Use `Mapped[T]` + `mapped_column(...)` — not legacy `Column`.
- `Optional[T]` for nullable columns, explicit `nullable=False` where required.
- Primary key: `mapped_column(primary_key=True, index=True)`.
- Timestamps: `DateTime(timezone=True)` with `server_default=func.now()`.
- Enums: Python `str, enum.Enum` subclass + SQLAlchemy `Enum(...)`.
- Table names: snake_case singular (`usuario`, `tabla_general`).
- FK columns: `fk_<table>` naming convention (`fk_cliente`, `fk_material`).

### Schemas (Pydantic)

- `BaseModel` subclasses in `app/schemas/schemas.py`.
- `Create` suffix for POST bodies, `Update` for PUT, `Response` for outputs.
- `Response` models include `class Config: from_attributes = True` for ORM mode.
- Use `Optional[T] = None` for optional fields.

### Routes

- All routers use `APIRouter(prefix="/api/...", tags=[...])`.
- `get_db` dependency injection for DB sessions.
- `get_current_user` for auth; `require_rol(RolUsuario.x)` for role-gating.
- Raise `HTTPException(status_code=..., detail="Spanish message")`.
- Error messages and all UI-facing text are in **Spanish**.
- Decimal values are serialized as strings (`str(r.precio_base)`).

### Config

- `config.py` uses `pydantic-settings` `BaseSettings`.
- `Settings.Config` must have `extra = "ignore"` (server `.env` has `NODE_ENV`).
- `.env` is gitignored — never commit real secrets. Default values are dev-only.

### Services

- Business logic lives in `app/services/` (e.g., `precio_service.py`, `audit.py`).
- `deps.py` holds FastAPI dependencies (`get_current_user`, `require_rol`).
- `security.py` handles JWT (python-jose) and bcrypt hashing.

---

## Architecture Notes

- **Entry point**: `backend/run.py` → `uvicorn.run("main:app", ...)`.
- **`main.py`** creates tables, seeds admin user + plants on startup, mounts
  `frontend/dist/` as static files with SPA catch-all fallback.
- **`database.py`** auto-converts `mysql://` URLs to `mysql+pymysql://`.
- All API routes are prefixed `/api/`; SPA routes handled by catch-all.
- CORS allows `localhost:5173/5174/3000` and `10.55.1.160:4006`.
- Frontend API calls go through `services/api.ts` (axios, baseURL `/api`,
  Bearer token from localStorage, 401 → redirect to `/login`).

---

## Key Conventions

1. **No comments unless explicitly requested** — keep code self-documenting.
2. **Spanish** for all user-facing strings (error messages, labels, UI text).
3. **English** for code identifiers (variable/function/class names).
4. Never commit `backend/.env` or `frontend/.env` (both in `.gitignore`).
5. After frontend changes, run `npx tsc --noEmit` in `frontend/` to verify
   type-checking passes before deploying.
6. After backend changes, run `python -c "import main"` from `backend/`
   to verify imports work before deploying.
7. PM2 on server uses `pythonw.exe` (windowless) — do not switch to `python.exe`.
8. `PM2_HOME` is set to `C:\Users\aplicativos\.pm2` in `start_server.bat`.