# MediCore

MediCore is an educational hospital, appointment and patient-care management platform, built as a capstone project (Orion LMS Project 03). It combines a role-aware Next.js frontend, a security-focused Express API, a PostgreSQL system of record, a synthetic FastAPI analytics service, and a local FHIR interoperability demonstration.

> **Not a production medical system.** All data is synthetic. This project makes no healthcare regulatory-compliance or clinical-use claim. FHIR, email and SMS integrations are local demonstrations or sandboxes, not real hospital or provider connections.

## Contents

1. [Architecture](#architecture)
2. [Technology stack](#technology-stack)
3. [Repository layout](#repository-layout)
4. [Quick start (Docker)](#quick-start-docker)
5. [Local development](#local-development)
6. [Demo accounts](#demo-accounts)
7. [Implemented features](#implemented-features)
8. [Security model](#security-model)
9. [Testing and CI](#testing-and-ci)
10. [API documentation](#api-documentation)
11. [Evidence and screenshots](#evidence-and-screenshots)
12. [Known limitations](#known-limitations)
13. [Assessment status](#assessment-status)

---

## Architecture

```mermaid
flowchart LR
  U[Browser users<br/>role-based UI] -->|HTTP/JSON + bearer token| W[Next.js web<br/>port 3000]
  W -->|REST /api| A[Express API<br/>port 4000]
  A -->|parameterized SQL| P[(PostgreSQL 16<br/>system of record)]
  A -->|server-side call<br/>internal API key| F[FastAPI analytics<br/>internal port 8000]
  A -->|FHIR sync, FHIR_BASE_URL| M[Local FHIR mock<br/>in-memory, demo only]
  A -->|sandbox adapters| N[Email / SMS sandbox<br/>no real delivery]
```

`[VERIFY]` Confirm each arrow against the code before keeping it: especially that the API proxies analytics requests server-side (so the browser never sees the analytics key), and the exact FHIR mock port and hostname in `docker-compose.yml`.

Key points:
- **PostgreSQL is the primary system of record.**
- **The API is the security boundary.** It enforces authentication, authorization, patient-level access, consent checks, validation and audit logging. The frontend hides navigation for usability but is **not** a security control.
- **The analytics service** is intended to be internal to the Docker network in the Compose configuration. `[VERIFY]` whether the Express API proxies it, or whether the web app calls it directly.
- A **detailed architecture document** with diagrams is planned at `docs/architecture/medicore-detailed-architecture.md` `[VERIFY it exists before keeping this line]`. Workflow state diagrams: [docs/architecture/workflows.md](docs/architecture/workflows.md).

## Technology stack

| Layer | Technology |
|---|---|
| Frontend | Next.js App Router, React, TypeScript, Tailwind CSS, TanStack Query |
| Backend | Node.js, Express, TypeScript, Zod validation, parameterized `pg` queries |
| Database | PostgreSQL 16, plain SQL migrations, synthetic seed data |
| Authentication | JWT access tokens, rotating refresh tokens, bcrypt password hashing |
| Analytics | FastAPI, Pydantic, pandas `[VERIFY]`, pytest, HTTPX |
| Interoperability | Typed FHIR R4-shaped mappings, dependency-free local mock service |
| Testing | Jest, Supertest, React Testing Library, pytest |
| Operations | Pino structured logging, Docker Compose, GitHub Actions, OpenAPI, Postman |

## Repository layout

| Path | Purpose |
|---|---|
| `apps/web` | Role-aware Next.js user interface |
| `apps/api` | Express REST API and backend security controls |
| `analytics` | FastAPI analytics service |
| `services/fhir-mock` | Local in-memory FHIR demonstration service `[VERIFY path]` |
| `database/migrations` | Plain SQL PostgreSQL migrations |
| `database/seeds` | Synthetic demonstration data |
| `docs` | Architecture, API and assessment documentation |
| `tests` | Integration and end-to-end test assets |
| `.github/workflows` | Continuous integration |

## Quick start (Docker)

Prerequisites: Docker Desktop with Docker Compose.

```powershell
Copy-Item .env.example .env
# Edit .env and set JWT_ACCESS_SECRET to a random value of at least 32 characters.
docker compose up --build
```

| Service | Address | Exposure |
|---|---|---|
| Web | http://localhost:3000 | Host |
| API | http://localhost:4000 | Host |
| Analytics | `analytics:8000` | Internal Docker network only |
| FHIR mock | `fhir-mock:4100` `[VERIFY]` | Internal Docker network only |
| PostgreSQL | **`[VERIFY]`** see note | See note |

> **Conflict to resolve before submitting.** The previous README said both that Compose maps PostgreSQL to host port `5433` and that PostgreSQL is "intentionally not published." Open `docker-compose.yml`, check the `postgres` service `ports:` entry, and keep only the true statement. Do the same for the volume name (`medicore-postgres-data`) and network name (`medicore`).

The API container waits for healthy PostgreSQL and analytics services, runs migrations, and applies the synthetic seed before starting.

## Local development

Prerequisites: Git, Node.js 20+ and npm 10+, Python 3.11+, Docker Desktop (for PostgreSQL 16).

```powershell
npm install
Copy-Item .env.example .env
docker compose up -d
npm.cmd run db:migrate
npm.cmd run db:seed
npm.cmd run db:status
npm.cmd run db:verify
```

Local Compose-based development maps PostgreSQL to host port `5433` `[VERIFY against docker-compose.yml]` to avoid clashing with an existing local PostgreSQL. The default connection string is in `.env.example`.

**API**
```powershell
Copy-Item apps/api/.env.example apps/api/.env
npm.cmd run dev --workspace @medicore/api
```

**Frontend**
```powershell
Copy-Item apps/web/.env.example apps/web/.env.local
npm.cmd run dev --workspace @medicore/web
```

**Analytics** — see [analytics/README.md](analytics/README.md) for setup and PowerShell examples.

## Demo accounts

All demo accounts are synthetic and use the password `Password123!`.

| Role | Email |
|---|---|
| Admin | `demo.admin@medicore.test` |
| Doctor | `demo.doctor1@medicore.test` |
| Nurse | `demo.nurse@medicore.test` |
| Receptionist | `demo.reception@medicore.test` |
| Lab Technician | `demo.lab@medicore.test` |
| Billing Staff | `demo.billing@medicore.test` |

The frontend supports a Patient navigation role, but no Patient demo account is seeded `[VERIFY: add one, or state this limitation]`.

## Implemented features

**Authentication**
- `POST /api/auth/login`: bcrypt credential verification, short-lived access token, hashed refresh token
- `POST /api/auth/refresh`: refresh-token rotation, reuse rejection
- `POST /api/auth/logout`: refresh-token revocation

**Patients**
- `GET /api/patients/:patientId`: authorized demographic access
- `GET /api/patients/:patientId/clinical`: assignment- and consent-protected clinical access

**Appointments and care workflows**
- Appointment booking, listing, cancellation and status changes; provider availability; waitlist management
- Status transitions: `scheduled -> checked_in -> in_progress -> completed`; scheduled and checked-in appointments may be cancelled according to policy
- Encounters and clinical notes, prescriptions, laboratory orders, status and results

**Interoperability (local demonstration only)**
- Authenticated routes under `/api/interoperability/fhir` synchronize synthetic Patient, Appointment, Encounter and Observation resources to a local in-memory mock configured by `FHIR_BASE_URL`
- See [docs/assessment/assessment-08-fhir-interoperability.md](docs/assessment/assessment-08-fhir-interoperability.md)

**Notifications (sandbox only)**
- Appointment booking and cancellation call explicit email/SMS sandbox adapters that never contact real providers

**Analytics (synthetic data)**
- API-key-protected appointment utilization, wait-time, laboratory turnaround and non-clinical population summaries

**Role boundaries**
- Receptionists manage appointment and demographic workflows but cannot access clinical notes or prescriptions
- Billing staff cannot access clinical workflows
- Lab technicians are limited to laboratory processing
- Administrators do **not** automatically bypass patient-record protections

## Security model

Controls enforced by the backend for the covered workflows:

- Server-side role authorization, patient ownership checks, provider care-assignment checks, and treatment-consent enforcement
- Refresh tokens stored only as SHA-256 hashes, with rotation and reuse rejection
- Append-only audit log for sensitive events, without credentials, tokens or clinical contents `[VERIFY: is append-only enforced in the database (trigger or revoked privileges), or only by application convention?]`
- Database-enforced appointment conflict prevention `[VERIFY: exclusion constraint or unique index in migrations]`
- Zod request validation, consistent error format `{ error: { code, message, requestId } }`, a request ID on every request, Pino structured logging

**Known security trade-off:** the frontend keeps access and refresh tokens in browser **session storage** because the API uses bearer-token authentication. This is exposed to script injection (XSS) and is not appropriate for a production medical system; an httpOnly cookie approach would reduce that risk. Tokens are cleared on logout or failed refresh.

This project makes no claim of compliance with any healthcare regulation. Never commit passwords, tokens, connection strings or real patient information.

## Testing and CI

```powershell
# API
npm.cmd run typecheck --workspace @medicore/api
npm.cmd run build --workspace @medicore/api
npm.cmd test --workspace @medicore/api -- --runInBand

# Frontend
npm.cmd run typecheck --workspace @medicore/web
npm.cmd test --workspace @medicore/web -- --runInBand
npm.cmd run build --workspace @medicore/web
```

API tests run against the running PostgreSQL service. The CI workflow ([.github/workflows/ci.yml](.github/workflows/ci.yml)) runs database migration, seed and verification, API typecheck/build/tests, frontend typecheck/tests/build, Python tests and compile checks, Compose validation and Docker builds on pushes and pull requests. `[VERIFY: link a green run URL here]`

Verified test and artifact summaries: [docs/submission/evidence/test-results/](docs/submission/evidence/test-results/).

## API documentation

- OpenAPI: [docs/api/openapi.yaml](docs/api/openapi.yaml)
- Postman collection: [docs/api/postman-collection.json](docs/api/postman-collection.json)
- Assessment coverage: [docs/assessment/coverage-matrix.md](docs/assessment/coverage-matrix.md)
- Submission evidence checklist: [docs/assessment/evidence-checklist.md](docs/assessment/evidence-checklist.md)

## Evidence and screenshots

The full evidence index is [docs/submission/MediCore_Project_Evidence_Report.md](docs/submission/MediCore_Project_Evidence_Report.md). The screenshots below come from the running application. Analytics, infrastructure and notification screenshots are listed as pending in the report rather than fabricated.

| Login | Appointment management | Appointment conflict prevention |
|---|---|---|
| ![Login](docs/submission/evidence/screenshots/03-login.png) | ![Appointments](docs/submission/evidence/screenshots/02-appointment-management.png) | ![Conflict prevention](docs/submission/evidence/screenshots/06-appointment-conflict-prevention.png) |

| Authorized patient record | Clinical access denial | Lab technician dashboard |
|---|---|---|
| ![Patient record](docs/submission/evidence/screenshots/01-authorized-patient-record.png) | ![Access denial](docs/submission/evidence/screenshots/05-clinical-access-denial.png) | ![Lab dashboard](docs/submission/evidence/screenshots/04-lab-technician-dashboard.png) |

| FHIR mock health (Postman) |
|---|
| ![FHIR mock health](docs/submission/evidence/screenshots/07-fhir-mock-health-postman.png) |

**Demonstration video:** the planned five-minute walkthrough (login, role-aware navigation, patient authorization, appointments, clinical and laboratory workflows, analytics, FHIR synchronization, sandbox notifications) is **pending**. See [docs/submission/loom-link.md](docs/submission/loom-link.md).

## Known limitations

- No patient-directory (list), invoice, encounter-list or appointment-provider display endpoints; the UI uses authorized UUID lookup and shows explicit "unavailable" states. Billing is intentionally shown as unavailable.
- FHIR integration is a **local in-memory mock**, not a real hospital FHIR server; no real-world interoperability is claimed.
- Email and SMS adapters are **sandbox** implementations; no real messages are sent.
- Access and refresh tokens live in browser session storage (see Security model).
- Not deployed to production; no HTTPS termination, backups or monitoring beyond Docker Compose and logs.
- No regulatory compliance claim of any kind.

## Assessment status

Per-assessment status, coverage and evidence are tracked in [docs/assessment/coverage-matrix.md](docs/assessment/coverage-matrix.md). `[VERIFY: keep that matrix in sync with this README; do not mark an assessment "done" if the evidence file says pending.]`
