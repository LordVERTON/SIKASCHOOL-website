/* eslint-disable no-console -- Local integration test report */
// Dedicated disposable PostgreSQL 17 container, no host port, no existing volume.
// Replays every project migration and checks both historical schema variants.
import assert from 'node:assert/strict';
import { execFile, spawn } from 'node:child_process';
import { promisify } from 'node:util';
import { readFile, readdir } from 'node:fs/promises';
import { randomUUID } from 'node:crypto';

const exec = promisify(execFile);
const container = `sikaschool-access-test-${randomUUID()}`;
const password = randomUUID();
const id = n => `10000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const admin = id(1),
  parent = id(2),
  otherParent = id(3),
  student = id(4),
  otherStudent = id(5),
  tutor = id(6),
  outsider = id(7);
const literal = value => `'${String(value).replaceAll("'", "''")}'`;
const migration = path =>
  readFile(new URL(`../supabase/migrations/${path}`, import.meta.url), 'utf8');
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
    let stdout = '',
      stderr = '';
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
const approve = (p = parent, s = student, actor = admin) =>
  `SET ROLE service_role; SELECT public.approve_family_link('${actor}', '${p}', '${s}', 'Dossier de test validé');`;
const createThread = (actor = tutor, member = tutor, recipients = [student]) =>
  `SET ROLE service_role; SELECT public.create_authorized_message_thread('${actor}', '${member}', ARRAY[${recipients.map(literal).join(',')}]::uuid[], 'Cours', 'Bonjour');`;
