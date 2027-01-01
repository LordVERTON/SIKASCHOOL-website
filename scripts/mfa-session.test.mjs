import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import test from 'node:test';
import { loadModule } from './test-module.mjs';

const require = createRequire(import.meta.url);
const { NextRequest } = require('next/server');

const CREDENTIAL_TYPES = {
  SMS_2FA_ENABLED: 'sms_2fa_enabled',
  SMS_2FA_PHONE: 'sms_2fa_phone',
  SMS_2FA_SETUP: 'sms_2fa_setup',
  SMS_2FA_LOGIN: 'sms_2fa_login',
  SMS_2FA_PROOF: 'sms_2fa_proof',
};
const SECRET_ENV = { AUTH_SECRET: 'test-secret-for-hmac-mfa-tests' };

function createChallengeDb() {
  const rows = new Map();
  let rpcError = null;
  const key = (userId, type) => `${userId}:${type}`;
  const matches = (row, filters) =>
    filters.every(([column, value]) => row[column] === value);

  const db = {
    rows,
    setRpcError: error => {
      rpcError = error;
    },
    from(table) {
      assert.equal(table, 'user_security_challenges');
      return {
        select() {
          const filters = [];
          const chain = {
            eq(column, value) {
              filters.push([column, value]);
              return chain;
            },
            maybeSingle: async () => {
              const row = [...rows.values()].find(item =>
                matches(item, filters)
              );
              return {
                data: row ? { ...row } : null,
                error: null,
              };
            },
          };
          return chain;
        },
        upsert: async row => {
          rows.set(key(row.user_id, row.credential_type), { ...row });
          return { error: null };
        },
        update(patch) {
          const filters = [];
          const chain = {
            eq(column, value) {
              filters.push([column, value]);
              return chain;
            },
            then(resolve, reject) {
              try {
                let count = 0;
                for (const [rowKey, row] of rows) {
                  if (!matches(row, filters)) continue;
                  rows.set(rowKey, { ...row, ...patch });
                  count++;
                }
                resolve({ data: null, error: null, count });
              } catch (error) {
                reject(error);
              }
            },
          };
          return chain;
        },
      };
    },
    async rpc(name, args) {
      if (rpcError) return { data: null, error: rpcError };
      if (name === 'issue_sms_mfa_challenge') {
        const rowKey = key(args.p_user_id, args.p_credential_type);
        const existing = rows.get(rowKey);
        const now = Date.now();
        let payload = {};
        if (existing?.credential_value) {
          try {
            payload = JSON.parse(existing.credential_value);
          } catch {
            payload = {};
          }
        }
        const sameWindow =
          typeof payload.windowStartedAt === 'number' &&
          now - payload.windowStartedAt < args.p_window_ms;
        const windowStartedAt = sameWindow ? payload.windowStartedAt : now;
        const sends = sameWindow ? Number(payload.sends || 0) + 1 : 1;
        if (sends > args.p_max_sends) return { data: false, error: null };
        rows.set(rowKey, {
          user_id: args.p_user_id,
          credential_type: args.p_credential_type,
          credential_value: JSON.stringify({
            ...args.p_payload,
            attempts: 0,
            sends,
            windowStartedAt,
          }),
          is_active: true,
          last_used_at: null,
          expires_at: args.p_expires_at,
          updated_at: new Date().toISOString(),
        });
        return { data: true, error: null };
      }
      assert.equal(name, 'verify_and_consume_sms_mfa');
      const row = rows.get(key(args.p_user_id, args.p_credential_type));
      if (!row || row.is_active !== true)
        return { data: 'inactive', error: null };
      if (row.expires_at && Date.parse(row.expires_at) <= Date.now()) {
        row.is_active = false;
        return { data: 'expired', error: null };
      }
      let payload;
      try {
        payload = JSON.parse(row.credential_value || '{}');
      } catch {
        payload = {};
      }
      if (args.p_ticket !== null && payload.ticket !== args.p_ticket) {
        return { data: 'invalid', error: null };
      }
      if (args.p_phone !== null && payload.phone !== args.p_phone) {
        return { data: 'invalid', error: null };
      }
      let attempts = Number(payload.attempts || 0);
      if (attempts >= args.p_max_attempts) {
        row.is_active = false;
        return { data: 'locked', error: null };
      }
      attempts++;
      payload.attempts = attempts;
      if (payload.codeHash && payload.codeHash === args.p_code_hash) {
        row.credential_value = JSON.stringify(payload);
        row.is_active = false;
        row.last_used_at = new Date().toISOString();
        return { data: 'ok', error: null };
      }
      row.credential_value = JSON.stringify(payload);
      row.is_active = attempts < args.p_max_attempts;
      return { data: 'invalid', error: null };
    },
  };
  return db;
}

