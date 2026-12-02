# MediCore — Complete Project Evidence Report

**Project:** MediCore — Hospital, Appointment & Patient Care Management Platform  
**Repository:** [github.com/VikashITB/MediCore](https://github.com/VikashITB/MediCore)  
**Completion scope:** Assessments 01–08  
**Evidence version:** 2026-12-02  
**Environment:** Synthetic demonstration data only

## 1. Executive summary

MediCore is a role-aware hospital operations platform with a Next.js frontend, authenticated Express API, PostgreSQL system of record, FastAPI analytics service, Docker Compose runtime, and local FHIR interoperability mock. Implemented capabilities include JWT authentication and refresh-token rotation, RBAC and record-level authorization, consent checks, appointment conflict prevention, clinical and laboratory workflows, duplicate lab-result protection, analytics processing, idempotent FHIR synchronization, and explicit email/SMS sandbox adapters.

The evidence package contains seven genuine screenshots supplied from the running application. Additional evidence that cannot be represented by the supplied screenshots is clearly marked as manual capture pending; no screenshots or recording links have been fabricated.

## 2. Technology stack

- Next.js App Router, React, TypeScript, Tailwind CSS, TanStack Query
- Node.js, Express, Zod, PostgreSQL 16, parameterized `pg` queries
- JWT, bcrypt, rotating hashed refresh tokens
- FastAPI, Pydantic, Python, pytest, HTTPX
- FHIR R4-shaped JSON mappings and a dependency-free local mock server
- Jest, Supertest, React Testing Library, Docker Compose, GitHub Actions

## 3. Architecture

```mermaid
flowchart LR
  Browser[Next.js web application] --> API[Express API]
  API --> DB[(PostgreSQL system of record)]
  API --> Analytics[FastAPI analytics]
  API --> FHIR[Local FHIR mock]
  API --> Notify[Email/SMS sandbox adapters]
  Audit[Append-only audit logs] --> DB
  API --> Audit
```

The browser never acts as a security boundary. Express authenticates bearer tokens, validates requests, applies role and record checks, and reads/writes PostgreSQL. Docker services share the `medicore` network. PostgreSQL uses the named `medicore-postgres-data` volume and remains private to the Compose network; the existing host mapping is `127.0.0.1:5433:5432`.

FHIR synchronization reads PostgreSQL records, maps them to stable FHIR resource IDs based on database UUIDs, then performs idempotent HTTP `PUT` requests to the local mock. Appointment events call sandbox notification adapters; no external provider is contacted.

## 4. Assessment-wise evidence

### Assessment 01 — Healthcare Role-Based Frontend

**Objective:** Provide a responsive role-aware hospital workspace.

**Implemented features:** Next.js pages for login, dashboard, appointments, patients, clinical care, laboratory and billing placeholder; role-filtered navigation; authenticated API consumption; pending/error/success UI states.

**Sources:** `apps/web/app`, `apps/web/components`, `apps/web/lib/roles.ts`, `apps/web/lib/api.ts`.

**Screenshots:** [login](evidence/screenshots/03-login.png), [authorized patient record](evidence/screenshots/01-authorized-patient-record.png), [lab technician dashboard](evidence/screenshots/04-lab-technician-dashboard.png), [appointment management](evidence/screenshots/02-appointment-management.png).

**Tests:** [frontend verification](evidence/test-results/frontend-verification.md): 3 Jest tests, typecheck, lint and production build passed.

**Demonstration:** Log in with a synthetic role account, observe role-filtered navigation, then open the role-appropriate workspace route.

**Limitations:** Patient directory listing and invoice endpoints are not implemented; billing intentionally presents an unavailable state.

**Status:** Implemented and verified.

### Assessment 02 — Hospital Backend APIs

**Objective:** Expose authenticated hospital operations APIs.

**Implemented features:** Auth, patients, appointments, providers, encounters, prescriptions, lab orders/results, waitlist and analytics proxy routes with request IDs, Zod validation and safe error envelopes.

**Sources:** `apps/api/src/app.ts`, `apps/api/src/routes`, `apps/api/src/middleware`, `apps/api/src/schemas`.

**Evidence:** [API verification](evidence/test-results/api-verification.md), [OpenAPI](../api/openapi.yaml), [Postman collection](../api/postman-collection.json).

**Status:** Implemented and verified.

### Assessment 03 — Clinical Relational Database

**Objective:** Provide a relational PostgreSQL clinical foundation.

**Implemented features:** UUID entities, foreign keys, enumerated workflow statuses, consent records, refresh-token storage, appointment GiST exclusion constraint, audit append-only trigger, migrations, seeds and verification script.

**Sources:** `database/migrations/001_initial_schema.sql`, `database/migrations/002_workflow_statuses.sql`, `database/seeds/001_demo_seed.sql`, `database/scripts/db.mjs`, `docs/architecture/database-erd.md`.

**Evidence:** [database ERD](../architecture/database-erd.md), CI workflow database migration/seed/verify steps.

**Limitations:** Data is synthetic and the database is designed for this educational demonstration scope.

**Status:** Implemented and verified.

### Assessment 04 — Clinical Data Security

**Objective:** Protect authentication, authorization, consent and audit boundaries.

**Implemented features:** JWT access tokens, bcrypt passwords, refresh-token rotation and reuse detection, RBAC, record-level ownership/care-assignment checks, treatment consent checks, safe 404 authorization behavior, append-only audit logs, duplicate lab-result prevention using transactional parent-row locks.

**Sources:** `apps/api/src/middleware`, `apps/api/src/services/authService.ts`, `apps/api/src/services/auditService.ts`, `apps/api/src/routes/workflowRoutes.ts`.

**Evidence:** `apps/api/tests/security.test.ts`, [clinical access denial](evidence/screenshots/05-clinical-access-denial.png), [API verification](evidence/test-results/api-verification.md).

**Status:** Implemented and verified.

### Assessment 05 — Python Clinical Data Processing

**Objective:** Validate and process synthetic operational clinical datasets.

**Implemented features:** Pydantic models, JSON and CSV ingestion, rejected-row reporting, safe validation errors, appointment, wait-time, laboratory turnaround and population summary calculations.

**Sources:** `analytics/models.py`, `analytics/csv_utils.py`, `analytics/services.py`, `analytics/tests/test_analytics.py`.

**Evidence:** [analytics verification](evidence/test-results/analytics-verification.md).

**Status:** Implemented and verified.

### Assessment 06 — FastAPI Clinical Analytics

**Objective:** Serve authenticated synthetic analytics functions.

**Implemented features:** FastAPI endpoints, API-key dependency, health endpoint, JSON/CSV processing, safe error handling and Express authenticated proxy.

**Sources:** `analytics/main.py`, `analytics/security.py`, `apps/api/src/routes/analyticsRoutes.ts`.

**Evidence:** [analytics verification](evidence/test-results/analytics-verification.md). A screenshot of an analytics response is manual evidence pending.

**Status:** Implemented and verified.

### Assessment 07 — Appointment and Care Workflow Engine

**Objective:** Implement operational and clinical workflow state transitions.

**Implemented features:** Appointment lifecycle, availability checks, PostgreSQL overlap exclusion, cancellation/waitlist behavior, encounters, prescriptions, lab order transitions, transactional duplicate lab-result prevention, corrected-result semantics and audit logging.

**Sources:** `apps/api/src/routes/workflowRoutes.ts`, `apps/api/tests/security.test.ts`, `docs/architecture/workflows.md`.

**Evidence:** [appointment management](evidence/screenshots/02-appointment-management.png), [appointment conflict prevention](evidence/screenshots/06-appointment-conflict-prevention.png), [lab technician dashboard](evidence/screenshots/04-lab-technician-dashboard.png), [API verification](evidence/test-results/api-verification.md). Exact duplicate-result and corrected-result UI screenshots are manual evidence pending.

**Status:** Implemented and verified.

### Assessment 08 — Healthcare Interoperability

**Objective:** Synchronize synthetic MediCore records to a local FHIR-compatible mock and exercise sandbox notifications.

**Implemented features:** Patient, Appointment, Encounter and Observation mappings; authenticated sync/retrieval routes; stable IDs; idempotent PUT; timeout/retry handling; outgoing/response validation; local mock health/readiness and resource storage; sandbox email/SMS adapters with duplicate prevention and failure outcomes.

**Sources:** `apps/api/src/services/fhirService.ts`, `apps/api/src/services/fhirTypes.ts`, `apps/api/src/routes/interoperabilityRoutes.ts`, `apps/api/src/services/notificationService.ts`, `services/fhir-mock`, `docs/assessment/assessment-08-fhir-interoperability.md`.

**Evidence:** [FHIR mock health in Postman](evidence/screenshots/07-fhir-mock-health-postman.png), [API verification](evidence/test-results/api-verification.md), [artifact/Docker verification](evidence/test-results/artifacts-and-docker-verification.md). FHIR resource synchronization and notification screenshots are manual evidence pending.

**Limitations:** The FHIR mock is in-memory and not a real hospital FHIR server. Notifications never contact real providers. No SMART-on-FHIR, OAuth, terminology validation or subscriptions are claimed.

**Status:** Implemented with mock/sandbox dependencies.

## 5. Security and data integrity

- JWT authentication and refresh-token rotation with reuse rejection.
- Role-based access and patient/provider care-assignment checks.
- Treatment-consent validation for clinical records.
- Append-only audit logs with safe metadata.
- PostgreSQL GiST overlap prevention for appointments.
- Transactional lab-result duplicate prevention with `SELECT ... FOR UPDATE`; historical duplicate lab rows were preserved.
- FHIR synchronization keyed by stable local UUIDs and idempotent `PUT`.
- Notification idempotency keys prevent duplicate sandbox deliveries.
- Logs redact tokens and do not include notification recipients or clinical values.

## 6. Infrastructure and deployment

Compose defines PostgreSQL, analytics, API, web and local FHIR mock services with health checks and dependency ordering. The API waits for PostgreSQL, analytics and FHIR mock readiness. The PostgreSQL named volume is persistent and was not reset or replaced during evidence preparation. `.env` is ignored; only safe environment templates are documented.

GitHub Actions currently runs migration/seed/verify, API checks, frontend checks, analytics checks and Docker configuration/build checks. No public deployment or production compliance claim is made.

## 7. Test results

| Component | Command | Actual result | Evidence |
|---|---|---|---|
| API | `npm.cmd test --workspace @medicore/api -- --runInBand` | 2 suites, 17 tests passed | [API](evidence/test-results/api-verification.md) |
| API | typecheck/build | Passed | [API](evidence/test-results/api-verification.md) |
| Frontend | Jest | 1 suite, 3 tests passed | [Frontend](evidence/test-results/frontend-verification.md) |
| Frontend | typecheck/lint/build | Passed | [Frontend](evidence/test-results/frontend-verification.md) |
| Analytics | `python -m pytest` | 8 tests passed | [Analytics](evidence/test-results/analytics-verification.md) |
| Python | `python -m compileall -q analytics` | Passed | [Analytics](evidence/test-results/analytics-verification.md) |
| API artifacts | JSON/YAML parsing | Passed | [Artifacts](evidence/test-results/artifacts-and-docker-verification.md) |
| Docker | Compose config and API/FHIR image builds | Passed | [Artifacts](evidence/test-results/artifacts-and-docker-verification.md) |

These are current-session results. No coverage percentage, CI run number or deployment URL is invented.

## 8. FHIR and notification integration

The FHIR routes are authenticated and authorize the local source record before contacting the mock. Patient, appointment, encounter and observation IDs are derived from database UUIDs. Observation values and units are preserved without inventing missing clinical information. PUT synchronization can be repeated safely.

Appointment booking and cancellation invoke email and SMS sandbox adapters. The adapters return sent, duplicate or failed outcomes, write safe audit events, and use synthetic recipients only. They do not use SMTP, Twilio, SMS credentials or any external service.

## 9. Known limitations and evidence gaps

- Seven genuine screenshots are currently included; the full 12–15 screenshot gallery remains partially pending.
- Pending manual screenshots: admin dashboard, clinical encounter/prescription success flow, laboratory result and duplicate protection flow, analytics response, FHIR resource synchronization responses, notification outcomes, Docker Compose status, and test/CI evidence.
- The supplied clinical screenshot shows an access-denied state, not a successful encounter workflow.
- Loom recording is pending; see [loom-link.md](loom-link.md).
- The local FHIR mock is memory-only and intentionally not production interoperability.
- Billing/invoice and patient-directory listing capabilities remain incomplete.

## 10. Demonstration and Loom outline

Five-minute outline:

1. Login and role-aware navigation.
2. Dashboard, patient lookup and authorization boundary.
3. Appointment listing, booking and conflict handling.
4. Clinical encounter/prescription and laboratory workflow, including duplicate-result protection.
5. Analytics, FHIR mock health/synchronization and sandbox notification evidence.

The recording status is pending and no video URL is claimed. See [loom-link.md](loom-link.md).

## 11. Evidence index

### Genuine screenshots supplied

- [01 — Authorized patient record](evidence/screenshots/01-authorized-patient-record.png)
- [02 — Appointment management](evidence/screenshots/02-appointment-management.png)
- [03 — Login](evidence/screenshots/03-login.png)
- [04 — Lab technician dashboard](evidence/screenshots/04-lab-technician-dashboard.png)
- [05 — Clinical access denial](evidence/screenshots/05-clinical-access-denial.png)
- [06 — Appointment conflict prevention](evidence/screenshots/06-appointment-conflict-prevention.png)
- [07 — FHIR mock health in Postman](evidence/screenshots/07-fhir-mock-health-postman.png)

### Test and artifact evidence

- [API verification](evidence/test-results/api-verification.md)
- [Frontend verification](evidence/test-results/frontend-verification.md)
- [Analytics verification](evidence/test-results/analytics-verification.md)
- [Artifact and Docker verification](evidence/test-results/artifacts-and-docker-verification.md)
- [OpenAPI](../api/openapi.yaml)
- [Postman collection](../api/postman-collection.json)
- [Assessment 08 implementation notes](../assessment/assessment-08-fhir-interoperability.md)
