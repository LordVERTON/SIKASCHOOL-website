/* eslint-disable no-console -- CLI test results */
// Local Docker database only. Every fixture is generated for this run and removed.
import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { randomUUID } from 'node:crypto';

const exec = promisify(execFile);
const container = process.env.LOCAL_DB_CONTAINER || 'supabase_db_sikaschool';
if (!/^supabase_db_[a-zA-Z0-9_-]+$/.test(container))
  throw new Error('Local container required');
const student = randomUUID();
const refundStudent = randomUUID();
const suffix = randomUUID().replaceAll('-', '');
const literal = value => `'${String(value).replaceAll("'", "''")}'`;
async function sql(query) {
  const { stdout } = await exec('docker', [
    'exec',
    '-i',
    container,
    'psql',
    '-X',
    '-U',
    'postgres',
    '-d',
    'postgres',
    '-v',
    'ON_ERROR_STOP=1',
    '-tA',
    '-c',
    query,
  ]);
  return stdout.trim();
}
function payment(source, kind = 'PACK', sessions = 8, studentId = student) {
  return {
    student_id: studentId,
    stripe_checkout_session:
      kind === 'SUBSCRIPTION' ? null : `cs_${suffix}_${source}`,
    stripe_invoice_id:
      kind === 'SUBSCRIPTION' ? `in_${suffix}_${source}` : null,
    plan_id: 'test_only',
    kind,
    level: 'COLLEGE',
    sessions_count: sessions,
    amount_cents: 14400,
    currency: 'EUR',
    paid_at: new Date().toISOString(),
  };
}
const applyTo = (studentId, event, data) =>
  `select * from public.apply_stripe_payment(${literal(`evt_${suffix}_${event}`)}, ${literal(JSON.stringify(data))}::jsonb)`;
