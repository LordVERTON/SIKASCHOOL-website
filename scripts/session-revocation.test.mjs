import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { loadModule } from './test-module.mjs';

const origin = 'https://sikaschool.example';

function sessionApi(options = {}) {
  const sessionVersion =
    'sessionVersion' in options ? options.sessionVersion : 3;
  const profileSessionVersion =
    'profileSessionVersion' in options ? options.profileSessionVersion : 3;
  const isActive = 'isActive' in options ? options.isActive : true;
  const role = options.role ?? 'TUTOR';
  const persistedRole = options.persistedRole ?? role;
  const selects = [];
  const api = loadModule('lib/auth.ts', {
    '@/auth': {
      auth: async () => ({
        user: {
          id: 'user-id',
          email: 'user@example.test',
          role,
          ...(sessionVersion === undefined ? {} : { sessionVersion }),
        },
      }),
    },
    '@/lib/constants': { ROLE_REDIRECTS: {} },
    '@/lib/supabase': {
      supabaseAdmin: {
        from: () => ({
          select: columns => {
            selects.push(columns);
            return {
              eq: () => ({
                abortSignal: () => ({
                  maybeSingle: async () => ({
                    data: {
                      role: persistedRole,
                      is_active: isActive,
                      session_version: profileSessionVersion,
                    },
                    error: null,
                  }),
                }),
              }),
            };
          },
        }),
      },
    },
  });
  return { api, selects };
}

test('Valid session generation returns the current profile identity', async () => {
  const { api, selects } = sessionApi({
    sessionVersion: 3,
    profileSessionVersion: 3,
    role: 'ADMIN',
    persistedRole: 'TUTOR',
  });
  const user = await api.getUserSession();
  assert.equal(user?.id, 'user-id');
  // The persisted role wins and the profile read stays a single query.
  assert.equal(user?.role, 'TUTOR');
  assert.equal(selects.length, 1);
  assert.match(selects[0], /session_version/);
});

test('Stale session generation is refused', async () => {
  const { api } = sessionApi({ sessionVersion: 2, profileSessionVersion: 3 });
  assert.equal(await api.getUserSession(), null);
});

test('A cookie without a session generation is refused', async () => {
  const { api } = sessionApi({ sessionVersion: undefined });
  assert.equal(await api.getUserSession(), null);
});

test('A missing or non-numeric profile generation is refused', async () => {
  for (const profileSessionVersion of [null, '3', undefined]) {
    const { api } = sessionApi({
      sessionVersion: 3,
      profileSessionVersion,
    });
    assert.equal(await api.getUserSession(), null);
  }
});

test('A banned profile is refused even with a matching generation', async () => {
  const { api } = sessionApi({
    sessionVersion: 3,
    profileSessionVersion: 3,
    isActive: false,
  });
  assert.equal(await api.getUserSession(), null);
});

