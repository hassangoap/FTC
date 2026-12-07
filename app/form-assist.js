(function(root,factory){
  if(typeof module==='object'&&module.exports)module.exports=factory(require('./model.js'));
  else root.TechDeskFormAssist=factory(root.TechDeskModel);
})(typeof globalThis!=='undefined'?globalThis:this,function(M){
  'use strict';
  function numberField(type,attrs=''){
    if(type!=='number')return {type,attrs};
    const mode=/\binputmode\s*=/.test(attrs)?'':(' inputmode="'+(/\bstep\s*=\s*["'](?:any|[^"']*\.)/.test(attrs)?'decimal':'numeric')+'"');
    return {type:'text',attrs:attrs+' data-number-field="true"'+mode};
  }
  function normalizeValues(values,fields){
    const result={...values};
    for(const name of new Set(fields))if(Object.hasOwn(result,name)&&typeof result[name]==='string')result[name]=M.normalize(result[name]);
    return result;
  }
  function create(win,options){
    const doc=win.document,$=id=>doc.getElementById(id),read=()=>options.read();
    let owner='',root=null,caption=null,captionHidden=false,error=null,highlight=null,highlightTimer=0;
    const visible=el=>!!el&&!el.disabled&&el.type!=='hidden'&&!el.closest('[hidden]')&&!!el.getClientRects().length;
    function controls(selector){return [...($('modal-content')?.querySelectorAll(selector)||[])].filter(visible);}
    function named(names){for(const name of names){const el=controls('[name="'+name+'"]')[0];if(el&&!el.readOnly)return el;}return null;}
    function find(selector){return controls(selector)[0]||null;}
    function first(){return controls('input:not([readonly]),select,textarea:not([readonly])')[0]||null;}
    function invalidRow(){
      const row=find('.invalid-line,.stock-row-error,.finance-entry-error');if(!row)return null;
      for(const [name,parse]of [['line-qty',v=>M.quantity(v)],['line-price',v=>M.amount(v)],['stock-qty',v=>M.quantity(v)],['stock-cost',v=>M.amount(v)],['stock-actual',v=>M.quantity(v,true)],['erp-debit',v=>M.amount(v||'0')],['erp-credit',v=>M.amount(v||'0')]]){
        const el=row.querySelector('[name="'+name+'"]');if(!visible(el)||el.readOnly)continue;try{parse(el.value);}catch{return el;}
      }
      return [...row.querySelectorAll('input:not([readonly]),select')].find(visible)||null;
    }
    function targetFor(message){
      const text=String(message||'');
      if(/اسم.*عميل/.test(text))return named(['newCustomerName','name']);
      if(/العمر|الشهور/.test(text))return named(['lifeMonths']);
      if(/مرجع/.test(text))return named(['paymentReference','reference']);
      if(/خصم/.test(text))return named(['discount']);
      if(/ضريب/.test(text))return named(['taxRate','annualRate']);
      if(/تاريخ|فترة.*مفتوحة|استحقاق/.test(text))return named(['date','dueDate','expectedDate']);
      if(/بيان|سبب|ملاحظة/.test(text))return named(['amendmentReason','reason','memo','note']);
      if(/اختر.*مورد|حدد.*مورد|المورد غير|اختيار.*مورد/.test(text))return find('#stock-supplier-search')||named(['supplierId','partyId']);
      if(/عميل.*مسجل|حدّد.*عميل|حدد.*عميل|اختر.*عميل/.test(text))return find('#customer-search')||named(['customerId','partyId']);
      if(/أضف.*(?:منتج|صنف|أصناف)|اختر.*صنف/.test(text))return find('#invoice-search,#stock-search,#ops-item-search,#erp-item-search');
      const row=invalidRow();if(row)return row;
      if(/رصيد.*تغير|الرصيد.*نافذة|أعد.*عد/.test(text)){const reset=find('.stock-row-stale [data-action="sw-count-reset"]');if(reset)return reset;}
      if(/كمية|الكمية|رصيد|العدد|عدد/.test(text))return named(['line-qty','stock-qty','stock-actual','stock','quantity','qty']);
      if(/سعر|تكلفة|التكلفة|تسعير/.test(text))return named(['line-price','stock-cost','price','cost']);
      if(/مدين|دائن|متوازن|مبالغ القيد/.test(text))return named(['erp-debit','erp-credit']);
      if(/مدفوع|دفع|سداد|تحصيل|مبلغ|مبالغ/.test(text)){for(const name of ['discount','taxRate','amount','cost','price','residual','openingDep','annualRate']){const el=named([name]);if(!el||el.readOnly||name==='price'&&!el.value.trim())continue;try{M.amount(el.value);}catch{return el;}}return named(['amount','erp-debit','erp-credit']);}
      if(/كود/.test(text))return named(['sku','code']);
      if(/اسم/.test(text))return named(['name','title']);
      if(/الهاتف|تليفون/.test(text))return named(['phone','newCustomerPhone']);
      const back=find('[data-action="invoice-edit-review"],[data-action="sw-edit-review"],[data-action="erp-review-back"],[data-action="ext-edit-review"],[data-action="ops-review-back"]');
      return back||first();
    }
    function ensure(){
      if(root?.isConnected)return root;
      const footer=$('submit-modal')?.closest('.modal-footer');if(!footer)return null;
      caption=[...footer.children].find(el=>el.tagName==='SPAN')||null;
      if(caption){captionHidden=caption.hidden;caption.hidden=true;}
      root=doc.createElement('div');root.id='form-assist';root.className='form-assist';
      root.innerHTML='<div class="form-assist-copy"><span id="form-assist-status" role="status" aria-live="polite"></span><small id="form-assist-step"></small></div><button type="button" class="button secondary small" data-form-assist="focus">اذهب للمطلوب</button><span class="form-assist-shortcut" title="تنفيذ الخطوة الحالية مرة واحدة"><kbd>Ctrl</kbd> + <kbd>Enter</kbd></span>';
      footer.prepend(root);return root;
    }
    function clearHighlight(){if(highlight)highlight.classList.remove('form-assist-target');highlight=null;win.clearTimeout(highlightTimer);}
    function reset(){
      clearHighlight();error=null;owner='';root?.remove();root=null;
      if(caption?.isConnected)caption.hidden=captionHidden;caption=null;
      $('modal-form')?.removeAttribute('aria-busy');$('submit-modal')?.removeAttribute('aria-busy');
    }
    function sync(){
      const s=read();if(!s.active){reset();return;}
      if(owner!==s.owner){error=null;owner=s.owner;}
      const node=ensure();if(!node)return;
      const displayError=$('form-error');if(error?.owner===s.owner&&error.status===409&&error.revision!==s.revision){if(displayError)displayError.hidden=true;error=null;}const reason=(displayError&&!displayError.hidden?displayError.textContent:'')||s.reason||'';
      const status=s.busy?'جارٍ تنفيذ الخطوة الحالية…':reason||'راجع البيانات قبل المتابعة.';
      if($('form-assist-status').textContent!==status)$('form-assist-status').textContent=status;
      const step='الخطوة الحالية: '+s.caption;if($('form-assist-step').textContent!==step)$('form-assist-step').textContent=step;
      node.classList.toggle('is-blocked',!!reason);node.classList.toggle('is-working',!!s.busy);
      const focus=node.querySelector('[data-form-assist="focus"]');focus.hidden=!reason||!!(error?.owner===s.owner&&!error.recoverable&&displayError&&!displayError.hidden);focus.disabled=!!s.busy;
      $('modal-form').setAttribute('aria-busy',s.busy?'true':'false');$('submit-modal').setAttribute('aria-busy',s.busy?'true':'false');
    }
    function focusProblem(){
      const s=read();if(!s.active||s.busy)return false;
      const formError=$('form-error'),message=formError&&!formError.hidden?formError.textContent:s.reason;
      const el=targetFor(message)||find('[data-action="invoice-edit-review"],[data-action="sw-edit-review"],[data-action="erp-edit-review"],[data-action="ext-edit-review"]')||first();if(!el)return false;
      clearHighlight();el.focus({preventScroll:true});el.scrollIntoView({block:'center',inline:'nearest'});el.classList.add('form-assist-target');highlight=el;highlightTimer=win.setTimeout(clearHighlight,1800);return true;
    }
    function onError(value){
      const s=read();if(!s.active)return;error={owner:s.owner,revision:s.revision,status:value.status,recoverable:![401,403,409].includes(value.status)};sync();
    }
    function onEdit(event){
      if(!$('modal-form')?.contains(event.target))return;
      const s=read();if(!s.active||s.busy)return;
      if(error?.owner===s.owner&&error.recoverable){const el=$('form-error');if(el)el.hidden=true;error=null;}
      sync();
    }
    doc.addEventListener('input',onEdit);doc.addEventListener('change',onEdit);
    doc.addEventListener('click',event=>{const button=event.target.closest?.('[data-form-assist="focus"]');if(!button||!root?.contains(button))return;event.preventDefault();focusProblem();});
    doc.addEventListener('keydown',event=>{
      if(!event.ctrlKey||event.metaKey||event.altKey||event.shiftKey||event.key!=='Enter'||event.isComposing)return;
      if(!$('modal-form')?.contains(event.target))return;
      const s=read();if(!s.active)return;
      event.preventDefault();event.stopPropagation();if(s.busy||event.repeat)return;
      if($('submit-modal').disabled){focusProblem();return;}
      $('modal-form').requestSubmit($('submit-modal'));
    },true);
    return {sync,reset,error:onError,focusProblem,focusFirst:()=>{const el=first();if(el){el.focus();return true;}return false;}};
  }
  return {numberField,normalizeValues,create};
});
