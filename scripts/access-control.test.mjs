import assert from 'node:assert/strict';
import test from 'node:test';
import { createClient } from '@supabase/supabase-js';
import { loadModule } from './test-module.mjs';

const id = n => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const tutor = id(1),
  student = id(2),
  parent = id(3),
  outsider = id(4),
  admin = id(5),
  threadId = id(6);
const messageId = id(7),
  foreignThread = id(8),
  ownMessage = id(9),
  foreignMessage = id(10);
const origin = 'https://sikaschool.example';
const context = { params: Promise.resolve({ threadId }) };
function request(path, method = 'GET', body, headers = {}) {
  return new Request(origin + path, {
    method,
    headers: {
      ...(method !== 'GET'
        ? { Origin: origin, 'Content-Type': 'application/json' }
        : {}),
      ...headers,
    },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });
}

function fixture({
  role = 'TUTOR',
  accountId = tutor,
  approved = true,
  membershipError,
  failure,
} = {}) {
  const calls = [],
    writes = [],
    events = [];
  const tables = {
    message_threads: [
      {
        id: threadId,
        subject: 'Privé',
        is_active: true,
        created_at: '2026-12-30',
        updated_at: '2026-12-30',
      },
    ],
    message_thread_participants: [
      { thread_id: threadId, user_id: tutor },
      { thread_id: threadId, user_id: student },
    ],
    messages: [
      {
        id: messageId,
        thread_id: threadId,
        sender_id: student,
        content: 'Message privé',
        is_read: false,
      },
      {
        id: ownMessage,
        thread_id: threadId,
        sender_id: tutor,
        content: 'Réponse',
        is_read: false,
      },
      {
        id: foreignMessage,
        thread_id: foreignThread,
        sender_id: student,
        content: 'Autre fil',
        is_read: false,
      },
    ],
    profiles: [
      { id: tutor, role: 'TUTOR', is_active: true, first_name: 'Tuteur' },
      { id: student, role: 'STUDENT', is_active: true, first_name: 'Élève' },
    ],
    notifications: [],
  };
  function matches(row, params) {
    for (const [field, condition] of params) {
      if (['select', 'order', 'limit'].includes(field)) continue;
      const value = String(row[field]);
      if (condition.startsWith('eq.') && value !== condition.slice(3))
        return false;
      if (condition.startsWith('neq.') && value === condition.slice(4))
        return false;
      if (
        condition.startsWith('in.') &&
        !condition.slice(4, -1).split(',').includes(value)
      )
        return false;
    }
    return true;
  }
  const db = createClient('https://db.example', 'test-key', {
    auth: { persistSession: false, autoRefreshToken: false },
    global: {
      fetch: async (input, options) => {
        const url = new URL(input),
          table = url.pathname.split('/').at(-1),
          method = options.method || 'GET';
        const body = options.body ? JSON.parse(options.body) : null;
        calls.push({ table, method, body, params: url.searchParams });
        if (
          table === failure ||
          (table === 'message_thread_participants' && membershipError)
        ) {
          return Response.json(
            {
              code: membershipError || '42501',
              message: 'private database diagnostic',
            },
            { status: 403 }
          );
        }
        if (method !== 'GET' && method !== 'HEAD')
          writes.push({ table, method, body });
        if (url.pathname.includes('/rpc/')) {
          if (table === 'create_authorized_message_thread') {
            if (
              body.p_recipients.some(
                value => value !== student && value !== tutor
              )
            ) {
              return Response.json(
                { code: '42501', message: 'Assignment refused' },
                { status: 403 }
              );
            }
            return Response.json({
              thread: { id: threadId },
              message: { id: messageId },
            });
          }
          return Response.json(null);
        }
        let rows = (tables[table] || []).filter(row =>
          matches(row, url.searchParams)
        );
        if (method === 'POST') {
          rows = (Array.isArray(body) ? body : [body]).map(row => ({
            id: id(11),
            created_at: '2026-12-30',
            ...row,
          }));
          tables[table].push(...rows);
        }
        if (method === 'PATCH') rows.forEach(row => Object.assign(row, body));
        if (method === 'DELETE')
          tables[table] = tables[table].filter(row => !rows.includes(row));
        if (url.searchParams.has('limit'))
          rows = rows.slice(0, Number(url.searchParams.get('limit')));
        if (method === 'HEAD')
          return new Response(null, {
            headers: { 'Content-Range': `0-0/${rows.length}` },
          });
        const single = new Headers(options.headers)
          .get('accept')
          ?.includes('application/vnd.pgrst.object+json');
        return Response.json(single ? rows[0] : rows);
      },
    },
  });
  const mocks = {
    'server-only': {},
    '@/lib/auth': {
      getUserSession: async () => (role ? { id: accountId, role } : null),
    },
    '@/lib/supabase': { supabaseAdmin: db },
    '@/lib/student-access': {
      getEffectiveStudentAccess: async user =>
        user.role === 'STUDENT'
          ? { effectiveStudentId: user.id }
          : approved
            ? { effectiveStudentId: student }
            : null,
    },
    '@/lib/mercure': {
      mercureUserTopic: value => `user/${value}`,
      mercureThreadTopic: value => `thread/${value}`,
      publishMercureUpdate: async (...value) => events.push(value),
      publishUserMercureUpdate: async (...value) => events.push(value),
    },
  };
  mocks['@/lib/api-access'] = loadModule('lib/api-access.ts', mocks, { URL });
  mocks['@/lib/message-access'] = loadModule('lib/message-access.ts', mocks);
  mocks['@/lib/message-handlers'] = loadModule(
    'lib/message-handlers.ts',
    mocks
  );
  return {
    calls,
    writes,
    events,
    tables,
    mocks,
    route: path => loadModule(path, mocks),
    access: mocks['@/lib/api-access'],
  };
}

