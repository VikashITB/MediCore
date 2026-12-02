# Frontend verification evidence

Status: executed in the current verification session.

Commands:

```powershell
npm.cmd test --workspace @medicore/web -- --runInBand
npm.cmd run typecheck --workspace @medicore/web
npm.cmd run lint --workspace @medicore/web
npm.cmd run build --workspace @medicore/web
```

Results:

- React Testing Library/Jest: 1 suite passed, 3 tests passed.
- TypeScript typecheck: passed.
- ESLint with zero warnings allowed: passed.
- Next.js production build: passed.
- The Next.js build emitted its existing informational ESLint-plugin notice; it did not fail the build.