const apply = (event, data) => applyTo(student, event, data);
try {
  await sql(`begin;
    insert into auth.users (id, email) values
      ('${student}', 'roadmap-${suffix}@example.invalid'),
      ('${refundStudent}', 'roadmap-refund-${suffix}@example.invalid');
    insert into public.profiles (id, email, first_name, last_name, role)
      values
        ('${student}', 'roadmap-${suffix}@example.invalid', 'Test', 'Roadmap', 'STUDENT'),
        ('${refundStudent}', 'roadmap-refund-${suffix}@example.invalid', 'Test', 'Refund', 'STUDENT')
      on conflict (id) do update set role = 'STUDENT';
    commit;`);
  assert.equal(
    await sql(
      "select has_function_privilege('anon', 'public.apply_stripe_payment(text,jsonb)', 'execute')"
    ),
    'f'
  );
  assert.equal(
    await sql(
      "select has_function_privilege('authenticated', 'public.apply_stripe_payment(text,jsonb)', 'execute')"
    ),
    'f'
  );
  assert.equal(
    await sql(
      "select has_function_privilege('service_role', 'public.apply_stripe_payment(text,jsonb)', 'execute')"
    ),
    't'
  );
  const pack = payment('same_pack');
  const results = await Promise.all(
    Array.from({ length: 12 }, () => sql(apply('same_event', pack)))
  );
  assert.equal(results.filter(result => result.endsWith('|t')).length, 1);
  assert.equal(results.filter(result => result.endsWith('|f')).length, 11);
  console.log('PASS: 12 concurrent replays, exactly one attribution');
  const invoice = payment('same_invoice', 'SUBSCRIPTION', 4);
  const invoices = await Promise.all(
    ['invoice_paid', 'invoice_succeeded'].map(event =>
      sql(apply(event, invoice))
    )
  );
  assert.equal(invoices.filter(result => result.endsWith('|t')).length, 1);
  console.log(
    'PASS: distinct event types for one invoice, exactly one attribution'
  );
  await Promise.all(
    Array.from({ length: 10 }, (_, i) =>
      sql(apply(`separate_${i}`, payment(`separate_${i}`, 'SESSION', 1)))
    )
  );
  assert.equal(
    await sql(
      `select remaining_sessions || '|' || total_purchased from public.student_credits where student_id = '${student}'`
    ),
    '22|22'
  );
  assert.equal(
    await sql(
      `select sum(delta) from public.student_credit_ledger where student_id = '${student}'`
    ),
    '22'
  );
  assert.equal(
    await sql(
      `select count(*) from public.payments where student_id = '${student}'`
    ),
    '12'
  );
  console.log(
    'PASS: concurrent distinct purchases, ledger and balance reconcile (22 credits)'
  );
  // A failure after payment and ledger insertion must roll both back.
  await sql(`begin;
    create function pg_temp.reject_test_balance() returns trigger language plpgsql as $$
      begin if new.student_id = '${student}' then raise check_violation; end if; return new; end $$;
    create trigger roadmap_test_failure before insert or update on public.student_credits
      for each row execute function pg_temp.reject_test_balance();
    do $$ begin
      begin
        perform public.apply_stripe_payment(${literal(`evt_${suffix}_rollback`)}, ${literal(JSON.stringify(payment('rollback')))}::jsonb);
        raise exception 'Expected failure';
      exception when check_violation then null; end;
      if exists(select 1 from public.payments where stripe_checkout_session = 'cs_${suffix}_rollback')
        or exists(select 1 from public.student_credit_ledger where stripe_event_id = 'evt_${suffix}_rollback') then
        raise exception 'Partial transaction escaped rollback';
      end if;
    end $$;
    rollback;`);
  assert.ok((await sql(apply('rollback', payment('rollback')))).endsWith('|t'));
  console.log(
    'PASS: forced balance failure rolls back payment/ledger; retry succeeds'
  );
  // An old PAID payment without reference cannot safely be replayed.
  await sql(`insert into public.payments (student_id, stripe_checkout_session, plan_id, kind, level, sessions_count, amount_cents, status)
    values ('${student}', 'cs_${suffix}_legacy', 'test_only', 'PACK', 'COLLEGE', 8, 14400, 'PAID')`);
  await assert.rejects(
    sql(apply('legacy', payment('legacy'))),
    /Legacy payment requires reconciliation/
  );
  console.log(
    'PASS: legacy paid payment requires reconciliation instead of silent recredit'
  );
  await assert.rejects(
    sql(apply('invalid', { ...payment('invalid'), sessions_count: -1 })),
    /Invalid Stripe/
  );
  console.log('PASS: invalid credit amount rejected');

  for (const fn of [
    'apply_stripe_refund(text,uuid,jsonb,boolean)',
    'record_stripe_failed_invoice(text,jsonb)',
  ]) {
    for (const role of ['anon', 'authenticated'])
      assert.equal(
        await sql(
          `select has_function_privilege('${role}', 'public.${fn}', 'execute')`
        ),
        'f'
      );
    assert.equal(
      await sql(
        `select has_function_privilege('service_role', 'public.${fn}', 'execute')`
      ),
      't'
    );
  }
  console.log('PASS: refund and failed-invoice RPCs are service-role only');

  const failedInvoiceId = `in_${suffix}_failed_invoice`;
  const failedInvoice = {
    ...payment('failed_invoice', 'SUBSCRIPTION', 4, refundStudent),
    stripe_invoice_id: failedInvoiceId,
    stripe_subscription_id: `sub_${suffix}_failed_invoice`,
  };
  const failedEvent = literal(`evt_${suffix}_failed_invoice`);
  const recordFailed = () =>
    sql(
      `select * from public.record_stripe_failed_invoice(${failedEvent}, ${literal(JSON.stringify(failedInvoice))}::jsonb)`
    );
  assert.ok((await recordFailed()).endsWith('|t'));
  assert.ok((await recordFailed()).endsWith('|t'));
  assert.equal(
    await sql(
      `select count(*) from public.payments where student_id = '${refundStudent}' and stripe_invoice_id = '${failedInvoiceId}'`
    ),
    '1'
  );
  assert.equal(
    await sql(
      `select status from public.payments where student_id = '${refundStudent}' and stripe_invoice_id = '${failedInvoiceId}'`
    ),
    'FAILED'
  );
  assert.equal(
    await sql(
      `select count(*) from public.student_credit_ledger where student_id = '${refundStudent}'`
    ),
    '0'
  );
  assert.equal(
    await sql(
      `select count(*) from public.student_credits where student_id = '${refundStudent}'`
    ),
    '0'
  );
  console.log(
    'PASS: failed invoice is recorded once without credits, even on replay'
  );

  const refundIntent = `pi_${suffix}_refund_pack`;
  const refundCharge = `ch_${suffix}_refund_pack`;
  const refundPack = {
    ...payment('refund_pack', 'PACK', 10, refundStudent),
    stripe_payment_intent: refundIntent,
  };
  assert.ok(
    (await sql(applyTo(refundStudent, 'refund_pack', refundPack))).endsWith(
      '|t'
    )
  );
  const refundPaymentId = await sql(
    `select id from public.payments where student_id = '${refundStudent}' and stripe_checkout_session = 'cs_${suffix}_refund_pack'`
  );
  const refund = (event, data) =>
    sql(
      `select * from public.apply_stripe_refund(${literal(`evt_${suffix}_${event}`)}, ${literal(refundPaymentId)}::uuid, ${literal(JSON.stringify(data))}::jsonb)`
    );
  const refundData = (total, extra = {}) => ({
    stripe_payment_intent: refundIntent,
    stripe_charge_id: refundCharge,
    amount_cents: 14400,
    refunded_amount_cents: total,
    currency: 'EUR',
    ...extra,
  });
  const refundLedger = () =>
    sql(
      `select count(*) || '|' || sum(delta) from public.student_credit_ledger where student_id = '${refundStudent}' and reason = 'STRIPE_REFUND'`
    );
  const refundCredits = () =>
    sql(
      `select remaining_sessions || '|' || total_purchased || '|' || total_refunded from public.student_credits where student_id = '${refundStudent}' and level = 'COLLEGE'`
    );
  const refundPayment = () =>
    sql(
      `select status || '|' || refunded_amount_cents || '|' || refunded_sessions from public.payments where id = '${refundPaymentId}'`
    );

  assert.ok(
    (await refund('refund_partial_30', refundData(4320))).endsWith('|t|3')
  );
  assert.equal(await refundPayment(), 'PARTIALLY_REFUNDED|4320|3');
  assert.equal(await refundCredits(), '7|10|3');
  assert.equal(await refundLedger(), '1|-3');
  assert.ok(
    (await refund('refund_partial_30', refundData(4320))).endsWith('|f|0')
  );
  assert.equal(await refundLedger(), '1|-3');
  assert.ok(
    (await refund('refund_partial_55', refundData(7920))).endsWith('|t|2')
  );
  assert.equal(await refundPayment(), 'PARTIALLY_REFUNDED|7920|5');
  assert.equal(await refundCredits(), '5|10|5');
  assert.equal(await refundLedger(), '2|-5');
  assert.ok((await refund('refund_full', refundData(14400))).endsWith('|t|5'));
  assert.equal(await refundPayment(), 'REFUNDED|14400|10');
  assert.equal(await refundCredits(), '0|10|10');
  assert.equal(await refundLedger(), '3|-10');
  console.log(
    'PASS: cumulative partial refunds round down, replay is idempotent, full refund revokes all sessions'
  );

  await assert.rejects(
    refund('refund_invalid', refundData(4320, { amount_cents: 0 })),
    /Invalid Stripe refund contract/
  );
  await assert.rejects(
    refund(
      'refund_mismatch',
      refundData(4320, { stripe_payment_intent: `pi_${suffix}_wrong` })
    ),
    /Refund payment reference mismatch/
  );
  const unreconciledId = await sql(
    `with inserted as (
       insert into public.payments (student_id, stripe_checkout_session, stripe_payment_intent, plan_id, kind, level, sessions_count, amount_cents, currency, status)
       values ('${refundStudent}', 'cs_${suffix}_unreconciled', 'pi_${suffix}_unreconciled', 'test_only', 'PACK', 'COLLEGE', 4, 5760, 'EUR', 'PAID')
       returning id
     ) select id from inserted`
  );
  await assert.rejects(
    sql(
      `select * from public.apply_stripe_refund('evt_${suffix}_unreconciled', '${unreconciledId}'::uuid, ${literal(
        JSON.stringify({
          stripe_payment_intent: `pi_${suffix}_unreconciled`,
          stripe_charge_id: `ch_${suffix}_unreconciled`,
          amount_cents: 5760,
          refunded_amount_cents: 2880,
          currency: 'EUR',
        })
      )}::jsonb)`
    ),
    /Refund requires a reconciled purchase ledger/
  );
  console.log(
    'PASS: invalid refund contract, intent mismatch and unreconciled payment are rejected'
  );

  const capIntent = `pi_${suffix}_refund_cap_pack`;
  const capCharge = `ch_${suffix}_refund_cap_pack`;
  const capPack = {
    ...payment('refund_cap_pack', 'PACK', 8, refundStudent),
    stripe_payment_intent: capIntent,
  };
  assert.ok(
    (await sql(applyTo(refundStudent, 'refund_cap_pack', capPack))).endsWith(
      '|t'
    )
  );
  const capPaymentId = await sql(
    `select id from public.payments where student_id = '${refundStudent}' and stripe_checkout_session = 'cs_${suffix}_refund_cap_pack'`
  );
  await sql(
    `update public.student_credits set remaining_sessions = 3 where student_id = '${refundStudent}' and level = 'COLLEGE'`
  );
  const capRefund = (event, total, approval = false) =>
    sql(
      `select * from public.apply_stripe_refund(${literal(`evt_${suffix}_${event}`)}, ${literal(capPaymentId)}::uuid, ${literal(
        JSON.stringify({
          stripe_payment_intent: capIntent,
          stripe_charge_id: capCharge,
          amount_cents: 14400,
          refunded_amount_cents: total,
          currency: 'EUR',
        })
      )}::jsonb, ${approval})`
    );
  const capPayment = () =>
    sql(
      `select status || '|' || refunded_amount_cents || '|' || refunded_sessions from public.payments where id = '${capPaymentId}'`
    );
  const capLedger = () =>
    sql(
      `select count(*) || '|' || coalesce(sum(delta), 0) from public.student_credit_ledger where payment_id = '${capPaymentId}' and reason = 'STRIPE_REFUND'`
    );
  await assert.rejects(
    capRefund('refund_cap_72_unapproved', 7200),
    /Refund exceeds remaining credits; manual approval required/
  );
  assert.equal(await capPayment(), 'PAID|0|0');
  assert.equal(await refundCredits(), '3|18|10');
  assert.equal(await capLedger(), '0|0');
  assert.ok(
    (await capRefund('refund_cap_72_approved', 7200, true)).endsWith('|t|3')
  );
  assert.equal(await capPayment(), 'PARTIALLY_REFUNDED|7200|4');
  assert.equal(await refundCredits(), '0|18|13');
  assert.equal(await capLedger(), '1|-3');
  assert.ok(
    (await capRefund('refund_cap_72_unapproved', 7200)).endsWith('|f|0')
  );
  assert.equal(await capLedger(), '1|-3');
  await assert.rejects(
    capRefund('refund_cap_144_unapproved', 14400),
    /Refund exceeds remaining credits; manual approval required/
  );
  assert.ok(
    (await capRefund('refund_cap_144_approved', 14400, true)).endsWith('|f|0')
  );
  assert.equal(await capPayment(), 'REFUNDED|14400|8');
  assert.equal(await refundCredits(), '0|18|13');
  assert.equal(await capLedger(), '1|-3');
  const nextPack = {
    ...payment('refund_cap_next_pack', 'PACK', 5, refundStudent),
    stripe_payment_intent: `pi_${suffix}_refund_cap_next_pack`,
  };
  assert.ok(
    (
      await sql(applyTo(refundStudent, 'refund_cap_next_pack', nextPack))
    ).endsWith('|t')
  );
  assert.equal(await refundCredits(), '5|23|13');
  console.log(
    'PASS: refund above remaining credits requires manual approval, caps revocation at available credits and never creates debt'
  );

  const paidInvoice = {
    ...payment('paid_invoice', 'SUBSCRIPTION', 4, refundStudent),
    level: 'LYCEE',
    stripe_payment_intent: `pi_${suffix}_paid_invoice`,
    stripe_subscription_id: `sub_${suffix}_paid_invoice`,
  };
  assert.ok(
    (await sql(applyTo(refundStudent, 'paid_invoice', paidInvoice))).endsWith(
      '|t'
    )
  );
  const lateFailed = await sql(
    `select * from public.record_stripe_failed_invoice('evt_${suffix}_late_failed', ${literal(JSON.stringify(paidInvoice))}::jsonb)`
  );
  assert.ok(lateFailed.endsWith('|f'));
  assert.equal(
    await sql(
      `select status from public.payments where student_id = '${refundStudent}' and stripe_invoice_id = '${paidInvoice.stripe_invoice_id}'`
    ),
    'PAID'
  );
  assert.equal(
    await sql(
      `select remaining_sessions || '|' || total_purchased from public.student_credits where student_id = '${refundStudent}' and level = 'LYCEE'`
    ),
    '4|4'
  );
  assert.equal(
    await sql(
      `select sum(delta) from public.student_credit_ledger where student_id = '${refundStudent}' and level = 'LYCEE'`
    ),
    '4'
  );
  console.log(
    'PASS: late failed invoice cannot downgrade a PAID subscription invoice'
  );
} finally {
  // Only UUIDs generated above are touched; never resets the local database.
  await sql(
    `begin;
    delete from public.student_credit_ledger where student_id in ('${student}', '${refundStudent}');
    delete from public.payments where student_id in ('${student}', '${refundStudent}');
    delete from public.student_credits where student_id in ('${student}', '${refundStudent}');
    delete from public.profiles where id in ('${student}', '${refundStudent}');
    delete from auth.users where id in ('${student}', '${refundStudent}');
    commit;`
  );
}