for (const space of ['tutor', 'student']) {
  const roles =
    space === 'tutor'
      ? [null, 'STUDENT', 'PARENT', 'ADMIN']
      : [null, 'TUTOR', 'ADMIN'];
  for (const role of roles) {
    test(`${space}: every message operation denies ${role || 'anonymous'} before business access`, async () => {
      const api = fixture({ role });
      const collection = api.route(`app/api/${space}/messages/route.ts`);
      const thread = api.route(`app/api/${space}/messages/[threadId]/route.ts`);
      const read = api.route(
        `app/api/${space}/messages/[threadId]/read/route.ts`
      );
      for (const [handler, method] of [
        [collection.GET, 'GET'],
        [collection.POST, 'POST'],
        [thread.GET, 'GET'],
        [thread.POST, 'POST'],
        [thread.PATCH, 'PATCH'],
        [thread.DELETE, 'DELETE'],
        [read.POST, 'POST'],
      ]) {
        const response = await handler(
          request(
            '/api/messages?tutorId=' + tutor,
            method,
            method === 'GET'
              ? undefined
              : { tutorId: tutor, content: 'X', subject: 'X' }
          ),
          context
        );
        assert.equal(response.status, role ? 403 : 401);
        assert.equal(response.headers.get('Cache-Control'), 'no-store');
      }
      assert.equal(api.calls.length, 0);
      assert.equal(api.events.length, 0);
    });
  }
  test(`${space}: foreign member cannot read/send/rename/delete/acknowledge a thread`, async () => {
    const api = fixture({
      role: space === 'tutor' ? 'TUTOR' : 'STUDENT',
      accountId: outsider,
    });
    const handlers = api.route(`app/api/${space}/messages/[threadId]/route.ts`);
    const read = api.route(
      `app/api/${space}/messages/[threadId]/read/route.ts`
    );
    for (const method of ['GET', 'POST', 'PATCH', 'DELETE']) {
      const response = await handlers[method](
        request(
          '/api/messages/' + threadId + '?tutorId=' + tutor,
          method,
          method === 'GET'
            ? undefined
            : { tutorId: tutor, content: 'Spoof', subject: 'Spoof' }
        ),
        context
      );
      assert.equal(response.status, 403);
    }
    assert.equal(
      (
        await read.POST(
          request('/api/read', 'POST', { messageIds: [messageId] }),
          context
        )
      ).status,
      403
    );
    assert.ok(
      api.calls.every(call => call.table === 'message_thread_participants')
    );
    assert.equal(api.writes.length, 0);
    assert.equal(api.events.length, 0);
  });
  for (const membershipError of ['PGRST205', '42501', 'network']) {
    test(`${space}: membership failure ${membershipError} cannot broaden access`, async () => {
      const api = fixture({
        role: space === 'tutor' ? 'TUTOR' : 'STUDENT',
        accountId: space === 'tutor' ? tutor : student,
        membershipError,
      });
      for (const suffix of ['', '/[threadId]']) {
        const response = await api
          .route(`app/api/${space}/messages${suffix}/route.ts`)
          .GET(request('/api/messages'), context);
        assert.equal(response.status, 503);
        assert.doesNotMatch(
          await response.text(),
          /private database diagnostic/
        );
      }
      const thread = api.route(`app/api/${space}/messages/[threadId]/route.ts`);
      for (const method of ['POST', 'PATCH', 'DELETE']) {
        const response = await thread[method](
          request('/api/messages', method, { content: 'X', subject: 'X' }),
          context
        );
        assert.equal(response.status, 503);
      }
      const read = api.route(
        `app/api/${space}/messages/[threadId]/read/route.ts`
      );
      assert.equal(
        (
          await read.POST(
            request('/api/read', 'POST', { messageIds: [messageId] }),
            context
          )
        ).status,
        503
      );
      assert.ok(
        api.calls.every(call => call.table === 'message_thread_participants')
      );
      assert.equal(api.writes.length, 0);
    });
  }
  test(`${space}: authorized GET returns only owned contents without writes or events`, async () => {
    const api = fixture({
      role: space === 'tutor' ? 'TUTOR' : 'STUDENT',
      accountId: space === 'tutor' ? tutor : student,
    });
    const collection = await api
      .route(`app/api/${space}/messages/route.ts`)
      .GET(request('/api/messages?tutorId=' + outsider));
    assert.equal(collection.status, 200);
    assert.equal((await collection.json()).threads.length, 1);
    const detail = await api
      .route(`app/api/${space}/messages/[threadId]/route.ts`)
      .GET(request('/api/messages'), context);
    assert.equal(detail.status, 200);
    assert.equal((await detail.json()).messages.length, 2);
    assert.equal(api.writes.length, 0);
    assert.equal(api.events.length, 0);
  });
  test(`${space}: valid sender comes exclusively from server session/effective student`, async () => {
    const accountId = space === 'tutor' ? tutor : student;
    const api = fixture({
      role: space === 'tutor' ? 'TUTOR' : 'STUDENT',
      accountId,
    });
    const response = await api
      .route(`app/api/${space}/messages/[threadId]/route.ts`)
      .POST(
        request('/api/messages', 'POST', {
          tutorId: outsider,
          senderId: outsider,
          content: 'Bonjour',
        }),
        context
      );
    assert.equal(response.status, 200);
    assert.equal((await response.json()).message.senderId, accountId);
    assert.equal(
      api.writes.find(call => call.table === 'messages').body.sender_id,
      accountId
    );
  });
}