function smsModule(db, env = SECRET_ENV) {
  return loadModule(
    'lib/sms-2fa.ts',
    {
      '@/lib/constants': { CREDENTIAL_TYPES },
      '@/lib/supabase': { supabaseAdmin: db },
    },
    { process: { env } }
  );
}

test('MFA secret is mandatory and OTPs use cryptographic randomness', async () => {
  const source = readFileSync(
    new URL('../lib/sms-2fa.ts', import.meta.url),
    'utf8'
  );
  assert.doesNotMatch(source, /Math\.random/);
  assert.doesNotMatch(source, /fallback-dev-secret/);

  const db = createChallengeDb();
  const sms = smsModule(db, {});
  await assert.rejects(
    () => sms.createLoginChallenge('user-1', '+33600000000'),
    /Secret de double authentification non configuré/
  );
  assert.equal(db.rows.size, 0);

  const configured = smsModule(db);
  const codes = Array.from({ length: 50 }, () => configured.generateOtpCode());
  for (const code of codes) assert.match(code, /^\d{6}$/);
  assert.ok(new Set(codes).size > 10);
});

test('SMS login challenges are single-use, expire and reject replay', async () => {
  const db = createChallengeDb();
  const sms = smsModule(db);

  const challenge = await sms.createLoginChallenge('user-1', '+33600000000');
  assert.equal(challenge.ok, true);
  assert.equal(
    await sms.verifyLoginChallenge(
      'user-1',
      challenge.ticket,
      challenge.code === '000000' ? '000001' : '000000'
    ),
    false
  );
  assert.equal(
    await sms.verifyLoginChallenge('user-1', challenge.ticket, challenge.code),
    true
  );
  assert.equal(
    await sms.verifyLoginChallenge('user-1', challenge.ticket, challenge.code),
    false
  );

  const expired = await sms.createLoginChallenge('user-2', '+33600000000');
  db.rows.get('user-2:sms_2fa_login').expires_at = new Date(
    Date.now() - 1000
  ).toISOString();
  assert.equal(
    await sms.verifyLoginChallenge('user-2', expired.ticket, expired.code),
    false
  );
  assert.equal(db.rows.get('user-2:sms_2fa_login').is_active, false);
});

test('SMS challenge verification is atomic under concurrent requests', async () => {
  const db = createChallengeDb();
  const sms = smsModule(db);
  const challenge = await sms.createLoginChallenge('user-1', '+33600000000');

  const results = await Promise.all([
    sms.verifyLoginChallenge('user-1', challenge.ticket, challenge.code),
    sms.verifyLoginChallenge('user-1', challenge.ticket, challenge.code),
  ]);
  assert.deepEqual(results.sort(), [false, true]);
});

test('SMS challenges lock after five failed attempts', async () => {
  const db = createChallengeDb();
  const sms = smsModule(db);
  const challenge = await sms.createLoginChallenge('user-1', '+33600000000');
  const wrong = challenge.code === '000000' ? '000001' : '000000';

  for (let attempt = 0; attempt < 5; attempt++) {
    assert.equal(
      await sms.verifyLoginChallenge('user-1', challenge.ticket, wrong),
      false
    );
  }
  assert.equal(db.rows.get('user-1:sms_2fa_login').is_active, false);
  assert.equal(
    await sms.verifyLoginChallenge('user-1', challenge.ticket, challenge.code),
    false
  );
});

