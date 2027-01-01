import assert from 'node:assert/strict';
import test from 'node:test';
import { loadModule } from './test-module.mjs';

const origin = 'https://sikaschool.example';

function leadRequest(overrides = {}) {
  return new Request(`${origin}/api/leads`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      firstName: 'Nouveau',
      lastName: 'Contact',
      email: 'new.contact@example.test',
      phone: '0600000000',
      zip: '75000',
      level: '3ème',
      subject: 'Mathématiques',
      goal: 'Progresser',
      accountType: 'STUDENT',
      ...overrides,
    }),
  });
}

function setup({ existing = null } = {}) {
  const calls = {
    createUser: [],
    writes: [],
    studentNotifications: [],
    adminNotifications: [],
    registrationEmails: [],
    recoveryEmails: [],
    generateLinks: [],
  };
  const db = {
    from(table) {
      return {
        select() {
          return this;
        },
        eq() {
          return this;
        },
        async maybeSingle() {
          assert.equal(table, 'profiles');
          return { data: existing ? { ...existing } : null, error: null };
        },
        update(patch) {
          calls.writes.push({ table, op: 'update', patch });
          return { eq: async () => ({ error: null }) };
        },
        upsert(patch) {
          calls.writes.push({ table, op: 'upsert', patch });
          return Promise.resolve({ error: null });
        },
      };
    },
    auth: {
      admin: {
        generateLink: async payload => {
          calls.generateLinks.push(payload);
          return {
            data: { properties: { hashed_token: 'recovery-token' } },
            error: null,
          };
        },
      },
    },
  };
  const profile = {
    id: 'new-profile-id',
    email: 'new.contact@example.test',
    first_name: 'Nouveau',
    last_name: 'Contact',
    role: 'STUDENT',
    is_active: true,
  };
  const route = loadModule('app/api/leads/route.ts', {
    'next/server': {
      NextResponse: {
        json: (body, init) => Response.json(body, init),
      },
    },
    '@/lib/supabase': { supabaseAdmin: db },
    '@/lib/user-management': {
      createApplicationUser: async input => {
        calls.createUser.push(input);
        return { ...profile, email: input.email };
      },
    },
    '@/lib/registration-emails': {
      insertAdminNewStudentNotifications: async (
        supabase,
        newUser,
        intake,
        options
      ) => {
        calls.adminNotifications.push({ newUser, intake, options });
      },
      insertStudentPasswordChangeNotification: async (
        supabase,
        userId,
        source
      ) => {
        calls.studentNotifications.push({ userId, source });
      },
      sendRegistrationResendEmails: async (supabase, options) => {
        calls.registrationEmails.push(options);
      },
      sendPasswordResetEmail: async options => {
        calls.recoveryEmails.push(options);
      },
    },
  });
  return { route, calls };
}

test('a new lead creates the account, keeps the intake flow and leaks no password', async () => {
  const state = setup();
  const response = await state.route.POST(leadRequest());
  assert.equal(response.status, 200);
  const body = await response.json();
  assert.deepEqual(body, { success: true });
  assert.equal(state.calls.createUser.length, 1);
  assert.match(state.calls.createUser[0].password, /^Sika-[\w-]{20,}!$/);
  assert.deepEqual(
    state.calls.writes.map(write => `${write.op}:${write.table}`),
    ['upsert:students']
  );
  assert.equal(state.calls.studentNotifications.length, 1);
  assert.equal(state.calls.adminNotifications.length, 1);
  assert.equal(state.calls.adminNotifications[0].options, undefined);
  assert.equal(state.calls.registrationEmails[0].existingAccount, false);
  assert.equal(state.calls.generateLinks.length, 1);
  assert.deepEqual(JSON.parse(JSON.stringify(state.calls.recoveryEmails)), [
    {
      to: 'new.contact@example.test',
      firstName: 'Nouveau',
      resetToken: 'recovery-token',
    },
  ]);
});

