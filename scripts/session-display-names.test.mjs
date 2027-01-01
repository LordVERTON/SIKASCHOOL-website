import assert from 'node:assert/strict';
import test from 'node:test';
import { createClient } from '@supabase/supabase-js';
import { loadModule } from './test-module.mjs';

const tutorId = '11111111-1111-4111-8111-111111111111';
const studentId = '22222222-2222-4222-8222-222222222222';
const sessionId = 'session-test';
const startedAt = new Date(Date.now() + 7 * 86400000).toISOString();
const subject = 'Mathématiques';

function setup(path, names, { role = 'TUTOR', missingProfile = false } = {}) {
  const tutor = { id: tutorId, email: 'tutor@example.test', ...names };
  const student = { id: studentId, email: 'student@example.test', ...names };
  const session = {
    id: sessionId,
    tutor_id: tutorId,
    student_id: studentId,
    subject,
    started_at: startedAt,
    status: 'PENDING',
    duration_minutes: 60,
  };
  const writes = [];
  const notifications = [];
  const emails = [];
  const supabaseAdmin = createClient('https://database.example', 'test-key', {
    auth: { persistSession: false, autoRefreshToken: false },
    global: {
      fetch: async (input, options) => {
        const url = new URL(input);
        const table = url.pathname.split('/').at(-1);
        const method = options.method || 'GET';
        const body = options.body ? JSON.parse(options.body) : null;
        const headers = new Headers(options.headers);
        let rows;
        if (method !== 'GET') {
          writes.push({ table, method, body, query: url.searchParams });
          if (table === 'notifications' && method === 'POST') {
            notifications.push(...(Array.isArray(body) ? body : [body]));
          }
          if (!url.searchParams.has('select')) {
            return new Response(null, { status: 204 });
          }
          assert.equal(table, 'sessions');
          rows = [{ ...session, ...body }];
        } else if (table === 'tutors') {
          rows = [
            {
              id: 'tutor-profile',
              user_id: tutorId,
              subjects: [subject],
              users: missingProfile ? null : tutor,
            },
          ];
        } else if (table === 'sessions') {
          // A time-range query checks availability, an id query loads the séance.
          rows = url.searchParams.has('id') ? [session] : [];
        } else if (table === 'profiles') {
          rows = [student, tutor].filter(profile => {
            const id = url.searchParams.get('id');
            const email = url.searchParams.get('email');
            return (
              (!id ||
                (id.startsWith('in.') &&
                  id.slice(4, -1).split(',').includes(profile.id)) ||
                id === 'eq.' + profile.id) &&
              (!email || email === 'eq.' + profile.email)
            );
          });
          if (missingProfile) rows = [];
        } else if (table === 'notifications') {
          rows = [
            {
              id: 'notification-test',
              user_id: tutorId,
              type: 'BOOKING',
              data: {
                session_id: sessionId,
                student_id: studentId,
                subject,
                started_at: startedAt,
              },
            },
          ];
        } else if (table === 'students') {
          rows = [];
        } else if (table === 'tutor_student_assignments') {
          rows = [{ id: 'assignment-test' }];
        } else {
          assert.fail('Unexpected table: ' + table);
        }
        const data = headers.get('accept')?.includes('vnd.pgrst.object+json')
          ? (rows[0] ?? null)
          : rows;
        return Response.json(data);
      },
    },
  });
  const captureEmail = kind => async args => {
    emails.push({ kind, ...args });
  };
  const mocks = {
    '@/lib/supabase': { supabaseAdmin },
    '@/lib/auth': {
      getUserSession: async () => ({
        id: role === 'STUDENT' ? studentId : tutorId,
        role,
      }),
    },
    '@/lib/admin-permissions': {
      canAccessAdminFeatures: user => user.role === 'ADMIN',
      canAccessTutorFeatures: user => user.role === 'TUTOR',
    },
    '@/lib/student-access': {
      getEffectiveStudentAccess: async () => ({
        effectiveStudentId: studentId,
      }),
    },
    '@/lib/session-participants': {
      syncSessionParticipants: async () => ({ error: null }),
      getSessionParticipantsMap: async () => ({ participantsMap: new Map() }),
      mergeSessionStudentIds: () => [studentId],
    },
    '@/lib/mercure': { publishUserMercureUpdate: async () => {} },
    '@/lib/registration-emails': {
      sendTutorNewBookingRequestEmail: captureEmail('booking'),
      sendStudentSessionDecisionEmail: captureEmail('decision'),
      sendStudentSessionCancelledEmail: captureEmail('student-cancellation'),
      sendTutorSessionCancelledEmail: captureEmail('tutor-cancellation'),
    },
  };
  mocks['@/lib/api-access'] = loadModule(
    'lib/api-access.ts',
    {
      'server-only': {},
      '@/lib/auth': { getUserSession: async () => null },
    },
    { URL }
  );
  mocks['@/lib/session-decisions'] = loadModule(
    'lib/session-decisions.ts',
    mocks
  );
  mocks['@/lib/notification-sessions'] = loadModule(
    'lib/notification-sessions.ts',
    mocks
  );
  const route = loadModule(path, mocks);
  return { route, writes, notifications, emails };
}

