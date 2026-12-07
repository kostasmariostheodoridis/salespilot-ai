# Architecture

SalesPilot AI is a single-organization monolith. Next.js server components render initial data. Client components manage interactive controls, while server actions check identity, role, and ownership again before writing. The CSV download is an authenticated GET route with private cache controls.

```mermaid
flowchart LR
  Browser --> App[Next.js App Router]
  App --> Pages[Server pages]
  App --> Actions[Validated server actions]
  Actions --> Access[Session and role checks]
  Pages --> Access
  Access --> CRM[CRM services]
  CRM --> DB[(PostgreSQL 18)]
  CRM --> AI[AI provider interface]
  AI --> Mock[Deterministic mock]
  AI --> OpenAI[OpenAI Responses API]
  CLI[Automation CLI] --> DB
```

Representative reads and writes include lead ownership predicates. Cross-table reads derive lead scope through joins. Lead mutations use row locks or scoped writes, with transactional activity entries for pipeline and follow-up changes. Analytics run from authorized database records and aggregate within the application for the MVP workload.

The main entry points are `src/app/(crm)`, `src/app/login`, `src/db`, `src/lib/ai`, and `scripts`.
