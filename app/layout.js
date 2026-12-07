(function(root,factory){if(typeof module==='object'&&module.exports)module.exports=factory();else root.TechDeskLayout=factory();})(typeof globalThis!=='undefined'?globalThis:this,function(){
  'use strict';
  // Device-only presentation preferences. Business data and document DOM stay intact.
  function create(H,env){
    env=env||window;const doc=env.document,$=id=>doc.getElementById(id),key='techdesk-ui-density';
    let density='comfortable';
    try{if(env.localStorage.getItem(key)==='compact')density='compact';}catch{}
    function apply(){
      doc.documentElement.dataset.density=density;
      const control=$('layout-density-button'),label=$('layout-density-label');
      if(label)label.textContent=density==='compact'?'عرض مكثف':'عرض مريح';
      if(control){control.setAttribute('aria-pressed',String(density==='compact'));control.setAttribute('aria-label','طريقة العرض: '+(density==='compact'?'مكثف. اضغط للعرض المريح.':'مريح. اضغط للعرض المكثف.'));control.title=control.getAttribute('aria-label');}
    }
    function toggle(){density=density==='compact'?'comfortable':'compact';apply();try{env.localStorage.setItem(key,density);}catch{}return density;}
    function directory(reset=true){
      const target=$('window-directory'),input=$('window-directory-search');if(!target||!input)return;
      if(reset)input.value='';
      const term=H.searchKey(input.value),tokens=term.split(/\s+/).filter(Boolean),pages=H.pages(),visible=new Map(pages.map(x=>[x[0],x]));let count=0;
      const groups=[['home','الرئيسية والمتابعة','grid',['dashboard','notifications']],...H.groups];
      const content=groups.map(([id,title,icon,keys])=>{
        const matches=keys.filter(k=>visible.has(k)&&tokens.every(t=>H.searchKey(title+' '+visible.get(k)[1]).includes(t)));count+=matches.length;
        return matches.length?'<section class="directory-group" data-directory-group="'+H.escape(id)+'"><h3>'+H.icon(icon)+H.escape(title)+'<small>'+H.number(matches.length)+'</small></h3><div class="directory-items">'+matches.map(k=>{const [,label,name]=visible.get(k);return '<button type="button" class="directory-item'+(k===H.currentView()?' is-current':'')+'" data-action="window-open-section" data-id="'+H.escape(k)+'" aria-label="فتح '+H.escape(label)+' في نافذة داخلية"><span class="directory-icon">'+H.icon(name)+'</span><span>'+H.escape(label)+'</span><span class="directory-arrow" aria-hidden="true">←</span></button>';}).join('')+'</div></section>':'';
      }).join('');
      target.innerHTML=content||'<div class="directory-empty"><b>لا يوجد قسم بهذا الاسم</b><p>اكتب جزءًا من اسم القسم، أو امسح البحث لعرض كل الأقسام المتاحة.</p></div>';
      if($('window-directory-count'))$('window-directory-count').textContent=H.number(count)+' قسم متاح';
    }
    $('window-directory-search')?.addEventListener('input',()=>directory(false));
    $('window-directory-search')?.addEventListener('keydown',event=>{
      if(event.key==='Escape'&&event.target.value){event.preventDefault();event.stopPropagation();event.target.value='';directory(false);}
      if(event.key==='Enter'){event.preventDefault();event.stopPropagation();const items=[...$('window-directory').querySelectorAll('[data-action="window-open-section"]')];if(items.length===1)items[0].click();else items[0]?.focus();}
    });
    env.addEventListener('storage',event=>{if(event.key===key||event.key===null){density=event.newValue==='compact'?'compact':'comfortable';apply();}});
    apply();return {toggle,directory,density:()=>density};
  }
  return {create};
});
