/* eslint-disable no-console -- Local integration test report */
// Dedicated disposable PostgreSQL 17 container for TECH-015 migrations.
// No host port, no existing volume, no production or client data.
import assert from 'node:assert/strict';
import { execFile, spawn } from 'node:child_process';
import { promisify } from 'node:util';
import { readFile, readdir } from 'node:fs/promises';
import { randomUUID } from 'node:crypto';

const exec = promisify(execFile);
const container = `sikaschool-mfa-test-${randomUUID()}`;
const password = randomUUID();
const id = n => `11000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const literal = value => `'${String(value).replaceAll("'", "''")}'`;
const migration = path =>
  readFile(new URL(`../supabase/migrations/${path}`, import.meta.url), 'utf8');

// This unrelated pending Stripe migration has a syntax error in the working
// tree. Exclude it here instead of modifying another agent's file; the MFA
// migrations do not depend on it.
const excludedMigrations = new Set([
  '20270101220000_stripe_refunds_and_billing_projection.sql',
]);

function sql(query) {
  return new Promise((resolve, reject) => {
    const child = spawn(
      'docker',
      [
        'exec',
        '-i',
        container,
        'psql',
        '-X',
        '-U',
        'postgres',
        '-v',
        'ON_ERROR_STOP=1',
        '-tA',
        '-q',
      ],
      { windowsHide: true }
    );
    let stdout = '';
    let stderr = '';
    child.stdout.on('data', data => {
      stdout += data;
    });
    child.stderr.on('data', data => {
      stderr += data;
    });
    child.on('error', reject);
    child.on('close', code =>
      code === 0 ? resolve(stdout.trim()) : reject(new Error(stderr))
    );
    child.stdin.on('error', () => {});
    child.stdin.end(query);
  });
}

const setChallenge = (user, type, payload, expires) =>
  sql(`INSERT INTO public.user_security_challenges(
      user_id, credential_type, credential_value, is_active, expires_at
    ) VALUES (
      '${user}', ${literal(type)}, ${literal(JSON.stringify(payload))}, true,
      ${expires ?? "now() + interval '10 minutes'"}
    )
    ON CONFLICT (user_id, credential_type) DO UPDATE SET
      credential_value = EXCLUDED.credential_value,
      is_active = true, expires_at = EXCLUDED.expires_at, updated_at = now();`);
const verifySms = (user, type, codeHash, ticket = null, phone = null) =>
  `SET ROLE service_role; SELECT public.verify_and_consume_sms_mfa(
    '${user}', ${literal(type)},
    ${ticket === null ? 'NULL' : literal(ticket)},
    ${phone === null ? 'NULL' : literal(phone)},
    ${literal(codeHash)}, 5
  );`;
const issueSms = (user, type, payload) =>
  `SET ROLE service_role; SELECT public.issue_sms_mfa_challenge(
    '${user}', ${literal(type)}, ${literal(JSON.stringify(payload))}::jsonb,
    now() + interval '10 minutes', 3600000, 5
  );`;

