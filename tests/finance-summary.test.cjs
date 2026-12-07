'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
const M=require('../app/model.js'),F=require('../app/finance-summary.js');
function fixture(){
 let state=M.empty(),serial=0,now='2026-11-03T09:00:00Z';
 const f={get state(){return state;},day(d){now=d+'T09:00:00Z';},run(command,payload){const r=M.apply(state,command,payload,now,()=> 'fin-summary-'+(++serial),{id:'admin',name:'مدير الاختبار',role:'admin'});state=r.data;return r.result;},summary(from='2026-11-01',to='2026-11-30'){return F.build(state,from,to,'admin');}};
 f.customer=f.run('customer',{name:'عميل مالي',phone:'01012345678',note:''});
 f.supplier=f.run('supplier',{name:'مورد مالي',phone:'01112345678'});
 f.product=f.run('product',{name:'حاسوب',sku:'000173',category:'أجهزة',cost:3000,price:10000,stock:40,low:1});
 f.sale=(extra={})=>f.run('invoice',{customerId:f.customer,lines:[{productId:f.product,qty:1,price:10000}],discount:0,amount:0,method:'cash',note:'',dueDate:'2026-11-04',...extra});
 return f;
}
test('Summary agrees with posted ledgers; collection changes debt and money without adding profit',()=>{
 const f=fixture();f.sale();f.run('expense',{title:'تشغيل',category:'أخرى',amount:1200,note:''});
 const before=f.summary();assert.equal(before.profit.revenue,10000);assert.equal(before.profit.costOfGoodsSold,3000);assert.equal(before.profit.otherExpenses,1200);assert.equal(before.profit.netProfit,5800);assert.equal(before.customers.total,10000);assert.equal(before.funds.available,-1200);
 f.day('2026-11-10');f.run('partyPayment',{partyType:'customer',partyId:f.customer,accountId:'bank',amount:4000});
 const saved=JSON.stringify(f.state),after=f.summary();assert.equal(after.profit.netProfit,5800);assert.equal(after.customers.total,6000);assert.equal(after.funds.bank,4000);assert.equal(after.funds.available,2800);assert.ok(after.checks.every(c=>c.difference===0));assert.equal(JSON.stringify(f.state),saved);M.validate(f.state);
});
test('Historical balances exclude later receipts, returns and expenses; income uses the selected period',()=>{
 const f=fixture(),invoice=f.sale();f.day('2026-11-12');f.run('invoicePayment',{id:invoice,amount:4000,method:'cash'});
 f.day('2026-11-15');f.run('salesReturn',{id:invoice,items:[{productId:f.product,qty:1}],accountId:'cash',note:'إرجاع'});
 const historical=f.summary('2026-11-01','2026-11-05'),current=f.summary();assert.equal(historical.customers.total,10000);assert.equal(historical.customers.overdue,10000);assert.equal(historical.funds.available,0);assert.equal(historical.profit.netProfit,7000);assert.equal(current.customers.total,0);assert.equal(current.profit.netProfit,0);assert.equal(current.funds.available,0);assert.ok(historical.checks.every(c=>c.difference===0));
});
test('Cash, banks, wallets and card clearing stay distinct; internal transfers do not create income',()=>{
 const f=fixture();f.run('moneyOpening',{accountId:'cash',date:'2026-11-03',amount:12345,note:'رصيد'});f.sale({amount:10000,method:'instapay',paymentReference:'IP-1'});f.sale({amount:10000,method:'vodafone',paymentReference:'VF-1'});f.sale({amount:10000,method:'card'});
 let r=f.summary();assert.deepEqual(r.funds,{cash:12345,bank:10000,wallet:10000,clearing:10000,available:32345});assert.equal(r.flow.closing,32345);
 f.run('moneyTransfer',{fromAccount:'bank',toAccount:'cash',amount:2500,note:'سحب نقدي'});const next=f.summary();assert.equal(next.funds.available,32345);assert.equal(next.flow.net,r.flow.net);assert.equal(next.profit.netProfit,r.profit.netProfit);
 f.run('moneyTransfer',{fromAccount:'card',toAccount:'bank',amount:10000,note:'تسوية بطاقات'});r=f.summary();assert.equal(r.funds.available,42345);assert.equal(r.funds.clearing,0);assert.equal(r.flow.closing,42345);assert.ok(r.checks.every(c=>c.difference===0));
});
test('Same-name customers remain separate; due today and future debt are not overdue',()=>{
 const f=fixture(),second=f.run('customer',{name:'عميل مالي',phone:'01099999999',note:''});
 f.run('partyOpening',{partyType:'customer',partyId:f.customer,date:'2026-11-03',dueDate:'2026-11-04',amount:1001,note:'رصيد'});
 f.run('partyOpening',{partyType:'customer',partyId:f.customer,date:'2026-11-03',dueDate:'2026-11-10',amount:1002,note:'رصيد'});
 f.run('partyOpening',{partyType:'customer',partyId:second,date:'2026-11-03',dueDate:'2026-11-11',amount:1003,note:'رصيد'});
 f.run('partyOpening',{partyType:'supplier',partyId:f.supplier,date:'2026-11-03',dueDate:'2026-11-10',amount:2001,note:'رصيد'});
 const r=f.summary('2026-11-01','2026-11-10');assert.equal(r.customers.total,3006);assert.equal(r.customers.overdue,1001);assert.equal(r.customers.parties.length,2);assert.equal(r.customers.parties[0].id,f.customer);assert.equal(r.customers.parties[0].total,2003);assert.equal(r.customers.parties[0].documents,2);assert.equal(r.suppliers.total,2001);assert.equal(r.suppliers.overdue,0);
});
test('Pending cheque amounts have current scope and never join cash or settle debt',()=>{
 const f=fixture();f.sale();const c=f.run('cheque',{partyType:'customer',partyId:f.customer,accountId:'bank',number:'000123',dueDate:'2026-11-10',amount:3000});
 let r=f.summary('2026-11-01','2026-11-01');assert.equal(r.cheques.count,1);assert.equal(r.cheques.incoming,3000);assert.equal(r.funds.available,0);assert.ok(!r.rows.some(row=>/شيك/.test(row[0])));
 f.run('chequeUpdate',{id:c,status:'cleared',note:'تحصيل'});r=f.summary();assert.equal(r.cheques.count,0);assert.equal(r.funds.bank,3000);assert.equal(r.customers.total,7000);
});
test('Inactive accounts with balances remain visible, and all export values use exact integer cents',()=>{
 const f=fixture(),account=f.run('accountSave',{code:'001900',name:'بنك قديم',parent:'assets',cashKind:'bank'});
 f.run('moneyOpening',{accountId:account,date:'2026-11-03',amount:1001,note:'رصيد'});
 const state=structuredClone(f.state);state.ledger.accounts.find(a=>a.id===account).active=false;
 const r=F.build(state,'2026-11-01','2026-11-30','admin');assert.equal(r.accounts.find(a=>a.id===account).balance,1001);assert.equal(r.funds.bank,1001);assert.ok(r.rows.slice(1).every(row=>Number.isSafeInteger(row[1])&&row.length===3));assert.equal(r.rows.find(row=>row[0]==='أرصدة البنوك')[1],1001);
});
test('Financial summary refuses operational roles, projected ledgers, invalid dates and reversed periods',()=>{
 const f=fixture();for(const role of ['cashier','sales','staff','unknown'])assert.throws(()=>F.build(f.state,'2026-11-01','2026-11-30',role),/للمحاسب أو المدير/);
 assert.throws(()=>F.build(M.project(f.state,'cashier'),'2026-11-01','2026-11-30','admin'),/للمحاسب أو المدير/);
 assert.throws(()=>f.summary('2026-11-31','2026-12-01'),/فترة/);assert.throws(()=>f.summary('2026-11-30','2026-11-01'),/فترة/);
 assert.deepEqual(F.build(f.state,'2026-11-01','2026-11-30','accountant'),f.summary());
});
test('Date presets use the supplied Cairo accounting day across month, year, leap and DST boundaries',()=>{
 assert.deepEqual(F.range('2026-01-01','last-month'),{from:'2025-12-01',to:'2025-12-31'});assert.deepEqual(F.range('2024-03-01','last-month'),{from:'2024-02-01',to:'2024-02-29'});
 assert.deepEqual(F.range('2026-01-02','week'),{from:'2025-12-27',to:'2026-01-02'});assert.deepEqual(F.range('2026-10-30','week'),{from:'2026-10-24',to:'2026-10-30'});
 assert.deepEqual(F.range('2026-11-18','month'),{from:'2026-11-01',to:'2026-11-18'});assert.deepEqual(F.range('2026-11-18','year'),{from:'2026-01-01',to:'2026-11-18'});assert.deepEqual(F.range('2026-11-18','all'),{from:'0001-01-01',to:'2026-11-18'});assert.deepEqual(F.range('2026-11-18','today'),{from:'2026-11-18',to:'2026-11-18'});
 assert.throws(()=>F.range('2026-11-31','month'));assert.throws(()=>F.range('2026-11-18','bad'));
});
