import { copyFileSync, mkdirSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const temp = mkdtempSync(join(tmpdir(), 'ferdinand-build-'));
const databasePath = join(temp, 'ferdinand.sqlite');
process.env.VERCEL = '1';
process.env.NODE_ENV = 'production';
process.env.DATABASE_PATH = databasePath;
process.env.UPLOAD_DIR = join(temp, 'uploads');
delete process.env.FERDINAND_SEED_REFERENCE;

try {
  await import('../src/server.mjs');
  const { db } = await import('../src/db.mjs');
  db.close();
  const output = join(root, 'build', 'ferdinand.sqlite');
  mkdirSync(dirname(output), { recursive: true });
  copyFileSync(databasePath, output);
  console.log('Prepared the public vehicle and parts catalogue.');
} finally {
  rmSync(temp, { recursive: true, force: true });
}