test('Auth.js carries the profile session generation into the JWT and session', async () => {
  let captured;
  const authModule = loadModule('auth.ts', {
    'next-auth': {
      __esModule: true,
      default: config => {
        captured = config;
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
      default: config => config,
    },
    '@supabase/supabase-js': {
      createClient: () => ({
        auth: {
          signInWithPassword: async () => ({
            data: { user: { id: 'user-id', email: 'user@example.test' } },
            error: null,
          }),
        },
      }),
    },
    '@/lib/supabase': {
      supabaseAdmin: {
        from: () => ({
          select: columns => {
            assert.match(columns, /session_version/);
            return {
              eq: () => ({
                single: async () => ({
                  data: {
                    id: 'user-id',
                    first_name: 'Test',
                    last_name: 'User',
                    role: 'TUTOR',
                    is_active: true,
                    session_version: 7,
                  },
                  error: null,
                }),
              }),
            };
          },
        }),
      },
    },
    '@/lib/sms-2fa': {
      isSms2faEnabled: async () => false,
      consumeLoginProof: async () => false,
    },
    '@/lib/constants': {
      PUBLIC_ROUTES: [],
      PROTECTED_ROUTES: {},
      ROLE_REDIRECTS: {},
    },
  });
  assert.ok(authModule);
  const user = await captured.providers[0].authorize({
    email: 'user@example.test',
    password: 'example-password',
  });
  assert.equal(user.sessionVersion, 7);
  const token = captured.callbacks.jwt({ token: {}, user });
  assert.equal(token.sessionVersion, 7);
  const session = captured.callbacks.session({
    session: { user: {} },
    token,
  });
  assert.equal(session.user.sessionVersion, 7);
});

function managementMocks() {
  const calls = [];
  const mocks = {
    '@supabase/supabase-js': {
      createClient: () => ({
        auth: { signInWithPassword: async () => ({ error: null }) },
      }),
    },
    '@/lib/supabase': {
      supabaseAdmin: {
        rpc: async (name, args) => {
          calls.push([name, args]);
          return { data: 4, error: null };
        },
        auth: {
          admin: {
            updateUserById: async (id, patch) => {
              calls.push(['updateUserById', { id, ...patch }]);
              return { data: {}, error: null };
            },
          },
        },
        from: () => ({
          update: patch => {
            calls.push(['profiles.update', patch]);
            return { eq: async () => ({ error: null }) };
          },
        }),
      },
    },
    '@/lib/constants': {},
  };
  return { calls, mocks };
}

test('Password change revokes sessions before updating the password', async () => {
  const { calls, mocks } = managementMocks();
  const management = loadModule('lib/user-management.ts', mocks);
  await management.updateUserPassword('user-id', 'new-password');
  assert.equal(calls[0][0], 'revoke_user_sessions');
  assert.equal(calls[0][1].p_user_id, 'user-id');
  assert.equal(calls[1][0], 'updateUserById');
  assert.equal(calls[1][1].id, 'user-id');
  assert.equal(calls[1][1].password, 'new-password');
});

test('Banning and reactivating both revoke sessions and set the Supabase ban', async () => {
  for (const active of [false, true]) {
    const { calls, mocks } = managementMocks();
    const management = loadModule('lib/user-management.ts', mocks);
    await management.setUserActive('user-id', active);
    assert.equal(calls[0][0], 'revoke_user_sessions');
    assert.equal(calls[0][1].p_user_id, 'user-id');
    assert.equal(calls[1][1].ban_duration, active ? 'none' : '876000h');
    assert.equal(calls[2][0], 'profiles.update');
    assert.equal(calls[2][1].is_active, active);
  }
});

test('Session revocation fails closed when the RPC returns no version', async () => {
  const { mocks } = managementMocks();
  mocks['@/lib/supabase'].supabaseAdmin.rpc = async () => ({
    data: null,
    error: { message: 'permission denied' },
  });
  const management = loadModule('lib/user-management.ts', mocks);
  await assert.rejects(
    management.revokeUserSessions('user-id'),
    error => error.message === 'permission denied'
  );
});

test('Admin password reset goes through the revoking password service', async () => {
  const resets = [];
  const route = loadModule(
    'app/api/admin/users/[userId]/reset-password/route.ts',
    {
      '@/lib/auth': {
        getUserSession: async () => ({ id: 'admin-id', role: 'ADMIN' }),
      },
      '@/lib/admin-permissions': { canAccessAdminFeatures: () => true },
      '@/lib/user-management': {
        updateUserPassword: async (id, password) => {
          resets.push({ id, password });
        },
      },
      '@/lib/api-access': loadModule(
        'lib/api-access.ts',
        {
          'server-only': {},
          '@/lib/auth': { getUserSession: async () => null },
        },
        { URL }
      ),
    }
  );
  const response = await route.POST(
    new Request(origin + '/api/admin/users/target-id/reset-password', {
      method: 'POST',
      headers: { Origin: origin },
    }),
    { params: Promise.resolve({ userId: 'target-id' }) }
  );
  assert.equal(response.status, 200);
  assert.equal(resets.length, 1);
  assert.equal(resets[0].id, 'target-id');
  assert.ok(resets[0].password.length >= 8);
});

async function adminUpdate({ existingRole, nextRole }) {
  const revoked = [];
  let updatePatch;
  const supabaseAdmin = {
    from: () => ({
      select: () => ({
        eq: () => ({
          single: async () => ({
            data: {
              id: 'target-id',
              email: 'target@example.test',
              role: existingRole,
            },
            error: null,
          }),
        }),
      }),
      update: patch => {
        updatePatch = patch;
        return {
          eq: () => ({
            select: () => ({
              single: async () => ({
                data: {
                  id: 'target-id',
                  email: 'target@example.test',
                  role: nextRole,
                  is_active: true,
                },
                error: null,
              }),
            }),
          }),
        };
      },
    }),
    auth: {
      admin: { updateUserById: async () => ({ data: {}, error: null }) },
    },
  };
  const route = loadModule('app/api/admin/users/[userId]/route.ts', {
    '@/lib/auth': {
      getUserSession: async () => ({ id: 'admin-id', role: 'ADMIN' }),
    },
    '@/lib/admin-permissions': { canAccessAdminFeatures: () => true },
    '@/lib/supabase': { supabaseAdmin },
    '@/lib/user-management': {
      revokeUserSessions: async id => {
        revoked.push(id);
        return 4;
      },
      setUserActive: async () => {},
    },
    '@/lib/api-access': loadModule(
      'lib/api-access.ts',
      {
        'server-only': {},
        '@/lib/auth': { getUserSession: async () => null },
      },
      { URL }
    ),
  });
  const response = await route.PUT(
    new Request(origin + '/api/admin/users/target-id', {
      method: 'PUT',
      headers: { Origin: origin, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        first_name: 'Target',
        last_name: 'User',
        email: 'target@example.test',
        role: nextRole,
      }),
    }),
    { params: Promise.resolve({ userId: 'target-id' }) }
  );
  return { response, revoked, updatePatch };
}

