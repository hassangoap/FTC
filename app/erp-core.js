(function(root,factory){if(typeof module==='object'&&module.exports)module.exports=factory();else root.TechDeskOperations=factory();})(typeof globalThis!=='undefined'?globalThis:this,function(){
  'use strict';
  const MAX=1000000000000,commands=['erpRequestOrder','erpPurchaseNeeds','erpOrderEdit'],roles=['admin','accountant','sales','staff'];
  const clone=x=>JSON.parse(JSON.stringify(x)),need=(ok,message)=>{if(!ok)throw Error(message);};
  const integer=(v,label,min=0,max=MAX)=>{need(Number.isSafeInteger(v)&&v>=min&&v<=max,'راجع '+label);return v;};
  const text=(v,label,max=500)=>{need(typeof v==='string'&&v.length<=max,'راجع '+label);return v.trim();};
  const get=(rows,id,label='السجل')=>{const x=rows.find(x=>x.id===id);need(x,label+' غير موجود');return x;};
  const uid=()=>globalThis.crypto?.randomUUID?globalThis.crypto.randomUUID():require('node:crypto').randomUUID();
  function extend(B){
    function ensure(s){
      if(s.erpVersion===undefined&&s.erp===undefined){s.erpVersion=1;s.erp={version:1,plans:[],requestLinks:[],procurements:[]};}
      need(s.erpVersion===1&&s.erp?.version===1,'سجل ERP مفقود أو غير مدعوم؛ استعد نسخة كاملة.');return s;
    }
    const plan=(s,id)=>s.erp.plans.find(x=>x.orderId===id)||{orderId:id,warehouseId:'main',version:0};
    function warehouse(s,id='main'){const w=get(s.ledger.warehouses,id,'المخزن');need(w.active,'المخزن غير نشط');return w.id;}
    function totals(order){
      const gross=order.lines.reduce((n,z)=>n+BigInt(z.qty)*BigInt(z.price),0n);need(gross<=BigInt(MAX),'إجمالي الأمر يتجاوز الحد المدعوم');
      const discount=integer(order.discount||0,'الخصم',0,Number(gross)),rate=integer(order.taxRateBp||0,'نسبة الضريبة',0,10000),net=gross-BigInt(discount),tax=(net*BigInt(rate)+5000n)/10000n;
      need(net+tax<=BigInt(MAX),'إجمالي الأمر يتجاوز الحد المدعوم');return {gross:Number(gross),discount,tax:Number(tax),total:Number(net+tax)};
    }
    function fields(s,p,kind){
      need(Array.isArray(p.lines)&&p.lines.length>0&&p.lines.length<=100,'أضف من صنف إلى ١٠٠ صنف');const seen=new Set();
      const lines=p.lines.map(z=>{const x=get(s.products,z.productId,'الصنف');need(!x.archived&&!seen.has(x.id),'صنف مؤرشف أو مكرر');seen.add(x.id);return {productId:x.id,name:x.name,sku:x.sku,qty:integer(z.qty,'الكمية',1,1000000),price:integer(z.price,kind==='sale'?'سعر البيع':'تكلفة الوحدة')};});
      const values={lines,discount:integer(p.discount||0,'الخصم'),taxRateBp:integer(p.taxRateBp||0,'الضريبة',0,10000),note:text(p.note||'','ملاحظة الأمر'),expectedDate:text(p.expectedDate||'','موعد التنفيذ',10),costCenterId:text(p.costCenterId||'','مركز التكلفة',100)};
      need(!values.expectedDate||B.validDay(values.expectedDate),'موعد التنفيذ غير صحيح');if(values.costCenterId)need(s.enterprise.costCenters.some(c=>c.id===values.costCenterId&&c.active),'مركز التكلفة غير نشط');totals(values);return values;
    }
    function needs(s,warehouseId='main'){
      warehouse(s,warehouseId);const rows=new Map();
      function row(id){if(!rows.has(id)){const p=get(s.products,id,'الصنف');rows.set(id,{productId:id,sku:p.sku,name:p.name,unit:p.unit,archived:p.archived===true,stock:s.ledger.bins.find(b=>b.warehouseId===warehouseId&&b.productId===id)?.stock||0,demand:0,incoming:0,planned:0,shortage:0,orderIds:[],purchaseOrderIds:[]});}return rows.get(id);}
      for(const o of s.ledger.orders)if(o.kind==='sale'&&o.status==='approved'&&plan(s,o.id).warehouseId===warehouseId)for(const z of o.lines){const r=row(z.productId);r.demand+=z.qty;r.orderIds.push(o.id);}
      for(const o of s.ledger.orders)if(o.kind==='purchase'&&['draft','approved'].includes(o.status)&&plan(s,o.id).warehouseId===warehouseId)for(const z of o.lines){const r=row(z.productId);r[o.status==='approved'?'incoming':'planned']+=z.qty;r.purchaseOrderIds.push(o.id);}
      for(const r of rows.values()){r.shortage=Math.max(0,r.demand-r.stock-r.incoming-r.planned);r.availableAfterDemand=r.stock-r.demand;}
      return [...rows.values()].filter(r=>r.demand>0).sort((a,b)=>b.shortage-a.shortage||a.name.localeCompare(b.name,'ar'));
    }
    function stage(s,o){if(o.status==='cancelled')return 'cancelled';if(o.status==='draft')return 'draft';if(o.status==='approved')return o.kind==='purchase'?'supply':'fulfillment';if(o.status==='delivered')return 'billing';if(o.status==='converted'){const d=(o.kind==='sale'?s.invoices:s.ledger.purchases).find(d=>d.id===o.documentId);if(d?.status==='cancelled')return 'reversed';return d&&(o.kind==='sale'?B.due(d):B.accounting.docDue(d))>0?'collection':'complete';}return 'draft';}
    function trace(s,orderId){
      const order=get(s.ledger.orders,orderId,'الأمر'),request=s.erp.requestLinks.filter(x=>x.orderId===orderId).map(x=>get(s.customerOrders.orders,x.requestId,'طلب العميل'));
      const purchases=order.kind==='sale'?s.erp.procurements.filter(x=>x.sourceOrderIds.includes(order.id)).map(x=>get(s.ledger.orders,x.purchaseOrderId,'أمر الشراء')):[];
      const sales=order.kind==='purchase'?s.erp.procurements.filter(x=>x.purchaseOrderId===order.id).flatMap(x=>x.sourceOrderIds).map(id=>get(s.ledger.orders,id,'أمر البيع')):[];
      const delivery=s.enterprise.deliveries.find(x=>x.orderId===order.id),document=(order.kind==='sale'?s.invoices:s.ledger.purchases).find(d=>d.id===order.documentId);
      const related=new Set([order.id,delivery?.id,document?.id].filter(Boolean)),approvals=(s.enterprise.approvalRequests||[]).filter(r=>r.status==='pending'&&[r.payload?.id,r.payload?.orderId,r.payload?.documentId].some(id=>related.has(id)));
      const shipments=order.kind==='sale'&&document?(s.shipping?.shipments||[]).filter(x=>x.invoiceId===document.id):[];
      return {order,plan:plan(s,order.id),stage:stage(s,order),requests:request,purchases,sales,delivery,document,shipments,approvals,due:document?(order.kind==='sale'?B.due(document):B.accounting.docDue(document)):0};
    }
    function allow(role,name,p={}){if(commands.includes(name))return name==='erpPurchaseNeeds'?B.financial(role):roles.includes(role)&&(name!=='erpOrderEdit'||p.kind!=='purchase'||B.financial(role));return B.allow(role,name,p);}
    function remember(s,id,warehouseId,ctx){let x=s.erp.plans.find(x=>x.orderId===id);if(!x){x={orderId:id,version:0};s.erp.plans.push(x);}Object.assign(x,{warehouseId,version:x.version+1,updatedAt:ctx.now,updatedBy:ctx.actor.id,updatedByName:ctx.actor.name});return x;}
    function guard(s,name,p,actor){
      if(name==='tradeOrder')fields(s,p,p.kind);
      if(['orderApprove','orderConvert','deliveryIssue'].includes(name)){
        const o=get(s.ledger.orders,name==='deliveryIssue'?p.orderId:p.id,'الأمر');totals(o);const managed=s.erp.plans.find(x=>x.orderId===o.id);
        if(managed&&name!=='orderApprove'){need((p.warehouseId||managed.warehouseId)===managed.warehouseId,'مخزن التنفيذ مختلف عن المخزن المحدد للأمر؛ عدل المخزن في المسودة قبل الاعتماد.');p={...p,warehouseId:managed.warehouseId};}
      }
      if(name==='customerOrderSave'&&p.id){const links=s.erp.requestLinks.filter(x=>x.requestId===p.id),r=get(s.customerOrders.orders,p.id),active=links.find(x=>get(s.ledger.orders,x.orderId).status!=='cancelled');if(active&&p.invoiceId)need(get(s.ledger.orders,active.orderId).documentId===p.invoiceId,'الطلب مرتبط بدورة أمر بيع؛ اربط فاتورة الأمر نفسها بعد إصدارها.');if(links.length)need(p.customerId===r.customerId,'الطلب مرتبط بأمر بيع؛ لا يمكن تغيير عميله.');if(links.some(x=>get(s.ledger.orders,x.orderId).status!=='cancelled'))need((p.productId||'')===r.productId&&(p.quantity??1)===r.quantity,'الطلب مرتبط بأمر بيع؛ عدل الصنف والكمية من مسودة الأمر أو ألغِ الأمر أولًا.');}
      if(name==='customerOrderStatus'&&p.status==='cancelled')need(!s.erp.requestLinks.some(x=>x.requestId===p.id&&get(s.ledger.orders,x.orderId).status!=='cancelled'),'ألغِ أمر البيع المرتبط أولًا قبل إلغاء طلب العميل.');
      if(name==='approvalDecision'&&p.decision==='approve'){const r=get(s.enterprise.approvalRequests,p.id);const payload=guard(s,r.command,r.payload,actor);need(JSON.stringify(payload)===JSON.stringify(r.payload),'طلب الموافقة يحتاج إعادة إنشائه بعد تحديد مخزن التنفيذ.');}
      return p;
    }
    function apply(source,name,p={},now=new Date().toISOString(),newId=uid,actor={id:'local',name:'مراجعة محلية',role:'admin'}){
      need(allow(actor.role,name,p),'هذه العملية غير متاحة لصلاحيتك');const before=ensure(clone(source)),ctx={now,id:newId,actor};let out;
      if(!commands.includes(name)){p=guard(before,name,p,actor);out=B.apply(before,name,p,now,newId,actor);}
      else{
        need(!before.ledger.redacted,'التنفيذ يحتاج بيانات الجهاز الكاملة');validate(before);need(B.validStamp(now)&&actor.id&&actor.name,'بيانات منفذ العملية غير صحيحة');
        if(name==='erpRequestOrder'){
          const r=get(before.customerOrders.orders,p.requestId,'طلب العميل');need(p.orderVersion===r.version,'تغير طلب العميل؛ افتح أحدث نسخة وراجعها.');need(!B.customerOrdersApi.terminal(r.status)&&!r.invoiceId,'طلب العميل منتهٍ أو مرتبط بفاتورة.');
          need(!before.erp.requestLinks.some(x=>x.requestId===r.id&&get(before.ledger.orders,x.orderId).status!=='cancelled'),'طلب العميل مرتبط بأمر بيع بالفعل.');need(r.productId,'حدد صنفًا مسجلًا في طلب العميل أولًا.');
          const values=fields(before,{...p,lines:[{productId:r.productId,qty:r.quantity,price:p.price}],expectedDate:p.expectedDate===undefined?r.expectedDate:p.expectedDate},'sale'),warehouseId=warehouse(before,p.warehouseId||'main');
          out=B.apply(before,'tradeOrder',{...values,kind:'sale',partyId:r.customerId},now,newId,actor);remember(out.data,out.result,warehouseId,ctx);out.data.erp.requestLinks.push({id:newId(),requestId:r.id,requestVersion:r.version,orderId:out.result,at:now,actorId:actor.id,actorName:actor.name});
        }else if(name==='erpPurchaseNeeds'){
          const warehouseId=warehouse(before,p.warehouseId||'main'),demand=needs(before,warehouseId),seen=new Set();need(Array.isArray(p.items)&&p.items.length>0&&p.items.length<=100,'اختر من صنف إلى ١٠٠ صنف للتوريد');
          const items=p.items.map(z=>{const r=demand.find(x=>x.productId===z.productId);need(r&&!r.archived&&!seen.has(z.productId),'صنف مكرر أو غير مطلوب للتوريد');seen.add(z.productId);const qty=integer(z.qty,'كمية التوريد',1,1000000);need(qty<=r.shortage,'تغير الاحتياج أو يوجد أمر توريد يغطيه؛ أعد حساب النواقص.');return {productId:z.productId,qty,price:integer(z.cost,'تكلفة الشراء')};});
          const values=fields(before,{...p,lines:items,discount:0},'purchase');out=B.apply(before,'tradeOrder',{...values,kind:'purchase',partyId:p.supplierId},now,newId,actor);remember(out.data,out.result,warehouseId,ctx);
          const sourceOrderIds=[...new Set(demand.filter(r=>seen.has(r.productId)).flatMap(r=>r.orderIds))];out.data.erp.procurements.push({id:newId(),purchaseOrderId:out.result,warehouseId,sourceOrderIds,items:items.map(z=>({productId:z.productId,qty:z.qty})),at:now,actorId:actor.id,actorName:actor.name});
        }else{
          const o=get(before.ledger.orders,p.id,'الأمر'),meta=plan(before,o.id);need(o.kind==='sale'||B.financial(actor.role),'تعديل أمر الشراء للمحاسب أو المدير');need(o.status==='draft','التعديل متاح للمسودة فقط؛ الأمر المعتمد يحتفظ ببياناته.');need(p.planVersion===meta.version,'تغيرت مسودة الأمر؛ افتح أحدث نسخة وراجعها.');need(!o.quoteId,'الأمر من عرض سعر؛ ألغِ الأمر لتصحيح العرض ثم أنشئ أمرًا جديدًا.');
          need(!before.erp.procurements.some(x=>x.purchaseOrderId===o.id),'هذا الأمر من احتياج مرتبط؛ ألغِ المسودة وأعد حساب النواقص لتغيير أصنافها.');const values=fields(before,p,o.kind),warehouseId=warehouse(before,p.warehouseId||'main');Object.assign(o,values);remember(before,o.id,warehouseId,ctx);out={data:before,result:o.id};
        }
      }
      const oldIds=new Set(before.ledger.orders.map(x=>x.id)),managedIds=new Set(out.data.erp.plans.map(x=>x.orderId));for(const o of out.data.ledger.orders)if(!oldIds.has(o.id)&&!managedIds.has(o.id))remember(out.data,o.id,p.warehouseId||'main',ctx);
      validate(out.data);return out;
    }
    function validate(s){
      B.validate(s);ensure(s);const x=s.erp;for(const k of ['plans','requestLinks','procurements'])need(Array.isArray(x[k])&&x[k].length<=100000,'سجل ERP غير سليم: '+k);
      const planIds=new Set(),linkIds=new Set(),linkedOrders=new Set(),activeRequests=new Set(),poIds=new Set();
      for(const p of x.plans){need(!planIds.has(p.orderId),'خطة أمر مكررة');planIds.add(p.orderId);get(s.ledger.orders,p.orderId,'الأمر');need(s.ledger.warehouses.some(w=>w.id===p.warehouseId),'مخزن خطة الأمر مفقود');integer(p.version,'نسخة خطة الأمر',1,1000000);need(B.validStamp(p.updatedAt),'تاريخ خطة الأمر غير صحيح');need(text(p.updatedBy,'منفذ الخطة',100)&&text(p.updatedByName,'اسم منفذ الخطة',120),'منفذ الخطة مفقود');}
      for(const r of x.requestLinks){need(!linkIds.has(r.id)&&!linkedOrders.has(r.orderId)&&text(r.id,'معرف الربط',100),'ربط ERP مكرر');linkIds.add(r.id);linkedOrders.add(r.orderId);const request=get(s.customerOrders.orders,r.requestId,'طلب العميل'),o=get(s.ledger.orders,r.orderId,'أمر البيع');need(o.kind==='sale'&&o.partyId===request.customerId,'ربط الطلب لا يطابق عميل أمر البيع');integer(r.requestVersion,'نسخة طلب المصدر',1,request.version);need(B.validStamp(r.at)&&text(r.actorId,'منفذ الربط',100)&&text(r.actorName,'اسم منفذ الربط',120),'تاريخ أو منفذ الربط غير صحيح');if(o.status!=='cancelled'){need(!activeRequests.has(r.requestId),'طلب العميل مرتبط بأكثر من أمر نشط');activeRequests.add(r.requestId);}}
      if(!s.ledger.redacted)for(const r of x.procurements){const po=get(s.ledger.orders,r.purchaseOrderId,'أمر الشراء');need(po.kind==='purchase'&&!poIds.has(po.id),'أمر توريد مكرر أو غير صحيح');poIds.add(po.id);need(plan(s,po.id).warehouseId===r.warehouseId,'مخزن أمر التوريد لا يطابق احتياجه');need(Array.isArray(r.sourceOrderIds)&&r.sourceOrderIds.length>0&&new Set(r.sourceOrderIds).size===r.sourceOrderIds.length,'مصادر احتياج غير صحيحة');for(const id of r.sourceOrderIds)need(get(s.ledger.orders,id,'أمر مصدر الاحتياج').kind==='sale','مصدر الاحتياج ليس أمر بيع');need(Array.isArray(r.items)&&r.items.length===po.lines.length&&new Set(r.items.map(z=>z.productId)).size===r.items.length,'أصناف التوريد لا تطابق أمر الشراء');for(const z of r.items){integer(z.qty,'الاحتياج',1,1000000);need(po.lines.some(l=>l.productId===z.productId&&l.qty===z.qty),'كمية التوريد لا تطابق أمر الشراء');need(r.sourceOrderIds.some(id=>get(s.ledger.orders,id).lines.some(l=>l.productId===z.productId)),'صنف التوريد لا يطابق مصدر احتياجه');}need(B.validStamp(r.at)&&text(r.id,'معرف التوريد',100)&&text(r.actorId,'منفذ التوريد',100)&&text(r.actorName,'اسم منفذ التوريد',120),'تاريخ أو منفذ التوريد غير صحيح');}
      else need(x.procurements.length===0,'تفاصيل الشراء غير متاحة لهذه الصلاحية');return true;
    }
    function project(source,role){const s=ensure(B.project(source,role));if(!B.financial(role)){const ids=new Set(s.ledger.orders.map(x=>x.id)),pick=(x,keys)=>Object.fromEntries(keys.map(k=>[k,x[k]]));s.erp={version:1,plans:s.erp.plans.filter(x=>ids.has(x.orderId)).map(x=>pick(x,['orderId','warehouseId','version','updatedAt','updatedBy','updatedByName'])),requestLinks:s.erp.requestLinks.map(x=>pick(x,['id','requestId','requestVersion','orderId','at','actorId','actorName'])),procurements:[]};}return s;}
    return {...B,empty:()=>ensure(B.empty()),migrate:source=>{const s=ensure(B.migrate(source));validate(s);return s;},allow,apply,validate,project,operations:{needs,trace,stage,plan,totals,commands}};
  }
  return {extend};
});
