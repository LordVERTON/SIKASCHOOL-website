/* eslint-disable no-console -- Local environment verification, never logs secrets */
import assert from 'node:assert/strict';
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { parseEnv } from 'node:util';
import { createClient } from '@supabase/supabase-js';
import { request } from 'playwright';
import nextEnv from '@next/env';

nextEnv.loadEnvConfig(process.cwd(), true);
const baseURL = 'https://localhost:3000';
assert.equal(process.env.NEXT_PUBLIC_APP_URL, baseURL);
assert.equal(process.env.NEXTAUTH_URL, baseURL);
assert.equal(process.env.NEXT_PUBLIC_SUPABASE_URL, 'http://127.0.0.1:54321');
assert.equal(process.env.MAIL_PROVIDER, 'smtp');
assert.equal(process.env.SMTP_HOST, '127.0.0.1');
assert.equal(process.env.SMTP_PORT, '1025');
assert.equal(process.env.NEXT_PUBLIC_PREVIEW_PUBLIC_ONLY, undefined);
for (const file of ['.env', '.env.local']) {
  const raw = await readFile(file, 'utf8');
  const keys = [...raw.matchAll(/^([A-Za-z_][A-Za-z0-9_]*)=/gm)].map(
    match => match[1]
  );
  assert.equal(keys.length, new Set(keys).size, `${file}: duplicate variables`);
  const values = parseEnv(raw);
  for (const forbidden of [
    'SUPABASE_DB_PASSWORD',
    'NODE_ENV',
    'NEXTAUTH_SECRET',
  ])
    assert.equal(
      values[forbidden],
      undefined,
      `${file}: obsolete/operator variable ${forbidden}`
    );
}
assert.equal(
  await readFile('.env.development.local', 'utf8').catch(() => null),
  null
);
const db = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL,
  process.env.SUPABASE_SERVICE_ROLE_KEY,
  {
    auth: { persistSession: false, autoRefreshToken: false },
  }
);
const roles = [
  [
    'ADMIN',
    'admin',
    'admin123',
    [
      '/api/admin/health',
      '/api/admin/payments',
      '/api/admin/users',
      '/api/admin/assignments/available-users?role=STUDENT',
      '/api/admin/assignments/available-users?role=TUTOR',
      '/api/admin/sessions',
    ],
  ],
  [
    'TUTOR',
    'tutor',
    'tutor123',
    [
      '/api/tutor/dashboard',
      '/api/tutor/sessions',
      '/api/tutor/students',
      '/api/tutor/messages',
      '/api/tutor/payments/annual',
      '/api/tutor/payments/payouts',
      '/api/tutor/payments/history',
    ],
  ],
  [
    'STUDENT',
    'student',
    'student123',
    [
      '/api/student/dashboard',
      '/api/student/sessions',
      '/api/student/profile',
      '/api/student/messages',
      '/api/student/payments/overview',
      '/api/student/assigned-tutors',
    ],
  ],
  [
    'PARENT',
    'parent',
    'parent123',
    [
      '/api/family/linked-student',
      '/api/student/dashboard',
      '/api/student/sessions',
      '/api/student/messages',
      '/api/student/payments/overview',
    ],
  ],
];
const report = { checkedAt: new Date().toISOString(), checks: [] };
for (const [role, account, password, paths] of roles) {
  const client = await request.newContext({ baseURL, ignoreHTTPSErrors: true });
  try {
    const login = await client.post('/api/auth/login', {
      data: { email: `${account}@sikaschool.com`, password },
    });
    assert.equal(login.status(), 200, `${role}: demo login`);
    const me = await (await client.get('/api/auth/me')).json();
    assert.equal(me.role, role);
    for (const path of paths) {
      const response = await client.get(path);
      assert.equal(response.status(), 200, `${role}: ${path}`);
      const data = await response.json();
      assert.equal(data.error, undefined, `${role}: ${path} error response`);
      report.checks.push(`${role} ${path}: 200`);
      if (path === '/api/admin/health')
        assert.deepEqual(data, { app: 'up', database: 'up' });
      if (path === '/api/tutor/payments/annual') {
        const payments = await db
          .from('session_payments')
          .select('tutor_commission_cents')
          .eq('tutor_id', me.id)
          .eq('status', 'PAID');
        assert.equal(payments.error, null);
        assert.equal(
          data.summary.reduce((sum, item) => sum + item.netCents, 0),
          payments.data.reduce(
            (sum, item) => sum + item.tutor_commission_cents,
            0
          )
        );
      }
    }
    if (role !== 'ADMIN') {
      assert.equal((await client.get('/api/admin/health')).status(), 403);
      report.checks.push(`${role} admin health: 403`);
    }
  } finally {
    await client.dispose();
  }
}
await mkdir('artifacts/dev-schema-sync', { recursive: true });
await writeFile(
  'artifacts/dev-schema-sync/local-http-report.json',
  JSON.stringify(report, null, 2)
);
console.log(
  `PASS: local environment configuration and ${report.checks.length} real authenticated HTTP checks (four roles, canonical financial totals)`
);
