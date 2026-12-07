(function(root,factory){if(typeof module==='object'&&module.exports)module.exports=factory(require('./invoice-output.js'));else root.TechDeskCommunications=factory(root.TechDeskInvoiceOutput);})(typeof globalThis!=='undefined'?globalThis:this,function(I){
 'use strict';
 const need=(v,message)=>{if(!v)throw Error(message);},number=n=>new Intl.NumberFormat('ar-EG',{maximumFractionDigits:0}).format(n),money=n=>new Intl.NumberFormat('ar-EG',{minimumFractionDigits:2,maximumFractionDigits:2}).format(n/100)+' ج.م';
 const repairStatuses={received:'تم استلام الجهاز',in_progress:'تحت الفحص والإصلاح',ready:'جاهز للاستلام',delivered:'تم تسليم الجهاز',cancelled:'أمر ملغى'};
 function customer(data,id,M){const c=data.customers.find(x=>x.id===id);need(c,'العميل غير موجود');const b=M.accountBalances(data).find(x=>x.id===id)||{due:0,pending:0};return {kind:'customer',id,customerId:id,phone:c.phone||'',name:c.name,company:data.settings.companyName,companyPhone:data.settings.phone||'',due:b.due,pending:b.pending};}
 function repair(data,id,M,role){need(role!=='cashier'&&M.access.canView(role,'repairs'),'مراسلات الصيانة غير متاحة لهذه الصلاحية');const x=data.repairs.find(x=>x.id===id);need(x,'أمر الصيانة غير موجود');const c=data.customers.find(c=>c.id===x.customerId);return {kind:'repair',id,customerId:x.customerId,name:x.customerName,phone:c?.phone||x.customerPhone||'',company:x.company.companyName,companyPhone:x.company.phone||'',number:x.number,device:x.device,serial:x.serial||'',status:x.status,expected:x.expected||'',total:x.total,paid:M.paid(x),due:M.due(x),refund:x.refund||0};}
 function request(data,id,M,role){
  need(M.access.canView(role,'customerorders'),'مراسلات طلبات العملاء غير متاحة لهذه الصلاحية');const x=data.customerOrders?.orders.find(x=>x.id===id);need(x,'طلب العميل غير موجود');const c=data.customers.find(c=>c.id===x.customerId),invoice=data.invoices.find(i=>i.id===x.invoiceId);
  return {kind:'request',id,customerId:x.customerId,name:x.customerName,phone:c?.phone||x.customerPhone||'',company:data.settings.companyName,companyPhone:data.settings.phone||'',number:x.number,title:x.title,productName:x.productName||'',quantity:x.quantity,status:x.status,statusLabel:M.customerOrdersApi.statuses[x.status],expected:x.expectedDate||'',invoiceNumber:invoice?.number||'',invoiceStatus:invoice?.status||'',version:x.version};
 }
 function templates(s){if(s.kind==='request')return {status:'تحديث حالة الطلب',...(s.status==='ready'?{ready:'الطلب جاهز للتسليم'}:{}),...(s.status==='delivered'?{aftercare:'متابعة بعد تسليم الطلب'}:{})};if(s.kind==='customer')return {general:'متابعة مع العميل',...(s.due>0?{collection:'تذكير بالمستحق المسجل'}:{})};return {...(!['cancelled','delivered'].includes(s.status)?{status:'تحديث حالة الجهاز',approval:'طلب الموافقة على التكلفة'}:{}),...(s.status==='ready'?{ready:'الجهاز جاهز للاستلام'}:{}),...(s.status==='delivered'?{aftercare:'متابعة بعد التسليم'}:{}),...(s.status!=='cancelled'&&s.due>0?{collection:s.status==='delivered'?'تذكير بسداد الصيانة':'المتبقي عند استلام الجهاز'}:{}),...(s.status==='cancelled'?{cancelled:'إبلاغ بإلغاء أمر الصيانة'}:{})};}
 function defaultTemplate(s){return s.kind==='customer'?(s.due>0?'collection':'general'):s.kind==='request'?(s.status==='ready'?'ready':s.status==='delivered'?'aftercare':'status'):s.status==='ready'?'ready':s.status==='delivered'?'aftercare':s.status==='cancelled'?'cancelled':'status';}
 function customerMessage(s,kind=defaultTemplate(s),options={}){
  need(Object.hasOwn(templates(s),kind),'اختر رسالة مناسبة للحالة الحالية');const lines=[s.company,'أهلًا '+s.name+'،'];
  if(s.kind==='customer'){if(kind==='collection')lines.push('نذكّركم بالمستحق المسجل على الحساب: '+money(s.due),'يشمل فواتير البيع والصيانة المسلّمة والأرصدة المسجلة، دون الصيانة التي لم تُسلّم.','يرجى التواصل معنا لتنسيق السداد، وإرسال مرجع العملية إذا تم الدفع مؤخرًا.');else lines.push('نتواصل معكم للاطمئنان ومتابعة احتياجاتكم. يسعدنا الرد على استفساراتكم.');}
  else if(s.kind==='request'){
   lines.push('طلب العميل: '+s.number,'المطلوب: '+s.title,...(s.productName?['الصنف: '+s.productName]:[]),'الكمية: '+number(s.quantity),'حالة الطلب: '+s.statusLabel);
   if(s.status==='cancelled')lines.push('الطلب ملغى وفق السجل. يرجى التواصل معنا لأي استفسار.');
   else if(kind==='aftercare')lines.push('نتابع معكم بعد تسليم الطلب للاطمئنان. يسعدنا استقبال ملاحظاتكم.');
   else if(kind==='ready')lines.push('طلبكم جاهز للتسليم. يرجى التواصل لتنسيق الاستلام.');
   else if(s.status==='shipped')lines.push('الطلب مسجل بحالة «تم الشحن». تواصل معنا لمتابعة التسليم.');
   else if(s.status==='delivered')lines.push('تم تسجيل تسليم الطلب. يسعدنا متابعة أي استفسار.');
   else if(s.expected)lines.push('الموعد المتوقع: '+s.expected,'الموعد المتوقع قابل للتأكيد عند التواصل.');
   if(s.invoiceNumber)lines.push('الفاتورة المرتبطة: '+s.invoiceNumber+(s.invoiceStatus==='cancelled'?' · ملغاة':''));lines.push('هذه متابعة لحالة الطلب؛ تفاصيل المبالغ تُراجع في الفاتورة المسجلة.');
  }
  else{lines.push('أمر الصيانة: '+s.number,'الجهاز: '+s.device);if(s.serial)lines.push('الرقم التسلسلي: '+s.serial);
   if(kind==='approval')lines.push('قيمة الصيانة المسجلة: '+money(s.total),'الدفعات المسجلة: '+money(s.paid),'المتبقي عند التسليم: '+money(s.due),'نرجو تأكيد موافقتكم على التكلفة قبل استكمال العمل.');
   else if(kind==='ready')lines.push('الجهاز جاهز للاستلام.','قيمة الصيانة: '+money(s.total),'المدفوع: '+money(s.paid),'المتبقي عند الاستلام: '+money(s.due),'يرجى التواصل معنا لتنسيق موعد الاستلام.');
   else if(kind==='collection')lines.push((s.status==='delivered'?'المتبقي المستحق من الصيانة: ':'المتبقي عند استلام الجهاز: ')+money(s.due),'يرجى التواصل معنا لتنسيق السداد، وإرسال مرجع العملية إذا تم الدفع مؤخرًا.');
   else if(kind==='aftercare')lines.push('نتابع معكم بعد تسليم الجهاز للاطمئنان على عمله. هل يعمل الجهاز بصورة مناسبة؟ يسعدنا استقبال ملاحظاتكم.');
   else if(kind==='cancelled')lines.push('تم إلغاء أمر الصيانة.','المبلغ المرتد المسجل: '+money(s.refund),'يرجى التواصل معنا لتنسيق استلام الجهاز أو مراجعة أي استفسار.');
   else{lines.push('حالة الجهاز الحالية: '+repairStatuses[s.status]);if(s.expected)lines.push('موعد التسليم المتوقع: '+s.expected);lines.push('سنوافيكم بتطورات الفحص والإصلاح.');}
  }
  lines.push('شكرًا لتعاملكم معنا.');if(s.companyPhone)lines.push('للتواصل: '+s.companyPhone);return I.presentMessage(lines.join('\n'),options);
 }
 function supplier(data,type,id,M,role,draft){
  need(M.financial(role),'مراسلات الموردين للمحاسب أو المدير');let x,kind,partyId;
  if(type==='purchase'){x=data.ledger.purchases.find(x=>x.id===id);need(x,'فاتورة الشراء غير موجودة');partyId=x.supplierId;kind='ملخص أصناف فاتورة شراء';}
  else if(type==='order'){x=data.ledger.orders.find(x=>x.id===id);need(x&&x.kind==='purchase','أمر الشراء غير موجود أو غير متاح');partyId=x.partyId;kind='طلب توريد من أمر شراء';}
  else{need(type==='draft'&&draft,'مسودة التوريد غير موجودة');x=draft;partyId=x.supplierId;kind='طلب توريد أصناف';}
  const p=data.ledger.suppliers.find(p=>p.id===partyId);need(p,'اختر موردًا مسجلًا');need(Array.isArray(x.lines)&&x.lines.length>0&&x.lines.length<=100,'أضف من صنف إلى ١٠٠ صنف');const seen=new Set();
  const lines=x.lines.map(z=>{const product=data.products.find(p=>p.id===z.productId);need(product&&!seen.has(product.id),'صنف التوريد مفقود أو مكرر');seen.add(product.id);const qty=M.quantity(String(z.qty)),cost=type==='draft'&&z.cost===null?null:z.cost??z.price??product.cost;need(cost===null||Number.isSafeInteger(cost)&&cost>=0&&cost<=1000000000000,'سعر شراء غير صحيح');return {id:product.id,name:z.name||product.name,sku:z.sku||product.sku,sourceCode:product.sourceCode||'',barcode:product.barcode||'',unit:z.unit||product.unit,qty,cost};});
  return {kind:'supplier',sourceType:type,id:id||'',supplierId:p.id,name:p.name,phone:p.phone||'',company:data.settings.companyName,companyPhone:data.settings.phone||'',address:data.settings.address||'',title:kind,number:x.number||'مسودة غير مرحّلة',status:x.status||'draft',expected:x.expectedDate||x.requestedDate||'',note:x.note||'',lines};
 }
 function supplierMessages(s,{prices=false,reorder=false,notes=true,...options}={}){
  const heading=[s.company,'إلى '+s.name+'،',(s.sourceType==='purchase'||s.sourceType==='order'&&['converted','cancelled'].includes(s.status))&&!reorder?'ملخص الأصناف المسجلة بمستند شراء؛ ليس طلب توريد جديدًا.':'يرجى مراجعة وتأكيد توافر الأصناف والكميات التالية للتوريد.',s.title+' · '+s.number,...(s.expected?['التاريخ المطلوب: '+s.expected]:[])].join('\n');
  const sections=s.lines.map((z,i)=>number(i+1)+'. '+z.name+'\nكود الصنف: '+z.sku+(z.sourceCode?' · كود المورد: '+z.sourceCode:'')+(z.barcode?' · باركود: '+z.barcode:'')+'\nالكمية: '+number(z.qty)+' '+z.unit+(prices?z.cost===null?' · السعر: يحدده المورد':' · سعر الوحدة '+(s.sourceType==='draft'?'المقترح':'في المستند')+': '+money(z.cost):''));
  const isRequest=reorder||s.sourceType==='draft'||s.sourceType==='order'&&!['converted','cancelled'].includes(s.status);
  const footer=[...(prices?['الأسعار الموضحة للوحدة قبل خصم وضريبة المستند.']:[]),...(notes&&s.note?['ملاحظات: '+s.note]:[]),...(s.address?['عنواننا: '+s.address]:[]),...(s.companyPhone?['للتواصل: '+s.companyPhone]:[]),isRequest?'برجاء تأكيد المتاح وموعد التوريد. إرسال هذه القائمة لا يثبت استلام بضاعة أو سدادًا.':'للمراجعة ومطابقة الأصناف المسجلة فقط؛ ليس طلب توريد جديدًا ولا إثبات سداد.'].join('\n');
  const groups=[];let current=[];const budget=3500-heading.length-70;
  for(const section of [...sections,footer]){need(section.length<=budget,'النص أطول من الرسالة المدعومة؛ اختصر الملاحظات');if(current.join('\n\n').length+section.length+2>budget){groups.push(current);current=[];}current.push(section);}if(current.length)groups.push(current);
  return groups.map((items,i)=>I.presentMessage(heading+(groups.length>1?'\nالجزء '+number(i+1)+' من '+number(groups.length):'')+'\n\n'+items.join('\n\n'),{...options,note:i===groups.length-1?options.note||'':''}));
 }
 function signature(s){return JSON.stringify(s);}
 return {customer,repair,request,templates,defaultTemplate,customerMessage,supplier,supplierMessages,signature,phone:I.phone,chatURL:I.chatURL,messageStyles:I.messageStyles,createMessageDrafts:I.createMessageDrafts,editorOptions:I.editorOptions,editorExtras:I.editorExtras,messageMeta:I.messageMeta};
});
