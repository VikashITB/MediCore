# MediCore

MediCore is an educational hospital, appointment and patient-care management platform capstone. It includes a role-aware Next.js frontend, security-focused Express API, PostgreSQL system of record, and synthetic FastAPI analytics service.

## Architecture

```text
Next.js web application  ->  Express REST API  ->  PostgreSQL 16
                                      |
                                      v
                              FastAPI analytics service
                                      |
                                      v
                             Local FHIR mock (synthetic)
```

PostgreSQL will be the primary system of record. The API will enforce authentication, authorization, consent checks, validation and audit logging. The frontend will consume the REST API and will not be treated as a security boundary.

## Technology stack

- Frontend: Next.js App Router, React, TypeScript, Tailwind CSS and TanStack Query
- Backend: Node.js, Express, TypeScript, Zod, PostgreSQL 16 and parameterized `pg` queries
- Authentication: JWT access tokens, refresh-token rotation and bcrypt password hashing
- Analytics: FastAPI, Pydantic, pytest and HTTPX
- Interoperability: typed FHIR R4-shaped mappings and dependency-free local mock
- Testing: Jest, Supertest and React Testing Library
- Operations: Pino logging, Docker Compose, GitHub Actions, OpenAPI/Swagger and Postman

## Repository modules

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

FHIR interoperability is available through authenticated routes under `/api/interoperability/fhir`. It synchronizes synthetic Patient, Appointment, Encounter and Observation resources to the local in-memory mock configured by `FHIR_BASE_URL`; it is not a production hospital integration. Appointment booking and cancellation also invoke explicit email/SMS sandbox adapters that never contact real providers. See [docs/assessment/assessment-08-fhir-interoperability.md](docs/assessment/assessment-08-fhir-interoperability.md).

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

## MediCore Project Gallery

The complete evidence index is in [docs/submission/MediCore_Project_Evidence_Report.md](docs/submission/MediCore_Project_Evidence_Report.md). The following are genuine screenshots from the supplied running-application evidence set; pending FHIR, analytics, infrastructure and notification screenshots are documented rather than fabricated.

### Featured screenshots

| Patient record | Appointment management | Laboratory workspace |
|---|---|---|
| ![Authorized patient record](docs/submission/evidence/screenshots/01-authorized-patient-record.png) | ![Appointment management](docs/submission/evidence/screenshots/02-appointment-management.png) | ![Lab technician dashboard](docs/submission/evidence/screenshots/04-lab-technician-dashboard.png) |

![MediCore login](docs/submission/evidence/screenshots/03-login.png)

![MediCore appointment management](docs/submission/evidence/screenshots/02-appointment-management.png)

![MediCore appointment conflict prevention](docs/submission/evidence/screenshots/06-appointment-conflict-prevention.png)

![MediCore authorized patient record](docs/submission/evidence/screenshots/01-authorized-patient-record.png)

![MediCore clinical access boundary](docs/submission/evidence/screenshots/05-clinical-access-denial.png)

![MediCore lab technician dashboard](docs/submission/evidence/screenshots/04-lab-technician-dashboard.png)

![MediCore FHIR mock health in Postman](docs/submission/evidence/screenshots/07-fhir-mock-health-postman.png)

For analytics, FHIR, Docker and automated-test evidence, see the [verified test and artifact summaries](docs/submission/evidence/test-results/) and the [Assessment 08 documentation](docs/assessment/assessment-08-fhir-interoperability.md).

### Project demonstration

The planned five-minute demonstration covers login, role-aware navigation, patient authorization, appointments, clinical/laboratory workflows, analytics, FHIR synchronization and sandbox notifications. The Loom recording is pending; see [docs/submission/loom-link.md](docs/submission/loom-link.md).

## Docker full-stack startup

Copy the root environment template, set a local JWT secret, and start all services:

```powershell
Copy-Item .env.example .env
# Edit .env and set JWT_ACCESS_SECRET to a random value of at least 32 characters.
docker compose up --build
```

The web app is at `http://localhost:3000`, the API at `http://localhost:4000`, and analytics is internal-only at `analytics:8000`. PostgreSQL is intentionally not published by Compose; the named volume is `medicore-postgres-data`. The API container waits for healthy PostgreSQL and analytics services, runs migrations and applies the synthetic seed before starting.

## API documentation and CI

- OpenAPI: [docs/api/openapi.yaml](docs/api/openapi.yaml)
- Postman collection: [docs/api/postman-collection.json](docs/api/postman-collection.json)
- CI workflow: [.github/workflows/ci.yml](.github/workflows/ci.yml)
- Assessment coverage: [docs/assessment/coverage-matrix.md](docs/assessment/coverage-matrix.md)
- Submission evidence: [docs/assessment/evidence-checklist.md](docs/assessment/evidence-checklist.md)

The CI workflow runs database migration/seed/verification, API typecheck/build/tests, frontend typecheck/tests/build, Python tests/compile checks, Compose validation and Docker builds on pushes and pull requests.

## Synthetic analytics service

The FastAPI analytics service is in `analytics/`. It provides API-key-protected appointment utilization, wait-time, laboratory turnaround and non-clinical population summaries. See [analytics/README.md](analytics/README.md) for setup and PowerShell examples. All analytics data must be synthetic.

## Security and data disclaimer

The demonstrated security controls are implemented for the covered workflows. This project makes no healthcare regulatory compliance or clinical-use claim.

MediCore is an educational capstone project and is not a production medical system. Development and demonstration data must be synthetic only. Never commit passwords, tokens, connection strings or real patient information. Security controls—including server-side role and record authorization, consent enforcement, refresh-token rotation, append-only audit logging and database-enforced appointment conflict prevention—are planned requirements for the implementation modules.
