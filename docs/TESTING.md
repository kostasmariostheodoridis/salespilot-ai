# Testing

| Command | Scope |
| --- | --- |
| `npm ci --strict-peer-deps` | Reproducible, strict dependency installation |
| `npm run lint` and `npm run typecheck` | Oxlint with React, TypeScript, accessibility, and Next.js checks, plus strict TypeScript |
| `npm test` | Password hashing, configuration, KPI calculations, CSV, deterministic mock and offline OpenAI Responses parsing/error behavior |
| `npm run test:integration` | Initial migrations on isolated PostgreSQL, referential integrity, uniqueness, transactions, and concurrent automation |
| `npm run build` | Production build |
| `npm run test:e2e` | Production server with seeded credentials and desktop and mobile Chromium scenarios |
| `npm audit` and `npm audit --omit=dev` | Dependency advisory reports |

Database integration creates and removes a uniquely named temporary database. Use the local Compose service or pass `TEST_DATABASE_URL` for a disposable PostgreSQL 18 instance with database creation privileges.

For E2E, run migrations and seed a dedicated database, build, install Chromium, then run Playwright. The runner reads the generated credential file. `DEMO_CREDENTIAL_DIR` can point at an isolated credential directory for the seed and browser process. On hosts that restrict Chromium launch, run the suite in an isolated Linux container on the test database network. `PLAYWRIGHT_CHROMIUM_EXECUTABLE` can select an existing compatible Chromium binary inside that container.

Tests run with `AI_PROVIDER=mock`. OpenAI SDK tests supply mocked HTTP responses and dummy settings. CI pins checkout and setup-node by commit and runs the same commands with a fresh Compose database.
