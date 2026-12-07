(function(){
  'use strict';
  const M=window.TechDeskModel,F=window.TechDeskReportFormat,H=()=>window.TechDeskERP,$=id=>document.getElementById(id),e=v=>H().escape(v);
  const accounting=['reports','accounting','purchasing','treasury','warehouses','orders'],main=['sales','products','customers','expenses'],enterprise=['assets','costcenters','payroll','compliance'];
  let generation=0,current=null,working=false;
  const allowed=()=>!!H()?.user()&&M.financial(H().user().role),available=()=>allowed()&&[...accounting,...main,...enterprise,'erp'].includes(H().view())&&(!enterprise.includes(H().view())||window.TechDeskEnterpriseUI?.reportAvailable());
  const b=(label,action,id='',style='secondary')=>H().button(label,'rpt-'+action,id,style);
  function capture(){
    if(!available())throw Error('استخراج هذا التقرير للمحاسب أو المدير.');const view=H().view();let packet;
    if(accounting.includes(view))packet=window.TechDeskAccountingUI.reportSnapshot();else if(main.includes(view))packet=H().reportSnapshot();else if(enterprise.includes(view))packet=window.TechDeskEnterpriseUI.reportSnapshot();else packet=window.TechDeskERPHubUI?.active()?window.TechDeskERPHubUI.reportSnapshot():window.TechDeskOperationsUI.reportSnapshot();
    if(packet.html){const template=document.createElement('template');template.innerHTML=packet.html;
      packet.summary=packet.summary||[...template.content.querySelectorAll('.erp-metrics>div,.finance-overview-metric')].map(x=>({label:x.querySelector('small')?.textContent.trim()||'',text:x.querySelector('b,strong')?.textContent.trim()||''}));
      packet.notes=packet.notes||[...template.content.querySelectorAll('.notice')].map(x=>x.textContent.trim()).filter(Boolean).slice(0,15);
    }
    return F.normalize(packet,{company:H().state().settings,logo:H().state().invoiceLogo||'',query:packet.query===undefined?H().query():packet.query,generatedAt:new Date().toISOString(),generatedBy:H().user().name});
  }
  function afterRender(){if(!available()||$('extract-report'))return;const target=document.querySelector('#main .page-heading .heading-actions');if(target){const div=document.createElement('span');div.className='rpt-open-control';div.innerHTML=H().button('استخراج التقرير','rpt-open','','primary');div.firstElementChild.id='extract-report';target.prepend(div);}}
  function valid(c){return c===current&&c.generation===generation&&H().user()?.id===c.owner&&H().view()===c.view&&!!$('rpt-export-root');}
  function buttons(){if(!$('rpt-export-root'))return;document.querySelectorAll('#rpt-export-root [data-rpt-file]').forEach(el=>el.disabled=working||!current?.ready);}
  function message(value,error=false){const node=$('rpt-status');if(node){node.textContent=value;node.className='notice'+(error?' danger':'');}}
  function renderPage(){const c=current;if(!valid(c))return;const pages=Math.max(1,Math.ceil(c.packet.count/25));c.page=Math.max(1,Math.min(c.page,pages));$('rpt-report-table').innerHTML=F.table(c.packet,(c.page-1)*25,c.page*25);$('rpt-pagination').innerHTML='<span>معاينة '+H().number(c.packet.count)+' صف · الملفات تشمل جميع الصفوف</span><div>'+(c.page>1?b('السابق','page',String(c.page-1)):'')+'<b>'+c.page+' / '+pages+'</b>'+(c.page<pages?b('التالي','page',String(c.page+1)):'')+'</div>';}
  async function fresh(c){if(!valid(c))return false;const latest=await H().api('window-state');if(!valid(c))return false;if(latest.revision!==c.revision||H().revision()!==c.revision){c.ready=false;buttons();message('تغيرت البيانات منذ إعداد المعاينة. حدّث النافذة ثم استخرج التقرير من جديد.',true);$('rpt-refresh').hidden=false;return false;}return true;}
  async function open(){
    const packet=capture(),owner=H().user().id,c={packet,owner,view:H().view(),revision:H().revision(),generation:++generation,page:1,orientation:packet.columns>7?'landscape':'portrait',ready:false};current=c;
    H().dialog('استخراج التقرير','<section id="rpt-export-root"><div class="rpt-dialog-title"><span class="rpt-file-mark" aria-hidden="true">↧</span><div><h2>'+e(packet.title)+'</h2><p>'+F.inline(packet.scope)+'</p></div><strong>'+H().number(packet.count)+'<small>صف بيانات</small></strong></div><div class="rpt-context"><span>الشركة: '+e(packet.company.name)+'</span><span>البحث: '+e(packet.query||'حسب الفلاتر الحالية')+'</span><span>المستخدم: '+e(packet.generatedBy)+'</span></div>'+F.summary(packet)+'<p id="rpt-status" class="notice" role="status">جارٍ التحقق من تحديث البيانات…</p><div class="rpt-file-actions">'+b('تحميل Excel','excel','','primary').replace('data-action=','data-rpt-file="true" data-action=')+b('طباعة / حفظ PDF','print').replace('data-action=','data-rpt-file="true" data-action=')+b('تحميل CSV','csv').replace('data-action=','data-rpt-file="true" data-action=')+'<label class="field"><span>ورقة الطباعة</span><select id="rpt-orientation"><option value="portrait"'+(c.orientation==='portrait'?' selected':'')+'>A4 رأسي</option><option value="landscape"'+(c.orientation==='landscape'?' selected':'')+'>A4 أفقي</option></select></label></div><div class="rpt-help"><p>Excel يحفظ البيانات في ورقة مستقلة، ومعها ورقة للملخص ونطاق التقرير. لحفظ PDF افتح الطباعة واختر «حفظ كـ PDF» أو طابعة PDF.</p><p>لتغيير الفترة أو البحث، أغلق المعاينة واضبط الفلاتر في الشاشة ثم اضغط «استخراج التقرير».</p></div><button id="rpt-refresh" hidden type="button" class="button secondary" data-action="rpt-refresh">تحديث بيانات النافذة</button><div id="rpt-report-table" class="table-wrap" tabindex="0" role="region" aria-label="معاينة التقرير"></div><div id="rpt-pagination" class="pagination"></div>'+packet.notes.map(x=>'<p class="scope-note">'+e(x)+'</p>').join('')+'</section>',null,'راجع الفترة والنتائج ثم اختَر صيغة الاستخراج. الأرقام المالية بالجنيه المصري.',true);
    buttons();renderPage();try{if(await fresh(c)){c.ready=true;buttons();message('المعاينة جاهزة. الاستخراج يشمل كل النتائج المطابقة، وليس الصفحة الظاهرة فقط.');}}catch(error){if(valid(c)){message('تعذر تأكيد تحديث البيانات. أغلق المعاينة وأعد المحاولة.',true);buttons();}throw error;}
  }
  async function action(name,id){
    if(!allowed())throw Error('استخراج التقارير المالية للمحاسب أو المدير.');if(name==='open'){if(working)return;await open();return;}if(!valid(current))throw Error('افتح معاينة التقرير أولًا.');
    const c=current;if(name==='page'){c.page=Number(id)||1;renderPage();return;}if(name==='refresh'){generation++;current=null;H().close();await H().perform('window-refresh');return;}
    if(!['excel','csv','print'].includes(name)||working)return;
    working=true;buttons();try{
      if(!c.ready||!await fresh(c))return;
      if(name==='excel'){const data=await window.TechDeskSpreadsheet.write(F.sheets(c.packet));if(!valid(c))return;H().download(c.packet.filename+'.xlsx',data,'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');H().toast('تم استخراج ملف Excel بكل النتائج المطابقة');}
      if(name==='csv'){H().download(c.packet.filename+'.csv',F.csv(c.packet),'text/csv;charset=utf-8');H().toast('تم استخراج ملف CSV بكل النتائج المطابقة');}
      if(name==='print'){const orientation=$('rpt-orientation').value;H().showPrintPreview(c.packet.title,F.html(c.packet,orientation));generation++;current=null;}
    }finally{working=false;buttons();}
  }
  window.TechDeskReportUI={available,afterRender,action,capture};if(H()?.state())afterRender();
})();