test('Read acknowledgement is scoped to received unread IDs in this authorized thread and is idempotent', async () => {
  const api = fixture();
  const route = api.route('app/api/tutor/messages/[threadId]/read/route.ts');
  const req = () =>
    request('/api/read', 'POST', {
      messageIds: [messageId, ownMessage, foreignMessage],
    });
  assert.equal((await route.POST(req(), context)).status, 200);
  assert.equal(api.tables.messages.find(m => m.id === messageId).is_read, true);
  assert.equal(
    api.tables.messages.find(m => m.id === ownMessage).is_read,
    false
  );
  assert.equal(
    api.tables.messages.find(m => m.id === foreignMessage).is_read,
    false
  );
  assert.equal((await route.POST(req(), context)).status, 200);
  assert.equal(api.events.length, 1);
});

for (const headers of [
  { Origin: 'https://evil.example' },
  { Origin: 'https://other.sikaschool.example', 'Sec-Fetch-Site': 'same-site' },
  { Origin: 'null' },
  { Origin: '' },
  { 'Sec-Fetch-Site': 'cross-site' },
]) {
  test(`Mutation rejects cross-origin/missing origin ${JSON.stringify(headers)}`, async () => {
    const api = fixture();
    const response = await api
      .route('app/api/tutor/messages/[threadId]/route.ts')
      .POST(
        request('/api/messages', 'POST', { content: 'CSRF' }, headers),
        context
      );
    assert.equal(response.status, 403);
    assert.equal(api.calls.length, 0);
  });
}

