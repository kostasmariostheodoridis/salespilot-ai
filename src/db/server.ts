import 'server-only';
import { connectDatabase } from './client';

let connection: ReturnType<typeof connectDatabase> | undefined;
export function database() {
  connection ??= connectDatabase(process.env.DATABASE_URL);
  return connection.db;
}
