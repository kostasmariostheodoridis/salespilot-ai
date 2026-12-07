# Deployment

Build with Node.js 24 LTS and the committed npm lockfile. Provision PostgreSQL 18 with backups and a private network. Supply `DATABASE_URL` through the platform’s secret configuration and run the versioned migrations through a dedicated database role. Do not initialize the demo dataset in a real environment.

Serve `npm run start` behind HTTPS with one canonical origin. Preserve the request Host and Origin behavior used by Next.js Server Actions. Match the database time zone to UTC and review access, backup restoration, session expiry, and operational monitoring before making it available.

Mock is the default AI setting. To activate a compatible live model, configure the three server-side provider variables after a privacy assessment. An external scheduler can execute `npm run automation:run`. Keep scheduler logs free of credentials and customer records.
