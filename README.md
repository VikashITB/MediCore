# MediCore

MediCore is a hospital, appointment and patient care management platform being developed as a capstone project. The initial repository checkpoint contains the project scaffold and engineering documentation only; application workflows will be added in subsequent modules.

## Architecture

```text
Next.js web application  ->  Express REST API  ->  PostgreSQL 16
                                      |
                                      v
                              FastAPI analytics service
```

PostgreSQL will be the primary system of record. The API will enforce authentication, authorization, consent checks, validation and audit logging. The frontend will consume the REST API and will not be treated as a security boundary.

## Technology stack

- Frontend: Next.js App Router, React, TypeScript, Tailwind CSS and TanStack Query
- Backend: Node.js, Express, TypeScript, Zod, PostgreSQL 16 and parameterized `pg` queries
- Authentication: JWT access tokens, refresh-token rotation and bcrypt password hashing
- Analytics: FastAPI, Pydantic, pytest and HTTPX
- Testing: Jest, Supertest and React Testing Library
- Operations: Pino logging, Docker Compose, GitHub Actions, OpenAPI/Swagger and Postman

## Planned project modules

- `apps/web` — responsive Next.js user interface
- `apps/api` — Express REST API and backend security controls
- `analytics` — FastAPI analytics service
- `database/migrations` — plain SQL PostgreSQL migrations
- `database/seeds` — synthetic demonstration data
- `docs` — architecture, API and assessment evidence
- `tests` — integration and end-to-end test assets
- `.github/workflows` — continuous integration configuration

## Local development prerequisites

- Git
- Node.js 20 or newer and npm 10 or newer
- Python 3.11 or newer
- Docker Desktop with Docker Compose
- PostgreSQL 16, or Docker Desktop for the local PostgreSQL instance

Install the JavaScript workspace dependencies from the repository root:

```powershell
npm install
```

Start PostgreSQL 16 and initialize the database:

```powershell
Copy-Item .env.example .env
docker compose up -d
npm.cmd install
npm.cmd run db:migrate
npm.cmd run db:seed
npm.cmd run db:status
npm.cmd run db:verify
```

The Compose service maps PostgreSQL to host port `5433` to avoid common conflicts with an existing local PostgreSQL installation. The default connection string is in `.env.example`. The database seed contains synthetic demonstration records only.

## API authentication and authorization

The Express API is in `apps/api`. Copy the environment template, then start it in development mode:

```powershell
Copy-Item apps/api/.env.example apps/api/.env
npm.cmd run dev --workspace @medicore/api
```

Implemented endpoints:

- `GET /health` — API and database health.
- `POST /api/auth/login` — bcrypt credential verification, short-lived JWT access token and hashed refresh token.
- `POST /api/auth/refresh` — refresh-token rotation and reuse rejection.
- `POST /api/auth/logout` — refresh-token revocation.
- `GET /api/patients/:patientId` — authorized demographic access.
- `GET /api/patients/:patientId/clinical` — assignment- and consent-protected clinical access.

Every request receives a request ID and errors use the `{ error: { code, message, requestId } }` format. Backend authorization enforces patient ownership, provider care assignments, role boundaries and treatment consent; an admin does not automatically receive clinical-record access. Refresh tokens are stored only as SHA-256 hashes, and sensitive events are written to the append-only audit log without credentials, tokens or clinical contents.

Run the API security integration tests against the running PostgreSQL service:

```powershell
npm.cmd run typecheck --workspace @medicore/api
npm.cmd run build --workspace @medicore/api
npm.cmd test --workspace @medicore/api -- --runInBand
```

## Appointment and patient-care workflows

Implemented API groups include appointment booking/listing/cancellation/status, provider availability, encounters and clinical notes, prescriptions, lab orders/status/results, and waitlist management. Appointment transitions are `scheduled -> checked_in -> in_progress -> completed`; scheduled and checked-in appointments may be cancelled according to policy. See [docs/architecture/workflows.md](docs/architecture/workflows.md) for state diagrams.

Receptionists can manage appointment and demographic workflows but cannot access clinical notes or prescriptions. Billing staff cannot access clinical workflows, lab technicians are limited to lab processing, and administrators do not automatically bypass patient-record protections.

## Frontend workspace

The role-aware Next.js frontend lives in `apps/web`. Configure its API origin and start it with:

```powershell
Copy-Item apps/web/.env.example apps/web/.env.local
npm.cmd run dev --workspace @medicore/web
```

The frontend uses the authenticated API for login, refresh-token rotation, logout, appointments, authorized patient lookup, clinical record access, prescriptions and laboratory workflows. Tokens are kept in session storage because the current API requires bearer-token authentication; they are cleared on logout or failed refresh. Billing is intentionally shown as unavailable until invoice endpoints exist.

Supported navigation roles are Admin, Doctor, Nurse, Receptionist, Lab Technician, Billing Staff and Patient. Receptionist and billing users do not receive clinical or prescription navigation, while lab technicians receive the laboratory queue and result-entry workflow.

Verified synthetic demo accounts use the password `Password123!`:

| Role | Email |
| --- | --- |
| Admin | `demo.admin@medicore.test` |
| Doctor | `demo.doctor1@medicore.test` |
| Nurse | `demo.nurse@medicore.test` |
| Receptionist | `demo.reception@medicore.test` |
| Lab Technician | `demo.lab@medicore.test` |
| Billing Staff | `demo.billing@medicore.test` |

Frontend checks:

```powershell
npm.cmd run typecheck --workspace @medicore/web
npm.cmd test --workspace @medicore/web -- --runInBand
npm.cmd run build --workspace @medicore/web
```

Known limitations: the backend currently has no patient-list, invoice, encounter-list or appointment-provider display endpoint, so the UI uses authorized UUID lookup and honest unavailable states where needed.

## Synthetic analytics service

The FastAPI analytics service is in `analytics/`. It provides API-key-protected appointment utilization, wait-time, laboratory turnaround and non-clinical population summaries. See [analytics/README.md](analytics/README.md) for setup and PowerShell examples. All analytics data must be synthetic.

## Security and data disclaimer

MediCore is an educational capstone project and is not a production medical system. Development and demonstration data must be synthetic only. Never commit passwords, tokens, connection strings or real patient information. Security controls—including server-side role and record authorization, consent enforcement, refresh-token rotation, append-only audit logging and database-enforced appointment conflict prevention—are planned requirements for the implementation modules.
