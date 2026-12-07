# Database

The centrally defined Drizzle schema lives in `src/db/schema.ts`. Generate and review versioned migrations with `npm run db:generate` and apply them with `npm run db:migrate`.

```mermaid
erDiagram
  USERS ||--o{ SESSIONS : owns
  USERS o|--o{ LEADS : assigned
  LEADS ||--o{ LEAD_NOTES : contains
  LEADS ||--o{ LEAD_ACTIVITIES : records
  LEADS ||--o{ AI_ANALYSES : scores
  LEADS ||--o{ AI_CONVERSATIONS : discusses
  AI_CONVERSATIONS ||--o{ AI_MESSAGES : contains
  LEADS ||--o{ MESSAGE_DRAFTS : contextualizes
  LEADS ||--o{ FOLLOW_UPS : schedules
  USERS o|--o{ FOLLOW_UPS : assigned
  USERS ||--o{ NOTIFICATIONS : receives
  FOLLOW_UPS o|--o{ NOTIFICATIONS : triggers
  USERS o|--o{ AUDIT_LOGS : acts
```

Automation rules store thresholds by rule key. Follow-ups have optional unique deduplication keys for rule occurrences. Notifications can be deduplicated by recipient, follow-up, and kind. Upcoming follow-up dates can be derived from pending tasks, avoiding duplicated scheduling state.

Timestamps are stored as instants and database connections use UTC. Contract expiration is a calendar date. Estimated deal and recorded won values are independent fixed-precision amounts. Closed stages require a close timestamp, won deals require a recorded value, and completed tasks require a completion timestamp. Case-insensitive unique emails protect user identity and lead import deduplication. Foreign keys maintain referential integrity, and composite indexes support assignment, task queues, and activity timelines.

Business operations that span multiple tables use transactions. The application enforces role and assignment rules on the server.

Drizzle Kit 0.31.11 depends on a legacy loader whose default esbuild falls within GHSA-67mh-4wv8-2f99. The package override pins a patched esbuild for that loader. Recheck migration generation and both npm audits when upgrading Drizzle Kit.

The schema also includes `request_limits` for atomic session-login and AI counters. The app combines representative ownership predicates with scoped writes, and locks lead rows during write operations involving child records. Assignment changes transfer pending tasks. Lead activity records survive ordinary updates. A separate deletion audit records removal without storing the deleted lead's contact fields.
