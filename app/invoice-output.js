(function(root,factory){if(typeof module==='object'&&module.exports)module.exports=factory();else root.TechDeskInvoiceOutput=factory();})(typeof globalThis!=='undefined'?globalThis:this,function(){
  'use strict';
  const formats={a4:'A4',thermal80:'رول 80 مم',thermal58:'رول 58 مم'},paperKey='ftc-customer-invoice-paper';
  const methods={cash:'نقدي',card:'بطاقة',transfer:'تحويل بنكي',instapay:'إنستا باي',vodafone:'فودافون كاش',cod:'تحصيل شركة الشحن'};
  const escape=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const number=n=>new Intl.NumberFormat('ar-EG',{maximumFractionDigits:0}).format(n);
  const decimal=n=>new Intl.NumberFormat('ar-EG',{minimumFractionDigits:2,maximumFractionDigits:2}).format(n/100);
  const money=n=>decimal(n)+' ج.م',cash=n=>'<span class="money">'+decimal(n)+' <small>ج.م</small></span>';
  const safe=n=>{if(!Number.isSafeInteger(n)||n<0)throw Error('تعذر عرض مبلغ الفاتورة؛ راجع المستند.');return n;};
  const normalizeDigits=s=>String(s??'').replace(/[٠-٩]/g,c=>String(c.charCodeAt(0)-1632)).replace(/[۰-۹]/g,c=>String(c.charCodeAt(0)-1776));
  function phone(value){
    let s=normalizeDigits(value).trim().replace(/[\u061c\u200e\u200f]/g,'');
    if(!s||!/^[+\d\s().-]+$/.test(s))throw Error('اكتب رقم موبايل مصري من ١١ رقمًا يبدأ بـ 01، أو رقمًا دوليًا بكود الدولة.');
    s=s.replace(/[\s().-]/g,'');
    if(s.startsWith('+'))s=s.slice(1);else if(s.startsWith('00'))s=s.slice(2);
    if(/^01\d{9}$/.test(s))s='20'+s.slice(1);
    if(!/^[1-9]\d{7,14}$/.test(s))throw Error('راجع رقم واتساب وكود الدولة؛ لا تُدخل أكثر من رقم في الخانة.');
    return s;
  }
  function chatURL(value,text){
    text=String(text??'').trim();if(!text||text.length>4000)throw Error('اكتب رسالة من ١ إلى ٤٠٠٠ حرف.');
    return 'https://wa.me/'+phone(value)+'?text='+encodeURIComponent(text);
  }
  const messageStyles={friendly:'ودي وواضح',formal:'رسمي',brief:'مختصر'};
  function presentMessage(text,{style='friendly',note=''}={}){
    if(!Object.hasOwn(messageStyles,style))throw Error('اختر أسلوب رسالة متاحًا.');
    if(typeof note!=='string'||note.length>300)throw Error('الملاحظة الإضافية بحد أقصى ٣٠٠ حرف.');
    let lines=String(text).split('\n');
    if(style==='formal'){
      lines=lines.map(line=>line.replace(/^أهلًا (.+)،$/,'السيد / $1،').replace(/^إلى (.+)،$/,'السادة / $1،'));
      lines.splice(2,0,'تحية طيبة وبعد،');
    }else if(style==='brief'){
      lines=lines.filter(line=>line!=='شكرًا لتعاملكم معنا.').map(line=>line
        .replace('نرجو التكرم بسداد المبلغ المتبقي، والتواصل معنا عند وجود أي استفسار.','يرجى التواصل لتنسيق سداد المتبقي.')
        .replace('إذا تم السداد مؤخرًا، يُرجى إرسال مرجع العملية لمراجعتها.','في حالة السداد، أرسل مرجع العملية للمراجعة.')
        .replace('يرجى التواصل معنا لتنسيق السداد، وإرسال مرجع العملية إذا تم الدفع مؤخرًا.','للسداد أو المراجعة: تواصل معنا وأرسل مرجع الدفع إن تم.'));
    }
    if(note.trim())lines.push('','ملاحظة إضافية: '+note.trim());
    const result=lines.join('\n').trim();if(!result||result.length>4000)throw Error('الرسالة أطول من ٤٠٠٠ حرف؛ اختصر الملاحظة أو النص.');return result;
  }
  function createMessageDrafts(){
    const drafts=new Map();let active='';
    return {select(key,generated,previous=null,part=0){
      if(active&&Array.isArray(previous)&&previous.length)drafts.set(active,{parts:[...previous],part});
      if(!drafts.has(key))drafts.set(key,{parts:[...generated],part:0});
      active=key;const selected=drafts.get(key);return {parts:[...selected.parts],part:Math.max(0,Math.min(selected.part,selected.parts.length-1))};
    }};
  }
  function editorOptions(prefix){
    if(!/^[a-z][a-z0-9-]+$/.test(prefix))throw Error('خانة رسالة غير صحيحة.');
    return '<details id="'+prefix+'-options" class="message-writing-options"><summary>أسلوب الرسالة وملاحظة إضافية</summary><div class="form-grid"><label class="field"><span>أسلوب الرسالة</span><select id="'+prefix+'-style">'+Object.entries(messageStyles).map(([id,label])=>'<option value="'+id+'">'+label+'</option>').join('')+'</select></label><label class="field full"><span>ملاحظة إضافية للمرسل إليه · اختيارية</span><textarea id="'+prefix+'-note" rows="2" maxlength="300" placeholder="مثل وقت مناسب للتواصل أو تعليمات استلام…"></textarea></label></div><small>عند العودة للقالب تظهر آخر نسخة عدّلتها. الملاحظة تضاف إلى النص الجاهز.</small></details>';
  }
  function editorExtras(prefix){
    return '<p id="'+prefix+'-meta" class="message-writing-meta" role="status"></p><details id="'+prefix+'-previous" class="message-writing-previous" hidden><summary>النص قبل تحديث البيانات · للمراجعة فقط</summary><p>الرسالة الحالية بالأعلى تستخدم البيانات الأحدث. النص السابق لا يُرسل من هنا.</p><textarea rows="4" readonly aria-label="النص السابق للمراجعة"></textarea></details>';
  }
  function messageMeta(text,destination){let number='';try{number=phone(destination);}catch{}return {characters:String(text||'').length,phone:number};}
  function snapshot(data,id,M){
    const x=data?.invoices?.find(x=>x.id===id);if(!x)throw Error('فاتورة العميل غير موجودة أو غير متاحة لصلاحيتك.');
    const c=x.company||data.settings||{},customer=data.customers?.find(z=>z.id===x.customerId),logo=data.invoiceLogo||'';
    return {id:x.id,number:x.number,status:x.status,customerName:x.customerName||'عميل نقدي',customerPhone:x.customerPhone||'',contactPhone:customer?.phone||x.customerPhone||'',
      day:M.accounting.day(x.createdAt),dueDate:data.ledger?.terms?.[id]||'',version:M.accounting.invoiceVersion(data,id),
      company:{companyName:c.companyName||'FTC',address:c.address||'',phone:c.phone||'',invoiceNote:c.invoiceNote||''},
      logo:/^data:image\/(?:png|jpeg|webp);base64,[A-Za-z0-9+/]+=*$/.test(logo)?logo:'',note:x.note||'',
      subtotal:safe(x.subtotal),discount:safe(x.discount),net:safe(x.subtotal-x.discount),tax:safe(x.taxTotal||0),taxRateBp:safe(x.taxRateBp||0),total:safe(x.total),credit:safe(x.creditTotal||0),paid:safe(M.paid(x)),refund:safe(x.status==='cancelled'?x.refund||0:x.refundTotal||0),due:safe(M.due(x)),
      lines:x.lines.map(z=>({name:z.name,sku:z.sku,qty:z.qty,price:safe(z.price),total:safe(z.total)})),
      payments:(x.payments||[]).map(p=>({day:M.accounting.day(p.at),method:methods[p.method]||p.method,amount:safe(p.amount)}))};
  }
  const canRemind=s=>s.status!=='cancelled'&&s.due>0;
  function message(s,kind='reminder',items=false,options={}){
    if(!['reminder','invoice'].includes(kind))throw Error('اختر رسالة الفاتورة أو تذكير السداد.');
    if(kind==='reminder'&&!canRemind(s))throw Error('لا يوجد مبلغ مستحق للتحصيل على هذه الفاتورة.');
    const lines=[s.company.companyName,'أهلًا '+s.customerName+'،',kind==='reminder'?'تذكير بسداد المتبقي من فاتورة رقم '+s.number:'ملخص فاتورة رقم '+s.number,'تاريخ الفاتورة: '+s.day,'إجمالي الفاتورة: '+money(s.total)];
    if(s.credit)lines.push('مرتجعات مسجلة: '+money(s.credit));
    lines.push('المدفوع / التسويات: '+money(s.paid));if(s.refund)lines.push('مبالغ مرتدة: '+money(s.refund));
    lines.push('المتبقي المستحق: '+money(s.due));if(s.dueDate&&canRemind(s))lines.push('تاريخ الاستحقاق: '+s.dueDate);
    if(items){lines.push('','ملخص الأصناف:');for(const z of s.lines.slice(0,5))lines.push('• '+String(z.name).slice(0,80)+(String(z.name).length>80?'…':'')+' — '+number(z.qty)+' × '+money(z.price)+' = '+money(z.total));if(s.lines.length>5)lines.push('باقي الأصناف موضحة في الفاتورة المطبوعة.');}
    lines.push('',s.status==='cancelled'?'هذه الفاتورة ملغاة ولا يُطلب سداد عنها.':canRemind(s)?'نرجو التكرم بسداد المبلغ المتبقي، والتواصل معنا عند وجود أي استفسار.':'الفاتورة مسددة بالكامل. شكرًا لتعاملكم معنا.');
    if(canRemind(s))lines.push('إذا تم السداد مؤخرًا، يُرجى إرسال مرجع العملية لمراجعتها.');if(s.company.phone)lines.push('للتواصل: '+s.company.phone);
    return presentMessage(lines.join('\n'),options);
  }
  function signature(s){return JSON.stringify([s.id,s.number,s.status,s.customerName,s.contactPhone,s.day,s.dueDate,s.company.companyName,s.company.phone,s.total,s.credit,s.paid,s.refund,s.due,s.lines]);}
  function totals(s){return [['قيمة الأصناف',s.subtotal],['الخصم',s.discount],['الصافي قبل الضريبة',s.net],['الضريبة',s.tax],['إجمالي الفاتورة',s.total],...(s.credit?[['مرتجعات مسجلة',s.credit]]:[]),['المدفوع / التسويات',s.paid],...(s.refund?[['مبالغ مرتدة',s.refund]]:[]),['المتبقي المستحق',s.due]];}
  function invoiceMarkup(s,format='a4'){
    if(!Object.hasOwn(formats,format))throw Error('مقاس طباعة غير متاح.');const thermal=format!=='a4';
    const meta=[['العميل',s.customerName],['رقم الفاتورة',s.number],['تاريخ الفاتورة',s.day],...(s.customerPhone?[['هاتف العميل',s.customerPhone]]:[]),...(s.dueDate?[['تاريخ الاستحقاق',s.dueDate]]:[]),['الحالة',s.status==='cancelled'?'ملغاة':s.due?'متبقي '+money(s.due):'مسددة بالكامل']];
    const brand='<div class="document-brand"><div class="document-company">'+(s.logo?'<img class="sale-company-logo" src="'+escape(s.logo)+'" alt="شعار الشركة">':'')+'<div><h2>'+escape(s.company.companyName)+'</h2>'+(s.company.address?'<p class="paragraph">'+escape(s.company.address)+'</p>':'')+(s.company.phone?'<p class="mono">'+escape(s.company.phone)+'</p>':'')+'</div></div><div class="document-title"><b>فاتورة بيع</b><p class="mono">'+escape(s.number)+'</p>'+(s.version?'<small>نسخة حالية بعد '+number(s.version)+' تعديل</small>':'')+'</div></div>';
    const items=thermal?'<section class="invoice-receipt-lines"><h3>الأصناف · الكمية × سعر الوحدة</h3>'+s.lines.map(z=>'<div class="invoice-receipt-line"><b>'+escape(z.name)+'</b><small class="mono">'+escape(z.sku)+'</small><div class="receipt-line-figures"><span>'+number(z.qty)+' × '+cash(z.price)+'</span><strong>'+cash(z.total)+'</strong></div></div>').join('')+'</section>':'<div class="table-wrap invoice-customer-lines"><table><thead><tr><th>م</th><th>الصنف</th><th>الكمية</th><th>سعر الوحدة</th><th>الإجمالي</th></tr></thead><tbody>'+s.lines.map((z,i)=>'<tr><td>'+number(i+1)+'</td><td><b>'+escape(z.name)+'</b><small class="table-note mono">'+escape(z.sku)+'</small></td><td>'+number(z.qty)+'</td><td>'+cash(z.price)+'</td><td>'+cash(z.total)+'</td></tr>').join('')+'</tbody></table></div>';
    const payments=s.payments.length?'<section class="invoice-payment-record"><h3>الدفعات والتسويات المسجلة</h3>'+(thermal?s.payments.map(p=>'<div><span>'+escape(p.day)+' · '+escape(p.method)+'</span>'+cash(p.amount)+'</div>').join(''):'<table><thead><tr><th>التاريخ</th><th>طريقة الدفع</th><th>قيمة التسوية</th></tr></thead><tbody>'+s.payments.map(p=>'<tr><td>'+escape(p.day)+'</td><td>'+escape(p.method)+'</td><td>'+cash(p.amount)+'</td></tr>').join('')+'</tbody></table>')+'</section>':'';
    const notes=(s.note?'<p class="paragraph">'+escape(s.note)+'</p>':'')+(s.company.invoiceNote?'<p class="paragraph">'+escape(s.company.invoiceNote)+'</p>':'');
    return '<article class="document sale-document customer-invoice '+(thermal?'invoice-thermal':'invoice-a4')+'" data-invoice-id="'+escape(s.id)+'" data-paper="'+format+'">'+brand+(s.status==='cancelled'?'<div class="cancelled-mark">فاتورة ملغاة · لا يوجد مبلغ مستحق</div>':'')+'<div class="invoice-customer-meta">'+meta.map(([label,value])=>'<div><small>'+escape(label)+'</small><b>'+escape(value)+'</b></div>').join('')+'</div>'+items+'<div class="invoice-customer-bottom"><section class="invoice-customer-notes">'+(notes?'<h3>ملاحظات وشروط الفاتورة</h3>'+notes:'')+'</section><div class="total-box invoice-customer-totals">'+totals(s).map(([label,value])=>'<div'+(label==='إجمالي الفاتورة'?' class="grand-total"':label==='المتبقي المستحق'?' class="invoice-due-total"':'')+'><span>'+label+'</span>'+cash(value)+'</div>').join('')+'</div></div>'+payments+(!thermal?'<div class="signature"><span>مسؤول الشركة: ………………………</span><span>العميل: ………………………</span></div>':'')+'<p class="invoice-balance-note">الأرصدة والتسويات كما كانت عند إعداد المعاينة.</p></article>';
  }
  function createUI(win,config={}){
    const doc=win.document,$=id=>doc.getElementById(id),H=()=>win.TechDeskERP,M=win.TechDeskModel;
    let request=0,composed=null,printContext=null,observer=null,working=false;
    const owner=()=>String(config.owner?.()??JSON.stringify([H()?.user()?.id,H()?.user()?.role]));
    function allowed(){const h=H();if(!h?.state()||!h.user()||!M.access.canView(h.user().role,'sales'))throw Error('الفواتير غير متاحة لهذه الجلسة.');return h;}
    function assertCurrent(stamp){if(stamp!==owner()){reset();throw Error('تغيرت الجلسة أو النافذة. افتح الفاتورة مجددًا.');}return allowed();}
    async function fresh(id,stamp,sequence){const h=assertCurrent(stamp),packet=await h.api('window-state');if(stamp!==owner()||sequence!==request)return null;assertCurrent(stamp);if(packet.revision<h.revision())throw Error('أعد تحديث نافذة البرنامج قبل تجهيز الفاتورة.');return {snap:snapshot(packet.data,id,M),revision:packet.revision};}
    function error(message){if($('invoice-message-error')){$('invoice-message-error').textContent=message;$('invoice-message-error').hidden=false;}else H()?.toast(message,true);}
    function status(message){if($('invoice-message-status'))$('invoice-message-status').textContent=message;}
    function closeMessage(){request++;composed=null;working=false;const d=$('invoice-message-dialog');if(d?.open)d.close();if(d)d.innerHTML='';}
    function clearPrint(){request++;if(observer)observer.disconnect();observer=null;printContext=null;$('invoice-receipt-page')?.remove();}
    function reset(){closeMessage();clearPrint();}
    function syncMessageMeta(){const node=$('invoice-message-meta');if(!node)return;const meta=messageMeta($('invoice-message-text').value,$('invoice-message-phone').value);node.textContent=number(meta.characters)+' / ٤٠٠٠ حرف · '+(meta.phone?'رقم المحادثة: +'+meta.phone:'أضف رقم واتساب صحيحًا لفتح المحادثة؛ النسخ متاح بدون رقم.');}
    function regenerate(){
      if(!composed)return;assertCurrent(composed.owner);const type=$('invoice-message-kind');if(!canRemind(composed.snap)&&type.value==='reminder')type.value='invoice';
      const style=$('invoice-message-style').value,note=$('invoice-message-note').value,items=$('invoice-message-items').checked,key=JSON.stringify([type.value,style,note,items]);
      const generated=message(composed.snap,type.value,items,{style,note}),draft=composed.drafts.select(key,[generated],composed.draftKey?[$('invoice-message-text').value]:null);composed.draftKey=key;
      $('invoice-message-text').value=draft.parts[0];$('invoice-message-error').hidden=true;$('invoice-message-direct').hidden=true;syncMessageMeta();status('راجع النص الحالي ثم انسخه أو افتح المحادثة؛ الإرسال يتم داخل واتساب.');
    }
    function summaryMarkup(s){return [['الإجمالي',s.total],['المدفوع / التسويات',s.paid],['المتبقي الحالي',s.due]].map(([label,value])=>'<div><small>'+label+'</small><b>'+cash(value)+'</b></div>').join('');}
    async function contact(id){
      allowed();if($('invoice-message-dialog')?.open)closeMessage();const stamp=owner(),sequence=++request;H().toast('جاري تجهيز رسالة الفاتورة بالمبلغ الحالي…');const packet=await fresh(id,stamp,sequence);if(!packet)return;
      let d=$('invoice-message-dialog');if(!d){d=doc.createElement('dialog');d.id='invoice-message-dialog';d.setAttribute('aria-labelledby','invoice-message-title');doc.body.appendChild(d);d.addEventListener('cancel',e=>{e.preventDefault();closeMessage();});d.addEventListener('keydown',e=>{if(e.key==='Escape')e.stopPropagation();});d.addEventListener('close',()=>{if(!d.open&&composed){request++;composed=null;working=false;d.innerHTML='';}});}
      const s=packet.snap,kind=canRemind(s)?'reminder':'invoice';composed={...packet,owner:stamp,drafts:createMessageDrafts()};
      d.innerHTML='<form id="invoice-message-form"><header class="modal-header"><div><h2 id="invoice-message-title">واتساب · '+escape(s.number)+'</h2><p>رسالة جاهزة بالمبلغ الحالي، ويمكنك تعديلها قبل فتح المحادثة.</p></div>'+H().button('إغلاق','invout-close','','secondary small')+'</header><div class="invoice-message-body"><div id="invoice-message-summary" class="invoice-message-summary">'+summaryMarkup(s)+'</div><div class="form-grid"><label class="field"><span>رقم واتساب العميل</span><input id="invoice-message-phone" type="tel" dir="ltr" inputmode="tel" autocomplete="off" maxlength="40" value="'+escape(s.contactPhone)+'" placeholder="01012345678 أو +201012345678"><small>الرقم يخص هذه الرسالة؛ بيانات العميل لا تتغير.</small></label><label class="field"><span>نوع الرسالة</span><select id="invoice-message-kind"><option value="reminder"'+(!canRemind(s)?' disabled':'')+(kind==='reminder'?' selected':'')+'>تذكير بتحصيل المتبقي</option><option value="invoice"'+(kind==='invoice'?' selected':'')+'>رسالة الفاتورة للعميل</option></select></label></div><label class="checkbox"><input id="invoice-message-items" type="checkbox"'+(kind==='invoice'?' checked':'')+'>إضافة ملخص الأصناف والأسعار</label>'+editorOptions('invoice-message')+'<label class="field"><span>نص الرسالة · قابل للتعديل</span><textarea id="invoice-message-text" rows="12" maxlength="4000"></textarea></label>'+editorExtras('invoice-message')+'<p id="invoice-message-error" role="alert" hidden></p><p id="invoice-message-status" role="status">لن تُسجّل دفعة أو تتغير الفاتورة من هذه الشاشة. الإرسال يتم بعد ضغط إرسال في واتساب.</p><p class="invoice-message-pdf-note">لإرفاق الفاتورة كاملة: احفظها PDF من معاينة الطباعة ثم أرفق الملف داخل محادثة واتساب.</p><a id="invoice-message-direct" target="_blank" rel="noopener noreferrer" hidden>فتح رابط المحادثة مباشرة</a></div><footer class="modal-footer">'+H().button('فتح واتساب بالرسالة','invout-open','','primary')+H().button('نسخ الرسالة','invout-copy','','secondary')+H().button('طباعة / حفظ الفاتورة PDF','invout-print',id,'secondary')+'</footer></form>';
      $('invoice-message-form').addEventListener('submit',e=>e.preventDefault());regenerate();d.showModal();$('invoice-message-text').focus({preventScroll:true});
    }
    async function prepareSend(copy){
      if(!composed||working)return;const stamp=composed.owner;assertCurrent(stamp);let text=$('invoice-message-text').value.trim(),destination=$('invoice-message-phone').value;
      if(!text||text.length>4000)throw Error('اكتب رسالة من ١ إلى ٤٠٠٠ حرف.');if(!copy)phone(destination);
      const id=composed.snap.id,previous=signature(composed.snap),sequence=++request;working=true;
      const controls=[...$('invoice-message-dialog').querySelectorAll('button,input,select,textarea')].filter(el=>el.dataset.action!=='invout-close');controls.forEach(el=>el.disabled=true);$('invoice-message-error').hidden=true;
      try{
        const packet=await fresh(id,stamp,sequence);if(!packet||!composed)return;
        if(signature(packet.snap)!==previous){const oldPhone=composed.snap.contactPhone,oldText=$('invoice-message-text').value;composed={...packet,owner:stamp,drafts:createMessageDrafts()};if(destination===oldPhone)$('invoice-message-phone').value=packet.snap.contactPhone;$('invoice-message-summary').innerHTML=summaryMarkup(packet.snap);$('invoice-message-kind').querySelector('[value="reminder"]').disabled=!canRemind(packet.snap);regenerate();$('invoice-message-previous').hidden=false;$('invoice-message-previous').querySelector('textarea').value=oldText;status('تغيرت بيانات الفاتورة أو رصيدها. جُهّزت رسالة جديدة؛ راجع المبلغ ثم اضغط الزر مرة أخرى. النص السابق محفوظ للمراجعة.');return;}
        if(copy){try{await win.navigator.clipboard.writeText(text);status('تم نسخ الرسالة. يمكنك لصقها في المحادثة.');}catch{$('invoice-message-text').disabled=false;$('invoice-message-text').focus();$('invoice-message-text').select();status('النص محدد؛ اضغط Ctrl + C لنسخه، ثم الصقه في واتساب.');}}
        else{const url=chatURL(destination,text),link=$('invoice-message-direct');link.href=url;link.hidden=false;win.open(url,'_blank','noopener,noreferrer');status('الرسالة جاهزة للمراجعة في واتساب. اضغط إرسال هناك لإتمام الإرسال؛ ويمكنك استخدام رابط المحادثة إذا لم تفتح تلقائيًا.');}
      }finally{if(sequence===request){working=false;if($('invoice-message-dialog')?.open)controls.forEach(el=>el.disabled=false);if(composed&&$('invoice-message-kind'))$('invoice-message-kind').querySelector('[value="reminder"]').disabled=!canRemind(composed.snap);}}
    }
    function syncPaper(){
      const article=doc.querySelector('#print-area .customer-invoice.invoice-thermal');if(!article||!printContext)return;
      const width=printContext.format==='thermal58'?58:80,height=Math.min(1200,Math.max(70,Math.ceil(article.getBoundingClientRect().height*25.4/96)+10));
      let style=$('invoice-receipt-page');if(!style){style=doc.createElement('style');style.id='invoice-receipt-page';doc.head.appendChild(style);}style.textContent='@page ftc-sale-roll-'+width+'{size:'+width+'mm '+height+'mm;margin:4mm}';
    }
    async function readyPaper(){
      if(doc.fonts)await doc.fonts.ready;const image=doc.querySelector('#print-area .customer-invoice .sale-company-logo');if(image){try{await image.decode();}catch{image.hidden=true;}}syncPaper();
    }
    function observePaper(){if(observer)observer.disconnect();const article=doc.querySelector('#print-area .customer-invoice');if(win.ResizeObserver&&article){observer=new win.ResizeObserver(syncPaper);observer.observe(article);}syncPaper();}
    function printToolbar(s,format){
      const toolbar=doc.querySelector('#print-area .print-toolbar');toolbar.classList.add('customer-invoice-toolbar');const label=doc.createElement('label');label.className='invoice-paper-control';label.innerHTML='<span>مقاس الفاتورة</span><select id="customer-print-format" aria-label="مقاس طباعة فاتورة العميل">'+Object.entries(formats).map(([value,name])=>'<option value="'+value+'"'+(value===format?' selected':'')+'>'+name+'</option>').join('')+'</select>';toolbar.prepend(label);toolbar.querySelector('.heading-actions').insertAdjacentHTML('afterbegin',H().button('واتساب / تحصيل','invout-contact',s.id,'secondary'));
      const hint=doc.createElement('p');hint.id='customer-print-hint';hint.className='invoice-paper-hint';toolbar.insertAdjacentElement('afterend',hint);hint.textContent=format==='a4'?'A4 · معاينة فاتورة العميل، مع إمكانية الطباعة أو الحفظ PDF.':'اختر نفس عرض الرول في إعدادات الطابعة، وبمقياس ١٠٠٪ دون رؤوس أو تذييلات المتصفح.';
    }
    async function print(id){
      allowed();if(config.canPrint?.()===false)throw Error('احفظ المسودة المفتوحة أو أغلقها قبل معاينة الطباعة.');const stamp=owner(),sequence=++request,packet=await fresh(id,stamp,sequence);if(!packet)return;
      if(config.canPrint?.()===false)throw Error('توجد مسودة مفتوحة. أكملها قبل الطباعة.');let format='a4';try{const saved=win.localStorage.getItem(paperKey);if(Object.hasOwn(formats,saved))format=saved;}catch{}try{const saved=doc.cookie.split(';').map(x=>x.trim()).find(x=>x.startsWith(paperKey+'='))?.slice(paperKey.length+1);if(Object.hasOwn(formats,saved))format=saved;}catch{}
      H().showPrintPreview('فاتورة العميل',invoiceMarkup(packet.snap,format));printContext={...packet,format,owner:owner()};printToolbar(packet.snap,format);observePaper();await readyPaper();
    }
    async function changeFormat(format){
      if(!printContext||!Object.hasOwn(formats,format))return;assertCurrent(printContext.owner);printContext.format=format;
      doc.querySelector('#print-area .customer-invoice').outerHTML=invoiceMarkup(printContext.snap,format);$('invoice-receipt-page')?.remove();try{win.localStorage.setItem(paperKey,format);}catch{}try{doc.cookie=paperKey+'='+format+'; Path=/; Max-Age=31536000; SameSite=Strict';}catch{}
      $('customer-print-hint').textContent=format==='a4'?'A4 · معاينة فاتورة العميل، مع إمكانية الطباعة أو الحفظ PDF.':'اختر نفس عرض الرول في إعدادات الطابعة، وبمقياس ١٠٠٪ دون رؤوس أو تذييلات المتصفح.';observePaper();await readyPaper();
    }
    async function action(name,id){
      allowed();try{switch(name){case 'contact':await contact(id);break;case 'close':closeMessage();break;case 'open':await prepareSend(false);break;case 'copy':await prepareSend(true);break;case 'print':{const target=composed?.snap.id||id;closeMessage();await print(target);break;}}}catch(e){error(e.message);throw e;}
    }
    doc.addEventListener('change',e=>{if(e.target.id==='customer-print-format')changeFormat(e.target.value).catch(x=>H().toast(x.message,true));if(['invoice-message-kind','invoice-message-items','invoice-message-style','invoice-message-note'].includes(e.target.id)){if(e.target.id==='invoice-message-kind')$('invoice-message-items').checked=e.target.value==='invoice';try{regenerate();}catch(x){error(x.message);}}});
    doc.addEventListener('input',e=>{if(['invoice-message-phone','invoice-message-text'].includes(e.target.id)){$('invoice-message-direct').hidden=true;$('invoice-message-error').hidden=true;syncMessageMeta();status('راجع النص المعدل ثم انسخه أو افتح المحادثة.');}});
    win.addEventListener('beforeprint',syncPaper);
    return {action,print,reset,clearPrint,changeFormat,syncPaper};
  }
  return {phone,chatURL,snapshot,message,signature,canRemind,invoiceMarkup,createUI,formats,messageStyles,presentMessage,createMessageDrafts,editorOptions,editorExtras,messageMeta};
});