test('Role change revokes every session of the target account', async () => {
  const { response, revoked, updatePatch } = await adminUpdate({
    existingRole: 'STUDENT',
    nextRole: 'TUTOR',
  });
  assert.equal(response.status, 200);
  assert.deepEqual(revoked, ['target-id']);
  assert.equal(updatePatch.role, 'TUTOR');
});

test('Profile edit without role change keeps existing sessions', async () => {
  const { response, revoked } = await adminUpdate({
    existingRole: 'TUTOR',
    nextRole: 'TUTOR',
  });
  assert.equal(response.status, 200);
  assert.deepEqual(revoked, []);
});

test('Logout clears the cookie only unless all sessions are requested', async () => {
  for (const all of [false, true]) {
    const revoked = [];
    let signOuts = 0;
    const route = loadModule(
      'app/api/auth/logout/route.ts',
      {
        '@/auth': {
          signOut: async () => {
            signOuts++;
          },
        },
        '@/lib/auth': {
          getUserSession: async () => ({ id: 'user-id', role: 'TUTOR' }),
        },
        '@/lib/user-management': {
          revokeUserSessions: async id => {
            revoked.push(id);
            return 5;
          },
        },
        '@/lib/api-access': loadModule(
          'lib/api-access.ts',
          {
            'server-only': {},
            '@/lib/auth': { getUserSession: async () => null },
          },
          { URL }
        ),
      },
      { URL }
    );
    const response = await route.POST(
      new Request(origin + '/api/auth/logout', {
        method: 'POST',
        headers: { Origin: origin, 'Content-Type': 'application/json' },
        body: JSON.stringify(all ? { all: true } : {}),
      })
    );
    assert.equal(response.status, 200);
    assert.equal(signOuts, 1);
    assert.deepEqual(revoked, all ? ['user-id'] : []);
  }
});

test('LiveKit tokens stay short and cannot exceed 15 minutes', async () => {
  const seen = [];
  const livekit = loadModule(
    'lib/livekit.ts',
    {
      'server-only': {},
      'livekit-server-sdk': {
        AccessToken: class {
          constructor(key, secret, options) {
            seen.push(options.ttl);
          }
          addGrant() {}
          toJwt() {
            return 'token';
          }
        },
      },
    },
    {
      process: {
        env: { LIVEKIT_API_KEY: 'key', LIVEKIT_API_SECRET: 'secret' },
      },
    }
  );
  await livekit.createLiveKitToken({ identity: 'u', roomName: 'room' });
  await livekit.createLiveKitToken({
    identity: 'u',
    roomName: 'room',
    ttlSeconds: 60 * 60 * 2,
  });
  assert.deepEqual(seen, [900, 900]);
});

test('Migration adds session_version and a service-only revocation function', () => {
  const sql = readFileSync(
    new URL(
      '../supabase/migrations/20270101120000_session_version_revocation.sql',
      import.meta.url
    ),
    'utf8'
  );
  assert.match(
    sql,
    /ADD COLUMN IF NOT EXISTS session_version integer NOT NULL DEFAULT 0/
  );
  assert.match(sql, /session_version = session_version \+ 1/);
  assert.match(sql, /DELETE FROM auth\.sessions WHERE user_id = p_user_id/);
  assert.match(
    sql,
    /REVOKE ALL ON FUNCTION public\.revoke_user_sessions\(uuid\) FROM PUBLIC, anon, authenticated/
  );
  assert.match(
    sql,
    /GRANT EXECUTE ON FUNCTION public\.revoke_user_sessions\(uuid\) TO service_role/
  );
});
