import { randomBytes } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';

const password = randomBytes(32).toString('hex');
const example = readFileSync('.env.example', 'utf8');
const env = example
  .replace('POSTGRES_PASSWORD=\n', `POSTGRES_PASSWORD=${password}\n`)
  .replace('DATABASE_URL=\n', `DATABASE_URL=postgresql://salespilot:${password}@127.0.0.1:55438/salespilot\n`);
try {
  writeFileSync('.env', env, { flag: 'wx', mode: 0o600 });
  console.log('Created .env with a generated local database password.');
} catch (error) {
  if (error.code !== 'EEXIST') throw error;
  console.log('Using the existing .env.');
}
