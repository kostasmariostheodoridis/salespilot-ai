import { describe, expect, it } from 'vitest';
import { connectDatabase } from '../src/db/client';

describe('database configuration', () => {
  it.each([undefined, '', 'not-a-url', 'https://database.example.test'])('rejects invalid URL %s', (url) => {
    expect(() => connectDatabase(url)).toThrow('DATABASE_URL must be a PostgreSQL connection URL.');
  });
});
