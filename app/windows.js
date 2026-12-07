(function(root,factory){if(typeof module==='object'&&module.exports)module.exports=factory();else root.TechDeskMultiWindow=factory();})(typeof globalThis!=='undefined'?globalThis:this,function(){
  'use strict';
  function create(H,env){
    env=env||window;const doc=env.document,$=id=>doc.getElementById(id),embedded=doc.documentElement.dataset.embedded==='true';
    const uid=()=>env.crypto.randomUUID?env.crypto.randomUUID():'pane-'+Date.now().toString(36)+'-'+Array.from(env.crypto.getRandomValues(new Uint32Array(2))).join('-');
    let bridge=null;try{if(embedded&&env.parent!==env&&env.parent.location.origin===env.location.origin)bridge=env.parent.TechDeskDesktop;}catch{}
    const paneId=bridge?.identify(env)||'',session=()=>embedded?(bridge?.session()||''):H.session();
    let userId='',pendingRevision=0,checking=false,queued=false,queuedForce=false,disposed=false,checkTimer=null;
    const valid=n=>Number.isSafeInteger(n)&&n>=0;
    function notice(){const waiting=pendingRevision>H.revision(),modal=$('modal')?.open;for(const [id,show]of [['window-sync-warning',waiting&&!modal],['window-draft-warning',waiting&&modal]]){const node=$(id);if(!node)continue;node.hidden=!show;if(show)node.innerHTML='<span>فيه تحديثات محفوظة في نافذة أخرى. '+(modal?'البيانات التي كتبتها باقية في هذه النافذة.':'')+'</span> '+H.button(modal?'تحميل التحديثات ومراجعة المسودة':'تحديث البيانات','window-refresh','','secondary small');}}
    function schedule(force=false){queuedForce=queuedForce||force;if(checkTimer||disposed)return;checkTimer=env.setTimeout(()=>{checkTimer=null;const f=queuedForce;queuedForce=false;check(f);},65);}
    async function check(force=false){
      if(!userId||!H.user()||H.blocked()||disposed)return;if(checking){queued=true;queuedForce=queuedForce||force;return;}checking=true;const requestedSession=session();
      try{const status=await H.api('changes');if(!H.user()||H.user().id!==userId||session()!==requestedSession)return;H.userUpdated(status.user);if(valid(status.revision)&&status.revision>H.revision())pendingRevision=Math.max(pendingRevision,status.revision);
        if(pendingRevision>H.revision()&&(force||!H.deferRefresh())&&!H.busy()){const data=await H.api('window-state');if(!H.user()||H.user().id!==userId||session()!==requestedSession)return;if(H.busy()||!force&&H.deferRefresh()){notice();return;}if(valid(data.revision)&&data.revision>=H.revision()){H.installState(data,force);if(data.revision>=pendingRevision)pendingRevision=0;}}
        notice();if(embedded)bridge?.updated(env);else{desktop.paint();for(const p of desktop.panes.values())if(!p.primary)p.api?.remote(status.revision);}
      }catch(error){if(error.status!==401&&H.user()&&force)H.toast('تعذر تحميل التحديثات. مدخلات النافذة الحالية باقية.',true);}finally{checking=false;if(queued){queued=false;schedule();}}
    }
    function remote(revision){if(valid(revision)&&revision>H.revision()){pendingRevision=Math.max(pendingRevision,revision);notice();schedule();}}
    function conflict(){pendingRevision=Math.max(pendingRevision,H.revision()+1);notice();schedule();}
    function setUser(){const next=H.user()&&!H.user().mustChangePassword?H.user().id:'';if(next!==userId){userId=next;pendingRevision=0;}return next;}
    function committed(){if(pendingRevision<=H.revision())pendingRevision=0;notice();if(embedded)bridge?.committed(env,H.revision());else desktop.committed(H.revision());}
    function modalChanged(){notice();if(embedded)bridge?.updated(env);else desktop.modalChanged();if(!$('modal').open&&pendingRevision>H.revision())schedule();}
    if(embedded){
      const api={view:H.view,dirty:H.hasDraft,revision:H.revision,remote,check,action:H.perform,search:H.search,query:H.query,busy:H.busy,allowClose:H.allowDiscard,taskReady:H.taskReady,task:H.performTask,updatePins:H.updatePins};
      return {isEmbedded:()=>true,isHost:()=>false,session,bind(){if(setUser()&&paneId){bridge.connect(env,api);bridge.updated(env);}notice();},open:view=>bridge?.open(view),access:()=>bridge?.access(),section:view=>bridge?.section(view),launch:(view,name)=>bridge?.launch(view,name),favoriteKeys:()=>bridge?.favoriteKeys()||[],navigate:view=>H.navigatePrimary(view),manager:()=>bridge?.manager(),focus:id=>bridge?.focus(id),close:()=>bridge?.close(paneId),currentView:H.view,committed,conflict,authChanged:()=>bridge?.authChanged(),modalChanged,stopped:()=>bridge?.stopped(),refresh:()=>check(true),pending:()=>pendingRevision>H.revision(),hasOpenDrafts:()=>false,activity:()=>bridge?.activity(env),authenticationLost:token=>bridge?.expired(token),failure:message=>bridge?.failure(env,message),announce:()=>bridge?.updated(env),dispose(){disposed=true;if(checkTimer)env.clearTimeout(checkTimer);}};
    }
    const desktop={panes:new Map(),active:'primary',serial:0,z:2,layout:'large',ready:false,drag:null};
    let stageObserver=null,stageFrame=null;
    function label(view){return H.pages().find(p=>p[0]===view)?.[1]||'مساحة العمل';}
    function allowed(view){return !!H.user()&&H.pages().some(p=>p[0]===view);}
    function mainPane(){return desktop.panes.get('primary');}
    function current(){return desktop.panes.get(desktop.active)||mainPane()||[...desktop.panes.values()][0];}
    function viewOf(p){return p?.primary?H.view():p?.api?.view()||p?.view||'dashboard';}
    function dirty(p){try{return p.primary?H.hasDraft():!!p.api?.dirty();}catch{return false;}}
    function node(tag,cls){const x=doc.createElement(tag);if(cls)x.className=cls;return x;}
    function bounds(){const canvas=$('mdi-canvas');return {w:Math.max(1,canvas.clientWidth),h:Math.max(1,$('mdi-stage').clientHeight)};}
    function geometry(p,b){const {w,h}=bounds(),minW=Math.min(370,w),minH=Math.min(270,h);p.bounds={x:Math.max(0,Math.min(b.x,w-minW)),y:Math.max(0,b.y),w:Math.min(w,Math.max(minW,b.w)),h:Math.max(minH,b.h)};p.bounds.x=Math.min(p.bounds.x,w-p.bounds.w);p.el.style.setProperty('--mdi-pane-height',p.bounds.h+'px');Object.assign(p.el.style,{left:p.bounds.x+'px',top:p.bounds.y+'px',width:p.bounds.w+'px',height:p.bounds.h+'px'});const needed=Math.max(h,...[...desktop.panes.values()].filter(a=>!a.minimized).map(a=>(a.bounds?.y||0)+(a.bounds?.h||0)+8));$('mdi-canvas').style.height=needed+'px';}
    function arrange(kind='large'){
      desktop.layout=kind;$('mdi-workspace').dataset.layout=kind;
      const visible=[...desktop.panes.values()].filter(p=>!p.minimized),{w,h}=bounds();$('mdi-canvas').style.height=h+'px';if(!visible.length){paint();return;}
      if(kind==='large'){visible.forEach(p=>{if(!p.maximized)p.restore=p.bounds?{...p.bounds}:{x:18,y:18,w:Math.max(370,w*.88),h:Math.max(270,h*.86)};p.maximized=true;p.el.classList.add('maximized');geometry(p,{x:0,y:0,w,h});});$('mdi-canvas').style.height=h+'px';$('mdi-stage').scrollTop=0;$('mdi-stage').scrollLeft=0;}
      else if(kind==='tile'){const cols=w>=900&&visible.length>1?2:1,rows=Math.ceil(visible.length/cols),cellH=Math.max(285,Math.floor((h-8)/rows)),cellW=Math.floor(w/cols);visible.forEach((p,i)=>{p.maximized=false;p.el.classList.remove('maximized');geometry(p,{x:(i%cols)*cellW+4,y:Math.floor(i/cols)*cellH+4,w:cellW-8,h:cellH-8});});}
      else visible.forEach((p,i)=>{p.maximized=false;p.el.classList.remove('maximized');const offset=(i%6)*24;geometry(p,{x:Math.min(offset,w/5),y:offset,w:Math.max(w*.82,w-145),h:Math.max(340,h-125)});});paint();
    }
    function chrome(){const p=current();if(!p)return;const v=viewOf(p);$('breadcrumb').textContent=label(v);doc.title=label(v)+' | FTC';try{env.history.replaceState(null,'','#'+v);}catch{}
      doc.querySelectorAll('#navigation a.nav-item').forEach(a=>{const active=a.getAttribute('href')==='#'+v;a.classList.toggle('active',active);if(active){a.setAttribute('aria-current','page');const group=a.closest('details');if(group&&!doc.body.classList.contains('sidebar-rail'))group.open=true;}else a.removeAttribute('aria-current');});
      if(!p.primary&&p.api){const field=p.frame.contentDocument?.getElementById('page-search'),area=p.frame.contentDocument?.getElementById('search-area');$('page-search').value=p.api.query?.()||'';if(field)$('page-search').placeholder=field.placeholder;$('search-area').hidden=!!area?.hidden;}else{$('page-search').value=H.query();$('search-area').hidden=['dashboard','settings'].includes(H.view());}
    }
    function paint(){if(!desktop.ready)return;const panes=[...desktop.panes.values()];$('window-count').textContent=H.number(panes.length);$('window-button').setAttribute('aria-label','الأقسام والنوافذ الداخلية: '+H.number(panes.length));$('mdi-empty').hidden=panes.some(p=>!p.minimized);
      for(const p of panes){const title=p.el.querySelector('.mdi-title');title.textContent=label(viewOf(p))+(p.primary?'':' · '+H.number(p.number));p.el.querySelector('.mdi-dirty').hidden=!dirty(p);p.el.classList.toggle('active',p.id===desktop.active);p.el.hidden=!!p.minimized;const maximize=p.el.querySelector('[data-mdi="maximize"]'),text=p.maximized?'استعادة حجم النافذة':'تكبير النافذة';maximize.setAttribute('aria-label',text);maximize.title=text;maximize.setAttribute('aria-pressed',String(p.maximized));}
      $('mdi-workspace').dataset.layout=desktop.layout;for(const kind of ['large','tile','cascade'])$('mdi-workspace').querySelector('[data-action="mdi-'+kind+'"]')?.setAttribute('aria-pressed',String(desktop.layout===kind));
      paintTabs(panes);
      if($('window-manager').open){const list=panes.map(p=>'<li><div><b>'+H.escape(label(viewOf(p)))+(p.primary?'':' · '+H.number(p.number))+'</b><span>'+(p.minimized?'مصغرة':dirty(p)?'بها بيانات لم تُحفظ':'جاهزة للعمل')+'</span></div>'+H.button('انتقال','window-focus',p.id,'secondary small')+'</li>').join('');if($('window-list').innerHTML!==list)$('window-list').innerHTML=list;}
      chrome();
    }
    function paintTabs(panes){
      const strip=$('mdi-tabs');
      const tabs=panes.map(p=>{
        const id=H.escape(p.id),title=H.escape(label(viewOf(p)))+(p.primary?'':' '+H.number(p.number));
        const active=p.id===desktop.active,draft=dirty(p),status=(draft?' · بيانات لم تُحفظ':'')+(p.minimized?' · مصغرة':'');
        return '<div class="mdi-tab'+(active?' active':'')+'"><button type="button" data-action="window-focus" data-id="'+id+'" aria-pressed="'+active+'" title="'+title+status+'">'+title+(draft?' •':'')+(p.minimized?' ▱':'')+'</button><button type="button" class="mdi-tab-close" data-action="mdi-close" data-id="'+id+'" aria-label="إغلاق '+title+'">×</button></div>';
      }).join('');
      if(strip.innerHTML===tabs)return;
      const focused=doc.activeElement;
      const tabFocus=strip.contains(focused)&&focused.dataset.action;
      strip.innerHTML=tabs;
      if(tabFocus){
        const replacement=[...strip.querySelectorAll('button')].find(b=>b.dataset.action===focused.dataset.action&&b.dataset.id===focused.dataset.id);
        (replacement||strip.querySelector('.active [data-action="window-focus"]')||$('window-button')).focus({preventScroll:true});
      }
    }
    function revealActiveTab(){
      const strip=$('mdi-tabs'),tab=strip.querySelector('.mdi-tab.active');
      if(!tab||strip.scrollWidth<=strip.clientWidth)return;
      const edge=strip.getBoundingClientRect(),item=tab.getBoundingClientRect();
      if(item.left<edge.left)strip.scrollLeft+=item.left-edge.left-2;
      else if(item.right>edge.right)strip.scrollLeft+=item.right-edge.right+2;
    }
    function focus(id,content=true){const p=desktop.panes.get(id);if(!p)return;if(p.minimized){p.minimized=false;if(['large','tile'].includes(desktop.layout))arrange(desktop.layout);}desktop.active=id;p.el.style.zIndex=String(++desktop.z);if(p.maximized){$('mdi-stage').scrollTop=0;$('mdi-stage').scrollLeft=0;}paint();revealActiveTab();if(content){if(p.primary){if($('modal').open)$('modal').querySelector('input,select,textarea,button')?.focus();else $('main').focus({preventScroll:true});}else p.frame.focus();}$('window-manager').close();}
    function minimize(id){const p=desktop.panes.get(id);if(!p)return;p.minimized=true;if(desktop.active===id){const other=[...desktop.panes.values()].find(x=>!x.minimized);desktop.active=other?.id||id;}if(desktop.layout==='tile')arrange('tile');const selected=current();if(selected&&!selected.minimized)focus(selected.id,false);else paint();}
    function restoreBounds(p){const {w,h}=bounds(),b=p.restore||{x:18,y:18,w:w*.88,h:h*.86},width=Math.min(w,Math.max(Math.min(370,w),b.w)),height=Math.min(h,Math.max(Math.min(270,h),b.h));return {x:Math.max(0,Math.min(b.x,w-width)),y:Math.max(0,Math.min(b.y,h-height)),w:width,h:height};}
    function maximize(id){const p=desktop.panes.get(id);if(!p)return;desktop.layout='manual';if(p.maximized){p.maximized=false;p.el.classList.remove('maximized');geometry(p,restoreBounds(p));}else{p.restore={...p.bounds};p.maximized=true;p.el.classList.add('maximized');geometry(p,{x:0,y:0,w:bounds().w,h:bounds().h});$('mdi-stage').scrollTop=0;}focus(id,false);}
    function close(id=desktop.active){const p=desktop.panes.get(id);if(!p)return;if((p.primary?H.busy():p.api?.busy())){H.toast('انتظر اكتمال الحفظ قبل إغلاق النافذة.',true);return;}if(dirty(p)&&!env.confirm('توجد بيانات لم تُحفظ في «'+label(viewOf(p))+'». هل تريد إغلاقها وتجاهل هذه البيانات؟'))return;
      if(p.primary){H.discardPrimary();p.el.hidden=true;p.closed=true;}else{p.api?.allowClose();env.clearTimeout(p.loadingTimer);p.el.remove();}desktop.panes.delete(id);const other=[...desktop.panes.values()].find(x=>!x.minimized)||[...desktop.panes.values()][0];desktop.active=other?.id||'';if(desktop.layout==='tile')arrange('tile');paint();if(other)focus(other.id,false);}
    function makePane(id,view,primary=false,pendingTask=null){
      const p={id,view,primary,pendingTask,number:primary?0:++desktop.serial,minimized:false,maximized:false,el:node('section','mdi-pane')};p.el.dataset.paneId=id;p.el.setAttribute('aria-label',label(view));p.el.innerHTML='<header class="mdi-titlebar" tabindex="0"><span class="mdi-title"></span><b class="mdi-dirty" title="بيانات لم تُحفظ" hidden>•</b><div class="mdi-controls"><button type="button" data-mdi="minimize" aria-label="تصغير النافذة">−</button><button type="button" data-mdi="maximize" aria-label="تكبير النافذة">□</button><button type="button" data-mdi="close" aria-label="إغلاق النافذة">×</button></div></header><div class="mdi-pane-body"></div><button type="button" class="mdi-resize" data-mdi="resize" aria-label="تغيير حجم النافذة"></button>';
      const body=p.el.querySelector('.mdi-pane-body');$('mdi-canvas').appendChild(p.el);desktop.panes.set(id,p);if(primary)desktop.primary=p;
      if(primary){p.el.classList.add('mdi-primary');body.appendChild($('main'));body.appendChild($('modal'));const shade=node('div','mdi-local-shade');body.insertBefore(shade,$('modal'));}
      else{p.frame=node('iframe','mdi-frame');p.frame.title=label(view);p.frame.setAttribute('sandbox','allow-scripts allow-same-origin allow-forms allow-modals allow-downloads');p.frame.referrerPolicy='no-referrer';p.frame.name='TechDeskPanel-'+id;const loading=node('div','mdi-loading');loading.textContent='جاري فتح '+label(view)+'…';body.append(loading,p.frame);p.frame.src='/panel.html#'+view;p.loadingTimer=env.setTimeout(()=>{if(!p.api)failure(p,'تعذر تجهيز هذه النافذة. أعد فتحها من القائمة.');},20000);}
      p.el.addEventListener('pointerdown',event=>{focus(id,false);const mode=event.target.closest('[data-mdi]')?.dataset.mdi;if(mode==='resize'||event.target.closest('.mdi-titlebar')&&!event.target.closest('button'))startDrag(p,event,mode==='resize');});
      p.el.querySelector('.mdi-titlebar').addEventListener('dblclick',event=>{if(!event.target.closest('button'))maximize(id);});
      p.el.addEventListener('click',event=>{const button=event.target.closest('[data-mdi]');if(!button||button.dataset.mdi==='resize')return;event.preventDefault();event.stopPropagation();({close,minimize,maximize}[button.dataset.mdi])?.(id);});
      p.el.querySelector('.mdi-resize').addEventListener('keydown',event=>{if(!event.key.startsWith('Arrow'))return;event.preventDefault();desktop.layout='manual';geometry(p,{...p.bounds,w:p.bounds.w+(event.key==='ArrowRight'?30:event.key==='ArrowLeft'?-30:0),h:p.bounds.h+(event.key==='ArrowDown'?30:event.key==='ArrowUp'?-30:0)});});return p;
    }
    function startDrag(p,event,resize){if(event.button!==0)return;if(p.maximized)maximize(p.id);desktop.layout='manual';desktop.drag={p,resize,x:event.clientX,y:event.clientY,b:{...p.bounds},target:event.target,pointer:event.pointerId};$('mdi-canvas').classList.add('mdi-dragging');event.preventDefault();event.target.setPointerCapture?.(event.pointerId);}
    function move(event){const d=desktop.drag;if(!d)return;const dx=event.clientX-d.x,dy=event.clientY-d.y;geometry(d.p,d.resize?{...d.b,w:d.b.w+dx,h:d.b.h+dy}:{...d.b,x:d.b.x+dx,y:Math.max(0,d.b.y+dy)});}
    function stop(){if(!desktop.drag)return;try{desktop.drag.target.releasePointerCapture(desktop.drag.pointer);}catch{}desktop.drag=null;$('mdi-canvas').classList.remove('mdi-dragging');paint();}
    function initialize(){
      if(desktop.ready)return;
      desktop.ready=true;
      const workspace=node('section','mdi-workspace');workspace.id='mdi-workspace';workspace.setAttribute('aria-label','مساحة النوافذ الداخلية');
      const layouts=[
        ['large','نافذة كبيرة','<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M3 8h18"/>'],
        ['tile','جنب بعض','<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M12 4v16"/>'],
        ['cascade','متراكبة','<rect x="3" y="8" width="13" height="13" rx="2"/><path d="M8 5a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2"/>']
      ].map(([id,title,icon])=>'<button type="button" class="button secondary small mdi-layout-button" data-action="mdi-'+id+'" aria-label="'+title+'" title="'+title+'"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" aria-hidden="true">'+icon+'</svg><span>'+title+'</span></button>').join('');
      workspace.innerHTML='<div class="mdi-toolbar"><nav id="mdi-tabs" class="mdi-tabs" aria-label="تبويبات النوافذ المفتوحة"></nav><div class="mdi-layout-controls" role="group" aria-label="ترتيب النوافذ">'+layouts+'</div></div><div id="mdi-stage" class="mdi-stage"><div id="mdi-canvas" class="mdi-canvas"><div id="mdi-empty" class="mdi-empty" hidden>اختر قسمًا من القائمة أو افتح نافذة داخلية جديدة.</div></div></div>';
      $('main').before(workspace);makePane('primary',H.view(),true);doc.body.classList.add('mdi-host');arrange('large');
      if(typeof env.ResizeObserver==='function'){stageObserver=new env.ResizeObserver(()=>{if(stageFrame!==null)return;stageFrame=env.requestAnimationFrame(()=>{stageFrame=null;if(disposed||!desktop.ready)return;if(['large','tile'].includes(desktop.layout))arrange(desktop.layout);else for(const p of desktop.panes.values())if(p.maximized)geometry(p,{x:0,y:0,w:bounds().w,h:bounds().h});revealActiveTab();});});stageObserver.observe($('mdi-stage'));}
      doc.addEventListener('pointermove',move);doc.addEventListener('pointerup',stop);env.addEventListener('resize',()=>{if(disposed||!desktop.ready)return;if(desktop.layout==='tile')arrange('tile');else for(const p of desktop.panes.values())if(p.maximized)geometry(p,{x:0,y:0,w:bounds().w,h:bounds().h});else geometry(p,p.bounds);revealActiveTab();});
    }
    function open(view,pendingTask=null){if(!allowed(view))throw Error('هذا القسم غير متاح لصلاحيتك');initialize();const p=makePane(uid(),view,false,pendingTask);arrange(['tile','cascade'].includes(desktop.layout)?desktop.layout:'large');focus(p.id,false);return p.id;}
    function navigate(view){if(!allowed(view))throw Error('هذا القسم غير متاح لصلاحيتك');const existing=[...desktop.panes.values()].find(p=>viewOf(p)===view);if(existing){focus(existing.id);return;}const primary=mainPane();if((desktop.panes.size<=1&&primary&&!H.hasDraft()&&!$('modal').open)||desktop.panes.size===0){if(!primary){const saved=$('mdi-canvas').querySelector('.mdi-primary');if(saved){saved.hidden=false;desktop.primary.minimized=false;desktop.primary.closed=false;desktop.panes.set('primary',desktop.primary);}else makePane('primary',H.view(),true);}focus('primary',false);H.navigatePrimary(view);arrange(['tile','cascade'].includes(desktop.layout)?desktop.layout:'large');paint();}else open(view);}
    function taskReady(p){return p&&!p.pendingTask&&(p.primary?H.taskReady?.():p.api?.taskReady?.());}
    function runTask(p,task){
      if(desktop.panes.get(p.id)!==p)return;
      const {view,name}=task;
      if(!taskReady(p)||viewOf(p)!==view||!H.canStartTask?.(view,name)){H.toast('تعذر فتح المهمة. اخترها مرة أخرى من الوصول السريع.',true);return;}
      (p.primary?H.performTask(view,name):p.api.task(view,name)).catch(error=>H.toast(error.message,true));
    }
    function launch(view,name){
      if(!allowed(view)||!H.canStartTask?.(view,name))throw Error('هذه المهمة غير متاحة لصلاحيتك.');
      initialize();
      const task={view,name}, selected=current(), primary=mainPane();
      const reusable=[selected,...desktop.panes.values()].find(p=>taskReady(p)&&viewOf(p)===view);
      if(reusable){focus(reusable.id);runTask(reusable,task);return;}
      if((desktop.panes.size===1&&taskReady(primary))||(desktop.panes.size===0&&H.taskReady?.())){
        navigate(view);runTask(mainPane(),task);return;
      }
      open(view,task);
    }
    function favoritesChanged(){for(const p of desktop.panes.values())if(!p.primary)p.api?.updatePins?.();}
    function manager(){if(!H.user())throw Error('سجّل الدخول أولًا');const select=$('window-section');select.innerHTML=H.pages().map(([id,title])=>'<option value="'+H.escape(id)+'">'+H.escape(title)+'</option>').join('');select.value=viewOf(current());H.directory?.();$('window-manager').showModal();paint();($('window-directory-search')||select).focus();}
    function failure(p,message){if(!p)return;p.pendingTask=null;const loading=p.el.querySelector('.mdi-loading');if(loading){loading.hidden=false;loading.textContent=message;}}
    function reset(){if(!desktop.ready)return;for(const p of [...desktop.panes.values()])if(!p.primary){p.api?.allowClose();env.clearTimeout(p.loadingTimer);p.el.remove();desktop.panes.delete(p.id);}const primary=mainPane();if(primary){primary.minimized=false;primary.closed=false;primary.el.hidden=false;}else{const saved=$('mdi-canvas').querySelector('.mdi-primary');if(saved){saved.hidden=false;desktop.primary.minimized=false;desktop.primary.closed=false;desktop.panes.set('primary',desktop.primary);}}desktop.active='primary';$('window-manager').close();$('main').inert=false;}
    desktop.paint=paint;desktop.modalChanged=()=>{const p=mainPane();if(p)p.el.classList.toggle('mdi-has-form',$('modal').open);$('main').inert=!!p&&$('modal').open;paint();};desktop.committed=revision=>{for(const p of desktop.panes.values())if(!p.primary)p.api?.remote(revision);};
    function identify(source){return [...desktop.panes.values()].find(p=>!p.primary&&p.frame.contentWindow===source);}
    env.TechDeskDesktop={identify:source=>identify(source)?.id||'',session,connect(source,api){const p=identify(source);if(!p||!H.user())return;p.api=api;env.clearTimeout(p.loadingTimer);p.el.querySelector('.mdi-loading').hidden=true;
      const task=p.pendingTask;p.pendingTask=null;
      if(task)Promise.resolve().then(()=>runTask(p,task));
    },updated(source){const p=identify(source);if(!p)return;if(p.api)p.view=p.api.view();paint();},committed(source,revision){if(!identify(source)||!valid(revision))return;remote(revision);for(const p of desktop.panes.values())if(!p.primary&&p.frame.contentWindow!==source)p.api?.remote(revision);paint();},open:view=>open(view),access:()=>H.openAccess?.(),section:navigate,launch,favoriteKeys:()=>H.favoriteKeys?.()||[],manager,focus,close,authChanged:()=>{schedule();for(const p of desktop.panes.values())p.api?.check();},stopped:()=>H.stopped(),activity(source){const p=identify(source);if(p){focus(p.id,false);H.activity();}},expired(token){if(token===session())H.expire();},failure(source,message){failure(identify(source),message);}};
    const timer=env.setInterval(()=>{if(userId){check();paint();for(const p of desktop.panes.values())p.api?.check();}},5000);
    env.addEventListener('focus',()=>{if(userId)schedule();});doc.addEventListener('visibilitychange',()=>{if(!doc.hidden&&userId)schedule();});
    return {isEmbedded:()=>false,isHost:()=>true,session,bind(){const previousUser=userId;if(setUser()){initialize();if(previousUser!==userId)arrange('large');desktop.modalChanged();}else reset();notice();},open:view=>open(view),navigate,access:()=>H.openAccess?.(),section:navigate,launch,favoritesChanged,manager,focus,close,currentView:()=>viewOf(current()),committed,conflict,authChanged:()=>env.TechDeskDesktop.authChanged(),modalChanged,stopped:()=>{for(const p of desktop.panes.values())p.api?.remote(H.revision()+1);},refresh:()=>check(true),pending:()=>pendingRevision>H.revision(),hasOpenDrafts:()=>[...desktop.panes.values()].some(dirty),ensurePrimary(){if(!mainPane()&&desktop.primary){desktop.primary.minimized=false;desktop.primary.el.hidden=false;desktop.panes.set('primary',desktop.primary);arrange(['tile','cascade'].includes(desktop.layout)?desktop.layout:'large');}focus('primary',false);},withinPrimary(view){if(!mainPane()&&desktop.primary){desktop.primary.minimized=false;desktop.primary.el.hidden=false;desktop.panes.set('primary',desktop.primary);}focus('primary',false);H.navigatePrimary(view);paint();},perform(name,id){const p=current();if(p&&!p.primary){p.api?.action(name,id)?.catch(error=>H.toast(error.message,true));return true;}return false;},search(value){const p=current();if(p&&!p.primary){p.api?.search(value);return true;}return false;},activity(){},authenticationLost:token=>env.TechDeskDesktop.expired(token),failure:()=>{},announce:paint,arrange,minimize,maximize,dispose(){disposed=true;stageObserver?.disconnect();if(stageFrame!==null)env.cancelAnimationFrame(stageFrame);env.clearInterval(timer);if(checkTimer)env.clearTimeout(checkTimer);reset();}};
  }
  return {create};
});
