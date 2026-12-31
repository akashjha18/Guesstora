import test from 'node:test';
import assert from 'node:assert/strict';

const store = new Map();
globalThis.localStorage = {
  getItem: key => (store.has(key) ? store.get(key) : null),
  setItem: (key, val) => store.set(key, String(val)),
  removeItem: key => store.delete(key),
};
globalThis.window = { dispatchEvent: () => {} };
globalThis.CustomEvent = class {
  constructor(type, init) {
    this.type = type;
    this.detail = init?.detail;
  }
};

const { getOfflineQueue, enqueueOfflineOperation, flushOfflineQueue, clearOfflineQueue } = await import('./offlineQueue.js');

test('quarantines corrupted JSON before returning empty queue', () => {
  store.clear();
  store.set('perkbyte_offline_pos_queue', '{broken-order');
  assert.deepEqual(getOfflineQueue(), []);
  const backupKeys = [...store.keys()].filter(k => k.startsWith('perkbyte_offline_pos_queue_corrupted_'));
  assert.equal(backupKeys.length, 1);
  assert.equal(store.get(backupKeys[0]), '{broken-order');
});

test('supports legacy url field, sends X-Idempotency-Key, and retains failed items', async () => {
  store.clear();
  const q1 = enqueueOfflineOperation({ type: 'CREATE_ORDER', url: '/owner/orders', body: { total: 100 } });
  const q2 = enqueueOfflineOperation({ type: 'CREATE_ORDER', endpoint: '/owner/orders', body: { total: 200 } });
  assert.equal(q1.endpoint, '/owner/orders');
  assert.notEqual(q1.id, q2.id);

  const calls = [];
  const res = await flushOfflineQueue(async (endpoint, opts) => {
    calls.push({ endpoint, idempotencyKey: opts.headers['X-Idempotency-Key'] });
    if (calls.length === 2) throw new Error('Simulated 503');
    return { ok: true };
  });

  assert.equal(res.processed, 1);
  assert.equal(res.failed, 1);
  assert.equal(calls[0].endpoint, '/owner/orders');
  assert.equal(calls[0].idempotencyKey, q1.id);
  assert.equal(getOfflineQueue().length, 1);
  assert.equal(getOfflineQueue()[0].id, q2.id);
  clearOfflineQueue();
});

test('rejects missing apiFn callback and prevents concurrent flushes', async () => {
  store.clear();
  await assert.rejects(() => flushOfflineQueue(), /requires an apiFn callback/);

  enqueueOfflineOperation({ type: 'CREATE_ORDER', endpoint: '/owner/orders', body: { total: 1 } });
  let release;
  const gate = new Promise(resolve => { release = resolve; });
  const first = flushOfflineQueue(async () => { await gate; return { ok: true }; });
  const second = await flushOfflineQueue(async () => ({ ok: true }));
  assert.equal(second.skipped, true);
  release();
  const firstRes = await first;
  assert.equal(firstRes.processed, 1);
  clearOfflineQueue();
});
