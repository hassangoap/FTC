'use strict';
const { test } = require('node:test'), assert = require('node:assert/strict');
const M = require('../app/model.js');
function fixture(stock = 4, cost = 17500) {
  let s = M.empty();
  s = M.apply(s, 'product', { sku: 'PC-ONE', name: 'منتج اختبار', category: 'كمبيوتر', price: 22500, cost, stock, low: 1 }).data;
  s = M.apply(s, 'customer', { name: 'عميل قديم', phone: '', note: '' }).data;
  return s;
}
const invoice = (s, extra = {}) => M.apply(s, 'invoice', { customerId: '', lines: [{ productId: s.products[0].id, qty: 1, price: 22500 }], discount: 0, amount: 22500, method: 'cash', note: '', ...extra });
test('Search Enter resolves unique codes and refuses empty input or ambiguous supplier codes', () => {
  const x = { id: 'one', name: 'شاحن', sku: 'TD-1', sourceCode: '' }, y = { id: 'two', name: 'شاحن آخر', sku: 'TD-2', sourceCode: '102' }, z = { id: 'three', name: 'شاحن ثالث', sku: 'TD-3', sourceCode: '102' };
  assert.equal(M.resolveProduct([x], ''), null); assert.equal(M.resolveProduct([x, y], '---'), null);
  assert.equal(M.resolveProduct([x, y], 'TD1').id, 'one'); assert.equal(M.resolveProduct([y, z], '١٠٢'), null);
  assert.equal(M.resolveProduct([y], '102').id, 'two');
});
test('Calendar and timestamp validation agree with Windows and reject normalized impossible dates', () => {
  for (const d of ['2099-02-31', '2100-02-29', '2026-04-31', '0000-01-01', '2026-13-01', '2026-01-00']) assert.equal(M.validDay(d), false, d);
  for (const d of ['2000-02-29', '2024-02-29', '2026-10-17']) assert.equal(M.validDay(d), true, d);
  assert.equal(M.validStamp('2026-10-17T18:00:00+03:00'), true); assert.equal(M.validStamp('2099-02-31T12:00:00Z'), false); assert.equal(M.validStamp('2026-10-17T24:00:00Z'), false); assert.equal(M.validStamp('2026-10-17T12:00:00+14:01'), false);
  const s = fixture();
  assert.throws(() => M.apply(s, 'repair', { customerId: s.customers[0].id, device: 'Laptop', serial: '', issue: 'عطل', accessories: '', note: '', expected: '2099-02-31', total: 0, amount: 0, method: 'cash' }), /موعد/);
  assert.throws(() => M.apply(s, 'quote', { customerId: s.customers[0].id, lines: [{ productId: s.products[0].id, qty: 1, price: 100 }], discount: 0, validUntil: '2099-02-31', note: '', terms: '' }), /صلاحية/);
  const bad = structuredClone(s); bad.products[0].createdAt = '2099-02-31T12:00:00Z'; assert.throws(() => M.validate(bad), /تاريخ/);
});
test('Restore rejects zero document numbers and duplicate audit IDs before changing state', () => {
  const s = invoice(fixture()).data, bad = structuredClone(s); bad.invoices[0].number = 'INV-00000'; assert.throws(() => M.validate(bad));
  const event = { id: 'duplicate-event', userId: 'admin', userName: 'مدير', type: 'invoice', reference: '', at: '2026-10-17T12:00:00Z' };
  const corrupted = structuredClone(s); corrupted.audit = [event, event]; assert.throws(() => M.validate(corrupted), /مكرر/);
});
test('Weighted cost uses exact cents at high supported quantities rather than binary floating point', () => {
  const s = fixture(999997, 999999999999);
  const next = M.apply(s, 'purchase', { productId: s.products[0].id, qty: 3, cost: 499997, supplier: '', note: '' }).data;
  assert.equal(next.products[0].cost, 999997000000); assert.equal(next.products[0].stock, 1000000);
  assert.equal(M.weightedCost(1, 100, 1, 101), 101);
});
test('New customer and credit invoice save atomically; rejected sales leave no orphan customer', () => {
  const s = fixture(), before = JSON.stringify(s), input = { amount: 5000, newCustomer: { name: 'عميل جديد', phone: '01012345678' } };
  const out = invoice(s, input), saved = out.data.invoices.at(-1), customer = out.data.customers.at(-1);
  assert.equal(out.data.customers.length, 2); assert.equal(saved.customerId, customer.id); assert.equal(M.due(saved), 17500); assert.equal(M.customerDue(out.data, customer.id), 17500);
  assert.equal(saved.customerPhone, '01012345678'); assert.equal(JSON.stringify(s), before);
  assert.throws(() => invoice(s, { ...input, amount: 50000 })); assert.equal(JSON.stringify(s), before);
  assert.throws(() => invoice(s, { ...input, lines: [{ productId: s.products[0].id, qty: 999, price: 22500 }] })); assert.equal(s.customers.length, 1);
  assert.throws(() => invoice(s, { ...input, customerId: s.customers[0].id }), /اختر عميل/);
  assert.throws(() => invoice(s, { ...input, newCustomer: { name: '', phone: '' } })); assert.equal(s.customers.length, 1);
});
