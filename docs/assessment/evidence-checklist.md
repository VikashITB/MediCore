# Submission evidence checklist

Collect these artifacts before submission. This repository does not fabricate screenshots, video links or deployment URLs.

- [ ] GitHub repository URL and clean commit history.
- [ ] `docker compose up --build` startup recording and service health output.
- [ ] Frontend screenshots for dashboard, appointments, patients, clinical, laboratory and billing states.
- [ ] Login demonstration for at least receptionist, doctor and lab technician roles.
- [ ] Appointment creation and successful lifecycle transition.
- [ ] Appointment overlap conflict showing HTTP 409.
- [ ] Patient access denial for a different patient.
- [ ] Consent denial showing the backend response.
- [ ] Encounter lookup, note/status workflow and prescription workflow.
- [ ] Lab order status and result-entry workflow.
- [ ] Lab duplicate-result regression: first final succeeds, repeated/concurrent final submissions return HTTP 409 with one stored final result, and one corrected result remains possible after final.
- [ ] Analytics FastAPI endpoint and authenticated Express proxy response.
- [ ] Assessment 08: local FHIR mock health, Patient/Appointment/Encounter/Observation synchronization, repeated sync idempotency, authorization denial and sandbox notification evidence.
- [ ] OpenAPI file and Postman collection walkthrough.
- [ ] Passing GitHub Actions run.
- [ ] API, frontend and Python test outputs.
- [ ] Deployment URL and deployment evidence, only if separately deployed.
- [ ] Loom/demo recording link, only after recording it.
