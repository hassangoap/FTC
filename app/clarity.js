(function () {
  'use strict';
  const doc=document,root=doc.documentElement,key='ftc-ui-clarity-v1',defaults={version:1,size:'standard',strong:false},sizes=['standard','large','larger'];
  let preferences={...defaults},dialog=null,returnFocus=null,scheduled=false,hintNumber=0;
  const hints=new WeakMap(),observed=new Set();
  function read(){try{const p=JSON.parse(localStorage.getItem(key));return p&&p.version===1?{version:1,size:sizes.includes(p.size)?p.size:'standard',strong:p.strong===true}:{...defaults};}catch{return {...defaults};}}
  function apply(save=false){
    root.dataset.displaySize=preferences.size;root.dataset.displayContrast=preferences.strong?'strong':'normal';
    if(dialog){dialog.querySelector('[name="display-size"]').value=preferences.size;dialog.querySelector('[name="display-contrast"]').checked=preferences.strong;dialog.querySelector('#clarity-status').textContent='يُطبّق العرض فورًا على النوافذ المفتوحة، وتبقى بياناتك المكتوبة كما هي.';}
    if(save){try{localStorage.setItem(key,JSON.stringify(preferences));}catch{if(dialog)dialog.querySelector('#clarity-status').textContent='تم تطبيق العرض لهذه النافذة. تعذّر حفظ الاختيار على الجهاز.';}}
    schedule();
  }
  function ensure(){
    if(dialog)return;dialog=doc.createElement('dialog');dialog.id='clarity-dialog';dialog.setAttribute('aria-labelledby','clarity-title');dialog.setAttribute('aria-describedby','clarity-description');
    dialog.innerHTML='<div class="modal-header"><div><h2 id="clarity-title">وضوح العرض</h2><p id="clarity-description">اختَر الحجم والتباين المناسبين لقراءتك.</p></div><button type="button" class="close" data-clarity-action="close" aria-label="إغلاق إعدادات العرض">×</button></div><div class="clarity-settings-body"><label class="field"><span>حجم النص</span><select name="display-size"><option value="standard">قياسي واضح</option><option value="large">كبير</option><option value="larger">أكبر</option></select></label><label class="clarity-contrast"><input type="checkbox" name="display-contrast"><span><b>تباين أقوى</b><small>نص أغمق وحدود أوضح للحقول والجداول</small></span></label><div class="clarity-preview"><b>معاينة القراءة</b><p>اسم الصنف · الكمية · الإجمالي</p><strong><bdi>١٢٣٫٤٥</bdi> <small>ج.م</small></strong></div><p id="clarity-status" role="status"></p></div><div class="modal-footer"><button type="button" class="button secondary" data-clarity-action="reset">العودة للعرض الافتراضي</button><button type="button" class="button primary" data-clarity-action="close">تم</button></div>';
    doc.body.append(dialog);
    dialog.addEventListener('change',event=>{if(event.target.name==='display-size')preferences.size=event.target.value;if(event.target.name==='display-contrast')preferences.strong=event.target.checked;apply(true);});
    dialog.addEventListener('cancel',event=>{event.preventDefault();close();});
    dialog.addEventListener('close',()=>{doc.getElementById('clarity-button')?.setAttribute('aria-expanded','false');if(returnFocus?.isConnected)returnFocus.focus();});
    apply();
  }
  function open(){if(!window.TechDeskERP?.user())return;ensure();if(dialog.open)return;returnFocus=doc.activeElement;apply();dialog.showModal();doc.getElementById('clarity-button')?.setAttribute('aria-expanded','true');dialog.querySelector('select').focus();}
  function close(){if(dialog?.open)dialog.close();}
  function scan(){
    scheduled=false;
    // Search and page changes replace tables; release their resize observations.
    for(const wrapper of observed)if(!wrapper.isConnected){resize.unobserve(wrapper);observed.delete(wrapper);}
    doc.querySelectorAll('.table-wrap').forEach(wrapper=>{
      if(wrapper.closest('#print-area'))return;
      if(resize&&!observed.has(wrapper)){resize.observe(wrapper);observed.add(wrapper);}
      const overflow=wrapper.clientWidth>0&&wrapper.scrollWidth>wrapper.clientWidth+2;let state=hints.get(wrapper);
      if(overflow&&!state){
        const hint=doc.createElement('p');hint.className='clarity-scroll-hint';hint.id='clarity-scroll-'+(++hintNumber);hint.textContent='اسحب الجدول أفقيًا لعرض باقي الأعمدة، أو استخدم أسهم لوحة المفاتيح بعد تحديده.';wrapper.after(hint);
        state={hint,tab:!wrapper.hasAttribute('tabindex'),description:wrapper.getAttribute('aria-describedby')||''};hints.set(wrapper,state);
      }
      if(state){state.hint.hidden=!overflow;if(overflow){if(state.tab)wrapper.tabIndex=0;wrapper.setAttribute('aria-describedby',[state.description,state.hint.id].filter(Boolean).join(' '));}else{if(state.tab)wrapper.removeAttribute('tabindex');if(state.description)wrapper.setAttribute('aria-describedby',state.description);else wrapper.removeAttribute('aria-describedby');}}
    });
  }
  function schedule(){if(scheduled)return;scheduled=true;requestAnimationFrame(scan);}
  const resize=typeof ResizeObserver==='function'?new ResizeObserver(schedule):null;
  doc.addEventListener('click',event=>{const target=event.target.closest('[data-clarity-action]');if(!target)return;event.preventDefault();switch(target.dataset.clarityAction){case 'open':open();break;case 'close':close();break;case 'reset':preferences={...defaults};apply(true);break;}});
  window.addEventListener('storage',event=>{if(event.key===key||event.key===null){preferences=read();apply();}});
  window.addEventListener('resize',schedule);
  new MutationObserver(schedule).observe(doc.body,{childList:true,subtree:true});
  preferences=read();apply();
})();