let started = false;
try {
  await exec(
    'docker',
    [
      'run',
      '--detach',
      '--name',
      container,
      '--label',
      'sikaschool.test=mfa-migration',
      '--network',
      'none',
      '--tmpfs',
      '/var/lib/postgresql/data',
      '-e',
      `POSTGRES_PASSWORD=${password}`,
      'postgres:17',
    ],
    { windowsHide: true, timeout: 240000 }
  );
  started = true;
  for (let attempt = 0; ; attempt++) {
    try {
      await exec(
        'docker',
        ['exec', container, 'pg_isready', '-h', '127.0.0.1', '-U', 'postgres'],
        { windowsHide: true }
      );
      break;
    } catch (error) {
      if (attempt === 30) throw error;
      await new Promise(resolve => setTimeout(resolve, 500));
    }
  }
  await sql(`
    CREATE ROLE anon NOLOGIN;
    CREATE ROLE authenticated NOLOGIN;
    CREATE ROLE service_role NOLOGIN BYPASSRLS;
    CREATE SCHEMA auth;
    GRANT USAGE ON SCHEMA public, auth TO anon, authenticated, service_role;
    ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT ALL ON TABLES TO service_role;
    ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT SELECT ON TABLES TO anon, authenticated;
    CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS $$ SELECT nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
    CREATE TABLE auth.users (
      instance_id uuid, id uuid PRIMARY KEY, aud text, role text, email text, encrypted_password text,
      email_confirmed_at timestamptz, confirmation_token text, recovery_token text, email_change_token_new text,
      email_change text, email_change_token_current text, reauthentication_token text,
      raw_app_meta_data jsonb DEFAULT '{}', raw_user_meta_data jsonb DEFAULT '{}',
      is_super_admin boolean, created_at timestamptz DEFAULT now(), updated_at timestamptz DEFAULT now(),
      is_sso_user boolean, is_anonymous boolean, phone text, banned_until timestamptz
    );
    CREATE TABLE auth.identities (
      id uuid PRIMARY KEY, provider_id text, user_id uuid REFERENCES auth.users(id), identity_data jsonb,
      provider text, last_sign_in_at timestamptz, created_at timestamptz, updated_at timestamptz,
      UNIQUE(provider_id, provider)
    );
    CREATE TABLE auth.sessions (
      id uuid PRIMARY KEY, user_id uuid REFERENCES auth.users(id) ON DELETE CASCADE,
      created_at timestamptz DEFAULT now()
    );
    CREATE PUBLICATION supabase_realtime;
  `);
  const files = (
    await readdir(new URL('../supabase/migrations/', import.meta.url))
  )
    .filter(file => /^\d{14}_.*\.sql$/.test(file))
    .filter(file => !excludedMigrations.has(file))
    .sort();
  for (const file of files) await sql(await migration(file));
  console.log(
    `PASS: ${files.length} migrations replayed in isolated PostgreSQL 17 (unrelated pending Stripe migration excluded)`
  );

  const mfaEnabledUser = id(1);
  const replayUser = id(2);
  const concurrencyUser = id(3);
  const issueUser = id(4);
  for (const userId of [
    mfaEnabledUser,
    replayUser,
    concurrencyUser,
    issueUser,
  ]) {
    await sql(
      `INSERT INTO auth.users(id, email) VALUES('${userId}', '${userId}@example.invalid');`
    );
  }

  await sql(`INSERT INTO auth.sessions(id, user_id) VALUES('${id(90)}', '${mfaEnabledUser}');
    INSERT INTO public.user_security_challenges(user_id, credential_type, credential_value, is_active)
      VALUES('${mfaEnabledUser}', 'sms_2fa_enabled', 'true', true);`);
  assert.equal(
    await sql(
      `SELECT session_version FROM public.profiles WHERE id = '${mfaEnabledUser}'`
    ),
    '0'
  );
  await sql(await migration('20270101230000_harden_sms_mfa_consumption.sql'));
  assert.equal(
    await sql(
      `SELECT session_version FROM public.profiles WHERE id = '${mfaEnabledUser}'`
    ),
    '1'
  );
  assert.equal(
    await sql(
      `SELECT count(*) FROM auth.sessions WHERE user_id = '${mfaEnabledUser}'`
    ),
    '0'
  );
  console.log(
    'PASS: MFA migration revokes pre-existing sessions of accounts that already enabled SMS 2FA'
  );

  await setChallenge(replayUser, 'sms_2fa_login', {
    ticket: 'ticket-1',
    codeHash: 'hash-ok',
    attempts: 0,
  });
  assert.equal(
    await sql(
      verifySms(replayUser, 'sms_2fa_login', 'hash-bad', 'wrong-ticket')
    ),
    'invalid'
  );
  assert.equal(
    await sql(verifySms(replayUser, 'sms_2fa_login', 'hash-bad', 'ticket-1')),
    'invalid'
  );
  assert.equal(
    await sql(
      `SELECT credential_value::jsonb->>'attempts' FROM public.user_security_challenges
       WHERE user_id = '${replayUser}' AND credential_type = 'sms_2fa_login'`
    ),
    '1'
  );
  assert.equal(
    await sql(verifySms(replayUser, 'sms_2fa_login', 'hash-ok', 'ticket-1')),
    'ok'
  );
  assert.equal(
    await sql(verifySms(replayUser, 'sms_2fa_login', 'hash-ok', 'ticket-1')),
    'inactive'
  );

  await setChallenge(replayUser, 'sms_2fa_proof', {
    codeHash: 'hash-proof',
    attempts: 0,
  });
  assert.equal(
    await sql(verifySms(replayUser, 'sms_2fa_proof', 'hash-proof')),
    'ok'
  );
  assert.equal(
    await sql(verifySms(replayUser, 'sms_2fa_proof', 'hash-proof')),
    'inactive'
  );

  await setChallenge(replayUser, 'sms_2fa_setup', {
    phone: '+33612345678',
    codeHash: 'hash-setup',
    attempts: 0,
  });
  assert.equal(
    await sql(
      verifySms(replayUser, 'sms_2fa_setup', 'hash-setup', null, '+33699999999')
    ),
    'invalid'
  );
  assert.equal(
    await sql(
      verifySms(replayUser, 'sms_2fa_setup', 'hash-setup', null, '+33612345678')
    ),
    'ok'
  );

  await setChallenge(
    replayUser,
    'sms_2fa_login',
    {
      ticket: 'expired-ticket',
      codeHash: 'hash-ok',
      attempts: 0,
    },
    "now() - interval '1 minute'"
  );
  assert.equal(
    await sql(
      verifySms(replayUser, 'sms_2fa_login', 'hash-ok', 'expired-ticket')
    ),
    'expired'
  );

  await setChallenge(replayUser, 'sms_2fa_login', {
    ticket: 'locked-ticket',
    codeHash: 'hash-ok',
    attempts: 5,
  });
  assert.equal(
    await sql(
      verifySms(replayUser, 'sms_2fa_login', 'hash-ok', 'locked-ticket')
    ),
    'locked'
  );

  await setChallenge(replayUser, 'sms_2fa_login', {
    ticket: 'attempt-ticket',
    codeHash: 'hash-ok',
    attempts: 0,
  });
  for (let attempt = 0; attempt < 5; attempt++) {
    assert.equal(
      await sql(
        verifySms(
          replayUser,
          'sms_2fa_login',
          `wrong-${attempt}`,
          'attempt-ticket'
        )
      ),
      'invalid'
    );
  }
  assert.equal(
    await sql(
      `SELECT credential_value::jsonb->>'attempts' || ':' || is_active::text
       FROM public.user_security_challenges
       WHERE user_id = '${replayUser}' AND credential_type = 'sms_2fa_login'`
    ),
    '5:false'
  );
  assert.equal(
    await sql(
      verifySms(replayUser, 'sms_2fa_login', 'hash-ok', 'attempt-ticket')
    ),
    'inactive'
  );
  console.log(
    'PASS: replay, expiry, ticket/phone binding and five-attempt lock are enforced by the SQL function'
  );

  await setChallenge(concurrencyUser, 'sms_2fa_proof', {
    codeHash: 'hash-concurrent',
    attempts: 0,
  });
  const concurrentVerify = await Promise.allSettled([
    sql(verifySms(concurrencyUser, 'sms_2fa_proof', 'hash-concurrent')),
    sql(verifySms(concurrencyUser, 'sms_2fa_proof', 'hash-concurrent')),
  ]);
  assert.deepEqual(concurrentVerify.map(result => result.value).sort(), [
    'inactive',
    'ok',
  ]);
  const concurrentIssue = await Promise.allSettled(
    Array.from({ length: 10 }, () =>
      sql(
        issueSms(issueUser, 'sms_2fa_login', {
          ticket: 'issued',
          codeHash: 'hash-issued',
        })
      )
    )
  );
  assert.equal(
    concurrentIssue.filter(result => result.value === 't').length,
    5
  );
  assert.equal(
    await sql(
      `SELECT credential_value::jsonb->>'sends' FROM public.user_security_challenges
       WHERE user_id = '${issueUser}' AND credential_type = 'sms_2fa_login'`
    ),
    '5'
  );
  console.log(
    'PASS: concurrent verification consumes once and concurrent sends stop at five'
  );

  for (const fn of [
    'issue_sms_mfa_challenge(uuid,text,jsonb,timestamptz,integer,integer)',
    'verify_and_consume_sms_mfa(uuid,text,text,text,text,integer)',
  ]) {
    for (const role of ['anon', 'authenticated']) {
      assert.equal(
        await sql(
          `SELECT has_function_privilege('${role}', 'public.${fn}', 'execute')`
        ),
        'f'
      );
    }
    assert.equal(
      await sql(
        `SELECT has_function_privilege('service_role', 'public.${fn}', 'execute')`
      ),
      't'
    );
  }
  assert.equal(
    await sql(
      `SELECT has_schema_privilege('authenticated', 'public', 'USAGE')`
    ),
    'f'
  );
  assert.equal(
    await sql(`SELECT has_schema_privilege('anon', 'public', 'USAGE')`),
    't'
  );
  assert.equal(
    await sql(`SELECT has_table_privilege('anon', 'public.faqs', 'SELECT')`),
    'f'
  );
  assert.equal(
    await sql(`SELECT count(*) FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
      WHERE n.nspname = 'public' AND c.relkind IN ('r','p','v','m','f')
        AND (has_table_privilege('authenticated', c.oid, 'SELECT')
          OR has_table_privilege('authenticated', c.oid, 'INSERT')
          OR has_table_privilege('authenticated', c.oid, 'UPDATE')
          OR has_table_privilege('authenticated', c.oid, 'DELETE'))`),
    '0'
  );
  assert.equal(
    await sql(`SELECT count(*) FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
      WHERE n.nspname = 'public'
        AND (has_function_privilege('authenticated', p.oid, 'EXECUTE')
          OR has_function_privilege('anon', p.oid, 'EXECUTE'))`),
    '0'
  );
  for (const table of ['profiles', 'user_security_challenges', 'messages']) {
    await assert.rejects(
      sql(`SET ROLE authenticated; SELECT count(*) FROM public.${table};`),
      /permission denied/
    );
  }
  await assert.rejects(
    sql(
      `SET ROLE authenticated; SELECT public.verify_and_consume_sms_mfa('${replayUser}', 'sms_2fa_proof', NULL, NULL, 'x', 5);`
    ),
    /permission denied/
  );
  await sql(`CREATE TABLE public.direct_access_default_probe(id integer);`);
  assert.equal(
    await sql(`SELECT has_table_privilege('authenticated', 'public.direct_access_default_probe', 'SELECT')
      OR has_table_privilege('anon', 'public.direct_access_default_probe', 'SELECT')`),
    'f'
  );
  assert.equal(
    await sql(
      `SELECT has_table_privilege('service_role', 'public.direct_access_default_probe', 'SELECT')`
    ),
    't'
  );
  await sql(`DROP TABLE public.direct_access_default_probe;`);
  await sql(
    `CREATE FUNCTION public.direct_access_default_function_probe() RETURNS integer LANGUAGE sql AS 'SELECT 1';`
  );
  assert.equal(
    await sql(`SELECT has_function_privilege('anon', 'public.direct_access_default_function_probe()', 'EXECUTE')
      OR has_function_privilege('authenticated', 'public.direct_access_default_function_probe()', 'EXECUTE')`),
    'f'
  );
  assert.equal(
    await sql(
      `SELECT has_function_privilege('service_role', 'public.direct_access_default_function_probe()', 'EXECUTE')`
    ),
    't'
  );
  await sql(`DROP FUNCTION public.direct_access_default_function_probe();`);
  console.log(
    'PASS: direct Supabase authenticated sessions cannot read app data, call public functions or regain access through future defaults'
  );
} finally {
  if (started) {
    await exec('docker', ['rm', '--force', container], { windowsHide: true });
  }
}
