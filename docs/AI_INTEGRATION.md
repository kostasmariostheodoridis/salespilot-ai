# AI integration

`src/lib/ai` contains contracts, deterministic mock behavior, OpenAI Responses SDK calls, provider selection, and the server-side service. The browser sends intent and a lead ID to authenticated server actions.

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

Mock is the default. Live mode requires `AI_PROVIDER=openai`, a valid server-only `OPENAI_API_KEY`, and the configured `OPENAI_MODEL` supporting structured output through the Responses API. Configuration errors are shown to the user. The SDK uses bounded retries and per-attempt timeout, sends `store: false`, and records input and output token counts where returned. Unit tests replace HTTP transport. Live execution has not been verified.

Lead names, emails, phone numbers, users, and other leads are excluded from the structured context. Notes and short chat history are truncated, common emails and phone-like sequences are redacted, and text is treated as untrusted data. Redaction is best-effort. The model receives no system tools, external actions, or executable interfaces. Scores guide commercial prioritization. Drafts and suggested tasks require a human action. OpenAI mode with real data requires a privacy assessment and appropriate privacy policy.
