import { loadEnvConfig } from '@next/env';
import { connectDatabase } from '../src/db/client';
import { runAutomation } from '../src/lib/automation';

async function main() {
  loadEnvConfig(process.cwd());
  const { db, pool } = connectDatabase(process.env.DATABASE_URL);
  try {
    console.log(await runAutomation(db));
  } finally {
    await pool.end();
  }
}

main().catch(() => {
  console.error('Automation run failed.');
  process.exitCode = 1;
});
