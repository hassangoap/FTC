'use strict';
const { test } = require('node:test'), assert = require('node:assert/strict'), { execFileSync } = require('node:child_process');
const path = require('node:path'), M = require('../app/model.js');
function book() {
  let state = M.empty(), serial = 0;
  return {
    get state() { return state; },
    run(cmd, payload, day = '2026-10-01') { const r = M.apply(state, cmd, payload, day + 'T12:00:00Z', () => 'fin-' + (++serial)); state = r.data; return r.result; },
    customer(name = 'أحمد علي') { return this.run('customer', { name, phone: '010-12345678', note: '' }); },
    product() { return this.run('product', { name: 'منتج', sku: 'FIN-' + serial, category: 'أجهزة', department: 'computer', price: 15000, cost: 10000, stock: 10, low: 1 }); },
    sale(p, c, day = '2026-10-02') { return this.run('invoice', { customerId: c, lines: [{ productId: p, qty: 2, price: 15000 }], discount: 1000, amount: 5000, method: 'cash', note: '' }, day); },
    repair(c, total = 10000, amount = 2000) { return this.run('repair', { customerId: c, device: 'Laptop', serial: '', issue: 'عطل', accessories: '', note: '', expected: '', total, amount, method: 'card' }); }
  };
}
test('Profit components, collections and gross cash reconcile across cancellation and recovery months', () => {
  const b = book(), c = b.customer(), p = b.product(), sale = b.sale(p, c);
  b.run('invoicePayment', { id: sale, amount: 10000, method: 'transfer' }, '2026-11-01');
  b.run('voidInvoice', { id: sale, reason: 'إلغاء ومرتجع فعلي' }, '2026-11-02');
  b.run('purchase', { productId: p, qty: 3, cost: 10000, supplier: 'المورد', note: '' }, '2026-10-03');
  b.run('expense', { title: 'شحن', category: 'نقل', amount: 2000, note: '' }, '2026-10-04');
  const exp = b.state.expenses[0].id; b.run('voidExpense', { id: exp, reason: 'استرداد فعلي' }, '2026-11-03');
  const before = JSON.stringify(b.state), oct = M.report(b.state, '2026-10-01', '2026-10-31'), nov = M.report(b.state, '2026-11-01', '2026-11-30'), both = M.report(b.state, '2026-10-01', '2026-11-30');
  assert.equal(oct.grossSales, 30000); assert.equal(oct.discounts, 1000); assert.equal(oct.sales, 29000); assert.equal(oct.cogs, 20000); assert.equal(oct.profit, 7000);
  assert.equal(oct.inflow, 5000); assert.equal(oct.outflow, 32000); assert.equal(oct.cash, -27000);
  assert.equal(nov.salesReturns, 29000); assert.equal(nov.sales, -29000); assert.equal(nov.cogs, -20000); assert.equal(nov.expenses, -2000); assert.equal(nov.profit, -7000);
  assert.equal(nov.inflow, 12000); assert.equal(nov.outflow, 15000); assert.equal(nov.cash, -3000);
  for (const r of [oct, nov, both]) {
    assert.equal(r.sales, r.grossSales - r.discounts - r.salesReturns);
    assert.equal(r.cogs, r.costSold - r.costReturned); assert.equal(r.profit, r.sales - r.cogs + r.repairRevenue - r.expenses);
    assert.equal(r.cash, r.inflow - r.outflow); assert.equal(r.entries.reduce((n, x) => n + x.amount, 0), r.cash);
    assert.equal(r.expenseCategories.reduce((n, x) => n + x.net, 0), r.expenses); assert.equal(r.collections.reduce((n, x) => n + x.amount, 0), r.receipts);
  }
  assert.equal(both.profit, 0); assert.equal(both.profitMargin, null); assert.equal(both.cash, -30000); assert.equal(JSON.stringify(b.state), before);
});
test('Opening stock and inventory purchase do not reduce profit twice; credit collection changes cash only', () => {
  const b = book(), p = b.product(), c = b.customer(), sale = b.sale(p, c);
  b.run('purchase', { productId: p, qty: 2, cost: 20000, supplier: '', note: '' });
  const r = M.report(b.state, '2026-10-01', '2026-10-31'); assert.equal(r.cogs, 20000); assert.equal(r.profit, 9000); assert.equal(r.purchases, 40000); assert.equal(r.cash, -35000);
  b.run('invoicePayment', { id: sale, amount: 24000, method: 'transfer' }, '2026-11-02');
  const next = M.report(b.state, '2026-11-01', '2026-11-30'); assert.equal(next.profit, 0); assert.equal(next.cash, 24000); assert.equal(M.report(b.state, '2026-10-01', '2026-10-31').profit, 9000);
});
test('Undelivered and cancelled repairs create no service revenue; their receipts and refunds keep their dates', () => {
  const b = book(), c = b.customer(), pending = b.repair(c), delivered = b.repair(c), cancelled = b.repair(c);
  b.run('repairUpdate', { id: delivered, total: 10000, note: '', status: 'ready' }, '2026-10-02');
  b.run('repairUpdate', { id: delivered, total: 10000, note: '', status: 'delivered' }, '2026-11-02');
  b.run('repairUpdate', { id: cancelled, total: 10000, note: '', status: 'cancelled' }, '2026-11-03');
  const oct = M.report(b.state, '2026-10-01', '2026-10-31'), nov = M.report(b.state, '2026-11-01', '2026-11-30');
  assert.equal(oct.repairRevenue, 0); assert.equal(oct.receipts, 6000); assert.equal(nov.repairRevenue, 10000); assert.equal(nov.refunds, 2000); assert.equal(nov.cash, -2000);
  const rows = M.accountBalances(b.state); assert.equal(rows.length, 1); assert.equal(rows[0].repairs, 8000); assert.equal(rows[0].pending, 8000); assert.equal(rows[0].due, 8000); assert.equal(rows[0].sales, 0);
  b.run('repairPayment', { id: pending, amount: 8000, method: 'cash' }); assert.equal(M.accountBalances(b.state)[0].pending, 0);
});
test('Inventory count differences are disclosed separately and never silently duplicate recorded expenses', () => {
  const b = book(), p = b.product(); b.run('adjust', { productId: p, stock: 8, note: 'قطع صيانة مسجلة كمصروف' });
  b.run('expense', { title: 'قطع صيانة من المخزون', category: 'قطع غيار صيانة', amount: 20000, note: 'حركة الجرد أعلاه' });
  b.run('adjust', { productId: p, stock: 9, note: 'تصحيح جرد' });
  const r = M.report(b.state, '2026-10-01', '2026-10-31'); assert.equal(r.stockLoss, 20000); assert.equal(r.stockGain, 10000); assert.equal(r.stockVariance, -10000);
  assert.equal(r.expenses, 20000); assert.equal(r.profit, -20000); assert.equal(r.cash, -20000); assert.equal(r.entries.filter(x => x.kind === 'expense').length, 1);
});
test('Expense categories retain payments and refunds separately even when they net to zero', () => {
  const b = book(); b.run('expense', { title: 'مرافق', category: 'كهرباء', amount: 10000, note: '' });
  b.run('voidExpense', { id: b.state.expenses[0].id, reason: 'استرداد' });
  const r = M.report(b.state, '2026-10-01', '2026-10-31'); assert.deepEqual(r.expenseCategories, [{ category: 'كهرباء', paid: 10000, refunded: 10000, net: 0 }]);
  assert.equal(r.expensePaid, 10000); assert.equal(r.expenseRefunds, 10000); assert.equal(r.inflow, 10000); assert.equal(r.outflow, 10000); assert.equal(r.profit, 0);
});
test('Current account totals exclude cancelled documents and keep pending repair balances separate', () => {
  const b = book(), c = b.customer(), p = b.product(), invoice = b.sale(p, c); b.repair(c);
  let row = M.accountBalances(b.state)[0]; assert.equal(row.sales, 24000); assert.equal(row.due, 24000); assert.equal(row.pending, 8000);
  b.run('voidInvoice', { id: invoice, reason: 'استرداد' }); row = M.accountBalances(b.state)[0]; assert.equal(row.due, 0); assert.equal(row.pending, 8000);
  const before = JSON.stringify(b.state); M.accountBalances(b.state); assert.equal(JSON.stringify(b.state), before);
});
test('Ready periods handle leap February, year boundaries, trailing days and all-record reversals', () => {
  const b = book(), p = b.product(), c = b.customer(), sale = b.sale(p, c, '2025-01-15');
  b.run('voidInvoice', { id: sale, reason: 'مرتجع' }, '2027-01-04');
  assert.deepEqual(M.reportRange(b.state, 'last-month', new Date(2024, 2, 12, 12)), { from: '2024-02-01', to: '2024-02-29' });
  assert.deepEqual(M.reportRange(b.state, 'last-month', new Date(2026, 0, 9, 12)), { from: '2025-12-01', to: '2025-12-31' });
  assert.deepEqual(M.reportRange(b.state, 'week', new Date(2026, 0, 3, 12)), { from: '2025-12-28', to: '2026-01-03' });
  assert.deepEqual(M.reportRange(b.state, 'all', new Date(2026, 9, 19, 12)), { from: '2025-01-15', to: '2027-01-04' });
  assert.deepEqual(M.reportRange(M.empty(), 'all', new Date(2026, 9, 19, 12)), { from: '2026-10-19', to: '2026-10-19' });
  assert.throws(() => M.reportRange(b.state, 'unknown'));
});
test('Reports reject invalid periods and unsupported totals instead of silently rounding currency', () => {
  const b = book(); for (const [from, to] of [['2026-02-30', '2026-03-01'], ['2026-11-01', '2026-10-01'], ['', '2026-10-01']]) assert.throws(() => M.report(b.state, from, to), /فترة صحيحة/);
  let large = M.apply(M.empty(), 'product', { name: 'مخزون عالي التكلفة', sku: 'LARGE', category: 'أجهزة', price: 1, cost: 999999999999, stock: 1000000, low: 1 }, '2026-10-15T08:00:00Z').data;
  large = M.apply(large, 'invoice', { customerId: '', lines: [{ productId: large.products[0].id, qty: 1000000, price: 1 }], discount: 0, amount: 1000000, method: 'cash', note: '' }, '2026-10-15T08:01:00Z').data;
  assert.equal(M.validate(large), true);
  assert.throws(() => M.report(large, '2026-10-01', '2026-10-31'), /الدقة المدعومة/);
});
test('Report calendar uses local dates consistently across midnight, DST and padded early years', () => {
  const code = `const M=require(${JSON.stringify(path.resolve(__dirname,'../app/model.js'))}); const s=M.empty(); console.log(JSON.stringify({ day:M.date('2026-10-18T22:30:00Z'), early:M.date('0001-01-01T12:00:00Z'), range:M.reportRange(s,'week',new Date(2026,3,25,12)) }));`;
  const utc = JSON.parse(execFileSync(process.execPath, ['-e', code], { env: { ...process.env, TZ: 'UTC' } }));
  const cairo = JSON.parse(execFileSync(process.execPath, ['-e', code], { env: { ...process.env, TZ: 'Africa/Cairo' } }));
  assert.equal(utc.day, '2026-10-18'); assert.equal(cairo.day, '2026-10-19'); assert.equal(utc.early, '0001-01-01'); assert.equal(cairo.early, '0001-01-01');
  assert.deepEqual(cairo.range, { from: '2026-04-19', to: '2026-04-25' });
});
test('Entry order follows actual timestamps even when valid timezone offsets differ', () => {
  const s = M.empty(); s.expenses = [
    { id: 'one', title: 'أقدم', category: 'تشغيل', amount: 100, at: '2026-10-01T13:30:00+03:00', status: 'active' },
    { id: 'two', title: 'أحدث', category: 'تشغيل', amount: 100, at: '2026-10-01T11:00:00Z', status: 'active' }
  ];
  assert.equal(M.report(s, '2026-10-01', '2026-10-01').entries[0].refId, 'two');
});
