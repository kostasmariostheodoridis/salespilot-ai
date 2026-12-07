import { randomBytes, scrypt, timingSafeEqual } from 'node:crypto';
import { promisify } from 'node:util';

const derive = promisify(scrypt);
const dummy = '0'.repeat(32) + ':' + '0'.repeat(128);

export async function hashPassword(password: string) {
  const salt = randomBytes(16).toString('hex');
  const hash = await derive(password, salt, 64) as Buffer;
  return `${salt}:${hash.toString('hex')}`;
}

export async function verifyPassword(password: string, stored?: string) {
  const valid = stored && /^[a-f0-9]{32}:[a-f0-9]{128}$/.test(stored);
  const [salt, hash] = (valid ? stored : dummy).split(':');
  const candidate = await derive(password, salt, 64) as Buffer;
  return timingSafeEqual(candidate, Buffer.from(hash, 'hex')) && Boolean(valid);
}
