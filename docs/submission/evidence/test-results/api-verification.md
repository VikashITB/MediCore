# API verification evidence

Status: executed in the current verification session.

Command:

```powershell
npm.cmd run typecheck --workspace @medicore/api
npm.cmd run build --workspace @medicore/api
npm.cmd test --workspace @medicore/api -- --runInBand
```

Results:

- TypeScript typecheck: passed.
- TypeScript build: passed.
- Jest/Supertest: 2 suites passed, 17 tests passed.
- Coverage includes authentication/security, FHIR route synchronization, idempotency, authorization, FHIR client validation, and sandbox notification behavior.