test('Thread creation delegates only the server identity and validated recipients to the atomic RPC', async () => {
  const api = fixture();
  const route = api.route('app/api/tutor/messages/route.ts');
  const response = await route.POST(
    request('/api/messages', 'POST', {
      tutorId: outsider,
      subject: 'Cours',
      content: 'Bonjour',
      participantIds: [student],
    })
  );
  assert.equal(response.status, 200);
  assert.equal(api.writes[0].table, 'create_authorized_message_thread');
  assert.equal(api.writes[0].body.p_actor_id, tutor);
  assert.equal(api.writes[0].body.p_member_id, tutor);
  assert.deepEqual(api.writes[0].body.p_recipients, [student]);
  const denied = await route.POST(
    request('/api/messages', 'POST', {
      subject: 'Cours',
      content: 'Bonjour',
      participantIds: [outsider],
    })
  );
  assert.equal(denied.status, 403);
});

test('Parent needs an approved effective student for every message operation', async () => {
  const api = fixture({ role: 'PARENT', accountId: parent, approved: false });
  const response = await api
    .route('app/api/student/messages/[threadId]/route.ts')
    .GET(request('/api/messages'), context);
  assert.equal(response.status, 403);
  assert.equal(api.calls.length, 0);
  const allowed = fixture({ role: 'PARENT', accountId: parent });
  const sent = await allowed
    .route('app/api/student/messages/[threadId]/route.ts')
    .POST(
      request('/api/messages', 'POST', {
        content: 'Bonjour',
        senderId: outsider,
      }),
      context
    );
  assert.equal(sent.status, 200);
  assert.equal((await sent.json()).message.senderId, student);
});

for (const role of [null, 'TUTOR', 'STUDENT', 'PARENT', 'ADMIN']) {
  test(`Family self-link denies ${role || 'anonymous'} without student lookup or mutation`, async () => {
    const api = fixture({ role, accountId: parent });
    const response = await api
      .route('app/api/family/linked-student/route.ts')
      .POST(
        request('/api/family/linked-student', 'POST', {
          studentEmail: 'known@example.test',
        })
      );
    assert.equal(response.status, role ? 403 : 401);
    assert.equal(api.calls.length, 0);
  });
  test(`Administrative family validation: ${role || 'anonymous'}`, async () => {
    const api = fixture({ role, accountId: admin });
    const response = await api
      .route('app/api/admin/family-links/route.ts')
      .POST(
        request('/api/admin/family-links', 'POST', {
          parentId: parent,
          studentId: student,
          reason: 'Vérification dossier #42',
        })
      );
    assert.equal(response.status, role === 'ADMIN' ? 200 : role ? 403 : 401);
    assert.equal(api.calls.length, role === 'ADMIN' ? 1 : 0);
    if (role === 'ADMIN') assert.equal(api.writes[0].body.p_actor_id, admin);
  });
}

test('Missing validation reference, malformed participants and malformed JSON fail before writes', async () => {
  const api = fixture({ role: 'ADMIN', accountId: admin });
  const response = await api.route('app/api/admin/family-links/route.ts').POST(
    request('/api/admin/family-links', 'POST', {
      parentId: parent,
      studentId: student,
    })
  );
  assert.equal(response.status, 400);
  assert.equal(api.calls.length, 0);
  const tutorApi = fixture();
  const route = tutorApi.route('app/api/tutor/messages/route.ts');
  assert.equal(
    (
      await route.POST(
        request('/api/messages', 'POST', {
          subject: 'X',
          content: 'X',
          participantIds: ['invalid'],
        })
      )
    ).status,
    400
  );
  assert.equal(
    (
      await route.POST(
        new Request(origin + '/api/messages', {
          method: 'POST',
          headers: { Origin: origin },
          body: '{',
        })
      )
    ).status,
    400
  );
  assert.equal(tutorApi.calls.length, 0);
});

