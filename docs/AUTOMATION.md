# Follow-up automation

Administrators configure and enable rules in Settings and can trigger a run from Follow-ups. Run the same engine via `npm run automation:run`. A future scheduler can invoke this command after setting the local environment and applying migrations.

| Rule | Evaluation |
| --- | --- |
| Stale contact | Days since last contact or lead creation |
| Proposal follow-up | Days since latest recorded proposal. It skips when a non-cancelled task exists since proposal |
| Contract expiry | Recorded expiry within the configured lead time |
| Overdue notice | Pending task overdue by the configured threshold; one means immediately overdue |

```mermaid
flowchart TD
  Trigger[Manual run or CLI] --> Lock[Acquire transaction lock]
  Lock --> Rules[Load enabled rules]
  Rules --> Evaluate[Evaluate eligible leads and overdue tasks]
  Evaluate --> Dedup[Insert by unique occurrence key]
  Dedup --> Notify[Create in-app notification and activity]
  Notify --> Commit[Commit transaction]
```

Task rules consider open, assigned leads with contact permission. Notification uniqueness includes recipient, task, and event type. A task occurrence is keyed by the lead and the event that triggered it. No background scheduler is configured by the application. Notifications are in-app only.
