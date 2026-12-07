(function (root, factory) {
  'use strict';
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./model.js'));
  else root.TechDeskFinanceSummary = factory(root.TechDeskModel);
})(typeof globalThis !== 'undefined' ? globalThis : this, function (M) {
  'use strict';
  const A = M.accounting;
  const exact = value => {
    const n = Number(value);
    if (!Number.isSafeInteger(n)) throw Error('الإجمالي أكبر من دقة العرض؛ ضيّق الفترة أو الحساب.');
    return n;
  };
  const sum = values => exact(values.reduce((n, value) => n + BigInt(value), 0n));
  function parties(report) {
    const grouped = new Map();
    for (const row of report.rows) {
      if (!grouped.has(row.partyId)) grouped.set(row.partyId, { id: row.partyId, name: row.name, total: [], overdue: [], dueDate: row.dueDate, documents: 0 });
      const party = grouped.get(row.partyId);
      party.total.push(row.due);
      if (row.days > 0) party.overdue.push(row.due);
      if (row.dueDate < party.dueDate) party.dueDate = row.dueDate;
      party.documents++;
    }
    return [...grouped.values()].map(p => ({ ...p, total: sum(p.total), overdue: sum(p.overdue) }))
      .sort((a, b) => b.overdue - a.overdue || a.dueDate.localeCompare(b.dueDate) || a.id.localeCompare(b.id));
  }
  function build(state, from, to, role) {
    if (!M.financial(role) || state.ledger?.redacted) throw Error('الحسابات والمالية للمحاسب أو المدير.');
    if (!M.validDay(from) || !M.validDay(to) || from > to) throw Error('راجع فترة التقرير.');
    const trial = A.trialBalance(state, from, to), profit = A.profitLoss(state, from, to);
    const balances = new Map(trial.rows.map(row => [row.id, row.closing]));
    const accounts = state.ledger.accounts.filter(a => !a.group && a.cashKind)
      .map(a => ({ id: a.id, name: a.name, code: a.code, active: a.active !== false,
        kind: a.cashKind === 'clearing' ? 'clearing' : a.paymentChannel === 'vodafone' ? 'wallet' : a.cashKind,
        balance: balances.get(a.id) || 0 }))
      .filter(a => a.active || a.balance !== 0)
      .sort((a, b) => a.code.localeCompare(b.code, 'en', { numeric: true }));
    const funds = Object.fromEntries(['cash', 'bank', 'wallet', 'clearing'].map(kind => [kind, sum(accounts.filter(a => a.kind === kind).map(a => a.balance))]));
    funds.available = sum([funds.cash, funds.bank, funds.wallet]);
    const customerAging = A.aging(state, 'customer', to), supplierAging = A.aging(state, 'supplier', to);
    const customers = { total: customerAging.total, overdue: sum(customerAging.rows.filter(r => r.days > 0).map(r => r.due)), parties: parties(customerAging) };
    const suppliers = { total: supplierAging.total, overdue: sum(supplierAging.rows.filter(r => r.days > 0).map(r => r.due)), parties: parties(supplierAging) };
    const flow = A.cashflow(state, from, to), position = A.position(state, to);
    const checks = [
      { id: 'trial', label: 'توازن حركة ميزان المراجعة', difference: exact(BigInt(trial.debit) - BigInt(trial.credit)), target: 'accounting:trial' },
      { id: 'closing', label: 'توازن الأرصدة الختامية', difference: exact(BigInt(trial.closingDebit) - BigInt(trial.closingCredit)), target: 'accounting:trial' },
      { id: 'position', label: 'معادلة المركز المالي', difference: exact(BigInt(position.assets) - BigInt(position.liabilities) - BigInt(position.equity) - BigInt(exact(position.retained))), target: 'reports:position' },
      { id: 'cashflow', label: 'مطابقة حركة النقدية', difference: flow.difference, target: 'reports:cashflow' }
    ];
    // Cheque statuses are current records; never present them as historical balances.
    const pendingCheques = state.ledger.cheques.filter(c => c.status === 'pending');
    const cheques = { count: pendingCheques.length, incoming: sum(pendingCheques.filter(c => c.partyType === 'customer').map(c => c.amount)), outgoing: sum(pendingCheques.filter(c => c.partyType === 'supplier').map(c => c.amount)) };
    const period = from + ' — ' + to, asOf = 'حتى ' + to;
    const rows = [
      ['المؤشر', 'القيمة', 'النطاق'],
      ['النقدية والبنوك والمحافظ', funds.available, asOf],
      ['مستحق على العملاء', customers.total, asOf],
      ['مستحق للموردين', suppliers.total, asOf],
      ['صافي الربح / الخسارة', profit.netProfit, period],
      ['إجمالي الإيرادات', profit.revenue, period],
      ['تكلفة البضاعة المباعة', profit.costOfGoodsSold, period],
      ['باقي المصروفات', profit.otherExpenses, period],
      ['الخزائن النقدية', funds.cash, asOf],
      ['أرصدة البنوك', funds.bank, asOf],
      ['أرصدة المحافظ', funds.wallet, asOf],
      ['بطاقات قيد التسوية', funds.clearing, asOf + ' · منفصلة عن النقدية'],
      ['متأخر على العملاء', customers.overdue, asOf],
      ['متأخر للموردين', suppliers.overdue, asOf],
      ['رصيد التدفقات الافتتاحي', flow.opening, period],
      ['التدفق التشغيلي', flow.operating, period],
      ['التدفق الاستثماري', flow.investing, period],
      ['التدفق التمويلي', flow.financing, period],
      ['صافي التغير النقدي', flow.net, period],
      ['رصيد التدفقات الختامي', flow.closing, asOf],
      ...checks.map(c => [c.label + ' · الفرق', c.difference, c.id === 'position' || c.id === 'closing' ? asOf : period])
    ];
    for (const row of rows.slice(1)) exact(row[1]);
    return { from, to, accounts, funds, profit, customers, suppliers, flow, checks, cheques, closedThrough: state.ledger.closedThrough || '', rows };
  }
  function range(today, preset) {
    if (!M.validDay(today)) throw Error('تاريخ اليوم غير صحيح.');
    let from = today, to = today;
    if (preset === 'all') from = '0001-01-01';
    else if (preset === 'month') from = today.slice(0, 7) + '-01';
    else if (preset === 'year') from = today.slice(0, 4) + '-01-01';
    else if (preset === 'week') {
      const day = new Date(today + 'T12:00:00Z'); day.setUTCDate(day.getUTCDate() - 6); from = day.toISOString().slice(0, 10);
    } else if (preset === 'last-month') {
      const day = new Date(today + 'T12:00:00Z'); day.setUTCDate(0); to = day.toISOString().slice(0, 10); from = to.slice(0, 7) + '-01';
    } else if (preset !== 'today') throw Error('الفترة غير معروفة.');
    if (!M.validDay(from) || !M.validDay(to)) throw Error('الفترة خارج نطاق التواريخ المتاح.');
    return { from, to };
  }
  return { build, range };
});