const request = body =>
  new Request('https://sikaschool.example/api/test', {
    method: 'POST',
    headers: {
      Origin: 'https://sikaschool.example',
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(body),
  });
const cases = [
  {
    label: 'first name including accents and a hyphen',
    names: { first_name: 'Élise-Marie', last_name: 'NomConfidentiel' },
    expected: 'Élise-Marie',
  },
  {
    label: 'last name when first name is null',
    names: { first_name: null, last_name: 'NomDeRepli' },
    expected: 'NomDeRepli',
  },
  {
    label: 'fallback when names are empty',
    names: { first_name: '', last_name: '' },
    expected: null,
  },
  {
    label: 'fallback when names are null',
    names: { first_name: null, last_name: null },
    expected: null,
  },
];

function assertName(notification, expected, field) {
  assert.ok(notification.message.includes(expected), notification.message);
  assert.doesNotMatch(notification.message, /undefined|null|NomConfidentiel/);
  if (field) assert.equal(notification.data[field], expected);
}

for (const { label, names, expected } of cases) {
  test('SK-012 slots: ' + label, async () => {
    const api = setup('app/api/leads/first-session-slots/route.ts', names);
    const response = await api.route.GET({
      nextUrl: new URL(
        'https://sikaschool.example/api/slots?subject=' +
          encodeURIComponent(subject)
      ),
    });
    assert.equal(response.status, 200);
    const { slots } = await response.json();
    assert.ok(slots.length > 0);
    for (const slot of slots) {
      assert.equal(slot.tutorName, expected ?? 'Tuteur SikaSchool');
      assert.equal(slot.tutorId, tutorId);
      assert.equal(slot.duration, 60);
    }
    assert.equal(api.writes.length, 0);
  });

  for (const campaign of [undefined, 'back_to_school']) {
    test(
      'SK-012 first booking ' + (campaign || 'trial') + ': ' + label,
      async () => {
        const api = setup('app/api/leads/first-session-slots/route.ts', names);
        const response = await api.route.POST(
          request({
            email: 'student@example.test',
            subject,
            tutorId,
            startedAt,
            campaign,
          })
        );
        assert.equal(response.status, 200);
        assert.equal((await response.json()).sessionId, sessionId);
        assert.equal(api.notifications.length, 2);
        assert.equal(api.notifications[0].user_id, tutorId);
        assertName(
          api.notifications[0],
          expected ?? 'student@example.test',
          'student_name'
        );
        assert.equal(api.notifications[1].user_id, studentId);
        assertName(
          api.notifications[1],
          expected ?? 'votre tuteur',
          'tutor_name'
        );
        assert.equal(api.emails.length, 1);
        assert.equal(
          api.emails[0].studentName,
          expected ?? 'student@example.test'
        );
        assert.equal(api.emails[0].tutorEmail, 'tutor@example.test');
      }
    );
  }

  test('SK-012 session request: ' + label, async () => {
    const api = setup('app/api/sessions/route.ts', names, { role: 'STUDENT' });
    const response = await api.route.POST(
      request({ tutorId, subject, duration: 60, startedAt })
    );
    assert.equal(response.status, 200);
    assert.equal((await response.json()).id, sessionId);
    assert.equal(api.notifications.length, 1);
    assert.equal(api.notifications[0].user_id, tutorId);
    assertName(api.notifications[0], expected ?? 'Un étudiant', 'student_name');
    assert.equal(api.emails.length, 1);
    assert.equal(api.emails[0].studentName, expected ?? 'Un étudiant');
    assert.equal(api.emails[0].tutorEmail, 'tutor@example.test');
  });

  test('SK-012 admin modification: ' + label, async () => {
    const api = setup('app/api/admin/sessions/[sessionId]/route.ts', names, {
      role: 'ADMIN',
    });
    const response = await api.route.PUT(
      request({
        student_id: studentId,
        tutor_id: tutorId,
        subject: 'Chimie',
        status: 'SCHEDULED',
        duration_minutes: 90,
      }),
      { params: Promise.resolve({ sessionId }) }
    );
    assert.equal(response.status, 200);
    assert.equal(api.notifications.length, 1);
    assert.equal(api.notifications[0].user_id, studentId);
    assert.equal(api.notifications[0].data.session_id, sessionId);
    assertName(api.notifications[0], expected ?? 'votre tuteur');
  });

  for (const role of ['STUDENT', 'TUTOR']) {
    test('SK-012 cancellation by ' + role + ': ' + label, async () => {
      const api = setup('app/api/sessions/cancel/route.ts', names, { role });
      const response = await api.route.PATCH(
        request({ sessionId, reason: 'Indisponibilité' })
      );
      assert.equal(response.status, 200);
      assert.equal(
        (await response.json()).cancelledBy,
        expected ?? 'Un utilisateur'
      );
      assert.equal(api.notifications.length, 1);
      assertName(api.notifications[0], expected ?? 'Un utilisateur');
      assert.equal(
        api.notifications[0].user_id,
        role === 'STUDENT' ? tutorId : studentId
      );
      assert.equal(
        api.notifications[0].data.cancelled_by,
        role === 'STUDENT' ? studentId : tutorId
      );
      assert.equal(api.emails.length, 1);
      assert.equal(
        api.emails[0][role === 'STUDENT' ? 'cancelledByName' : 'tutorName'],
        expected ?? 'Un utilisateur'
      );
      assert.equal(
        api.writes.find(write => write.table === 'sessions').body.status,
        'CANCELLED'
      );
    });
  }

  for (const [path, actions, idField] of [
    [
      'app/api/tutor/notifications/route.ts',
      ['CONFIRM', 'DECLINE'],
      'notificationId',
    ],
    [
      'app/api/tutor/sessions/action/route.ts',
      ['ACCEPT', 'REJECT'],
      'sessionId',
    ],
  ]) {
    for (const action of actions) {
      test('SK-012 ' + path + ' ' + action + ': ' + label, async () => {
        const api = setup(path, names);
        const response = await api.route.PATCH(
          request({
            [idField]:
              idField === 'notificationId' ? 'notification-test' : sessionId,
            action,
          })
        );
        assert.equal(response.status, 200);
        assert.equal(api.notifications.length, 1);
        assert.equal(api.notifications[0].user_id, studentId);
        assertName(
          api.notifications[0],
          expected ?? 'Votre tuteur',
          'tutor_name'
        );
        assert.equal(api.emails.length, 1);
        assert.equal(api.emails[0].tutorName, expected ?? 'Votre tuteur');
        assert.equal(api.emails[0].studentEmail, 'student@example.test');
        const accepted = ['CONFIRM', 'ACCEPT'].includes(action);
        assert.equal(api.emails[0].action, accepted ? 'ACCEPTED' : 'REJECTED');
        assert.equal(
          api.writes.find(write => write.table === 'sessions').body.status,
          accepted ? 'SCHEDULED' : 'CANCELLED'
        );
      });
    }
  }
}

test('SK-012 missing optional tutor relation uses the slot fallback', async () => {
  const api = setup(
    'app/api/leads/first-session-slots/route.ts',
    {},
    { missingProfile: true }
  );
  const response = await api.route.GET({
    nextUrl: new URL(
      'https://sikaschool.example/api/slots?subject=Mathématiques'
    ),
  });
  assert.equal(response.status, 200);
  const { slots } = await response.json();
  assert.ok(slots.length > 0);
  assert.ok(slots.every(slot => slot.tutorName === 'Tuteur SikaSchool'));
});

test('SK-012 missing student profile uses a neutral booking label', async () => {
  const api = setup(
    'app/api/sessions/route.ts',
    {},
    { role: 'STUDENT', missingProfile: true }
  );
  const response = await api.route.POST(
    request({ tutorId, subject, duration: 60, startedAt })
  );
  assert.equal(response.status, 200);
  assertName(api.notifications[0], 'Un étudiant', 'student_name');
});
