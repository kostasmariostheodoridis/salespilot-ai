import { drizzle } from 'drizzle-orm/node-postgres';
import { Pool } from 'pg';
import { z } from 'zod';
import * as schema from './schema';

const databaseUrl = z.url({ protocol: /^postgres(ql)?$/ });

export function connectDatabase(connectionString: string | undefined) {
  const config = databaseUrl.safeParse(connectionString);
  if (!config.success) throw new Error('DATABASE_URL must be a PostgreSQL connection URL.');
  const pool = new Pool({
    connectionString: config.data,
    connectionTimeoutMillis: 5000,
    options: '-c timezone=UTC',
  });
  return { db: drizzle(pool, { schema }), pool };
}