for (const existing of [
  {
    id: 'existing-id',
    email: 'existing@example.test',
    role: 'STUDENT',
    is_active: true,
  },
  {
    id: 'existing-id',
    email: 'existing@example.test',
    role: 'PARENT',
    is_active: true,
  },
  {
    id: 'existing-id',
    email: 'existing@example.test',
    role: 'TUTOR',
    is_active: true,
  },
  {
    id: 'existing-id',
    email: 'existing@example.test',
    role: 'ADMIN',
    is_active: true,
  },
  {
    id: 'existing-id',
    email: 'existing@example.test',
    role: 'STUDENT',
    is_active: false,
  },
]) {
  test(`an existing ${existing.role} account (active=${existing.is_active}) is never modified by a lead`, async () => {
    const state = setup({ existing });
    const response = await state.route.POST(
      leadRequest({
        email: `  ${existing.email.toUpperCase()}  `,
        firstName: 'Usurpateur',
        accountType: 'PARENT',
      })
    );
    assert.equal(response.status, 200);
    const body = await response.json();
    assert.deepEqual(body, { success: true });
    assert.equal(state.calls.createUser.length, 0);
    assert.equal(state.calls.writes.length, 0);
    assert.equal(state.calls.studentNotifications.length, 0);
    assert.equal(state.calls.generateLinks.length, 0);
    assert.equal(state.calls.recoveryEmails.length, 0);
    assert.equal(state.calls.adminNotifications.length, 1);
    assert.equal(
      state.calls.adminNotifications[0].options.existingAccount,
      true
    );
    assert.equal(
      state.calls.adminNotifications[0].options.excludeUserId,
      existing.id
    );
    assert.equal(state.calls.registrationEmails[0].existingAccount, true);
    assert.equal(state.calls.adminNotifications[0].newUser.id, existing.id);
    assert.equal(state.calls.adminNotifications[0].newUser.role, existing.role);
  });
}

test('existing-account admin notifications use distinct wording and skip that account', async () => {
  const inserts = [];
  const emailsModule = loadModule('lib/registration-emails.ts', {
    '@/lib/constants': {
      APP_CONFIG: { NAME: 'SikaSchool', SUPPORT_EMAIL: 'support@example.test' },
    },
    nodemailer: {
      __esModule: true,
      default: { createTransport: () => ({ sendMail: async () => ({}) }) },
    },
    resend: { Resend: class {} },
  });
  const fake = {
    from(table) {
      if (table === 'notifications') {
        return {
          insert(rows) {
            inserts.push(...rows);
            return Promise.resolve({ error: null });
          },
        };
      }
      assert.equal(table, 'profiles');
      return {
        select() {
          return this;
        },
        eq() {
          return this;
        },
        then(resolve) {
          return Promise.resolve({
            data: [
              { id: 'admin-1', email: 'admin1@example.test', role: 'ADMIN' },
              {
                id: 'existing-id',
                email: 'existing@example.test',
                role: 'ADMIN',
              },
            ],
            error: null,
          }).then(resolve);
        },
      };
    },
  };
  await emailsModule.insertAdminNewStudentNotifications(
    fake,
    {
      id: 'existing-id',
      email: 'existing@example.test',
      first_name: 'Usurpateur',
      last_name: 'Test',
      role: 'ADMIN',
    },
    { phone: '0600000000', accountType: 'student' },
    { existingAccount: true, excludeUserId: 'existing-id' }
  );
  assert.equal(inserts.length, 1);
  assert.equal(inserts[0].user_id, 'admin-1');
  assert.equal(inserts[0].title, 'Nouvelle demande — compte existant');
  assert.match(inserts[0].message, /aucune donnée du compte n’a été modifiée/);
  assert.equal(inserts[0].data.action, 'EXISTING_ACCOUNT_LEAD_REQUEST');
  assert.equal(inserts[0].data.existing_account, true);
  assert.equal(inserts[0].data.phone, '0600000000');
});
