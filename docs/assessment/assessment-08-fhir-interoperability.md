# Assessment 08 — Healthcare interoperability

MediCore includes a local, synthetic FHIR R4-shaped integration. PostgreSQL remains the source of truth; the API maps existing records to FHIR JSON and synchronizes them to the local mock with an idempotent `PUT` keyed by the database UUID.

## Architecture and data flow

```text
Authenticated client -> Express interoperability routes -> PostgreSQL source record
                                             |
                                             +-> typed mapper -> FHIR mock (HTTP PUT)
                                             +-> append-only audit log
Appointment booking/cancellation -> sandbox email and SMS adapters
```

The mock is `services/fhir-mock/server.mjs`, is dependency-free, stores resources in memory, and is exposed inside Compose as `fhir-mock:4100`. It is not a hospital FHIR server and does not send data to a public endpoint.

## Resource mappings

- `Patient/{patients.id}`: synthetic MRN, name, sex/gender, birth date and available contact values.
- `Appointment/{appointments.id}`: status mapping, start/end, reason, and Patient/Practitioner references.
- `Encounter/{encounters.id}`: status, Patient subject, Practitioner participant and available period/summary.
- `Observation/{lab_results.id}`: laboratory test name, actual result value, result status, patient subject, timestamp and units. Numeric values use `valueQuantity`; nonnumeric values use `valueString` plus a units extension when units exist.

Missing clinical data is omitted. The integration does not invent diagnoses, results, units or identifiers.

## API

All routes require a bearer token and apply existing role and record-level authorization:

- `GET /api/interoperability/fhir/health`
- `POST /api/interoperability/fhir/patients/:patientId/sync`
- `POST /api/interoperability/fhir/appointments/:appointmentId/sync`
- `POST /api/interoperability/fhir/encounters/:encounterId/sync`
- `POST /api/interoperability/fhir/observations/:observationId/sync`
- `GET /api/interoperability/fhir/:resourceType/:id`

Successful synchronization returns the FHIR resource and `{ "synchronization": { "status": "synced", "idempotent": true } }`. Repeating a sync updates the same resource identifier and does not create another resource. FHIR failures are bounded to retries for idempotent PUTs, timeouts are bounded, and safe 502/504 errors are returned without upstream details.

## Local setup

```powershell
Copy-Item .env.example .env
docker compose up --build
# Or run only the mock outside Compose:
node services/fhir-mock/server.mjs
```

Environment variables are `FHIR_BASE_URL`, `FHIR_TIMEOUT_MS` and `FHIR_MAX_RETRIES`. Compose overrides the base URL to `http://fhir-mock:4100`; the local API default is `http://localhost:4100`.

## Sandbox notifications

Appointment booking and cancellation invoke explicit in-process sandbox email and SMS adapters. They only accept synthetic recipients, log channel/event/status without recipient or clinical data, return delivery outcomes, and use an idempotency key to suppress duplicate deliveries. No SMTP, SMS gateway, credentials or external provider is configured. Provider failures do not roll back the appointment event.

## Verification

```powershell
npm.cmd run typecheck --workspace @medicore/api
npm.cmd run build --workspace @medicore/api
npm.cmd test --workspace @medicore/api -- --runInBand
docker compose config
```

The API test suite includes resource mapping/client validation and sandbox notification delivery, failure and duplicate tests. Full route synchronization tests run against the existing local PostgreSQL fixture in `security.test.ts`; they do not use the internet.

## Limitations

The mock store is memory-only and is intended for assessment evidence, not production persistence. Practitioner resources are referenced by stable provider IDs but are not exported as a fifth resource type. This implementation does not claim SMART-on-FHIR, OAuth authorization, terminology validation, subscription processing or interoperability with a real hospital system.