test('Effective family access refuses historic/unapproved, inactive or non-student links', async () => {
  for (const [role, active, approved, allowed] of [
    ['STUDENT', true, true, true],
    ['STUDENT', true, false, false],
    ['STUDENT', false, true, false],
    ['TUTOR', true, true, false],
  ]) {
    const db = {
      from: table => {
        const builder = {
          select() {
            return this;
          },
          eq() {
            return this;
          },
          in() {
            return this;
          },
          order() {
            return this;
          },
          limit() {
            return this;
          },
          then(resolve) {
            return Promise.resolve({
              error: null,
              data: approved ? [{ student_id: student }] : [],
            }).then(resolve);
          },
          maybeSingle: async () => ({
            error: null,
            data:
              table === 'students'
                ? {
                    user_id: student,
                    users: { id: student, role, is_active: active },
                  }
                : approved
                  ? { student_id: student }
                  : null,
          }),
        };
        return builder;
      },
    };
    const access = loadModule('lib/student-access.ts', {
      '@/lib/supabase': { supabaseAdmin: db },
    });
    assert.equal(
      Boolean(
        await access.getEffectiveStudentAccess({ id: parent, role: 'PARENT' })
      ),
      allowed
    );
  }
});

test('Family resolver intersects administrative approvals, current links and active student profiles', async () => {
  const calls = [];
  const db = createClient('https://db.example', 'test-key', {
    auth: { persistSession: false, autoRefreshToken: false },
    global: {
      fetch: async input => {
        const url = new URL(input);
        calls.push(url);
        return Response.json(
          url.pathname.endsWith('/family_link_approvals')
            ? [{ student_id: student }]
            : [
                {
                  user_id: student,
                  users: { id: student, role: 'STUDENT', is_active: true },
                },
              ]
        );
      },
    },
  });
  const access = loadModule('lib/student-access.ts', {
    '@/lib/supabase': { supabaseAdmin: db },
  });
  assert.equal(
    (await access.getEffectiveStudentAccess({ id: parent, role: 'PARENT' }))
      .effectiveStudentId,
    student
  );
  assert.equal(calls[0].searchParams.get('parent_id'), 'eq.' + parent);
  assert.equal(calls[1].searchParams.get('parents_linked'), 'eq.' + parent);
  assert.equal(calls[1].searchParams.get('user_id'), `in.(${student})`);
  assert.equal(calls[1].searchParams.get('users.role'), 'eq.STUDENT');
  assert.equal(calls[1].searchParams.get('users.is_active'), 'eq.true');
  assert.match(
    calls[1].searchParams.get('select'),
    /profiles!students_user_id_fkey!inner/
  );
});

test('Browser acknowledges only displayed received messages, using the effective child identity for a parent', async () => {
  const writes = [];
  const client = loadModule(
    'lib/message-read.ts',
    {},
    {
      fetch: async (url, options) => {
        writes.push({ url, options });
        return new Response(null, { status: 200 });
      },
    }
  );
  await client.acknowledgeMessages(
    '/api/student/messages/thread/read',
    [
      { id: messageId, senderId: tutor, isRead: false },
      { id: ownMessage, senderId: student, isRead: false },
      { id: foreignMessage, senderId: tutor, isRead: true },
    ],
    student
  );
  assert.equal(writes.length, 1);
  assert.equal(writes[0].options.method, 'POST');
  assert.deepEqual(JSON.parse(writes[0].options.body), {
    messageIds: [messageId],
  });
  await client.acknowledgeMessages('/api/read', [], student);
  assert.equal(writes.length, 1);
});

