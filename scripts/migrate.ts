import { loadEnvConfig } from '@next/env';
import { migrate } from 'drizzle-orm/node-postgres/migrator';
import { connectDatabase } from '../src/db/client';

async function main() {
  loadEnvConfig(process.cwd());
  const { db, pool } = connectDatabase(process.env.DATABASE_URL);
  try {
    await migrate(db, { migrationsFolder: 'drizzle' });
    console.log('Database migrations applied.');
  } finally {
    await pool.end();
  }
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : 'Database migration failed.');
  process.exitCode = 1;
});
