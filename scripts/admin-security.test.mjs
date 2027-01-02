import assert from 'node:assert/strict';
import test from 'node:test';
import { loadModule } from './test-module.mjs';

const permissions = loadModule('lib/admin-permissions.ts');
test('admin permission matrix rejects every non-admin including former e-mail exceptions', () => {
  for (const role of ['ADMIN', 'TUTOR', 'STUDENT', 'PARENT', 'unknown']) {
    for (const email of [
      'daniel.verton@sikaschool.com',
      'ruudy.mbouza-bayonne@sikaschool.com',
      'test@example.test',
    ]) {
      for (const guard of [
        'hasAdminPermissions',
        'requireAdminPermissions',
        'canAccessAdminFeatures',
      ]) {
        assert.equal(permissions[guard]({ role, email }), role === 'ADMIN');
      }
    }
  }
  assert.equal(permissions.hasAdminPermissions(null), false);
});
test('API session uses the current persisted role and denies inactive profiles', async () => {
  for (const profile of [
    { role: 'TUTOR', is_active: true, session_version: 0 },
    { role: 'ADMIN', is_active: false, session_version: 0 },
    null,
  ]) {
    const api = loadModule('lib/auth.ts', {
      '@/auth': {
        auth: async () => ({
          user: {
            id: 'user',
            email: 'test@example.test',
            role: 'ADMIN',
            sessionVersion: 0,
          },
        }),
      },
      '@/lib/constants': { ROLE_REDIRECTS: {} },
      '@/lib/supabase': {
        supabaseAdmin: {
          from: () => ({
            select: () => ({
              eq: () => ({
                abortSignal: () => ({
                  maybeSingle: async () => ({ data: profile, error: null }),
                }),
              }),
            }),
          }),
        },
      },
    });
    const user = await api.getUserSession();
    assert.equal(user?.role ?? null, profile?.is_active ? 'TUTOR' : null);
  }
});
for (const role of [null, 'STUDENT', 'PARENT', 'TUTOR', 'ADMIN']) {
  test(`DB health probe permissions: ${role ?? 'anonymous'}`, async () => {
    let calls = 0;
    const route = loadModule('app/api/admin/health/route.ts', {
      '@/lib/auth': { getUserSession: async () => (role ? { role } : null) },
      '@/lib/admin-permissions': permissions,
      '@/lib/supabase': {
        supabaseAdmin: {
          from: table => {
            calls++;
            assert.equal(table, 'profiles');
            return {
              select: (columns, options) => {
                assert.equal(options.head, true);
                assert.equal(columns, 'id');
                return {
                  limit: () => ({ abortSignal: async () => ({ error: null }) }),
                };
              },
            };
          },
        },
      },
    });
    const response = await route.GET();
    assert.equal(response.status, role === 'ADMIN' ? 200 : 403);
    assert.equal(calls, role === 'ADMIN' ? 1 : 0);
    assert.equal(response.headers.get('Cache-Control'), 'no-store');
  });
}
test('Admin-like e-mail accounts without an explicit role have no admin or tutor right', () => {
  for (const email of [
    'daniel.verton@sikaschool.com',
    'ruudy.mbouza-bayonne@sikaschool.com',
    'vertondan@gmail.com',
  ]) {
    for (const role of ['STUDENT', 'PARENT', 'unknown', '']) {
      assert.equal(permissions.hasAdminPermissions({ role, email }), false);
      assert.equal(permissions.canAccessTutorFeatures({ role, email }), false);
    }
    for (const role of ['ADMIN', 'TUTOR']) {
      assert.equal(permissions.canAccessTutorFeatures({ role, email }), true);
    }
  }
  assert.equal(permissions.canAccessTutorFeatures(null), false);
});

function fakeSupabase(rowsByTable = {}, hooks = {}) {
  const deleted = [];
  const from = table => {
    const filters = [];
    const matched = () =>
      (rowsByTable[table] || []).filter(row =>
        filters.every(([column, value]) =>
          Array.isArray(value) ? value.includes(row[column]) : row[column] === value
        )
      );
    const builder = {
      select: () => builder,
      eq: (column, value) => {
        filters.push([column, value]);
        return builder;
      },
      in: (column, values) => {
        filters.push([column, values]);
        return builder;
      },
      order: () => builder,
      single: async () => {
        const row = matched()[0];
        return row
          ? { data: row, error: null }
          : { data: null, error: { code: 'PGRST116' } };
      },
      maybeSingle: async () => ({ data: matched()[0] ?? null, error: null }),
      insert: payload => {
        hooks.insert?.(table, payload);
        return {
          select: () => ({
            single: async () => ({
              data: { id: 'new-id', ...payload },
              error: null,
            }),
          }),
          then: resolve =>
            Promise.resolve({ data: null, error: null }).then(resolve),
        };
      },
      update: payload => {
        hooks.update?.(table, payload);
        return {
          eq: () => ({
            select: () => ({ single: async () => ({ data: payload, error: null }) }),
          }),
        };
      },
      then: (resolve, reject) =>
        Promise.resolve({ data: matched(), error: null }).then(resolve, reject),
    };
    return builder;
  };
  return {
    deleted,
    client: {
      from,
      auth: {
        admin: {
          deleteUser: async id => {
            deleted.push(id);
            return { error: null };
          },
        },
      },
    },
  };
}