test('SMS sends are limited to five per hour', async () => {
  const db = createChallengeDb();
  const sms = smsModule(db);
  for (let send = 0; send < 5; send++) {
    const challenge = await sms.createLoginChallenge('user-1', '+33600000000');
    assert.equal(challenge.ok, true);
  }
  const blocked = await sms.createLoginChallenge('user-1', '+33600000000');
  assert.equal(blocked.ok, false);
  assert.equal(blocked.reason, 'too_many_requests');

  const concurrent = await Promise.all(
    Array.from({ length: 10 }, () =>
      sms.createLoginChallenge('user-2', '+33600000000')
    )
  );
  assert.equal(concurrent.filter(result => result.ok).length, 5);
  assert.equal(
    JSON.parse(db.rows.get('user-2:sms_2fa_login').credential_value).sends,
    5
  );
});

test('Setup codes are bound to the verified phone and consumed once', async () => {
  const db = createChallengeDb();
  const sms = smsModule(db);
  const setup = await sms.createSetupCode('user-1', '+33612345678');
  assert.equal(setup.ok, true);
  assert.equal(
    await sms.verifySetupCode('user-1', '+33699999999', setup.code),
    false
  );
  assert.equal(
    await sms.verifySetupCode('user-1', '+33612345678', setup.code),
    true
  );
  assert.equal(
    await sms.verifySetupCode('user-1', '+33612345678', setup.code),
    false
  );
});

test('Login proofs are short-lived, single-use and fail closed', async () => {
  const db = createChallengeDb();
  const sms = smsModule(db);
  const proof = await sms.createLoginProof('user-1');
  assert.ok(proof.length >= 32);
  const results = await Promise.all([
    sms.consumeLoginProof('user-1', proof),
    sms.consumeLoginProof('user-1', proof),
  ]);
  assert.deepEqual(results.sort(), [false, true]);

  const expiredProof = await sms.createLoginProof('user-2');
  db.rows.get('user-2:sms_2fa_proof').expires_at = new Date(
    Date.now() - 1000
  ).toISOString();
  assert.equal(await sms.consumeLoginProof('user-2', expiredProof), false);
  assert.equal(await sms.consumeLoginProof('user-2', 'x'.repeat(40)), false);

  db.setRpcError({ message: 'rpc unavailable' });
  await assert.rejects(
    () => sms.consumeLoginProof('user-3', 'y'.repeat(40)),
    error => String(error?.message || error).includes('rpc unavailable')
  );
});

test('Changing the factor invalidates pending login codes, proofs and setup codes', async () => {
  const db = createChallengeDb();
  const sms = smsModule(db);
  const challenge = await sms.createLoginChallenge('user-1', '+33600000000');
  const proof = await sms.createLoginProof('user-1');
  const setup = await sms.createSetupCode('user-1', '+33612345678');
  assert.equal(challenge.ok, true);
  assert.equal(setup.ok, true);

  await sms.setSms2faEnabled('user-1', true);
  assert.equal(
    await sms.verifyLoginChallenge('user-1', challenge.ticket, challenge.code),
    false
  );
  assert.equal(await sms.consumeLoginProof('user-1', proof), false);
  assert.equal(
    await sms.verifySetupCode('user-1', '+33612345678', setup.code),
    false
  );
});

test('Recent MFA proof is bounded in time', () => {
  const db = createChallengeDb();
  const sms = smsModule(db);
  const now = 10_000_000;
  assert.equal(sms.hasRecentMfa({ mfaAt: now - 60_000 }, now), true);
  assert.equal(sms.hasRecentMfa({ mfaAt: now - 11 * 60_000 }, now), false);
  assert.equal(sms.hasRecentMfa({}, now), false);
});