const asUser = (user, query) =>
  `SET ROLE authenticated; SET request.jwt.claim.sub = '${user}'; ${query}`;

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
      'sikaschool.test=access-control',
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
      // initdb's temporary server accepts socket connections before the final
      // restart. TCP readiness avoids racing that intermediate server.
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
  const migrationFiles = (
    await readdir(new URL('../supabase/migrations/', import.meta.url))
  )
    .filter(file => /^\d{14}_.*\.sql$/.test(file))
    .sort();
  for (const file of migrationFiles) await sql(await migration(file));
  // This old pending migration must also work when caught up after users was
  // renamed to profiles, preserving the same constraints as a clean replay.
  await sql(await migration('20260605131500_link_reviews_to_students.sql'));
  assert.equal(
    await sql(
      "SELECT count(*) FROM pg_constraint WHERE conrelid='public.reviews'::regclass AND confrelid='public.profiles'::regclass AND contype='f'"
    ),
    '2'
  );
  console.log(
    `PASS: all ${migrationFiles.length} migrations replayed; review links valid before and after the Auth rename (Auth tables/uid shim only)`
  );
  const people = [
    [admin, 'ADMIN'],
    [parent, 'PARENT'],
    [otherParent, 'PARENT'],
    [student, 'STUDENT'],
    [otherStudent, 'STUDENT'],
    [tutor, 'TUTOR'],
    [outsider, 'TUTOR'],
  ];
  for (const [user, role] of people) {
    await sql(
      `INSERT INTO auth.users(id,email) VALUES('${user}','${user}@example.invalid'); UPDATE public.profiles SET role = '${role}' WHERE id = '${user}';`
    );
  }
  await sql(`INSERT INTO public.students(user_id) VALUES('${student}'),('${otherStudent}');
    INSERT INTO public.tutor_student_assignments(tutor_id,student_id,is_active) VALUES('${tutor}','${student}',true);`);
  const accentMigration = await migration(
    '20261021120000_restore_french_accents.sql'
  );
  await sql(`BEGIN;
    ALTER TABLE public.sessions ALTER COLUMN topics_covered TYPE text[] USING CASE WHEN topics_covered IS NULL THEN NULL ELSE string_to_array(topics_covered::text, ', ') END;
    INSERT INTO public.sessions(id,student_id,tutor_id,session_type,level,subject,status,started_at,topics_covered) VALUES
      ('50000000-0000-4000-8000-000000000001','${student}','${tutor}','NOTA','COLLEGE','Cours','SCHEDULED',now(),ARRAY['Fonctions derivees','Variations']),
      ('${id(20)}','${student}','${tutor}','NOTA','COLLEGE','Cours','SCHEDULED',now(),ARRAY['Fonctions derivees','Variations']);
    ${accentMigration}
    DO $$ BEGIN
      IF (SELECT topics_covered FROM public.sessions WHERE id='50000000-0000-4000-8000-000000000001') IS DISTINCT FROM ARRAY['Fonctions dérivées','Variations']
        OR (SELECT topics_covered FROM public.sessions WHERE id='${id(20)}') IS DISTINCT FROM ARRAY['Fonctions derivees','Variations'] THEN
        RAISE EXCEPTION 'Array accent correction escaped its exact demo scope';
      END IF;
    END $$;
    ALTER TABLE public.sessions ALTER COLUMN topics_covered TYPE text USING array_to_string(topics_covered, ', ');
    UPDATE public.sessions SET topics_covered='Fonctions derivees, Variations' WHERE id='50000000-0000-4000-8000-000000000001';
    ${accentMigration}
    DO $$ BEGIN
      IF (SELECT topics_covered FROM public.sessions WHERE id='50000000-0000-4000-8000-000000000001') IS DISTINCT FROM 'Fonctions dérivées, Variations'
        OR (SELECT topics_covered FROM public.sessions WHERE id='${id(20)}') IS DISTINCT FROM 'Fonctions derivees, Variations' THEN
        RAISE EXCEPTION 'Text accent correction escaped its exact demo scope';
      END IF;
    END $$;
    ROLLBACK;`);
  console.log(
    'PASS: accent migration handles text[] and hosted text topics, preserving non-demo sessions and column types'
  );
  for (const fn of [
    'approve_family_link(uuid,uuid,uuid,text)',
    'create_authorized_message_thread(uuid,uuid,uuid[],text,text)',
    'revoke_user_sessions(uuid)',
  ]) {
    for (const role of ['anon', 'authenticated'])
      assert.equal(
        await sql(
          `SELECT has_function_privilege('${role}','public.${fn}','execute')`
        ),
        'f'
      );
    assert.equal(
      await sql(
        `SELECT has_function_privilege('service_role','public.${fn}','execute')`
      ),
      't'
    );
  }
  await sql(
    `INSERT INTO auth.sessions(id, user_id) VALUES ('${id(90)}', '${tutor}');`
  );
  assert.equal(
    await sql(
      `SET ROLE service_role; SELECT public.revoke_user_sessions('${tutor}');`
    ),
    '1'
  );
  assert.equal(
    await sql(
      `SELECT session_version FROM public.profiles WHERE id = '${tutor}'`
    ),
    '1'
  );
  assert.equal(
    await sql(`SELECT count(*) FROM auth.sessions WHERE user_id = '${tutor}'`),
    '0'
  );
  await assert.rejects(
    sql(
      `SET ROLE service_role; SELECT public.revoke_user_sessions('${id(91)}');`
    ),
    /Profile not found/
  );
  await assert.rejects(
    sql(
      asUser(
        tutor,
        `UPDATE public.profiles SET session_version = session_version + 1 WHERE id = '${tutor}';`
      )
    ),
    /permission denied/
  );
  console.log(
    'PASS: session revocation bumps the profile generation, deletes Supabase sessions and is service-only'
  );
  await assert.rejects(
    sql(approve(parent, student, tutor)),
    /Administrator required/
  );
  await assert.rejects(
    sql(
      asUser(
        parent,
        `UPDATE public.students SET parents_linked = '${parent}' WHERE user_id = '${student}';`
      )
    ),
    /permission denied/
  );
  await assert.rejects(
    sql(`SET ROLE authenticated; SELECT * FROM public.family_link_approvals;`),
    /permission denied/
  );
  console.log(
    'PASS: browser roles cannot link, approve, forge conversations or read approval references'
  );

  // An old link conveys no authority for a new conversation until reviewed.
  await sql(
    `UPDATE public.students SET parents_linked = '${parent}' WHERE user_id = '${student}'`
  );
  await assert.rejects(
    sql(createThread(parent, student, [tutor])),
    /Family membership required/
  );
  await sql(approve());
  await sql(approve());
  assert.equal(
    await sql(`SELECT count(*) FROM public.family_link_approvals`),
    '1'
  );
  await assert.rejects(
    sql(approve(otherParent)),
    /Existing family link preserved/
  );
  await sql(approve(parent, otherStudent));
  assert.equal(
    await sql(
      `SELECT parents_linked FROM public.students WHERE user_id = '${student}'`
    ),
    parent
  );
  console.log(
    'PASS: legacy links require approval; idempotent validation, multiple children and existing links preserved'
  );

  // Same parent / distinct students: both links must survive, without clearing either.
  await sql(
    `UPDATE public.students SET parents_linked = NULL; DELETE FROM public.family_link_approvals;`
  );
  const competingStudents = await Promise.allSettled([
    sql(approve(parent, student)),
    sql(approve(parent, otherStudent)),
  ]);
  assert.equal(
    competingStudents.filter(result => result.status === 'fulfilled').length,
    2
  );
  assert.equal(
    await sql(
      `SELECT count(*) FROM public.students WHERE parents_linked = '${parent}'`
    ),
    '2'
  );
  // Same student / distinct parents: exactly one transaction may win.
  await sql(
    `UPDATE public.students SET parents_linked = NULL; DELETE FROM public.family_link_approvals;`
  );
  const competingParents = await Promise.allSettled([
    sql(approve(parent, student)),
    sql(approve(otherParent, student)),
  ]);
  assert.equal(
    competingParents.filter(result => result.status === 'fulfilled').length,
    1
  );
  assert.equal(
    await sql(`SELECT count(*) FROM public.family_link_approvals`),
    '1'
  );
  console.log(
    'PASS: concurrent children retain both links; competing parents cannot steal a student'
  );

  await sql(
    `UPDATE public.students SET parents_linked = NULL; DELETE FROM public.family_link_approvals;`
  );
  // Force failure after linking: the link itself must roll back.
  await sql(`CREATE FUNCTION public.reject_test_approval() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN RAISE EXCEPTION 'forced approval failure'; END $$;
    CREATE TRIGGER reject_test_approval BEFORE INSERT ON public.family_link_approvals FOR EACH ROW EXECUTE FUNCTION public.reject_test_approval();`);
  await assert.rejects(sql(approve()), /forced approval failure/);
  assert.equal(
    await sql(
      `SELECT count(*) FROM public.students WHERE parents_linked IS NOT NULL`
    ),
    '0'
  );
  await sql(
    `DROP TRIGGER reject_test_approval ON public.family_link_approvals; DROP FUNCTION public.reject_test_approval();`
  );
  await sql(approve());
  console.log('PASS: failed approval audit rolls back the family mutation');

  await assert.rejects(
    sql(createThread(outsider, outsider)),
    /Active assignment required/
  );
  await assert.rejects(
    sql(createThread(tutor, outsider)),
    /Message identity refused/
  );
  await assert.rejects(
    sql(createThread(tutor, tutor, [student, otherStudent])),
    /Active assignment required/
  );
  assert.equal(await sql(`SELECT count(*) FROM public.message_threads`), '0');
  const created = JSON.parse(await sql(createThread()));
  const thread = created.thread.id;
  assert.equal(created.message.sender_id, tutor);
  assert.equal(
    await sql(
      `SELECT count(*) FROM public.message_thread_participants WHERE thread_id = '${thread}'`
    ),
    '2'
  );
  assert.equal(
    await sql(
      `SELECT count(*) FROM public.notifications WHERE data->>'thread_id' = '${thread}'`
    ),
    '1'
  );
  const parentCreated = JSON.parse(
    await sql(createThread(parent, student, [tutor]))
  );
  assert.equal(parentCreated.thread.created_by, parent);
  assert.equal(parentCreated.message.sender_id, student);
  console.log(
    'PASS: assigned participants only, parent approval enforced, actual actor retained as creator'
  );

  await sql(`CREATE FUNCTION public.reject_test_notification() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN RAISE EXCEPTION 'forced notification failure'; END $$;
    CREATE TRIGGER reject_test_notification BEFORE INSERT ON public.notifications FOR EACH ROW EXECUTE FUNCTION public.reject_test_notification();`);
  await assert.rejects(sql(createThread()), /forced notification failure/);
  assert.equal(await sql(`SELECT count(*) FROM public.message_threads`), '2');
  assert.equal(await sql(`SELECT count(*) FROM public.messages`), '2');
  await sql(
    `DROP TRIGGER reject_test_notification ON public.notifications; DROP FUNCTION public.reject_test_notification();`
  );
  console.log(
    'PASS: failed initial notification rolls back conversation, participants and message'
  );

  for (const table of [
    'messages',
    'message_threads',
    'message_thread_participants',
    'profiles',
    'students',
    'user_settings',
    'user_security_challenges',
  ])
    await assert.rejects(
      sql(asUser(tutor, `SELECT count(*) FROM public.${table}`)),
      /permission denied/
    );
  await assert.rejects(
    sql(
      asUser(
        tutor,
        `SELECT count(*) FROM public.messages WHERE thread_id = '${thread}'`
      )
    ),
    /permission denied/
  );
  assert.equal(
    await sql(
      `SET ROLE service_role; SELECT count(*) FROM public.messages WHERE thread_id = '${thread}'`
    ),
    '1'
  );
  await sql(
    `UPDATE public.profiles SET is_active = false WHERE id = '${tutor}'`
  );
  for (const table of [
    'messages',
    'message_threads',
    'message_thread_participants',
  ])
    await assert.rejects(
      sql(asUser(tutor, `SELECT count(*) FROM public.${table}`)),
      /permission denied/
    );
  await assert.rejects(sql(createThread()), /Message identity refused/);
  await assert.rejects(
    sql(
      asUser(
        student,
        `INSERT INTO public.messages(thread_id,sender_id,content) VALUES('${thread}','${tutor}','forged')`
      )
    ),
    /permission denied/
  );
  assert.equal(
    await sql(
      `SET ROLE anon; SELECT has_table_privilege('anon','public.messages','select')`
    ),
    'f'
  );
  console.log(
    'PASS: RLS rejects outsiders and deactivated browser identities; direct message writes denied'
  );
  // Validate reset reproducibility without resetting the developer's database.
  await sql(
    await readFile(new URL('../supabase/seed.sql', import.meta.url), 'utf8')
  );
  const demo = JSON.parse(
    await sql(`SELECT json_build_object(
    'users', (SELECT count(*) FROM auth.users WHERE id::text LIKE '00000000-%'),
    'sessions', (SELECT count(*) FROM public.sessions WHERE id::text LIKE '50000000-%'),
    'payments', (SELECT count(*) FROM public.session_payments),
    'approvals', (SELECT count(*) FROM public.family_link_approvals WHERE student_id::text LIKE '00000000-%')
  )`)
  );
  assert.ok(demo.users >= 19);
  assert.ok(demo.sessions >= 15);
  assert.ok(demo.payments > 0);
  assert.ok(demo.approvals > 0);
  console.log(
    `PASS: canonical demo seed replayed in disposable DB (${demo.users} users, ${demo.sessions} sessions, ${demo.payments} payments, ${demo.approvals} family approvals)`
  );
} finally {
  if (started)
    await exec('docker', ['rm', '--force', container], { windowsHide: true });
}
