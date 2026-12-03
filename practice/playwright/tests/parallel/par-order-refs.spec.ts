import { expect, test } from '../../exercises/parallel/par-order-refs';
import { claimNamespace, placeOrder } from '../../support/par-ledger';

test.describe('order references under parallel runs', { tag: '@exercise' }, () => {
  test.describe.configure({ mode: 'parallel' });

  // module state: every worker process has its own copy
  const namespacesSeenByThisWorker = new Set<string>();

  for (const refund of [
    'full',
    'partial',
    'after capture window',
    'duplicate request',
    'expired',
    'pending',
  ]) {
    test(`refund case: ${refund}`, async ({ orderRef, namespace }) => {
      expect(orderRef).toMatch(/^ORD-[A-Za-z0-9-]{4,80}$/);

      // the order is new: no other test, worker, retry, repeat or earlier run used this reference
      expect(placeOrder(orderRef), `reference ${orderRef} was already used`).toBe('created');

      // the namespace is worker-scoped: every test of this worker sees the same one...
      namespacesSeenByThisWorker.add(namespace);
      expect(namespacesSeenByThisWorker.size, 'the namespace changed inside one worker').toBe(1);
      // ...and no other worker process announced it
      expect(claimNamespace(namespace, process.pid), `namespace ${namespace} used by two workers`).toBe('ok');
    });
  }

  test('the ledger rejects a reference placed twice - what a collision looks like', async ({ orderRef }) => {
    expect(placeOrder(orderRef)).toBe('created');
    expect(placeOrder(orderRef), 'placing the same reference twice must be a duplicate').toBe('duplicate');
  });
});
