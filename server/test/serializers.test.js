import test from 'node:test';
import assert from 'node:assert/strict';
import { serializeOrder, serializeShift } from '../src/routes/serializers.js';

test('serializeOrder tolerates malformed JSON columns without throwing', () => {
  const result = serializeOrder({
    id: 'ord-1',
    orderNo: '101',
    splitBills: '{bad',
    courseStatus: 'oops',
    hsnSummary: '[broken',
    items: [{
      id: 'li-1',
      menuItemId: 'm-1',
      name: 'Latte',
      price: '200',
      quantity: 1,
      selectedVariant: '{bad',
      selectedModifiers: 'corrupt',
    }],
  });
  assert.deepEqual(result.splitBills, []);
  assert.equal(result.courseStatus, null);
  assert.deepEqual(result.hsnSummary, []);
  assert.equal(result.items[0].selectedVariant, null);
  assert.deepEqual(result.items[0].selectedModifiers, []);
});

test('serializeShift tolerates malformed JSON breakdown fields', () => {
  const result = serializeShift({
    id: 'sh-1',
    openingFloat: '500',
    closingFloatExpected: null,
    closingFloatCounted: null,
    cashVariance: null,
    totalSales: null,
    paymentBreakdown: '{bad',
    categoryBreakdown: 'nope',
    taxSummary: '',
    status: 'open',
  });
  assert.deepEqual(result.paymentBreakdown, {});
  assert.deepEqual(result.categoryBreakdown, {});
  assert.deepEqual(result.taxSummary, {});
});
