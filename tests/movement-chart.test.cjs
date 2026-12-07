'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
const M=require('../app/model.js'),C=require('../app/movement-chart.js'),A=M.accounting,SP=require('../app/spreadsheet.js');
function book(){
 let state=M.empty(),serial=0,now='2026-11-10T09:00:00Z';
 const f={get state(){return state;},at(value){now=value.includes('T')?value:value+'T09:00:00Z';},run(cmd,p){const out=M.apply(state,cmd,p,now,()=> 'chart-test-'+(++serial),{id:'admin',name:'مدير',role:'admin'});state=out.data;return out.result;},chart(from='2026-11-10',to='2026-11-16',role='admin'){return C.build(state,role,from,to);}};
 f.customer=f.run('customer',{name:'عميل <اختبار>',phone:'01012345678',note:''});f.supplier=f.run('supplier',{name:'مورد <اختبار>'});
 f.product=f.run('product',{name:'صنف الرسم',sku:'0000199',category:'أجهزة',cost:300,price:1000,stock:50,low:1});
 f.sale=(extra={})=>f.run('invoice',{customerId:f.customer,lines:[{productId:f.product,qty:2,price:1000}],discount:1,taxRateBp:1400,amount:0,method:'cash',note:'',...extra});
 f.purchase=(extra={})=>f.run('purchaseInvoice',{supplierId:f.supplier,lines:[{productId:f.product,qty:2,cost:200}],discount:1,taxRateBp:1400,amount:0,date:now.slice(0,10),dueDate:'2026-11-20',note:'',...extra});
 return f;
}
test('Chart sales match authoritative net operating sales across later cancellation and partial returns',()=>{
 const f=book(),first=f.sale(),second=f.sale();f.at('2026-11-11');f.run('salesReturn',{id:first,items:[{productId:f.product,qty:1}],note:'مرتجع'});f.at('2026-11-12');f.run('voidInvoice',{id:second,reason:'إلغاء'});
 const before=JSON.stringify(f.state),data=f.chart();for(const row of data.rows)assert.equal(row.sales,A.operatingSummary(f.state,row.date,row.date).sales,row.date);
 assert.equal(data.rows[0].sales,3998);assert.ok(data.rows[1].sales<0);assert.equal(data.rows[2].sales,-1999);assert.equal(data.summary.sales,A.operatingSummary(f.state,data.from,data.to).sales);assert.equal(JSON.stringify(f.state),before);
});
test('Amendment revenue enters the amendment day; source-day historical sales stay unchanged',()=>{
 const f=book(),id=f.sale();f.at('2026-11-11');f.run('invoice',{id,customerId:f.customer,lines:[{productId:f.product,qty:2,price:1500}],discount:1,taxRateBp:1400,amount:0,method:'cash',note:'',expectedVersion:0,amendmentReason:'تعديل القيمة'});
 const data=f.chart();assert.equal(data.rows[0].sales,1999);assert.equal(data.rows[1].sales,1000);assert.equal(data.summary.sales,2999);for(const row of data.rows)assert.equal(row.sales,A.operatingSummary(f.state,row.date,row.date).sales);
});
test('Purchase invoices and returns use net before VAT, with no duplicate stock-movement purchases',()=>{
 const f=book(),id=f.purchase({taxRecoverable:false});f.at('2026-11-11');f.run('purchaseReturn',{id,items:[{productId:f.product,qty:1}],note:'إرجاع'});const data=f.chart();assert.equal(data.rows[0].purchases,399);assert.equal(data.rows[1].purchases,-199);assert.equal(data.summary.purchases,200);
 f.at('2026-11-12');f.run('purchase',{productId:f.product,qty:2,cost:333,supplier:'مورد يدوي',note:''});const next=f.chart();assert.equal(next.rows[2].purchases,666);assert.equal(next.summary.purchases,866);
});
test('Backdated supplier invoices belong to their document date and are not repeated on the receipt timestamp',()=>{
 const f=book();f.purchase({date:'2026-11-01'});const data=f.chart();assert.equal(data.summary.purchases,0);assert.equal(data.opening.payables,455);assert.equal(data.rows[0].payables,455);assert.equal(C.build(f.state,'admin','2026-11-01','2026-11-10').rows[0].purchases,399);
});
test('Customer and supplier debt are daily closing balances, including prior opening debt and later payments',()=>{
 const f=book();f.run('partyOpening',{partyType:'customer',partyId:f.customer,date:'2026-11-01',dueDate:'2026-11-02',amount:50000,note:'سابق'});f.run('partyOpening',{partyType:'supplier',partyId:f.supplier,date:'2026-11-01',dueDate:'2026-11-02',amount:30000,note:'سابق'});f.sale();f.purchase();
 f.at('2026-11-11');f.run('partyPayment',{partyType:'customer',partyId:f.customer,accountId:'cash',amount:10000});f.run('partyPayment',{partyType:'supplier',partyId:f.supplier,accountId:'cash',amount:5000});
 const data=f.chart();assert.equal(data.opening.receivables,50000);assert.equal(data.opening.payables,30000);
 for(const row of data.rows){assert.equal(row.receivables,A.balance(f.state,'ar',row.date));assert.equal(row.payables,-A.balance(f.state,'ap',row.date));assert.equal(row.receivables,A.aging(f.state,'customer',row.date).total);assert.equal(row.payables,A.aging(f.state,'supplier',row.date).total);}
 assert.equal(data.summary.receivables,42279);assert.equal(data.summary.payables,25455);assert.notEqual(data.summary.receivables,data.rows.reduce((n,r)=>n+r.receivables,0));
});
test('COD collection and its later reversal preserve each historical day without double counting',()=>{
 const f=book(),invoice=f.sale({discount:0,taxRateBp:0}),carrier=f.run('carrierSave',{name:'ناقل',phone:'',note:''}),ship=f.run('shipmentSave',{invoiceId:invoice,carrierId:carrier,mode:'cod',recipient:'عميل',phone:'01012345678',city:'طنطا',address:'عنوان',packages:1});f.run('shipmentDispatch',{id:ship});f.at('2026-11-11');f.run('shipmentCollect',{id:ship});f.at('2026-11-12');f.run('shipmentCollectionReverse',{id:ship,note:'تصحيح'});
 const data=f.chart();assert.deepEqual(data.rows.slice(0,3).map(r=>r.receivables),[2000,0,2000]);assert.equal(data.summary.sales,2000);
});
test('Unposted orders and quotes add no sales, purchases or debtor/creditor balances',()=>{
 const f=book();f.run('tradeOrder',{kind:'sale',partyId:f.customer,lines:[{productId:f.product,qty:2,price:1000}],discount:0,taxRateBp:1400,note:''});f.run('tradeOrder',{kind:'purchase',partyId:f.supplier,lines:[{productId:f.product,qty:2,price:1000}],discount:0,taxRateBp:1400,note:''});assert.deepEqual(f.chart().summary,{sales:0,purchases:0,receivables:0,payables:0});
});
test('Cairo accounting day determines each timestamped sale and standalone purchase',()=>{
 const f=book();f.at('2026-11-10T22:30:00Z');f.sale({discount:0,taxRateBp:0});f.run('purchase',{productId:f.product,qty:1,cost:123,supplier:'',note:''});const data=f.chart();assert.equal(data.rows[0].sales,0);assert.equal(data.rows[1].sales,2000);assert.equal(data.rows[1].purchases,123);
 assert.deepEqual(C.range('2026-01-02',7),{from:'2025-12-27',to:'2026-01-02'});assert.equal(C.range('2026-10-30',7).from,'2026-10-24');
});
test('All operating roles get sales only even with unprojected financial state',()=>{
 const f=book();f.sale();f.purchase();for(const role of ['staff','sales','cashier'])for(const source of [f.state,M.project(f.state,role)]){const data=C.build(source,role,'2026-11-10','2026-11-16');assert.deepEqual(data.series.map(d=>d.key),['sales']);assert.deepEqual(Object.keys(data.summary),['sales']);assert.ok(data.rows.every(r=>Object.keys(r).join(',')==='date,sales'));assert.ok(!JSON.stringify(data).includes('purchases'));assert.throws(()=>C.csv(data,['sales']),/للمحاسب/);}
 const source=structuredClone(f.state);Object.defineProperty(source.ledger,'purchases',{get(){throw Error('private purchase read');}});Object.defineProperty(source.ledger,'journals',{get(){throw Error('private ledger read');}});assert.equal(C.build(source,'staff','2026-11-10','2026-11-16').summary.sales,1999);
});
test('Invalid roles, financial projections, periods and hidden series are rejected without changing source',()=>{
 const f=book(),before=JSON.stringify(f.state);assert.throws(()=>f.chart('2026-11-10','2026-11-16','unknown'));assert.throws(()=>C.build(M.project(f.state,'staff'),'admin','2026-11-10','2026-11-16'));for(const[a,z]of [['2026-11-31','2026-12-01'],['2026-11-16','2026-11-10'],['2026-01-01','2026-11-16']])assert.throws(()=>f.chart(a,z));assert.throws(()=>C.range('2026-11-19',365));const data=f.chart();assert.throws(()=>C.plot(data,[]));assert.throws(()=>C.plot(data,['payroll']));assert.throws(()=>C.plot(data,['sales'],'bad'));assert.throws(()=>C.plot(data,['sales'],'line','2026-11-01'));assert.equal(JSON.stringify(f.state),before);
});
test('Mixed, line and bar plots render true zero/negative values, accessible days and no invalid coordinates',()=>{
 const f=book(),id=f.sale({discount:0,taxRateBp:0});f.at('2026-11-11');f.run('voidInvoice',{id,reason:'إلغاء'});const data=f.chart();for(const mode of ['mixed','line','bar']){const svg=C.plot(data,data.series.map(d=>d.key),mode,'2026-11-11');assert.ok(!/NaN|Infinity|undefined/.test(svg));assert.equal((svg.match(/data-action="mc-day"/g)||[]).length,7);assert.match(svg,/-20.00 جنيه/);assert.match(svg,/class="movement-zero"/);assert.match(svg,/role="button"/);}
 const zero=C.plot(book().chart(),['sales']);assert.ok(!/NaN|Infinity/.test(zero));assert.equal((zero.match(/class="movement-hit"/g)||[]).length,7);
});
test('CSV preserves exact numeric strings and selected columns; flow summaries sum and debt summaries close',()=>{
 const f=book();f.run('partyOpening',{partyType:'customer',partyId:f.customer,date:'2026-11-01',dueDate:'2026-11-02',amount:50001,note:'سابق'});f.sale({discount:0,taxRateBp:0});const data=f.chart(),rows=SP.csv(C.csv(data,['sales','receivables']));assert.deepEqual(rows.at(-1),['إجمالي الحركة / الرصيد الختامي','20.00','520.01']);assert.equal(rows[3].length,3);assert.equal(rows.slice(4,-1).length,7);assert.ok(!rows[3].join().includes('المشتريات'));assert.equal(C.decimal(Number.MAX_SAFE_INTEGER),'90071992547409.91');assert.equal(C.decimal(-1),'-0.01');assert.ok(Object.isFrozen(data)&&Object.isFrozen(data.rows[0]));assert.throws(()=>{data.rows[0].sales=1;});
});
