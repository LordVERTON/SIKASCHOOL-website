import assert from 'node:assert/strict';
import test from 'node:test';
import { createClient } from '@supabase/supabase-js';
import { loadModule } from './test-module.mjs';

const tutorId = 'tutor-owned';
const studentId = 'student-linked';
const sessionId = 'request-1';
function fixture({
  status = 'PENDING',
  owner = tutorId,
  race,
  group = false,
} = {}) {
  const session = {
    id: sessionId,
    tutor_id: owner,
    student_id: studentId,
    subject: 'Mathématiques',
    started_at: '2027-01-03T14:00:00Z',
    duration_minutes: 60,
    status,
  };
  const writes = [],
    mails = [],
    events = [];
  const students = [studentId, ...(group ? ['group-student'] : [])];
  const notifications = [
    {
      id: 'notice-1',
      user_id: tutorId,
      type: 'BOOKING',
      title: 'Nouvelle demande de séance',
      message: 'Demande',
      is_read: false,
      data: { session_id: sessionId },
      created_at: '2026-12-30T12:00:00Z',
    },
    {
      id: 'notice-2',
      user_id: studentId,
      type: 'BOOKING',
      title: 'Demande envoyée',
      message: 'Demande',
      is_read: false,
      data: { session_id: sessionId },
      created_at: '2026-12-30T12:00:00Z',
    },
  ];
  function matches(row, params) {
    for (const [field, condition] of params) {
      if (['select', 'order', 'limit'].includes(field)) continue;
      const value =
        field === 'data->>session_id' ? row.data?.session_id : row[field];
      if (condition.startsWith('eq.') && String(value) !== condition.slice(3))
        return false;
      if (
        condition.startsWith('in.') &&
        !condition.slice(4, -1).split(',').includes(String(value))
      )
        return false;
    }
    return true;
  }
  const supabaseAdmin = createClient('https://db.example', 'test-key', {
    auth: { persistSession: false, autoRefreshToken: false },
    global: {
      fetch: async (input, options) => {
        const url = new URL(input),
          table = url.pathname.split('/').at(-1),
          method = options.method || 'GET';
        const body = options.body ? JSON.parse(options.body) : null;
        const headers = new Headers(options.headers);
        if (method !== 'GET')
          writes.push({ table, method, body, params: url.searchParams });
        let rows;
        if (table === 'sessions') {
          if (method === 'PATCH' && race) session.status = race;
          rows = [session].filter(row => matches(row, url.searchParams));
          if (method === 'PATCH') rows.forEach(row => Object.assign(row, body));
        } else if (table === 'notifications') {
          if (method === 'POST') {
            rows = Array.isArray(body) ? body : [body];
            notifications.push(...rows);
          } else {
            rows = notifications.filter(row => matches(row, url.searchParams));
            if (method === 'PATCH')
              rows.forEach(row => Object.assign(row, body));
          }
        } else if (table === 'profiles')
          rows = [
            ...students.map(id => ({
              id,
              email: id + '@example.test',
              first_name: 'Élève',
            })),
            { id: tutorId, first_name: 'Daniel' },
          ].filter(row => matches(row, url.searchParams));
        else if (table === 'students')
          rows = [
            { user_id: studentId, parents_linked: 'parent-linked' },
          ].filter(row => matches(row, url.searchParams));
        else if (table === 'session_participants')
          rows = students
            .map(id => ({ session_id: sessionId, student_id: id }))
            .filter(row => matches(row, url.searchParams));
        else assert.fail('Unexpected table: ' + table);
        if (method !== 'GET' && !url.searchParams.has('select'))
          return new Response(null, { status: 204 });
        return Response.json(
          headers.get('accept')?.includes('vnd.pgrst.object+json')
            ? (rows[0] ?? null)
            : rows
        );
      },
    },
  });
  const mocks = {
    '@/lib/supabase': { supabaseAdmin },
    '@/lib/mercure': {
      publishUserMercureUpdate: async (ids, payload) =>
        events.push({ ids, payload }),
    },
    '@/lib/registration-emails': {
      sendStudentSessionDecisionEmail: async args => mails.push(args),
    },
    '@/lib/auth': {
      getUserSession: async () => ({ id: tutorId, role: 'TUTOR' }),
    },
    '@/lib/admin-permissions': { canAccessTutorFeatures: () => true },
  };
  mocks['@/lib/api-access'] = loadModule(
    'lib/api-access.ts',
    {
      'server-only': {},
      '@/lib/auth': { getUserSession: async () => null },
    },
    { URL }
  );
  mocks['@/lib/session-participants'] = loadModule(
    'lib/session-participants.ts',
    mocks
  );
  mocks['@/lib/session-decisions'] = loadModule(
    'lib/session-decisions.ts',
    mocks
  );
  mocks['@/lib/notification-sessions'] = loadModule(
    'lib/notification-sessions.ts',
    mocks
  );
  return {
    ...mocks['@/lib/session-decisions'],
    ...mocks['@/lib/notification-sessions'],
    session,
    notifications,
    writes,
    mails,
    events,
    route: path => loadModule(path, mocks),
  };
}
const request = body =>
  new Request('https://sikaschool.example/api/test', {
    method: 'PATCH',
    headers: {
      Origin: 'https://sikaschool.example',
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(body),
  });
const serialized = api =>
  api.notifications.map(n => ({
    ...n,
    isRead: n.is_read,
    createdAt: n.created_at,
  }));

for (const [action, target] of [
  ['ACCEPT', 'SCHEDULED'],
  ['REJECT', 'CANCELLED'],
]) {
  test(`Decision ${action}: guarded update, request resolved, student and parent notified`, async () => {
    const api = fixture({ group: true });
    const result = await api.decideSessionRequest(tutorId, sessionId, action);
    assert.equal(result.ok, true);
    assert.equal(api.session.status, target);
    const update = api.writes.find(w => w.table === 'sessions');
    assert.equal(update.params.get('tutor_id'), 'eq.' + tutorId);
    assert.equal(update.params.get('status'), 'eq.PENDING');
    assert.ok(api.notifications.slice(0, 2).every(n => n.is_read));
    assert.equal(api.notifications.length, 4);
    assert.ok(api.notifications.slice(2).every(n => !n.is_read));
    assert.equal(api.mails.length, 2);
    assert.ok(api.events[0].ids.includes('parent-linked'));
    const replay = await api.decideSessionRequest(tutorId, sessionId, action);
    assert.equal(replay.alreadyProcessed, true);
    assert.equal(api.mails.length, 2);
    assert.equal(api.notifications.length, 4);
  });
}

test('Foreign tutor cannot change a session through either API', async () => {
  for (const [path, body] of [
    ['app/api/tutor/sessions/action/route.ts', { sessionId, action: 'ACCEPT' }],
    [
      'app/api/tutor/notifications/route.ts',
      { notificationId: 'notice-1', action: 'CONFIRM' },
    ],
  ]) {
    const api = fixture({ owner: 'other-tutor' });
    const response = await api.route(path).PATCH(request(body));
    assert.equal(response.status, 404);
    assert.equal(api.writes.length, 0);
    assert.equal(api.mails.length, 0);
  }
});
for (const status of ['COMPLETED', 'IN_PROGRESS', 'CANCELLED']) {
  test(`A ${status} session cannot be confirmed again`, async () => {
    const api = fixture({ status });
    const result = await api.decideSessionRequest(tutorId, sessionId, 'ACCEPT');
    assert.equal(result.httpStatus, 409);
    assert.equal(result.sessionStatus, status);
    assert.equal(api.writes.length, 0);
    assert.equal(api.mails.length, 0);
  });
}
for (const race of ['SCHEDULED', 'CANCELLED']) {
  test(`Concurrent decision to ${race} cannot resend mail or overwrite state`, async () => {
    const api = fixture({ race });
    const result = await api.decideSessionRequest(tutorId, sessionId, 'ACCEPT');
    assert.equal(result.ok, race === 'SCHEDULED');
    assert.equal(api.session.status, race);
    assert.equal(api.mails.length, 0);
    assert.equal(api.notifications.length, 2);
  });
}
test('Invalid actions return 400 before any write', async () => {
  for (const [path, body] of [
    ['app/api/tutor/sessions/action/route.ts', { sessionId, action: 'BOGUS' }],
    [
      'app/api/tutor/notifications/route.ts',
      { notificationId: 'notice-1', action: 'BOGUS' },
    ],
  ]) {
    const api = fixture();
    assert.equal((await api.route(path).PATCH(request(body))).status, 400);
    assert.equal(api.writes.length, 0);
  }
});
for (const status of ['PENDING', 'SCHEDULED', 'CANCELLED', 'COMPLETED']) {
  test(`Legacy notification reconciles ${status} without a GET mutation`, async () => {
    const api = fixture({ status });
    const items = await api.attachNotificationSessions(
      serialized(api),
      tutorId,
      'tutor'
    );
    assert.equal(items[0].canRespond, status === 'PENDING');
    assert.equal(items[0].isRead, status !== 'PENDING');
    assert.equal(items[0].session.status, status);
    if (status === 'SCHEDULED')
      assert.equal(items[0].title, 'Séance confirmée');
    assert.equal(api.writes.length, 0);
  });
}
test('Student and parent notifications expose only owned or participant sessions', async () => {
  const api = fixture({ group: true });
  const permitted = await api.attachNotificationSessions(
    serialized(api),
    'group-student',
    'student'
  );
  assert.equal(permitted[0].session.id, sessionId);
  assert.equal(permitted[0].canRespond, false);
  const foreign = await api.attachNotificationSessions(
    serialized(api),
    'foreign-student',
    'student'
  );
  assert.equal(foreign[0].session, null);
  assert.equal(api.writes.length, 0);
});
test('Missing sessions never offer a confirmation', async () => {
  const api = fixture();
  const items = await api.attachNotificationSessions(
    [{ ...serialized(api)[0], data: { session_id: 'deleted' } }],
    tutorId,
    'tutor'
  );
  assert.equal(items[0].session, null);
  assert.equal(items[0].canRespond, false);
});
test('Pending labels explain which role must act; unknown statuses stay neutral', () => {
  const labels = loadModule('lib/status-labels.ts');
  const { getSessionPresentation } = loadModule('lib/session-presentation.ts', {
    '@/lib/status-labels': labels,
  });
  assert.equal(getSessionPresentation('PENDING', 'tutor').label, 'À confirmer');
  assert.equal(
    getSessionPresentation('PENDING', 'student').label,
    'En attente du tuteur'
  );
  assert.equal(getSessionPresentation('SCHEDULED').label, 'Confirmée');
  assert.equal(typeof getSessionPresentation('constructor').label, 'string');
});
