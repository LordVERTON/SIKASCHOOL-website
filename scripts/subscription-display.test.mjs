import assert from 'node:assert/strict';
import test from 'node:test';
import { loadModule } from './test-module.mjs';

const labels = loadModule('lib/status-labels.ts');
const { subscriptionDisplay } = loadModule('lib/subscription-display.ts', {
  './status-labels': labels,
});

test('past_due is displayed as payment overdue and never as active', () => {
  const result = subscriptionDisplay({
    status: 'past_due',
    cancel_at_period_end: true,
    current_period_end: '2027-02-01T00:00:00.000Z',
  });
  assert.equal(result.label, 'Paiement en retard');
  assert.equal(result.healthy, false);
  assert.equal(result.paymentRequired, true);
  assert.equal(result.hint, 'Paiement à régulariser depuis le portail');
  assert.equal(result.cancellationDate, '2027-02-01T00:00:00.000Z');
});

test('other payment-required statuses and casing use the same regularization hint', () => {
  for (const status of ['unpaid', 'incomplete', ' PAST_DUE ']) {
    const result = subscriptionDisplay({ status });
    assert.equal(result.healthy, false);
    assert.equal(result.paymentRequired, true);
    assert.equal(result.hint, 'Paiement à régulariser depuis le portail');
  }
  assert.equal(
    subscriptionDisplay({ status: ' PAST_DUE ' }).label,
    'Paiement en retard'
  );
});

test('healthy, canceled and missing subscriptions keep their expected display', () => {
  for (const status of ['active', 'trialing']) {
    const result = subscriptionDisplay({
      status,
      current_period_end: '2027-02-01T00:00:00.000Z',
    });
    assert.equal(result.healthy, true);
    assert.equal(result.paymentRequired, false);
    assert.match(result.hint, /^Prochain prélèvement le /);
  }
  const canceled = subscriptionDisplay({ status: 'canceled' });
  assert.equal(canceled.label, 'Résilié');
  assert.equal(canceled.healthy, false);
  assert.equal(canceled.paymentRequired, false);

  const scheduled = subscriptionDisplay({
    status: 'active',
    cancel_at: '2027-03-01T00:00:00.000Z',
  });
  assert.equal(scheduled.cancellationDate, '2027-03-01T00:00:00.000Z');
  assert.match(scheduled.hint, /^Résiliation prévue le /);

  const none = subscriptionDisplay(null);
  assert.equal(none.label, 'Aucun');
  assert.equal(none.healthy, false);
  assert.equal(none.paymentRequired, false);
  assert.equal(none.hint, 'Choisissez votre formule mensuelle ci-dessous');
});