function authSetup({
  mfaEnabled = false,
  consumeResult = true,
  enabledError = null,
  profileError = null,
} = {}) {
  let config;
  const consumed = [];
  const auth = loadModule('auth.ts', {
    'next-auth': {
      __esModule: true,
      default: value => {
        config = value;
        return {
          handlers: {},
          auth: async () => ({}),
          signIn: async () => {},
          signOut: async () => {},
        };
      },
    },
    'next-auth/providers/credentials': {
      __esModule: true,
      default: value => value,
    },
    '@supabase/supabase-js': {
      createClient: () => ({
        auth: {
          signInWithPassword: async () => ({
            data: { user: { id: 'user-1', email: 'user@example.test' } },
            error: null,
          }),
        },
      }),
    },
    '@/lib/supabase': {
      supabaseAdmin: {
        from: () => ({
          select: () => ({
            eq: () => ({
              single: async () => ({
                data: profileError
                  ? null
                  : {
                      id: 'user-1',
                      first_name: 'Test',
                      last_name: 'User',
                      role: 'TUTOR',
                      is_active: true,
                      session_version: 4,
                    },
                error: profileError,
              }),
            }),
          }),
        }),
      },
    },
    '@/lib/sms-2fa': {
      isSms2faEnabled: async () => {
        if (enabledError) throw enabledError;
        return mfaEnabled;
      },
      consumeLoginProof: async (userId, proof) => {
        consumed.push([userId, proof]);
        return typeof consumeResult === 'function'
          ? consumeResult(proof)
          : consumeResult;
      },
    },
    '@/lib/constants': {
      PUBLIC_ROUTES: [],
      PROTECTED_ROUTES: {},
      ROLE_REDIRECTS: {},
    },
  });
  return { auth, config, consumed };
}

test('Auth.js direct credentials callback refuses sessions when MFA is enabled', async () => {
  const { config, consumed } = authSetup({ mfaEnabled: true });
  const result = await config.providers[0].authorize({
    email: 'user@example.test',
    password: 'example-password',
  });
  assert.equal(result, null);
  assert.equal(consumed.length, 0);
});

test('Auth.js requires a valid single-use proof and records MFA assurance', async () => {
  let uses = 0;
  const { config, consumed } = authSetup({
    mfaEnabled: true,
    consumeResult: proof => {
      assert.equal(proof, 'valid-proof');
      uses++;
      return uses === 1;
    },
  });
  const first = await config.providers[0].authorize({
    email: 'user@example.test',
    password: 'example-password',
    mfaProof: 'valid-proof',
  });
  assert.equal(typeof first.mfaAt, 'number');
  const token = config.callbacks.jwt({ token: {}, user: first });
  assert.equal(token.mfaAt, first.mfaAt);
  const session = config.callbacks.session({
    session: { user: {} },
    token,
  });
  assert.equal(session.user.mfaAt, first.mfaAt);

  const replayed = await config.providers[0].authorize({
    email: 'user@example.test',
    password: 'example-password',
    mfaProof: 'valid-proof',
  });
  assert.equal(replayed, null);
  assert.equal(consumed.length, 2);
});

test('Auth.js allows password-only sessions only when MFA is disabled', async () => {
  const { config, consumed } = authSetup({ mfaEnabled: false });
  const user = await config.providers[0].authorize({
    email: 'user@example.test',
    password: 'example-password',
  });
  assert.ok(user);
  assert.equal(user.mfaAt, undefined);
  assert.equal(consumed.length, 0);
  const token = config.callbacks.jwt({ token: {}, user });
  assert.equal(token.mfaAt, undefined);
});

test('Auth.js fails closed when the MFA state cannot be read', async () => {
  const { config } = authSetup({
    mfaEnabled: true,
    enabledError: new Error('security table unavailable'),
  });
  await assert.rejects(
    () =>
      config.providers[0].authorize({
        email: 'user@example.test',
        password: 'example-password',
        mfaProof: 'valid-proof',
      }),
    /security table unavailable/
  );
});

