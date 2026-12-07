'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
const M=require('../app/model.js'),R=require('../app/accounting-review.js'),A=M.accounting,legacy=require('./fixtures/calculation-legacy-v519.json');
function book(count=3){
 let state=M.empty(),serial=0,now='2026-11-10T09:00:00Z';
 const f={get state(){return state;},at(value){now=value;},run(name,p){const out=M.apply(state,name,p,now,()=> 'audit-math-'+(++serial),{id:'admin',name:'مدير الاختبار',role:'admin'});state=out.data;return out.result;}};
 f.customer=f.run('customer',{name:'عميل الحسابات',phone:'01012345678',note:''});f.supplier=f.run('supplier',{name:'مورد الحسابات'});f.products=[];
 for(let i=0;i<count;i++)f.products.push(f.run('product',{sku:'AUDIT-'+i,name:'بند '+i,category:'أجهزة',price:100,cost:0,stock:10,low:0}));
 f.sale=p=>f.run('invoice',{customerId:f.customer,lines:f.products.map((productId,i)=>({productId,qty:1,price:i===f.products.length-1?0:1})),discount:1,amount:0,method:'cash',note:'',...p});
 f.purchase=p=>f.run('purchaseInvoice',{supplierId:f.supplier,lines:f.products.map((productId,i)=>({productId,qty:1,cost:i===f.products.length-1?0:1})),discount:1,taxRateBp:0,amount:0,date:'2026-11-10',dueDate:'2026-11-20',note:'',...p});
 return f;
}
test('A free invoice item receives no discount/tax residual and returning it refunds nothing',()=>{
 const f=book(),invoice=f.sale({amount:2,taxRateBp:10000}),before=JSON.stringify(f.state),p={id:invoice,items:[{productId:f.products[2],qty:1}]};
 const preview=A.returnPlan(f.state,'sale',p);assert.equal(preview.net,0);assert.equal(preview.tax,0);assert.equal(preview.refund,0);assert.equal(JSON.stringify(f.state),before);
 f.run('salesReturn',{...p,note:'إعادة البند المجاني',accountId:'cash'});assert.equal(f.state.invoices[0].creditTotal,0);assert.equal(A.balance(f.state,'cash'),2);assert.equal(R.review(f.state).ok,true);
});
test('A one-cent discount cannot make the last returned item more expensive than its original price',()=>{
 const f=book(8),invoice=f.sale({lines:f.products.map(productId=>({productId,qty:1,price:100})),discount:1});
 const last=A.returnPlan(f.state,'sale',{id:invoice,items:[{productId:f.products[7],qty:1}]});assert.ok(last.net<=100,'last item gross is 100 cents, allocation was '+last.net);
 let credited=0;for(const productId of [...f.products].reverse()){const plan=A.returnPlan(f.state,'sale',{id:invoice,items:[{productId,qty:1}]});assert.ok(plan.net>=99&&plan.net<=100);credited+=plan.net;f.run('salesReturn',{id:invoice,items:[{productId,qty:1}],note:'إرجاع متتابع'});}
 assert.equal(credited,799);assert.equal(M.due(f.state.invoices[0]),0);assert.equal(R.review(f.state).ok,true);
});
test('Discounted purchases do not put inventory value or VAT on a free item',()=>{
 for(const taxRecoverable of [true,false]){const f=book();f.purchase({taxRateBp:10000,taxRecoverable,amount:2});assert.equal(f.state.products[2].cost,0);const invoice=f.state.ledger.purchases[0],free=A.returnPlan(f.state,'purchase',{id:invoice.id,items:[{productId:f.products[2],qty:1}]});assert.equal(free.total,0);assert.equal(free.refund,0);assert.equal(A.balance(f.state,'ap'),0);assert.equal(R.review(f.state).ok,true);}
});
test('Successive multi-line/unit returns preserve every net/VAT cent and refund only actual excess',()=>{
 for(const kind of ['sale','purchase'])for(const rate of [0,1,1400,10000])for(const fullyDiscounted of [false,true]){
  const f=book(),prices=[101,203,0],quantities=[3,2,1],subtotal=709,discount=fullyDiscounted?subtotal:7,net=subtotal-discount,tax=Number((BigInt(net)*BigInt(rate)+5000n)/10000n),total=net+tax;
  const sourceLines=f.products.map((productId,i)=>({productId,qty:quantities[i],[kind==='sale'?'price':'cost']:prices[i]}));
  const id=kind==='sale'?f.sale({lines:sourceLines,discount,taxRateBp:rate,amount:total}):f.purchase({lines:sourceLines,discount,taxRateBp:rate,taxRecoverable:false,amount:total});
  let netSum=0,taxSum=0,refundSum=0;
  for(const i of [2,0,1,0,1,0]){const p={id,items:[{productId:f.products[i],qty:1}]},plan=A.returnPlan(f.state,kind,p);if(i===2)assert.equal(plan.total,0);netSum+=plan.net;taxSum+=plan.tax;refundSum+=plan.refund;f.run(kind==='sale'?'salesReturn':'purchaseReturn',{...p,note:'اختبار حفظ الكسور',accountId:'cash'});}
  assert.equal(netSum,net);assert.equal(taxSum,tax);assert.equal(refundSum,total);assert.equal(kind==='sale'?M.due(f.state.invoices[0]):A.docDue(f.state.ledger.purchases[0]),0);assert.equal(R.review(f.state).ok,true);
 }
});
test('Existing recorded returns and their journals survive upgrade unchanged and keep their recorded allocation',()=>{
 const before=JSON.stringify(legacy.data),state=M.migrate(legacy.data);assert.equal(JSON.stringify(legacy.data),before);assert.deepEqual(state,legacy.data);assert.equal(state.ledger.returns[0].net,1);assert.equal(state.ledger.returns[0].refund,1);
 const p={id:legacy.ids.sale,items:[{productId:legacy.ids.products[0],qty:1}]};assert.equal(A.returnPlan(state,'sale',p).total,0);const out=M.apply(state,'salesReturn',{...p,note:'استكمال المرتجع القديم'},'2026-11-11T09:00:00Z',undefined,{id:'admin',name:'مدير',role:'admin'});assert.deepEqual(out.data.ledger.journals.slice(0,state.ledger.journals.length),state.ledger.journals);M.validate(out.data);
});
test('A legacy invoice without previous returns adopts corrected allocation at its first new return',()=>{
 const f=book(),id=f.sale({amount:1}),state=structuredClone(f.state);delete state.invoices[0].allocationVersion;M.validate(state);
 const out=M.apply(state,'salesReturn',{id,items:[{productId:f.products[2],qty:1}],note:'أول مرتجع'},'2026-11-11T09:00:00Z',undefined,{id:'admin',name:'مدير',role:'admin'});assert.equal(out.data.ledger.returns[0].total,0);assert.equal(out.data.invoices[0].allocationVersion,2);assert.equal(M.migrate(out.data).invoices[0].allocationVersion,2);
});
test('Zero-value quantity returns still prevent later invoice amendments',()=>{
 const f=book(),id=f.sale({lines:f.products.map((productId,i)=>({productId,qty:1,price:i===2?0:100})),discount:0});f.run('salesReturn',{id,items:[{productId:f.products[2],qty:1}],note:'إعادة مجاني'});assert.equal(f.state.invoices[0].creditTotal,0);
 const before=JSON.stringify(f.state);assert.throws(()=>f.run('invoice',{id,customerId:f.customer,lines:f.state.invoices[0].lines,discount:1,taxRateBp:0,amount:0,method:'cash',note:'',expectedVersion:0,amendmentReason:'تعديل بعد مرتجع مجاني'}),/مرتجعات/);assert.equal(JSON.stringify(f.state),before);
});
test('A future COD reversal cannot rewrite the historical customer debt at the collection date',()=>{
 const f=book(1),id=f.sale({lines:[{productId:f.products[0],qty:1,price:10000}],discount:0});const carrier=f.run('carrierSave',{name:'ناقل',phone:'',note:''}),ship=f.run('shipmentSave',{invoiceId:id,carrierId:carrier,mode:'cod',recipient:'عميل',phone:'01012345678',city:'طنطا',address:'عنوان',packages:1});f.run('shipmentDispatch',{id:ship});f.at('2026-11-11T09:00:00Z');f.run('shipmentCollect',{id:ship});assert.equal(A.aging(f.state,'customer','2026-11-11').total,0);
 f.at('2026-11-12T09:00:00Z');f.run('shipmentCollectionReverse',{id:ship,note:'تصحيح التحصيل'});assert.equal(A.aging(f.state,'customer','2026-11-11').total,0);assert.equal(A.aging(f.state,'customer','2026-11-12').total,10000);assert.equal(A.balance(f.state,'ar','2026-11-11'),0);assert.equal(A.balance(f.state,'ar','2026-11-12'),10000);
 f.at('2026-11-13T09:00:00Z');f.run('shipmentCollect',{id:ship});f.at('2026-11-14T09:00:00Z');f.run('shipmentCollectionReverse',{id:ship,note:'تصحيح ثانٍ'});for(const [date,due] of [['2026-11-10',10000],['2026-11-11',0],['2026-11-12',10000],['2026-11-13',0],['2026-11-14',10000]])assert.equal(A.aging(f.state,'customer',date).total,due,date);assert.equal(R.review(f.state).ok,true);
});
test('An explicit zero price from percentage rounding saves as a priced product',()=>{
 const f=book(1);f.run('priceList',{items:[{id:f.products[0],price:0}]});assert.equal(f.state.products[0].price,0);assert.equal(f.state.products[0].priceSet,true);M.validate(f.state);
});
test('A zero-value return prevents dispatching or creating a shipment for the original invoice',()=>{
 const f=book(),id=f.sale({lines:f.products.map((productId,i)=>({productId,qty:1,price:i===2?0:100})),discount:0}),carrier=f.run('carrierSave',{name:'ناقل',phone:'',note:''}),payload={invoiceId:id,carrierId:carrier,mode:'cod',recipient:'عميل',phone:'01012345678',city:'طنطا',address:'عنوان',packages:1},ship=f.run('shipmentSave',payload);
 f.run('salesReturn',{id,items:[{productId:f.products[2],qty:1}],note:'إعادة مجاني'});const before=JSON.stringify(f.state);assert.throws(()=>f.run('shipmentDispatch',{id:ship}),/مرتجعات/);assert.throws(()=>f.run('shipmentSave',payload),/مرتجعات/);assert.equal(JSON.stringify(f.state),before);
});
test('Historical COD balances use Cairo accounting dates when collection and reversal cross UTC midnight',()=>{
 const f=book(1),id=f.sale({lines:[{productId:f.products[0],qty:1,price:10000}],discount:0}),carrier=f.run('carrierSave',{name:'ناقل',phone:'',note:''}),ship=f.run('shipmentSave',{invoiceId:id,carrierId:carrier,mode:'cod',recipient:'عميل',phone:'01012345678',city:'طنطا',address:'عنوان',packages:1});f.run('shipmentDispatch',{id:ship});
 f.at('2026-11-10T22:30:00Z');f.run('shipmentCollect',{id:ship});f.at('2026-11-11T22:30:00Z');f.run('shipmentCollectionReverse',{id:ship,note:'عكس في اليوم التالي بالقاهرة'});
 for(const[date,due]of [['2026-11-10',10000],['2026-11-11',0],['2026-11-12',10000]]){assert.equal(A.aging(f.state,'customer',date).total,due);assert.equal(A.balance(f.state,'ar',date),due);}
});