test('Family approval conflict and outage have safe responses without fallback writes', async () => {
  for (const [code, status] of [
    ['23505', 409],
    ['42501', 403],
    ['22023', 400],
    ['PGRST202', 503],
  ]) {
    const api = fixture({ role: 'ADMIN', accountId: admin });
    const route = loadModule('app/api/admin/family-links/route.ts', {
      ...api.mocks,
      '@/lib/supabase': {
        supabaseAdmin: {
          rpc: async () => ({
            error: { code, message: 'private SQL diagnostic' },
          }),
        },
      },
    });
    const response = await route.POST(
      request('/api/admin/family-links', 'POST', {
        parentId: parent,
        studentId: student,
        reason: 'Dossier vérifié #42',
      })
    );
    assert.equal(response.status, status);
    assert.doesNotMatch(await response.text(), /private SQL diagnostic/);
    assert.equal(api.calls.length, 0);
  }
});

test('Read-only family route requires PARENT and does not expose an unapproved link', async () => {
  for (const role of [null, 'ADMIN', 'TUTOR', 'STUDENT', 'PARENT']) {
    const api = fixture({ role, accountId: parent, approved: false });
    const response = await api
      .route('app/api/family/linked-student/route.ts')
      .GET(request('/api/family/linked-student'));
    assert.equal(response.status, role === 'PARENT' ? 200 : role ? 403 : 401);
    if (role === 'PARENT')
      assert.equal((await response.json()).linkedStudent, null);
    assert.equal(api.calls.length, 0);
  }
});

test('Profile authorization errors fail closed and unknown persisted roles never create an API identity', async () => {
  for (const [profile, error] of [
    [{ role: 'UNKNOWN', is_active: true, session_version: 0 }, null],
    [null, { message: 'private detail' }],
  ]) {
    const api = loadModule('lib/auth.ts', {
      '@/auth': {
        auth: async () => ({
          user: {
            id: tutor,
            email: 'tutor@example.test',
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
                  maybeSingle: async () => ({ data: profile, error }),
                }),
              }),
            }),
          }),
        },
      },
    });
    if (error)
      await assert.rejects(
        api.getUserSession(),
        /Authorization temporarily unavailable/
      );
    else assert.equal(await api.getUserSession(), null);
  }
});

const guardedCookieRoutes = [
  [
    'app/api/tutor/profile/avatar/route.ts',
    'POST',
    '/api/tutor/profile/avatar',
  ],
  [
    'app/api/admin/users/route.ts',
    'POST',
    '/api/admin/users',
    { email: 'new@example.test', role: 'STUDENT' },
  ],
  [
    'app/api/student/payments/checkout/route.ts',
    'POST',
    '/api/student/payments/checkout',
    { planId: 'test' },
  ],
  [
    'app/api/sessions/cancel/route.ts',
    'PATCH',
    '/api/sessions/cancel',
    { sessionId: id(99) },
  ],
  ['app/api/tutor/profile/route.ts', 'DELETE', '/api/tutor/profile'],
];

function guardedFixture() {
  const api = fixture({ role: 'ADMIN', accountId: admin });
  Object.assign(api.mocks, {
    '@/lib/admin-permissions': loadModule('lib/admin-permissions.ts'),
    '@/lib/stripe': {
      assertStripeConfigured() {},
      getPlan: () => null,
      stripe: {},
    },
    '@/lib/stripe-customer': {
      getOrCreateStripeCustomer: async () => 'cus_test',
    },
    '@/lib/registration-emails': {
      sendStudentSessionCancelledEmail: async () => {},
      sendTutorSessionCancelledEmail: async () => {},
    },
    '@/lib/session-participants': {
      getSessionParticipantsMap: async () => ({ participantsMap: new Map() }),
      mergeSessionStudentIds: session => [session.student_id],
      syncSessionParticipants: async () => ({ error: null }),
    },
    '@/lib/user-management': {
      createApplicationUser: async () => ({}),
      setUserActive: async () => {},
    },
    '@/lib/tutor-subjects': { TUTOR_SUBJECTS: [] },
  });
  return api;
}

