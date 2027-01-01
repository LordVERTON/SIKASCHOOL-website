import assert from 'node:assert/strict';
import test from 'node:test';
import { createClient } from '@supabase/supabase-js';
import { loadModule } from './test-module.mjs';

const millyId = '11111111-1111-4111-8111-111111111111';
const danielId = '22222222-2222-4222-8222-222222222222';
const studentId = '33333333-3333-4333-8333-333333333333';
const subject = 'Mathématiques';
const startedAt = '2030-01-07T12:00:00.000Z';
const tutors = [
  {
    id: 'milly-profile',
    user_id: millyId,
    subjects: [subject],
    users: { first_name: 'Milly', last_name: 'Test' },
  },
  {
    id: 'daniel-profile',
    user_id: danielId,
    subjects: [subject],
    users: { first_name: 'Daniel', last_name: 'VERTON' },
  },
];
class FixedDate extends Date {
  constructor(...args) {
    super(...(args.length ? args : ['2030-01-07T08:00:00.000Z']));
  }
  static now() {
    return Date.parse('2030-01-07T08:00:00.000Z');
  }
}

function setup({ busy = [] } = {}) {
  const writes = [];
  const emails = [];
  let emailFinished = false;
  let reads = 0;
  const db = createClient('https://database.example', 'test-key', {
    auth: { persistSession: false, autoRefreshToken: false },
    global: {
      fetch: async (input, options) => {
        const url = new URL(input);
        const table = url.pathname.split('/').at(-1);
        const method = options.method || 'GET';
        const body = options.body ? JSON.parse(options.body) : null;
        if (method !== 'GET') {
          writes.push({ table, body });
          if (table === 'sessions') {
            const columns = [
              'student_id',
              'tutor_id',
              'level',
              'subject',
              'started_at',
              'duration_minutes',
              'session_type',
              'status',
            ];
            assert.equal(
              body.session_type,
              'NOTA',
              'Unsupported production lesson format'
            );
            for (const column of Object.keys(body))
              assert.ok(
                columns.includes(column),
                'Unknown production sessions column: ' + column
              );
            return Response.json({ id: 'trial-session' });
          }
          return new Response(null, { status: 204 });
        }
        reads++;
        if (table === 'tutors') return Response.json(tutors);
        if (table === 'sessions') {
          let rows = busy;
          for (const [field, condition] of url.searchParams) {
            if (field === 'started_at' && condition.startsWith('gte.'))
              rows = rows.filter(row => row.started_at >= condition.slice(4));
            if (field === 'started_at' && condition.startsWith('lt.'))
              rows = rows.filter(row => row.started_at < condition.slice(3));
          }
          return Response.json(rows);
        }
        if (table === 'profiles') {
          const row = url.searchParams.has('email')
            ? {
                id: studentId,
                first_name: 'Recette',
                last_name: 'Test',
                email: 'student@example.test',
              }
            : {
                id: danielId,
                first_name: 'Daniel',
                last_name: 'VERTON',
                email: 'daniel@example.test',
              };
          return Response.json(row);
        }
        assert.fail('Unexpected table: ' + table);
      },
    },
  });
  const api = loadModule(
    'app/api/leads/first-session-slots/route.ts',
    {
      '@/lib/supabase': { supabaseAdmin: db },
      '@/lib/session-participants': {
        syncSessionParticipants: async () => ({ error: null }),
      },
      '@/lib/registration-emails': {
        sendTutorNewBookingRequestEmail: async payload => {
          emails.push(payload);
          await new Promise(resolve => setTimeout(resolve, 5));
          emailFinished = true;
        },
      },
    },
    { Date: FixedDate }
  );
  return {
    api,
    writes,
    emails,
    get emailFinished() {
      return emailFinished;
    },
    get reads() {
      return reads;
    },
  };
}
const getRequest = params => ({
  nextUrl: new URL(
    'https://sikaschool.example/api/leads/first-session-slots?' +
      new URLSearchParams({ subject, ...params })
  ),
});
const bookRequest = overrides =>
  new Request('https://sikaschool.example/api/leads/first-session-slots', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      email: 'student@example.test',
      subject,
      tutorId: danielId,
      startedAt,
      ...overrides,
    }),
  });

test('public slots include every available tutor at a shared time', async () => {
  const state = setup();
  const response = await state.api.GET(getRequest());
  assert.equal(response.status, 200);
  const data = await response.json();
  assert.equal(data.slots.length, 24);
  const firstTime = data.slots[0].startedAt;
  assert.deepEqual(
    data.slots
      .filter(slot => slot.startedAt === firstTime)
      .map(slot => slot.tutorId),
    [millyId, danielId]
  );
  assert.deepEqual(data.tutors, [
    { id: millyId, name: 'Milly Test' },
    { id: danielId, name: 'Daniel VERTON' },
  ]);
  assert.equal(state.writes.length, 0);
});

test('explicit tutor filter includes Daniel beyond the first tutor and retains all choices', async () => {
  const state = setup();
  const response = await state.api.GET(getRequest({ tutorId: danielId }));
  const data = await response.json();
  assert.equal(response.status, 200);
  assert.equal(data.slots.length, 24);
  assert.ok(data.slots.every(slot => slot.tutorId === danielId));
  assert.equal(data.tutors.length, 2);
  assert.equal(state.writes.length, 0);
});

test('tutor filtering does not offer a busy slot', async () => {
  const state = setup({
    busy: [
      {
        tutor_id: danielId,
        started_at: startedAt,
        duration_minutes: 60,
        status: 'SCHEDULED',
      },
    ],
  });
  const data = await (
    await state.api.GET(getRequest({ tutorId: danielId }))
  ).json();
  assert.ok(data.slots.length > 0);
  assert.ok(
    data.slots.every(
      slot => slot.tutorId === danielId && slot.startedAt !== startedAt
    )
  );
});

test('invalid tutor filter is rejected before database access', async () => {
  const state = setup();
  assert.equal(
    (await state.api.GET(getRequest({ tutorId: 'invalid' }))).status,
    400
  );
  assert.equal(state.reads, 0);
});

test('unavailable tutor filter does not substitute a different tutor', async () => {
  const state = setup();
  const data = await (
    await state.api.GET(getRequest({ tutorId: studentId }))
  ).json();
  assert.equal(data.slots.length, 0);
  assert.equal(state.writes.length, 0);
});

test('trial booking uses production columns and finishes the tutor email before responding', async () => {
  const state = setup();
  const response = await state.api.POST(bookRequest());
  assert.equal(response.status, 200);
  assert.equal((await response.json()).sessionId, 'trial-session');
  const session = state.writes.find(write => write.table === 'sessions').body;
  assert.equal(session.tutor_id, danielId);
  assert.equal(session.session_type, 'NOTA');
  assert.equal(session.level, 'Première séance gratuite');
  assert.equal(session.status, 'PENDING');
  const assignment = state.writes.find(
    write => write.table === 'tutor_student_assignments'
  ).body;
  assert.equal(assignment.tutor_id, danielId);
  assert.equal(assignment.student_id, studentId);
  assert.equal(state.emails.length, 1);
  assert.equal(state.emailFinished, true);
});

test('an occupied requested time returns 409 without assignment, session or notification writes', async () => {
  const state = setup({
    busy: [
      {
        tutor_id: danielId,
        started_at: startedAt,
        duration_minutes: 60,
        status: 'SCHEDULED',
      },
    ],
  });
  assert.equal((await state.api.POST(bookRequest())).status, 409);
  assert.equal(state.writes.length, 0);
  assert.equal(state.emails.length, 0);
});