function loginSetup({
  mfaEnabled = true,
  challenge = { ok: true, ticket: 'ticket-1', code: '123456' },
  verifyResult = true,
  proof = 'proof-token',
  signInResult = undefined,
} = {}) {
  const calls = {
    send: [],
    verify: [],
    proof: 0,
    challenge: 0,
    signIn: [],
  };
  const user = { id: 'user-1', email: 'user@example.test' };
  const route = loadModule('app/api/auth/login/route.ts', {
    'next-auth': { AuthError: class AuthError extends Error {} },
    '@supabase/supabase-js': {
      createClient: () => ({
        auth: {
          signInWithPassword: async () => ({
            data: { user },
            error: null,
          }),
        },
      }),
    },
    '@/auth': {
      signIn: async (_provider, options) => {
        calls.signIn.push(options);
        return signInResult;
      },
    },
    '@/lib/supabase': {
      supabaseAdmin: {
        from: () => ({
          select: () => ({
            eq: () => ({
              maybeSingle: async () => ({
                data: {
                  first_name: 'Test',
                  last_name: 'User',
                  role: 'TUTOR',
                  is_active: true,
                },
                error: null,
              }),
            }),
          }),
        }),
      },
    },
    '@/lib/sms-2fa': {
      isSms2faEnabled: async () => mfaEnabled,
      isTwilioConfigured: () => true,
      getSms2faPhone: async () => '+33600000000',
      maskPhone: phone => phone,
      createLoginChallenge: async () => {
        calls.challenge++;
        return challenge;
      },
      sendTwilioSms: async (to, body) => {
        calls.send.push([to, body]);
        return { ok: true };
      },
      verifyLoginChallenge: async (...args) => {
        calls.verify.push(args);
        return verifyResult;
      },
      createLoginProof: async () => {
        calls.proof++;
        return proof;
      },
    },
  });
  const post = payload =>
    route.POST(
      new NextRequest('https://sikaschool.example/api/auth/login', {
        method: 'POST',
        body: JSON.stringify({
          email: user.email,
          password: 'example-password',
          ...payload,
        }),
      })
    );
  return { calls, post };
}

test('Custom login sends a code and creates no session until OTP validation', async () => {
  const api = loginSetup();
  const send = await api.post({});
  assert.equal(send.status, 202);
  const sendBody = await send.json();
  assert.equal(sendBody.requiresTwoFactor, true);
  assert.equal(sendBody.twoFactorTicket, 'ticket-1');
  assert.equal(api.calls.send.length, 1);
  assert.equal(api.calls.signIn.length, 0);

  const wrong = loginSetup({ verifyResult: false });
  const rejected = await wrong.post({
    twoFactorTicket: 'ticket-1',
    twoFactorCode: '000000',
  });
  assert.equal(rejected.status, 401);
  assert.equal(wrong.calls.verify.length, 1);
  assert.equal(wrong.calls.proof, 0);
  assert.equal(wrong.calls.signIn.length, 0);
});

test('Custom login creates the session only with a valid OTP and proof', async () => {
  const api = loginSetup();
  const response = await api.post({
    twoFactorTicket: 'ticket-1',
    twoFactorCode: '123456',
  });
  assert.equal(response.status, 200);
  assert.equal(api.calls.verify.length, 1);
  assert.equal(api.calls.proof, 1);
  assert.equal(api.calls.signIn.length, 1);
  assert.equal(api.calls.signIn[0].mfaProof, 'proof-token');
  assert.equal(api.calls.signIn[0].email, 'user@example.test');
  assert.equal(api.calls.signIn[0].password, 'example-password');
});

test('Custom login returns 429 when SMS sending is rate-limited', async () => {
  const api = loginSetup({
    challenge: { ok: false, reason: 'too_many_requests' },
  });
  const response = await api.post({});
  assert.equal(response.status, 429);
  assert.equal(api.calls.send.length, 0);
  assert.equal(api.calls.signIn.length, 0);
});

