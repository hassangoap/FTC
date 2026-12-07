'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const M = require('../app/model.js');
function session() {
  let state = M.empty(), count = 0;
  return {
    get state() { return state; },
    run(command, payload, day = '2026-10-17') {
      const out = M.apply(state, command, payload, day + 'T12:00:00Z', () => 'id-' + (++count)); state = out.data; return out.result;
    },
    product(extra = {}) { return this.run('product', { sku: 'PC-' + count, name: 'جهاز كمبيوتر', category: 'أجهزة', price: 15000, cost: 10000, stock: 10, low: 2, ...extra }); },
    customer() { return this.run('customer', { name: 'عميل اختبار', phone: '01000000000', note: '' }); },
    invoice(productId, customerId = '', extra = {}, day) { return this.run('invoice', { customerId, lines: [{ productId, qty: 2, price: 15000 }], discount: 0, amount: 30000, method: 'cash', note: '', ...extra }, day); },
    repair(customerId, extra = {}) { return this.run('repair', { customerId, device: 'Laptop', serial: 'SN123', issue: 'عطل شاشة', accessories: 'شاحن', note: '', expected: '2026-10-20', total: 8000, amount: 3000, method: 'cash', ...extra }); }
  };
}
test('Arabic and Persian numerals, exact cents, and strict quantity parsing', () => {
  assert.equal(M.amount('١٢٣٫٤٥'), 12345); assert.equal(M.amount('۱۲۳.۴۵'), 12345);
  assert.equal(M.amount('0.1'), 10); assert.equal(M.amount('0.29'), 29); assert.equal(M.quantity('١٢'), 12);
  for (const x of ['-1', '1.001', '1e2', 'NaN', '', '1,000']) assert.throws(() => M.amount(x));
  for (const x of ['0', '-1', '1.5', '1000001']) assert.throws(() => M.quantity(x));
});
test('A rejected sale is atomic and cannot oversell or duplicate a product', () => {
  const a = session(), p = a.product({ stock: 1 }), before = JSON.stringify(a.state);
  assert.throws(() => a.invoice(p), /الرصيد/); assert.equal(JSON.stringify(a.state), before);
  assert.throws(() => a.invoice(p, '', { lines: [{ productId: p, qty: 1, price: 15000 }, { productId: p, qty: 1, price: 15000 }] }), /مكرر/);
  assert.equal(JSON.stringify(a.state), before);
});
test('Credit sales require customers; payments and discounts are bounded', () => {
  const a = session(), p = a.product(), c = a.customer();
  assert.throws(() => a.invoice(p, '', { amount: 1000 }), /عميل/);
  assert.throws(() => a.invoice(p, c, { amount: 30001 }), /أكبر/);
  assert.throws(() => a.invoice(p, c, { discount: 30001 }), /الخصم/);
  const id = a.invoice(p, c, { discount: 1000, amount: 10000 });
  assert.equal(a.state.products[0].stock, 8); assert.equal(M.customerDue(a.state, c), 19000);
  a.run('invoicePayment', { id, amount: 19000, method: 'transfer' });
  assert.equal(M.due(a.state.invoices[0]), 0);
  assert.throws(() => a.run('invoicePayment', { id, amount: 1, method: 'cash' }), /أكبر/);
});
test('Historical invoice costs stay fixed when weighted inventory costs change', () => {
  const a = session(), p = a.product();
  a.run('purchase', { productId: p, qty: 10, cost: 20000, supplier: 'مورد', note: '' });
  assert.equal(a.state.products[0].cost, 15000);
  const id = a.invoice(p, '', { lines: [{ productId: p, qty: 2, price: 25000 }], amount: 50000 });
  a.run('purchase', { productId: p, qty: 2, cost: 30000, supplier: '', note: '' });
  assert.equal(a.state.invoices[0].lines[0].cost, 15000);
  assert.equal(a.state.products[0].cost, 16500);
  a.run('voidInvoice', { id, reason: 'مرتجع فعلي' });
  assert.equal(a.state.products[0].stock, 22);
  assert.equal(a.state.products[0].cost, Math.round((20 * 16500 + 2 * 15000) / 22));
  assert.equal(M.due(a.state.invoices[0]), 0);
  assert.throws(() => a.run('voidInvoice', { id, reason: 'مرة أخرى' }), /بالفعل/);
});
test('Cancellations reverse revenue and cash on their own date', () => {
  const a = session(), p = a.product(), id = a.invoice(p);
  a.run('voidInvoice', { id, reason: 'استرداد' }, '2026-11-03');
  const oct = M.report(a.state, '2026-10-01', '2026-10-31'), nov = M.report(a.state, '2026-11-01', '2026-11-30');
  assert.equal(oct.sales, 30000); assert.equal(oct.margin, 10000); assert.equal(oct.cash, 30000);
  assert.equal(nov.sales, -30000); assert.equal(nov.margin, -10000); assert.equal(nov.cash, -30000);
  assert.equal(M.report(a.state, '2026-01-01', '2026-12-31').profit, 0);
});
test('Repair transitions, closed records and outstanding delivery payments', () => {
  const a = session(), c = a.customer(), id = a.repair(c);
  assert.throws(() => a.run('repairUpdate', { id, total: 8000, note: '', status: 'delivered' }), /الانتقال/);
  assert.throws(() => a.run('repairUpdate', { id, total: 2000, note: '', status: 'ready' }), /أقل/);
  a.run('repairUpdate', { id, total: 8000, note: 'جاهز', status: 'ready' });
  assert.equal(M.report(a.state, '2026-10-01', '2026-10-31').repairRevenue, 0);
  a.run('repairUpdate', { id, total: 8000, note: '', status: 'delivered' });
  assert.equal(M.report(a.state, '2026-10-01', '2026-10-31').repairRevenue, 8000);
  a.run('repairPayment', { id, amount: 5000, method: 'cash' }); assert.equal(M.customerDue(a.state, c), 0);
  assert.throws(() => a.run('repairUpdate', { id, total: 8000, note: '', status: 'ready' }), /مغلق/);
});
test('Cancelled repair deposits are refunded without service revenue', () => {
  const a = session(), c = a.customer(), id = a.repair(c);
  a.run('repairUpdate', { id, total: 8000, note: '', status: 'cancelled' });
  const r = M.report(a.state, '2026-10-01', '2026-10-31');
  assert.equal(r.repairRevenue, 0); assert.equal(r.receipts, 3000); assert.equal(r.refunds, 3000); assert.equal(r.cash, 0);
  assert.equal(M.customerDue(a.state, c), 0);
});
test('Cash, purchases, expenses, gross margin and delivered services reconcile', () => {
  const a = session(), p = a.product(), c = a.customer();
  const id = a.invoice(p, c, { discount: 1000, amount: 10000 });
  a.run('invoicePayment', { id, amount: 19000, method: 'card' });
  a.run('purchase', { productId: p, qty: 1, cost: 20000, supplier: '', note: '' });
  a.run('expense', { title: 'كهرباء', category: 'مرافق', amount: 2000, note: '' });
  const rId = a.repair(c); a.run('repairUpdate', { id: rId, total: 8000, note: '', status: 'ready' });
  a.run('repairUpdate', { id: rId, total: 8000, note: '', status: 'delivered' }); a.run('repairPayment', { id: rId, amount: 5000, method: 'cash' });
  const r = M.report(a.state, '2026-10-01', '2026-10-31');
  assert.equal(r.sales, 29000); assert.equal(r.margin, 9000); assert.equal(r.profit, 15000); assert.equal(r.cash, 15000);
  assert.equal(r.entries.reduce((n, x) => n + x.amount, 0), r.cash);
});
test('Expenses can be reversed once with their original evidence preserved', () => {
  const a = session(); a.run('expense', { title: 'مصروف', category: 'تشغيل', amount: 2000, note: '' });
  const id = a.state.expenses[0].id; a.run('voidExpense', { id, reason: 'تم الاسترداد' }, '2026-11-03');
  assert.equal(M.report(a.state, '2026-10-01', '2026-10-31').cash, -2000);
  assert.equal(M.report(a.state, '2026-11-01', '2026-11-30').cash, 2000);
  assert.equal(M.report(a.state, '2026-01-01', '2026-12-31').expenses, 0);
  assert.throws(() => a.run('voidExpense', { id, reason: 'مكرر' }), /بالفعل/);
});
test('Products can be archived, counted, and unarchived without losing history', () => {
  const a = session(), p = a.product();
  a.run('archive', { id: p }); assert.throws(() => a.invoice(p), /مؤرشف/); a.run('archive', { id: p });
  assert.throws(() => a.run('adjust', { productId: p, stock: 7, note: '' }), /سبب/);
  a.run('adjust', { productId: p, stock: 7, note: 'جرد فعلي' });
  assert.equal(a.state.products[0].stock, 7); assert.equal(a.state.movements[1].delta, -3); assert.equal(M.validate(a.state), true);
});
test('Invoice customer and company snapshots survive later edits', () => {
  const a = session(), p = a.product(), c = a.customer(); a.invoice(p, c);
  a.run('customer', { id: c, name: 'اسم جديد', phone: '', note: '' });
  a.run('settings', { companyName: 'شركة جديدة', phone: '', address: '', invoiceNote: '' });
  assert.equal(a.state.invoices[0].customerName, 'عميل اختبار'); assert.equal(a.state.invoices[0].company.companyName, 'شركة الكمبيوتر');
});
test('Restore validation rejects corrupt ledger, totals, counters and references', () => {
  const a = session(), p = a.product(), c = a.customer(); a.invoice(p, c);
  for (const corrupt of [s => s.products[0].stock++, s => s.invoices[0].total++, s => s.invoices[0].lines[0].cost++, s => s.counters.invoice = 1, s => s.customers = [], s => s.invoices[0].payments[0].amount = -1]) {
    const copy = JSON.parse(JSON.stringify(a.state)); corrupt(copy); assert.throws(() => M.validate(copy));
  }
  assert.equal(M.validate(JSON.parse(JSON.stringify(a.state))), true);
});
test('CSV keeps Arabic UTF-8 and neutralizes spreadsheet formula cells', () => {
  const output = M.csv([['اسم', '=1+1', '+CMD', ' -20', '@SUM(A1)', 'a"b', 'line\nbreak']]);
  assert.ok(output.startsWith('\uFEFF')); assert.ok(output.includes('"\'=1+1"')); assert.ok(output.includes('"\'+CMD"')); assert.ok(output.includes('"a""b"'));
});
