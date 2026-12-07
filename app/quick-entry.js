(function(root,factory){if(typeof module==='object'&&module.exports)module.exports=factory();else root.TechDeskQuickEntry=factory();})(typeof globalThis!=='undefined'?globalThis:this,function(){
  'use strict';
  // A second, pane-local form. Never replace or submit the document being edited.
  function create(H,env){
    env=env||window;const doc=env.document,M=H.model,E=H.escape;
    let dialog=null,form=null,shade=null,kind='',owner=0,baseline='',working=false,returnFocus=null,purchaseProduct=false;
    const node=id=>doc.getElementById(id),snapshot=()=>form?JSON.stringify([...form.querySelectorAll('input,select,textarea')].map(el=>[el.name,el.value])):'';
    const open=()=>!!dialog?.open,dirty=()=>open()&&snapshot()!==baseline;
    function validOwner(){return H.owner()===owner&&H.documentOpen()&&H.canOpen(kind);}
    function error(message){node('quick-entry-error').textContent=message;node('quick-entry-error').hidden=false;node('quick-entry-error').scrollIntoView({block:'nearest'});}
    function setWorking(value){working=value;for(const el of form.querySelectorAll('input,select,textarea,button'))el.disabled=value;dialog.setAttribute('aria-busy',String(value));if(!value)matches();H.changed();}
    function close(force=false){
      if(!open()||working&&!force)return;
      dialog.close();working=false;dialog.setAttribute('aria-busy','false');node('modal').inert=false;shade?.remove();shade=null;form.innerHTML='';baseline='';kind='';H.changed();
      if(returnFocus?.isConnected&&!returnFocus.disabled)returnFocus.focus({preventScroll:true});returnFocus=null;
    }
    function cancel(){if(!working&&(!dirty()||env.confirm('توجد بيانات في الإضافة السريعة لم تُحفظ. تجاهلها والرجوع للنموذج؟')))close();}
    function ensure(){
      if(dialog)return;
      dialog=doc.createElement('dialog');dialog.id='quick-entry';dialog.className='quick-entry-dialog';dialog.setAttribute('aria-labelledby','quick-entry-title');dialog.setAttribute('aria-describedby','quick-entry-description');
      form=doc.createElement('form');form.id='quick-entry-form';form.noValidate=true;dialog.appendChild(form);
      form.addEventListener('submit',event=>{event.preventDefault();event.stopPropagation();save();});
      form.addEventListener('click',event=>{const button=event.target.closest('[data-quick]');if(!button)return;event.preventDefault();event.stopPropagation();if(working)return;
        if(button.dataset.quick==='cancel')cancel();
        if(button.dataset.quick==='refresh')refresh();
        if(button.dataset.quick==='existing'){try{if(!validOwner())throw Error('أغلق الإضافة وأعد فتح النموذج.');if(kind==='customer')H.selectCustomer(button.dataset.id);else if(kind==='supplier')H.selectSupplier(button.dataset.id);else H.addProduct(button.dataset.id);close();}catch(e){error(e.message);}}
      });
      // Rebuilding suggestions on text-field blur can remove the button between
      // pointerdown and click. Text suggestions already update on input.
      for(const type of ['input','change'])form.addEventListener(type,event=>{event.stopPropagation();if(type==='input'||event.target.tagName==='SELECT')matches();H.changed();});
      dialog.addEventListener('cancel',event=>{event.preventDefault();event.stopPropagation();cancel();});
      dialog.addEventListener('keydown',event=>{
        event.stopPropagation();H.activity();
        if(event.key==='Escape'){event.preventDefault();cancel();}
        if(event.key==='Tab'){const items=[...dialog.querySelectorAll('button,input,select,textarea')].filter(el=>!el.disabled&&el.getClientRects().length);const first=items[0],last=items[items.length-1];if(event.shiftKey&&event.target===first){event.preventDefault();last?.focus();}else if(!event.shiftKey&&event.target===last){event.preventDefault();first?.focus();}}
      });
    }
    function matches(){
      if(!open()||working)return;
      const p=Object.fromEntries(new env.FormData(form)),name=M.searchKey(p.name||''),phone=M.normalize(p.phone||'').replace(/\D/g,''),sku=M.codeKey(p.sku),barcode=M.codeKey(p.barcode),contact=kind!=='product';
      const contacts=kind==='supplier'?H.state().ledger.suppliers:H.state().customers;
      const list=contact?contacts.filter(x=>(name&&M.searchKey(x.name).includes(name))||(phone.length>=3&&M.normalize(x.phone).replace(/\D/g,'').includes(phone))):H.state().products.filter(x=>(name&&M.searchKey(x.name).includes(name))||[sku,barcode].some(code=>code&&[x.sku,x.barcode].some(known=>M.codeKey(known).includes(code))));
      node('quick-entry-matches').innerHTML=list.length?'<p class="inline-hint">قد يكون السجل موجودًا بالفعل؛ يمكنك اختياره مباشرة.</p>'+list.slice(0,5).map(x=>{
        const available=contact||!x.archived&&H.canAttachProduct(x.id),details=contact?x.phone:x.sku+(x.archived?' · مؤرشف':available?'':' · لا توجد كمية إضافية في مخزن الفاتورة');
        return '<div class="quick-existing"><span><b>'+E(x.name)+'</b><small>'+E(details||'')+'</small></span><button type="button" class="button secondary small" data-quick="existing" data-id="'+E(x.id)+'"'+(available?'':' disabled')+'>'+(kind==='customer'?'اختيار العميل الموجود':kind==='supplier'?'اختيار المورد الموجود':'استخدام الصنف الموجود')+'</button></div>';
      }).join(''):'';
    }
    function show(type){
      if(open())return;
      if(!H.canOpen(type))throw Error('الإضافة غير متاحة في هذا النموذج أو لحسابك.');
      ensure();kind=type;owner=H.owner();returnFocus=doc.activeElement;purchaseProduct=type==='product'&&H.productContext?.()==='purchase';
      const term=H.search(type).trim(),contact=type!=='product',phone=contact&&/^[+\d٠-٩۰-۹() .-]+$/.test(term),code=type==='product'&&/\d/.test(M.normalize(term))&&!/\s/.test(term);
      const fields=contact?H.field(type==='supplier'?'اسم المورد *':'اسم العميل *','name',phone?'':term,'text','','maxlength="'+(type==='supplier'?160:120)+'" required autocomplete="name"')+H.field('رقم الهاتف','phone',phone?term:'','text','','maxlength="50" inputmode="tel" dir="ltr" autocomplete="tel"')+(type==='supplier'?H.field('التسجيل الضريبي','taxId','','text','','maxlength="30"')+H.field('العنوان','address','','text','full','maxlength="500"'):'')+H.textarea(type==='supplier'?'ملاحظات المورد':'ملاحظات العميل','note','','full',1000):
        H.field('اسم الصنف *','name',code?'':term,'text','full','maxlength="160" required')+H.field('كود الصنف','sku',code?M.normalize(term):'','text','','maxlength="60" dir="ltr" placeholder="يُولّد تلقائيًا عند تركه فارغًا"')+H.field('الباركود (اختياري)','barcode','','text','','maxlength="60" dir="ltr" autocomplete="off"')+H.select('القسم','department',Object.entries(M.departments),H.department())+H.field('التصنيف *','category','عام','text','','maxlength="80" required')+H.field('الوحدة *','unit','قطعة','text','','maxlength="30" required')+H.field(purchaseProduct?'سعر البيع (اختياري)':'سعر البيع (ج.م) *','price','','text','','inputmode="decimal"'+(purchaseProduct?' placeholder="يمكن تحديده لاحقًا"':' required'))+H.field(purchaseProduct?'تكلفة الشراء / الوحدة *':'تكلفة الوحدة (ج.م) *','cost','','text','','inputmode="decimal" required')+H.field(purchaseProduct?'كمية الشراء *':'الرصيد الافتتاحي *','stock','','text','','inputmode="numeric" required')+H.field('تنبيه نقص المخزون','low','1','text','','inputmode="numeric"')+'<p class="notice full">المخزن: <b>'+E(H.warehouse().name)+'</b>. '+(purchaseProduct?'يُسجل الصنف بدون رصيد افتتاحي. تُضاف كمية الشراء وتكلفتها عند حفظ فاتورة الشراء.':'الكمية رصيد افتتاحي، وتُسجل قيمتها محاسبيًا مقابل رأس المال. للمشتريات الفعلية استخدم فاتورة شراء.')+'</p>';
      const title=type==='customer'?'عميل جديد':type==='supplier'?'مورد جديد للشراء':purchaseProduct?'صنف جديد للشراء':'صنف جديد للفاتورة',saveLabel=type==='customer'?'حفظ العميل واختياره':type==='supplier'?'حفظ المورد واختياره':purchaseProduct?'حفظ الصنف وإضافته للشراء':'حفظ الصنف وإضافته للفاتورة';
      form.innerHTML='<div class="modal-header"><div><h2 id="quick-entry-title">'+title+'</h2><p id="quick-entry-description">احفظ السجل واستخدمه في النموذج الحالي.</p></div><button type="button" class="close" data-quick="cancel" aria-label="إغلاق الإضافة السريعة">×</button></div><div class="modal-content"><p class="inline-hint">الحفظ هنا يضيف السجل إلى قائمته فورًا. المستند الحالي يُحفظ بخطوة مستقلة بعد المراجعة.</p><div class="form-grid">'+fields+'</div><div id="quick-entry-matches" aria-live="polite"></div><p id="quick-entry-error" class="form-error" role="alert" hidden></p></div><div class="modal-footer"><button type="button" class="text-button" data-quick="refresh">تحميل أحدث البيانات</button><button type="button" class="button secondary" data-quick="cancel">رجوع</button><button type="submit" class="button primary" id="quick-entry-save">'+saveLabel+'</button></div>';
      const host=H.isHost();(host?node('modal').parentElement:doc.body).appendChild(dialog);node('modal').inert=true;
      if(host){shade=doc.createElement('div');shade.className='quick-entry-shade';dialog.before(shade);dialog.show();}else dialog.showModal();
      baseline=snapshot();matches();H.changed();form.elements.name.focus();
    }
    function generatedSku(){let sku;do{const random=env.crypto.randomUUID?env.crypto.randomUUID().slice(0,8):Array.from(env.crypto.getRandomValues(new Uint8Array(4)),x=>x.toString(16).padStart(2,'0')).join('');sku='TD-'+new Date().toISOString().slice(0,10).replace(/-/g,'')+'-'+random;}while(H.state().products.some(x=>x.sku.toLowerCase()===sku.toLowerCase()));return sku;}
    async function save(){
      if(working||!open())return;
      try{
        if(!validOwner())throw Error('أغلق الإضافة وأعد فتح النموذج.');
        const p=Object.fromEntries(new env.FormData(form));
        if(!p.name.trim())throw Error(kind==='customer'?'اكتب اسم العميل.':'اكتب اسم الصنف.');
        let payload=p,draft;
        if(kind==='product'){
          if(!H.hasProductRoom())throw Error('الحد الأقصى ١٠٠ صنف في الفاتورة. احذف سطرًا قبل إضافة صنف جديد.');
          const sku=M.normalize(p.sku)||generatedSku();
          if(H.state().products.some(x=>M.normalize(x.sku).toLowerCase()===sku.toLowerCase()))throw Error('الكود مسجل بالفعل؛ اختر الصنف الموجود أو اكتب كودًا مختلفًا.');
          draft=purchaseProduct?{cost:M.amount(p.cost),qty:M.quantity(p.stock)}:undefined;payload={...p,sku,price:purchaseProduct&&!p.price.trim()?0:M.amount(p.price),priceSet:purchaseProduct?!!p.price.trim():true,cost:purchaseProduct?0:M.amount(p.cost),stock:purchaseProduct?0:M.quantity(p.stock),low:M.quantity(p.low,true),warehouseId:H.warehouse().id};
        }
        setWorking(true);const savedKind=kind,savedOwner=owner,id=await H.execute(savedKind,payload,savedKind==='customer'?'تم حفظ العميل':savedKind==='supplier'?'تم حفظ المورد':'تم حفظ الصنف');
        if(!open()||owner!==savedOwner)return;
        if(validOwner()){if(savedKind==='customer')H.selectCustomer(id);else if(savedKind==='supplier')H.selectSupplier(id);else H.addProduct(id,draft);}
        working=false;close();
      }catch(e){if(open())error(e.message);}finally{if(open())setWorking(false);else working=false;}
    }
    async function refresh(){
      if(working)return;
      try{setWorking(true);await H.refresh(owner);if(open()&&validOwner()){node('quick-entry-error').hidden=true;H.toast('تم تحميل أحدث البيانات. مدخلات النموذجين محفوظة؛ راجعها ثم احفظ.');}}
      catch(e){if(open())error(e.message);}finally{if(open())setWorking(false);else working=false;}
    }
    return {show,close,open,dirty,working:()=>working};
  }
  return {create};
});
