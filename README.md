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

Python service setup and database startup commands will be documented when those modules are implemented. No application functionality is claimed at this scaffold checkpoint.

## Security and data disclaimer

MediCore is an educational capstone project and is not a production medical system. Development and demonstration data must be synthetic only. Never commit passwords, tokens, connection strings or real patient information. Security controls—including server-side role and record authorization, consent enforcement, refresh-token rotation, append-only audit logging and database-enforced appointment conflict prevention—are planned requirements for the implementation modules.
