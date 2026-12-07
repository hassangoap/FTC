'use strict';
const { test } = require('node:test'), assert = require('node:assert/strict');
const M = require('../app/model.js');
const at = '2026-10-01T09:00:00Z';
function fixture() {
  let s = M.empty();
  for (const [sku, name, stock, cost] of [['USB-01', 'كابل تايب سي', 4, 1000], ['CAM-02', 'كاميرا مراقبة', 3, 3000]]) s = M.apply(s, 'product', { sku, name, category: 'أجهزة', department: sku.startsWith('CAM') ? 'cameras' : 'computer', price: cost * 2, cost, stock, low: 1 }, at).data;
  s = M.apply(s, 'customer', { name: 'أحمد مُحَمَّد', phone: '010 9988-7766', note: '' }, at).data;
  return s;
}
function purchase(s, overrides = {}) { return { items: s.products.map((x, i) => ({ productId: x.id, qty: i + 2, cost: i ? 4500 : 2000 })), supplier: 'مورد التجربة', supplierInvoice: 'PO-2026-17', note: 'بضاعة جديدة', ...overrides }; }
function invoice(s, overrides = {}) { return { customerId: s.customers[0].id, lines: [{ productId: s.products[0].id, qty: 1, price: 2500 }], discount: 100, amount: 1000, method: 'cash', note: '', ...overrides }; }
test('Bulk purchase review is read-only, weighted costs are exact and one reference groups all rows', () => {
  const s = fixture(), snapshot = JSON.stringify(s), p = purchase(s), plan = M.inventoryPlan(s, 'purchaseBatch', p);
  assert.equal(plan.total, 17500); assert.equal(plan.items[0].newCost, 1333); assert.equal(plan.items[1].newCost, 3750);
  assert.equal(JSON.stringify(s), snapshot);
  const out = M.apply(s, 'purchaseBatch', p, '2026-10-02T10:00:00Z'), after = out.data;
  assert.equal(JSON.stringify(s), snapshot); assert.equal(after.schema, 3);
  assert.deepEqual(after.products.map(x => x.stock), [6, 6]); assert.deepEqual(after.products.map(x => x.cost), [1333, 3750]);
  assert.deepEqual(after.products.map(x => x.price), s.products.map(x => x.price));
  const moves = after.movements.filter(x => x.kind === 'purchase');
  assert.equal(moves.length, 2); assert.ok(moves.every(x => x.refId === out.result && x.supplier === p.supplier && x.note.includes(p.supplierInvoice)));
  const r = M.report(after, '2026-10-01', '2026-10-31'); assert.equal(r.purchases, 17500); assert.equal(r.cash, -17500); assert.equal(r.profit, 0);
  M.validate(after);
});
test('A rejected bulk purchase leaves all stocks and costs untouched even if a later row fails', () => {
  const s = fixture(), snapshot = JSON.stringify(s), p = purchase(s);
  const invalid = [
    { ...p, items: [...p.items, p.items[0]] }, { ...p, items: [p.items[0], { ...p.items[1], qty: 0 }] },
    { ...p, items: [p.items[0], { ...p.items[1], productId: 'missing' }] },
    { ...p, items: [p.items[0], { ...p.items[1], qty: 1000000 }] },
    { ...p, items: [{ ...p.items[0], qty: 1, cost: 1000000000000 }, { ...p.items[1], qty: 1, cost: 1 }] },
    { ...p, supplier: 'x'.repeat(151) }, { ...p, supplierInvoice: 'x'.repeat(81) }, { ...p, note: 'x'.repeat(401) },
    { ...p, items: [] }, { ...p, items: Array.from({ length: 101 }, () => p.items[0]) }
  ];
  for (const payload of invalid) { assert.throws(() => M.apply(s, 'purchaseBatch', payload)); assert.equal(JSON.stringify(s), snapshot); }
  const archived = M.apply(s, 'archive', { id: s.products[1].id }).data;
  assert.throws(() => M.apply(archived, 'purchaseBatch', p), /تفعيل/);
});
test('Maximum supplier note is retained, a free receipt is allowed and zero-cost old stock is weighted correctly', () => {
  const s = fixture(), p = purchase(s, { supplierInvoice: 'x'.repeat(80), note: 'y'.repeat(400) });
  p.items[0].cost = 0; const out = M.apply(s, 'purchaseBatch', p).data;
  assert.equal(out.products[0].cost, 667); assert.ok(out.movements.at(-1).note.length <= 500); M.validate(out);
});
test('Bulk stock count skips unchanged rows, accepts zero, preserves costs and records noncash differences', () => {
  const s = fixture(), before = JSON.stringify(s), p = { items: [
    { productId: s.products[0].id, expectedStock: 4, stock: 0 }, { productId: s.products[1].id, expectedStock: 3, stock: 3 }
  ], note: 'جرد فعلي' };
  assert.equal(M.inventoryPlan(s, 'stockCount', p).items.length, 1); assert.equal(JSON.stringify(s), before);
  const out = M.apply(s, 'stockCount', p, '2026-10-03T10:00:00Z');
  assert.equal(out.data.products[0].stock, 0); assert.equal(out.data.products[1].stock, 3); assert.equal(out.data.products[0].cost, 1000);
  assert.equal(out.data.movements.length, s.movements.length + 1); assert.equal(out.data.movements.at(-1).refId, out.result);
  const r = M.report(out.data, '2026-10-01', '2026-10-31'); assert.equal(r.stockLoss, 4000); assert.equal(r.profit, 0); assert.equal(r.cash, 0);
  assert.equal(JSON.stringify(s), before); M.validate(M.migrate(JSON.parse(JSON.stringify(out.data))));
});
test('Bulk stock count rejects stale expectations, duplicates, missing reasons and invalid counts atomically', () => {
  const s = fixture(), base = { items: [{ productId: s.products[0].id, expectedStock: 4, stock: 5 }], note: 'مراجعة' }, before = JSON.stringify(s);
  for (const p of [
    { ...base, note: '' }, { ...base, items: [...base.items, ...base.items] },
    { ...base, items: [{ ...base.items[0], expectedStock: 3 }] }, { ...base, items: [{ ...base.items[0], stock: -1 }] },
    { ...base, items: [{ ...base.items[0], stock: 1000001 }] }, { ...base, items: [{ ...base.items[0], stock: 4 }] },
    { ...base, items: [{ ...base.items[0], expectedStock: undefined }] }
  ]) { assert.throws(() => M.apply(s, 'stockCount', p)); assert.equal(JSON.stringify(s), before); }
});
test('Staff cannot issue bulk inventory commands and employee projections hide supplier reference notes and costs', () => {
  const base = fixture(), s = M.apply(base, 'purchaseBatch', purchase(base)).data;
  assert.equal(M.allow('staff', 'purchaseBatch'), false); assert.equal(M.allow('staff', 'stockCount'), false);
  assert.equal(M.allow('admin', 'purchaseBatch'), true); assert.equal(M.allow('admin', 'stockCount'), true);
  const projected = M.project(s, 'staff'); M.validate(projected);
  for (const x of projected.movements.filter(x => x.kind === 'purchase')) { assert.equal(x.unitCost, 0); assert.equal(x.supplier, ''); assert.equal(x.note, ''); }
  assert.ok(!JSON.stringify(projected).includes('PO-2026-17'));
});
test('Ledger carries full prior balances into date, kind, department, supplier and Arabic-code searches', () => {
  let s = fixture(); s = M.apply(s, 'purchaseBatch', purchase(s), '2026-10-02T09:00:00Z').data;
  const sold = M.apply(s, 'invoice', invoice(s), '2026-10-03T09:00:00Z'); s = sold.data;
  s = M.apply(s, 'voidInvoice', { id: sold.result, reason: 'إلغاء' }, '2026-10-04T09:00:00Z').data;
  const rows = M.stockLedger(s, { from: '2026-10-03', to: '2026-10-03', kind: 'sale', term: 'usb٠١' });
  assert.equal(rows.length, 1); assert.equal(rows[0].before, 6); assert.equal(rows[0].after, 5); assert.equal(rows[0].invoiceNumber, 'INV-00001');
  assert.equal(M.stockLedger(s, { kind: 'purchase', term: 'PO 2026 17' }).length, 2);
  assert.equal(M.stockLedger(s, { department: 'cameras' }).length, 2);
  const returns = M.stockLedger(s, { kind: 'return' }); assert.equal(returns[0].before, 5); assert.equal(returns[0].after, 6);
  assert.equal(M.stockLedger(s, { term: 'INV00001' }).length, 2);
  assert.throws(() => M.stockLedger(s, { from: '2026-10-03', to: '2026-10-01' }));
});
test('Invoice search supports normalized names, phone portions, products, compact codes, dates and partial payments', () => {
  let s = fixture(); s = M.apply(s, 'invoice', invoice(s), '2026-10-02T09:00:00Z').data;
  s = M.apply(s, 'invoice', invoice(s, { amount: 2400 }), '2026-10-03T09:00:00Z').data;
  const voided = M.apply(s, 'invoice', invoice(s, { amount: 2400 }), '2026-10-04T09:00:00Z');
  s = M.apply(voided.data, 'voidInvoice', { id: voided.result, reason: 'تم الإلغاء' }, '2026-10-05T09:00:00Z').data;
  for (const term of ['محمد احمد', '٩٩٨٨٧٧', 'تايب سي', 'USB٠١']) assert.equal(M.searchInvoices(s, { term }).length, 3, term);
  assert.equal(M.searchInvoices(s, { term: 'INV00001' }).length, 1);
  assert.equal(M.searchInvoices(s, { status: 'partial' }).length, 1); assert.equal(M.searchInvoices(s, { status: 'paid' }).length, 1);
  assert.equal(M.searchInvoices(s, { status: 'cancelled' }).length, 1);
  assert.equal(M.searchInvoices(s, { from: '2026-10-03', to: '2026-10-03' }).length, 1);
  const sum = M.invoiceSummary(M.searchInvoices(s)); assert.deepEqual(sum, { count: 3, cancelled: 1, total: 4800, paid: 3400, due: 1400 });
  assert.throws(() => M.searchInvoices(s, { from: '2026-02-30' })); assert.throws(() => M.searchInvoices(s, { from: '2026-10-04', to: '2026-10-01' }));
});
test('A later restock never rewrites the historic cost used by previous sales or cancellation', () => {
  let s = fixture(); const sold = M.apply(s, 'invoice', invoice(s), '2026-10-02T09:00:00Z');
  s = M.apply(sold.data, 'purchaseBatch', purchase(sold.data), '2026-10-03T09:00:00Z').data;
  assert.equal(s.invoices[0].lines[0].cost, 1000); assert.equal(M.report(s, '2026-10-01', '2026-10-31').cogs, 1000);
  s = M.apply(s, 'voidInvoice', { id: sold.result, reason: 'مرتجع كامل' }, '2026-10-04T09:00:00Z').data;
  assert.equal(s.movements.at(-1).unitCost, 1000); assert.equal(M.report(s, '2026-10-01', '2026-10-31').profit, 0); M.validate(s);
});