function profile2faSetup(routePath, options = {}) {
  const events = [];
  const mfaAt = 'mfaAt' in options ? options.mfaAt : Date.now();
  const user = {
    id: 'user-1',
    email: 'user@example.test',
    name: 'Test User',
    role: 'STUDENT',
    ...(mfaAt === undefined ? {} : { mfaAt }),
  };
  const isStudent = routePath.includes('/student/');
  const accessMock = isStudent
    ? { '@/lib/student-access': { canAccessStudentFeatures: () => true } }
    : { '@/lib/admin-permissions': { canAccessTutorFeatures: () => true } };
  const route = loadModule(routePath, {
    '@/lib/auth': { getUserSession: async () => user },
    '@/lib/api-access': { originGuard: () => null },
    '@/lib/user-management': {
      revokeUserSessions: async id => {
        events.push(['revoke', id]);
        return 1;
      },
    },
    '@/lib/sms-2fa': {
      clearSetupCode: async () => {
        events.push(['clear']);
      },
      createSetupCode: async () => {
        events.push(['create']);
        return options.setupResult ?? { ok: true, code: '123456' };
      },
      getSms2faPhone: async () => options.phone ?? '+33612345678',
      hasRecentMfa: candidate =>
        typeof candidate.mfaAt === 'number' &&
        Date.now() - candidate.mfaAt >= 0 &&
        Date.now() - candidate.mfaAt <= 10 * 60 * 1000,
      isSms2faEnabled: async () => options.enabled ?? true,
      isTwilioConfigured: () => true,
      maskPhone: phone => phone,
      normalizePhone: phone => phone,
      saveSms2faPhone: async (id, phone) => {
        events.push(['save', id, phone]);
      },
      sendTwilioSms: async () => {
        events.push(['sms']);
        return { ok: true };
      },
      setSms2faEnabled: async (id, enabled) => {
        events.push(['set', id, enabled]);
      },
      verifySetupCode: async () => {
        events.push(['verify']);
        return options.verifyResult ?? true;
      },
    },
    ...accessMock,
  });
  const post = body =>
    route.POST(
      new Request('https://sikaschool.example/api/profile/2fa', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      })
    );
  return { events, post };
}

for (const routePath of [
  'app/api/student/profile/2fa/route.ts',
  'app/api/tutor/profile/2fa/route.ts',
]) {
  test(`${routePath}: disabling or replacing the factor requires recent MFA`, async () => {
    const missing = profile2faSetup(routePath, {
      enabled: true,
      mfaAt: undefined,
    });
    const missingResponse = await missing.post({ action: 'disable' });
    assert.equal(missingResponse.status, 403);
    assert.equal(missing.events.length, 0);

    const stale = profile2faSetup(routePath, {
      enabled: true,
      mfaAt: Date.now() - 11 * 60 * 1000,
    });
    const staleResponse = await stale.post({ action: 'disable' });
    assert.equal(staleResponse.status, 403);
    assert.equal(stale.events.length, 0);

    const replace = profile2faSetup(routePath, {
      enabled: true,
      mfaAt: undefined,
    });
    const replaceResponse = await replace.post({
      action: 'verify_setup_code',
      phone: '+33612345678',
      code: '123456',
    });
    assert.equal(replaceResponse.status, 403);
    assert.equal(replace.events.length, 0);

    const recent = profile2faSetup(routePath, {
      enabled: true,
      mfaAt: Date.now() - 60_000,
    });
    const disabled = await recent.post({ action: 'disable' });
    assert.equal(disabled.status, 200);
    assert.deepEqual(recent.events, [['set', 'user-1', false]]);
  });

  test(`${routePath}: enabling the factor revokes password-only sessions`, async () => {
    const api = profile2faSetup(routePath, {
      enabled: false,
      mfaAt: undefined,
      verifyResult: true,
    });
    const response = await api.post({
      action: 'verify_setup_code',
      phone: '+33612345678',
      code: '123456',
    });
    assert.equal(response.status, 200);
    const body = await response.json();
    assert.equal(body.reloginRequired, true);
    assert.equal(api.events[0][0], 'verify');
    const revokeIndex = api.events.findIndex(([name]) => name === 'revoke');
    const saveIndex = api.events.findIndex(([name]) => name === 'save');
    const enableIndex = api.events.findIndex(([name]) => name === 'set');
    assert.ok(revokeIndex >= 0);
    assert.ok(revokeIndex < saveIndex);
    assert.ok(revokeIndex < enableIndex);
    assert.ok(
      api.events.some(event => event[0] === 'set' && event[2] === true)
    );
    assert.ok(api.events.some(event => event[0] === 'clear'));
  });

  test(`${routePath}: setup resend limit returns 429`, async () => {
    const api = profile2faSetup(routePath, {
      enabled: false,
      mfaAt: undefined,
      setupResult: { ok: false },
    });
    const response = await api.post({
      action: 'send_setup_code',
      phone: '+33612345678',
    });
    assert.equal(response.status, 429);
    assert.deepEqual(api.events, [['create']]);
  });
}

