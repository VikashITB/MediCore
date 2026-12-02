# Assessment coverage matrix

| # | Assessment area | Implementation location | Evidence | Status | Notes |
|---:|---|---|---|---|---|
| 1 | Database foundation | `database/migrations/001_initial_schema.sql` | Migration and `db:verify` | complete | PostgreSQL constraints and audit protections are implemented. |
| 2 | Authentication | `apps/api/src/routes/authRoutes.ts`, `services/authService.ts` | API security tests | complete | JWT access tokens and rotating hashed refresh tokens. |
| 3 | Authorization | `apps/api/src/middleware`, route handlers | `security.test.ts` | complete | Server-side role, record and consent checks. |
| 4 | Appointment workflow | `apps/api/src/routes/workflowRoutes.ts` | API tests and Postman | complete | Conflict prevention and lifecycle transitions. |
| 5 | Patient access | `apps/api/src/routes/patientRoutes.ts` | Access-denial tests | complete | Patient directory listing is not implemented. |
| 6 | Clinical workflow | API routes and `apps/web/app/(workspace)/clinical` | API tests and UI | partial | Encounter and prescription APIs exist; no paginated encounter list. |
| 7 | Laboratory workflow | API routes and laboratory page | API duplicate/concurrency regression tests and UI | complete | Locked transactional result creation rejects duplicate final/corrected submissions while allowing one correction after a final result. Historical duplicates are preserved. |
| 8 | Billing | `apps/web/app/(workspace)/billing` | Honest unavailable state | partial | Invoice endpoints do not exist. |
| 9 | Analytics | `analytics/`, API proxy route | Python tests and Swagger | complete | Synthetic analytics plus authenticated Express proxy. |
| 10 | Frontend integration | `apps/web` | RTL, typecheck, build | complete | Role-aware shell and API-backed screens. |
| 11 | API documentation | `docs/api/openapi.yaml` | OpenAPI artifact and Postman collection | partial | Static documentation; no Swagger UI route in Express. |
| 12 | Testing | `apps/api/tests`, `apps/web/tests`, `analytics/tests` | CI workflow | complete | Unit, integration, frontend and Python coverage present. |
| 13 | DevOps/containerization | Compose and service Dockerfiles | Compose config/build checks | complete | Full stack services are defined; runtime startup should be verified on a Docker host. |
| 14 | CI/CD | `.github/workflows/ci.yml` | GitHub Actions workflow | complete | Push and pull-request checks are configured. |
| 15 | Security/deployment readiness | env templates, CORS, logging, README | Review checklist | partial | Educational synthetic demo only; no production deployment or compliance claim. |
| 16 | Healthcare interoperability | `apps/api/src/services/fhirService.ts`, `services/fhir-mock`, interoperability routes | Jest/Supertest, local mock and notification tests | complete | FHIR R4-shaped Patient, Appointment, Encounter and Observation synchronization with idempotent PUT; email/SMS are explicit sandbox adapters only. |
