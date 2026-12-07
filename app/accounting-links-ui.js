(function(){
  'use strict';
  const M=window.TechDeskModel,R=window.TechDeskReview,H=()=>window.TechDeskERP,S=()=>H().state(),e=x=>H().escape(x);
  const needFinance=()=>{if(!M.financial(H().user()?.role))throw Error('مراجعة الحسابات متاحة للمحاسب أو المدير');};
  let lastRows=[];
  const button=(label,action,id='',style='secondary')=>H().button(e(label),'link-'+action,id,style);
  const refButton=r=>button(r.title+' · '+r.label,'source',r.kind+':'+r.id,'secondary small');
  function money(value){
    if(value===null||value===undefined)return '—';const n=BigInt(value),abs=n<0n?-n:n,fraction=String(abs%100n).padStart(2,'0').replace(/\d/g,c=>'٠١٢٣٤٥٦٧٨٩'[c]);
    return '<span class="money"><bdi>'+e((n<0n?'−':'')+(abs/100n).toLocaleString('ar-EG')+'٫'+fraction)+'</bdi> <small>ج.م</small></span>';
  }
  const pair=(label,value)=>'<div><small>'+e(label)+'</small><strong>'+value+'</strong></div>';
  function renderReview(printing=false){
    needFinance();const report=R.review(S()),bad=report.checks.filter(c=>c.status!=='ok'),query=M.searchKey(H().query()),shown=report.checks.filter(c=>!query||M.searchKey(c.label+' '+c.details).includes(query));
    const exportValue=(c,v)=>v===null?'':c.unit==='status'?'':c.unit==='money'?(Number.isSafeInteger(Number(v))?Number(v)/100:((BigInt(v)<0n?'-':'')+String((BigInt(v)<0n?-BigInt(v):BigInt(v))/100n)+'.'+String((BigInt(v)<0n?-BigInt(v):BigInt(v))%100n).padStart(2,'0'))):Number(v);
    lastRows=[['المراجعة','الحالة','الوحدة','المتوقع','المثبت','الفرق','التفاصيل'],...shown.map(c=>[c.label,c.status==='ok'?'مطابق':'يحتاج مراجعة',c.unit==='money'?'جنيه':c.unit==='quantity'?'وحدة':c.unit==='count'?'عدد':'فحص',exportValue(c,c.expected),exportValue(c,c.actual),exportValue(c,c.difference),c.details])];
    return '<div class="link-review-summary '+(report.ok?'is-good':'needs-review')+'"><div class="link-review-mark">'+(report.ok?'✓':'!')+'</div><div><h2>'+(report.ok?'الأرصدة والمستندات متطابقة':'توجد روابط تحتاج مراجعة')+'</h2><p>فحص الحالة الحالية · '+e(new Date(report.checkedAt).toLocaleString('ar-EG',{timeZone:'Africa/Cairo'}))+'</p></div>'+(printing?'':button('تحديث الفحص','review','','primary'))+'</div><p class="notice">الفحص يقارن بيانات البرنامج الحالية بالدفتر، ولا يغيّر قيدًا أو رصيدًا. البحث يفلتر صفوف النتيجة. مطابقة رصيد البنك الفعلي وجرد النقدية تُجرى من الخزينة والبنوك.</p><div class="link-review-metrics">'+pair('القيود المرحّلة',H().number(report.counts.journals))+pair('فواتير البيع والشراء',H().number(report.counts.invoices+report.counts.purchases))+pair('سندات التحصيل والسداد',H().number(report.counts.settlements))+pair('فحوص تحتاج مراجعة',H().number(bad.length))+'</div>'+H().table(['المراجعة','الحالة','المتوقع من السجلات','المثبت بالدفتر','الفرق','التفاصيل'],shown.map(c=>{
      const value=v=>v===null?'—':c.unit==='money'?money(v):c.unit==='status'?'—':'<bdi>'+e(BigInt(v).toLocaleString('ar-EG'))+'</bdi>';
      return '<tr data-check="'+e(c.key)+'"><td><b>'+e(c.label)+'</b></td><td><span class="badge '+(c.status==='ok'?'':'red')+'">'+(c.status==='ok'?'مطابق':'يحتاج مراجعة')+'</span></td><td>'+value(c.expected)+'</td><td>'+value(c.actual)+'</td><td>'+value(c.difference)+'</td><td class="link-check-note">'+e(c.details)+'</td></tr>';
    }))+(printing?'':'<div class="link-help-actions">'+button('أستاذ العملاء','account',JSON.stringify({id:'ar'}))+button('أستاذ الموردين','account',JSON.stringify({id:'ap'}))+button('أستاذ المخزون','account',JSON.stringify({id:'inventory'}))+H().button('الخزينة والبنوك','go-treasury','','secondary')+'</div>');
  }
  function journalDetail(id){
    needFinance();const j=S().ledger.journals.find(x=>x.id===id);if(!j)throw Error('القيد غير موجود');const source=R.journalSource(S(),j),accounts=S().ledger.accounts,centers=S().enterprise?.costCenters||[];
    const party=z=>z.partyId?(z.partyType==='customer'?S().customers:S().ledger.suppliers).find(p=>p.id===z.partyId)?.name||'—':z.carrierId?S().shipping?.carriers.find(c=>c.id===z.carrierId)?.name||'—':'—';
    const total=j.lines.reduce((n,z)=>n+BigInt(z.debit),0n);
    H().dialog('قيد '+j.number,'<div class="link-document-head">'+pair('التاريخ',e(j.date))+pair('المنفذ',e(j.actorName))+pair('إجمالي القيد',money(total))+'</div><p class="notice">'+e(j.memo)+'</p>'+H().table(['الحساب','الطرف','مركز التكلفة','مدين','دائن',''],j.lines.map(z=>'<tr><td>'+e(accounts.find(a=>a.id===z.accountId)?.name||z.accountId)+'</td><td>'+e(party(z))+'</td><td>'+e(centers.find(c=>c.id===z.costCenterId)?.name||'غير موزع')+'</td><td>'+money(z.debit)+'</td><td>'+money(z.credit)+'</td><td>'+button('كشف الحساب','account',JSON.stringify({id:z.accountId,date:j.date}),'secondary small')+'</td></tr>'))+'<div class="action-grid">'+(source&&!(source.kind==='journal'&&source.id===j.id)?refButton(source)+button('كل الروابط والحركات','trace',source.kind+':'+source.id):'')+(j.reversalOf?button('القيد الأصلي','journal',j.reversalOf):'')+(j.reversedBy?button('القيد العكسي','journal',j.reversedBy):'')+(['manual','moneyOpening','moneyTransfer'].includes(j.sourceType)&&!j.reversedBy?H().button('عكس القيد','erp-journal-reverse',id,'secondary'):'')+'</div>',null,'قيد محفوظ؛ افتح المستند أو الحساب مباشرة لمتابعة العملية.',true);
  }
  function documentTrace(value){
    needFinance();const pos=value.indexOf(':'),kind=value.slice(0,pos),id=value.slice(pos+1),graph=R.trace(S(),kind,id),source=graph.source;
    const journalRows=graph.journals.map(j=>'<tr><td><bdi>'+e(j.number)+'</bdi>'+(j.shared?'<small class="table-note">قيد مشترك لعدة مستندات</small>':'')+'</td><td>'+e(j.date)+'</td><td class="paragraph">'+e(j.memo)+'</td><td>'+money(j.lines.reduce((n,z)=>n+BigInt(z.debit),0n))+'</td><td>'+button('فتح القيد','journal',j.id,'secondary small')+'</td></tr>');
    const moves=graph.movements.map(m=>{const p=S().products.find(p=>p.id===m.productId);return '<tr><td>'+e(M.accounting.day(m.at))+'</td><td>'+e(p?.name||m.productId)+'</td><td>'+e(({sale:'بيع',return:'إلغاء بيع',purchase:'توريد',salesReturn:'مرتجع بيع',purchaseReturn:'مرتجع شراء',opening:'افتتاحي',adjustment:'جرد / تسوية',delivery:'تسليم',deliveryReturn:'إرجاع تسليم'})[m.kind]||m.kind)+'</td><td><bdi>'+e(m.delta)+'</bdi></td><td>'+money(m.unitCost)+'</td></tr>';});
    const shared=graph.journals.some(j=>j.shared)||kind==='product';
    H().dialog('روابط '+source.title+' · '+source.label,'<div class="link-document-head">'+pair('القيود المرتبطة',H().number(graph.journals.length))+pair('حركات البضاعة',H().number(graph.movements.length))+pair('سندات التحصيل / السداد',H().number(graph.settlements.length))+'</div>'+(shared?'<p class="notice orange">قد يشمل القيد المشترك أكثر من فاتورة أو صنف. افتح سند السداد لعرض نصيب كل مستند؛ إجمالي القيد ليس قيمة هذا المستند وحده.</p>':'')+'<h3>القيود المحاسبية</h3>'+H().table(['القيد','التاريخ','البيان','إجمالي القيد',''],journalRows,'لا توجد قيود ذات قيمة مالية لهذا المستند.')+(moves.length?'<h3>حركات البضاعة المرتبطة</h3>'+H().table(['التاريخ','الصنف','الحركة','التغير في الكمية','تكلفة الوحدة'],moves):'')+(graph.related.length?'<h3>المستندات المرتبطة</h3><div class="link-related">'+graph.related.map(refButton).join('')+'</div>':'')+'<div class="action-grid">'+refButton(source)+'</div>',null,'تتبع للعرض فقط. القيود والدفعات والمرتجعات تظل في مستنداتها الأصلية.',true);
  }
  function settlementDetail(id){
    needFinance();const pay=S().ledger.settlements.find(x=>x.id===id);if(!pay)throw Error('سند السداد غير موجود');const account=S().ledger.accounts.find(x=>x.id===pay.accountId),party=(pay.partyType==='customer'?S().customers:S().ledger.suppliers).find(x=>x.id===pay.partyId);
    const rows=pay.allocations.map(a=>{const kind=a.kind==='purchase'?'purchase':a.kind,ref=R.entity(S(),kind,a.id);return '<tr><td>'+e(ref?.label||a.id)+'</td><td>'+money(a.amount)+'</td><td>'+(ref?refButton(ref):'')+'</td></tr>';});
    H().dialog('سند '+(pay.partyType==='customer'?'تحصيل':'سداد'),' <div class="link-document-head">'+pair('الطرف',e(party?.name||'—'))+pair('حساب النقدية',e(account?.name||'—'))+pair('التاريخ',e(M.accounting.day(pay.at)))+'</div><div class="link-review-metrics">'+pair('المديونية المسوّاة',money(pay.amount))+pair('المبلغ المتبادل فعليًا',money(pay.cashAmount??pay.amount))+pair('الخصم الضريبي',money(pay.withholdingAmount||0))+pair('الحالة',e(pay.status==='active'?'مثبت':'معكوس لارتداد الشيك'))+'</div>'+(pay.reference?'<p class="notice">مرجع السداد: '+e(pay.reference)+'</p>':'')+(pay.note?'<p class="paragraph">'+e(pay.note)+'</p>':'')+'<h3>توزيع المبلغ على المستندات</h3>'+H().table(['المستند','المبلغ المخصص',''],rows)+'<div class="action-grid">'+button('القيد المحاسبي','journal',pay.journalId)+button('الحركات والمستندات المرتبطة','trace','settlement:'+id)+'</div>',null,'المبلغ المخصص لكل مستند يختلف عن إجمالي السند عند توزيع دفعة واحدة.',true);
  }
  function openSource(value){
    needFinance();const pos=value.indexOf(':'),kind=value.slice(0,pos),id=value.slice(pos+1),source=R.entity(S(),kind,id);if(!source)throw Error('المستند غير موجود');
    if(kind==='accountAdjustment')return window.TechDeskAccountingUI.action('balance-adjustment-detail',id);
    if(kind==='invoice')return H().invoiceDetail(id);
    if(kind==='purchase')return window.TechDeskAccountingUI.action('purchase-detail',id);
    if(kind==='return')return window.TechDeskAccountingUI.action('return-detail',id);
    if(kind==='repair')return H().repairDetail(id);
    if(kind==='expense')return H().expenseDetail(id);
    if(kind==='product')return H().stockHistory(id);
    if(kind==='legacyPurchase')return H().purchaseDetail(id);
    if(kind==='asset')return window.TechDeskEnterpriseUI.action('asset-detail',id);
    if(kind==='payroll')return window.TechDeskEnterpriseUI.action('payroll-detail',id);
    if(kind==='settlement')return settlementDetail(id);
    if(kind==='journal')return journalDetail(id);
    if(kind==='shipment')return window.TechDeskShippingUI.action('detail',id);
    if(kind==='carrierSettlement')return window.TechDeskShippingUI.action('settlement-detail',id);
    if(kind==='carrierFee')return window.TechDeskShippingUI.action('fee-detail',id);
    if(kind==='paymentTransfer')return window.TechDeskShippingUI.action('transfer-detail',id);
    const l=S().ledger,x=S().enterprise,sets={loan:x.loans,remittance:x.taxRemittances,delivery:x.deliveries,cheque:l.cheques,opening:l.openings},row=sets[kind]?.find(z=>z.id===id);
    if(!row)return documentTrace(value);
    const entries=[['المرجع',row.number||row.reference||row.code||source.label],['التاريخ',row.date||row.dueDate||'—'],['الحالة',row.status||'مثبت']];
    if(row.amount!==undefined)entries.push(['المبلغ',H().inputMoney(row.amount)+' ج.م']);
    H().dialog(source.title+' · '+source.label,H().table(['البيان','القيمة'],entries.map(([a,b])=>'<tr><td>'+e(a)+'</td><td>'+e(b)+'</td></tr>'))+button('القيود والحركات المرتبطة','trace',value),null,'تفاصيل المستند الأصلي للعرض.',true);
  }
  async function action(name,id){
    needFinance();switch(name){
      case 'review':H().close();return window.TechDeskAccountingUI.action('connections','');
      case 'trace':return documentTrace(id);
      case 'source':return openSource(id);
      case 'journal':return journalDetail(id);
      case 'settlement':return settlementDetail(id);
      case 'account':{const target=JSON.parse(id);H().close();return window.TechDeskAccountingUI.openLedger(target.id,target.date||'');}
      default:throw Error('رابط محاسبي غير معروف');
    }
  }
  window.TechDeskLinksUI={renderReview,journalDetail,documentTrace,settlementDetail,action,money,exportRows:()=>lastRows};
})();
