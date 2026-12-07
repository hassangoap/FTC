(function(root,factory){if(typeof module==='object'&&module.exports)module.exports=factory();else root.TechDeskAccounting=factory();})(typeof globalThis!=='undefined'?globalThis:this,function(){
  'use strict';
  const MAX=1000000000000,clone=x=>JSON.parse(JSON.stringify(x));
  const need=(ok,msg)=>{if(!ok)throw Error(msg);};
  const num=(x,label='المبلغ',max=MAX,min=0)=>{need(Number.isSafeInteger(x)&&x>=min&&x<=max,'راجع '+label);return x;};
  const txt=(x,label,max=500,required=false)=>{need(typeof x==='string'&&x.trim().length<=max&&(!required||x.trim()),'راجع '+label);return x.trim();};
  const big=x=>{need(typeof x==='bigint'||typeof x==='number'&&Number.isSafeInteger(x)||typeof x==='string'&&/^-?\d{1,27}$/.test(x),'مبلغ محاسبي غير صحيح');return BigInt(x);};
  const display=x=>{const n=Number(x);need(Number.isSafeInteger(n),'الإجمالي أكبر من الدقة المتاحة للعرض؛ ضيّق الفترة أو الحساب');return n;};
  const sum=(a,fn=x=>x)=>a.reduce((n,x)=>n+big(fn(x)),0n);
  const find=(a,id)=>{const x=a.find(z=>z.id===id);need(x,'السجل غير موجود');return x;};
  const financial=role=>['admin','accountant'].includes(role);
  const roles={admin:'مدير',accountant:'محاسب',sales:'مبيعات',cashier:'كاشير',staff:'موظف'};
  const custom=['accountBalanceAdjustment','accountBalanceAdjustmentReverse','supplierInvoiceImport','accountSave','journalPost','journalReverse','ledgerSettings','ledgerClose','supplier','partyProfile','partyOpening','purchaseInvoice','purchaseReturn','salesReturn','partyPayment','moneyTransfer','moneyOpening','warehouse','warehouseTransfer','warehouseCount','tradeOrder','orderApprove','orderConvert','orderCancel','cheque','chequeUpdate','bankReconcile'];
  const seeds=[
    ['assets','1','الأصول','','asset',true],['liabilities','2','الالتزامات','','liability',true],['equity','3','حقوق الملكية','','equity',true],['income','4','الإيرادات','','income',true],['expenses','5','المصروفات','','expense',true],
    ['cash','1101','الخزينة','assets','asset',false,'cash'],['bank','1102','البنك الرئيسي','assets','asset',false,'bank'],['card','1103','تحصيلات البطاقات قيد التسوية','assets','asset',false,'clearing'],
    ['ar','1201','العملاء','assets','asset'],['inventory','1301','المخزون','assets','asset'],['vatIn','1401','ضريبة مدخلات قابلة للخصم','assets','asset'],
    ['ap','2101','الموردون','liabilities','liability'],['vatOut','2201','ضريبة مخرجات','liabilities','liability'],['advances','2301','دفعات صيانة قبل التسليم','liabilities','liability'],
    ['capital','3101','رأس المال والأرصدة الافتتاحية','equity','equity'],['migration','3102','فروق ترحيل تحتاج مراجعة','equity','equity'],
    ['sales','4101','مبيعات البضاعة','income','income'],['salesReturns','4102','مردودات المبيعات','income','income'],['service','4201','إيرادات الصيانة المسلّمة','income','income'],
    ['cogs','5101','تكلفة البضاعة المباعة','expenses','expense'],['operating','5201','مصروفات التشغيل','expenses','expense'],['variance','5301','فروق الجرد والتقييم','expenses','expense'],['rounding','5401','فروق تقريب تكلفة المخزون','expenses','expense']
  ];
  function accounts(){return seeds.map(([id,code,name,parent,type,group=false,cashKind=''])=>({id,code,name,parent,type,group,active:true,system:true,cashKind}));}
  function extend(B){
    const day=at=>{const parts=new Intl.DateTimeFormat('en',{timeZone:'Africa/Cairo',year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(new Date(at));return ['year','month','day'].map(k=>parts.find(p=>p.type===k).value).join('-');};
    function allow(role,command,p={}){
      if(command==='invoice'&&p.id&&!financial(role))return false;
      if(role==='admin')return true;
      if(['accountBalanceAdjustment','accountBalanceAdjustmentReverse'].includes(command))return false;
      if(role==='accountant')return custom.includes(command)&&!['ledgerClose'].includes(command)||!custom.includes(command)&&!['settings'].includes(command)&&['product','archive','catalogImport','priceList','purchase','purchaseBatch','stockCount','adjust','customer','invoice','invoicePayment','voidInvoice','repair','repairPayment','repairUpdate','expense','voidExpense','quote','quoteStatus','quoteConvert'].includes(command);
      if(role==='cashier')return ['customer','invoice','invoicePayment'].includes(command)||command==='partyPayment'&&p.partyType==='customer';
      if(['sales','staff'].includes(role))return ['customer','invoice','invoicePayment','repair','repairPayment','repairUpdate','quote','quoteStatus','quoteConvert','tradeOrder','orderApprove','orderCancel','orderConvert'].includes(command)&&!(p.status==='cancelled'&&['repairUpdate','quoteStatus'].includes(command));
      return false;
    }
    const cashAccount=(s,id)=>{const x=find(s.ledger.accounts,id);need(x.active&&!x.group&&x.cashKind,'اختر خزينة أو حسابًا بنكيًا نقديًا');return x.id;};
    const moneyAccount=(s,p)=>{const id=cashAccount(s,p.accountId||({cash:'cash',transfer:'bank',card:'card',instapay:s.shipping?.paymentSettings.instapayAccountId||'bank',vodafone:s.shipping?.paymentSettings.vodafoneAccountId||'vodafoneCash'}[p.method]||'cash')),a=find(s.ledger.accounts,id);if(p.method==='instapay')need(a.cashKind==='bank','إنستا باي يُسجل على حساب بنكي');if(p.method==='vodafone')need(a.paymentChannel==='vodafone','اختر محفظة فودافون كاش');return id;};
    function line(accountId,value,partyType='',partyId=''){const v=big(value);return {accountId,debit:v>0n?String(v):'0',credit:v<0n?String(-v):'0',partyType,partyId};}
    function balance(s,id,to='9999-12-31'){return sum(s.ledger.journals.filter(j=>j.date<=to).flatMap(j=>j.lines.filter(l=>l.accountId===id)),l=>big(l.debit)-big(l.credit));}
    function post(s,sourceType,sourceId,key,date,memo,lines,ctx={},flow='operating',reversalOf=''){
      lines=lines.filter(l=>big(l.debit)||big(l.credit)).map(l=>({...l,costCenterId:l.costCenterId||ctx.costCenterId||''}));if(!lines.length)return '';
      need(B.validDay(date),'تاريخ قيد غير صحيح');need(ctx.bootstrap||!s.ledger.closedThrough||date>s.ledger.closedThrough,'الفترة مقفلة؛ استخدم تاريخًا بعد الإقفال');
      need(!s.ledger.journals.some(j=>j.sourceKey===key),'تم ترحيل هذه العملية من قبل');
      need(lines.length>=2&&sum(lines,l=>big(l.debit)-big(l.credit))===0n,'القيد غير متوازن: المدين يجب أن يساوي الدائن');
      for(const l of lines){const a=find(s.ledger.accounts,l.accountId);need(a.active&&!a.group&&!(big(l.debit)&&big(l.credit))&&big(l.debit)>=0n&&big(l.credit)>=0n,'حساب القيد غير صالح');}
      const id=ctx.id?ctx.id():BUID();
      s.ledger.journals.push({id,number:'JE-'+String(s.ledger.nextJournal++).padStart(6,'0'),date,memo:txt(memo,'بيان القيد',1000,true),sourceType,sourceId,sourceKey:key,reversalOf,flow,actorId:ctx.actor?.id||'system',actorName:ctx.actor?.name||'ترحيل السجلات',createdAt:ctx.now||new Date().toISOString(),costCenterId:ctx.costCenterId||'',lines});
      return id;
    }
    function BUID(){return globalThis.crypto?.randomUUID?globalThis.crypto.randomUUID():typeof require==='function'?require('node:crypto').randomUUID():'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g,c=>{const r=globalThis.crypto.getRandomValues(new Uint8Array(1))[0]&15;return(c==='x'?r:r&3|8).toString(16);});}
    const bin=(s,w,p)=>{let x=s.ledger.bins.find(z=>z.warehouseId===w&&z.productId===p);if(!x){x={warehouseId:w,productId:p,stock:0};s.ledger.bins.push(x);}return x;};
    function warehouse(s,id){const w=find(s.ledger.warehouses,id||'main');need(w.active,'المخزن غير نشط');return w.id;}
    function shift(s,w,p,delta){const x=bin(s,w,p);x.stock=num(x.stock+delta,'رصيد المخزن',1000000);}
    function stockMove(s,product,delta,kind,cost,ref,ctx,supplier='',note=''){
      product.stock=num(product.stock+delta,'رصيد الصنف',1000000);s.movements.push({id:ctx.id(),productId:product.id,delta,kind,unitCost:cost,refId:ref,supplier,note,at:ctx.now});
    }
    function repairPost(s,x,ctx){
      const pt='customer',pid=x.customerId;
      for(const p of x.payments)post(s,'repairPayment',p.id,'payment:'+p.id,day(p.at),'تحصيل '+x.number,[line(ctx.receiptAccount||({cash:'cash',card:'card',transfer:'bank',instapay:'bank',vodafone:'vodafoneCash'})[p.method],p.amount),line('advances',-big(p.amount),pt,pid)],ctx);
      if(x.status==='delivered'){
        post(s,'repair',x.id,'repair-delivery:'+x.id,day(x.deliveredAt),'تسليم '+x.number,[line('ar',x.total,pt,pid),line('service',-big(x.total)),line('advances',B.paid(x),pt,pid),line('ar',-big(B.paid(x)),pt,pid)],ctx);
      }
      if(x.status==='cancelled')post(s,'repair',x.id,'repair-cancel:'+x.id,day(x.voidAt),'إلغاء '+x.number,[line('advances',x.refund,pt,pid),line('cash',-big(x.refund))],ctx);
    }
    function receiptAccount(s,p){const j=s.ledger.journals.find(j=>j.sourceKey===(p.settlementId?'settlement:'+p.settlementId:'payment:'+p.id));const row=j?.lines.find(z=>find(s.ledger.accounts,z.accountId).cashKind&&big(z.debit)>0n);need(row,'حساب التحصيل الأصلي مفقود');return row.accountId;}
    function invoicePost(s,x,ctx){
      const net=x.subtotal-x.discount,tax=x.taxTotal||0,cost=sum(x.lines,l=>big(l.qty)*big(l.cost));
      post(s,'invoice',x.id,'invoice:'+x.id,day(x.createdAt),'بيع '+x.number,[line('ar',x.total,'customer',x.customerId),line('sales',-big(net)),line('vatOut',-big(tax)),line('cogs',cost),line('inventory',-cost)],ctx);
      for(const p of x.payments)post(s,'invoicePayment',p.id,'payment:'+p.id,day(p.at),'تحصيل '+x.number,[line(ctx.receiptAccount||({cash:'cash',card:'card',transfer:'bank',instapay:'bank',vodafone:'vodafoneCash'})[p.method],p.amount),line('ar',-big(p.amount),'customer',x.customerId)],ctx);
      if(x.status==='cancelled'){
        post(s,'voidInvoice',x.id,'invoice-void:'+x.id,day(x.voidAt),'إلغاء '+x.number,[line('salesReturns',net),line('vatOut',tax),line('ar',-big(x.total),'customer',x.customerId),line('inventory',cost),line('cogs',-cost),...x.payments.flatMap(p=>[line('ar',p.amount,'customer',x.customerId),line(({cash:'cash',card:'card',transfer:'bank',instapay:'bank',vodafone:'vodafoneCash'})[p.method],-big(p.amount))])],ctx);
      }
    }
    function reconcileValuation(s,ctx,migration=false){const target=sum(s.products,x=>big(x.stock)*big(x.cost)),diff=target-balance(s,'inventory');if(diff)post(s,'valuation',ctx.id(),'valuation:'+ctx.id(),day(ctx.now),'تسوية فرق تقييم المخزون',[line('inventory',diff),line(migration?'migration':'rounding',-diff)],ctx);}
    const InvoiceAmendments=typeof module==='object'&&module.exports?require('./invoice-amendments.js'):globalThis.TechDeskInvoiceAmendments;
    const V=InvoiceAmendments.create(B,{line,post,moneyAccount,day});
    const Administration=typeof module==='object'&&module.exports?require('./account-administration.js'):globalThis.TechDeskAccountAdministration;
    const Admin=Administration.create(B,{line,post,balance,day});
    function initialize(s){
      if(s.ledger){need(s.ledger.version===1&&!s.ledger.redacted,'بيانات الدفتر المحاسبي غير مدعومة أو نسخة صلاحيات مختصرة');V.ensure(s);Admin.ensure(s);return s;}
      need(!s.accountingVersion,'الدفتر المحاسبي مفقود من نسخة حديثة');s.accountingVersion=1;
      s.ledger={version:1,nextJournal:1,nextPurchase:1,nextOrder:1,nextReturn:1,accounts:accounts(),journals:[],suppliers:[],profiles:[],purchases:[],returns:[],openings:[],settlements:[],orders:[],cheques:[],reconciliations:[],warehouses:[{id:'main',name:'المخزن الرئيسي',active:true}],bins:s.products.map(x=>({warehouseId:'main',productId:x.id,stock:x.stock})),transfers:[],invoiceWarehouses:{},terms:{},closedThrough:'',taxRateBp:0,issuer:{taxId:'',activityCode:'',branchCode:'',address:''},migratedAt:new Date().toISOString(),migrationReviewed:false};
      const ctx={bootstrap:true,id:BUID,now:new Date().toISOString(),actor:{id:'migration',name:'ترحيل السجلات السابقة'}};
      for(const x of s.invoices){invoicePost(s,x,ctx);s.ledger.invoiceWarehouses[x.id]='main';}
      for(const x of s.repairs)repairPost(s,x,ctx);
      for(const x of s.movements){if(!['opening','purchase','adjustment'].includes(x.kind))continue;const value=big(x.delta)*big(x.unitCost);post(s,x.kind,x.id,'stock:'+x.id,day(x.at),x.note||'حركة مخزون',[line('inventory',value),line(x.kind==='purchase'?'cash':x.kind==='adjustment'?'migration':'capital',-value)],ctx,x.kind==='opening'?'opening':'operating');}
      for(const x of s.expenses){post(s,'expense',x.id,'expense:'+x.id,day(x.at),x.title,[line('operating',x.amount),line('cash',-big(x.amount))],ctx);if(x.status==='cancelled')post(s,'voidExpense',x.id,'expense-void:'+x.id,day(x.voidAt),'استرداد '+x.title,[line('cash',x.amount),line('operating',-big(x.amount))],ctx);}
      reconcileValuation(s,ctx,true);V.ensure(s);Admin.ensure(s);return s;
    }
    function after(s,before,command,p,result,ctx){
      const oldMoves=new Set(before.movements.map(x=>x.id)),newMoveIds=new Set(s.movements.map(x=>x.id)),w=warehouse(s,p.warehouseId||(command==='invoice'&&p.id?before.ledger.invoiceWarehouses[p.id]:'')||'main');
      for(const x of before.movements.filter(x=>!newMoveIds.has(x.id)&&x.kind==='sale')){
        shift(s,s.ledger.invoiceWarehouses[x.refId]||'main',x.productId,-x.delta);
      }
      for(const x of s.movements.filter(x=>!oldMoves.has(x.id))){
        let location=w;
        if(x.kind==='return')location=s.ledger.invoiceWarehouses[x.refId]||'main';
        shift(s,location,x.productId,x.delta);
        if(x.kind==='sale')s.ledger.invoiceWarehouses[x.refId]=location;
        if(['opening','purchase','adjustment'].includes(x.kind)){const value=big(x.delta)*big(x.unitCost);post(s,x.kind,x.id,'stock:'+x.id,day(x.at),x.note||'حركة مخزون',[line('inventory',value),line(x.kind==='purchase'?moneyAccount(s,p):x.kind==='opening'?'capital':'variance',-value)],ctx,x.kind==='opening'?'opening':'operating');}
      }
      const oldInvoices=new Map(before.invoices.map(x=>[x.id,x]));
      for(const x of s.invoices){const old=oldInvoices.get(x.id);if(!old){x.allocationVersion=2;invoicePost(s,x,{...ctx,receiptAccount:moneyAccount(s,p)});x.taxIssuer=clone(s.ledger.issuer);x.taxCustomer=clone(s.ledger.profiles.find(z=>z.partyType==='customer'&&z.partyId===x.customerId)||{});if(p.dueDate){need(B.validDay(p.dueDate),'تاريخ استحقاق غير صحيح');s.ledger.terms[x.id]=p.dueDate;}}
        else if(command==='invoice'&&p.id===x.id){V.record(s,before,x,p,ctx);}
        else{
          for(const pay of x.payments.filter(y=>!old.payments.some(z=>z.id===y.id)))post(s,'invoicePayment',pay.id,'payment:'+pay.id,day(pay.at),'تحصيل '+x.number,[line(moneyAccount(s,p),pay.amount),line('ar',-big(pay.amount),'customer',x.customerId)],ctx);
          if(old.status!=='cancelled'&&x.status==='cancelled'){need(!(old.creditTotal||0),'الفاتورة بها مرتجعات جزئية؛ استخدم مرتجعًا لباقي الكميات');const originals=s.ledger.journals.filter(j=>j.sourceKey==='invoice:'+x.id||j.sourceType==='invoiceAmendment'&&j.sourceId===x.id);post(s,'voidInvoice',x.id,'invoice-void:'+x.id,day(x.voidAt),'إلغاء '+x.number,[...originals.flatMap(j=>j.lines.map(l=>({...l,debit:l.credit,credit:l.debit}))),...x.payments.flatMap(pay=>[line('ar',pay.amount,'customer',x.customerId),line(receiptAccount(s,pay),-big(pay.amount))])],ctx);}
        }
      }
      for(const x of s.repairs){const old=before.repairs.find(z=>z.id===x.id);for(const pay of x.payments.filter(y=>!old?.payments.some(z=>z.id===y.id)))post(s,'repairPayment',pay.id,'payment:'+pay.id,day(pay.at),'تحصيل '+x.number,[line(moneyAccount(s,p),pay.amount),line(old?.status==='delivered'?'ar':'advances',-big(pay.amount),'customer',x.customerId)],ctx);
        if(x.status==='delivered'&&old?.status!=='delivered')post(s,'repair',x.id,'repair-delivery:'+x.id,day(x.deliveredAt),'تسليم '+x.number,[line('ar',x.total,'customer',x.customerId),line('service',-big(x.total)),line('advances',B.paid(x),'customer',x.customerId),line('ar',-big(B.paid(x)),'customer',x.customerId)],ctx);
        if(x.status==='cancelled'&&old?.status!=='cancelled')post(s,'repair',x.id,'repair-cancel:'+x.id,day(x.voidAt),'إلغاء '+x.number,[line('advances',x.refund,'customer',x.customerId),...x.payments.map(pay=>line(receiptAccount(s,pay),-big(pay.amount)))],ctx);
      }
      for(const x of s.expenses){const old=before.expenses.find(z=>z.id===x.id);if(!old){need(find(s.ledger.accounts,p.expenseAccountId||'operating').type==='expense','اختر حساب مصروف صحيح');post(s,'expense',x.id,'expense:'+x.id,day(x.at),x.title,[line(p.expenseAccountId||'operating',x.amount),line(moneyAccount(s,p),-big(x.amount))],ctx);}else if(x.status==='cancelled'&&old.status!=='cancelled'){const j=s.ledger.journals.find(j=>j.sourceKey==='expense:'+x.id);post(s,'voidExpense',x.id,'expense-void:'+x.id,day(x.voidAt),'استرداد '+x.title,j.lines.map(l=>({...l,debit:l.credit,credit:l.debit})),ctx);}}
      reconcileValuation(s,ctx);
    }
    function contact(s,type,id){return find(type==='supplier'?s.ledger.suppliers:s.customers,id);}
    function docDue(x){return x.status==='cancelled'?0:x.total-(x.creditTotal||0)-display(sum(x.payments||[],p=>p.amount))+(x.refundTotal||0);}
    function obligations(s,type,id){
      const rows=[];
      if(type==='customer'){
        for(const x of s.invoices.filter(x=>x.customerId===id&&x.status!=='cancelled'))rows.push({id:x.id,number:x.number,date:day(x.createdAt),dueDate:s.ledger.terms[x.id]||day(x.createdAt),due:B.due(x),record:x,kind:'invoice'});
        for(const x of s.repairs.filter(x=>x.customerId===id&&x.status==='delivered'))rows.push({id:x.id,number:x.number,date:day(x.deliveredAt),dueDate:day(x.deliveredAt),due:B.due(x),record:x,kind:'repair'});
      }else for(const x of s.ledger.purchases.filter(x=>x.supplierId===id))rows.push({id:x.id,number:x.number,date:x.date,dueDate:x.dueDate,due:docDue(x),record:x,kind:'purchase'});
      for(const x of s.ledger.openings.filter(x=>x.partyType===type&&x.partyId===id))rows.push({id:x.id,number:'OPEN',date:x.date,dueDate:x.dueDate,due:x.amount-x.paid,record:x,kind:'opening'});
      return rows.filter(x=>x.due>0).sort((a,b)=>a.dueDate.localeCompare(b.dueDate)||a.date.localeCompare(b.date)||Date.parse(a.record.deliveredAt||a.record.createdAt||a.record.at||a.date+'T00:00:00Z')-Date.parse(b.record.deliveredAt||b.record.createdAt||b.record.at||b.date+'T00:00:00Z')||a.id.localeCompare(b.id));
    }
    function paymentPlan(s,p){
      need(['customer','supplier'].includes(p.partyType),'حدد نوع الطرف');contact(s,p.partyType,p.partyId);
      const amount=num(p.amount,'الدفعة',MAX,1),account=find(s.ledger.accounts,p.accountId||({instapay:s.shipping?.paymentSettings.instapayAccountId||'bank',vodafone:s.shipping?.paymentSettings.vodafoneAccountId||'vodafoneCash'})[p.method]||'cash');if(p.method==='instapay')need(account.cashKind==='bank','إنستا باي يُسجل على حساب بنكي');if(p.method==='vodafone')need(account.paymentChannel==='vodafone','اختر محفظة فودافون كاش');
      need(account.active!==false&&!account.group&&account.cashKind,'اختر خزينة أو حسابًا بنكيًا نقديًا');
      const documentId=p.documentId===undefined?'':txt(p.documentId,'المستند المحدد',100);
      const all=obligations(s,p.partyType,p.partyId),docs=documentId?all.filter(x=>x.id===documentId):all;
      need(!documentId||docs.length===1,'المستند غير مستحق أو لا يتبع الطرف المحدد');
      const available=display(sum(docs,x=>x.due));need(amount<=available,'الدفعة أكبر من المستحق');
      let remaining=amount;const allocations=[];
      for(const doc of docs){const value=Math.min(remaining,doc.due);if(!value)continue;remaining-=value;allocations.push({id:doc.id,kind:doc.kind,number:doc.number,dueDate:doc.dueDate,before:doc.due,amount:value,after:doc.due-value});}
      need(!remaining,'تعذر توزيع المبلغ على المستندات');
      return {partyType:p.partyType,partyId:p.partyId,accountId:account.id,documentId,amount,available,allocations};
    }
    function settlement(s,p,ctx){
      const plan=paymentPlan(s,p),{amount,documentId}=plan,accountId=moneyAccount(s,{...p,accountId:plan.accountId}),docs=obligations(s,p.partyType,p.partyId);
      const reference=txt(p.reference||'','مرجع السداد',120),note=txt(p.note||'','بيان السداد',500),id=ctx.id(),allocations=[];
      const kind=find(s.ledger.accounts,accountId).cashKind,method=p.method||(find(s.ledger.accounts,accountId).paymentChannel==='vodafone'?'vodafone':kind==='cash'?'cash':kind==='clearing'?'card':'transfer');need(['cash','card','transfer','instapay','vodafone'].includes(method),'طريقة السداد غير صحيحة');
      for(const a of plan.allocations){const doc=find(docs,a.id);
        if(doc.kind==='opening')doc.record.paid+=a.amount;
        else doc.record.payments.push({id:ctx.id(),amount:a.amount,method,at:ctx.now,settlementId:id});
        allocations.push({id:doc.id,kind:doc.kind,amount:a.amount});
      }
      const sign=p.partyType==='customer'?1n:-1n;
      const journalId=post(s,'partyPayment',id,'settlement:'+id,day(ctx.now),(p.partyType==='customer'?'تحصيل عميل':'سداد مورد'),[line(accountId,sign*big(amount)),line(p.partyType==='customer'?'ar':'ap',-sign*big(amount),p.partyType,p.partyId)],ctx);
      s.ledger.settlements.push({id,partyType:p.partyType,partyId:p.partyId,accountId,amount,at:ctx.now,journalId,allocations,status:'active',method,...(documentId?{documentId}:{}),...(reference?{reference}:{}),...(note?{note}:{})});return id;
    }
    function allocated(doc,version=doc.allocationVersion||1){
      const net=doc.subtotal-doc.discount;
      need(version===1||version===2,'طريقة توزيع قيمة المستند غير مدعومة');
      // Recorded legacy returns keep their original allocation. New allocations
      // use cumulative integer shares so zero-price lines receive zero and the
      // last line cannot absorb every rounding remainder from earlier lines.
      if(version===1){let assigned=0;return doc.lines.map((l,i)=>{const n=i===doc.lines.length-1?net-assigned:display(big(net)*big(l.total)/big(doc.subtotal||1));assigned+=n;return {net:n,tax:i===doc.lines.length-1?(doc.taxTotal||0)-doc.lines.slice(0,i).reduce((a,z)=>a+display(big(doc.taxTotal||0)*big(z.total)/big(doc.subtotal||1)),0):display(big(doc.taxTotal||0)*big(l.total)/big(doc.subtotal||1))};});}
      const denominator=big(doc.subtotal||1),tax=big(doc.taxTotal||0);let cumulative=0n,previousNet=0n,previousTax=0n;
      return doc.lines.map(l=>{cumulative+=big(l.total);const currentNet=big(net)*cumulative/denominator,currentTax=tax*cumulative/denominator,share={net:display(currentNet-previousNet),tax:display(currentTax-previousTax)};previousNet=currentNet;previousTax=currentTax;return share;});
    }
    function returned(s,type,docId,productId){return s.ledger.returns.filter(r=>r.type===type&&r.documentId===docId).flatMap(r=>r.items).filter(l=>l.productId===productId).reduce((n,l)=>n+l.qty,0);}
    function returnPlan(s,type,p){const doc=find(type==='sale'?s.invoices:s.ledger.purchases,p.id);need(doc.status!=='cancelled','المستند ملغي');need(Array.isArray(p.items)&&p.items.length>0&&p.items.length<=100,'اختر أصناف المرتجع');const allocationVersion=doc.allocationVersion||(s.ledger.returns.some(r=>r.type===type&&r.documentId===doc.id)?1:2),seen=new Set(),alloc=allocated(doc,allocationVersion);let net=0,tax=0;
      const items=p.items.map(x=>{need(!seen.has(x.productId),'صنف مكرر');seen.add(x.productId);const index=doc.lines.findIndex(l=>l.productId===x.productId);need(index>=0,'الصنف غير موجود بالمستند');const l=doc.lines[index],qty=num(x.qty,'كمية المرتجع',1000000,1),prior=returned(s,type,doc.id,x.productId);need(prior+qty<=l.qty,'المرتجع أكبر من الكمية المتبقية');const share=alloc[index],value=display(big(share.net)*big(prior+qty)/big(l.qty)-big(share.net)*big(prior)/big(l.qty)),v=display(big(share.tax)*big(prior+qty)/big(l.qty)-big(share.tax)*big(prior)/big(l.qty));net+=value;tax+=v;return {productId:l.productId,qty,net:value,tax:v,cost:l.cost};});
      const total=net+tax,refund=Math.max(0,total-docDue(doc));return {doc,items,net,tax,total,refund,allocationVersion};}
    function attachedInvoiceSummary(doc){
      need(doc&&doc.format==='techdesk-supplier-invoice-v1'&&doc.currency==='EGP','ملف فاتورة المورد غير مدعوم');
      txt(doc.id,'مرجع الفاتورة',100,true);txt(doc.number,'رقم فاتورة المورد',80,true);need(B.validDay(doc.date)&&B.validDay(doc.dueDate)&&doc.dueDate>=doc.date,'تواريخ فاتورة المصدر غير صحيحة');
      need(doc.supplier&&typeof doc.supplier==='object','المورد مفقود');txt(doc.supplier.name,'المورد',160,true);txt(doc.supplier.phone,'هاتف المورد',50);txt(doc.supplier.address,'عنوان المورد',500);
      need(/^[a-f0-9]{64}$/.test(doc.sourcePdfSHA256),'بصمة المصدر مفقودة');need(Array.isArray(doc.items)&&doc.items.length>0&&doc.items.length<=100,'أصناف المصدر غير صحيحة');
      let units=0,total=0n,positiveRows=0;const codes=new Set();for(const x of doc.items){txt(x.sourceCode,'كود المورد',100,true);need(!codes.has(x.sourceCode),'كود مصدر مكرر');codes.add(x.sourceCode);txt(x.name,'اسم المصدر',160,true);txt(x.category,'التصنيف',80,true);txt(x.unit,'الوحدة',30,true);txt(x.warranty,'ضمان المورد',250);need(Object.hasOwn(B.departments,x.department),'قسم مصدر غير صحيح');num(x.qty,'كمية المصدر',1000000);num(x.cost,'تكلفة المصدر');need(x.total===num(x.qty*x.cost,'إجمالي بند المصدر'),'بند المصدر لا يطابق قيمته');units+=x.qty;total+=big(x.total);if(x.qty)positiveRows++;}
      num(doc.subtotal);num(doc.total);num(doc.amountDue);need(total===big(doc.total)&&doc.subtotal===doc.total&&doc.amountDue===doc.total&&doc.taxRateBp===0,'قيمة المصدر أو مستحقه لا يطابق البنود');
      return {rows:doc.items.length,positiveRows,zeroRows:doc.items.length-positiveRows,units,total:display(total)};
    }
    function supplierInvoiceImport(s,p,ctx){
      const doc=p.document,summary=attachedInvoiceSummary(doc);need(p.sourceId===doc.id,'مرجع ملف المصدر غير صحيح');
      need(!s.ledger.purchases.some(x=>x.sourceDocument?.document?.id===doc.id),'الفاتورة المرفقة مضافة من قبل؛ لم يتكرر المخزون');
      need(!s.ledger.purchases.some(x=>B.searchKey(x.supplierInvoice||'')===B.searchKey(doc.number)),'توجد فاتورة شراء تحمل رقم المصدر؛ راجعها لمنع تكرار البضاعة');
      const numberPattern=new RegExp('(^|[^0-9])'+doc.number.replace(/[.*+?^${}()|[\]\\]/g,'\\$&')+'([^0-9]|$)');
      need(!s.movements.some(x=>['purchase'].includes(x.kind)&&numberPattern.test(x.note||'')),'توجد حركة توريد تحمل رقم الفاتورة؛ راجعها قبل إضافة البضاعة مرة أخرى');
      const date=p.postingDate||doc.date;need(B.validDay(date)&&date>=doc.date&&date<=day(ctx.now),'تاريخ ترحيل الفاتورة غير صحيح');need(!s.ledger.closedThrough||date>s.ledger.closedThrough,'الفترة مقفلة؛ اختر تاريخ ترحيل مفتوحًا مع الاحتفاظ بتاريخ المصدر');
      const w=warehouse(s,p.warehouseId||'main'),aliases=[doc.supplier.name,doc.supplier.sourceName,'ALADHAM GROUB','الأدهم جروب','الأدهم'].filter(Boolean).map(B.searchKey),matches=s.ledger.suppliers.filter(x=>aliases.includes(B.searchKey(x.name)));
      let supplierId;if(p.supplierId){const supplier=find(s.ledger.suppliers,p.supplierId);need(supplier.active,'المورد غير نشط');supplierId=supplier.id;}else{need(matches.length<=1,'أكثر من مورد مطابق؛ حدد المورد في مراجعة الفاتورة');supplierId=matches[0]?.id||command(s,'supplier',{name:doc.supplier.name,phone:doc.supplier.phone,address:doc.supplier.address,note:'بيانات فاتورة المورد '+doc.number},ctx);}
      const mapped=[];for(let i=0;i<doc.items.length;i++){const row=doc.items[i],exact=s.products.filter(x=>B.searchKey(x.name)===B.searchKey(row.name)),byCode=exact.filter(x=>B.searchKey(x.sourceCode||x.sku)===B.searchKey(row.sourceCode));const candidates=byCode.length?byCode:exact;need(candidates.length<=1,'اسم صنف مصدر مكرر؛ راجع تعريفات الأصناف');let product=candidates[0],created=false;
        if(product){need(!product.archived&&B.searchKey(product.unit)===B.searchKey(row.unit),'الصنف المطابق مؤرشف أو بوحدة مختلفة؛ راجعه قبل الإضافة');}
        else{let sku=('ADH73961-'+row.sourceCode.replace(/[^a-zA-Z0-9-]/g,'')).slice(0,50),base=sku,n=1;while(s.products.some(x=>B.searchKey(x.sku)===B.searchKey(sku)))sku=base+'-'+(++n);const payload={sku,name:row.name,category:row.category,department:row.department,unit:row.unit,sourceCode:row.sourceCode,warranty:row.warranty,note:'فاتورة المورد '+doc.number+' بتاريخ '+doc.date+'؛ الضمان المذكور للمورد وليس شروطًا تلقائية للعميل.',cost:row.cost,price:0,priceSet:false,stock:0,low:1},before=clone(s),out=B.apply(s,'product',payload,ctx.now,ctx.id);Object.assign(s,out.data);after(s,before,'product',payload,out.result,ctx);product=find(s.products,out.result);created=true;}
        need(!mapped.some(x=>x.productId===product.id),'بندان من المصدر يرتبطان بنفس الصنف');mapped.push({sourceCode:row.sourceCode,productId:product.id,qty:row.qty,cost:row.cost,created});
      }
      const id=command(s,'purchaseInvoice',{supplierId,warehouseId:w,lines:mapped.filter(x=>x.qty>0).map(x=>({productId:x.productId,qty:x.qty,cost:x.cost})),date,dueDate:doc.dueDate,supplierInvoice:doc.number,discount:0,taxRateBp:0,taxRecoverable:true,amount:0,accountId:'cash',note:'الفاتورة الأصلية '+doc.number+' بتاريخ '+doc.date+'؛ المستحق بالمصدر '+(doc.total/100).toFixed(2)+' ج.م. لم يذكر المستند الأصلي دفعة أو ضريبة مفصلة. بند الكمية صفر محفوظ بالتعريف فقط.'},ctx);
      const purchase=find(s.ledger.purchases,id);purchase.sourceDocument={document:clone(doc),mapping:mapped,summary,importedAt:ctx.now,actorId:ctx.actor.id,actorName:ctx.actor.name};return id;
    }
    function command(s,name,p,ctx){
      const l=s.ledger,today=day(ctx.now);let result='';
      switch(name){
        case 'supplierInvoiceImport':result=supplierInvoiceImport(s,p,ctx);break;
        case 'accountSave':result=Admin.save(s,p,ctx);break;
        case 'accountBalanceAdjustment':result=Admin.adjust(s,p,ctx);break;
        case 'accountBalanceAdjustmentReverse':result=Admin.reverse(s,p,ctx);break;
        case 'journalPost':{
          need(B.validDay(p.date)&&p.date<=today,'تاريخ القيد يجب ألا يتجاوز اليوم');need(Array.isArray(p.lines)&&p.lines.length>=2&&p.lines.length<=100,'أدخل بنود القيد');
          const lines=p.lines.map(x=>{need(!['ar','ap','inventory','advances'].includes(x.accountId),'الحساب الرقابي يُحدّث من المستندات أو أرصدة الأطراف');const debit=num(x.debit,'المدين'),credit=num(x.credit,'الدائن');need((debit>0)!==(credit>0),'اختر مدينًا أو دائنًا في كل سطر');return {...line(x.accountId,big(debit)-big(credit)),costCenterId:x.costCenterId||''};});
          need(['operating','investing','financing'].includes(p.flow),'حدد تصنيف التدفق النقدي');result=post(s,'manual',ctx.id(),'manual:'+ctx.id(),p.date,p.memo,lines,ctx,p.flow);break;
        }
        case 'journalReverse':{
          const j=find(l.journals,p.id);need(['manual','moneyOpening','moneyTransfer'].includes(j.sourceType)&&!j.reversedBy&&!j.reversalOf,'يُعكس قيد المستند من المستند نفسه؛ القيد معكوس أو غير يدوي');
          const date=p.date||today;need(B.validDay(date)&&date<=today&&date>=j.date,'تاريخ العكس غير صحيح');result=post(s,'reversal',j.id,'reverse:'+j.id,date,txt(p.memo,'سبب العكس',500,true),j.lines.map(x=>({...x,debit:x.credit,credit:x.debit})),ctx,j.flow,j.id);j.reversedBy=result;break;
        }
        case 'ledgerSettings':{
          l.taxRateBp=num(p.taxRateBp,'نسبة الضريبة',10000);l.issuer={taxId:txt(p.taxId||'','رقم التسجيل',30),activityCode:txt(p.activityCode||'','كود النشاط',30),branchCode:txt(p.branchCode||'','الفرع',30),address:txt(p.address||'','العنوان الضريبي',500)};l.migrationReviewed=!!p.migrationReviewed;break;
        }
        case 'ledgerClose':need(B.validDay(p.date)&&p.date<=today&&(!l.closedThrough||p.date>=l.closedThrough),'تاريخ إقفال غير صحيح');txt(p.reason,'سبب الإقفال',500,true);l.closedThrough=p.date;break;
        case 'supplier':{
          const old=p.id?find(l.suppliers,p.id):null,x={id:old?.id||ctx.id(),name:txt(p.name,'اسم المورد',160,true),phone:txt(p.phone||'','الهاتف',50),taxId:txt(p.taxId||'','الرقم الضريبي',30),address:txt(p.address||'','العنوان',500),note:txt(p.note||'','الملاحظات',1000),active:true};if(old)Object.assign(old,x);else l.suppliers.push(x);result=x.id;break;
        }
        case 'partyProfile':contact(s,p.partyType,p.partyId);{let x=l.profiles.find(x=>x.partyType===p.partyType&&x.partyId===p.partyId);if(!x){x={partyType:p.partyType,partyId:p.partyId};l.profiles.push(x);}x.taxId=txt(p.taxId||'','الرقم الضريبي',30);x.address=txt(p.address||'','العنوان',500);}break;
        case 'partyOpening':{
          contact(s,p.partyType,p.partyId);need(['customer','supplier'].includes(p.partyType),'حدد الطرف');need(B.validDay(p.date)&&p.date<=today&&B.validDay(p.dueDate),'راجع تاريخ الرصيد والاستحقاق');
          const id=ctx.id(),amount=num(p.amount,'الرصيد الافتتاحي',MAX,1),sign=p.partyType==='customer'?1n:-1n;l.openings.push({id,partyType:p.partyType,partyId:p.partyId,amount,paid:0,date:p.date,dueDate:p.dueDate});
          post(s,'partyOpening',id,'party-opening:'+id,p.date,txt(p.note,'بيان الرصيد',500,true),[line(p.partyType==='customer'?'ar':'ap',sign*big(amount),p.partyType,p.partyId),line('capital',-sign*big(amount))],ctx,'opening');result=id;break;
        }
        case 'purchaseInvoice':{
          const supplier=find(l.suppliers,p.supplierId);need(supplier.active,'المورد غير نشط');const purchaseDate=p.date||today;need(B.validDay(purchaseDate)&&purchaseDate<=today,'تاريخ شراء غير صحيح');const w=warehouse(s,p.warehouseId),id=ctx.id(),seen=new Set();need(Array.isArray(p.lines)&&p.lines.length>0&&p.lines.length<=100,'أدخل أصناف فاتورة الشراء');
          const lines=p.lines.map(z=>{const x=find(s.products,z.productId);need(!x.archived&&!seen.has(x.id),'الصنف مؤرشف أو مكرر');seen.add(x.id);const qty=num(z.qty,'الكمية',1000000,1),cost=num(z.cost,'تكلفة الوحدة');return {productId:x.id,name:x.name,sku:x.sku,qty,cost,total:num(qty*cost,'إجمالي البند')};});
          const subtotal=num(lines.reduce((n,z)=>n+z.total,0)),discount=num(p.discount||0,'الخصم');need(discount<=subtotal,'الخصم أكبر من قيمة الشراء');const net=subtotal-discount,rate=num(p.taxRateBp||0,'نسبة الضريبة',10000),taxTotal=display((big(net)*big(rate)+5000n)/10000n),total=num(net+taxTotal,'الإجمالي بعد الضريبة');
          need(B.validDay(p.dueDate),'حدد تاريخ الاستحقاق');need(p.taxRecoverable===undefined||typeof p.taxRecoverable==='boolean','حدد قابلية خصم ضريبة المدخلات');const record={allocationVersion:2,taxRecoverable:p.taxRecoverable!==false,id,number:'PUR-'+String(l.nextPurchase++).padStart(6,'0'),supplierId:supplier.id,supplierName:supplier.name,supplierInvoice:txt(p.supplierInvoice||'','مستند المورد',80),date:purchaseDate,dueDate:p.dueDate,createdAt:ctx.now,lines,subtotal,discount,taxRateBp:rate,taxTotal,total,payments:[],creditTotal:0,refundTotal:0,status:'active',warehouseId:w,note:txt(p.note||'','الملاحظة',500)};
          const alloc=allocated(record);for(let i=0;i<lines.length;i++){const z=lines[i],x=find(s.products,z.productId),receivedValue=big(alloc[i].net+(record.taxRecoverable?0:alloc[i].tax)),quantity=big(x.stock)+big(z.qty),unitCost=display((receivedValue*2n+big(z.qty))/(2n*big(z.qty)));
            // Average the actual allocated receipt value, then round once. The movement's
            // displayed unit price must not introduce an earlier rounding into this average.
            x.cost=display(((big(x.stock)*big(x.cost)+receivedValue)*2n+quantity)/(2n*quantity));stockMove(s,x,z.qty,'purchase',unitCost,id,ctx,supplier.name,'فاتورة شراء '+record.number);shift(s,w,x.id,z.qty);}
          l.purchases.push(record);post(s,'purchaseInvoice',id,'purchase:'+id,purchaseDate,'شراء '+record.number,[line('inventory',net+(record.taxRecoverable?0:taxTotal)),line('vatIn',record.taxRecoverable?taxTotal:0),line('ap',-big(total),'supplier',supplier.id)],ctx);
          const amount=num(p.amount||0,'المدفوع');need(amount<=total,'المدفوع أكبر من إجمالي الشراء');if(amount){const accountId=moneyAccount(s,p);record.payments.push({id:ctx.id(),amount,method:find(l.accounts,accountId).cashKind==='cash'?'cash':'transfer',at:ctx.now});post(s,'purchasePayment',id,'purchase-payment:'+id,today,'سداد '+record.number,[line('ap',amount,'supplier',supplier.id),line(accountId,-big(amount))],ctx);}
          reconcileValuation(s,ctx);result=id;break;
        }
        case 'salesReturn':case 'purchaseReturn':{
          const type=name==='salesReturn'?'sale':'purchase',plan=returnPlan(s,type,p),w=warehouse(s,p.warehouseId||(type==='sale'?l.invoiceWarehouses[p.id]:plan.doc.warehouseId)||'main'),id=ctx.id();
          const note=txt(p.note,'سبب المرتجع',500,true),accountId=plan.refund?moneyAccount(s,p):'cash';need(p.refundAmount===undefined||num(p.refundAmount)===plan.refund,'مبلغ الاسترداد المطلوب تغير؛ راجع المرتجع');let inventoryValue=0n;
          for(const z of plan.items){const x=find(s.products,z.productId),cost=type==='sale'?z.cost:x.cost;if(type==='purchase')need(bin(s,w,x.id).stock>=z.qty,'رصيد المخزن غير كافٍ للمرتجع');
            if(type==='sale')x.cost=B.weightedCost(x.stock,x.cost,z.qty,cost);z.stockCost=cost;stockMove(s,x,(type==='sale'?1:-1)*z.qty,type==='sale'?'salesReturn':'purchaseReturn',cost,id,ctx,'',note);shift(s,w,x.id,(type==='sale'?1:-1)*z.qty);inventoryValue+=big(z.qty)*big(cost);
          }
          const doc=plan.doc;if(plan.allocationVersion===2)doc.allocationVersion=2;doc.creditTotal=(doc.creditTotal||0)+plan.total;doc.refundTotal=(doc.refundTotal||0)+plan.refund;
          const partyType=type==='sale'?'customer':'supplier',partyId=type==='sale'?doc.customerId:doc.supplierId,control=type==='sale'?'ar':'ap',sign=type==='sale'?1n:-1n;
          let rows=type==='sale'?[line('salesReturns',plan.net),line('vatOut',plan.tax),line('ar',-big(plan.total),partyType,partyId),line('inventory',inventoryValue),line('cogs',-inventoryValue)]:[line('ap',plan.total,partyType,partyId),line('vatIn',-big(doc.taxRecoverable!==false?plan.tax:0)),line('inventory',-inventoryValue),line('variance',inventoryValue-big(plan.net+(doc.taxRecoverable===false?plan.tax:0)))];
          if(plan.refund)rows.push(line(control,sign*big(plan.refund),partyType,partyId),line(accountId,-sign*big(plan.refund)));
          post(s,name,id,'return:'+id,today,'مرتجع '+doc.number,rows,ctx);l.returns.push({id,number:'RET-'+String(l.nextReturn++).padStart(6,'0'),type,documentId:doc.id,documentNumber:doc.number,partyType,partyId,date:today,at:ctx.now,items:plan.items,net:plan.net,tax:plan.tax,total:plan.total,refund:plan.refund,accountId,warehouseId:w,note});reconcileValuation(s,ctx);result=id;break;
        }
        case 'partyPayment':need(ctx.actor?.role!=='cashier'||p.partyType==='customer','الكاشير يسجّل تحصيل العملاء فقط');result=settlement(s,p,ctx);break;
        case 'moneyOpening':{
          const id=ctx.id(),accountId=cashAccount(s,p.accountId),amount=num(p.amount,'الرصيد',MAX,1);need(B.validDay(p.date)&&p.date<=today,'تاريخ رصيد غير صحيح');result=post(s,'moneyOpening',id,'money-opening:'+id,p.date,txt(p.note,'بيان الرصيد الافتتاحي',500,true),[line(accountId,amount),line('capital',-big(amount))],ctx,'opening');break;
        }
        case 'moneyTransfer':{
          const from=cashAccount(s,p.fromAccount),to=cashAccount(s,p.toAccount),amount=num(p.amount,'قيمة التحويل',MAX,1);need(from!==to,'اختر حسابين مختلفين');result=post(s,'moneyTransfer',ctx.id(),'transfer:'+ctx.id(),today,txt(p.note,'بيان التحويل',500,true),[line(to,amount),line(from,-big(amount))],ctx,[from,to].every(id=>['cash','bank'].includes(find(l.accounts,id).cashKind))?'internal':'operating');break;
        }
        case 'warehouse':{
          const old=p.id?find(l.warehouses,p.id):null,x={id:old?.id||ctx.id(),name:txt(p.name,'اسم المخزن',120,true),active:true};if(old)Object.assign(old,x);else l.warehouses.push(x);result=x.id;break;
        }
        case 'warehouseTransfer':{
          const from=warehouse(s,p.fromWarehouse),to=warehouse(s,p.toWarehouse);need(from!==to,'اختر مخزنين مختلفين');need(Array.isArray(p.items)&&p.items.length>0&&p.items.length<=100,'اختر أصناف التحويل');const seen=new Set(),items=p.items.map(z=>{find(s.products,z.productId);need(!seen.has(z.productId),'صنف مكرر');seen.add(z.productId);const qty=num(z.qty,'الكمية',1000000,1);shift(s,from,z.productId,-qty);shift(s,to,z.productId,qty);return {productId:z.productId,qty};});result=ctx.id();l.transfers.push({id:result,fromWarehouse:from,toWarehouse:to,items,note:txt(p.note,'سبب التحويل',500,true),at:ctx.now});break;
        }
        case 'warehouseCount':{
          const w=warehouse(s,p.warehouseId),note=txt(p.note,'سبب الجرد',500,true),seen=new Set();need(Array.isArray(p.items)&&p.items.length>0&&p.items.length<=1000,'اختر أصناف الجرد');result=ctx.id();let count=0;
          for(const z of p.items){const x=find(s.products,z.productId);need(!seen.has(x.id),'صنف مكرر');seen.add(x.id);const current=bin(s,w,x.id).stock;need(current===num(z.expectedStock,'الرصيد المسجل',1000000),'تغير الرصيد؛ أعد الجرد');const target=num(z.stock,'الرصيد الفعلي',1000000),delta=target-current;if(!delta)continue;count++;shift(s,w,x.id,delta);stockMove(s,x,delta,'adjustment',x.cost,result,ctx,'',note);post(s,'warehouseCount',result,'count:'+result+':'+x.id,today,note,[line('inventory',big(delta)*big(x.cost)),line('variance',-big(delta)*big(x.cost))],ctx);}
          need(count,'لا توجد فروق جرد');reconcileValuation(s,ctx);break;
        }
        case 'tradeOrder':{
          need(['sale','purchase'].includes(p.kind),'نوع أمر غير صحيح');need(p.kind==='sale'||financial(ctx.actor.role),'أوامر الشراء للمحاسب أو المدير');contact(s,p.kind==='sale'?'customer':'supplier',p.partyId);need(Array.isArray(p.lines)&&p.lines.length>0&&p.lines.length<=100,'أضف أصناف الأمر');const seen=new Set();
          const lines=p.lines.map(z=>{const x=find(s.products,z.productId);need(!x.archived&&!seen.has(x.id),'صنف مؤرشف أو مكرر');seen.add(x.id);return {productId:x.id,name:x.name,sku:x.sku,qty:num(z.qty,'الكمية',1000000,1),price:num(z.price,'السعر')};});result=ctx.id();l.orders.push({id:result,number:(p.kind==='sale'?'SO-':'PO-')+String(l.nextOrder++).padStart(6,'0'),kind:p.kind,partyId:p.partyId,lines,discount:num(p.discount||0),taxRateBp:num(p.taxRateBp||0,'الضريبة',10000),status:'draft',note:txt(p.note||'','الملاحظة',500),createdAt:ctx.now});break;
        }
        case 'orderApprove':case 'orderCancel':{const x=find(l.orders,p.id);need(x.kind==='sale'||financial(ctx.actor.role),'الأمر غير متاح لصلاحيتك');need(['draft','approved'].includes(x.status),'الأمر مغلق');x.status=name==='orderApprove'?'approved':'cancelled';result=x.id;break;}
        case 'orderConvert':{
          let x=find(l.orders,p.id);need(x.status==='approved','اعتمد الأمر أولًا؛ لا يُحوّل الأمر مرتين');need(x.kind==='sale'||financial(ctx.actor.role),'أمر الشراء غير متاح');
          if(x.kind==='sale'){const payload={customerId:x.partyId,lines:x.lines,discount:x.discount,taxRateBp:x.taxRateBp,amount:num(p.amount||0),method:p.method||'cash',paymentReference:p.paymentReference||p.reference||'',note:x.note,accountId:p.accountId,warehouseId:p.warehouseId||'main',dueDate:p.dueDate||today},before=clone(s),out=B.apply(s,'invoice',payload,ctx.now,ctx.id);Object.assign(s,out.data);after(s,before,'invoice',payload,out.result,ctx);result=out.result;}
          else result=command(s,'purchaseInvoice',{supplierId:x.partyId,lines:x.lines.map(z=>({...z,cost:z.price})),discount:x.discount,taxRateBp:x.taxRateBp,amount:num(p.amount||0),accountId:p.accountId,method:p.method,paymentReference:p.paymentReference||p.reference||'',warehouseId:p.warehouseId||'main',dueDate:p.dueDate||today,note:x.note,supplierInvoice:p.supplierInvoice||'',taxRecoverable:p.taxRecoverable!==false},ctx);
          x=find(s.ledger.orders,p.id);x.status='converted';x.documentId=result;x.convertedAt=ctx.now;break;
        }
        case 'cheque':{
          need(['customer','supplier'].includes(p.partyType),'حدد نوع الطرف');contact(s,p.partyType,p.partyId);need(B.validDay(p.dueDate),'تاريخ استحقاق غير صحيح');const bank=cashAccount(s,p.accountId);need(find(l.accounts,bank).cashKind==='bank','اختر حسابًا بنكيًا');const number=txt(p.number,'رقم الشيك',80,true);need(!l.cheques.some(x=>x.accountId===bank&&x.number===number),'رقم الشيك موجود بهذا البنك');result=ctx.id();l.cheques.push({id:result,number,partyType:p.partyType,partyId:p.partyId,accountId:bank,amount:num(p.amount,'قيمة الشيك',MAX,1),dueDate:p.dueDate,status:'pending',note:txt(p.note||'','ملاحظة الشيك',500),createdAt:ctx.now});break;
        }
        case 'chequeUpdate':{
          const x=find(l.cheques,p.id);if(p.status==='cleared'){need(x.status==='pending','الشيك ليس قيد الانتظار');x.settlementId=settlement(s,{partyType:x.partyType,partyId:x.partyId,accountId:x.accountId,amount:x.amount},ctx);x.status='cleared';x.clearedAt=ctx.now;}
          else if(p.status==='bounced'&&x.status==='cleared'){const pay=find(l.settlements,x.settlementId);need(pay.status==='active','التسوية معكوسة');for(const a of pay.allocations){if(a.kind==='opening')find(l.openings,a.id).paid-=a.amount;else{const doc=find(a.kind==='purchase'?l.purchases:a.kind==='repair'?s.repairs:s.invoices,a.id);need(doc.status!=='cancelled','الشيك مرتبط بمستند ملغي؛ راجع المديونية مع المحاسب قبل عكسه');doc.payments=doc.payments.filter(z=>z.settlementId!==pay.id);}}const j=find(l.journals,pay.journalId);post(s,'chequeBounce',x.id,'cheque-bounce:'+x.id,today,txt(p.note,'سبب ارتداد الشيك',500,true),j.lines.map(z=>({...z,debit:z.credit,credit:z.debit})),ctx);pay.status='reversed';pay.reversedAt=ctx.now;x.status='bounced';x.bouncedAt=ctx.now;}
          else{need(x.status==='pending'&&['bounced','cancelled'].includes(p.status),'انتقال حالة غير متاح');x.status=p.status;x.closedAt=ctx.now;txt(p.note,'سبب الحالة',500,true);}result=x.id;break;
        }
        case 'bankReconcile':{
          const accountId=cashAccount(s,p.accountId);need(find(l.accounts,accountId).cashKind==='bank','التسوية لحساب بنكي');need(B.validDay(p.date)&&p.date<=today,'تاريخ كشف البنك غير صحيح');const previous=l.reconciliations.filter(x=>x.accountId===accountId).sort((a,b)=>b.date.localeCompare(a.date))[0];need(!previous||p.date>previous.date,'اختر تاريخًا بعد آخر تسوية');
          need(Array.isArray(p.lines)&&new Set(p.lines).size===p.lines.length,'حركات المطابقة مكررة');const cleared=new Set(l.reconciliations.filter(x=>x.accountId===accountId).flatMap(x=>x.lines)),cashLines=accountLedger(s,accountId,'0001-01-01',p.date).rows;let change=0n;
          for(const id of p.lines){need(!cleared.has(id),'حركة طوبقت سابقًا');const row=find(cashLines,id);change+=big(row.debit)-big(row.credit);}const closing=num(p.closing,'رصيد كشف البنك',MAX,-MAX);need(big(previous?.closing||0)+change===big(closing),'فرق المطابقة ليس صفرًا؛ راجع الحركات والرصيد قبل الاعتماد');
          result=ctx.id();l.reconciliations.push({id:result,accountId,date:p.date,closing,lines:p.lines,note:txt(p.note||'','ملاحظة المطابقة',500),createdAt:ctx.now});break;
        }
        default:throw Error('عملية محاسبية غير معروفة');
      }return result;
    }
    function validate(s){
      const l=s.ledger;need(l&&l.version===1&&s.accountingVersion===1,'الدفتر المحاسبي غير مكتمل');
      if(l.redacted){need(l.redacted===true,'عرض محاسبي غير صحيح');return true;}
      const names=['accounts','journals','suppliers','profiles','purchases','returns','openings','settlements','orders','cheques','reconciliations','warehouses','bins','transfers'];
      for(const key of names){need(Array.isArray(l[key])&&l[key].length<=100000,'قائمة محاسبية غير صالحة: '+key);if(['profiles','bins'].includes(key))continue;const ids=new Set();for(const x of l[key]){txt(x.id,'معرف السجل',100,true);need(!ids.has(x.id),'معرف محاسبي مكرر');ids.add(x.id);}}
      num(l.nextJournal,'عداد القيود',1000000000,1);num(l.nextPurchase,'عداد الشراء',1000000000,1);num(l.nextOrder,'عداد الأوامر',1000000000,1);num(l.nextReturn,'عداد المرتجعات',1000000000,1);num(l.taxRateBp,'نسبة الضريبة',10000);need(!l.closedThrough||B.validDay(l.closedThrough),'تاريخ إقفال غير صحيح');
      const codes=new Set(),aMap=new Map(l.accounts.map(x=>[x.id,x])),products=new Map(s.products.map(x=>[x.id,x]));
      for(const x of l.accounts){txt(x.code,'كود الحساب',50,true);txt(x.name,'اسم الحساب',160,true);need(!codes.has(Admin.codeKey(x.code)),'كود حساب مكرر');codes.add(Admin.codeKey(x.code));need(['asset','liability','equity','income','expense'].includes(x.type)&&typeof x.group==='boolean'&&typeof x.active==='boolean'&&['','cash','bank','clearing'].includes(x.cashKind),'تعريف حساب غير صحيح');need(!x.cashKind||x.type==='asset'&&!x.group,'تعريف الحساب النقدي غير صحيح');let at=x,seen=new Set();while(at.parent){need(!seen.has(at.id),'دورة في شجرة الحسابات');seen.add(at.id);const p=aMap.get(at.parent);need(p&&p.group&&p.type===x.type,'أصل الحساب غير صحيح');at=p;}}
      for(const seed of accounts()){const x=aMap.get(seed.id);need(x&&x.type===seed.type&&x.group===seed.group&&x.cashKind===seed.cashKind&&x.system===true&&x.active===true&&(!['assets','liabilities','equity','income','expenses'].includes(x.id)||!x.parent),'حساب رقابي مفقود أو متغير');}
      const keys=new Set(),numbers=new Set();for(const j of l.journals){need(B.validDay(j.date)&&B.validStamp(j.createdAt),'تاريخ قيد غير صحيح');txt(j.memo,'بيان القيد',1000,true);txt(j.sourceKey,'مرجع الترحيل',250,true);txt(j.actorId,'منفذ القيد',100,true);txt(j.actorName,'اسم المنفذ',120,true);need(/^JE-\d{6,10}$/.test(j.number)&&+j.number.slice(3)>0&&+j.number.slice(3)<l.nextJournal&&!numbers.has(j.number),'رقم قيد غير صحيح');numbers.add(j.number);need(!keys.has(j.sourceKey),'قيد مصدر مكرر');keys.add(j.sourceKey);need(['operating','investing','financing','opening','internal'].includes(j.flow),'تصنيف تدفق غير صحيح');need(Array.isArray(j.lines)&&j.lines.length>=2&&j.lines.length<=20100,'بنود قيد غير صحيحة');
        for(const z of j.lines){const a=aMap.get(z.accountId);need(a&&!a.group&&typeof z.debit==='string'&&/^(0|[1-9]\d{0,26})$/.test(z.debit)&&typeof z.credit==='string'&&/^(0|[1-9]\d{0,26})$/.test(z.credit)&&(big(z.debit)>0n)!==(big(z.credit)>0n),'طرف قيد غير صحيح');if(z.partyId)contact(s,z.partyType,z.partyId);}
        need(sum(j.lines,z=>big(z.debit)-big(z.credit))===0n,'قيد غير متوازن');if(j.reversalOf){const origin=find(l.journals,j.reversalOf);need(origin.reversedBy===j.id&&origin.lines.length===j.lines.length&&origin.lines.every((z,i)=>z.accountId===j.lines[i].accountId&&z.debit===j.lines[i].credit&&z.credit===j.lines[i].debit),'عكس قيد غير صحيح');}
      }
      const warehouseIds=new Set(l.warehouses.map(w=>w.id));need(warehouseIds.has('main'),'المخزن الرئيسي مفقود');for(const w of l.warehouses){txt(w.name,'اسم المخزن',120,true);need(typeof w.active==='boolean','حالة مخزن غير صحيحة');}
      const bins=new Set(),stocks=new Map();for(const x of l.bins){need(warehouseIds.has(x.warehouseId)&&products.has(x.productId),'رصيد مخزن بمرجع غير صحيح');const key=x.warehouseId+'/'+x.productId;need(!bins.has(key),'رصيد مخزن مكرر');bins.add(key);num(x.stock,'رصيد المخزن',1000000);stocks.set(x.productId,(stocks.get(x.productId)||0)+x.stock);}
      for(const x of s.products)need((stocks.get(x.id)||0)===x.stock,'رصيد الصنف لا يساوي أرصدة المخازن');
      for(const x of l.suppliers){txt(x.name,'المورد',160,true);txt(x.phone,'الهاتف',50);txt(x.taxId,'الرقم الضريبي',30);txt(x.address,'العنوان',500);need(typeof x.active==='boolean','حالة مورد غير صحيحة');}
      for(const x of l.purchases){need(x.taxRecoverable===undefined||typeof x.taxRecoverable==='boolean','موقف خصم ضريبة غير صحيح');contact(s,'supplier',x.supplierId);need(B.validDay(x.date)&&B.validDay(x.dueDate)&&warehouseIds.has(x.warehouseId),'بيانات شراء غير صحيحة');num(x.total);num(x.subtotal);num(x.discount);num(x.taxRateBp,'الضريبة',10000);num(x.taxTotal);need(x.discount<=x.subtotal&&x.total===x.subtotal-x.discount+x.taxTotal&&x.taxTotal===display((big(x.subtotal-x.discount)*big(x.taxRateBp)+5000n)/10000n),'إجماليات شراء غير صحيحة');need(Array.isArray(x.lines)&&x.lines.length>0&&x.lines.length<=100,'بنود شراء غير صحيحة');const seen=new Set();for(const z of x.lines){need(products.has(z.productId)&&!seen.has(z.productId),'صنف شراء مكرر أو مفقود');seen.add(z.productId);num(z.qty,'الكمية',1000000,1);num(z.cost);need(z.total===z.qty*z.cost,'قيمة بند شراء غير صحيحة');}need(x.subtotal===x.lines.reduce((n,z)=>n+z.total,0),'إجمالي بنود شراء غير صحيح');need(Array.isArray(x.payments),'دفعات شراء غير صحيحة');for(const p of x.payments){num(p.amount,'الدفعة',MAX,1);need(B.validStamp(p.at),'تاريخ دفعة غير صحيح');}need(display(sum(x.payments,z=>z.amount))<=x.total&&docDue(x)>=0,'دفعات شراء تتجاوز المستحق');}
      const importedSources=new Set();for(const x of l.purchases.filter(x=>x.sourceDocument)){const source=x.sourceDocument,doc=source.document,summary=attachedInvoiceSummary(doc);need(!importedSources.has(doc.id),'مصدر فاتورة مكرر');importedSources.add(doc.id);need(B.validStamp(source.importedAt)&&Array.isArray(source.mapping)&&source.mapping.length===summary.rows,'سجل إضافة المصدر غير صحيح');need(x.supplierInvoice===doc.number&&x.date>=doc.date&&x.dueDate===doc.dueDate&&x.total===doc.total&&x.subtotal===doc.subtotal&&x.taxTotal===0&&x.discount===0&&x.lines.length===summary.positiveRows,'الفاتورة لا تطابق مستند المصدر');const ids=new Set();for(let i=0;i<doc.items.length;i++){const row=doc.items[i],map=source.mapping[i];need(map.sourceCode===row.sourceCode&&map.qty===row.qty&&map.cost===row.cost&&products.has(map.productId)&&!ids.has(map.productId)&&typeof map.created==='boolean','مطابقة صنف المصدر غير صحيحة');ids.add(map.productId);if(row.qty)need(x.lines.some(z=>z.productId===map.productId&&z.qty===row.qty&&z.cost===row.cost),'بند الفاتورة لا يطابق المصدر');}need(source.summary.rows===summary.rows&&source.summary.units===summary.units&&source.summary.total===summary.total&&source.summary.positiveRows===summary.positiveRows&&source.summary.zeroRows===summary.zeroRows,'ملخص المصدر غير صحيح');}
      const credited=new Map(),refunded=new Map(),quantities=new Map();
      for(const x of l.returns){need(['sale','purchase'].includes(x.type)&&B.validDay(x.date)&&B.validStamp(x.at),'مرتجع غير صحيح');const doc=find(x.type==='sale'?s.invoices:l.purchases,x.documentId),alloc=allocated(doc),seen=new Set();let net=0,tax=0;
        for(const z of x.items){const i=doc.lines.findIndex(y=>y.productId===z.productId);need(i>=0&&!seen.has(z.productId),'صنف مرتجع غير صحيح');seen.add(z.productId);num(z.qty,'المرتجع',1000000,1);const key=x.type+'/'+doc.id+'/'+z.productId,prior=quantities.get(key)||0;need(prior+z.qty<=doc.lines[i].qty,'مرتجعات تتجاوز كمية المصدر');const expectedNet=display(big(alloc[i].net)*big(prior+z.qty)/big(doc.lines[i].qty)-big(alloc[i].net)*big(prior)/big(doc.lines[i].qty)),expectedTax=display(big(alloc[i].tax)*big(prior+z.qty)/big(doc.lines[i].qty)-big(alloc[i].tax)*big(prior)/big(doc.lines[i].qty));need(z.net===expectedNet&&z.tax===expectedTax,'قيمة مرتجع لا تطابق المصدر');net+=z.net;tax+=z.tax;quantities.set(key,prior+z.qty);}
        need(Array.isArray(x.items)&&x.items.length>0&&x.items.length<=100&&warehouseIds.has(x.warehouseId),'بنود أو مخزن مرتجع غير صحيح');need(x.net===net&&x.tax===tax&&x.total===net+tax,'إجمالي مرتجع غير صحيح');num(x.refund);need(x.refund<=x.total&&x.partyType===(x.type==='sale'?'customer':'supplier')&&x.partyId===(x.type==='sale'?doc.customerId:doc.supplierId),'طرف أو استرداد مرتجع غير صحيح');const key=x.type+'/'+doc.id;credited.set(key,(credited.get(key)||0)+x.total);refunded.set(key,(refunded.get(key)||0)+x.refund);
      }
      for(const [type,docs] of [['sale',s.invoices],['purchase',l.purchases]])for(const x of docs){need(x.allocationVersion===undefined||x.allocationVersion===2,'طريقة توزيع قيمة المستند غير مدعومة');need((x.creditTotal||0)===(credited.get(type+'/'+x.id)||0)&&(x.refundTotal||0)===(refunded.get(type+'/'+x.id)||0),'إشعارات الخصم أو الاسترداد لا تطابق المستند');need(docDue(x)>=0,'مستحق سالب غير مسوّى');}
      for(const x of l.openings){contact(s,x.partyType,x.partyId);need(['customer','supplier'].includes(x.partyType)&&B.validDay(x.date)&&B.validDay(x.dueDate),'رصيد طرف افتتاحي غير صحيح');num(x.amount,'الرصيد',MAX,1);num(x.paid);need(x.paid<=x.amount,'سداد رصيد افتتاحي غير صحيح');}
      need(l.issuer&&typeof l.issuer==='object'&&l.terms&&typeof l.terms==='object'&&l.invoiceWarehouses&&typeof l.invoiceWarehouses==='object'&&typeof l.migrationReviewed==='boolean','إعدادات محاسبية غير مكتملة');
      for(const [key,max] of [['taxId',30],['activityCode',30],['branchCode',30],['address',500]])txt(l.issuer[key],'بيانات المنشأة',max);
      const profileKeys=new Set();for(const x of l.profiles){need(['customer','supplier'].includes(x.partyType),'نوع ملف طرف غير صحيح');contact(s,x.partyType,x.partyId);const key=x.partyType+'/'+x.partyId;need(!profileKeys.has(key),'ملف طرف مكرر');profileKeys.add(key);txt(x.taxId,'التسجيل الضريبي',30);txt(x.address,'عنوان الطرف',500);}
      for(const [id,date] of Object.entries(l.terms)){find(s.invoices,id);need(B.validDay(date),'تاريخ استحقاق غير صحيح');}
      for(const [id,w] of Object.entries(l.invoiceWarehouses)){find(s.invoices,id);need(warehouseIds.has(w),'مخزن فاتورة مفقود');}
      const numbered=(rows,prefix,counter)=>{const seen=new Set();for(const x of rows){need(new RegExp('^'+prefix+'-[0-9]{6,10}$').test(x.number),'رقم مستند محاسبي غير صحيح');const n=Number(x.number.split('-')[1]);need(n>0&&n<counter&&!seen.has(x.number),'رقم مستند محاسبي مكرر أو عداد متراجع');seen.add(x.number);}};
      numbered(l.purchases,'PUR',l.nextPurchase);numbered(l.returns,'RET',l.nextReturn);
      const orderNums=new Set();for(const x of l.orders){need(['sale','purchase'].includes(x.kind)&&['draft','approved','delivered','converted','cancelled'].includes(x.status)&&B.validStamp(x.createdAt),'أمر تجاري غير صحيح');contact(s,x.kind==='sale'?'customer':'supplier',x.partyId);need(new RegExp('^'+(x.kind==='sale'?'SO':'PO')+'-[0-9]{6,10}$').test(x.number)&&Number(x.number.slice(3))>0&&Number(x.number.slice(3))<l.nextOrder&&!orderNums.has(x.number),'رقم أمر غير صحيح');orderNums.add(x.number);need(Array.isArray(x.lines)&&x.lines.length>0&&x.lines.length<=100,'بنود أمر غير صحيحة');const seen=new Set();let gross=0n;for(const z of x.lines){need(products.has(z.productId)&&!seen.has(z.productId),'صنف أمر مكرر أو مفقود');seen.add(z.productId);num(z.qty,'كمية الأمر',1000000,1);num(z.price);gross+=big(z.qty)*big(z.price);}num(x.discount);num(x.taxRateBp,'الضريبة',10000);need(gross<=big(MAX)&&big(x.discount)<=gross&&(gross-big(x.discount))*(10000n+big(x.taxRateBp))<=big(MAX)*10000n,'إجمالي الأمر غير صحيح');if(x.status==='converted'){need(B.validStamp(x.convertedAt),'تاريخ تحويل أمر غير صحيح');const doc=find(x.kind==='sale'?s.invoices:l.purchases,x.documentId);need((x.kind==='sale'?doc.customerId:doc.supplierId)===x.partyId&&doc.discount===x.discount&&(doc.taxRateBp||0)===x.taxRateBp&&doc.lines.length===x.lines.length&&doc.lines.every(z=>x.lines.some(y=>y.productId===z.productId&&y.qty===z.qty&&y.price===(x.kind==='sale'?z.price:z.cost))),'الأمر لا يطابق فاتورته');}else need(!x.documentId,'أمر غير محوّل مرتبط بمستند');}
      const docFor=a=>find(a.kind==='opening'?l.openings:a.kind==='purchase'?l.purchases:a.kind==='repair'?s.repairs:s.invoices,a.id),openingPaid=new Map();
      for(const x of l.settlements){if(x.reference!==undefined)txt(x.reference,'مرجع السداد',120);if(x.note!==undefined)txt(x.note,'بيان السداد',500);if(x.documentId!==undefined){txt(x.documentId,'المستند المحدد',100,true);need(x.allocations?.length===1&&x.allocations[0].id===x.documentId,'توزيع السداد لا يطابق المستند المحدد');}need(['customer','supplier'].includes(x.partyType)&&['active','reversed'].includes(x.status)&&B.validStamp(x.at),'تسوية طرف غير صحيحة');contact(s,x.partyType,x.partyId);cashAccount(s,x.accountId);num(x.amount,'قيمة التسوية',MAX,1);need(Array.isArray(x.allocations)&&x.allocations.length>0,'توزيع دفعة مفقود');const seen=new Set();for(const a of x.allocations){need(['invoice','repair','purchase','opening'].includes(a.kind)&&!seen.has(a.id),'توزيع دفعة مكرر أو غير صحيح');seen.add(a.id);const d=docFor(a);num(a.amount,'قيمة التوزيع',MAX,1);need((a.kind==='opening'?d.partyType===x.partyType&&d.partyId===x.partyId:a.kind==='purchase'?x.partyType==='supplier'&&d.supplierId===x.partyId:x.partyType==='customer'&&d.customerId===x.partyId),'طرف توزيع غير صحيح');if(x.status==='active'){if(a.kind==='opening')openingPaid.set(a.id,(openingPaid.get(a.id)||0)+a.amount);else need(d.payments.filter(p=>p.settlementId===x.id).length===1&&d.payments.find(p=>p.settlementId===x.id).amount===a.amount,'دفعة المستند لا تطابق التسوية');}else if(a.kind!=='opening')need(!d.payments.some(p=>p.settlementId===x.id),'تسوية معكوسة لها دفعة قائمة');}
        need(sum(x.allocations,a=>a.amount)===big(x.amount),'مجموع توزيع التسوية غير صحيح');const j=find(l.journals,x.journalId);need(j.sourceKey==='settlement:'+x.id&&j.sourceType==='partyPayment'&&j.sourceId===x.id&&j.date===day(x.at),'قيد تسوية مفقود أو غير مطابق');
        const cash=num(x.cashAmount??x.amount,'النقدية المسددة'),withheld=num(x.withholdingAmount||0,'الخصم الضريبي'),sign=x.partyType==='customer'?1n:-1n,control=x.partyType==='customer'?'ar':'ap';
        need(big(cash)+big(withheld)===big(x.amount)&&sum(j.lines.filter(z=>z.accountId===x.accountId),z=>big(z.debit)-big(z.credit))===sign*big(cash),'حساب النقدية لا يطابق سند السداد');
        need(sum(j.lines.filter(z=>z.accountId===control&&z.partyType===x.partyType&&z.partyId===x.partyId),z=>big(z.debit)-big(z.credit))===-sign*big(x.amount),'حساب الطرف لا يطابق سند السداد');
        if(withheld)need(sum(j.lines.filter(z=>z.accountId===(x.partyType==='customer'?'withholdingReceivable':'withholdingPayable')),z=>big(z.debit)-big(z.credit))===sign*big(withheld),'الخصم الضريبي لا يطابق سند السداد');
        if(x.status==='reversed')need(B.validStamp(x.reversedAt)&&l.cheques.some(c=>c.settlementId===x.id&&c.status==='bounced'),'تسوية معكوسة بلا شيك مرتد');}
      for(const x of l.openings)need(x.paid===(openingPaid.get(x.id)||0),'الرصيد الافتتاحي لا يطابق توزيعات السداد');
      for(const d of [...s.invoices,...s.repairs,...l.purchases])for(const p of d.payments)if(p.settlementId)need(l.settlements.some(x=>x.id===p.settlementId&&x.status==='active'&&x.allocations.some(a=>a.id===d.id&&a.amount===p.amount)),'دفعة مرتبطة بتسوية مفقودة');
      const chequeNums=new Set();for(const x of l.cheques){need(['customer','supplier'].includes(x.partyType)&&['pending','cleared','bounced','cancelled'].includes(x.status)&&B.validDay(x.dueDate)&&B.validStamp(x.createdAt),'بيانات شيك غير صحيحة');contact(s,x.partyType,x.partyId);const bank=find(l.accounts,x.accountId);need(bank.cashKind==='bank','بنك الشيك غير صحيح');num(x.amount,'الشيك',MAX,1);txt(x.number,'رقم الشيك',80,true);const key=x.accountId+'/'+x.number;need(!chequeNums.has(key),'رقم شيك مكرر');chequeNums.add(key);if(x.settlementId){const settlement=find(l.settlements,x.settlementId);need(settlement.partyType===x.partyType&&settlement.partyId===x.partyId&&settlement.amount===x.amount&&settlement.accountId===x.accountId&&settlement.status===(x.status==='cleared'?'active':'reversed'),'الشيك لا يطابق التحصيل أو السداد');}else need(x.status!=='cleared','شيك محصل بلا تسوية');}
      const matched=new Set(),previous=new Map();for(const x of [...l.reconciliations].sort((a,b)=>a.date.localeCompare(b.date))){const a=find(l.accounts,x.accountId);need(a.cashKind==='bank'&&B.validDay(x.date)&&B.validStamp(x.createdAt),'تسوية بنكية غير صحيحة');num(x.closing,'رصيد البنك',MAX,-MAX);need(Array.isArray(x.lines),'بنود تسوية بنكية غير صحيحة');const old=previous.get(x.accountId);need(!old||x.date>old.date,'تواريخ تسوية بنكية مكررة');let change=0n;for(const id of x.lines){need(!matched.has(id),'حركة بنكية طوبقت مرتين');matched.add(id);const split=id.lastIndexOf(':'),j=find(l.journals,id.slice(0,split)),z=j.lines[Number(id.slice(split+1))];need(z&&z.accountId===x.accountId&&j.date<=x.date,'مرجع مطابقة بنكية غير صحيح');change+=big(z.debit)-big(z.credit);}need(big(old?.closing||0)+change===big(x.closing),'رصيد مطابقة بنكية غير متوازن');previous.set(x.accountId,x);}
      for(const x of l.transfers){need(warehouseIds.has(x.fromWarehouse)&&warehouseIds.has(x.toWarehouse)&&x.fromWarehouse!==x.toWarehouse&&B.validStamp(x.at)&&Array.isArray(x.items)&&x.items.length>0&&x.items.length<=100,'تحويل مخزني غير صحيح');const seen=new Set();for(const z of x.items){need(products.has(z.productId)&&!seen.has(z.productId),'صنف تحويل غير صحيح');seen.add(z.productId);num(z.qty,'كمية التحويل',1000000,1);}}
      for(const x of l.returns){const moves=s.movements.filter(m=>m.refId===x.id);need(moves.length===x.items.length&&x.items.every(z=>moves.some(m=>m.productId===z.productId&&m.kind===(x.type==='sale'?'salesReturn':'purchaseReturn')&&m.delta===(x.type==='sale'?z.qty:-z.qty)&&m.unitCost===z.stockCost)),'حركات المرتجع لا تطابق الإشعار');if(x.total||x.items.some(z=>z.stockCost))need(keys.has('return:'+x.id),'قيد مرتجع مفقود');}
      for(const x of s.movements.filter(x=>['salesReturn','purchaseReturn'].includes(x.kind)))need(l.returns.some(r=>r.id===x.refId),'مرجع حركة مرتجع مفقود');
      for(const x of l.purchases)if(x.total)need(keys.has('purchase:'+x.id),'قيد شراء مفقود');
      // Control accounts reconcile by party as well as in aggregate.
      const controls=new Map();for(const j of l.journals)for(const z of j.lines)if(['ar','ap','advances'].includes(z.accountId)){const type=z.accountId==='ap'?'supplier':'customer';need(z.partyType===type&&(z.partyId||z.accountId==='ar'),'طرف حساب رقابي غير صحيح');const key=z.accountId+'/'+(z.partyId||'');controls.set(key,(controls.get(key)||0n)+big(z.debit)-big(z.credit));}
      for(const x of [...s.customers,{id:''}]){const due=sum(s.invoices.filter(d=>d.customerId===x.id),B.due)+sum(s.repairs.filter(d=>d.customerId===x.id&&d.status==='delivered'),B.due)+sum(l.openings.filter(d=>d.partyType==='customer'&&d.partyId===x.id),d=>d.amount-d.paid),advance=sum(s.repairs.filter(d=>d.customerId===x.id&&!['delivered','cancelled'].includes(d.status)),B.paid);need((controls.get('ar/'+x.id)||0n)===due&&(controls.get('advances/'+x.id)||0n)===-advance,'كشف العميل لا يطابق الحساب الرقابي');}
      for(const x of l.suppliers){const due=sum(l.purchases.filter(d=>d.supplierId===x.id),docDue)+sum(l.openings.filter(d=>d.partyType==='supplier'&&d.partyId===x.id),d=>d.amount-d.paid);need((controls.get('ap/'+x.id)||0n)===-due,'كشف المورد لا يطابق الحساب الرقابي');}
      const ar=sum(s.invoices,x=>B.due(x))+sum(s.repairs.filter(x=>x.status==='delivered'),x=>B.due(x))+sum(l.openings.filter(x=>x.partyType==='customer'),x=>x.amount-x.paid),ap=sum(l.purchases,docDue)+sum(l.openings.filter(x=>x.partyType==='supplier'),x=>x.amount-x.paid);
      need(balance(s,'ar')===ar,'حساب العملاء لا يطابق المستندات');need(-balance(s,'ap')===ap,'حساب الموردين لا يطابق المستندات');need(balance(s,'inventory')===sum(s.products,x=>big(x.stock)*big(x.cost)),'تقييم المخزون لا يطابق الدفتر');need(-balance(s,'advances')===sum(s.repairs.filter(x=>!['delivered','cancelled'].includes(x.status)),B.paid),'دفعات الصيانة لا تطابق الدفتر');
      for(const x of s.invoices){const original=(l.invoiceAmendments||[]).find(r=>r.invoiceId===x.id)?.before||x;if(original.total||original.lines.some(z=>z.cost))need(keys.has('invoice:'+x.id),'قيد بيع مفقود');}for(const x of s.expenses)need(keys.has('expense:'+x.id),'قيد مصروف مفقود');
      V.validate(s);Admin.validate(s);return true;
    }
    function descendants(s,id){const ids=new Set([id]);let changed=true;while(changed){changed=false;for(const a of s.ledger.accounts)if(ids.has(a.parent)&&!ids.has(a.id)){ids.add(a.id);changed=true;}}return ids;}
    function accountLedger(s,id,from='0001-01-01',to='9999-12-31'){
      need(B.validDay(from)&&B.validDay(to)&&from<=to,'فترة دفتر غير صحيحة');find(s.ledger.accounts,id);const ids=descendants(s,id);let opening=0n,running=0n;const rows=[];
      for(const j of [...s.ledger.journals].sort((a,b)=>a.date.localeCompare(b.date)||a.number.localeCompare(b.number))){if(j.date>to)continue;for(let i=0;i<j.lines.length;i++){const z=j.lines[i];if(!ids.has(z.accountId))continue;const delta=big(z.debit)-big(z.credit);if(j.date<from){opening+=delta;continue;}running+=delta;rows.push({id:j.id+':'+i,journalId:j.id,number:j.number,date:j.date,memo:j.memo,sourceType:j.sourceType,sourceId:j.sourceId,accountId:z.accountId,partyType:z.partyType,partyId:z.partyId,debit:display(big(z.debit)),credit:display(big(z.credit)),balance:0,actorName:j.actorName});}}
      let cursor=opening;for(const row of rows){cursor+=big(row.debit)-big(row.credit);row.balance=display(cursor);}return {opening:display(opening),closing:display(opening+running),rows};
    }
    function trialBalance(s,from,to){need(B.validDay(from)&&B.validDay(to)&&from<=to,'فترة ميزان غير صحيحة');const map=new Map(s.ledger.accounts.filter(a=>!a.group).map(a=>[a.id,{...a,opening:0n,debit:0n,credit:0n}]));
      for(const j of s.ledger.journals)if(j.date<=to)for(const z of j.lines){const x=map.get(z.accountId);if(j.date<from)x.opening+=big(z.debit)-big(z.credit);else{x.debit+=big(z.debit);x.credit+=big(z.credit);}}
      const rows=[...map.values()].map(x=>({...x,opening:display(x.opening),debit:display(x.debit),credit:display(x.credit),closing:display(x.opening+x.debit-x.credit)})).sort((a,b)=>a.code.localeCompare(b.code,'en',{numeric:true}));
      return {rows,debit:display(sum(rows,x=>x.debit)),credit:display(sum(rows,x=>x.credit)),closingDebit:display(sum(rows,x=>Math.max(x.closing,0))),closingCredit:display(sum(rows,x=>Math.max(-x.closing,0)))};
    }
    function income(s,from,to){const rows=trialBalance(s,from,to).rows.filter(x=>['income','expense'].includes(x.type)).map(x=>({...x,value:x.type==='income'?x.credit-x.debit:x.debit-x.credit})),revenue=display(sum(rows.filter(x=>x.type==='income'),x=>x.value)),expenses=display(sum(rows.filter(x=>x.type==='expense'),x=>x.value));return {rows,revenue,expenses,profit:revenue-expenses};}
    function profitLoss(s,from,to){
      need(Array.isArray(s.ledger?.journals)&&!s.ledger.redacted,'بيانات الأرباح والخسائر غير متاحة لهذه الصلاحية');
      const source=income(s,from,to),costIds=descendants(s,'cogs'),rows=source.rows.map(x=>({...x,section:x.type==='income'?'income':costIds.has(x.id)?'cogs':'other'})),costOfGoodsSold=display(sum(rows.filter(x=>x.section==='cogs'),x=>x.value)),otherExpenses=source.expenses-costOfGoodsSold;
      need(Number.isSafeInteger(otherExpenses)&&Number.isSafeInteger(source.profit),'إجمالي الأرباح والخسائر يتجاوز دقة العرض');
      return {from,to,revenue:source.revenue,costOfGoodsSold,otherExpenses,totalExpenses:source.expenses,netProfit:source.profit,result:source.profit>0?'profit':source.profit<0?'loss':'break-even',profitAmount:Math.max(source.profit,0),lossAmount:Math.max(-source.profit,0),rows};
    }
    function position(s,to){const trial=trialBalance(s,'0001-01-01',to),rows=trial.rows.filter(x=>!['income','expense'].includes(x.type)).map(x=>({...x,value:x.type==='asset'?x.closing:-x.closing})),assets=display(sum(rows.filter(x=>x.type==='asset'),x=>x.value)),liabilities=display(sum(rows.filter(x=>x.type==='liability'),x=>x.value)),equity=display(sum(rows.filter(x=>x.type==='equity'),x=>x.value)),retained=income(s,'0001-01-01',to).profit;return {rows,assets,liabilities,equity,retained,difference:assets-liabilities-equity-retained};}
    function cashflow(s,from,to){need(B.validDay(from)&&B.validDay(to)&&from<=to,'فترة تدفق غير صحيحة');const ids=new Set(s.ledger.accounts.filter(x=>['cash','bank'].includes(x.cashKind)).map(x=>x.id)),flows={operating:0n,investing:0n,financing:0n,internal:0n};let opening=0n,closing=0n;const rows=[];
      for(const j of s.ledger.journals)if(j.date<=to){const value=sum(j.lines.filter(x=>ids.has(x.accountId)),z=>big(z.debit)-big(z.credit));closing+=value;if(j.date<from||j.flow==='opening')opening+=value;else{flows[j.flow]+=value;if(value)rows.push({id:j.id,number:j.number,date:j.date,memo:j.memo,flow:j.flow,amount:display(value)});}}
      const net=flows.operating+flows.investing+flows.financing+flows.internal;return {opening:display(opening),closing:display(closing),net:display(net),difference:display(closing-opening-net),rows,...Object.fromEntries(Object.entries(flows).map(([k,v])=>[k,display(v)]))};
    }
    function aging(s,type,asOf){need(B.validDay(asOf)&&['customer','supplier'].includes(type),'تاريخ أعمار الديون غير صحيح');const documents=type==='customer'?[...s.invoices.map(d=>{const x=V.at(s,d,asOf);return {...x,kind:'invoice',partyId:x.customerId,date:day(x.createdAt)};}),...s.repairs.filter(x=>x.status==='delivered').map(x=>({...x,kind:'repair',partyId:x.customerId,date:day(x.deliveredAt)}))]:s.ledger.purchases.map(x=>({...x,kind:'purchase',partyId:x.supplierId}));const rows=[];
      // A reversed COD receipt leaves the current invoice payments. Recover its
      // historical effect from the original/reversal journals, by accounting
      // date, so a later reversal cannot rewrite an earlier aging report.
      const postedCod=new Map(),hasJournals=Array.isArray(s.ledger.journals);
      if(type==='customer'&&hasJournals){const invoiceByShipment=new Map((s.shipping?.shipments||[]).map(x=>[x.id,x.invoiceId]));for(const j of s.ledger.journals)if(j.date<=asOf&&['shippingCollect','shippingCollectReverse'].includes(j.sourceType)){const id=invoiceByShipment.get(j.sourceId);if(id)postedCod.set(id,(postedCod.get(id)||0n)+sum(j.lines.filter(z=>z.accountId==='ar'),z=>big(z.credit)-big(z.debit)));}}
      const paidAt=(doc)=>sum((doc.payments||[]).filter(p=>!p.settlementId&&(!hasJournals||p.method!=='cod')&&day(p.at)<=asOf),p=>p.amount)+sum(s.ledger.settlements.filter(x=>day(x.at)<=asOf&&(!x.reversedAt||day(x.reversedAt)>asOf)).flatMap(x=>x.allocations.filter(a=>a.id===doc.id)),a=>a.amount)+(doc.kind==='invoice'?(postedCod.get(doc.id)||0n):0n);
      for(const x of documents){if(x.date>asOf||x.voidAt&&day(x.voidAt)<=asOf)continue;const returns=s.ledger.returns.filter(r=>r.documentId===x.id&&r.date<=asOf),due=display(big(x.total)-paidAt(x)-sum(returns,r=>r.total)+sum(returns,r=>r.refund));if(due>0){const dueDate=x.dueDate||s.ledger.terms[x.id]||x.date,days=Math.floor((Date.parse(asOf+'T00:00:00Z')-Date.parse(dueDate+'T00:00:00Z'))/86400000);rows.push({id:x.id,number:x.number,partyId:x.partyId,name:contact(s,type,x.partyId).name,date:x.date,dueDate,days,due,bucket:days<=0?'current':days<=30?'1-30':days<=60?'31-60':days<=90?'61-90':'90+'});}}
      for(const x of s.ledger.openings.filter(x=>x.partyType===type&&x.date<=asOf)){const paid=sum(s.ledger.settlements.filter(z=>day(z.at)<=asOf&&(!z.reversedAt||day(z.reversedAt)>asOf)).flatMap(z=>z.allocations.filter(a=>a.id===x.id)),a=>a.amount),due=display(big(x.amount)-paid);if(due>0){const days=Math.floor((Date.parse(asOf+'T00:00:00Z')-Date.parse(x.dueDate+'T00:00:00Z'))/86400000);rows.push({id:x.id,number:'OPEN',partyId:x.partyId,name:contact(s,type,x.partyId).name,date:x.date,dueDate:x.dueDate,days,due,bucket:days<=0?'current':days<=30?'1-30':days<=60?'31-60':days<=90?'61-90':'90+'});}}
      return {rows:rows.sort((a,b)=>b.days-a.days),total:display(sum(rows,x=>x.due)),buckets:Object.fromEntries(['current','1-30','31-60','61-90','90+'].map(k=>[k,display(sum(rows.filter(x=>x.bucket===k),x=>x.due))]))};
    }
    function operatingSummary(s,from,to){need(B.validDay(from)&&B.validDay(to)&&from<=to,'فترة غير صحيحة');const within=d=>d>=from&&d<=to;let sales=0n,receipts=0n,refunds=0n;for(const x of s.invoices){const original=(s.ledger.invoiceAmendments||[]).find(r=>r.invoiceId===x.id)?.before||x;if(within(day(x.createdAt)))sales+=big(original.subtotal-original.discount);if(x.status==='cancelled'&&within(day(x.voidAt)))sales-=big(x.subtotal-x.discount);}for(const r of s.ledger.invoiceAmendments||[])if(within(day(r.at)))sales+=big(r.after.subtotal-r.after.discount)-big(r.before.subtotal-r.before.discount);
      for(const x of [...s.invoices,...s.repairs]){for(const p of x.payments)if(!p.settlementId&&p.method!=='cod'&&within(day(p.at)))receipts+=big(p.amount);if(x.status==='cancelled'&&within(day(x.voidAt)))refunds+=big(x.refund||0);}
      for(const x of s.ledger.returns.filter(x=>x.type==='sale'&&within(x.date))){sales-=big(x.net);refunds+=big(x.refund);}
      for(const x of s.ledger.settlements.filter(x=>x.partyType==='customer')){if(within(day(x.at)))receipts+=big(x.cashAmount??x.amount);if(x.reversedAt&&within(day(x.reversedAt)))refunds+=big(x.cashAmount??x.amount);}
      return {sales:display(sales),receipts:display(receipts),refunds:display(refunds)};
    }
    function project(source,role){const s=B.project(source,financial(role)?'admin':'staff');if(!financial(role)){const l=s.ledger;s.ledger={version:1,redacted:true,warehouses:clone(l.warehouses),bins:clone(l.bins),accounts:l.accounts.filter(x=>x.cashKind).map(x=>({id:x.id,name:x.name,code:x.code,active:x.active,cashKind:x.cashKind,paymentChannel:x.paymentChannel||''})),openings:clone(l.openings.filter(x=>x.partyType==='customer')),settlements:clone(l.settlements.filter(x=>x.partyType==='customer')),terms:clone(l.terms),orders:clone(l.orders.filter(x=>x.kind==='sale')),invoiceAmendments:V.publicRows(source),taxRateBp:l.taxRateBp,invoiceWarehouses:clone(l.invoiceWarehouses),returns:l.returns.filter(x=>x.type==='sale').map(x=>({...x,items:x.items.map(z=>({...z,cost:0,stockCost:0}))}))};}return s;}
    function fiscalDraft(s,id){const x=find(s.invoices,id),issuer=x.taxIssuer||s.ledger.issuer,profile=x.taxCustomer||s.ledger.profiles.find(p=>p.partyType==='customer'&&p.partyId===x.customerId),missing=[];for(const [k,label] of [['taxId','التسجيل الضريبي'],['activityCode','كود النشاط'],['branchCode','الفرع'],['address','العنوان الضريبي']])if(!issuer[k])missing.push(label);if(!profile?.taxId)missing.push('تسجيل العميل للفاتورة بين المنشآت');if(!profile?.address)missing.push('عنوان العميل');missing.push('ترميز الأصناف والوحدات ونوع الضريبة والتحقق بمخطط المنظومة','شهادة التوقيع الإلكتروني وبيانات النظام المسجل','اختبار الربط واعتماد استجابة مصلحة الضرائب');return {format:'techdesk-tax-preparation-v1',status:'unsigned-not-submitted',officialSubmission:false,issuer,customer:profile||null,invoice:clone(x),missingRequirements:missing,officialDocumentation:'https://sdk.invoicing.eta.gov.eg/'};}
    function apply(source,name,p,now=new Date().toISOString(),newId=BUID,actor={id:'local',name:'مراجعة محلية',role:'admin'}){
      need(allow(actor.role,name,p),'هذه العملية غير متاحة لصلاحيتك');
      if(source.ledger?.redacted){need(!custom.includes(name),'المراجعة المحاسبية تحتاج صلاحية محاسب');return B.apply(source,name,p,now,newId);}
      const before=initialize(clone(source)),ctx={now,id:newId,actor};if(name==='invoice'&&p.id)V.guard(before,p,ctx);let s,result;
      if(custom.includes(name)){s=clone(before);result=command(s,name,p,ctx);}
      else{
        if(name==='voidInvoice')need(!before.ledger.returns.some(r=>r.type==='sale'&&r.documentId===p.id),'الفاتورة بها مرتجعات؛ استخدم مرتجعًا لباقي الأصناف');
        const out=B.apply(before,name,p,now,newId);s=out.data;result=out.result;after(s,before,name,p,result,ctx);
      }
      B.validate(s);validate(s);return {data:s,result};
    }
    const E={...B,roles,financial,allow,empty:()=>initialize(B.empty()),migrate:source=>{const s=B.migrate(source);initialize(s);validate(s);return s;},validate:s=>{B.validate(s);return validate(s);},apply,project,
      accounting:{accountAdministration:{usage:Admin.usage,plan:Admin.plan,controlled:Admin.controlled,definition:Admin.definition},invoiceVersion:V.version,invoiceAt:V.at,attachedInvoiceSummary,day,operatingSummary,balance:(s,id,to)=>display(balance(s,id,to)),accountLedger,trialBalance,income,profitLoss,position,cashflow,aging,obligations,paymentPlan,returnPlan,docDue,fiscalDraft,custom}};
    const Enterprise=typeof module==='object'&&module.exports?require('./enterprise.js'):globalThis.TechDeskEnterprise;
    const Shipping=typeof module==='object'&&module.exports?require('./shipping.js'):globalThis.TechDeskShipping;
    const base=Shipping?Shipping.extend(E,{post,line,reconcileValuation}):E;
    const combined=Enterprise?Enterprise.extend(base,{post,line,reconcileValuation}):base;
    return Shipping?Shipping.finish(combined):combined;
  }
  return {extend,roles,financial};
});
