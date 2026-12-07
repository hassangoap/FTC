(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.TechDeskModel = factory();
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';
  const MAX = 1000000000000;
  const methods = ['cash', 'card', 'transfer', 'instapay', 'vodafone', 'cod'];
  const statuses = ['received', 'in_progress', 'ready', 'delivered', 'cancelled'];
  function fail(message) { throw new Error(message); }
  function check(ok, message) { if (!ok) fail(message); }
  function text(value, label, max = 300, required = false) {
    check(typeof value === 'string', 'بيانات غير صحيحة: ' + label);
    const s = value.trim();
    check(s.length <= max && (!required || s.length > 0), 'راجع ' + label);
    return s;
  }
  function integer(n, label, max = MAX, min = 0) {
    check(Number.isSafeInteger(n) && n >= min && n <= max, 'قيمة غير صحيحة: ' + label);
    return n;
  }
  function normalize(s) {
    return String(s).replace(/[٠-٩]/g, c => String(c.charCodeAt(0) - 1632))
      .replace(/[۰-۹]/g, c => String(c.charCodeAt(0) - 1776)).replace(/٫/g, '.').trim();
  }
  const departments = { computer: 'كمبيوتر', phones: 'تليفونات', cameras: 'كاميرات', other: 'أخرى' };
  function searchKey(value) {
    return normalize(value).normalize('NFKC').toLowerCase().replace(/[أإآٱ]/g, 'ا').replace(/ى/g, 'ي').replace(/ة/g, 'ه')
      .replace(/[\u064b-\u065f\u0670\u0640]/g, '').replace(/[^a-z0-9\u0621-\u064a]+/g, ' ').trim();
  }
  function inferDepartment(x) {
    const key = searchKey(x.category + ' ' + x.name);
    return /كامير|مراقب|cctv|dvr|nvr/.test(key) ? 'cameras' : /موبايل|هاتف|تليفون|جوال|ايفون|iphone/.test(key) ? 'phones' : 'computer';
  }
  const codeKey = value => normalize(value ?? '').toLowerCase();
  const printableCode = value => typeof value === 'string' && value === value.trim() && /^[\x20-\x7e]{1,60}$/.test(value);
  const labelCode = product => printableCode(product.barcode || product.sku) ? product.barcode || product.sku : '';
  function barcode(value) {
    check(typeof value === 'string', 'بيانات غير صحيحة: الباركود');
    const code = normalize(value);
    check(!code || printableCode(code), 'الباركود حتى ٦٠ حرفًا إنجليزيًا أو رقمًا أو رمزًا قابلًا للطباعة');
    return code;
  }
  function invoiceLogo(value) {
    check(typeof value === 'string' && value.length <= 131072, 'شعار الفاتورة أكبر من الحد المدعوم أو صيغته غير صحيحة');
    if (!value) return '';
    const match = /^data:image\/(png|jpeg);base64,([A-Za-z0-9+/]+={0,2})$/.exec(value);
    check(match && match[2].length % 4 === 0 && match[2].startsWith(match[1] === 'png' ? 'iVBORw0KGgo' : '/9j/'), 'شعار الفاتورة يجب أن يكون صورة PNG أو JPEG');
    return value;
  }
  const productSearchCache = new WeakMap();
  function productSearchData(x) {
    let data = productSearchCache.get(x);
    const departmentLabel = departments[x.department] || '';
    if (data && data.name === x.name && data.sku === x.sku && data.barcode === x.barcode && data.sourceCode === x.sourceCode && data.category === x.category && data.department === x.department && data.departmentLabel === departmentLabel) return data;
    const codes = [x.sku, x.barcode, x.sourceCode].filter(Boolean).map(searchKey), nameKey = searchKey(x.name);
    data = { name:x.name, sku:x.sku, barcode:x.barcode, sourceCode:x.sourceCode, category:x.category, department:x.department, departmentLabel,
      direct:[x.barcode,x.sku].filter(Boolean).map(codeKey), codes:codes.map(code=>code.replace(/ /g,'')), nameKey,
      haystack:[nameKey,...codes,searchKey(x.category),searchKey(departmentLabel)].join(' ') };
    productSearchCache.set(x,data);return data;
  }
  function searchProducts(products, term = '', department = 'all', category = '') {
    const raw = codeKey(term), key = searchKey(term), tokens = key.split(/\s+/).filter(Boolean), compact = key.replace(/ /g, '');
    if (!raw) return products.filter(x => (department === 'all' || x.department === department) && (!category || x.category === category));
    const exact = [], alias = [], names = [], matches = [];
    for (const x of products) {
      if ((department !== 'all' && x.department !== department) || category && x.category !== category) continue;
      const data = productSearchData(x);
      if (data.direct.includes(raw)) { exact.push(x); continue; }
      if (!key) continue;
      if (data.codes.includes(compact)) { alias.push(x); continue; }
      if (tokens.every(token => data.haystack.includes(token)) || data.codes.some(code => code.includes(compact))) {
        (data.nameKey.startsWith(key) ? names : matches).push(x);
      }
    }
    return exact.concat(alias, names, matches);
  }
  function resolveProduct(products, term) {
    const raw = codeKey(term), key = searchKey(term).replace(/ /g, '');
    if (!raw) return null;
    let direct=null,directCount=0,alias=null,aliasCount=0;
    for (const x of products) {const data=productSearchData(x);if(data.direct.includes(raw)){direct=x;if(++directCount>1)return null;}if(key&&data.codes.includes(key)){alias=x;aliasCount++;}}
    return directCount ? direct : aliasCount ? aliasCount===1 ? alias : null : products.length===1 ? products[0] : null;
  }
  function warehouseStockLookup(source) {
    const warehouses=new Map();
    for(const row of source.ledger?.bins||[]){let products=warehouses.get(row.warehouseId);if(!products){products=new Map();warehouses.set(row.warehouseId,products);}if(!products.has(row.productId))products.set(row.productId,row.stock);}
    return (warehouseId,productId)=>warehouses.get(warehouseId)?.get(productId)||0;
  }
  function validDay(value) {
    if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
    const [year, month, day] = value.split('-').map(Number);
    if (year < 1 || month < 1 || month > 12 || day < 1) return false;
    const leap = year % 4 === 0 && (year % 100 !== 0 || year % 400 === 0);
    return day <= [31, leap ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31][month - 1];
  }
  function validStamp(value) {
    if (typeof value !== 'string') return false;
    const m = /^(\d{4}-\d{2}-\d{2})T(\d{2}):(\d{2}):(\d{2})(?:\.\d{1,7})?(Z|[+-]\d{2}:\d{2})$/.exec(value);
    if (!m || !validDay(m[1]) || +m[2] > 23 || +m[3] > 59 || +m[4] > 59) return false;
    if (m[5] !== 'Z') { const h = +m[5].slice(1, 3), min = +m[5].slice(4); if (h > 14 || min > 59 || h === 14 && min !== 0) return false; }
    return !Number.isNaN(Date.parse(value));
  }
  function weightedCost(oldQty, oldCost, qty, cost) {
    const denominator = BigInt(oldQty + qty), numerator = BigInt(oldQty) * BigInt(oldCost) + BigInt(qty) * BigInt(cost);
    return Number((numerator * 2n + denominator) / (denominator * 2n));
  }
  function invoiceUnitCost(product, qty, previous) {
    if (!previous) return product.cost;
    return qty <= previous.qty ? previous.cost : weightedCost(previous.qty, previous.cost, qty - previous.qty, product.cost);
  }
  function catalogPreview(s, catalog) {
    const names = new Set(s.products.map(x => searchKey(x.name)));
    return catalog.items.map(x => ({ ...x, existing: names.has(searchKey(x.name)) }));
  }
  function amount(s) {
    const v = normalize(s);
    check(/^\d+(?:\.\d{1,2})?$/.test(v), 'اكتب مبلغًا صحيحًا بحد أقصى رقمين بعد العلامة العشرية');
    const a = v.split('.');
    return integer(Number(a[0]) * 100 + Number((a[1] || '').padEnd(2, '0')), 'المبلغ');
  }
  function quantity(s, allowZero = false) {
    const v = normalize(s);
    check(/^\d+$/.test(v), 'الكمية يجب أن تكون عددًا صحيحًا');
    return integer(Number(v), 'الكمية', 1000000, allowZero ? 0 : 1);
  }
  function uid() {
    return globalThis.crypto?.randomUUID?globalThis.crypto.randomUUID():typeof require==='function'?require('node:crypto').randomUUID():'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g,c=>{const r=globalThis.crypto.getRandomValues(new Uint8Array(1))[0]&15;return(c==='x'?r:r&3|8).toString(16);});
  }
  function empty() {
    return { schema: 3, settings: { companyName: 'شركة الكمبيوتر', phone: '', address: '', currency: 'ج.م', invoiceNote: 'شكرًا لتعاملكم معنا' },
      counters: { invoice: 1, repair: 1, quote: 1 }, products: [], customers: [], invoices: [], repairs: [], movements: [], expenses: [], quotes: [], audit: [], catalogBatches: [] };
  }
  function migrate(source) {
    const s = JSON.parse(JSON.stringify(source));
    if (s.schema === 1) { s.schema = 2; s.quotes = []; s.audit = []; s.counters.quote = 1; }
    if (s.schema === 2) {
      s.schema = 3; s.catalogBatches = [];
      for (const x of s.products) Object.assign(x, { department: inferDepartment(x), priceSet: true, sourceCode: '', warranty: '', note: '', unit: 'قطعة', sourceBatch: '' });
    }
    validate(s); return s;
  }
  function allow(role, command, payload = {}) {
    if (role === 'admin') return true;
    return role === 'staff' && ['customer', 'invoice', 'invoicePayment', 'repair', 'repairPayment', 'repairUpdate', 'quote', 'quoteStatus', 'quoteConvert'].includes(command)
      && !(command === 'repairUpdate' && payload.status === 'cancelled') && !(command === 'quoteStatus' && payload.status === 'cancelled');
  }
  function project(source, role) {
    const s = JSON.parse(JSON.stringify(source));
    if (role !== 'admin') {
      s.products.forEach(x => x.cost = 0); s.invoices.forEach(x => x.lines.forEach(z => z.cost = 0));
      s.movements.forEach(x => { x.unitCost = 0; x.supplier = ''; if (x.kind === 'purchase') x.note = ''; });
      s.expenses = []; s.audit = []; s.catalogBatches.forEach(x => x.totalCost = 0);
    }
    return s;
  }
  function find(list, id, label) {
    const item = list.find(x => x.id === id);
    check(item, (label || 'السجل') + ' غير موجود');
    return item;
  }
  function paid(record) { return record.payments.reduce((n, x) => n + x.amount, 0); }
  function due(record) { return record.status === 'cancelled' ? 0 : record.total - (record.creditTotal || 0) - paid(record) + (record.refundTotal || 0); }
  function date(s) {
    const d = new Date(s); check(Number.isFinite(d.getTime()), 'تاريخ غير صحيح');
    return String(d.getFullYear()).padStart(4, '0') + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
  }
  function customerDue(state, id) {
    return [...state.invoices, ...state.repairs].filter(x => x.customerId === id).reduce((n, x) => n + due(x), 0) + (state.ledger?.openings || []).filter(x=>x.partyType==='customer'&&x.partyId===id).reduce((n,x)=>n+x.amount-x.paid,0);
  }
  function inventoryPlan(s, command, p) {
    check(['purchaseBatch', 'stockCount'].includes(command), 'عملية مخزون غير صحيحة');
    const purchase = command === 'purchaseBatch', limit = purchase ? 100 : 1000;
    check(Array.isArray(p.items) && p.items.length > 0 && p.items.length <= limit, 'أضف أصنافًا بحد أقصى ' + limit);
    const seen = new Set(); let total = 0;
    const items = p.items.map(row => {
      check(row && typeof row === 'object' && !seen.has(row.productId), 'الصنف مكرر أو غير صحيح'); seen.add(row.productId);
      const x = find(s.products, row.productId, 'الصنف'); check(!x.archived, 'أعد تفعيل الصنف أولًا: ' + x.name);
      if (purchase) {
        const qty = integer(row.qty, 'الكمية', 1000000, 1), cost = integer(row.cost, 'تكلفة الوحدة');
        integer(x.stock + qty, 'الرصيد بعد التوريد', 1000000); total = integer(total + integer(qty * cost, 'قيمة البند'), 'إجمالي التوريد');
        return { productId: x.id, name: x.name, sku: x.sku, before: x.stock, after: x.stock + qty, delta: qty, cost, newCost: weightedCost(x.stock, x.cost, qty, cost) };
      }
      check(integer(row.expectedStock, 'رصيد الجرد المسجل', 1000000) === x.stock, 'تغير رصيد الصنف؛ أعد فتح الجرد: ' + x.name);
      const stock = integer(row.stock, 'الرصيد الفعلي', 1000000);
      return { productId: x.id, name: x.name, sku: x.sku, before: x.stock, after: stock, delta: stock - x.stock, cost: x.cost };
    }).filter(row => row.delta !== 0);
    check(items.length > 0, 'لا توجد فروق جرد لتسجيلها');
    const note = text(p.note, purchase ? 'ملاحظة التوريد' : 'سبب الجرد', purchase ? 400 : 500, !purchase);
    const supplier = purchase ? text(p.supplier, 'المورد', 150) : '';
    const reference = purchase ? text(p.supplierInvoice === undefined ? '' : p.supplierInvoice, 'مستند المورد', 80) : '';
    return { items, total, supplier, note: (reference ? 'مستند المورد: ' + reference + (note ? '\n' : '') : '') + note };
  }
  function searchInvoices(s, { term = '', status = 'all', from = '', to = '' } = {}) {
    check((!from || validDay(from)) && (!to || validDay(to)) && (!from || !to || from <= to), 'حدد فترة صحيحة للفواتير');
    const key = searchKey(term), tokens = key.split(/\s+/).filter(Boolean), compact = key.replace(/ /g, '');
    return s.invoices.filter(x => {
      const day = date(x.createdAt), outstanding = due(x);
      if (from && day < from || to && day > to) return false;
      if (status !== 'all' && !(status === 'cancelled' && x.status === 'cancelled' || status === 'unpaid' && outstanding > 0 || status === 'partial' && outstanding > 0 && paid(x) > 0 || status === 'paid' && x.status !== 'cancelled' && outstanding === 0)) return false;
      const haystack = searchKey([x.number, x.customerName, x.customerPhone, x.note, x.quoteNumber || '', ...x.lines.flatMap(z => [z.name, z.sku])].join(' '));
      return !key || tokens.every(t => haystack.includes(t)) || [x.number, x.customerPhone, ...x.lines.map(z => z.sku)].some(v => searchKey(v).replace(/ /g, '').includes(compact));
    }).sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt) || Number(b.number.slice(4)) - Number(a.number.slice(4)));
  }
  function invoiceSummary(items) {
    const active = items.filter(x => x.status !== 'cancelled');
    return { count: items.length, cancelled: items.length - active.length,
      total: reportMoney(active.reduce((n, x) => n + BigInt(x.total-(x.creditTotal||0)), 0n)),
      paid: reportMoney(active.reduce((n, x) => n + BigInt(paid(x)-(x.refundTotal||0)), 0n)), due: reportMoney(active.reduce((n, x) => n + BigInt(due(x)), 0n)) };
  }
  function stockLedger(s, { term = '', productId = '', department = 'all', kind = 'all', from = '', to = '' } = {}) {
    check((!from || validDay(from)) && (!to || validDay(to)) && (!from || !to || from <= to), 'حدد فترة صحيحة للمخزون');
    const products = new Map(s.products.map(x => [x.id, x])), invoices = new Map(s.invoices.map(x => [x.id, x]));
    const balances = new Map(), key = searchKey(term), tokens = key.split(/\s+/).filter(Boolean), compact = key.replace(/ /g, '');
    const rows = [];
    for (const x of s.movements) {
      const before = balances.get(x.productId) || 0, after = before + x.delta; balances.set(x.productId, after);
      const product = products.get(x.productId), invoice = invoices.get(x.refId), day = date(x.at);
      if (productId && x.productId !== productId || department !== 'all' && product.department !== department || kind !== 'all' && x.kind !== kind || from && day < from || to && day > to) continue;
      const haystack = searchKey([product.name, product.sku, product.sourceCode, x.supplier, x.note, invoice ? invoice.number : '', x.refId].join(' '));
      if (key && !tokens.every(t => haystack.includes(t)) && ![product.sku, product.sourceCode || '', invoice ? invoice.number : ''].some(v => searchKey(v).replace(/ /g, '').includes(compact))) continue;
      rows.push({ ...x, before, after, name: product.name, sku: product.sku, unit: product.unit, department: product.department, invoiceNumber: invoice ? invoice.number : '' });
    }
    return rows.reverse();
  }
  function payment(record, p, at, newId) {
    const n = integer(p.amount, 'المبلغ المدفوع');
    check(methods.includes(p.method), 'حدد طريقة الدفع');
    check(record.status !== 'cancelled', 'السجل ملغي');
    check(n <= due(record), 'المبلغ المدفوع أكبر من المتبقي');
    if (n) record.payments.push({ id: newId(), amount: n, method: p.method, at, ...(['instapay','vodafone'].includes(p.method)?{reference:text(p.paymentReference||p.reference||'', 'مرجع التحويل',120,true)}:{}) });
  }
  function apply(source, command, p, now = new Date().toISOString(), newId = uid) {
    const s = JSON.parse(JSON.stringify(source));
    let result;
    const move = (product, delta, kind, unitCost, refId, supplier = '', note = '') => {
      s.movements.push({ id: newId(), productId: product.id, delta, kind, unitCost, refId, supplier, note, at: now });
      product.stock += delta;
    };
    switch (command) {
      case 'settings':
        s.settings.companyName = text(p.companyName, 'اسم الشركة', 120, true);
        s.settings.phone = text(p.phone, 'الهاتف', 50);
        s.settings.address = text(p.address, 'العنوان', 250);
        s.settings.invoiceNote = text(p.invoiceNote, 'ملاحظة الفاتورة', 500);
        if (p.invoiceLogo !== undefined) {
          const logo = invoiceLogo(p.invoiceLogo);
          if (logo) s.invoiceLogo = logo; else delete s.invoiceLogo;
        }
        break;
      case 'customer': {
        const values = { name: text(p.name, 'اسم العميل', 120, true), phone: text(p.phone, 'رقم الهاتف', 50), note: text(p.note, 'الملاحظات', 1000) };
        if (p.id) { const c = find(s.customers, p.id, 'العميل'); Object.assign(c, values); result = c.id; }
        else { const c = { id: newId(), ...values, createdAt: now }; s.customers.push(c); result = c.id; }
        break;
      }
      case 'product': {
        const sku = text(p.sku, 'كود الصنف', 60, true);
        check(!s.products.some(x => x.id !== p.id && x.sku.toLowerCase() === sku.toLowerCase()), 'كود الصنف مستخدم من قبل');
        const values = { sku, name: text(p.name, 'اسم الصنف', 160, true), category: text(p.category, 'التصنيف', 80, true), price: integer(p.price, 'سعر البيع'), low: integer(p.low, 'حد التنبيه', 1000000) };
        const previous = p.id ? find(s.products, p.id, 'الصنف') : null;
        if (p.barcode !== undefined) values.barcode = barcode(p.barcode);
        for (const [key, max, fallback] of [['sourceCode', 100, ''], ['warranty', 250, ''], ['note', 1000, ''], ['unit', 30, 'قطعة']]) values[key] = text(p[key] === undefined ? previous ? previous[key] : fallback : p[key], key, max, key === 'unit');
        values.department = p.department || (previous ? previous.department : inferDepartment(values));
        check(Object.hasOwn(departments, values.department), 'اختر قسمًا صحيحًا');
        values.priceSet = p.priceSet === undefined ? previous ? previous.priceSet : true : p.priceSet;
        check(typeof values.priceSet === 'boolean' && (values.priceSet || values.price === 0), 'راجع حالة سعر البيع');
        if (p.id) { Object.assign(previous, values); result = previous.id; }
        else {
          const x = { id: newId(), ...values, cost: integer(p.cost, 'تكلفة الوحدة'), stock: 0, archived: false, createdAt: now, sourceBatch: '' };
          s.products.push(x); const n = integer(p.stock, 'الرصيد الافتتاحي', 1000000);
          if (n) move(x, n, 'opening', x.cost, x.id, '', 'رصيد افتتاحي');
          result = x.id;
        }
        break;
      }
      case 'catalogImport': {
        const batch = text(p.id, 'دفعة البضاعة', 100, true);
        check(!s.catalogBatches.some(x => x.id === batch) && !s.products.some(x => x.sourceBatch === batch), 'تمت إضافة هذه القائمة من قبل');
        check(Array.isArray(p.items) && p.items.length > 0 && p.items.length <= 1000, 'قائمة بضاعة غير صحيحة');
        let count = 0, units = 0, totalCost = 0, skipped = 0;
        for (const row of catalogPreview(s, p)) {
          const qty = integer(row.stock, 'كمية المصدر', 1000000), cost = integer(row.cost, 'تكلفة المصدر');
          check(integer(row.sourceTotal, 'إجمالي المصدر') === qty * cost, 'إجمالي المصدر لا يطابق الكمية والتكلفة');
          if (row.existing) { skipped++; continue; }
          let sku = text(row.sku, 'الكود الداخلي', 45, true), base = sku, suffix = 1;
          while (s.products.some(x => x.sku.toLowerCase() === sku.toLowerCase() || x.barcode && codeKey(x.barcode) === codeKey(sku))) sku = base + '-' + (++suffix);
          check(Object.hasOwn(departments, row.department), 'قسم مصدر غير صحيح');
          const x = { id: newId(), sku, name: text(row.name, 'اسم الصنف', 160, true), category: text(row.category, 'التصنيف', 80, true), department: row.department,
            price: 0, priceSet: false, cost, stock: 0, low: 1, archived: false, createdAt: now,
            sourceCode: text(row.sourceCode, 'كود المصدر', 100), warranty: text(row.warranty, 'الضمان', 250), note: text(row.note, 'ملاحظات', 1000), unit: text(row.unit, 'الوحدة', 30, true), sourceBatch: batch };
          s.products.push(x); if (qty) move(x, qty, 'opening', cost, x.id, '', 'قائمة البضاعة المرسلة • رصيد افتتاحي');
          count++; units += qty; totalCost = integer(totalCost + qty * cost, 'قيمة الدفعة');
        }
        s.catalogBatches.push({ id: batch, title: text(p.title, 'عنوان القائمة', 160, true), policy: text(p.policy, 'سياسة المورد', 1500), count, units, totalCost, skipped, at: now });
        result = batch; break;
      }
      case 'priceList': {
        check(Array.isArray(p.items) && p.items.length > 0 && p.items.length <= 1000, 'اختر أصنافًا للتسعير'); const seen = new Set();
        for (const row of p.items) {
          check(!seen.has(row.id), 'صنف مكرر'); seen.add(row.id); const x = find(s.products, row.id, 'الصنف');
          x.price = integer(row.price, 'سعر البيع'); x.priceSet = true;
        }
        break;
      }
      case 'archive': { const x = find(s.products, p.id, 'الصنف'); x.archived = !x.archived; break; }
      case 'purchase': {
        const x = find(s.products, p.productId, 'الصنف'); check(!x.archived, 'أعد تفعيل الصنف أولًا');
        const n = integer(p.qty, 'الكمية', 1000000, 1), cost = integer(p.cost, 'تكلفة الوحدة');
        integer(n * cost, 'إجمالي التوريد'); integer(n + x.stock, 'الرصيد بعد التوريد', 1000000);
        x.cost = weightedCost(x.stock, x.cost, n, cost);
        move(x, n, 'purchase', cost, newId(), text(p.supplier, 'المورد', 150), text(p.note, 'الملاحظة', 500));
        break;
      }
      case 'purchaseBatch': case 'stockCount': {
        const plan = inventoryPlan(s, command, p); result = newId();
        for (const row of plan.items) {
          const x = find(s.products, row.productId);
          if (command === 'purchaseBatch') x.cost = row.newCost;
          move(x, row.delta, command === 'purchaseBatch' ? 'purchase' : 'adjustment', row.cost, result, plan.supplier, plan.note);
        }
        break;
      }
      case 'adjust': {
        const x = find(s.products, p.productId, 'الصنف');
        const target = integer(p.stock, 'الرصيد الفعلي', 1000000), note = text(p.note, 'سبب التسوية', 500, true);
        check(target !== x.stock, 'الرصيد لم يتغير'); move(x, target - x.stock, 'adjustment', x.cost, newId(), '', note); break;
      }
      case 'invoice': {
        const existing = p.id ? find(s.invoices, p.id, 'الفاتورة') : null;
        const oldLines = existing ? JSON.parse(JSON.stringify(existing.lines)) : [];
        if (existing) {
          check(existing.status === 'active', 'لا يمكن تعديل فاتورة ملغاة');
          check(!(existing.creditTotal || 0)&&!(s.ledger?.returns||[]).some(r=>r.type==='sale'&&r.documentId===existing.id), 'لا يمكن تعديل فاتورة عليها مرتجعات مسجلة');
          check(!existing.deliveryId && !existing.quoteId, 'لا يمكن تعديل فاتورة مرتبطة بإذن تسليم أو عرض سعر محول');
        }
        check(Array.isArray(p.lines) && p.lines.length > 0 && p.lines.length <= 100, 'أضف صنفًا واحدًا على الأقل');
        const seen = new Set();
        const lines = p.lines.map(line => {
          check(!seen.has(line.productId), 'الصنف مكرر؛ عدّل كميته في السطر نفسه'); seen.add(line.productId);
          const x = find(s.products, line.productId, 'الصنف'), oldLine = oldLines.find(z => z.productId === x.id);
          const qty = integer(line.qty, 'الكمية', 1000000, 1); check(!x.archived || oldLine && qty <= oldLine.qty, 'الصنف مؤرشف');
          check(x.stock >= qty - (oldLine?.qty || 0), 'الرصيد غير كافٍ للصنف: ' + x.name);
          const price = integer(line.price, 'سعر البيع'); check(x.priceSet || price > 0, 'حدد سعر البيع للصنف: ' + x.name);
          const cost = invoiceUnitCost(x, qty, oldLine);
          return { productId: x.id, sku: x.sku, name: x.name, qty, price, cost, total: integer(price * qty, 'إجمالي الصنف') };
        });
        const subtotal = integer(lines.reduce((n, x) => n + x.total, 0), 'إجمالي الفاتورة');
        const discount = integer(p.discount, 'الخصم'); check(discount <= subtotal, 'الخصم أكبر من إجمالي الفاتورة');
        const taxRateBp = integer(p.taxRateBp || 0, 'نسبة الضريبة', 10000), taxTotal = integer(Number((BigInt(subtotal - discount) * BigInt(taxRateBp) + 5000n) / 10000n), 'الضريبة');
        let customer = p.customerId ? find(s.customers, p.customerId, 'العميل') : null;
        if (p.newCustomer !== undefined && p.newCustomer !== null) {
          check(!customer && p.newCustomer && typeof p.newCustomer === 'object' && !Array.isArray(p.newCustomer), 'اختر عميلًا مسجلًا أو أضف عميلًا جديدًا');
          customer = { id: newId(), name: text(p.newCustomer.name, 'اسم العميل الجديد', 120, true), phone: text(p.newCustomer.phone, 'هاتف العميل الجديد', 50), note: '', createdAt: now };
          s.customers.push(customer);
        }
        const total = integer(subtotal - discount + taxTotal, 'الإجمالي بعد الضريبة');
        if (existing) {
          const paidBefore = paid(existing), hasSettlement = existing.payments.some(z => z.settlementId || z.method === 'cod') || (s.ledger?.settlements || []).some(z=>z.allocations.some(a=>a.id===existing.id));
          if (hasSettlement || paidBefore) check((customer ? customer.id : '') === existing.customerId, 'لا يمكن تغيير العميل بعد تسجيل تحصيل؛ راجع المستندات المرتبطة');
          existing.customerId = customer ? customer.id : '';
          existing.customerName = customer ? customer.name : 'عميل نقدي';
          existing.customerPhone = customer ? customer.phone : '';
          existing.lines = lines; existing.subtotal = subtotal; existing.discount = discount;
          existing.taxRateBp = taxRateBp; existing.taxTotal = taxTotal; existing.total = total;
          existing.note = text(p.note, 'الملاحظة', 500); existing.updatedAt = now;
          const desiredPaid = p.amount === undefined ? paidBefore : integer(p.amount, 'إجمالي المدفوع بعد التعديل');
          check(desiredPaid >= paidBefore, 'التحصيلات السابقة محفوظة؛ استخدم المرتجع لرد مبلغ فعلي');
          check(desiredPaid <= total, 'المدفوع المسجل يتجاوز إجمالي الفاتورة بعد التعديل');
          if (desiredPaid > paidBefore) payment(existing, { ...p, amount: desiredPaid - paidBefore }, now, newId);
          check(customer || due(existing) === 0, 'حدد عميلًا عند البيع الآجل');
          for (const productId of new Set([...oldLines, ...lines].map(z => z.productId))) {
            const oldLine = oldLines.find(z => z.productId === productId), next = lines.find(z => z.productId === productId), delta = (oldLine?.qty || 0) - (next?.qty || 0);
            if (!delta) continue;
            const product = find(s.products, productId), cost = delta > 0 ? oldLine.cost : product.cost;
            if (delta > 0) product.cost = weightedCost(product.stock, product.cost, delta, cost);
            move(product, delta, 'invoiceAmendment', cost, existing.id, '', 'فرق كمية بتعديل ' + existing.number);
          }
          result = existing.id; break;
        }
        const record = { id: newId(), number: 'INV-' + String(s.counters.invoice++).padStart(5, '0'),
          customerId: customer ? customer.id : '', customerName: customer ? customer.name : 'عميل نقدي', customerPhone: customer ? customer.phone : '',
          company: { ...s.settings }, lines, subtotal, discount, taxRateBp, taxTotal, total,
          payments: [], status: 'active', note: text(p.note, 'الملاحظة', 500), createdAt: now };
        payment(record, p, now, newId);
        check(customer || due(record) === 0, 'حدد عميلًا عند البيع الآجل');
        for (const line of lines) move(find(s.products, line.productId), -line.qty, 'sale', line.cost, record.id);
        s.invoices.push(record); result = record.id; break;
      }
      case 'invoicePayment': { const x = find(s.invoices, p.id, 'الفاتورة'); check(p.amount > 0, 'أدخل مبلغ التحصيل'); payment(x, p, now, newId); break; }
      case 'voidInvoice': {
        const x = find(s.invoices, p.id, 'الفاتورة'); check(x.status === 'active', 'الفاتورة ملغاة بالفعل');
        x.status = 'cancelled'; x.voidAt = now; x.voidReason = text(p.reason, 'سبب الإلغاء', 500, true); x.refund = paid(x);
        for (const line of x.lines) {
          const product = find(s.products, line.productId);
          integer(product.stock + line.qty, 'الرصيد بعد المرتجع', 1000000);
          product.cost = weightedCost(product.stock, product.cost, line.qty, line.cost);
          move(product, line.qty, 'return', line.cost, x.id);
        }
        break;
      }
      case 'repair': {
        const customer = find(s.customers, p.customerId, 'العميل');
        check(p.expected === '' || validDay(p.expected), 'راجع موعد التسليم');
        const x = { id: newId(), number: 'SRV-' + String(s.counters.repair++).padStart(5, '0'), customerId: customer.id,
          customerName: customer.name, customerPhone: customer.phone, company: { ...s.settings },
          device: text(p.device, 'الجهاز', 200, true), serial: text(p.serial, 'السيريال', 120),
          issue: text(p.issue, 'العطل', 1500, true), accessories: text(p.accessories, 'الملحقات', 500),
          note: text(p.note, 'ملاحظات الفني', 1500), expected: p.expected,
          total: integer(p.total, 'قيمة الصيانة'), payments: [], status: 'received', createdAt: now, history: [{ status: 'received', at: now }] };
        payment(x, p, now, newId); s.repairs.push(x); result = x.id; break;
      }
      case 'repairUpdate': {
        const x = find(s.repairs, p.id, 'أمر الصيانة');
        check(!['delivered', 'cancelled'].includes(x.status), 'أمر الصيانة مغلق');
        const transitions = { received: ['received', 'in_progress', 'ready', 'cancelled'], in_progress: ['in_progress', 'ready', 'cancelled'], ready: ['ready', 'in_progress', 'delivered', 'cancelled'] };
        check(transitions[x.status].includes(p.status), 'هذا الانتقال غير متاح؛ حدّد جاهز للتسليم أولًا');
        x.total = integer(p.total, 'قيمة الصيانة'); check(x.total >= paid(x), 'قيمة الصيانة أقل من المبلغ المحصل');
        x.note = text(p.note, 'ملاحظات الفني', 1500);
        if (p.status !== x.status) {
          x.status = p.status; x.history.push({ status: p.status, at: now });
          if (p.status === 'delivered') x.deliveredAt = now;
          if (p.status === 'cancelled') { x.voidAt = now; x.refund = paid(x); }
        }
        break;
      }
      case 'repairPayment': { const x = find(s.repairs, p.id, 'أمر الصيانة'); check(p.amount > 0, 'أدخل مبلغ التحصيل'); payment(x, p, now, newId); break; }
      case 'expense': {
        s.expenses.push({ id: newId(), title: text(p.title, 'وصف المصروف', 250, true), category: text(p.category, 'التصنيف', 80, true),
          amount: integer(p.amount, 'المصروف', MAX, 1), note: text(p.note, 'الملاحظة', 500), status: 'active', at: now }); break;
      }
      case 'voidExpense': {
        const x = find(s.expenses, p.id, 'المصروف'); check(x.status === 'active', 'المصروف ملغي بالفعل');
        x.voidReason = text(p.reason, 'سبب الإلغاء', 500, true); x.voidAt = now; x.status = 'cancelled'; break;
      }
      case 'quote': {
        const existing = p.id ? find(s.quotes, p.id, 'عرض السعر') : null;
        check(!existing || !['converted', 'cancelled'].includes(existing.status), 'عرض السعر مغلق');
        const customer = find(s.customers, p.customerId, 'العميل'), seen = new Set();
        check(Array.isArray(p.lines) && p.lines.length > 0 && p.lines.length <= 100, 'أضف بندًا واحدًا على الأقل');
        const lines = p.lines.map(line => {
          const product = find(s.products, line.productId, 'الصنف'); check(!product.archived, 'الصنف مؤرشف');
          check(!seen.has(product.id), 'الصنف مكرر'); seen.add(product.id);
          const qty = integer(line.qty, 'الكمية', 1000000, 1), price = integer(line.price, 'السعر'); check(product.priceSet || price > 0, 'حدد سعر البيع للصنف: ' + product.name);
          return { productId: product.id, sku: product.sku, name: product.name, qty, price, total: integer(qty * price, 'إجمالي البند') };
        });
        const subtotal = integer(lines.reduce((n, z) => n + z.total, 0), 'الإجمالي'), discount = integer(p.discount, 'الخصم');
        check(discount <= subtotal, 'الخصم أكبر من الإجمالي');
        check(validDay(p.validUntil) && p.validUntil >= date(now), 'حدد صلاحية العرض من اليوم أو بعده');
        const taxRateBp = integer(p.taxRateBp || 0, 'نسبة الضريبة', 10000), taxTotal = integer(Number((BigInt(subtotal - discount) * BigInt(taxRateBp) + 5000n) / 10000n), 'الضريبة');
        const x = { id: existing ? existing.id : newId(), number: existing ? existing.number : 'QUO-' + String(s.counters.quote++).padStart(5, '0'),
          customerId: customer.id, customerName: customer.name, customerPhone: customer.phone, company: { ...s.settings },
          lines, subtotal, discount, taxRateBp, taxTotal, total: integer(subtotal - discount + taxTotal, 'الإجمالي'), validUntil: p.validUntil, note: text(p.note, 'الملاحظات', 1500),
          terms: text(p.terms, 'شروط العرض', 1500), status: 'draft', createdAt: existing ? existing.createdAt : now, updatedAt: now, version: existing ? existing.version + 1 : 1 };
        if (existing) s.quotes[s.quotes.findIndex(z => z.id === existing.id)] = x; else s.quotes.push(x);
        result = x.id; break;
      }
      case 'quoteStatus': {
        const x = find(s.quotes, p.id, 'عرض السعر'); check(!['converted', 'cancelled'].includes(x.status), 'عرض السعر مغلق');
        check(['draft', 'sent', 'accepted', 'declined', 'cancelled'].includes(p.status), 'حالة العرض غير صحيحة');
        x.status = p.status; x.updatedAt = now; break;
      }
      case 'quoteConvert': {
        const x = find(s.quotes, p.id, 'عرض السعر'); check(x.status === 'accepted' && !x.invoiceId, 'يجب قبول العرض أولًا، ولا يمكن تحويله مرتين');
        check(x.validUntil >= date(now), 'انتهت صلاحية العرض؛ حدّث العرض واعتمده قبل التحويل');
        const converted = apply(s, 'invoice', { customerId: x.customerId, lines: x.lines, discount: x.discount, taxRateBp: x.taxRateBp || 0, amount: p.amount, method: p.method, paymentReference: p.paymentReference, reference: p.reference, note: x.note.slice(0, 500) }, now, newId);
        Object.assign(s, converted.data);
        const quote = find(s.quotes, p.id); quote.status = 'converted'; quote.invoiceId = converted.result; quote.updatedAt = now;
        const invoice = find(s.invoices, converted.result); invoice.quoteId = quote.id; invoice.quoteNumber = quote.number;
        result = invoice.id; break;
      }
      default: fail('عملية غير معروفة');
    }
    validate(s);
    return { data: s, result };
  }
  function validate(s) {
    check(s && typeof s === 'object' && s.schema === 3, 'نسخة البيانات غير مدعومة');
    check(s.settings && s.counters, 'ملف البيانات غير مكتمل');
    text(s.settings.companyName, 'اسم الشركة', 120, true); text(s.settings.phone, 'الهاتف', 50);
    text(s.settings.address, 'العنوان', 250); text(s.settings.invoiceNote, 'ملاحظة الفاتورة', 500);
    if (s.invoiceLogo !== undefined) invoiceLogo(s.invoiceLogo);
    check(s.settings.currency === 'ج.م', 'عملة الملف غير مدعومة');
    integer(s.counters.invoice, 'عداد الفواتير', 1000000000, 1); integer(s.counters.repair, 'عداد الصيانة', 1000000000, 1);
    integer(s.counters.quote, 'عداد العروض', 1000000000, 1);
    const sets = {};
    for (const key of ['products', 'customers', 'invoices', 'repairs', 'movements', 'expenses', 'quotes']) {
      check(Array.isArray(s[key]) && s[key].length <= 100000, 'راجع مجموعة ' + key);
      sets[key] = new Set();
      for (const x of s[key]) { check(x && typeof x === 'object', 'سجل بيانات غير صالح'); text(x.id, 'معرف السجل', 100, true); check(!sets[key].has(x.id), 'معرف سجل مكرر'); sets[key].add(x.id); }
    }
    const validDate = d => check(validStamp(d), 'تاريخ غير صحيح');
    const sku = new Set(), skuOwners = new Map(), barcodeOwners = new Map();
    for (const x of s.products) {
      text(x.sku, 'الكود', 60, true); check(!sku.has(x.sku.toLowerCase()), 'كود صنف مكرر'); sku.add(x.sku.toLowerCase());
      const key = codeKey(x.sku);
      skuOwners.set(key, skuOwners.has(key) ? null : x.id);
      if (x.barcode !== undefined) {
        check(barcode(x.barcode) === x.barcode, 'الباركود غير محفوظ بالصيغة الصحيحة');
        if (x.barcode) {
          const id = codeKey(x.barcode);
          check(!barcodeOwners.has(id), 'الباركود مستخدم لصنف آخر');
          barcodeOwners.set(id, x.id);
        }
      }
      text(x.name, 'الصنف', 160, true); text(x.category, 'التصنيف', 80, true); integer(x.price, 'سعر البيع'); integer(x.cost, 'التكلفة');
      check(Object.hasOwn(departments, x.department), 'قسم صنف غير صحيح');
      check(typeof x.priceSet === 'boolean' && (x.priceSet || x.price === 0), 'حالة سعر غير صحيحة');
      text(x.sourceCode, 'كود المصدر', 100); text(x.warranty, 'الضمان', 250); text(x.note, 'ملاحظات الصنف', 1000); text(x.unit, 'الوحدة', 30, true); text(x.sourceBatch, 'دفعة المصدر', 100);
      integer(x.stock, 'المخزون' , 1000000); integer(x.low, 'حد التنبيه', 1000000); check(typeof x.archived === 'boolean', 'حالة صنف غير صحيحة'); validDate(x.createdAt);
    }
    for (const [key,id] of barcodeOwners) check(!skuOwners.has(key) || skuOwners.get(key) === id, 'الباركود يطابق كود صنف آخر');
    check(Array.isArray(s.catalogBatches) && s.catalogBatches.length <= 1000, 'دفعات البضاعة غير صحيحة');
    const batches = new Set();
    for (const x of s.catalogBatches) {
      text(x.id, 'الدفعة', 100, true); check(!batches.has(x.id), 'دفعة مكررة'); batches.add(x.id);
      text(x.title, 'عنوان الدفعة', 160, true); text(x.policy, 'سياسة المورد', 1500); validDate(x.at);
      integer(x.count, 'عدد الأصناف', 1000); integer(x.skipped, 'المتخطاة', 1000); integer(x.units, 'وحدات الدفعة', 1000000000); integer(x.totalCost, 'تكلفة الدفعة');
    }
    for (const x of s.customers) { text(x.name, 'العميل', 120, true); text(x.phone, 'الهاتف', 50); text(x.note, 'ملاحظات العميل', 1000); validDate(x.createdAt); }
    const invoiceNumbers = new Set(), repairNumbers = new Set();
    for (const key of ['invoices', 'repairs']) for (const x of s[key]) {
      const numbers = key === 'invoices' ? invoiceNumbers : repairNumbers, prefix = key === 'invoices' ? 'INV-' : 'SRV-';
      check(typeof x.number === 'string' && new RegExp('^' + prefix + '\\d{5,10}$').test(x.number) && !numbers.has(x.number), 'رقم فاتورة مكرر أو غير صحيح'); numbers.add(x.number);
      const counter = key === 'invoices' ? s.counters.invoice : s.counters.repair;
      check(Number(x.number.slice(4)) >= 1 && Number(x.number.slice(4)) < counter, 'عداد الفواتير أقل من آخر فاتورة');
      check(sets.customers.has(x.customerId) || key === 'invoices' && x.customerId === '', 'مرجع عميل غير صحيح');
      text(x.customerName, 'اسم العميل', 120, true); text(x.customerPhone, 'الهاتف', 50);
      check(x.company && typeof x.company === 'object', 'بيانات الشركة غير مكتملة');
      text(x.company.companyName, 'اسم الشركة', 120, true); text(x.company.phone, 'الهاتف', 50); text(x.company.address, 'العنوان', 250); text(x.company.invoiceNote, 'ملاحظة الفاتورة', 500);
      integer(x.total, 'الإجمالي'); validDate(x.createdAt);
      if (key === 'invoices') { integer(x.taxRateBp || 0, 'نسبة الضريبة', 10000); integer(x.taxTotal || 0, 'الضريبة'); check((x.taxTotal || 0) === Number((BigInt(x.subtotal - x.discount) * BigInt(x.taxRateBp || 0) + 5000n) / 10000n), 'ضريبة الفاتورة غير صحيحة'); }
      check(Array.isArray(x.payments) && x.payments.length <= 10000, 'دفعات غير صحيحة'); const ids = new Set();
      for (const p of x.payments) { text(p.id, 'معرف الدفعة', 100, true); check(!ids.has(p.id), 'دفعة مكررة'); ids.add(p.id); integer(p.amount, 'الدفعة', MAX, 1); check(methods.includes(p.method), 'طريقة دفع غير صحيحة'); validDate(p.at); }
      check(paid(x) <= x.total, 'المدفوع يتجاوز الإجمالي');
      if (x.status === 'cancelled') { validDate(x.voidAt); check(x.refund === paid(x), 'قيمة الاسترداد غير صحيحة'); }
      if (key === 'invoices') {
        check(['active', 'cancelled'].includes(x.status), 'حالة فاتورة غير صحيحة'); text(x.note, 'الملاحظة', 500);
        check(x.customerId || x.total === paid(x), 'فاتورة نقدية غير مسددة');
        check(Array.isArray(x.lines) && x.lines.length > 0 && x.lines.length <= 100, 'بنود فاتورة غير صحيحة'); const seen = new Set();
        for (const line of x.lines) {
          check(sets.products.has(line.productId) && !seen.has(line.productId), 'مرجع صنف غير صحيح أو مكرر'); seen.add(line.productId);
          text(line.name, 'الصنف', 160, true); text(line.sku, 'كود الصنف', 60, true); integer(line.qty, 'الكمية', 1000000, 1); integer(line.price, 'السعر'); integer(line.cost, 'تكلفة البيع');
          check(line.total === line.qty * line.price, 'إجمالي بند غير صحيح'); integer(line.total, 'إجمالي البند');
        }
        integer(x.subtotal, 'الإجمالي قبل الخصم'); integer(x.discount, 'الخصم');
        check(x.subtotal === x.lines.reduce((n, z) => n + z.total, 0) && x.discount <= x.subtotal && x.total === x.subtotal - x.discount + (x.taxTotal || 0), 'حسابات الفاتورة غير صحيحة');
        if (x.status === 'cancelled') text(x.voidReason, 'سبب الإلغاء', 500, true);
      } else {
        check(statuses.includes(x.status), 'حالة صيانة غير صحيحة'); text(x.device, 'الجهاز', 200, true); text(x.serial, 'السيريال', 120); text(x.issue, 'العطل', 1500, true);
        text(x.accessories, 'الملحقات', 500); text(x.note, 'ملاحظات الفني', 1500); text(x.expected, 'الموعد', 10);
        check(x.expected === '' || validDay(x.expected), 'موعد صيانة غير صحيح');
        check(Array.isArray(x.history) && x.history.length > 0 && x.history.length <= 10000 && x.history.at(-1).status === x.status, 'سجل حالات الصيانة غير صحيح');
        for (const h of x.history) { check(statuses.includes(h.status), 'سجل صيانة غير صحيح'); validDate(h.at); }
        if (x.status === 'delivered') validDate(x.deliveredAt);
      }
    }
    const balances = new Map(s.products.map(x => [x.id, 0])),invoiceRecords=new Map(s.invoices.map(x=>[x.id,x])),amendedInvoices=new Set(s.movements.filter(m=>m.kind==='invoiceAmendment').map(m=>m.refId));
    const saleMoves = new Map(), returnMoves = new Map();
    for (const x of s.movements) {
      check(sets.products.has(x.productId), 'مرجع حركة مخزون غير صحيح');
      integer(x.delta, 'حركة المخزون', 1000000, -1000000); check(x.delta !== 0, 'حركة مخزون صفرية'); integer(x.unitCost, 'تكلفة الحركة');
      check(['opening', 'purchase', 'adjustment', 'sale', 'return', 'salesReturn', 'purchaseReturn', 'delivery', 'deliveryReturn', 'invoiceAmendment'].includes(x.kind), 'نوع حركة غير صحيح'); validDate(x.at);
      text(x.refId, 'مرجع الحركة', 100, true); text(x.supplier, 'المورد', 150); text(x.note, 'ملاحظة الحركة', 500);
      if (['opening', 'purchase', 'return', 'salesReturn'].includes(x.kind)) check(x.delta > 0, 'حركة توريد سالبة');
      if (['purchaseReturn','delivery'].includes(x.kind)) check(x.delta < 0, 'حركة مرتجع مشتريات موجبة');
      if (x.kind === 'purchase') integer(x.delta * x.unitCost, 'قيمة التوريد');
      if (x.kind === 'sale' || x.kind === 'return' || x.kind === 'invoiceAmendment') {
        check(sets.invoices.has(x.refId) && (x.kind !== 'sale' || x.delta < 0), 'مرجع بيع غير صحيح');
        const invoice = invoiceRecords.get(x.refId), line = invoice.lines.find(z => z.productId === x.productId);
        const changed = amendedInvoices.has(x.refId);
        if (x.kind === 'return' || !changed) check(line && x.unitCost === line.cost, 'حركة مخزون لا تطابق بنود الفاتورة');
        const key = x.refId + '/' + x.productId, map = x.kind === 'return' ? returnMoves : saleMoves;
        map.set(key, (map.get(key) || 0) + x.delta);
      }
      balances.set(x.productId, balances.get(x.productId) + x.delta);
      check(balances.get(x.productId) >= 0 && balances.get(x.productId) <= 1000000, 'تسلسل رصيد المخزون غير صحيح');
    }
    for (const x of s.products) check(balances.get(x.id) === x.stock, 'رصيد المخزون لا يطابق سجل الحركات: ' + x.name);
    for (const m of s.movements) if(m.kind==='sale'||m.kind==='invoiceAmendment'){const doc=invoiceRecords.get(m.refId),line=doc.lines.find(z=>z.productId===m.productId);check(saleMoves.get(m.refId+'/'+m.productId)===-(line?.qty||0),'صافي حركة البيع لا يطابق الفاتورة');}
    for (const x of s.invoices) for (const line of x.lines) {
      const key = x.id + '/' + line.productId;
      if(x.deliveryId){const delivery=s.enterprise?.deliveries?.find(d=>d.id===x.deliveryId),row=delivery?.lines?.find(l=>l.productId===line.productId);check(delivery&&delivery.status==='invoiced'&&delivery.invoiceId===x.id&&row&&row.qty===line.qty&&row.cost===line.cost&&!saleMoves.has(key),'فاتورة إذن التسليم لا تطابق حركاته');}else check(saleMoves.get(key) === -line.qty, 'حركة البيع لا تطابق الفاتورة');
      check((returnMoves.get(key) || 0) === (x.status === 'cancelled' ? line.qty : 0), 'حركة المرتجع لا تطابق الفاتورة');
    }
    for (const x of s.expenses) {
      text(x.title, 'المصروف', 250, true); text(x.category, 'التصنيف', 80, true); text(x.note, 'ملاحظة المصروف', 500); integer(x.amount, 'المصروف', MAX, 1); validDate(x.at);
      check(['active', 'cancelled'].includes(x.status), 'حالة مصروف غير صحيحة');
      if (x.status === 'cancelled') { validDate(x.voidAt); text(x.voidReason, 'سبب إلغاء المصروف', 500, true); }
    }
    const quoteNumbers = new Set(), quoteInvoices = new Set();
    for (const x of s.quotes) {
      check(typeof x.number === 'string' && /^QUO-\d{5,10}$/.test(x.number) && !quoteNumbers.has(x.number), 'رقم عرض مكرر أو غير صحيح'); quoteNumbers.add(x.number);
      check(Number(x.number.slice(4)) >= 1 && Number(x.number.slice(4)) < s.counters.quote && sets.customers.has(x.customerId), 'مرجع عرض سعر غير صحيح');
      text(x.customerName, 'العميل', 120, true); text(x.customerPhone, 'الهاتف', 50); check(x.company && typeof x.company === 'object', 'بيانات شركة العرض غير مكتملة');
      text(x.company.companyName, 'الشركة', 120, true); text(x.company.address, 'العنوان', 250); text(x.company.phone, 'الهاتف', 50); text(x.company.invoiceNote, 'العبارة', 500);
      validDate(x.createdAt); validDate(x.updatedAt); integer(x.version, 'إصدار العرض', 1000000000, 1);
      check(validDay(x.validUntil), 'صلاحية غير صحيحة');
      check(['draft', 'sent', 'accepted', 'declined', 'cancelled', 'converted'].includes(x.status), 'حالة عرض غير صحيحة');
      check(Array.isArray(x.lines) && x.lines.length > 0 && x.lines.length <= 100, 'بنود عرض غير صحيحة'); const seen = new Set();
      for (const line of x.lines) {
        check(sets.products.has(line.productId) && !seen.has(line.productId), 'مرجع صنف العرض غير صحيح'); seen.add(line.productId);
        text(line.name, 'الصنف', 160, true); text(line.sku, 'الكود', 60, true); integer(line.qty, 'الكمية', 1000000, 1); integer(line.price, 'السعر'); integer(line.total, 'الإجمالي');
        check(line.total === line.qty * line.price, 'حساب بند العرض غير صحيح');
      }
      integer(x.subtotal, 'الإجمالي'); integer(x.discount, 'الخصم'); integer(x.total, 'الإجمالي');
      check(x.subtotal === x.lines.reduce((n, z) => n + z.total, 0) && x.discount <= x.subtotal && x.total === x.subtotal - x.discount + (x.taxTotal || 0), 'حسابات العرض غير صحيحة');
      integer(x.taxRateBp || 0, 'نسبة ضريبة العرض', 10000); integer(x.taxTotal || 0, 'ضريبة العرض'); check((x.taxTotal || 0) === Number((BigInt(x.subtotal - x.discount) * BigInt(x.taxRateBp || 0) + 5000n) / 10000n), 'ضريبة العرض غير صحيحة');
      text(x.note, 'الملاحظات', 1500); text(x.terms, 'الشروط', 1500);
      if (x.status === 'converted') {
        check(sets.invoices.has(x.invoiceId) && !quoteInvoices.has(x.invoiceId), 'ربط فاتورة العرض غير صحيح'); quoteInvoices.add(x.invoiceId);
        const invoice = find(s.invoices, x.invoiceId);
        check(invoice.quoteId === x.id && invoice.quoteNumber === x.number && invoice.total === x.total && invoice.customerId === x.customerId, 'ربط العرض بالفاتورة غير صحيح');
        check(invoice.lines.length === x.lines.length && invoice.lines.every(line => x.lines.some(z => z.productId === line.productId && z.qty === line.qty && z.price === line.price)), 'بنود وأسعار الفاتورة لا تطابق العرض');
      } else check(!x.invoiceId, 'عرض غير محوّل مرتبط بفاتورة');
    }
    for (const invoice of s.invoices) if (invoice.quoteId) {
      const quote = find(s.quotes, invoice.quoteId, 'عرض الفاتورة'); check(quote.status === 'converted' && quote.invoiceId === invoice.id, 'مرجع عرض الفاتورة غير صحيح');
    }
    check(Array.isArray(s.audit) && s.audit.length <= 5000, 'سجل عمليات غير صحيح');
    const auditIds = new Set();
    for (const x of s.audit) { check(!auditIds.has(x.id), 'معرف عملية مكرر'); auditIds.add(x.id); text(x.id, 'معرف العملية', 100, true); text(x.userId, 'معرف المستخدم', 100, true); text(x.userName, 'اسم المستخدم', 120, true); text(x.type, 'العملية', 80, true); text(x.reference, 'المرجع', 100); validDate(x.at); }
    return true;
  }
  function report(s, from, to) {
    check(validDay(from) && validDay(to) && from <= to, 'حدد فترة صحيحة للتقرير: البداية قبل النهاية');
    const inside = at => { const d = date(at); return d >= from && d <= to; };
    const sums = Object.fromEntries(['grossSales', 'discounts', 'salesReturns', 'costSold', 'costReturned', 'repairRevenue', 'receipts', 'refunds', 'purchases', 'expensePaid', 'expenseRefunds', 'stockLoss', 'stockGain'].map(k => [k, 0n]));
    const entries = [], categories = new Map(), collection = Object.fromEntries(methods.filter(key=>key!=='cod').map(key=>[key,0n]));
    for (const x of s.invoices) {
      const original=(s.ledger?.invoiceAmendments||[]).find(r=>r.invoiceId===x.id)?.before||x;
      const issued = inside(x.createdAt), returned = x.status === 'cancelled' && inside(x.voidAt); if (!issued && !returned) continue;
      const cost = x.lines.reduce((n, line) => n + BigInt(line.qty) * BigInt(line.cost), 0n);
      if (issued) { sums.grossSales += BigInt(original.subtotal); sums.discounts += BigInt(original.discount); sums.costSold += original.lines.reduce((n,z)=>n+BigInt(z.qty)*BigInt(z.cost),0n); }
      if (returned) { sums.salesReturns += BigInt(x.total); sums.costReturned += cost; }
    }
    for(const r of s.ledger?.invoiceAmendments||[])if(inside(r.at)){sums.grossSales+=BigInt(r.after.subtotal)-BigInt(r.before.subtotal);sums.discounts+=BigInt(r.after.discount)-BigInt(r.before.discount);sums.costSold+=r.after.lines.reduce((n,z)=>n+BigInt(z.qty)*BigInt(z.cost),0n)-r.before.lines.reduce((n,z)=>n+BigInt(z.qty)*BigInt(z.cost),0n);}
    for (const x of s.repairs) if (x.status === 'delivered' && inside(x.deliveredAt)) sums.repairRevenue += BigInt(x.total);
    for (const x of [...s.invoices, ...s.repairs]) {
      const source = x.number.startsWith('INV') ? 'invoice' : 'repair';
      for (const p of x.payments) if (p.method!=='cod'&&inside(p.at)) { sums.receipts += BigInt(p.amount); collection[p.method] += BigInt(p.amount); entries.push({ id: p.id, refId: x.id, source, kind: 'receipt', at: p.at, label: 'تحصيل ' + x.number + ' • ' + x.customerName, amount: p.amount, method: p.method }); }
      if (x.status === 'cancelled' && x.refund && inside(x.voidAt)) { sums.refunds += BigInt(x.refund); entries.push({ id: 'refund-' + x.id, refId: x.id, source, kind: 'refund', at: x.voidAt, label: 'رد مبلغ ' + x.number, amount: -x.refund, method: '' }); }
    }
    for (const x of s.movements) if (x.kind === 'purchase' && inside(x.at)) {
      const value = BigInt(x.delta) * BigInt(x.unitCost); sums.purchases += value;
      entries.push({ id: x.id, refId: x.productId, source: 'product', kind: 'purchase', at: x.at, label: 'توريد مخزون • ' + find(s.products, x.productId).name + (x.supplier ? ' • ' + x.supplier : ''), amount: reportMoney(-value), method: '' });
    }
    for (const x of s.expenses) {
      if (!inside(x.at) && !(x.status === 'cancelled' && inside(x.voidAt))) continue;
      if (!categories.has(x.category)) categories.set(x.category, { category: x.category, paid: 0n, refunded: 0n });
      const category = categories.get(x.category);
      if (inside(x.at)) { sums.expensePaid += BigInt(x.amount); category.paid += BigInt(x.amount); entries.push({ id: x.id, refId: x.id, source: 'expense', kind: 'expense', at: x.at, label: 'مصروف • ' + x.title, amount: -x.amount, method: '' }); }
      if (x.status === 'cancelled' && inside(x.voidAt)) { sums.expenseRefunds += BigInt(x.amount); category.refunded += BigInt(x.amount); entries.push({ id: 'refund-' + x.id, refId: x.id, source: 'expense', kind: 'expenseRefund', at: x.voidAt, label: 'استرداد مصروف • ' + x.title, amount: x.amount, method: '' }); }
    }
    for (const x of s.movements) if (x.kind === 'adjustment' && inside(x.at)) {
      const value = BigInt(x.delta) * BigInt(x.unitCost); if (value < 0n) sums.stockLoss -= value; else sums.stockGain += value;
    }
    sums.sales = sums.grossSales - sums.discounts - sums.salesReturns; sums.cogs = sums.costSold - sums.costReturned;
    sums.expenses = sums.expensePaid - sums.expenseRefunds; sums.margin = sums.sales - sums.cogs;
    sums.revenue = sums.sales + sums.repairRevenue; sums.profit = sums.margin + sums.repairRevenue - sums.expenses;
    sums.inflow = sums.receipts + sums.expenseRefunds; sums.outflow = sums.refunds + sums.purchases + sums.expensePaid;
    sums.cash = sums.inflow - sums.outflow; sums.stockVariance = sums.stockGain - sums.stockLoss;
    const totals = Object.fromEntries(Object.entries(sums).map(([k, v]) => [k, reportMoney(v)]));
    return { ...totals, profitMargin: totals.revenue > 0 ? totals.profit / totals.revenue * 100 : null,
      collections: Object.entries(collection).map(([method, value]) => ({ method, amount: reportMoney(value) })),
      expenseCategories: [...categories.values()].map(x => ({ category: x.category, paid: reportMoney(x.paid), refunded: reportMoney(x.refunded), net: reportMoney(x.paid - x.refunded) })).sort((a, b) => b.net - a.net || a.category.localeCompare(b.category, 'ar')),
      entries: entries.sort((a, b) => new Date(b.at) - new Date(a.at) || a.id.localeCompare(b.id)) };
  }
  function reportMoney(value) { const n = Number(value); check(Number.isSafeInteger(n), 'إجمالي الحسابات يتجاوز الدقة المدعومة؛ اختر فترة أقصر أو راجع القيم الكبيرة'); return n; }
  function accountBalances(s) {
    const customers = new Map(s.customers.map(x => [x.id, { id: x.id, name: x.name, phone: x.phone, sales: 0n, repairs: 0n, pending: 0n }]));
    for (const x of s.invoices) if (x.customerId) customers.get(x.customerId).sales += BigInt(due(x));
    for (const x of s.repairs) { const row = customers.get(x.customerId); row[x.status === 'delivered' ? 'repairs' : 'pending'] += BigInt(due(x)); }
    return [...customers.values()].map(x => ({ id: x.id, name: x.name, phone: x.phone, sales: reportMoney(x.sales), repairs: reportMoney(x.repairs), pending: reportMoney(x.pending), due: reportMoney(x.sales + x.repairs) }))
      .map(x=>{const opening=(s.ledger?.openings||[]).filter(o=>o.partyType==='customer'&&o.partyId===x.id).reduce((n,o)=>n+BigInt(o.amount-o.paid),0n);return opening?{...x,opening:reportMoney(opening),due:reportMoney(BigInt(x.due)+opening)}:x;})
      .filter(x => x.due || x.pending).sort((a, b) => b.due - a.due || b.pending - a.pending || a.name.localeCompare(b.name, 'ar'));
  }
  function reportRange(s, preset, now = new Date()) {
    const end = date(now), start = new Date(now.getFullYear(), now.getMonth(), now.getDate()); let from = end, to = end;
    if (preset === 'week') { start.setDate(start.getDate() - 6); from = date(start); }
    else if (preset === 'month') from = end.slice(0, 7) + '-01';
    else if (preset === 'last-month') { from = date(new Date(now.getFullYear(), now.getMonth() - 1, 1)); to = date(new Date(now.getFullYear(), now.getMonth(), 0)); }
    else if (preset === 'year') from = end.slice(0, 4) + '-01-01';
    else if (preset === 'all') {
      const days = [end];
      for (const x of [...s.invoices, ...s.repairs]) { days.push(date(x.createdAt)); if (x.voidAt) days.push(date(x.voidAt)); if (x.deliveredAt) days.push(date(x.deliveredAt)); for (const p of x.payments) days.push(date(p.at)); }
      for (const x of s.expenses) { days.push(date(x.at)); if (x.voidAt) days.push(date(x.voidAt)); }
      for (const x of s.movements) days.push(date(x.at)); days.sort(); from = days[0]; to = days[days.length - 1];
    } else check(preset === 'today', 'الفترة غير معروفة');
    return { from, to };
  }
  function csv(rows) {
    return '\uFEFF' + rows.map(row => row.map(v => {
      let value = String(v ?? ''); if (/^[\s]*[=+\-@\t\r]/.test(value)) value = "'" + value;
      return '"' + value.replace(/"/g, '""') + '"';
    }).join(',')).join('\r\n');
  }
  const base = { departments, searchKey, searchProducts, resolveProduct, warehouseStockLookup, codeKey, labelCode, invoiceLogo, invoiceUnitCost, validDay, validStamp, weightedCost, catalogPreview, inferDepartment, empty, migrate, allow, project, apply, validate, amount, quantity, normalize, paid, due, customerDue, inventoryPlan, searchInvoices, invoiceSummary, stockLedger, report, reportRange, accountBalances, date, csv };
  const Accounting = typeof module === 'object' && module.exports ? require('./accounting.js') : globalThis.TechDeskAccounting;
  const combined = Accounting ? Accounting.extend(base) : base;
  const CustomerOrders = typeof module === 'object' && module.exports ? require('./customer-orders.js') : globalThis.TechDeskCustomerOrders;
  const modules = CustomerOrders ? CustomerOrders.extend(combined) : combined;
  const Operations = typeof module === 'object' && module.exports ? require('./erp-core.js') : globalThis.TechDeskOperations;
  const operational = Operations ? Operations.extend(modules) : modules;
  const Access = typeof module === 'object' && module.exports ? require('./access.js') : globalThis.TechDeskAccess;
  const CRM = typeof module === 'object' && module.exports ? require('./crm.js') : globalThis.TechDeskCRM;
  const cared = CRM ? CRM.extend(operational) : operational;
  return Access ? Access.extend(cared) : cared;
});
