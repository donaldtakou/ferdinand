import test from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

test('Vercel handler serves the public site without custom configuration', async (t) => {
  const temp = mkdtempSync(join(tmpdir(), 'ferdinand-vercel-'));
  process.env.VERCEL = '1';
  process.env.NODE_ENV = 'production';
  process.env.DATABASE_PATH = join(temp, 'ferdinand.sqlite');
  process.env.UPLOAD_DIR = join(temp, 'uploads');

  const { default: handler } = await import('../api/[...path].mjs');
  const { default: indexHandler } = await import('../api/index.mjs');
  const { db } = await import('../src/db.mjs');
  const server = createServer((req, res) => req.url === '/api/index' ? indexHandler(req, res) : handler(req, res));
  t.after(async () => {
    await new Promise((resolve) => server.close(resolve));
    db.close();
    rmSync(temp, { recursive: true, force: true });
  });
  await new Promise((resolve, reject) => server.listen(0, '127.0.0.1', resolve).once('error', reject));
  const base = `http://127.0.0.1:${server.address().port}`;

  const home = await fetch(`${base}/api/index`);
  assert.equal(home.status, 200);
  assert.match(await home.text(), /Ferdinand Logistique/);
  assert.match(home.headers.get('content-security-policy'), /default-src 'self'/);

  const health = await fetch(`${base}/api/api/health`);
  assert.equal(health.status, 200);
  assert.equal((await health.json()).database, 'connected');

  const catalogue = await fetch(`${base}/api/api/public/vehicles`);
  assert.equal(catalogue.status, 200);
  assert.ok((await catalogue.json()).length > 0);

  assert.equal((await fetch(`${base}/api/admin`)).status, 404);
  assert.equal((await fetch(`${base}/api/api/admin/bootstrap`)).status, 404);
  assert.equal((await fetch(`${base}/api/admin.js`)).status, 404);

  const quote = await fetch(`${base}/api/api/public/quotes`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({}),
  });
  assert.equal(quote.status, 503);
});