const adminSession = { id: 'admin-id', role: 'ADMIN' };
const adminEmailProfiles = [
  {
    id: 'daniel-id',
    email: 'daniel.verton@sikaschool.com',
    first_name: 'Daniel',
    last_name: 'Verton',
    role: 'ADMIN',
    is_active: true,
  },
  {
    id: 'ruudy-id',
    email: 'ruudy.mbouza-bayonne@sikaschool.com',
    first_name: 'Ruudy',
    last_name: 'Mbouza-Bayonne',
    role: 'ADMIN',
    is_active: true,
  },
];

for (const [tutorId, expectedStatus] of [
  ['daniel-id', 200],
  ['ruudy-id', 200],
]) {
  test(`Assignment accepts explicit ADMIN and TUTOR roles: ${tutorId}`, async () => {
    const db = fakeSupabase({
      profiles: [
        ...adminEmailProfiles,
        {
          id: 'student-id',
          email: 'student@example.test',
          role: 'STUDENT',
          is_active: true,
          first_name: 'Élève',
          last_name: 'Test',
        },
      ],
    });
    const route = loadModule('app/api/admin/assignments/assign/route.ts', {
      '@/lib/auth': { getUserSession: async () => adminSession },
      '@/lib/admin-permissions': permissions,
      '@/lib/api-access': { originGuard: () => null },
      '@/lib/registration-emails': {
        sendStudentTutorAssignmentEmail: async () => {},
      },
      '@/lib/supabase': { supabaseAdmin: db.client },
    });
    const response = await route.POST(
      new Request('https://sikaschool.example/api/admin/assignments/assign', {
        method: 'POST',
        headers: {
          Origin: 'https://sikaschool.example',
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ tutorId, studentId: 'student-id' }),
      })
    );
    assert.equal(response.status, expectedStatus);
  });
}

test('Available tutors list includes explicit ADMIN and TUTOR profiles', async () => {
  const db = fakeSupabase({ profiles: adminEmailProfiles });
  const route = loadModule(
    'app/api/admin/assignments/available-users/route.ts',
    {
      '@/lib/auth': { getUserSession: async () => adminSession },
      '@/lib/admin-permissions': permissions,
      '@/lib/supabase': { supabaseAdmin: db.client },
    },
    { URL }
  );
  const response = await route.GET(
    new Request(
      'https://sikaschool.example/api/admin/assignments/available-users?role=TUTOR'
    )
  );
  assert.equal(response.status, 200);
  const result = await response.json();
  assert.deepEqual(
    result.users.map(user => user.id),
    ['daniel-id', 'ruudy-id']
  );
});

test('Profile sync creates tutor profiles for explicit ADMIN and TUTOR roles', async () => {
  const inserted = [];
  const db = fakeSupabase(
    { profiles: adminEmailProfiles, tutors: [] },
    { insert: (table, payload) => inserted.push({ table, payload }) }
  );
  const route = loadModule('app/api/admin/sync-profiles/route.ts', {
    '@/lib/auth': { getUserSession: async () => adminSession },
    '@/lib/admin-permissions': permissions,
    '@/lib/api-access': { originGuard: () => null },
    '@/lib/supabase': { supabaseAdmin: db.client },
  });
  const response = await route.POST(
    new Request('https://sikaschool.example/api/admin/sync-profiles', {
      method: 'POST',
      headers: { Origin: 'https://sikaschool.example' },
    })
  );
  assert.equal(response.status, 200);
  const result = await response.json();
  assert.equal(result.tutors, 2);
  assert.equal(result.createdTutorProfiles, 2);
  assert.deepEqual(
    inserted.filter(entry => entry.table === 'tutors').map(entry => entry.payload.user_id),
    ['daniel-id', 'ruudy-id']
  );
});

for (const [targetId, expectedStatus] of [
  ['daniel-id', 403],
  ['ruudy-id', 403],
  ['tutor-id', 200],
]) {
  test(`User deletion protection follows the persisted ADMIN role: ${targetId}`, async () => {
    const profiles =
      targetId === 'tutor-id'
        ? [
            ...adminEmailProfiles,
            {
              id: 'tutor-id',
              email: 'tutor@example.test',
              first_name: 'Tuteur',
              last_name: 'Test',
              role: 'TUTOR',
              is_active: true,
            },
          ]
        : adminEmailProfiles;
    const db = fakeSupabase({ profiles });
    const route = loadModule('app/api/admin/users/[userId]/route.ts', {
      '@/lib/auth': { getUserSession: async () => adminSession },
      '@/lib/admin-permissions': permissions,
      '@/lib/api-access': { originGuard: () => null },
      '@/lib/user-management': {
        revokeUserSessions: async () => 1,
        setUserActive: async () => {},
      },
      '@/lib/supabase': { supabaseAdmin: db.client },
    });
    const response = await route.DELETE(
      new Request(
        'https://sikaschool.example/api/admin/users/' + targetId,
        { method: 'DELETE', headers: { Origin: 'https://sikaschool.example' } }
      ),
      { params: Promise.resolve({ userId: targetId }) }
    );
    assert.equal(response.status, expectedStatus);
    assert.equal(
      db.deleted.length,
      expectedStatus === 200 ? 1 : 0
    );
  });
}

test('DB outage returns 503 without leaking error details', async () => {
  const route = loadModule('app/api/admin/health/route.ts', {
    '@/lib/auth': { getUserSession: async () => ({ role: 'ADMIN' }) },
    '@/lib/admin-permissions': permissions,
    '@/lib/supabase': {
      supabaseAdmin: {
        from: () => ({
          select: () => ({
            limit: () => ({
              abortSignal: async () => ({ error: { message: 'secret' } }),
            }),
          }),
        }),
      },
    },
  });
  const response = await route.GET();
  assert.equal(response.status, 503);
  assert.doesNotMatch(await response.text(), /secret/);
});
