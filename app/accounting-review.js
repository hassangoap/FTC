(function(root,factory){
  if(typeof module==='object'&&module.exports)module.exports=factory(require('./model.js'));
  else root.TechDeskReview=factory(root.TechDeskModel);
})(typeof globalThis!=='undefined'?globalThis:this,function(M){
  'use strict';
  const A=M.accounting,copy=x=>JSON.parse(JSON.stringify(x)),list=x=>Array.isArray(x)?x:[],sum=(rows,fn)=>rows.reduce((n,x)=>n+BigInt(fn(x)),0n);
  const requireFull=s=>{if(!s?.ledger||s.ledger.redacted||!Array.isArray(s.ledger.journals))throw Error('مراجعة الربط تحتاج صلاحية محاسب أو مدير وبيانات الجهاز الكاملة');};
  const lookup=(rows,id)=>list(rows).find(x=>x.id===id);
  const same=(a,b)=>a&&b&&a.kind===b.kind&&a.id===b.id;
  const sourceKinds={accountAdjustment:'تصحيح رصيد حساب',invoice:'فاتورة بيع',purchase:'فاتورة شراء',repair:'أمر صيانة',expense:'مصروف',return:'إشعار مرتجع',settlement:'سند تحصيل / سداد',asset:'أصل ثابت',payroll:'كشف مرتبات',loan:'سلفة موظف',remittance:'توريد ضريبي',delivery:'إذن تسليم',cheque:'شيك',opening:'رصيد طرف افتتاحي',stock:'حركة مخزون',legacyPurchase:'توريد مدفوع',product:'صنف',journal:'قيد محاسبي',shipment:'شحنة',carrierFee:'مصروف شحن',carrierSettlement:'تسوية ناقل',paymentTransfer:'حركة بنك / محفظة'};
  function sourceIndex(s){
    const l=s.ledger,x=s.enterprise||{},index={};
    for(const [kind,rows] of Object.entries({invoice:s.invoices,purchase:l.purchases,repair:s.repairs,expense:s.expenses,return:l.returns,settlement:l.settlements,asset:x.assets,payroll:x.payrolls,loan:x.loans,remittance:x.taxRemittances,delivery:x.deliveries,cheque:l.cheques,opening:l.openings,product:s.products,journal:l.journals,shipment:s.shipping?.shipments,carrierFee:s.shipping?.fees,carrierSettlement:s.shipping?.settlements,accountAdjustment:l.accountAdministration?.adjustments,paymentTransfer:s.shipping?.transfers}))index[kind]=new Map(list(rows).map(row=>[row.id,row]));
    index.stock=new Map();index.stockRefs=new Map();for(const m of list(s.movements)){index.stock.set(m.id,m);if(!index.stockRefs.has(m.refId))index.stockRefs.set(m.refId,m);}
    index.invoicePayments=new Map();index.repairPayments=new Map();index.payrollPayments=new Map();index.loanPayments=new Map();
    for(const doc of list(s.invoices))for(const pay of list(doc.payments))index.invoicePayments.set(pay.id,doc);
    for(const doc of list(s.repairs))for(const pay of list(doc.payments))index.repairPayments.set(pay.id,doc);
    for(const doc of list(x.payrolls))for(const pay of list(doc.payments))index.payrollPayments.set(pay.id,doc);
    for(const doc of list(x.loans))for(const pay of list(doc.repayments))index.loanPayments.set(pay.id,doc);
    return index;
  }
  function entity(s,kind,id,index){
    const l=s.ledger,x=s.enterprise||{},sets={invoice:s.invoices,purchase:l.purchases,repair:s.repairs,expense:s.expenses,return:l.returns,settlement:l.settlements,asset:x.assets,payroll:x.payrolls,loan:x.loans,remittance:x.taxRemittances,delivery:x.deliveries,cheque:l.cheques,opening:l.openings,product:s.products,journal:l.journals,shipment:s.shipping?.shipments,carrierFee:s.shipping?.fees,carrierSettlement:s.shipping?.settlements,accountAdjustment:l.accountAdministration?.adjustments,paymentTransfer:s.shipping?.transfers};
    const row=index?(['stock','legacyPurchase'].includes(kind)?index.stock.get(id)||index.stockRefs.get(id):index[kind]?.get(id)):['stock','legacyPurchase'].includes(kind)?list(s.movements).find(m=>m.id===id||m.refId===id):lookup(sets[kind],id);
    if(!row)return null;
    const label=row.number||row.code||row.title||row.name||(kind==='payroll'?row.month:kind==='settlement'?(lookup(l.journals,row.journalId)?.number||'سند'):sourceKinds[kind]);
    return {kind,id,label:String(label),title:sourceKinds[kind]||'مستند'};
  }
  function movementSource(s,m,index){
    const ref=(kind,id)=>entity(s,kind,id,index);
    if(m.kind==='purchase'&&lookup(s.ledger.purchases,m.refId))return ref('purchase',m.refId);
    if(['sale','return','invoiceAmendment'].includes(m.kind))return ref('invoice',m.refId);
    if(['salesReturn','purchaseReturn'].includes(m.kind))return ref('return',m.refId);
    if(['delivery','deliveryReturn'].includes(m.kind))return ref('delivery',m.refId);
    if(m.kind==='purchase')return ref('legacyPurchase',m.refId||m.id);
    return ref('stock',m.refId||m.id);
  }
  function journalSource(s,j,index){
    requireFull(s);const ref=(kind,id)=>entity(s,kind,id,index);const l=s.ledger,x=s.enterprise||{},type=j.sourceType,id=j.sourceId;
    if(['accountBalanceAdjustment','accountBalanceAdjustmentReverse'].includes(type))return ref('accountAdjustment',id);
    if(j.reversalOf)return ref('journal',j.reversalOf);
    if(['invoice','invoiceAmendment','voidInvoice'].includes(type))return ref('invoice',id);
    if(type==='invoicePayment'){const doc=index?index.invoicePayments.get(id):list(s.invoices).find(d=>list(d.payments).some(p=>p.id===id));return doc?ref('invoice',doc.id):null;}
    if(type==='repair')return ref('repair',id);
    if(type==='repairPayment'){const doc=index?index.repairPayments.get(id):list(s.repairs).find(d=>list(d.payments).some(p=>p.id===id));return doc?ref('repair',doc.id):null;}
    if(['expense','voidExpense'].includes(type))return ref('expense',id);
    if(['purchaseInvoice','purchasePayment'].includes(type))return ref('purchase',id);
    if(['salesReturn','purchaseReturn'].includes(type))return ref('return',id);
    if(type==='partyPayment')return ref('settlement',id);
    if(type==='chequeBounce')return ref('cheque',id);
    if(type==='partyOpening')return ref('opening',id);
    if(['opening','purchase','adjustment'].includes(type)){const m=index?index.stock.get(id):lookup(s.movements,id);return m?movementSource(s,m,index):null;}
    if(type==='warehouseCount')return ref('stock',id);
    if(['assetAcquire','assetDepreciation','assetDisposal','assetPayment'].includes(type))return ref('asset',id);
    if(['employeeLoan','employeeLoanRepay'].includes(type)){const loan=index?(index.loan.get(id)||index.loanPayments.get(id)):list(x.loans).find(z=>z.id===id||list(z.repayments).some(p=>p.id===id));return loan?ref('loan',loan.id):null;}
    if(['payrollAccrue','payrollPay'].includes(type)){const run=index?(index.payroll.get(id)||index.payrollPayments.get(id)):list(x.payrolls).find(z=>z.id===id||list(z.payments).some(p=>p.id===id));return run?ref('payroll',run.id):null;}
    if(['payrollRemit','taxRemit'].includes(type))return ref('remittance',id);
    if(['deliveryIssue','deliveryCancel'].includes(type))return ref('delivery',id);
    if(['shippingCollect','shippingCollectReverse'].includes(type))return ref('shipment',id);
    if(['carrierCharge','carrierChargeVoid'].includes(type))return ref('carrierFee',id);
    if(['carrierSettle','carrierSettleReverse'].includes(type))return ref('carrierSettlement',id);
    if(['paymentTransfer','paymentTransferReverse','paymentFee','paymentFeeReverse'].includes(type))return ref('paymentTransfer',id);
    if(['manual','moneyOpening','moneyTransfer','valuation'].includes(type))return ref('journal',j.id);
    return null;
  }
  function trace(s,kind,id){
    requireFull(s);const index=sourceIndex(s),ref=(kind,id)=>entity(s,kind,id,index);const origin=ref(kind,id);if(!origin)throw Error('المستند المطلوب غير موجود');
    const l=s.ledger,x=s.enterprise||{},refs=new Map(),documentIds=new Set(),stockIds=new Set(),journalIds=new Set(),shared=new Set();
    const add=r=>{if(r)refs.set(r.kind+':'+r.id,r);};add(origin);
    if(['invoice','purchase','repair','opening'].includes(kind))documentIds.add(id);
    if(kind==='return'){const r=lookup(l.returns,id);add(ref(r.type==='sale'?'invoice':'purchase',r.documentId));stockIds.add(id);}
    if(kind==='invoice'){
      const d=lookup(s.invoices,id);if(d.deliveryId){add(ref('delivery',d.deliveryId));stockIds.add(d.deliveryId);}
      for(const r of list(l.returns).filter(r=>r.type==='sale'&&r.documentId===id))add(ref('return',r.id));stockIds.add(id);
    }
    if(kind==='invoice')for(const ship of list(s.shipping?.shipments).filter(ship=>ship.invoiceId===id))add(ref('shipment',ship.id));
    if(kind==='shipment'){const ship=lookup(s.shipping?.shipments,id);add(ref('invoice',ship.invoiceId));stockIds.add(ship.invoiceId);}
    if(kind==='carrierFee'){const fee=lookup(s.shipping?.fees,id);add(ref('shipment',fee.shipmentId));}
    if(kind==='carrierSettlement'){const pay=lookup(s.shipping?.settlements,id);for(const a of pay.shipmentAllocations)add(ref('shipment',a.id));for(const a of pay.feeAllocations)add(ref('carrierFee',a.id));}
    if(kind==='purchase'){for(const r of list(l.returns).filter(r=>r.type==='purchase'&&r.documentId===id))add(ref('return',r.id));stockIds.add(id);}
    if(kind==='delivery'){const d=lookup(x.deliveries,id);if(d.invoiceId)add(ref('invoice',d.invoiceId));stockIds.add(id);}
    if(kind==='product')for(const m of list(s.movements).filter(m=>m.productId===id)){add(movementSource(s,m,index));stockIds.add(m.refId||m.id);}
    if(['stock','legacyPurchase'].includes(kind))for(const m of list(s.movements).filter(m=>m.id===id||m.refId===id)){stockIds.add(m.refId||m.id);}
    const settlements=list(l.settlements).filter(pay=>kind==='settlement'?pay.id===id:list(pay.allocations).some(a=>documentIds.has(a.id)));
    for(const pay of settlements){
      add(ref('settlement',pay.id));journalIds.add(pay.journalId);if(pay.allocations.length>1)shared.add(pay.journalId);
      if(kind==='settlement')for(const a of pay.allocations)add(ref(a.kind==='purchase'?'purchase':a.kind,a.id));
      for(const c of list(l.cheques).filter(c=>c.settlementId===pay.id))add(ref('cheque',c.id));
    }
    if(kind==='cheque'){const c=lookup(l.cheques,id);if(c.settlementId){const pay=lookup(l.settlements,c.settlementId);add(ref('settlement',c.settlementId));if(pay)journalIds.add(pay.journalId);}}
    if(kind==='journal'){journalIds.add(id);const j=lookup(l.journals,id),source=journalSource(s,j,index);if(source&&!same(source,origin))add(source);}
    const shipIds=new Set([...refs.values()].filter(r=>r.kind==='shipment').map(r=>r.id)),feeIds=new Set([...refs.values()].filter(r=>r.kind==='carrierFee').map(r=>r.id));
    for(const ship of list(s.shipping?.shipments).filter(ship=>shipIds.has(ship.id))){add(ref('invoice',ship.invoiceId));stockIds.add(ship.invoiceId);for(const fee of list(s.shipping?.fees).filter(f=>f.shipmentId===ship.id)){add(ref('carrierFee',fee.id));feeIds.add(fee.id);}}
    const carrierSettlements=list(s.shipping?.settlements).filter(pay=>kind==='carrierSettlement'&&pay.id===id||pay.shipmentAllocations.some(a=>shipIds.has(a.id))||pay.feeAllocations.some(a=>feeIds.has(a.id)));
    for(const pay of carrierSettlements){add(ref('carrierSettlement',pay.id));journalIds.add(pay.journalId);if(pay.shipmentAllocations.length+pay.feeAllocations.length>1)shared.add(pay.journalId);}
    const related=[...refs.values()];
    for(const j of l.journals){const source=journalSource(s,j,index);if(related.some(r=>same(r,source)))journalIds.add(j.id);}
    for(const j of l.journals)if(j.reversalOf&&journalIds.has(j.reversalOf))journalIds.add(j.id);
    const returnIds=new Set(related.filter(r=>r.kind==='return').map(r=>r.id));
    const movements=list(s.movements).filter(m=>kind==='product'?m.productId===id:stockIds.has(m.refId)||stockIds.has(m.id)||returnIds.has(m.refId));
    const journals=l.journals.filter(j=>journalIds.has(j.id)).map(j=>({...j,shared:shared.has(j.id)})).sort((a,b)=>a.date.localeCompare(b.date)||a.number.localeCompare(b.number));
    return copy({source:origin,related:related.filter(r=>!same(r,origin)),journals,movements,settlements:[...settlements,...carrierSettlements]});
  }
  function review(s){
    requireFull(s);const l=s.ledger,x=s.enterprise||{},checks=[],index=sourceIndex(s);
    const add=(key,label,unit,fn)=>{
      try{const r=fn(),expected=String(r.expected??0),actual=String(r.actual??0),difference=(BigInt(actual)-BigInt(expected)).toString();checks.push({key,label,unit,expected,actual,difference,status:r.status||(difference==='0'?'ok':'error'),details:r.details||''});}
      catch(error){checks.push({key,label,unit,expected:null,actual:null,difference:null,status:'error',details:error.message});}
    };
    const balances=new Map();for(const j of l.journals)for(const z of list(j.lines)){try{balances.set(z.accountId,(balances.get(z.accountId)||0n)+BigInt(z.debit)-BigInt(z.credit));}catch{}}
    const bal=id=>balances.get(id)||0n;
    add('validation','سلامة المستندات والمراجع المحاسبية','status',()=>{M.validate(s);return {details:'المستندات والمرتجعات والضرائب ومراكز التكلفة والقيود متسقة مع قواعد البرنامج.'};});
    add('journals','توازن القيود ومنع تكرار الترحيل','money',()=>{
      const debit=sum(l.journals,j=>sum(j.lines,z=>z.debit)),credit=sum(l.journals,j=>sum(j.lines,z=>z.credit));
      const bad=l.journals.filter(j=>sum(j.lines,z=>BigInt(z.debit)-BigInt(z.credit))!==0n),keys=new Set(l.journals.map(j=>j.sourceKey));
      return {expected:credit,actual:debit,status:bad.length||keys.size!==l.journals.length?'error':undefined,details:bad.length?'قيود غير متوازنة: '+bad.map(j=>j.number).slice(0,5).join('، '):keys.size!==l.journals.length?'يوجد مرجع ترحيل مكرر.':'كل قيد متوازن ومرجع الترحيل غير مكرر.'};
    });
    add('customers','مستحقات العملاء مقابل حساب العملاء','money',()=>({expected:sum(list(s.invoices),M.due)+sum(list(s.repairs).filter(r=>r.status==='delivered'),M.due)+sum(list(l.openings).filter(o=>o.partyType==='customer'),o=>o.amount-o.paid),actual:bal('ar'),details:'يشمل فواتير البيع والصيانة المسلّمة والأرصدة الافتتاحية.'}));
    add('suppliers','مستحقات الموردين مقابل حساب الموردين','money',()=>({expected:sum(list(l.purchases),A.docDue)+sum(list(l.openings).filter(o=>o.partyType==='supplier'),o=>o.amount-o.paid),actual:-bal('ap')}));
    add('inventory','قيمة المخزون مقابل حساب المخزون','money',()=>({expected:sum(list(s.products),p=>BigInt(p.stock)*BigInt(p.cost)),actual:bal('inventory'),details:'التكلفة الحالية وفق المتوسط المرجح، وتشمل الأصناف المؤرشفة ذات الرصيد.'}));
    add('warehouses','كميات الأصناف مقابل المخازن','quantity',()=>{
      const quantities=new Map();for(const b of list(l.bins))quantities.set(b.productId,(quantities.get(b.productId)||0n)+BigInt(b.stock));
      const bad=list(s.products).filter(p=>(quantities.get(p.id)||0n)!==BigInt(p.stock));
      return {expected:sum(list(s.products),p=>p.stock),actual:sum(list(l.bins),b=>b.stock),status:bad.length?'error':undefined,details:bad.length?'أصناف مختلفة: '+bad.slice(0,5).map(p=>p.sku).join('، '):'تتم المقارنة لكل صنف على حدة، ثم للمجموع.'};
    });
    add('advances','دفعات الصيانة قبل التسليم','money',()=>({expected:sum(list(s.repairs).filter(r=>!['delivered','cancelled'].includes(r.status)),M.paid),actual:-bal('advances'),details:'دفعات الصيانة غير المسلّمة تبقى في حساب دفعات مقدمة.'}));
    add('assets','تكلفة الأصول القائمة مقابل الدفتر','money',()=>({expected:sum(list(x.assets).filter(a=>!a.disposal),a=>a.cost),actual:['assetEquipment','assetVehicles','assetBuildings','assetOther'].reduce((n,id)=>n+bal(id),0n)}));
    add('payroll','صافي المرتبات المستحقة مقابل الدفتر','money',()=>({expected:sum(list(x.payrolls).flatMap(p=>list(p.rows)),r=>r.net-r.paid),actual:-bal('payrollPayable')}));
    add('loans','سلف الموظفين المتبقية مقابل الدفتر','money',()=>({expected:sum(list(x.loans),r=>r.amount-r.repaid),actual:bal('staffLoans')}));
    add('deliveries','بضاعة مسلّمة لم تُفوتر مقابل الدفتر','money',()=>({expected:sum(list(x.deliveries).filter(d=>d.status==='issued'),d=>d.value),actual:bal('deliveredGoods')}));
    add('settlements','توزيع سندات التحصيل والسداد وحساب النقدية','count',()=>{
      const bad=[];for(const pay of list(l.settlements)){
        const j=lookup(l.journals,pay.journalId),sign=pay.partyType==='customer'?1n:-1n,cash=BigInt(pay.cashAmount??pay.amount),tax=BigInt(pay.withholdingAmount||0);
        if(!j||j.sourceKey!=='settlement:'+pay.id||sum(pay.allocations,a=>a.amount)!==BigInt(pay.amount)||cash+tax!==BigInt(pay.amount)||sum(j.lines.filter(z=>z.accountId===pay.accountId),z=>BigInt(z.debit)-BigInt(z.credit))!==sign*cash)bad.push(pay.id);
      }
      return {expected:l.settlements.length,actual:l.settlements.length-bad.length,details:bad.length?'يوجد سند لا يطابق توزيعه أو حساب النقدية.':'المديونية المسوّاة تُفصل عن النقد المتبادل وضريبة الخصم.'};
    });
    if(s.shipping){
      add('shippingReceivable','تحصيلات لدى شركات الشحن مقابل الدفتر','money',()=>({expected:sum(list(s.shipping.shipments),ship=>ship.collection?.amount||0)-sum(list(s.shipping.settlements).filter(p=>p.status==='active'),p=>p.codAmount),actual:bal('shippingReceivable'),details:'تأكيد تحصيل العميل منفصل عن التوريد الفعلي للخزينة أو البنك أو المحفظة.'}));
      add('shippingPayable','مصاريف شركات الشحن المستحقة مقابل الدفتر','money',()=>({expected:sum(list(s.shipping.fees).filter(f=>f.status==='active'),f=>f.amount)-sum(list(s.shipping.settlements).filter(p=>p.status==='active'),p=>p.feeAmount),actual:-bal('shippingPayable')}));
    }
    add('sources','ارتباط القيود بمستنداتها','count',()=>{
      const missing=l.journals.filter(j=>!journalSource(s,j,index));return {expected:l.journals.length,actual:l.journals.length-missing.length,details:missing.length?'مراجع تحتاج مراجعة: '+missing.slice(0,5).map(j=>j.number).join('، '):'المستندات الأصلية متاحة؛ القيود اليدوية وفروق التقييم لها سجل مستقل.'};
    });
    return {checkedAt:new Date().toISOString(),ok:checks.every(c=>c.status==='ok'),checks,counts:{journals:l.journals.length,invoices:list(s.invoices).length,purchases:list(l.purchases).length,settlements:list(l.settlements).length}};
  }
  function calculation(s,kind,id){
    requireFull(s);if(!['sale','purchase'].includes(kind))throw Error('اختر فاتورة بيع أو شراء');
    const doc=lookup(kind==='sale'?s.invoices:s.ledger.purchases,id);if(!doc)throw Error('الفاتورة غير موجودة');
    return calculateDocument(kind,doc,list(s.ledger.returns).filter(r=>r.type===kind&&r.documentId===id));
  }
  function calculateDocument(kind,doc,returns){
    const id=doc.id;
    const subtotal=sum(doc.lines,z=>BigInt(z.qty)*BigInt(kind==='sale'?z.price:z.cost)),discount=BigInt(doc.discount),net=subtotal-discount,rate=BigInt(doc.taxRateBp||0),tax=(net*rate+5000n)/10000n,total=net+tax;
    const credits=sum(returns,r=>r.total),refunds=sum(returns,r=>r.refund),payments=sum(doc.payments,p=>p.amount),outstanding=doc.status==='cancelled'?0n:total-credits-payments+refunds;
    const rows=[];const add=(key,label,formula,value,recorded=null)=>{const actual=recorded===null?null:BigInt(recorded),difference=actual===null?null:actual-value;rows.push({key,label,formula,value:String(value),recorded:actual===null?null:String(actual),difference:difference===null?null:String(difference),status:actual===null?'info':difference===0n?'ok':'error'});};
    add('subtotal','قيمة الأصناف',kind==='sale'?'مجموع الكمية × سعر البيع لكل بند':'مجموع الكمية × تكلفة الشراء لكل بند',subtotal,doc.subtotal);
    add('discount','الخصم','الخصم المسجل على الفاتورة',discount);
    add('net','الصافي قبل الضريبة','قيمة الأصناف − الخصم',net);
    add('tax','الضريبة','الصافي بعد الخصم × نسبة الضريبة، مع التقريب لأقرب قرش',tax,doc.taxTotal||0);
    add('total','الإجمالي','الصافي قبل الضريبة + الضريبة',total,doc.total);
    add('credits','قيمة المرتجعات','مجموع إشعارات المرتجع المرتبطة بهذه الفاتورة، شاملة ضريبتها',credits,doc.creditTotal||0);
    add('payments','إجمالي التسويات','مجموع دفعات الفاتورة وتسوياتها؛ قد يشمل خصمًا ضريبيًا معتمدًا إلى جانب النقد',payments);
    add('refunds','المبالغ المرتدة','المبلغ المالي المسترد أو المردود في مرتجعات الفاتورة',refunds,doc.refundTotal||0);
    add('due','المتبقي',doc.status==='cancelled'?'الفاتورة ملغاة؛ مستحقها الحالي صفر':'الإجمالي − المرتجعات − التسويات + المبالغ المرتدة',outstanding,kind==='sale'?M.due(doc):A.docDue(doc));
    return {kind,id,number:doc.number,party:kind==='sale'?doc.customerName:doc.supplierName,date:kind==='sale'?A.day(doc.createdAt):doc.date,status:doc.status,taxRateBp:doc.taxRateBp||0,consistent:net>=0n&&rate>=0n&&rate<=10000n&&rows.every(r=>r.status!=='error'),rows};
  }
  function journalSources(s){
    requireFull(s);const index=sourceIndex(s);return s.ledger.journals.map(j=>({id:j.id,source:journalSource(s,j,index)}));
  }
  function control(s,from,to){
    requireFull(s);if(!M.validDay(from)||!M.validDay(to)||from>to)throw Error('حدد فترة مراجعة صحيحة.');
    const current=review(s),checks=current.checks.map(c=>({...c,scope:'current'}));
    const add=(key,label,fn)=>{try{const r=fn(),expected=String(r.expected),actual=String(r.actual),difference=String(BigInt(actual)-BigInt(expected));checks.push({key,label,scope:'period',unit:'money',expected,actual,difference,status:difference==='0'?'ok':'error',details:r.details});}catch(error){checks.push({key,label,scope:'period',unit:'money',expected:null,actual:null,difference:null,status:'error',details:error.message});}};
    add('period-trial','توازن حركة ميزان المراجعة',()=>{const r=A.trialBalance(s,from,to);return {expected:r.credit,actual:r.debit,details:'مجموع مدين الحركة مقابل مجموع دائن الحركة خلال الفترة.'};});
    add('period-position','معادلة المركز المالي في نهاية الفترة',()=>{const r=A.position(s,to);return {expected:0,actual:r.difference,details:'الأصول − الالتزامات − حقوق الملكية − النتيجة المتراكمة حتى '+to};});
    add('period-profit','صافي الربح مقابل توزيع مراكز التكلفة',()=>({expected:A.profitLoss(s,from,to).netProfit,actual:M.enterpriseApi.centerReport(s,from,to).profit,details:'يشمل المراكز وبنود «غير موزع» مرة واحدة، دون جمع مجاميع المراكز الأم مرة ثانية.'}));
    add('period-cash','حركة التدفقات مقابل تغير النقدية',()=>{const r=A.cashflow(s,from,to);return {expected:r.net,actual:BigInt(r.closing)-BigInt(r.opening),details:'النقدية الختامية − الافتتاحية = صافي الحركة؛ البطاقات المعلقة منفصلة.'};});
    add('period-vat','صافي ورقة الضريبة مقابل قيود المدخلات والمخرجات',()=>{const r=M.enterpriseApi.taxReport(s,from,to);let actual=0n;for(const j of s.ledger.journals)if(j.date>=from&&j.date<=to)for(const z of j.lines)if(z.accountId==='vatOut'||z.accountId==='vatIn')actual+=BigInt(z.credit)-BigInt(z.debit);return {expected:r.net,actual,details:'فحص حسابي للقيود المسجلة؛ لا يقدم إقرارًا ولا يحدد قواعد الاستحقاق الضريبي.'};});
    const returns=new Map();for(const r of list(s.ledger.returns)){const k=r.type+':'+r.documentId;if(!returns.has(k))returns.set(k,[]);returns.get(k).push(r);}
    const documents=[];
    for(const [kind,docs]of [['sale',s.invoices],['purchase',s.ledger.purchases]])for(const d of list(docs)){
      const date=kind==='sale'?A.day(d.createdAt):d.date;if(date<from||date>to)continue;
      const base={kind,id:d.id,recordKey:(kind==='sale'?'invoice':'purchase')+':'+d.id,number:d.number,party:kind==='sale'?d.customerName:d.supplierName,date,documentStatus:d.status};
      try{const r=calculateDocument(kind,d,returns.get(kind+':'+d.id)||[]),total=r.rows.find(x=>x.key==='total'),due=r.rows.find(x=>x.key==='due'),issues=r.rows.filter(x=>x.status==='error');documents.push({...base,status:r.consistent?'ok':'error',expected:total.value,actual:total.recorded,difference:total.difference,due:due.value,details:issues.map(x=>x.label+' (فرق '+x.difference+' قرش)').join('، ')||(!r.consistent?'راجع صافي الفاتورة ونسبة الضريبة.':'الكمية والأسعار والخصم والضريبة والمرتجعات والتسويات والمستحق متطابقة.')});}
      catch(error){documents.push({...base,status:'error',expected:null,actual:null,difference:null,due:null,details:error.message});}
    }
    documents.sort((a,b)=>b.date.localeCompare(a.date)||String(a.number).localeCompare(String(b.number),'en',{numeric:true}));
    const counts={checks:checks.length,failedChecks:checks.filter(c=>c.status==='error').length,documents:documents.length,failedDocuments:documents.filter(d=>d.status==='error').length};
    return {from,to,checkedAt:current.checkedAt,ok:!counts.failedChecks&&!counts.failedDocuments,checks,documents,counts};
  }
  function controlRows(report,filters={}){
    if(filters.status&&!['all','error','ok'].includes(filters.status)||filters.kind&&!['all','sale','purchase'].includes(filters.kind))throw Error('فلتر مراجعة غير صحيح.');
    const tokens=M.searchKey(String(filters.query||'')).split(/\s+/).filter(Boolean);
    return report.documents.filter(d=>(!filters.status||filters.status==='all'||d.status===filters.status)&&(!filters.kind||filters.kind==='all'||d.kind===filters.kind)&&tokens.every(t=>M.searchKey([d.number,d.party,d.date,d.details,d.kind==='sale'?'بيع':'شراء'].join(' ')).includes(t)));
  }
  function controlPacket(report,filters={}){
    const amount=v=>{if(v===null)return '';const b=BigInt(v),a=b<0n?-b:b;return Number.isSafeInteger(Number(b))?Number(b)/100:(b<0n?'-':'')+String(a/100n)+'.'+String(a%100n).padStart(2,'0');};
    const status=v=>v==='ok'?'مطابق':'يحتاج مراجعة';
    const rows=[['النطاق','الفحص / رقم المستند','الطرف','التاريخ','الوحدة','المتوقع / المحسوب','المثبت / المسجل','الفرق','المتبقي الحالي (ج.م)','الحالة','التفاصيل']];
    for(const c of report.checks){const value=v=>v===null||c.unit==='status'?'':c.unit==='money'?amount(v):Number.isSafeInteger(Number(v))?Number(v):v;rows.push([c.scope==='period'?'الفترة':'الحالة الحالية',c.label,'',c.scope==='period'?report.to:'',c.unit==='money'?'ج.م':c.unit==='quantity'?'وحدة':c.unit==='count'?'عدد':'فحص',value(c.expected),value(c.actual),value(c.difference),'',status(c.status),c.details]);}
    for(const d of controlRows(report,filters))rows.push([d.kind==='sale'?'فاتورة بيع':'فاتورة شراء',d.number,d.party,d.date,'ج.م',amount(d.expected),amount(d.actual),amount(d.difference),amount(d.due),status(d.status),d.details]);
    return {key:'erp-control',title:'مراجعة المعادلات وترابط ERP',scope:report.from+' — '+report.to,query:String(filters.query||''),rows,notes:['الفحوص الحالية تشمل كل التواريخ؛ فحوص الفترة تعتمد على القيود في الفترة المحددة.','الفواتير المختارة صادرة في الفترة وتُراجع بقيمها وحالتها الحالية، بما فيها تعديلات أو مرتجعات لاحقة.','فلتر النوع والحالة والبحث يخص الفواتير؛ تُصدّر الفحوص العامة كاملة. لا تُجمع قيم صفوف المراجعة كإجمالي مالي.','الفحص للقراءة فقط ولا يصحح أو يعيد ترحيل أي مستند؛ ليس مطابقة لكشف بنك خارجي أو إقرارًا رسميًا.']};
  }
  return {sourceKinds,entity,movementSource,journalSource,journalSources,trace,review,calculation,control,controlRows,controlPacket};
});
