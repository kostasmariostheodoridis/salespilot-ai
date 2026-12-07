# SalesPilot AI

AI-Powered Sales CRM & Business Automation Platform

A full-stack CRM designed to streamline lead management, sales workflows, AI-assisted decision support, and follow-up automation.

![Next.js 16](https://img.shields.io/badge/Next.js-16-111827) ![TypeScript 6](https://img.shields.io/badge/TypeScript-6-3178C6) ![PostgreSQL 18](https://img.shields.io/badge/PostgreSQL-18-4169E1) ![Playwright](https://img.shields.io/badge/Browser_tests-Playwright-2E8555) [![SalesPilot CI](https://github.com/kostasmariostheodoridis/salespilot-ai/actions/workflows/ci.yml/badge.svg?branch=main)](https://github.com/kostasmariostheodoridis/salespilot-ai/actions/workflows/ci.yml)

![SalesPilot overview with synthetic demo data](docs/screenshots/overview-dashboard.png)

## Business problem

Lead records, qualification notes, and reminders often live in separate tools. Teams spend time reconstructing account context and can miss the next action on an opportunity.

## Proposed solution

SalesPilot AI gives representatives one workspace for their assigned leads and gives administrators an organization-wide view of pipeline and follow-ups. This portfolio MVP uses synthetic data for a fictional energy-contract seller. Energy fields are optional.

## Business value

A shared pipeline makes ownership and stage changes visible. Scoring and drafts prepare the next sales action for human review. Deterministic reminders help teams track stalled opportunities and upcoming renewals. The demo illustrates these workflows with synthetic records.

## End-to-end workflow

1. An administrator adds or imports a lead and assigns a representative.
2. The representative qualifies the lead, records notes, and advances the pipeline.
3. Scoring and the assistant use the selected lead’s context to suggest next actions and prepare drafts.
4. The representative schedules or completes follow-ups. Configured rules create internal reminders.
5. The administrator reviews conversion, pipeline value, recorded wins, and activity.

![Sales pipeline board](docs/screenshots/sales-pipeline.png)

![AI Assistant with simulated scoring](docs/screenshots/ai-assistant.png)

## Features

- Role-scoped records, server-side sessions, lead CRUD, notes, activity history, assignment, search, filters, sorting, pagination, and CSV.
- Seven-stage Kanban with drag-and-drop and a keyboard-accessible selector. Closing a deal as won requires a confirmed value.
- Overview and date-filtered analytics sourced from PostgreSQL, including conversion, won revenue, priorities, follow-ups, and sales performance.
- Provider-backed lead scoring, eight guided assistant tasks, bounded lead chat, locally saved drafts, and suggested follow-ups.
- Configurable and idempotent automation rules, in-app notifications, task completion history, and a CLI for scheduled execution.
- System, light, and dark appearance, responsive screens, feedback, and empty states.

## Stack and architecture

Next.js 16 App Router, React 19, strict TypeScript 6, Tailwind CSS 4, Lucide, Recharts, PostgreSQL 18, Drizzle ORM, Zod, OpenAI Node SDK, Node.js 24 LTS, npm, Docker Compose, Oxlint, Vitest, and Playwright. `package-lock.json` records exact package versions.

The monolith uses server-rendered pages, client components for interactions, and authenticated server actions. Drizzle owns the relational model and versioned SQL migrations. Business operations that touch multiple records use transactions. See [Architecture](docs/ARCHITECTURE.md) and [Database](docs/DATABASE.md).

## Quick start

Requirements are Node.js 24 LTS, npm, and Docker Compose.

```sh
nvm use
npm ci --strict-peer-deps
npm run env:init
docker compose up -d --wait db
npm run db:migrate
npm run db:seed
npm run dev -- --hostname 127.0.0.1 --port 43180
```

Open <http://127.0.0.1:43180>.

## Demo initialization

Read the generated administrator and three representative credentials from `.local/demo-credentials.json`. The accounts and 60 leads are synthetic, use reserved domains, and can be seeded again without overwriting existing rows. The seed includes notes, tasks, outcomes, activity, and simulated analyses. Keep the demo credential file out of Git.

The initialization command creates an ignored `.env` and preserves an existing one. PostgreSQL listens on loopback port 55438. To use a different local port, update both `POSTGRES_PORT` and `DATABASE_URL`. Stop this database from the project directory with `docker compose stop db`.

| Variable | Purpose |
| --- | --- |
| `POSTGRES_USER`, `POSTGRES_DB`, `POSTGRES_PASSWORD`, `POSTGRES_PORT` | Local Compose database connection |
| `DATABASE_URL` | Server-side PostgreSQL connection |
| `AI_PROVIDER` | `mock` by default, or `openai` |
| `OPENAI_API_KEY`, `OPENAI_MODEL` | Required server-side for OpenAI mode |
| `AI_REQUEST_TIMEOUT_MS`, `AI_MAX_RETRIES` | Per-attempt timeout and bounded retries |
| `TEST_DATABASE_URL`, `DEMO_CREDENTIAL_DIR`, `PLAYWRIGHT_CHROMIUM_EXECUTABLE` | Optional integration, demo, and browser tooling configuration |
| `NEXT_TELEMETRY_DISABLED` | Local Next.js telemetry preference |

## AI modes

The application supports a fully functional mock AI mode and includes an OpenAI API integration layer. Live AI functionality requires a valid API key and a compatible model configuration. Live API execution has not yet been verified.

Mock results are deterministic for the supplied lead context and carry a simulated label. To enable OpenAI later, set the three provider, key, and model variables in the server environment and restart the app. Outbound drafts require human review. See [AI integration](docs/AI_INTEGRATION.md).

## Business metrics

- Total, new, qualified, converted, and hot leads are counts in the visible lead population. New and qualified use current stages. Hot uses the CRM priority field.
- Conversion rate is current won leads divided by created leads in the cohort. Empty denominators yield zero. Average conversion time is the mean number of elapsed days from creation to close among the cohort’s won leads.
- Estimated open pipeline sums estimates for stages other than Won and Lost. Won revenue sums confirmed won values. The analytics revenue series groups records by close month.
- Pending follow-ups include all pending tasks. Overdue is the pending subset with a due instant earlier than the current time. Completion rate is completed tasks divided by all tasks due within the range.
- Analytics dates use inclusive UTC calendar dates. Lead cohorts use creation dates, revenue uses close dates, and tasks use due dates. The Overview funnel shows current distribution through the sales stages.

## Verification

```sh
npm run lint
npm run typecheck
npm test
npm run test:integration
npm run build
npx playwright install chromium
npm run test:e2e
npm audit
npm audit --omit=dev
```

See [Testing](docs/TESTING.md), [Security](docs/SECURITY.md), [Automation](docs/AUTOMATION.md), and [Deployment](docs/DEPLOYMENT.md).

## MVP boundaries

One organization and one reporting currency (EUR) are supported. Scheduling requires an external runner. Analytics use current-stage cohorts and do not reconstruct a historical funnel. CSV imports create unassigned New leads and skip duplicate emails. The application stores drafts for human review and has no email, SMS, or calling connectors. Before enabling live AI with real customer data, complete a privacy assessment and establish an appropriate privacy policy.

Future work includes richer cohort attribution, account administration and recovery, reminder scheduling, notification triage, and finer-grained production observability.

## Application architecture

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

## AI provider architecture

```mermaid
flowchart TD
  Request[Scoring, task, or question] --> Authorize[Scope selected lead to actor]
  Authorize --> Limit[Check account, lead and organization limits]
  Limit --> Context[Build bounded business context]
  Context --> Choose{Configured provider}
  Choose -->|mock| Simulate[Deterministic result]
  Choose -->|openai| Live[Responses API with strict schema]
  Simulate --> Validate[Validate Zod result]
  Live --> Validate
  Validate --> Recheck[Recheck scope before write]
  Recheck --> Store[Store analysis, draft, or chat messages]
  Store --> Report[Return labeled result]
```

## Automation workflow

```mermaid
flowchart TD
  Trigger[Manual run or CLI] --> Lock[Acquire transaction lock]
  Lock --> Rules[Load enabled rules]
  Rules --> Evaluate[Evaluate eligible leads and overdue tasks]
  Evaluate --> Dedup[Insert by unique occurrence key]
  Dedup --> Notify[Create in-app notification and activity]
  Notify --> Commit[Commit transaction]
```

## Database overview

PostgreSQL stores the CRM, lead history, sessions, task rules, notifications, and provider results. The [database model](docs/DATABASE.md) documents tables and relationships.

## Screenshot gallery

[Login](docs/screenshots/login.png) · [Overview Dashboard](docs/screenshots/overview-dashboard.png) · [Leads Management](docs/screenshots/leads-management.png)

[Lead Details](docs/screenshots/lead-details.png) · [Sales Pipeline](docs/screenshots/sales-pipeline.png) · [Ai Lead Scoring](docs/screenshots/ai-lead-scoring.png)

[Ai Assistant](docs/screenshots/ai-assistant.png) · [Ai Chat](docs/screenshots/ai-chat.png) · [Email Draft](docs/screenshots/email-draft.png)

[Follow Up Management](docs/screenshots/follow-up-management.png) · [Automation Rules](docs/screenshots/automation-rules.png) · [Sales Analytics](docs/screenshots/sales-analytics.png)

[Activity Log](docs/screenshots/activity-log.png) · [Settings](docs/screenshots/settings.png) · [Dark Mode Dashboard](docs/screenshots/dark-mode-dashboard.png)

[Mobile Dashboard](docs/screenshots/mobile-dashboard.png) · [Mobile Leads](docs/screenshots/mobile-leads.png)

## Author

Konstantinos Theodoridis · [GitHub](https://github.com/kostasmariostheodoridis)