test('Browser sign-in does not open a direct Supabase password session', () => {
  const source = readFileSync(
    new URL('../components/Auth/SimpleSignin.tsx', import.meta.url),
    'utf8'
  );
  assert.doesNotMatch(source, /signInWithPassword/);
  assert.doesNotMatch(source, /supabaseBrowser/);
});

test('Migration consumes MFA challenges atomically and locks failed attempts', () => {
  const sql = readFileSync(
    new URL(
      '../supabase/migrations/20270101230000_harden_sms_mfa_consumption.sql',
      import.meta.url
    ),
    'utf8'
  );
  assert.match(sql, /FOR UPDATE;/);
  assert.match(sql, /is_active = false/);
  assert.match(sql, /attempts >= max_attempts/);
  assert.match(sql, /payload->>'codeHash' = p_code_hash/);
  assert.match(sql, /sends > max_sends/);
  assert.match(sql, /exception when unique_violation/i);
  assert.match(sql, /PERFORM public\.revoke_user_sessions\(account\.user_id\)/);
  assert.match(
    sql,
    /REVOKE ALL ON FUNCTION public\.issue_sms_mfa_challenge\([^)]*\) FROM PUBLIC, anon, authenticated;/
  );
  assert.match(
    sql,
    /GRANT EXECUTE ON FUNCTION public\.issue_sms_mfa_challenge\([^)]*\) TO service_role;/
  );
  assert.match(
    sql,
    /REVOKE ALL ON FUNCTION public\.verify_and_consume_sms_mfa\([^)]*\) FROM PUBLIC, anon, authenticated;/
  );
  assert.match(
    sql,
    /GRANT EXECUTE ON FUNCTION public\.verify_and_consume_sms_mfa\([^)]*\) TO service_role;/
  );
});

test('Direct Supabase data access closure migration revokes browser roles', () => {
  const sql = readFileSync(
    new URL(
      '../supabase/migrations/20270101240000_close_direct_supabase_data_access.sql',
      import.meta.url
    ),
    'utf8'
  );
  assert.match(
    sql,
    /REVOKE ALL ON ALL TABLES IN SCHEMA public FROM authenticated/
  );
  assert.match(
    sql,
    /REVOKE ALL ON ALL SEQUENCES IN SCHEMA public FROM authenticated/
  );
  assert.match(
    sql,
    /REVOKE EXECUTE ON ALL FUNCTIONS IN SCHEMA public FROM PUBLIC, anon, authenticated/
  );
  assert.match(
    sql,
    /GRANT EXECUTE ON ALL FUNCTIONS IN SCHEMA public TO service_role/
  );
  assert.match(
    sql,
    /REVOKE ALL ON SCHEMA public FROM PUBLIC, anon, authenticated/
  );
  assert.match(sql, /GRANT USAGE ON SCHEMA public TO anon, service_role/);
  assert.match(
    sql,
    /ALTER DEFAULT PRIVILEGES IN SCHEMA public\s+REVOKE ALL ON TABLES FROM anon, authenticated/
  );
});

test('Global PUBLIC function execute default is revoked for postgres', () => {
  const sql = readFileSync(
    new URL(
      '../supabase/migrations/20270101250000_revoke_public_function_execute_default.sql',
      import.meta.url
    ),
    'utf8'
  );
  assert.match(
    sql,
    /ALTER DEFAULT PRIVILEGES FOR ROLE postgres\s+REVOKE EXECUTE ON FUNCTIONS FROM PUBLIC/
  );
  assert.match(
    sql,
    /ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA public\s+GRANT EXECUTE ON FUNCTIONS TO service_role/
  );
});
