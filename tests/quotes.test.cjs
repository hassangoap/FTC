'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const M = require('../app/model.js');
function fixture(stock = 3) {
  let state = M.empty(), count = 0;
  const f = { get state() { return state; }, run(cmd, p, date = '2026-10-17') { const x = M.apply(state, cmd, p, date + 'T12:00:00Z', () => 'quote-test-' + (++count)); state = x.data; return x.result; } };
  f.c = f.run('customer', { name: 'عميل العرض', phone: '', note: '' });
  f.p = f.run('product', { sku: 'Q-PC', name: 'كمبيوتر', category: 'أجهزة', cost: 10000, price: 20000, stock, low: 1 });
  f.quote = extra => f.run('quote', { customerId: f.c, lines: [{ productId: f.p, qty: 2, price: 17000 }], discount: 1000, validUntil: '2026-11-01', note: '', terms: 'الدفع وقت البيع', ...extra });
  return f;
}
test('A quote can be created for unavailable stock and does not create revenue, debt, or movements', () => {
  const f = fixture(0), before = f.state.movements.length; f.quote();
  assert.equal(f.state.products[0].stock, 0); assert.equal(f.state.movements.length, before);
  assert.equal(M.customerDue(f.state, f.c), 0); assert.equal(M.report(f.state, '2026-10-01', '2026-10-31').sales, 0);
  assert.equal(f.state.quotes[0].number, 'QUO-00001'); assert.equal(f.state.quotes[0].total, 33000);
});
test('Only accepted, unexpired quotes convert, with a fresh stock availability check', () => {
  const f = fixture(1), id = f.quote();
  assert.throws(() => f.run('quoteConvert', { id, amount: 0, method: 'cash' }), /قبول/);
  f.run('quoteStatus', { id, status: 'accepted' });
  assert.throws(() => f.run('quoteConvert', { id, amount: 0, method: 'cash' }), /الرصيد/);
  assert.equal(f.state.invoices.length, 0); assert.equal(f.state.quotes[0].status, 'accepted'); assert.equal(f.state.products[0].stock, 1);
});
test('Conversion uses quoted prices and current real costs, and creates one linked invoice', () => {
  const f = fixture(), id = f.quote({ note: 'ن'.repeat(1200) });
  f.run('product', { id: f.p, sku: 'Q-PC', name: 'كمبيوتر', category: 'أجهزة', price: 25000, low: 1 });
  f.run('quoteStatus', { id, status: 'accepted' });
  const invoiceId = f.run('quoteConvert', { id, amount: 10000, method: 'transfer' });
  const i = f.state.invoices[0];
  assert.equal(i.lines[0].price, 17000); assert.equal(i.lines[0].cost, 10000); assert.equal(i.total, 33000); assert.equal(M.due(i), 23000);
  assert.equal(i.note.length, 500); assert.equal(f.state.products[0].stock, 1);
  assert.equal(f.state.quotes[0].invoiceId, invoiceId); assert.equal(i.quoteId, id);
  assert.throws(() => f.run('quoteConvert', { id, amount: 0, method: 'cash' }), /مرتين/);
});
test('Editing quotes increments version and resets approval; converted quotes remain closed after a sales return', () => {
  const f = fixture(), id = f.quote(); f.run('quoteStatus', { id, status: 'accepted' });
  f.quote({ id, discount: 2000 }); assert.equal(f.state.quotes[0].version, 2); assert.equal(f.state.quotes[0].status, 'draft');
  f.run('quoteStatus', { id, status: 'accepted' }); const iid = f.run('quoteConvert', { id, amount: 0, method: 'cash' });
  f.run('voidInvoice', { id: iid, reason: 'مرتجع كامل' }); assert.equal(f.state.quotes[0].status, 'converted');
  assert.throws(() => f.quote({ id }), /مغلق/); assert.equal(f.state.products[0].stock, 3);
});
test('Expired quotes and malformed totals or back-links are rejected', () => {
  const f = fixture(), id = f.quote(); f.run('quoteStatus', { id, status: 'accepted' });
  assert.throws(() => f.run('quoteConvert', { id, amount: 0, method: 'cash' }, '2026-11-02'), /صلاحية/);
  f.run('quoteConvert', { id, amount: 0, method: 'cash' });
  for (const corrupt of [s => s.quotes[0].total++, s => s.quotes[0].invoiceId = 'missing', s => s.invoices[0].quoteId = 'missing', s => s.invoices[0].lines[0].price++]) {
    const copy = structuredClone(f.state); corrupt(copy); assert.throws(() => M.validate(copy));
  }
});
test('Schema 1 migration preserves all existing records and initializes new collections', () => {
  const f = fixture(), old = structuredClone(f.state); old.schema = 1; delete old.quotes; delete old.audit; delete old.counters.quote;
  const upgraded = M.migrate(old); assert.equal(upgraded.schema, 3); assert.deepEqual(upgraded.products, old.products); assert.deepEqual(upgraded.customers, old.customers);
  assert.deepEqual(upgraded.quotes, []); assert.equal(upgraded.counters.quote, 1); assert.equal(old.schema, 1);
});
test('Employee role permits daily operations and denies administration, returns, and expense access', () => {
  for (const command of ['invoice', 'invoicePayment', 'customer', 'quote', 'quoteConvert', 'repair']) assert.equal(M.allow('staff', command), true);
  for (const command of ['settings', 'product', 'purchase', 'adjust', 'archive', 'expense', 'voidExpense', 'voidInvoice']) assert.equal(M.allow('staff', command), false);
  assert.equal(M.allow('staff', 'repairUpdate', { status: 'cancelled' }), false); assert.equal(M.allow('staff', 'quoteStatus', { status: 'cancelled' }), false);
  const f = fixture(); f.run('invoice', { customerId: f.c, lines: [{ productId: f.p, qty: 1, price: 20000 }], discount: 0, amount: 20000, method: 'cash', note: '' });
  f.run('expense', { title: 'مصروف خاص', category: 'تشغيل', amount: 2000, note: '' });
  const redacted = M.project(f.state, 'staff'); M.validate(redacted);
  assert.equal(redacted.products[0].cost, 0); assert.equal(redacted.invoices[0].lines[0].cost, 0); assert.deepEqual(redacted.expenses, []);
  assert.equal(f.state.products[0].cost, 10000); assert.equal(f.state.expenses.length, 1);
});
