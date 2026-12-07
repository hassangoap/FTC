(function () {
  'use strict';
  const M=window.TechDeskModel,$=id=>document.getElementById(id),H=()=>window.TechDeskERP;
  const formats={
    thermal50:{name:'ملصق حراري 50 × 30 مم',width:50,bars:10,perPage:1},
    thermal70:{name:'ملصق حراري 70 × 40 مم',width:70,bars:14,perPage:1},
    a4:{name:'ورقة A4 · ملصقات 60 × 30 مم',width:60,bars:10,perPage:24}
  };
  const maxCopies=100,maxBatch=240;
  const esc=x=>H().escape(x),num=x=>H().number(x);
  let selected=new Map(),matches=[];
  const active=()=>!!$('stock-label-editor')&&$('modal').open;
  const products=()=>H().state().products.filter(x=>!x.archived);
  function pick(id) {
    const p=products().find(x=>x.id===id);
    if(!p)throw Error('هذا الصنف غير متاح للطباعة.');
    const code=M.labelCode(p);
    if(!code)throw Error('أضف باركودًا قابلًا للطباعة في بطاقة الصنف.');
    if(M.resolveProduct(M.searchProducts(products(),code),code)?.id!==id)throw Error('الكود غير فريد. سجّل باركودًا مميزًا لهذا الصنف قبل الطباعة.');
    if(!selected.has(id)&&selected.size>=100)throw Error('الحد الأقصى ١٠٠ صنف في دفعة الملصقات.');
    if(!selected.has(id))selected.set(id,'1');
  }
  function remember() {
    for(const row of $('stock-label-selected').querySelectorAll('[data-label-product]')) {
      selected.set(row.dataset.labelProduct,row.querySelector('[name="label-copies"]').value);
    }
  }
  function count() {
    const sum=[...selected.values()].reduce((n,value)=>{
      try{return n+M.quantity(value);}catch{return n;}
    },0);
    $('stock-label-count').textContent=num(selected.size)+' صنف · '+num(sum)+' ملصق';
  }
  function selection() {
    const items=new Map(products().map(p=>[p.id,p]));
    $('stock-label-selected').innerHTML=[...selected].map(([id,copies])=>{
      const p=items.get(id);
      if(!p)return '';
      return '<div class="stock-label-row" data-label-product="'+esc(id)+'"><input type="hidden" name="label-product" value="'+esc(id)+'"><div><b>'+esc(p.name)+'</b><small class="mono"><bdi>'+esc(M.labelCode(p))+'</bdi></small></div><label><span>النسخ</span><input name="label-copies" inputmode="numeric" maxlength="3" value="'+esc(copies)+'" aria-label="عدد ملصقات '+esc(p.name)+'"></label>'+H().button('إزالة','labels-remove',id,'secondary small')+'</div>';
    }).join('')||'<p class="scope-note">أضف الأصناف التي تريد طباعتها من نتائج البحث.</p>';
    count();
  }
  function search() {
    matches=M.searchProducts(products(),$('stock-label-search').value);
    $('stock-label-results').innerHTML=matches.slice(0,30).map(p=>{
      const code=M.labelCode(p),added=selected.has(p.id);
      return '<button type="button" class="stock-label-match" data-action="labels-add" data-id="'+esc(p.id)+'"'+(!code||added?' disabled':'')+'><span><b>'+esc(p.name)+'</b><small>'+ (code?'<bdi>'+esc(code)+'</bdi>':'يحتاج باركودًا في بطاقة الصنف')+'</small></span><span aria-hidden="true">'+(added?'✓':'+')+'</span></button>';
    }).join('')||'<p class="scope-note">لا توجد أصناف مطابقة.</p>';
    $('stock-label-result-count').textContent=num(matches.length)+' نتيجة'+(matches.length>30?' · أول ٣٠، أكمل البحث':'');
  }
  function encoded(code,format,name) {
    const svg=document.createElementNS('http://www.w3.org/2000/svg','svg');
    window.JsBarcode(svg,code,{format:'CODE128',width:1,height:48,margin:0,marginLeft:10,marginRight:10,displayValue:false,background:'#fff',lineColor:'#000'});
    const width=parseFloat(svg.getAttribute('width'))*.25;
    if(!Number.isFinite(width)||width>format.width-4)throw Error('باركود «'+name+'» طويل على هذا المقاس. اختر مقاسًا أعرض أو اختصر الباركود.');
    svg.setAttribute('width',width+'mm');svg.setAttribute('height',format.bars+'mm');
    svg.setAttribute('preserveAspectRatio','none');svg.setAttribute('aria-hidden','true');
    return svg.outerHTML;
  }
  function preview() {
    remember();
    if(!selected.size)throw Error('اختر صنفًا واحدًا على الأقل.');
    if(typeof window.JsBarcode!=='function')throw Error('تعذّر تحميل طباعة الباركود؛ أعد فتح البرنامج.');
    const key=$('stock-label-format').value,format=formats[key];
    if(!Object.hasOwn(formats,key))throw Error('اختر مقاسًا صحيحًا.');
    const list=products(),items=new Map(list.map(p=>[p.id,p]));
    const specs=[...selected].map(([id,value])=>{
      const p=items.get(id),copies=M.quantity(value);
      if(!p)throw Error('أحد الأصناف لم يعد متاحًا. أعد فتح نموذج الطباعة.');
      if(copies>maxCopies)throw Error('يمكن طباعة ١٠٠ ملصق كحد أقصى لكل صنف في الدفعة.');
      const code=M.labelCode(p);
      if(!code||M.resolveProduct(M.searchProducts(list,code),code)?.id!==id)throw Error('راجع كود «'+p.name+'»؛ يجب أن يكون الباركود صالحًا وفريدًا.');
      return {p,copies,code};
    });
    const total=specs.reduce((sum,x)=>sum+x.copies,0);
    if(total>maxBatch)throw Error('دفعة الطباعة تتسع حتى ٢٤٠ ملصقًا. قلّل عدد النسخ.');
    const labels=specs.flatMap(({p,copies,code})=>{
      const barcode=encoded(code,format,p.name);
      const label='<article class="stock-label"><b class="stock-label-name">'+esc(p.name)+'</b>'+barcode+'<span class="stock-label-value" dir="ltr">'+esc(code)+'</span></article>';
      return Array(copies).fill(label);
    });
    const sheets=[];
    for(let i=0;i<labels.length;i+=format.perPage)sheets.push('<div class="stock-label-page">'+labels.slice(i,i+format.perPage).join('')+'</div>');
    try{sessionStorage.setItem('ftc-label-format',key);}catch{}
    H().showPrintPreview('ملصقات الباركود · '+num(total)+' ملصق','<p class="stock-label-instructions">'+esc(format.name)+' · اختر نفس مقاس الورق في الطابعة واطبع بالحجم الفعلي 100%.</p><section class="stock-label-sheet stock-label-'+key+'" aria-label="معاينة ملصقات الباركود">'+sheets.join('')+'</section>');
  }
  function open(ids) {
    if(!H().user()||!H().state())throw Error('سجّل الدخول أولًا.');
    if(typeof window.JsBarcode!=='function')throw Error('تعذّر تحميل طباعة الباركود؛ أعد فتح البرنامج.');
    selected=new Map();let ignored=0;
    for(const id of new Set(ids)){try{pick(id);}catch(error){if(ids.length===1)throw error;ignored++;}}
    let key='thermal50';
    try{const last=sessionStorage.getItem('ftc-label-format');if(Object.hasOwn(formats,last))key=last;}catch{}
    const formatOptions=Object.entries(formats).map(([id,x])=>'<option value="'+id+'"'+(key===id?' selected':'')+'>'+esc(x.name)+'</option>').join('');
    H().dialog('طباعة ملصقات الباركود','<div id="stock-label-editor"><div class="stock-label-config"><label class="field"><span>مقاس الملصق والورق</span><select id="stock-label-format" name="labelFormat">'+formatOptions+'</select></label><p>يستخدم الملصق الباركود المسجل، أو كود الصنف إن لم يُسجل باركود منفصل.</p></div>'+
      (ignored?'<p class="notice orange">لم يُضف '+num(ignored)+' صنف غير متاح للطباعة. راجع أكواد الأصناف أو حالتها.</p>':'')+
      '<div class="stock-label-layout"><section><h3>أضف أصنافًا</h3><label class="field"><span>الاسم أو الكود أو الباركود</span><input type="search" id="stock-label-search" autocomplete="off" maxlength="160" data-ephemeral="true" placeholder="ابحث أو امسح الباركود…"></label><small id="stock-label-result-count" role="status"></small><div id="stock-label-results" class="stock-label-results"></div></section><section><h3>الأصناف المختارة <small id="stock-label-count" role="status"></small></h3><div id="stock-label-selected"></div></section></div></div>',
      preview,'حدّد الأصناف وعدد النسخ ثم راجع الملصقات قبل الطباعة.',true,'معاينة الملصقات');
    selection();search();H().markFormBaseline();
  }
  function action(name,id) {
    if(name==='open')return open(id?[id]:[]);
    if(name==='purchase'){
      if(!M.financial(H().user()?.role))throw Error('هذه العملية للمحاسب أو المدير.');
      const receipt=H().state().ledger.purchases.find(x=>x.id===id);
      if(!receipt)throw Error('فاتورة الشراء غير موجودة.');
      return open(receipt.lines.map(x=>x.productId));
    }
    if(!active())return;
    remember();
    if(name==='add')pick(id);
    else if(name==='remove')selected.delete(id);
    else return;
    selection();search();$('stock-label-search').focus();
  }
  document.addEventListener('input',event=>{
    if(!active())return;
    if(event.target.id==='stock-label-search')search();
    if(event.target.name==='label-copies'){remember();count();}
  });
  document.addEventListener('keydown',event=>{
    if(!active()||event.key!=='Enter'||event.isComposing)return;
    if(event.target.id==='stock-label-search'){
      event.preventDefault();if(!M.normalize(event.target.value))return;
      const p=M.resolveProduct(matches,event.target.value);
      if(!p)return H().toast('اختر الصنف من النتائج؛ البحث ليس مطابقًا لصنف واحد.',true);
      try{action('add',p.id);event.target.value='';search();}catch(error){H().toast(error.message,true);}
    }else if(event.target.name==='label-copies'){event.preventDefault();$('stock-label-search').focus();}
  });
  window.TechDeskLabelsUI={action};
})();
