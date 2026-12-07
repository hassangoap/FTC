'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
const M=require('../app/model.js'),A=M.accounting;
function fixture(){
 let s=M.empty(),serial=0,now='2026-10-20T09:00:00Z';const actor={id:'link-admin',name:'مدير اختبار الربط',role:'admin'};
 const f={get s(){return s;},actor,c(command,payload,role='admin'){const out=M.apply(s,command,payload,now,()=> 'link-'+(++serial),{...actor,role});s=out.data;return out.result;},day(value){now=value+'T09:00:00Z';},ok(){M.validate(s);},reject(command,payload,pattern,role='admin'){const original=JSON.stringify(s);assert.throws(()=>f.c(command,payload,role),pattern);assert.equal(JSON.stringify(s),original);}};
 f.pid=f.c('product',{sku:'LINK-PC',name:'حاسوب الربط',category:'أجهزة',price:10000,cost:5000,stock:20,low:1});f.cid=f.c('customer',{name:'عميل الربط',phone:'',note:''});f.sid=f.c('supplier',{name:'مورد الربط'});
 f.sale=(extra={})=>f.c('invoice',{customerId:f.cid,lines:[{productId:f.pid,qty:1,price:10000}],discount:0,amount:0,method:'cash',note:'',...extra});
 return f;
}
test('Withholding reduces debt by gross settlement while operating receipts count actual money only',()=>{
 const f=fixture();f.sale();f.c('taxWithholding',{partyType:'customer',partyId:f.cid,accountId:'bank',amount:10000,base:10000,rateBp:100,reference:'WHT-01'});f.ok();
 assert.equal(M.due(f.s.invoices[0]),0);assert.equal(A.balance(f.s,'bank'),9900);assert.equal(A.balance(f.s,'withholdingReceivable'),100);
 assert.equal(A.operatingSummary(f.s,'2026-10-20','2026-10-20').receipts,9900);
 assert.deepEqual(A.operatingSummary(M.project(f.s,'cashier'),'2026-10-20','2026-10-20'),A.operatingSummary(f.s,'2026-10-20','2026-10-20'));
});
test('Purchase return without a warehouse explicitly chosen uses the source purchase warehouse',()=>{
 const f=fixture(),branch=f.c('warehouse',{name:'مخزن الفرع'}),id=f.c('purchaseInvoice',{supplierId:f.sid,date:'2026-10-20',dueDate:'2026-11-20',warehouseId:branch,lines:[{productId:f.pid,qty:5,cost:5000}],discount:0,taxRateBp:0,amount:0,note:''});
 f.c('purchaseReturn',{id,items:[{productId:f.pid,qty:2}],note:'إرجاع من نفس مخزن الفاتورة'});f.ok();assert.equal(f.s.ledger.returns[0].warehouseId,branch);assert.equal(f.s.ledger.bins.find(x=>x.warehouseId===branch).stock,3);assert.equal(f.s.ledger.bins.find(x=>x.warehouseId==='main').stock,20);
});
module.exports={fixture};
const R=require('../app/accounting-review.js');
test('A read-only allocation preview matches posting and can target a later invoice without paying older debt',()=>{
 const f=fixture(),old=f.sale({dueDate:'2026-10-21'}),later=f.sale({dueDate:'2026-11-21'}),before=JSON.stringify(f.s),p={partyType:'customer',partyId:f.cid,accountId:'bank',amount:4000,documentId:later,reference:'BANK-889',note:'تحصيل الفاتورة المحددة'};
 const preview=A.paymentPlan(f.s,p);assert.equal(JSON.stringify(f.s),before);assert.deepEqual(preview.allocations.map(a=>[a.id,a.amount,a.after]),[[later,4000,6000]]);
 const id=f.c('partyPayment',p),pay=f.s.ledger.settlements.find(x=>x.id===id);assert.equal(M.due(f.s.invoices.find(x=>x.id===old)),10000);assert.equal(M.due(f.s.invoices.find(x=>x.id===later)),6000);assert.equal(pay.documentId,later);assert.equal(pay.reference,'BANK-889');assert.equal(A.balance(f.s,'bank'),4000);f.ok();
});
test('Default allocation still follows oldest due debt, previews exact split and labels card clearing consistently',()=>{
 const f=fixture(),first=f.sale({dueDate:'2026-10-21'}),next=f.sale({dueDate:'2026-11-21'}),p={partyType:'customer',partyId:f.cid,accountId:'card',amount:12000};
 const plan=A.paymentPlan(M.project(f.s,'cashier'),p);assert.deepEqual(plan.allocations.map(x=>[x.id,x.amount]),[[first,10000],[next,2000]]);const id=f.c('partyPayment',p,'cashier'),pay=f.s.ledger.settlements.find(x=>x.id===id);assert.deepEqual(pay.allocations.map(x=>[x.id,x.amount]),plan.allocations.map(x=>[x.id,x.amount]));assert.ok(f.s.invoices.every(x=>x.payments.every(p=>p.method==='card')));f.ok();
});
test('Targeted payment rejects foreign, paid, stale, oversized and closed-period requests atomically',()=>{
 const f=fixture(),id=f.sale(),other=f.c('customer',{name:'عميل آخر',phone:'',note:''});
 const p={partyType:'customer',partyId:f.cid,accountId:'cash',amount:1000,documentId:id};f.reject('partyPayment',{...p,partyId:other},/المستند/);f.reject('partyPayment',{...p,documentId:'missing'},/المستند/);f.reject('partyPayment',{...p,amount:10001},/أكبر/);f.reject('partyPayment',{...p,reference:'x'.repeat(121)},/مرجع/);
 f.c('partyPayment',{...p,amount:10000});f.reject('partyPayment',p,/المستند/);const second=f.sale();f.c('ledgerClose',{date:'2026-10-20',reason:'إقفال الاختبار'});f.reject('partyPayment',{...p,documentId:second},/مقفلة/);f.ok();
});
test('Supplier invoice targeting and source cost center survive approval and fresh revalidation',()=>{
 const f=fixture(),center=f.c('costCenterSave',{code:'SALE',name:'الفرع',kind:'branch'}),id=f.sale({costCenterId:center});
 f.c('approvalRuleSave',{name:'موافقة التحصيل',category:'payments',threshold:100,approverRole:'admin'});const queued=f.c('partyPayment',{partyType:'customer',partyId:f.cid,documentId:id,accountId:'bank',amount:2000});assert.ok(queued.startsWith('approval:'));assert.equal(M.due(f.s.invoices[0]),10000);
 const out=M.apply(f.s,'approvalDecision',{id:queued.slice(9),decision:'approve',reason:'مراجعة'},'2026-10-20T10:00:00Z',undefined,{id:'second-admin',name:'معتمد',role:'admin'});const pay=out.data.ledger.settlements.at(-1),journal=out.data.ledger.journals.find(j=>j.id===pay.journalId);assert.equal(pay.documentId,id);assert.ok(journal.lines.every(z=>z.costCenterId===center));M.validate(out.data);
 const supplier=f.c('purchaseInvoice',{supplierId:f.sid,date:'2026-10-20',dueDate:'2026-11-20',warehouseId:'main',lines:[{productId:f.pid,qty:1,cost:5000}],amount:0});f.reject('partyPayment',{partyType:'supplier',partyId:f.sid,documentId:id,accountId:'bank',amount:1000},/المستند/);assert.equal(A.paymentPlan(f.s,{partyType:'supplier',partyId:f.sid,documentId:supplier,accountId:'bank',amount:1000}).allocations[0].id,supplier);
});
test('Connection review reconciles real balances, is read-only and rejects role-redacted data',()=>{
 const f=fixture();const inv=f.sale();f.c('partyPayment',{partyType:'customer',partyId:f.cid,accountId:'cash',amount:3000});const before=JSON.stringify(f.s),report=R.review(f.s);assert.equal(report.ok,true,JSON.stringify(report.checks.filter(x=>x.status!=='ok')));assert.ok(report.checks.length>=13);assert.equal(JSON.stringify(f.s),before);
 const graph=R.trace(f.s,'invoice',inv);assert.ok(graph.journals.some(j=>j.sourceType==='invoice'));assert.ok(graph.journals.some(j=>j.sourceType==='partyPayment'));assert.equal(graph.movements[0].kind,'sale');graph.journals[0].memo='تغيير نسخة العرض';assert.equal(JSON.stringify(f.s),before);
 for(const role of ['cashier','sales','staff'])assert.throws(()=>R.review(M.project(f.s,role)),/صلاحية/);
 const bad=structuredClone(f.s);bad.ledger.bins[0].stock++;const failed=R.review(bad);assert.equal(failed.ok,false);assert.equal(failed.checks.find(x=>x.key==='warehouses').status,'error');assert.ok(failed.checks.find(x=>x.key==='validation').details);
});
test('Document trace follows partial returns, consolidated receipts, bank ledgers and a later bounced cheque',()=>{
 const f=fixture(),one=f.sale(),two=f.sale();const sid=f.c('partyPayment',{partyType:'customer',partyId:f.cid,accountId:'bank',amount:12000});f.c('salesReturn',{id:one,items:[{productId:f.pid,qty:1}],accountId:'bank',note:'مرتجع بعد السداد'});const cheque=f.c('cheque',{partyType:'customer',partyId:f.cid,accountId:'bank',number:'TRACE-01',amount:2000,dueDate:'2026-10-20'});f.c('chequeUpdate',{id:cheque,status:'cleared'});f.day('2026-10-21');f.c('chequeUpdate',{id:cheque,status:'bounced',note:'ارتداد'});f.ok();
 const graph=R.trace(f.s,'invoice',one);assert.ok(graph.related.some(r=>r.kind==='return'));assert.ok(graph.journals.find(j=>j.sourceType==='partyPayment').shared);assert.ok(graph.movements.some(m=>m.kind==='salesReturn'));const settlement=R.trace(f.s,'settlement',sid);assert.deepEqual(settlement.related.filter(x=>x.kind==='invoice').map(x=>x.id),[one,two]);assert.ok(R.trace(f.s,'invoice',two).journals.some(j=>j.sourceType==='chequeBounce'));assert.equal(R.review(f.s).ok,true);
});
test('Restore rejects a settlement redirected to a different cash account even when all control totals balance',()=>{
 const f=fixture();f.sale();const id=f.c('partyPayment',{partyType:'customer',partyId:f.cid,accountId:'cash',amount:3000}),bad=structuredClone(f.s),pay=bad.ledger.settlements.find(x=>x.id===id),j=bad.ledger.journals.find(j=>j.id===pay.journalId);j.lines.find(z=>z.accountId==='cash').accountId='bank';assert.equal(R.review(bad).checks.find(x=>x.key==='settlements').status,'error');assert.throws(()=>M.migrate(bad),/النقدية|السداد|التسوية/);
});
test('Review and journal sources cover fixed assets, depreciation, loans, payroll and pending stock deliveries',()=>{
 const f=fixture(),asset=f.c('assetSave',{code:'AS-CHECK',name:'أصل المراجعة',category:'equipment',acquisitionDate:'2026-01-01',inServiceDate:'2026-01-01',date:'2026-01-01',cost:120000,residual:0,lifeMonths:12,method:'straight',funding:'cash',accountId:'cash',schedule:'manual'});f.c('depreciationRun',{throughMonth:'2026-09'});
 const emp=f.c('employeeSave',{code:'EMP-CHECK',name:'موظف المراجعة',startDate:'2026-01-01',basic:100000,allowance:0,variable:0,hourRate:0});const loan=f.c('employeeLoan',{employeeId:emp,date:'2026-09-01',amount:10000,installment:1000,firstMonth:'2026-09',accountId:'cash'});const payroll=f.c('payrollAccrue',{month:'2026-09',date:'2026-09-30'});f.c('payrollPay',{id:payroll,amount:10000,date:'2026-10-20',accountId:'bank'});f.c('employeeLoanRepay',{id:loan,amount:1000,date:'2026-10-20',accountId:'cash'});
 const order=f.c('tradeOrder',{kind:'sale',partyId:f.cid,lines:[{productId:f.pid,qty:2,price:10000}],discount:0,taxRateBp:0,note:''});f.c('orderApprove',{id:order});f.c('deliveryIssue',{orderId:order,warehouseId:'main',date:'2026-10-20',recipient:'مستلم'});f.ok();
 const report=R.review(f.s);assert.equal(report.ok,true,JSON.stringify(report.checks.filter(x=>x.status!=='ok')));assert.equal(R.trace(f.s,'asset',asset).journals.length,10);assert.equal(R.trace(f.s,'payroll',payroll).journals.length,2);assert.ok(f.s.ledger.journals.every(j=>R.journalSource(f.s,j)));
 const delivery=f.s.enterprise.deliveries[0].id,invoice=f.c('deliveryInvoice',{id:delivery,amount:0,dueDate:'2026-11-20',method:'cash'});const graph=R.trace(f.s,'invoice',invoice);assert.ok(graph.movements.some(m=>m.kind==='delivery'&&m.refId===delivery));assert.equal(graph.movements.reduce((n,m)=>n+m.delta,0),-2);assert.equal(R.review(f.s).ok,true);
});
test('A full withholding certificate records zero cash receipt and still reconciles its gross debt settlement',()=>{
 const f=fixture();f.sale();f.c('taxWithholding',{partyType:'customer',partyId:f.cid,accountId:'bank',amount:10000,base:10000,rateBp:10000,reference:'WHT-ALL'});f.ok();assert.equal(A.balance(f.s,'bank'),0);assert.equal(A.operatingSummary(f.s,'2026-10-20','2026-10-20').receipts,0);assert.equal(R.review(f.s).ok,true);
});
test('Connection review keeps exact aggregate cents beyond the Number safe-integer limit',()=>{
 const f=fixture();f.c('journalPost',{date:'2026-10-20',memo:'رصيد كبير',flow:'financing',lines:[{accountId:'cash',debit:1000000000000,credit:0},{accountId:'capital',debit:0,credit:1000000000000}]});const s=structuredClone(f.s),base=s.ledger.journals.at(-1),first=s.ledger.nextJournal;
 for(let i=0;i<10000;i++)s.ledger.journals.push({...structuredClone(base),id:'large-journal-'+i,number:'JE-'+String(first+i).padStart(6,'0'),sourceId:'large-source-'+i,sourceKey:'manual:large-source-'+i});s.ledger.nextJournal=first+10000;
 const report=R.review(s),check=report.checks.find(c=>c.key==='journals');assert.equal(report.ok,true);assert.equal(check.actual,(10001n*1000000000000n+100000n).toString());assert.equal(check.difference,'0');
});
