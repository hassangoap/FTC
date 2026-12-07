(function(root,factory){
  if(typeof module==='object'&&module.exports)module.exports=factory();
  else root.TechDeskInvoiceAmendments=factory();
})(typeof globalThis!=='undefined'?globalThis:this,function(){
  'use strict';
  const copy=x=>JSON.parse(JSON.stringify(x)),need=(ok,message)=>{if(!ok)throw Error(message);};
  const total=(rows,fn)=>rows.reduce((n,row)=>n+BigInt(fn(row)),0n);
  function create(M,K){
    const day=K.day;
    function ensure(s){
      const l=s.ledger;if(l.redacted)return s;
      if(!Object.hasOwn(l,'invoiceAmendments')){
        need(!s.invoiceAmendmentVersion&&!l.journals.some(j=>j.sourceType==='invoiceAmendment')&&!s.movements.some(m=>m.kind==='invoiceAmendment'),'سجل تعديلات الفواتير مفقود من نسخة حديثة');
        l.invoiceAmendments=[];l.nextInvoiceAmendment=1;
      }
      need(!s.invoiceAmendmentVersion||s.invoiceAmendmentVersion===1,'إصدار تعديلات الفواتير غير مدعوم');
      s.invoiceAmendmentVersion=1;return s;
    }
    const version=(s,id)=>(s.ledger.invoiceAmendments||[]).filter(r=>r.invoiceId===id).length;
    function snapshot(s,d){
      const out={};for(const key of ['customerId','customerName','customerPhone','lines','subtotal','discount','taxRateBp','taxTotal','total','note'])out[key]=copy(d[key]??(['taxRateBp','taxTotal'].includes(key)?0:''));
      out.costCenterId=d.costCenterId||'';out.dueDate=s.ledger.terms[d.id]||day(d.createdAt);out.taxCustomer=copy(d.taxCustomer||{});return out;
    }
    function recognition(d){
      const center=d.costCenterId||'',cost=total(d.lines,z=>BigInt(z.qty)*BigInt(z.cost));
      return [K.line('ar',d.total,'customer',d.customerId),K.line('sales',-BigInt(d.subtotal-d.discount)),K.line('vatOut',-BigInt(d.taxTotal||0)),K.line('cogs',cost),K.line('inventory',-cost)].map(z=>({...z,costCenterId:center}));
    }
    function collapse(lines){
      const map=new Map();for(const z of lines){const key=JSON.stringify([z.accountId,z.partyType||'',z.partyId||'',z.costCenterId||'']);const item=map.get(key)||{row:z,value:0n};item.value+=BigInt(z.debit)-BigInt(z.credit);map.set(key,item);}
      return [...map.values()].filter(z=>z.value).map(z=>({...K.line(z.row.accountId,z.value,z.row.partyType||'',z.row.partyId||''),costCenterId:z.row.costCenterId||''}));
    }
    const delta=(before,after)=>collapse([...recognition(after),...recognition(before).map(z=>({...z,debit:z.credit,credit:z.debit}))]);
    const sameLines=(a,b)=>{
      const normalize=lines=>collapse(lines).map(z=>[z.accountId,z.partyType||'',z.partyId||'',z.costCenterId||'',z.debit,z.credit]).sort((x,y)=>JSON.stringify(x).localeCompare(JSON.stringify(y)));
      return JSON.stringify(normalize(a))===JSON.stringify(normalize(b));
    };
    function guard(s,p,ctx){
      const doc=s.invoices.find(d=>d.id===p.id);need(doc,'الفاتورة غير موجودة');
      need(doc.status==='active'&&!(doc.creditTotal||0)&&!s.ledger.returns.some(r=>r.type==='sale'&&r.documentId===doc.id),'الفاتورة ملغاة أو بها مرتجعات مسجلة');
      need(!doc.deliveryId&&!doc.quoteId&&!s.ledger.orders.some(o=>o.kind==='sale'&&o.status==='converted'&&o.documentId===doc.id),'الفاتورة مرتبطة بدورة تسليم أو عرض أو أمر بيع');
      need(!(s.shipping?.shipments||[]).some(sh=>sh.invoiceId===doc.id&&['draft','in_transit','delivered','returning'].includes(sh.status))&&!doc.payments.some(z=>z.method==='cod'),'راجع الشحنة والتحصيل المرتبط قبل تعديل الفاتورة');
      need(!s.ledger.closedThrough||day(doc.createdAt)>s.ledger.closedThrough,'الفترة المحاسبية للفاتورة مقفلة');
      need(day(ctx.now)>=day(doc.createdAt),'تاريخ التعديل يسبق الفاتورة');
      need(!p.warehouseId||p.warehouseId===(s.ledger.invoiceWarehouses[doc.id]||'main'),'مخزن الفاتورة محفوظ؛ استخدم التحويل المخزني للحركة الفعلية');
      if(p.invoiceVersion!==undefined)need(Number.isSafeInteger(p.invoiceVersion)&&p.invoiceVersion===version(s,doc.id),'تغيرت الفاتورة منذ المراجعة؛ افتح أحدث نسخة وراجع التعديل');
      if(p.amendmentReason!==undefined)need(typeof p.amendmentReason==='string'&&p.amendmentReason.trim().length<=500,'راجع سبب التعديل');
    }
    function record(s,before,doc,p,ctx){
      const previous=before.invoices.find(d=>d.id===doc.id),old=snapshot(before,previous),oldPayments=new Set(previous.payments.map(z=>z.id)),oldMoves=new Set(before.movements.map(z=>z.id));
      doc.costCenterId=p.costCenterId===undefined?previous.costCenterId||'':p.costCenterId;
      doc.taxCustomer=copy(s.ledger.profiles.find(z=>z.partyType==='customer'&&z.partyId===doc.customerId)||{});
      if(p.dueDate){need(M.validDay(p.dueDate),'تاريخ استحقاق غير صحيح');s.ledger.terms[doc.id]=p.dueDate;}
      const next=snapshot(s,doc),id=ctx.id(),at=ctx.now,sequence=s.ledger.nextInvoiceAmendment++;
      const journalId=K.post(s,'invoiceAmendment',doc.id,'invoice-amendment:'+id,day(at),'تعديل '+doc.number,delta(old,next),ctx);
      const added=doc.payments.filter(z=>!oldPayments.has(z.id));
      s.ledger.invoiceAmendments.push({id,sequence,invoiceId:doc.id,version:version(before,doc.id)+1,at,actorId:ctx.actor.id,actorName:ctx.actor.name,reason:(p.amendmentReason||'تعديل بيانات الفاتورة').trim(),before:old,after:next,journalId,movementIds:s.movements.filter(z=>!oldMoves.has(z.id)&&z.kind==='invoiceAmendment'&&z.refId===doc.id).map(z=>z.id),addedPaymentIds:added.map(z=>z.id),addedPaymentAmount:Number(total(added,z=>z.amount))});
      for(const pay of added)K.post(s,'invoicePayment',pay.id,'payment:'+pay.id,day(pay.at),'تحصيل إضافي '+doc.number,[K.line(K.moneyAccount(s,p),pay.amount),K.line('ar',-BigInt(pay.amount),'customer',doc.customerId)],{...ctx,costCenterId:doc.costCenterId});
    }
    function validateSnapshot(s,d){
      for(const key of ['subtotal','discount','taxRateBp','taxTotal','total'])need(Number.isSafeInteger(d[key])&&d[key]>=0,'قيمة نسخة الفاتورة غير صحيحة');
      need(d.taxRateBp<=10000&&d.discount<=d.subtotal&&Array.isArray(d.lines)&&d.lines.length>0&&d.lines.length<=100,'نسخة فاتورة غير صحيحة');
      const seen=new Set();for(const z of d.lines){need(s.products.some(p=>p.id===z.productId)&&!seen.has(z.productId),'صنف نسخة الفاتورة مفقود أو مكرر');seen.add(z.productId);for(const key of ['qty','price','cost','total'])need(Number.isSafeInteger(z[key])&&z[key]>=0,'بند نسخة الفاتورة غير صحيح');need(z.qty>0&&z.total===z.qty*z.price,'حساب بند نسخة الفاتورة غير صحيح');}
      need(total(d.lines,z=>z.total)===BigInt(d.subtotal)&&BigInt(d.taxTotal)===(BigInt(d.subtotal-d.discount)*BigInt(d.taxRateBp)+5000n)/10000n&&d.total===d.subtotal-d.discount+d.taxTotal,'إجمالي نسخة الفاتورة غير صحيح');
      need(typeof d.customerId==='string'&&(!d.customerId||s.customers.some(c=>c.id===d.customerId))&&typeof d.note==='string'&&typeof d.customerName==='string'&&typeof d.customerPhone==='string'&&M.validDay(d.dueDate),'طرف أو تاريخ نسخة الفاتورة غير صحيح');
    }
    function validate(s){
      if(s.ledger.redacted)return true;const l=s.ledger,rows=l.invoiceAmendments;
      need(s.invoiceAmendmentVersion===1&&Array.isArray(rows)&&rows.length<=100000&&l.nextInvoiceAmendment===rows.length+1,'سجل تعديلات الفواتير مفقود أو غير مكتمل');
      const ids=new Set(),groups=new Map(),usedMoves=new Set(),usedPays=new Set(),journals=new Map(l.journals.map(j=>[j.id,j])),moves=new Map(s.movements.map(m=>[m.id,m]));
      for(let i=0;i<rows.length;i++){
        const r=rows[i],doc=s.invoices.find(d=>d.id===r.invoiceId),previous=groups.get(r.invoiceId)||[];
        need(doc&&typeof r.id==='string'&&r.id.length>0&&!ids.has(r.id)&&r.sequence===i+1&&r.version===previous.length+1&&M.validStamp(r.at)&&day(r.at)>=day(doc.createdAt),'هوية أو تسلسل تعديل فاتورة غير صحيح');ids.add(r.id);
        need(typeof r.actorId==='string'&&r.actorId&&typeof r.actorName==='string'&&r.actorName&&typeof r.reason==='string'&&r.reason.trim().length>0&&r.reason.length<=500,'منفذ أو سبب التعديل مفقود');
        validateSnapshot(s,r.before);validateSnapshot(s,r.after);
        if(previous.length)need(JSON.stringify(previous.at(-1).after)===JSON.stringify(r.before)&&r.at>=previous.at(-1).at,'تسلسل نسخ الفاتورة غير متصل');
        else {const original=l.journals.find(j=>j.sourceKey==='invoice:'+doc.id),expected=collapse(recognition(r.before));need(expected.length?original&&sameLines(original.lines,expected):!original||sameLines(original.lines,[]),'القيد الأصلي لا يطابق أول نسخة محفوظة');const issued=s.movements.filter(m=>m.kind==='sale'&&m.refId===doc.id);need(issued.length===r.before.lines.length&&issued.every(m=>r.before.lines.some(z=>z.productId===m.productId&&m.delta===-z.qty&&m.unitCost===z.cost)),'حركة الإصدار الأصلية لا تطابق النسخة المحفوظة');}
        const expected=delta(r.before,r.after),j=journals.get(r.journalId);
        need(expected.length?j&&j.sourceType==='invoiceAmendment'&&j.sourceId===doc.id&&j.sourceKey==='invoice-amendment:'+r.id&&j.date===day(r.at)&&sameLines(j.lines,expected):!r.journalId,'قيد فرق الفاتورة لا يطابق النسخ المحفوظة');
        need(Array.isArray(r.movementIds)&&Array.isArray(r.addedPaymentIds)&&Number.isSafeInteger(r.addedPaymentAmount)&&r.addedPaymentAmount>=0,'مراجع تعديل الفاتورة غير صحيحة');
        const quantity=new Map();for(const z of r.before.lines)quantity.set(z.productId,(quantity.get(z.productId)||0)+z.qty);for(const z of r.after.lines)quantity.set(z.productId,(quantity.get(z.productId)||0)-z.qty);
        for(const id of r.movementIds){const m=moves.get(id);need(m&&!usedMoves.has(id)&&m.kind==='invoiceAmendment'&&m.refId===doc.id&&m.at===r.at,'حركة فرق الفاتورة مفقودة أو مكررة');usedMoves.add(id);quantity.set(m.productId,(quantity.get(m.productId)||0)-m.delta);}
        need([...quantity.values()].every(v=>v===0),'فرق كميات الفاتورة لا يطابق حركة المخزون');
        let paid=0n;for(const id of r.addedPaymentIds){const p=doc.payments.find(z=>z.id===id);need(p&&!usedPays.has(id)&&p.at===r.at&&!p.settlementId,'دفعة تعديل الفاتورة مفقودة أو مكررة');usedPays.add(id);paid+=BigInt(p.amount);}need(paid===BigInt(r.addedPaymentAmount),'تحصيل التعديل لا يطابق الدفعات');
        previous.push(r);groups.set(doc.id,previous);
      }
      for(const [id,history] of groups)need(JSON.stringify(history.at(-1).after)===JSON.stringify(snapshot(s,s.invoices.find(d=>d.id===id))),'الفاتورة الحالية لا تطابق آخر نسخة محفوظة');
      for(const j of l.journals)if(j.sourceType==='invoiceAmendment')need(rows.some(r=>r.journalId===j.id),'قيد تعديل بلا سجل');
      for(const m of s.movements)if(m.kind==='invoiceAmendment')need(usedMoves.has(m.id),'حركة تعديل بلا سجل');return true;
    }
    function at(s,doc,date){const future=(s.ledger.invoiceAmendments||[]).find(r=>r.invoiceId===doc.id&&day(r.at)>date);return future?{...doc,...copy(future.before)}:doc;}
    function publicRows(s){return (s.ledger.invoiceAmendments||[]).map(r=>({invoiceId:r.invoiceId,version:r.version,at:r.at,before:{...copy(r.before),lines:r.before.lines.map(z=>({...z,cost:0})),costCenterId:''},after:{...copy(r.after),lines:r.after.lines.map(z=>({...z,cost:0})),costCenterId:''}}));}
    return {ensure,guard,record,validate,snapshot,version,at,publicRows};
  }
  return {create};
});