for (const [path, method, routePath, body] of guardedCookieRoutes) {
  for (const headers of [
    {},
    { Origin: 'https://evil.example' },
    { Origin: 'null' },
    {
      Origin: 'https://other.sikaschool.example',
      'Sec-Fetch-Site': 'same-site',
    },
    { 'Sec-Fetch-Site': 'cross-site' },
  ]) {
    test(`${path} ${method} rejects cross-origin/missing origin ${JSON.stringify(headers)}`, async () => {
      const api = guardedFixture();
      const response = await api.route(path)[method](
        new Request(origin + routePath, {
          method,
          headers: {
            ...(body === undefined
              ? {}
              : { 'Content-Type': 'application/json' }),
            ...headers,
          },
          ...(body === undefined ? {} : { body: JSON.stringify(body) }),
        })
      );
      assert.equal(response.status, 403);
      assert.equal(api.calls.length, 0);
      assert.equal(api.writes.length, 0);
    });
  }
  test(`${path} ${method} accepts same-origin before authorization`, async () => {
    const api = guardedFixture();
    const response = await api.route(path)[method](
      new Request(origin + routePath, {
        method,
        headers: {
          Origin: origin,
          ...(body === undefined ? {} : { 'Content-Type': 'application/json' }),
        },
        ...(body === undefined ? {} : { body: JSON.stringify(body) }),
      })
    );
    assert.notEqual(response.status, 403);
  });
}

for (const headers of [
  {},
  { Origin: 'https://evil.example' },
  { Origin: 'null' },
  { Origin: 'https://other.sikaschool.example', 'Sec-Fetch-Site': 'same-site' },
  { 'Sec-Fetch-Site': 'cross-site' },
]) {
  test(`Multipart avatar upload rejects cross-origin/missing origin ${JSON.stringify(headers)} before parsing or authorization`, async () => {
    const api = guardedFixture();
    let sessionReads = 0;
    const getUserSession = api.mocks['@/lib/auth'].getUserSession;
    api.mocks['@/lib/auth'].getUserSession = async () => {
      sessionReads++;
      return getUserSession();
    };
    const form = new FormData();
    form.set(
      'avatar',
      new File([new Uint8Array([1, 2, 3])], 'photo.png', { type: 'image/png' })
    );
    const response = await api
      .route('app/api/tutor/profile/avatar/route.ts')
      .POST(
        new Request(origin + '/api/tutor/profile/avatar', {
          method: 'POST',
          headers,
          body: form,
        })
      );
    assert.equal(response.status, 403);
    assert.equal(response.headers.get('Cache-Control'), 'no-store');
    assert.equal(sessionReads, 0);
    assert.equal(api.calls.length, 0);
    assert.equal(api.writes.length, 0);
  });
}

test('Multipart avatar upload accepts same-origin before file validation', async () => {
  const api = guardedFixture();
  const route = loadModule('app/api/tutor/profile/avatar/route.ts', api.mocks, {
    File,
    FormData,
  });
  const upload = async form =>
    route.POST(
      new Request(origin + '/api/tutor/profile/avatar', {
        method: 'POST',
        headers: { Origin: origin },
        body: form,
      })
    );
  assert.equal((await upload(new FormData())).status, 400);
  const unsupported = new FormData();
  unsupported.set(
    'avatar',
    new File(['<svg/>'], 'photo.svg', { type: 'image/svg+xml' })
  );
  const response = await upload(unsupported);
  assert.equal(response.status, 400);
  assert.equal(api.calls.length, 0);
  assert.equal(api.writes.length, 0);
});

test('Logout mutation rejects cross-origin before signOut', async () => {
  let signOuts = 0;
  const route = loadModule(
    'app/api/auth/logout/route.ts',
    {
      '@/auth': {
        signOut: async () => {
          signOuts++;
        },
      },
      '@/lib/auth': { getUserSession: async () => null },
      '@/lib/user-management': { revokeUserSessions: async () => 1 },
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
  const denied = await route.POST(
    new Request(origin + '/api/auth/logout', {
      method: 'POST',
      headers: { Origin: 'https://evil.example' },
    })
  );
  assert.equal(denied.status, 403);
  assert.equal(signOuts, 0);
  const allowed = await route.POST(
    new Request(origin + '/api/auth/logout', {
      method: 'POST',
      headers: { Origin: origin },
    })
  );
  assert.equal(allowed.status, 200);
  assert.equal(signOuts, 1);
});
