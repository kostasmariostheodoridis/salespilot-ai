# Security

- Login uses salted scrypt and a timing-safe comparison. Random session tokens are stored as SHA-256 digests, expire after eight hours, and are invalidated on logout. The cookie is HttpOnly, SameSite=Lax, and Secure in production.
- Account and organization login limits and account, lead, and organization AI limits use atomic database writes. Limits apply across application processes.
- Each protected page and action authenticates on the server. Representative queries scope to assigned leads and follow-ups. Admin role gates rule management, CSV import, and lead reassignment. Business writes and activity history are committed together.
- Parameterized Drizzle queries prevent treating search terms and user fields as SQL. React escapes text including notes and AI output. Zod validates inputs and AI responses. Next.js Server Actions compare Origin with Host and use POST. Keep proxy host and origin handling consistent with public HTTPS.
- CSV imports are size-limited, validated, and deduplicated. Exported formula-like cells are prefixed to reduce spreadsheet formula execution risk. The export only returns the signed-in actor’s visible leads.
- API keys and database credentials are server-only. Error logs for AI contain categorized operation status, not prompts or keys. Model input excludes direct structured identifiers, applies best-effort redaction, and provides no tool access.
- Before processing real personal data through a live provider, document the purpose, retention, access, vendor handling and data protection assessment, and establish an appropriate privacy policy.

Production account provisioning, password recovery, access reviews, and a full security assessment are outside the demo workflow. Verify transport security and proxy configuration before public access.
