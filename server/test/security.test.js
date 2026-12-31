import test from 'node:test';
import assert from 'node:assert/strict';
import { validateLoginRequest } from '../src/validation.js';
import { createRateLimiter, validatePublicOrderPayload } from '../src/security.js';

test('malformed login payloads are rejected', () => {
  assert.throws(() => validateLoginRequest({ email: 'not-an-email', password: 'short' }), /Valid email and password are required\./);
  assert.throws(() => validateLoginRequest({ email: '', password: 'Demo@123' }), /Valid email and password are required\./);
});

test('public order validation accepts valid integer quantities and trims name', () => {
  const result = validatePublicOrderPayload({
    name: '  Asha  ',
    phone: '+91 98765-43210',
    items: [
      { menuItemId: 'item-1', quantity: 2 },
      { menuItemId: 42, quantity: '3' },
    ],
  });
  assert.equal(result.name, 'Asha');
  assert.equal(result.phone, '9876543210');
  assert.equal(result.items.length, 2);
  assert.equal(result.items[1].menuItemId, '42');
  assert.equal(result.items[1].quantity, 3);
});

test('public order validation rejects fractional, infinite, non-positive numeric id, or blank-id items', () => {
  for (const items of [
    [{ menuItemId: 'item-1', quantity: 1.5 }],
    [{ menuItemId: 'item-1', quantity: Infinity }],
    [{ menuItemId: 'item-1', quantity: 0 }],
    [{ menuItemId: '   ', quantity: 1 }],
    [{ menuItemId: 0, quantity: 1 }],
    [{ menuItemId: -5, quantity: 1 }],
    [{ menuItemId: 1.5, quantity: 1 }],
    [{ menuItemId: true, quantity: 1 }],
  ]) {
    assert.throws(
      () => validatePublicOrderPayload({ name: 'Asha', phone: '9876543210', items }),
      /At least one valid item is required\./,
    );
  }
});

test('rate limiter enforces maxRequests per key independently', () => {
  const check = createRateLimiter({ maxRequests: 2, windowMs: 60000 });
  assert.equal(check('ip-a'), true);
  assert.equal(check('ip-a'), true);
  assert.equal(check('ip-a'), false);
  assert.equal(check('ip-b'), true);
});
