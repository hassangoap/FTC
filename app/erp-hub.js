(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./model.js'),require('./accounting-review.js'));
  else root.TechDeskERPHub = factory(root.TechDeskModel,root.TechDeskReview);
})(typeof globalThis !== 'undefined' ? globalThis : this, function (M,R) {
  'use strict';

  const groups = {
    commercial: 'المبيعات والعملاء', stock: 'المشتريات والمخزون',
    service: 'الصيانة والمتابعة والشحن', finance: 'الحسابات والمالية',
    team: 'الموظفون والمرتبات', control: 'الإدارة والاعتمادات'
  };
  const kinds = {
    customer: ['عميل', 'commercial', 'customers'], product: ['صنف', 'stock', 'products'],
    supplier: ['مورد', 'stock', 'purchasing', true], warehouse: ['مخزن', 'stock', 'products'],
    invoice: ['فاتورة بيع', 'commercial', 'sales'], purchase: ['فاتورة شراء', 'stock', 'purchasing', true],
    receipt: ['دفعة بيع / صيانة', 'commercial', 'sales'], purchasePayment: ['دفعة شراء', 'finance', 'purchasing', true],
    repair: ['أمر صيانة', 'service', 'repairs'], request: ['طلب عميل', 'commercial', 'customerorders'],
    quote: ['عرض سعر', 'commercial', 'quotes'], saleorder: ['أمر بيع', 'commercial', 'orders'],
    purchaseorder: ['أمر شراء', 'stock', 'orders', true], delivery: ['إذن تسليم', 'stock', 'workflow'],
    movement: ['حركة صنف', 'stock', 'products', true], transfer: ['تحويل مخزني', 'stock', 'warehouses', true],
    return: ['مرتجع بضاعة', 'commercial', 'sales'], shipment: ['شحنة', 'service', 'shipping'],
    carrier: ['شركة شحن', 'service', 'shipping'], task: ['متابعة CRM', 'service', 'customers'],
    contact: ['سجل تواصل', 'service', 'customers'], expense: ['مصروف', 'finance', 'expenses', true],
    account: ['حساب', 'finance', 'accounting', true], journal: ['قيد يومية', 'finance', 'accounting', true],
    opening: ['رصيد طرف افتتاحي', 'finance', 'accounting', true],
    paymenttransfer: ['تحويل بنك / محفظة', 'finance', 'payments', true],
    carrierfee: ['مصروف شركة شحن', 'finance', 'payments', true],
    carriersettlement: ['تسوية شركة شحن', 'finance', 'payments', true],
    settlement: ['تحصيل / سداد طرف', 'finance', 'treasury', true], cheque: ['شيك', 'finance', 'treasury', true],
    reconciliation: ['تسوية بنكية', 'finance', 'treasury', true], asset: ['أصل ثابت', 'finance', 'assets', true],
    center: ['مركز تكلفة', 'finance', 'costcenters', true], employee: ['موظف', 'team', 'payroll', true],
    loan: ['سلفة موظف', 'team', 'payroll', true], payroll: ['كشف مرتبات', 'team', 'payroll', true],
    withholding: ['شهادة خصم ضريبي', 'finance', 'compliance', true],
    remittance: ['توريد ضريبي', 'finance', 'compliance', true], approval: ['طلب اعتماد', 'control', 'approvals', true],
    audit: ['عملية مسجلة', 'control', 'audit', true]
  };
  const statuses = {
    active: 'نشط', inactive: 'غير نشط', archived: 'مؤرشف', paid: 'مسدد / مسوّى', due: 'به مستحق',
    cancelled: 'ملغي', draft: 'مسودة', approved: 'معتمد', converted: 'تحوّل لفاتورة',
    issued: 'تم التسليم وينتظر الفوترة', invoiced: 'تمت الفوترة', received: 'تم الاستلام',
    diagnosing: 'تحت الفحص', repairing: 'جارٍ الإصلاح', ready: 'جاهز للاستلام', delivered: 'تم التسليم',
    new: 'جديد', confirmed: 'مؤكد', awaiting_supply: 'بانتظار التوريد', preparing: 'قيد التجهيز',
    shipped: 'تم الشحن', sent: 'تم تقديم العرض', accepted: 'مقبول', rejected: 'مرفوض', expired: 'منتهي',
    open: 'مفتوح', in_progress: 'قيد المتابعة', waiting: 'بانتظار العميل', done: 'مكتمل',
    pending: 'قيد الانتظار', cleared: 'تم التحصيل / الصرف', bounced: 'مرتد', returning: 'جارٍ الارتجاع',
    returned: 'عاد من الشحن', in_transit: 'مع شركة الشحن', disposed: 'مستبعد', posted: 'مرحّل', recorded: 'مسجل'
  };
  const array = value => Array.isArray(value) ? value : [];
  const str = value => value === undefined || value === null ? '' : String(value);
  const day = value => { const v=str(value); if(M.validDay(v))return v; return M.validStamp(v)?M.accounting.day(v):''; };
  const need = (ok, message) => { if (!ok) throw Error(message); };
  const safe = n => { need(Number.isSafeInteger(n), 'الإجمالي يتجاوز دقة العرض؛ ضيّق نطاق البيانات.'); return n; };
  const sum = (rows, fn) => safe(Number(rows.reduce((n, row) => n + BigInt(fn(row) || 0), 0n)));
  const key = (kind, id) => kind + ':' + str(id);
  const fin = role => M.financial(role);
  function allowed(role) { need(M.access.canView(role, 'erp'), 'مركز ERP غير متاح لهذه الصلاحية.'); }
  function canKind(role, kind) {
    const spec = kinds[kind];
    return !!spec && (!spec[3] || fin(role)) && (kind === 'audit' ? role === 'admin' : M.access.canView(role, spec[2]));
  }
  const masters=new Set(['customer','supplier','product','warehouse','carrier','account','center','employee']);
  const sourceKind = kind => ({carrierFee:'carrierfee',carrierSettlement:'carriersettlement',paymentTransfer:'paymenttransfer'})[kind]||kind;

  function build(s, role) {
    allowed(role);
    const L = s.ledger || {}, X = s.enterprise || {}, SH = s.shipping || {};
    const records = [], byKey = new Map(), related = new Map();
    const customers = new Map(array(s.customers).map(x => [x.id, x]));
    const suppliers = new Map(array(L.suppliers).map(x => [x.id, x]));
    const products = new Map(array(s.products).map(x => [x.id, x]));
    const warehouses = new Map(array(L.warehouses).map(x => [x.id, x]));
    const balances = new Map(M.accountBalances(s).map(x => [x.id, x]));
    const supplierDues = new Map();
    if (fin(role)) {
      for (const p of array(L.purchases)) supplierDues.set(p.supplierId, safe((supplierDues.get(p.supplierId) || 0) + M.accounting.docDue(p)));
      for (const o of array(L.openings)) if (o.partyType === 'supplier') supplierDues.set(o.partyId, safe((supplierDues.get(o.partyId) || 0) + o.amount - o.paid));
    }
    const bins = new Map();
    for (const b of array(L.bins)) { if (!bins.has(b.productId)) bins.set(b.productId, []); bins.get(b.productId).push({warehouseId:b.warehouseId, name:warehouses.get(b.warehouseId)?.name || b.warehouseId, quantity:b.stock}); }
    function add(kind, x, fields = {}) {
      if (!canKind(role, kind) || !x?.id) return null;
      const spec = kinds[kind], id = str(x.id), r = {
        key:key(kind,id), kind, id, kindName:spec[0], group:spec[1], view:spec[2],
        number:str(fields.number ?? x.number ?? x.code), title:str(fields.title ?? x.name ?? x.title ?? spec[0]),
        date:day(fields.date ?? x.date ?? x.createdAt ?? x.at), at:str(fields.at ?? x.at ?? x.createdAt ?? x.date),
        status:str(fields.status ?? x.status ?? (x.active === false ? 'inactive' : 'active')),
        statusLabel:'', partyName:'', phone:'', warehouseId:'', warehouseName:'', amount:null, due:null,
        quantity:null, unit:'', details:[], refs:[], source:null, ...fields
      };
      r.date = masters.has(kind)?'':day(r.date); r.at = masters.has(kind)?'':str(r.at); r.number = str(r.number); r.title = str(r.title);
      r.statusLabel = str(r.statusLabel || statuses[r.status] || r.status);
      if(r.amount===undefined)r.amount=null;if(r.due===undefined)r.due=null;
      if (r.amount !== null) safe(r.amount); if (r.due !== null) safe(r.due);
      if(fin(role)&&x.costCenterId)r.refs.push(key('center',x.costCenterId));
      if(fin(role)&&x.journalId)r.refs.push(key('journal',x.journalId));
      if(fin(role)&&x.feeJournalId)r.refs.push(key('journal',x.feeJournalId));
      r.warehouseName = r.warehouseName || warehouses.get(r.warehouseId)?.name || '';
      r.search = M.searchKey([r.kindName,r.number,r.title,r.partyName,r.phone,r.statusLabel,r.warehouseName,...(r.terms || []),...r.details.flatMap(a=>[a[0],a[1]])].join(' '));
      delete r.terms;
      need(!byKey.has(r.key),'معرّف سجل مكرر؛ راجع البيانات الأصلية.'); records.push(r); byKey.set(r.key,r); return r;
    }
    function partyFields(id, type='customer',snapshot={}) { const p = (type === 'supplier' ? suppliers : customers).get(id); return {partyName:p?p.name:(snapshot.customerName||snapshot.supplierName||''),phone:p?p.phone:(snapshot.customerPhone||snapshot.supplierPhone||''),partyKey:id?key(type,id):''}; }
    const productRefs = lines => array(lines).map(x=>key('product',x.productId)).filter(Boolean);
    const lineTerms = lines => array(lines).flatMap(x=>[x.name,x.sku,products.get(x.productId)?.barcode,products.get(x.productId)?.sourceCode]);
    const docStatus = (d,due) => d.status==='cancelled'?'cancelled':due?'due':'paid';
    function payments(doc, parent, supplier = false) {
      array(doc.payments).forEach((p,i)=>add(supplier?'purchasePayment':'receipt',{id:doc.id+'/'+(p.id || i)}, {
        number:doc.number, title:(supplier?'سداد ':'تحصيل ')+doc.number, date:p.at, at:p.at,
        ...partyFields(supplier?doc.supplierId:doc.customerId,supplier?'supplier':'customer',doc),
        amount:p.amount, status:'recorded', refs:[key(parent,doc.id)], source:{action:parent==='purchase'?'erp-purchase-detail':parent==='repair'?'repair-detail':'invoice-detail',id:doc.id},
        details:[['الطريقة',({cash:'نقدي',card:'بطاقة',transfer:'بنك',bank:'بنك',wallet:'محفظة',instapay:'إنستا باي',vodafone:'فودافون كاش',vodafone_cash:'فودافون كاش',cod:'تحصيل شركة الشحن'})[p.method] || p.method || ''],...(fin(role)&&p.reference?[['مرجع الدفع',p.reference]]:[])]
      }));
    }

    for (const c of array(s.customers)) { const b=balances.get(c.id); add('customer',c,{partyName:c.name,phone:c.phone,due:b?.due || 0,pending:b?.pending || 0,details:[['الهاتف',c.phone],['ملاحظات',c.note || '']],source:{action:'crm-profile',id:c.id}}); }
    for (const p of array(s.products)) add('product',p,{number:p.sku,quantity:p.stock,unit:p.unit,status:p.archived?'archived':'active',stockRows:bins.get(p.id)||[],amount:p.priceSet===false?null:p.price,
      details:[['الكود',p.sku],['كود المورد',p.sourceCode || ''],['الباركود',p.barcode || ''],['القسم',M.departments[p.department] || p.department],['التصنيف',p.category],['الوحدة',p.unit],['حد التنبيه',p.low],...(fin(role)?[['تكلفة الوحدة (ج.م)',p.cost/100]]:[])],
      low:p.low || 0,refs:(bins.get(p.id)||[]).map(b=>key('warehouse',b.warehouseId)),source:fin(role)?{action:'stock-history',id:p.id}:null});
    for (const w of array(L.warehouses)) add('warehouse',w,{details:[['الحالة',w.active===false?'غير نشط':'نشط']]});
    for (const p of array(L.suppliers)) add('supplier',p,{partyName:p.name,phone:p.phone,due:supplierDues.get(p.id)||0,details:[['الهاتف',p.phone],['العنوان',p.address],['التسجيل الضريبي',p.taxId]],source:{action:'erp-party-statement',id:'supplier:'+p.id}});
    for (const d of array(s.invoices)) { const due=M.due(d); add('invoice',d,{...partyFields(d.customerId,'customer',d),title:'فاتورة '+d.number,amount:d.total,due,status:docStatus(d,due),expectedDate:L.terms?.[d.id]||day(d.createdAt),warehouseId:L.invoiceWarehouses?.[d.id] || 'main',refs:[key('customer',d.customerId),...productRefs(d.lines)],terms:[d.customerName,d.customerPhone,...lineTerms(d.lines)],source:{action:'invoice-detail',id:d.id}}); payments(d,'invoice'); }
    for (const d of array(L.purchases)) { if(!fin(role))break; const due=M.accounting.docDue(d); add('purchase',d,{...partyFields(d.supplierId,'supplier',d),title:'شراء '+d.number,amount:d.total,due,status:docStatus(d,due),expectedDate:d.dueDate||d.date,warehouseId:d.warehouseId||'main',refs:[key('supplier',d.supplierId),...productRefs(d.lines)],terms:[d.supplierName,d.supplierInvoice,...lineTerms(d.lines)],details:[['مستند المورد',d.supplierInvoice || ''],['الاستحقاق',d.dueDate || '']],source:{action:'erp-purchase-detail',id:d.id}}); payments(d,'purchase',true); }
    for (const d of array(s.repairs)) { if(!canKind(role,'repair'))break; const due=M.due(d); add('repair',d,{...partyFields(d.customerId,'customer',d),title:d.device,amount:d.total,due,expectedDate:d.expected || '',refs:[key('customer',d.customerId)],terms:[d.customerName,d.customerPhone],details:[['الجهاز',d.device],['السيريال',d.serial],['التسليم المتوقع',d.expected],['العطل',d.issue]],source:{action:'repair-detail',id:d.id}}); payments(d,'repair'); }
    for (const q of array(s.quotes)) add('quote',q,{...partyFields(q.customerId,'customer',q),title:'عرض '+q.number,amount:q.total,refs:[key('customer',q.customerId),q.invoiceId?key('invoice',q.invoiceId):'',...productRefs(q.lines)],terms:[q.customerName,q.customerPhone,...lineTerms(q.lines)],details:[['صالح حتى',q.validUntil]],source:{action:'quote-detail',id:q.id}});
    for (const q of array(s.customerOrders?.orders)) add('request',q,{...partyFields(q.customerId,'customer',q),title:q.title,quantity:q.quantity,expectedDate:q.expectedDate || '',nextDate:q.nextFollowUp || '',statusLabel:M.customerOrdersApi.statuses[q.status],refs:[key('customer',q.customerId),q.productId?key('product',q.productId):'',q.invoiceId?key('invoice',q.invoiceId):''],terms:[q.productName,q.customerPhone],details:[['المطلوب',q.details],['المسؤول',q.responsible],['التسليم المتوقع',q.expectedDate],['المتابعة القادمة',q.nextFollowUp]],source:{action:'cr-detail',id:q.id}});
    for (const o of array(L.orders)) { if(o.kind==='purchase'&&!fin(role))continue; const purchase=o.kind==='purchase',plan=M.operations.plan(s,o.id); add(purchase?'purchaseorder':'saleorder',o,{...partyFields(o.partyId,purchase?'supplier':'customer'),title:(purchase?'أمر شراء ':'أمر بيع ')+o.number,amount:M.operations.totals(o).total,warehouseId:plan.warehouseId,expectedDate:o.expectedDate || '',refs:[key(purchase?'supplier':'customer',o.partyId),...productRefs(o.lines),o.documentId?key(purchase?'purchase':'invoice',o.documentId):'',o.deliveryId?key('delivery',o.deliveryId):''],terms:lineTerms(o.lines),source:{action:'ops-trace',id:o.id}}); }
    for (const d of array(X.deliveries)) add('delivery',d,{title:'تسليم '+d.number,warehouseId:d.warehouseId||'main',refs:[key('saleorder',d.orderId),d.invoiceId?key('invoice',d.invoiceId):'',...productRefs(d.lines)],details:[['المستلم',d.recipient]],source:{action:'ext-delivery-print',id:d.id}});
    for (const v of array(s.movements)) { if(!fin(role))break; const p=products.get(v.productId); add('movement',v,{number:v.refId,title:p?.name||'حركة مخزون',quantity:v.delta,unit:p?.unit||'',status:'recorded',refs:[key('product',v.productId)],details:[['نوع الحركة',({purchase:'توريد',sale:'بيع',adjustment:'تسوية',return:'مرتجع',opening:'افتتاحي'})[v.kind]||v.kind]],source:{action:'stock-history',id:v.productId}}); }
    for (const t of array(L.transfers)) add('transfer',t,{title:'تحويل مخزني',warehouseId:t.fromWarehouse,refs:[key('warehouse',t.fromWarehouse),key('warehouse',t.toWarehouse),...productRefs(t.items)],details:[['من مخزن',warehouses.get(t.fromWarehouse)?.name||''],['إلى مخزن',warehouses.get(t.toWarehouse)?.name||'']]});
    for (const r of array(L.returns)) { const purchase=r.kind==='purchase'||r.type==='purchase'; if(purchase&&!fin(role))continue; const parent=purchase?'purchase':'invoice',id=r.documentId||r.invoiceId; add('return',r,{title:(purchase?'مرتجع شراء ':'مرتجع بيع ')+(r.number||''),amount:r.total ?? null,refs:[key(parent,id),...productRefs(r.items||r.lines)],source:id?{action:purchase?'erp-purchase-detail':'invoice-detail',id}:null}); }
    for (const c of array(SH.carriers)) add('carrier',c,{partyName:c.name,phone:c.phone,details:[['الهاتف',c.phone]]});
    const invoices=new Map(array(s.invoices).map(x=>[x.id,x]));
    for (const sh of array(SH.shipments)) { const inv=invoices.get(sh.invoiceId); add('shipment',sh,{...partyFields(inv?.customerId),title:'شحنة '+sh.number,statusLabel:M.shippingApi.statuses[sh.status],expectedDate:sh.expectedDate||'',refs:[key('invoice',sh.invoiceId),key('carrier',sh.carrierId),inv?.customerId?key('customer',inv.customerId):''],details:[['التتبع',sh.tracking||sh.trackingNumber||''],['شركة الشحن',array(SH.carriers).find(c=>c.id===sh.carrierId)?.name||'']],source:{action:'ship-detail',id:sh.id}}); }
    for (const t of array(s.crm?.tasks)) { if(t.linkType==='repair'&&!M.access.canView(role,'repairs'))continue; const kind=({customer:'customer',repair:'repair',invoice:'invoice',request:'request'})[t.linkType]; add('task',t,{...partyFields(t.customerId),title:t.title,statusLabel:M.crmApi.statuses[t.status],date:t.dueDate,at:t.updatedAt,nextDate:t.dueDate,refs:[key('customer',t.customerId),key(kind,t.linkId)],details:[['الموعد',t.dueDate+' '+(t.dueTime||'')],['المسؤول',t.responsible],['الأولوية',M.crmApi.priorities[t.priority]]],source:{action:'crm-task',id:t.id}}); }
    for (const c of array(s.crm?.contacts)) { if(c.linkType==='repair'&&!M.access.canView(role,'repairs'))continue; add('contact',c,{...partyFields(c.customerId),title:M.crmApi.outcomes[c.outcome]||'تواصل',status:'recorded',refs:[key('customer',c.customerId),key(({customer:'customer',repair:'repair',invoice:'invoice',request:'request'})[c.linkType],c.linkId),c.taskId?key('task',c.taskId):''],details:[['القناة',M.crmApi.channels[c.channel]],['الملاحظة',c.note],['المستخدم',c.actorName]]}); }
    for (const x of array(s.expenses)) add('expense',x,{amount:x.amount,title:x.title,details:[['التصنيف',x.category]],source:{action:'expense-detail',id:x.id}});

    if (fin(role)) {
      const journalSources=new Map(R.journalSources(s).map(r=>[r.id,r.source]));
      const accountBalances=new Map(array(L.accounts).map(x=>[x.id,0n]));
      for (const j of array(L.journals)) for (const l of array(j.lines)) accountBalances.set(l.accountId,(accountBalances.get(l.accountId)||0n)+BigInt(l.debit)-BigInt(l.credit));
      for (const a of array(L.accounts)) add('account',a,{number:a.code,amount:a.group?null:safe(Number(accountBalances.get(a.id)||0n)),cashKind:a.cashKind||'',details:[['المجموعة',({asset:'أصول',liability:'التزامات',equity:'حقوق ملكية',income:'إيرادات',expense:'مصروفات'})[a.type]||a.type],['الاستخدام',a.group?'تجميعي':'ترحيل']],refs:a.parent?[key('account',a.parent)]:[],source:{action:'erp-account-ledger',id:a.id}});
      for (const j of array(L.journals)) { const source=journalSources.get(j.id),kind=source?sourceKind(source.kind):'',sourceId=source?.id; add('journal',j,{title:j.memo,status:'posted',amount:sum(array(j.lines),l=>l.debit),refs:[...array(j.lines).flatMap(l=>[key('account',l.accountId),['customer','supplier'].includes(l.partyType)?key(l.partyType,l.partyId):'',l.costCenterId?key('center',l.costCenterId):'']),kind&&sourceId?key(kind,sourceId):''],details:[['المصدر',kinds[kind]?.[0]||j.sourceType],['المستخدم',j.actorName]],source:{action:'erp-journal',id:j.id}}); }
      for (const o of array(L.openings)) add('opening',o,{...partyFields(o.partyId,o.partyType),title:'رصيد افتتاحي لطرف',amount:o.amount,due:o.amount-o.paid,status:o.amount>o.paid?'due':'paid',refs:[key(o.partyType,o.partyId)],source:{action:'erp-party-statement',id:o.partyType+':'+o.partyId}});
      for (const p of array(L.settlements)) add('settlement',p,{...partyFields(p.partyId,p.partyType),title:p.partyType==='supplier'?'سداد مورد':'تحصيل عميل',amount:p.amount,status:p.status==='reversed'?'cancelled':'recorded',refs:[key(p.partyType,p.partyId),...array(p.allocations).map(a=>key(a.kind,a.id))],details:[['المرجع',p.reference]],source:{action:'erp-party-statement',id:p.partyType+':'+p.partyId}});
      for (const t of array(SH.transfers)) add('paymenttransfer',t,{title:'تحويل '+(t.reference||''),number:t.reference,amount:t.amount,status:t.status==='reversed'?'cancelled':'recorded',refs:[key('account',t.fromAccountId||t.fromAccount),key('account',t.toAccountId||t.toAccount)],details:[['المرجع',t.reference]]});
      for (const t of array(SH.fees)) add('carrierfee',t,{title:'مصروف شركة شحن',amount:t.amount,status:t.status==='void'?'cancelled':'recorded',refs:[key('carrier',t.carrierId),key('shipment',t.shipmentId)]});
      for (const t of array(SH.settlements)) add('carriersettlement',t,{title:'صافي تسوية شركة شحن',amount:t.net,status:t.status==='reversed'?'cancelled':'recorded',refs:[key('carrier',t.carrierId),key('account',t.accountId),...array(t.shipmentAllocations).map(a=>key('shipment',a.id)),...array(t.feeAllocations).map(a=>key('carrierfee',a.id))],details:[['المرجع',t.reference],['تحصيلات الشحن (ج.م)',t.codAmount/100],['المصاريف المسددة (ج.م)',t.feeAmount/100]]});
      for (const c of array(L.cheques)) add('cheque',c,{number:c.number||c.reference,title:c.memo||'شيك',amount:c.amount,date:c.date||c.dueDate,expectedDate:c.dueDate||'',details:[['الاستحقاق',c.dueDate],['المرجع',c.reference]],refs:c.accountId?[key('account',c.accountId)]:[]});
      for (const x of array(L.reconciliations)) add('reconciliation',x,{amount:x.closing,title:'تسوية بنكية '+(x.reference||''),refs:[key('account',x.accountId)],details:[['المرجع',x.reference]]});
      for (const a of array(X.assets)) add('asset',a,{number:a.code,title:a.name,date:a.recordDate||a.acquiredDate,status:a.disposal?'disposed':'active',amount:a.cost,refs:[a.supplierId?key('supplier',a.supplierId):'',a.costCenterId?key('center',a.costCenterId):''],details:[['بدء التشغيل',a.inServiceDate],['الضمان حتى',a.warrantyEnd||'']],source:{action:'ext-asset-detail',id:a.id}});
      for (const c of array(X.costCenters)) add('center',c,{number:c.code,refs:c.parent?[key('center',c.parent)]:[],details:[['النوع',({branch:'فرع',department:'قسم',project:'مشروع'})[c.kind]||c.kind]]});
      for (const e of array(X.employees)) add('employee',e,{number:e.code,phone:e.phone,details:[['المسمى',e.title],['التعيين',e.startDate],['نهاية العقد',e.contractEnd]],refs:e.costCenterId?[key('center',e.costCenterId)]:[]});
      const employees=new Map(array(X.employees).map(x=>[x.id,x]));
      for (const l of array(X.loans)) add('loan',l,{title:'سلفة '+(employees.get(l.employeeId)?.name||''),partyName:employees.get(l.employeeId)?.name||'',amount:l.amount,due:l.amount-l.repaid,status:l.amount>l.repaid?'due':'paid',refs:[key('employee',l.employeeId)]});
      for (const p of array(X.payrolls)) add('payroll',p,{number:p.month,title:'مرتبات '+p.month,amount:p.net,due:sum(array(p.rows),x=>x.net-x.paid),status:array(p.rows).some(x=>x.net>x.paid)?'due':'paid',refs:array(p.rows).map(x=>key('employee',x.employeeId)),source:{action:'ext-payroll-detail',id:p.id}});
      for (const w of array(X.withholdings)) add('withholding',w,{number:w.reference,title:'شهادة خصم '+(w.reference||''),...partyFields(w.partyId,w.partyType),amount:w.amount,refs:[key(w.partyType,w.partyId)]});
      for (const t of array(X.taxRemittances)) add('remittance',t,{number:t.reference,title:'توريد ضريبي',amount:t.amount,refs:[key('account',t.accountId),key('account',t.controlAccount)]});
      for (const a of array(X.approvalRequests)) add('approval',a,{title:a.title||'طلب اعتماد',amount:Number.isSafeInteger(a.amount)?a.amount:null,details:[['النوع',a.category],['صاحب الطلب',a.actorName||a.createdByName||'']],source:{action:'ext-approval-detail',id:a.id}});
    }
    if (role==='admin') for (const a of array(s.audit)) add('audit',a,{title:a.action,status:'recorded',number:'',details:[['المستخدم',a.actorName||a.who||''],['العملية',a.action]]});

    // Exact document IDs carry relationships; names and shared barcodes never join records.
    const edge=(a,b)=>{if(a===b||!byKey.has(a)||!byKey.has(b))return;if(!related.has(a))related.set(a,new Set());if(!related.has(b))related.set(b,new Set());related.get(a).add(b);related.get(b).add(a);};
    for (const r of records) { if(r.partyKey)r.refs.push(r.partyKey); for (const ref of r.refs)edge(r.key,ref); }
    for (const l of array(s.erp?.requestLinks)) edge(key('request',l.requestId),key('saleorder',l.orderId));
    for (const l of array(s.erp?.procurements)) for (const id of array(l.sourceOrderIds)) edge(key('purchaseorder',l.purchaseOrderId),key('saleorder',id));
    for (const r of records) { r.refs=[...(related.get(r.key)||[])]; delete r.partyKey; }
    return {role,records,byKey,related,counts:Object.fromEntries(Object.keys(kinds).filter(k=>canKind(role,k)).map(k=>[k,records.filter(r=>r.kind===k).length]))};
  }

  function validateFilters(f={}) {
    for (const d of ['from','to']) need(!f[d]||M.validDay(f[d]),'راجع فترة البحث.');
    need(!f.from||!f.to||f.from<=f.to,'بداية الفترة بعد نهايتها.');
    need(!f.kind||Object.hasOwn(kinds,f.kind),'نوع سجل غير معروف.');
    need(!f.group||Object.hasOwn(groups,f.group),'قسم غير معروف.');
    need(!f.state||['open','closed','all'].includes(f.state),'فلتر حالة غير معروف.');
  }
  const closed = r => ['cancelled','done','delivered','returned','disposed','paid','converted','inactive','archived','rejected','invoiced','cleared'].includes(r.status);
  function search(index,f={}) {
    allowed(index.role);validateFilters(f);
    const tokens=M.searchKey(str(f.query)).split(/\s+/).filter(Boolean);
    return index.records.filter(r=>(!f.kind||r.kind===f.kind)&&(!f.group||r.group===f.group)&&(!f.cashOnly||r.kind==='account'&&['cash','bank'].includes(r.cashKind))&&
      (!f.state||f.state==='all'||(f.state==='closed'?closed(r):!closed(r)))&&
      (!r.date||(!f.from||r.date>=f.from)&&(!f.to||r.date<=f.to))&&
      (!f.warehouseId||!r.warehouseId||r.warehouseId===f.warehouseId)&&tokens.every(t=>r.search.includes(t)))
      .map(r=>r.kind==='product'&&f.warehouseId?{...r,quantity:r.stockRows.find(b=>b.warehouseId===f.warehouseId)?.quantity||0}:r)
      .sort((a,b)=>b.date.localeCompare(a.date)||b.at.localeCompare(a.at)||a.kindName.localeCompare(b.kindName,'ar')||a.title.localeCompare(b.title,'ar'));
  }
  function detail(index,recordKey) {
    allowed(index.role);const record=index.byKey.get(recordKey);need(record,'السجل غير موجود أو غير متاح لصلاحيتك.');
    const rows=[...(index.related.get(recordKey)||[])].map(k=>index.byKey.get(k)).filter(Boolean);
    return {record,related:rows.sort((a,b)=>b.date.localeCompare(a.date)||a.title.localeCompare(b.title,'ar')),counts:Object.fromEntries([...new Set(rows.map(r=>r.kind))].map(k=>[k,rows.filter(r=>r.kind===k).length]))};
  }
  function attention(index,today) {
    allowed(index.role);need(M.validDay(today),'تاريخ المتابعة غير صحيح.');const out=[];
    const add=(r,reason,priority=1,date='')=>out.push({key:r.key,kind:r.kind,title:r.title,number:r.number,partyName:r.partyName,reason,priority,date});
    for (const r of index.records) {
      if(['invoice','purchase'].includes(r.kind)&&r.due>0&&r.expectedDate&&r.expectedDate<=today)add(r,r.kind==='invoice'?'فاتورة بيع مستحقة للتحصيل':'فاتورة شراء مستحقة للسداد',r.expectedDate<today?3:2,r.expectedDate);
      if(r.kind==='task'&&!['done','cancelled'].includes(r.status)&&r.nextDate<=today)add(r,r.nextDate<today?'متابعة عميل متأخرة':'موعد متابعة اليوم',r.nextDate<today?3:2,r.nextDate);
      if(r.kind==='request'&&!M.customerOrdersApi.terminal(r.status)){if(r.nextDate&&r.nextDate<=today)add(r,'طلب عميل يحتاج متابعة',2,r.nextDate);else if(r.expectedDate&&r.expectedDate<today)add(r,'طلب تجاوز موعد التنفيذ',3,r.expectedDate);}
      if(r.kind==='repair'&&!['delivered','cancelled'].includes(r.status)){if(r.status==='ready')add(r,'جهاز جاهز للاستلام',2,r.expectedDate);else if(r.expectedDate&&r.expectedDate<today)add(r,'صيانة تجاوزت موعد التسليم',3,r.expectedDate);}
      if(['saleorder','purchaseorder'].includes(r.kind)&&['draft','approved','delivered'].includes(r.status)&&r.expectedDate&&r.expectedDate<today)add(r,'أمر تجاوز موعد التنفيذ',3,r.expectedDate);
      if(r.kind==='delivery'&&r.status==='issued')add(r,'بضاعة مسلمة تنتظر الفوترة',2,r.date);
      if(r.kind==='approval'&&r.status==='pending')add(r,'موافقة تحتاج قرارًا',2,r.date);
      if(r.kind==='cheque'&&r.status==='pending'&&r.expectedDate&&r.expectedDate<=today)add(r,'شيك مستحق',3,r.expectedDate);
      if(r.kind==='product'&&r.status!=='archived'&&r.quantity<=r.low)add(r,'رصيد عند حد التنبيه أو أقل',r.quantity===0?3:1);
      if(r.kind==='shipment'&&r.status==='returning')add(r,'شحنة جارٍ ارتجاعها',2,r.date);
    }
    return out.sort((a,b)=>b.priority-a.priority||a.date.localeCompare(b.date)||a.title.localeCompare(b.title,'ar'));
  }
  function summary(s,index,from,to) {
    allowed(index.role);validateFilters({from,to});need(M.validDay(from)&&M.validDay(to),'حدد فترة المؤشرات.');
    const current={customers:index.counts.customer||0,products:index.counts.product||0,activeRepairs:index.records.filter(r=>r.kind==='repair'&&!['delivered','cancelled'].includes(r.status)).length,
      openRequests:index.records.filter(r=>r.kind==='request'&&!M.customerOrdersApi.terminal(r.status)).length,openTasks:index.records.filter(r=>r.kind==='task'&&!['done','cancelled'].includes(r.status)).length};
    const rows=index.records.filter(r=>r.date>=from&&r.date<=to);
    const result={...current,invoices:rows.filter(r=>r.kind==='invoice').length,purchases:fin(index.role)?rows.filter(r=>r.kind==='purchase').length:null,
      sales:M.accounting.operatingSummary(s,from,to).sales,customerDue:sum(index.records.filter(r=>r.kind==='customer'),r=>r.due),
      supplierDue:fin(index.role)?sum(index.records.filter(r=>r.kind==='supplier'),r=>r.due):null,
      pendingRepairs:sum(index.records.filter(r=>r.kind==='customer'),r=>r.pending),cash:null,profit:null};
    if(fin(index.role)){result.profit=M.accounting.profitLoss(s,from,to).netProfit;result.cash=sum(index.records.filter(r=>r.kind==='account'&&['cash','bank'].includes(r.cashKind)),r=>r.amount);}
    return result;
  }
  function report(index,filters={}) {
    const rows=search(index,filters);
    return {key:'erp-register',title:'سجل بيانات ERP الموحّد',scope:'الحالة الحالية · '+(groups[filters.group]||'كل الأقسام')+' · '+(kinds[filters.kind]?.[0]||'كل أنواع السجلات')+' · '+(filters.from||'البداية')+' — '+(filters.to||'النهاية')+(filters.cashOnly?' · حسابات النقد والبنوك والمحافظ فقط':''),query:filters.query||'',
      rows:[['نوع السجل','الرقم / الكود','البيان','الطرف','الهاتف','التاريخ','الحالة','المخزن','القيمة ج.م','المتبقي ج.م','الكمية','الوحدة'],...rows.map(r=>[r.kindName,r.number,r.title,r.partyName,r.phone,r.date,r.statusLabel,r.warehouseName,r.amount===null?'':r.amount/100,r.due===null?'':r.due/100,r.quantity===null?'':r.quantity,r.unit])],
      notes:['سجل للبحث والمتابعة؛ لا تُجمع قيم الأنواع المختلفة باعتبارها إيرادًا واحدًا.','التاريخ يرشح المستندات؛ التعريفات دون تاريخ تبقى ظاهرة. فلتر المخزن يخص مستندات المخزون وكميات الأصناف.','الأرصدة والمستحقات بالحالة الحالية، وليست أرصدة تاريخية بنهاية الفترة.']};
  }
  return {groups,kinds,statuses,allowed,canKind,build,search,detail,attention,summary,report,key};
});
