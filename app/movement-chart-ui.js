(function(){
  'use strict';
  const M=window.TechDeskModel,C=window.TechDeskMovementChart,H=()=>window.TechDeskERP,$=id=>document.getElementById(id),esc=x=>H().escape(x);
  let owner='',days=7,mode='mixed',visible=[],selectedDate='',cached=null,cachedState=null,lastSignals='',generation=0;
  function reset(){generation++;owner='';days=7;mode='mixed';visible=[];selectedDate='';cached=null;cachedState=null;lastSignals='';}
  function snapshot(){
    const user=H()?.user();if(!user||!M.access.canView(user.role,'dashboard'))throw Error('سجّل الدخول لعرض حركة النشاط.');
    const identity=JSON.stringify([user.id,user.role]);
    if(identity!==owner){reset();owner=identity;visible=C.series(user.role).map(d=>d.key);}
    const state=H().state(),range=C.range(H().today(),days);
    if(!cached||cachedState!==state||cached.from!==range.from||cached.to!==range.to){cached=C.build(state,user.role,range.from,range.to);cachedState=state;if(!cached.rows.some(r=>r.date===selectedDate))selectedDate=cached.to;}
    return cached;
  }
  const button=(label,action,id='',style='secondary')=>H().button(label,'mc-'+action,id,style);
  function readout(data){
    const row=data.rows.find(r=>r.date===selectedDate),defs=C.selected(data,visible);
    return '<div class="movement-readout-title"><b>'+esc(selectedDate)+'</b><span>حركة اليوم وأرصدة نهايته</span></div><div class="movement-readout-values">'+defs.map(d=>'<div style="--series-color:'+d.color+'"><small>'+esc(d.label)+'</small><strong>'+H().cash(row[d.key])+'</strong><span>'+esc(d.kind==='flow'?'حركة هذا اليوم':'رصيد نهاية اليوم')+'</span></div>').join('')+'</div>'+button('فواتير بيع اليوم المحدد','documents','','secondary small');
  }
  function rowsTable(data){
    const defs=C.selected(data,visible);
    return '<details class="movement-data"><summary>جدول القيم اليومية · '+H().number(data.rows.length)+' يومًا</summary>'+H().table(['التاريخ',...defs.map(d=>esc(d.label))],data.rows.map(row=>'<tr><td><bdi>'+esc(row.date)+'</bdi></td>'+defs.map(d=>'<td>'+H().cash(row[d.key])+'</td>').join('')+'</tr>'))+'</details>';
  }
  function render(signals=''){
    const data=snapshot();lastSignals=signals;
    const index=data.rows.findIndex(r=>r.date===selectedDate),financial=data.financial;
    return '<section id="movement-chart" class="panel ext-dashboard movement-chart" aria-labelledby="movement-chart-title"><div class="panel-header"><div><span class="eyebrow">حركة النشاط</span><h2 id="movement-chart-title">'+(financial?'المبيعات والمشتريات والمديونيات':'حركة المبيعات')+'</h2><p class="panel-subtitle">'+(financial?'المبيعات والمشتريات قبل الضريبة بعد الخصم والمرتجعات · المدين والدائن رصيد نهاية اليوم':'صافي المبيعات بعد الخصم والمرتجعات، قبل الضريبة')+' · بالجنيه المصري</p></div><div class="dashboard-periods" role="group" aria-label="فترة رسم حركة النشاط">'+[7,30,90].map(n=>H().button(n+' يوم','ext-dashboard-days',String(n),n===days?'primary':'secondary').replace('<button ','<button aria-pressed="'+(n===days)+'" ')).join('')+'</div></div><div class="movement-summaries" role="group" aria-label="إظهار وإخفاء مؤشرات الرسم">'+data.series.map(d=>'<button type="button" data-action="mc-toggle" data-id="'+d.key+'" aria-pressed="'+visible.includes(d.key)+'" style="--series-color:'+d.color+'"><span class="movement-series-label"><i aria-hidden="true"></i>'+esc(d.label)+'</span><strong>'+H().cash(data.summary[d.key])+'</strong><small>'+esc(d.kind==='flow'?'إجمالي حركة الفترة':'الرصيد في '+data.to)+'</small><span class="movement-visibility">'+(visible.includes(d.key)?'ظاهر في الرسم':'اضغط للإظهار')+'</span></button>').join('')+'</div><div class="movement-toolbar"><label>نوع الرسم <select id="movement-chart-mode" aria-label="نوع الرسم">'+[['mixed','أعمدة وخطوط'],['line','خطوط'],['bar','أعمدة']].map(([value,label])=>'<option value="'+value+'"'+(value===mode?' selected':'')+'>'+label+'</option>').join('')+'</select></label><span><bdi>'+esc(data.from)+'</bdi> — <bdi>'+esc(data.to)+'</bdi></span>'+(financial?button('تصدير القيم CSV','export'):'')+'</div><div class="dashboard-analytics-body"><div class="dashboard-plot"><div id="movement-canvas" class="movement-canvas">'+C.plot(data,visible,mode,selectedDate)+'</div><div class="movement-day-control"><label for="movement-day-index">استعراض اليوم</label><input id="movement-day-index" type="range" min="0" max="'+(data.rows.length-1)+'" step="1" value="'+index+'" aria-valuetext="'+esc(selectedDate)+'"><bdi id="movement-day-label">'+esc(selectedDate)+'</bdi></div><div id="movement-readout" class="movement-readout" role="status" aria-live="polite">'+readout(data)+'</div><p class="movement-help">اضغط على يوم في الرسم أو حرّك المؤشر لاستعراض قيمه. اضغط على بطاقة مؤشر لإخفائه أو إظهاره. الخط المتقطع يوضح رصيد المديونية، وخط الصفر يفصل القيم السالبة.</p></div>'+(signals?'<aside class="dashboard-signals" aria-label="متابعة العمل">'+signals+'</aside>':'')+'</div>'+rowsTable(data)+'</section>';
  }
  function restoreFocus(element){
    if(!element)return;
    if(element.id){$(element.id)?.focus();return;}
    const root=$('movement-chart');if(!root)return;
    const matching=[...root.querySelectorAll('[data-action]')].find(node=>node.dataset.action===element.dataset?.action&&node.dataset.id===element.dataset?.id);matching?.focus();
  }
  function redraw(element){const root=$('movement-chart');if(!root)return;root.outerHTML=render(lastSignals);restoreFocus(element);}
  function showDay(data,element){
    const canvas=$('movement-canvas'),scroll=canvas?.scrollLeft||0;
    if(canvas){canvas.innerHTML=C.plot(data,visible,mode,selectedDate);canvas.scrollLeft=scroll;}
    if($('movement-readout'))$('movement-readout').innerHTML=readout(data);
    const index=data.rows.findIndex(r=>r.date===selectedDate),slider=$('movement-day-index');
    if(slider){slider.value=String(index);slider.setAttribute('aria-valuetext',selectedDate);}
    if($('movement-day-label'))$('movement-day-label').textContent=selectedDate;
    if(element?.classList?.contains('movement-hit'))$('movement-canvas')?.querySelector('[data-id="'+selectedDate+'"]')?.focus();
  }
  async function action(name,id,element){
    generation++;
    if(H()?.view()!=='dashboard'||$('modal')?.open)throw Error('افتح نظرة عامة وأغلق النموذج لعرض الرسم.');
    const previous=cached,data=snapshot();
    if(name==='documents'){await H().perform('ext-sales-day',selectedDate);return;}
    if(name==='period'){const n=Number(id);if(![7,30,90].includes(n))throw Error('فترة الرسم غير صحيحة.');days=n;cached=null;selectedDate='';redraw(element);return;}
    if(name==='toggle'){
      if(!data.series.some(d=>d.key===id))throw Error('هذا المؤشر غير متاح لصلاحيتك.');
      if(visible.includes(id)){if(visible.length===1)throw Error('اترك مؤشرًا واحدًا ظاهرًا على الأقل.');visible=visible.filter(key=>key!==id);}else visible.push(id);
      redraw(element);return;
    }
    if(name==='mode'){if(!['mixed','line','bar'].includes(id))throw Error('نوع الرسم غير صحيح.');mode=id;redraw(element);return;}
    if(name==='day'){
      if(!data.rows.some(r=>r.date===id))throw Error('اليوم خارج فترة الرسم.');selectedDate=id;
      if(previous!==data)redraw(element);else showDay(data,element);return;
    }
    if(name==='export'){
      if(!M.financial(H().user().role))throw Error('تصدير الرسم للمحاسب أو المدير.');
      const stamp=generation,identity=owner,context=JSON.stringify([days,mode,visible,selectedDate]);
      const valid=()=>generation===stamp&&owner===identity&&JSON.stringify([H().user()?.id,H().user()?.role])===identity&&H().view()==='dashboard'&&JSON.stringify([days,mode,visible,selectedDate])===context;
      if(!await H().refreshForReview(valid)||!valid())return;
      const fresh=snapshot();H().render();
      H().download('FTC-Movement-'+fresh.from+'_'+fresh.to+'.csv',C.csv(fresh,visible),'text/csv;charset=utf-8');return;
    }
    throw Error('أداة رسم غير صحيحة.');
  }
  function perform(name,id,element){action(name,id,element).catch(error=>H().toast(error.message,true));}
  document.addEventListener('change',event=>{if(event.target.id==='movement-chart-mode')perform('mode',event.target.value,event.target);});
  document.addEventListener('input',event=>{if(event.target.id==='movement-day-index'){try{const data=snapshot(),index=Number(event.target.value);if(Number.isInteger(index)&&data.rows[index])perform('day',data.rows[index].date,event.target);}catch(error){H().toast(error.message,true);}}});
  document.addEventListener('keydown',event=>{
    const target=event.target.closest?.('.movement-hit');if(!target||!['ArrowLeft','ArrowRight','Home','End','Enter',' '].includes(event.key))return;
    event.preventDefault();try{const data=snapshot(),at=data.rows.findIndex(r=>r.date===target.dataset.id),index=event.key==='Home'?0:event.key==='End'?data.rows.length-1:event.key==='ArrowLeft'?Math.max(0,at-1):event.key==='ArrowRight'?Math.min(data.rows.length-1,at+1):at;perform('day',data.rows[index].date,target);}catch(error){H().toast(error.message,true);}
  });
  window.TechDeskMovementChartUI={render,action,reset};
})();
