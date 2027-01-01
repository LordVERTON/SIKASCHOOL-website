/* eslint-disable no-console -- Local preview isolation verification */
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { readFile } from 'node:fs/promises';
import { parseEnv } from 'node:util';
import { chromium } from 'playwright';

const env = { ...process.env, NODE_ENV: 'production' };
// Defined empty values prevent Next's dotenv loader from restoring local keys.
for (const file of ['.env', '.env.local']) {
  const values = parseEnv(await readFile(file, 'utf8').catch(() => ''));
  for (const key of Object.keys(values)) env[key] = '';
}
for (const key of [
  'AUTH_SECRET',
  'NEXTAUTH_SECRET',
  'NEXTAUTH_URL',
  'JWT_SECRET',
  'NEXT_PUBLIC_SUPABASE_URL',
  'NEXT_PUBLIC_SUPABASE_ANON_KEY',
  'SUPABASE_SERVICE_ROLE_KEY',
  'SUPABASE_DB_PASSWORD',
  'OPENAI_API_KEY',
  'STRIPE_SECRET_KEY',
  'STRIPE_WEBHOOK_SECRET',
  'RESEND_API_KEY',
  'LIVEKIT_API_KEY',
  'LIVEKIT_API_SECRET',
  'MERCURE_JWT_SECRET',
])
  env[key] = '';
env.NEXT_PUBLIC_PREVIEW_PUBLIC_ONLY = 'true';
function next(args, stdio = 'inherit') {
  return spawn(process.execPath, ['node_modules/next/dist/bin/next', ...args], {
    env,
    stdio,
    windowsHide: true,
  });
}
if (!process.argv.includes('--skip-build')) {
  const build = next(['build']);
  const code = await new Promise((resolve, reject) => {
    build.on('error', reject);
    build.on('close', resolve);
  });
  assert.equal(
    code,
    0,
    'Public preview build must succeed without service credentials'
  );
}
const baseURL = 'http://127.0.0.1:3100';
const server = next(
  ['start', '--hostname', '127.0.0.1', '--port', '3100'],
  ['ignore', 'pipe', 'pipe']
);
let serverLog = '';
server.stdout.on('data', data => {
  serverLog += data;
});
server.stderr.on('data', data => {
  serverLog += data;
});
let browser;
try {
  for (let attempt = 0; ; attempt++) {
    try {
      if ((await fetch(baseURL)).ok) break;
    } catch {
      /* Wait for the local server. */
    }
    if (attempt === 60) throw new Error(`Preview startup failed: ${serverLog}`);
    await new Promise(resolve => setTimeout(resolve, 500));
  }
  for (const path of [
    '/student/home',
    '/family/home',
    '/tutor/home',
    '/auth/signin',
    '/live/test',
  ]) {
    const response = await fetch(`${baseURL}${path}`, { redirect: 'manual' });
    assert.equal(response.status, 307, path);
    assert.equal(
      new URL(response.headers.get('location'), baseURL).pathname,
      '/'
    );
  }
  for (const [path, method] of [
    ['/api/admin/health', 'GET'],
    ['/api/auth/login', 'POST'],
    ['/api/webhooks/stripe', 'POST'],
    ['/api/student/messages', 'GET'],
  ]) {
    const response = await fetch(`${baseURL}${path}`, { method });
    assert.equal(response.status, 503, path);
    assert.equal(response.headers.get('cache-control'), 'no-store');
  }
  browser = await chromium.launch({ headless: true });
  const page = await browser.newPage();
  const errors = [],
    databaseRequests = [];
  page.on('pageerror', error => errors.push(error.message));
  page.on('request', request => {
    if (/supabase\.co|:54321(?:\/|$)/.test(request.url()))
      databaseRequests.push(request.url());
  });
  const response = await page.goto(baseURL, { waitUntil: 'networkidle' });
  assert.equal(response.status(), 200);
  assert.match(response.headers()['x-robots-tag'], /noindex/);
  assert.ok(await page.locator('h1').count(), 'Public homepage is rendered');
  assert.deepEqual(errors, [], 'No client runtime errors');
  assert.deepEqual(databaseRequests, [], 'Browser never accesses a database');
  console.log(
    'PASS: credential-free preview build, public homepage, private pages/API blocked, no browser database requests'
  );
} finally {
  await browser?.close();
  server.kill();
  await new Promise(resolve => server.once('close', resolve));
}
