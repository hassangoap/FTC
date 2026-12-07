(function () {
  'use strict';
  const M=window.TechDeskModel,A=M.accounting,$=id=>document.getElementById(id),H=()=>window.TechDeskERP,S=()=>H().state(),E=x=>H().escape(x);
  const types={asset:'الأصول',liability:'الالتزامات',equity:'حقوق الملكية',income:'الإيرادات',expense:'المصروفات'};
  const sections=[['accounting','المحاسبة والدفاتر'],['treasury','الخزينة والبنوك'],['payments','البنوك والمحافظ'],['expenses','المصروفات'],['reports','التقارير المالية'],['assets','الأصول الثابتة'],['costcenters','مراكز التكلفة'],['compliance','الضرائب']];
  const collapsed=new Set(),optionCache=new WeakMap();let chartType='all',journalError='',overviewExport=[];
  const finance=()=>!!H()?.user()&&M.financial(H().user().role),button=(label,action,id='',style='secondary')=>H().button(label,'fin-'+action,id,style);
  const exact=n=>{const value=Number(n);if(!Number.isSafeInteger(value))throw Error('الإجمالي أكبر من دقة العرض؛ ضيّق الفترة أو الحساب.');return value;};
  let refreshGeneration=0,refreshing=false;
  const refreshContext=()=>JSON.stringify([H().user()?.id,H().user()?.role,H().view(),H().query(),window.TechDeskAccountingUI.period()]);
  function navigation(key){return finance()&&sections.some(x=>x[0]===key)?'<nav class="finance-section-nav" aria-label="أقسام الحسابات والمالية">'+sections.map(([id,label])=>'<button type="button" data-action="fin-section" data-id="'+id+'"'+(id===key?' aria-current="page"':'')+'>'+label+'</button>').join('')+'</nav>':'';}
  function metric(label,value,hint,style='',target=''){
    return '<div class="finance-overview-metric '+style+'"><small>'+E(label)+'</small><strong>'+H().cash(value)+'</strong><span>'+E(hint)+'</span>'+(target?button('عرض التفاصيل','open',target,'secondary small'):'')+'</div>';
  }
  function matches(values){
    const tokens=M.searchKey(H().query()).split(/\s+/).filter(Boolean),haystack=M.searchKey(values.join(' '));
    return tokens.every(token=>haystack.includes(token));
  }
  function card(title,hint,body,footer=''){
    return '<section class="finance-work-card"><div class="finance-card-heading"><div><h2>'+E(title)+'</h2><p>'+E(hint)+'</p></div>'+footer+'</div>'+body+'</section>';
  }
  function overview(from,to,printing=false){
    if(!finance())throw Error('الحسابات والمالية للمحاسب أو المدير.');
    const s=S(),r=window.TechDeskFinanceSummary.build(s,from,to,H().user().role);
    overviewExport=r.rows;
    if(printing)return '<p>أرصدة النقدية والمديونيات حتى '+E(to)+'، ونتيجة النشاط والتدفقات من '+E(from)+' إلى '+E(to)+'. جميع القيم بالجنيه المصري. الملخص يشمل كامل النطاق؛ البحث يصفّي قوائم الشاشة فقط.</p>'+H().table(['المؤشر','القيمة','النطاق'],r.rows.slice(1).map(row=>'<tr><td>'+E(row[0])+'</td><td>'+H().cash(row[1])+'</td><td>'+E(row[2])+'</td></tr>'));
    const quick=[['تحصيل من عميل','party-payment','customer:','إيصال وتخصيص على المستندات'],['سداد لمورد','party-payment','supplier:','سداد كلي أو جزئي'],['تسجيل مصروف','expense-new','','الحساب والتصنيف والدفع'],['قيد يومية جديد','journal-new','','مراجعة المدين والدائن قبل الترحيل']];
    const reports=[['ميزان المراجعة','accounting:trial','توازن الحركات والأرصدة'],['كشف حساب / أستاذ','accounting:ledger','رصيد افتتاحي وحركة ورصيد ختامي'],['الأرباح والخسائر','reports:income','الإيراد والتكلفة والمصروفات'],['المركز المالي','reports:position','الأصول والالتزامات وحقوق الملكية'],['التدفقات النقدية','reports:cashflow','تشغيلي واستثماري وتمويلي'],['مراجعة الربط','accounting:connections','مطابقة المستندات والقيود']];
    const metricsHTML=metric('النقدية والبنوك والمحافظ',r.funds.available,'رصيد دفتري حتى '+to,'','treasury:cash')+metric('مستحق على العملاء',r.customers.total,'المتأخر: '+H().inputMoney(r.customers.overdue)+' ج.م · حتى '+to,'blue','reports:customers')+metric('مستحق للموردين',r.suppliers.total,'المتأخر: '+H().inputMoney(r.suppliers.overdue)+' ج.م · حتى '+to,'amber','reports:suppliers')+metric(r.profit.netProfit<0?'صافي الخسارة':r.profit.netProfit>0?'صافي الربح':'تعادل · لا ربح ولا خسارة',r.profit.netProfit,'من '+from+' إلى '+to,r.profit.netProfit<0?'amber':'','reports:income');
    const result=card('نتيجة النشاط خلال الفترة','من '+from+' إلى '+to,
      '<div class="finance-result-grid">'+[['الإيرادات',r.profit.revenue],['تكلفة البضاعة المباعة',r.profit.costOfGoodsSold],['باقي المصروفات',r.profit.otherExpenses],['صافي النتيجة',r.profit.netProfit]].map(([label,value])=>'<div><small>'+E(label)+'</small><strong>'+H().cash(value)+'</strong></div>').join('')+'</div><p class="finance-scope-note">تحصيل المديونية يغيّر النقدية والمستحقات؛ نتيجة النشاط تأتي من الإيرادات والتكاليف والمصروفات المرحّلة.</p>',
      button('تفاصيل الأرباح والخسائر','open','reports:income'));
    const kinds={cash:'خزينة',bank:'بنك',wallet:'محفظة',clearing:'بطاقات قيد التسوية'};
    const accounts=r.accounts.filter(a=>matches([a.code,a.name,kinds[a.kind]]));
    const fundDetails=card('أين توجد الأرصدة؟','أرصدة دفترية حتى '+to,
      '<div class="finance-fund-split">'+[['الخزائن',r.funds.cash],['البنوك',r.funds.bank],['المحافظ',r.funds.wallet]].map(([label,value])=>'<div><small>'+E(label)+'</small><b>'+H().cash(value)+'</b></div>').join('')+'</div>'+
      H().table(['الحساب','النوع','الرصيد',''],accounts.slice(0,6).map(a=>'<tr><td><b>'+E(a.name)+'</b><small class="table-note">'+E(a.code)+(a.active?'':' · غير نشط')+'</small></td><td>'+E(kinds[a.kind])+'</td><td>'+H().cash(a.balance)+'</td><td>'+button('كشف','command','account-ledger|'+a.id,'secondary small')+'</td></tr>'),'لا توجد حسابات مطابقة للبحث.')+
      '<p class="finance-scope-note">بطاقات قيد التسوية: <b>'+H().cash(r.funds.clearing)+'</b> · لا تدخل ضمن إجمالي النقدية. يظهر أول ٦ حسابات مطابقة.</p>',
      button('كل الحسابات النقدية','open','treasury:cash'));
    function debtCard(type){
      const customer=type==='customer',info=customer?r.customers:r.suppliers,people=customer?s.customers:s.ledger.suppliers;
      const phones=new Map(people.map(p=>[p.id,p.phone||'']));
      const list=info.parties.filter(p=>matches([p.name,phones.get(p.id)||'']));
      return card(customer?'أولوية تحصيل العملاء':'أولوية سداد الموردين','حتى '+to+' · المتأخر أولًا، ثم الأقدم استحقاقًا',
        H().table(['الطرف','إجمالي المستحق','المتأخر',''],list.slice(0,5).map(p=>'<tr><td><b>'+E(p.name)+'</b><small class="table-note">أقدم استحقاق '+E(p.dueDate)+'</small></td><td>'+H().cash(p.total)+'</td><td>'+H().cash(p.overdue)+'</td><td><div class="row-actions">'+button('كشف حالي','command','party-statement|'+type+':'+p.id,'secondary small')+button(customer?'تحصيل':'سداد','command','party-payment|'+type+':'+p.id,'secondary small')+'</div></td></tr>'),'لا توجد مستحقات مطابقة للبحث.')+
        '<p class="finance-scope-note">أول ٥ أطراف مطابقة. التحصيل والسداد وكشف الطرف تستخدم المستحقات الحالية؛ تقرير الأعمار يحتفظ بالتاريخ المختار.</p>',
        button('تقرير الأعمار الكامل','open','reports:'+(customer?'customers':'suppliers')));
    }
    const checkCard=card('توازن التقارير','فروق محسوبة من القيود المرحّلة في النطاق المحدد',
      '<div class="finance-checks">'+r.checks.map(c=>'<button type="button" data-action="fin-open" data-id="'+E(c.target)+'" class="'+(c.difference?'finance-check-failed':'finance-check-ok')+'"><span>'+E(c.label)+'</span><b>'+(c.difference?'فرق '+H().inputMoney(c.difference)+' ج.م':'متوازن')+'</b></button>').join('')+'</div><p class="finance-scope-note">'+E(r.closedThrough?'الترحيل مقفل حتى '+r.closedThrough+'.':'لا توجد فترة مقفلة.')+' فحص الربط يراجع مطابقة الأرصدة بالمستندات.</p>',
      button('مراجعة الربط','open','accounting:connections'));
    const cheques=card('الشيكات المعلقة الآن','الحالة الحالية لجميع التواريخ',
      '<div class="finance-fund-split"><div><small>عدد الشيكات المعلقة</small><b>'+H().number(r.cheques.count)+'</b></div><div><small>شيكات واردة</small><b>'+H().cash(r.cheques.incoming)+'</b></div><div><small>شيكات صادرة</small><b>'+H().cash(r.cheques.outgoing)+'</b></div></div><p class="finance-scope-note">تُراجع من سجل الشيكات، ولا تُضاف للنقدية قبل إثبات التحصيل أو الصرف.</p>',
      button('سجل الشيكات','open','treasury:cheques'));
    const journals=s.ledger.journals.filter(j=>j.date>=from&&j.date<=to&&matches([j.number,j.memo,j.actorName])).slice().sort((a,b)=>b.date.localeCompare(a.date)||b.number.localeCompare(a.number,'en',{numeric:true})).slice(0,6);
    return '<div class="finance-overview"><div class="finance-dashboard-intro"><div><span class="eyebrow">الحسابات والمالية</span><h2>تابع أموالك ونتيجة نشاطك</h2><p>الأرصدة حتى '+E(to)+' · نتيجة النشاط من '+E(from)+' إلى '+E(to)+'</p></div>'+button('تحديث الأرصدة','refresh','','primary')+'</div><div class="finance-overview-metrics">'+metricsHTML+'</div><div class="finance-work-columns">'+
      card('الشغل اليومي','اختر العملية، ثم راجع أثرها قبل الحفظ','<div class="finance-quick-grid">'+quick.map(([label,id,value,hint])=>'<button type="button" data-action="fin-command" data-id="'+id+'|'+value+'"><b>'+label+'</b><small>'+hint+'</small><span aria-hidden="true">←</span></button>').join('')+'</div><div class="finance-card-footer">'+button('تحويل بين حسابات','command','money-transfer|')+button('مطابقة بنك','command','bank-reconcile|')+button('رصيد نقدي افتتاحي','command','money-opening|')+'</div>')+
      card('المراجعة والتقارير','الفترة المختارة تنتقل معك بين التقارير','<div class="finance-report-grid">'+reports.map(([label,id,hint])=>'<button type="button" data-action="fin-open" data-id="'+id+'"><b>'+label+'</b><small>'+hint+'</small></button>').join('')+'</div>')+
      '</div>'+result+'<p class="finance-list-scope">بحث الصفحة يصفّي الحسابات وأطراف المديونيات وآخر القيود. المؤشرات والطباعة والتصدير تشمل كامل النطاق المحدد.</p><div class="finance-work-columns">'+fundDetails+checkCard+debtCard('customer')+debtCard('supplier')+'</div>'+cheques+
      '<section class="finance-manage-card"><div><h2>دليل الحسابات والتعديلات</h2><p>شجرة حسابات قابلة للبحث، وكشف حركة لكل حساب وسجل للتعديلات.</p></div><div class="heading-actions">'+button('إدارة وتعديل الحسابات','open','accounting:chart','primary')+button('سجل التعديلات','command','account-history|')+'</div></section>'+
      card('آخر القيود في الفترة','أحدث ٦ نتائج مطابقة للبحث · من '+from+' إلى '+to,H().table(['القيد','التاريخ','البيان','المنفذ',''],journals.map(j=>'<tr><td>'+E(j.number)+'</td><td>'+E(j.date)+'</td><td>'+E(j.memo)+'</td><td>'+E(j.actorName)+'</td><td>'+button('عرض','command','journal|'+j.id,'secondary small')+'</td></tr>')),button('كل القيود','open','accounting:journals'))+'</div>';
  }
  function chartRows(rows){
    const byId=new Map(S().ledger.accounts.map(a=>[a.id,a])),children=new Map();
    for(const row of rows){const parent=byId.get(row[6]).parent||'';if(!children.has(parent))children.set(parent,[]);children.get(parent).push(row);}
    const output=[],stack=[...(children.get('')||[])].reverse();
    while(stack.length){const row=stack.pop(),a=byId.get(row[6]);if(chartType==='all'||a.type===chartType)output.push(row);stack.push(...(children.get(a.id)||[]).slice().reverse());}
    return output;
  }
  function chartVisible(row){if(M.searchKey(H().query()))return true;let a=S().ledger.accounts.find(a=>a.id===row[6]);while(a.parent){if(collapsed.has(a.parent))return false;a=S().ledger.accounts.find(x=>x.id===a.parent);}return true;}
  function chartTools(){return '<div class="finance-chart-tools"><label>المجموعة المالية <select id="finance-chart-type"><option value="all"'+(chartType==='all'?' selected':'')+'>كل المجموعات</option>'+Object.entries(types).map(([id,label])=>'<option value="'+id+'"'+(chartType===id?' selected':'')+'>'+label+'</option>').join('')+'</select></label><span>ابحث بالاسم أو الكود من بحث الصفحة. البحث والتصدير يشملان الفروع المطوية.</span>'+button('توسيع الكل','expand')+button('طي المجموعات','collapse')+'</div>';}
  function chartCell(value,index,row){
    if(index!==1)return E(value);const a=S().ledger.accounts.find(a=>a.id===row[6]);
    return '<div class="finance-tree-label" style="--account-depth:'+Math.min(row[5],8)+'">'+(a.group?'<button type="button" class="finance-tree-toggle" data-action="fin-toggle" data-id="'+E(a.id)+'" aria-label="'+E((collapsed.has(a.id)?'توسيع ':'طي ')+a.name)+'" aria-expanded="'+(!collapsed.has(a.id)||!!M.searchKey(H().query()))+'">'+(collapsed.has(a.id)&&!M.searchKey(H().query())?'+':'−')+'</button>':'<span class="finance-tree-dot" aria-hidden="true"></span>')+'<b>'+E(value)+'</b></div>';
  }
  function accountComparison(before,after,reason){
    const names={code:'الكود',name:'اسم الحساب',parent:'الحساب الأعلى',type:'المجموعة المالية',group:'الاستخدام',cashKind:'نوع النقدية'},label=(a,key)=>!a?'—':key==='parent'?S().ledger.accounts.find(x=>x.id===a.parent)?.name||'مستوى رئيسي':key==='type'?types[a.type]:key==='group'?(a.group?'تجميعي':'ترحيل'):key==='cashKind'?({cash:'خزينة',bank:'بنك',clearing:'بطاقات قيد التسوية'}[a.cashKind]||'حساب عادي'):a[key];
    return H().table(['البيان','قبل التعديل','بعد الحفظ'],Object.entries(names).map(([key,title])=>'<tr'+(before&&before[key]!==after[key]?' class="finance-changed"':'')+'><td>'+title+'</td><td>'+E(label(before,key))+'</td><td>'+E(label(after,key))+'</td></tr>'))+'<p class="notice">السبب: '+E(reason||'تعديل تعريف الحساب')+'</p>';
  }
  function addSearch(select,placeholder,phoneType){
    if(!select||select.previousElementSibling?.classList.contains('finance-option-search'))return;
    const input=document.createElement('input');input.type='search';input.autocomplete='off';input.placeholder=placeholder;input.className='finance-option-search';input.dataset.ephemeral='true';input.setAttribute('aria-label',placeholder);select.before(input);
    optionCache.set(select,[...select.options].map(o=>({value:o.value,label:o.textContent,search:o.textContent+(phoneType?' '+(phoneType==='supplier'?S().ledger.suppliers:S().customers).find(p=>p.id===o.value)?.phone:'')})));
    input.addEventListener('input',()=>filterOptions(input,select));
    input.addEventListener('keydown',event=>{if(event.key!=='Enter'||event.isComposing)return;event.preventDefault();const matches=matchesFor(input,select);if(matches.length===1){select.value=matches[0].value;select.dispatchEvent(new Event('change',{bubbles:true}));if(select.name==='erp-account')select.closest('tr').querySelector('[name="erp-debit"]').focus();}else select.focus();});
  }
  function matchesFor(input,select){const term=M.searchKey(input.value),tokens=term.split(/\s+/).filter(Boolean),digits=M.normalize(input.value).replace(/\D/g,''),phone=/^[0-9+()\s.-]+$/.test(M.normalize(input.value));return optionCache.get(select).filter(o=>tokens.every(t=>M.searchKey(o.search).includes(t))||phone&&digits&&M.normalize(o.search).replace(/\D/g,'').includes(digits));}
  function filterOptions(input,select){const selected=select.value,list=matchesFor(input,select),old=optionCache.get(select).find(o=>o.value===selected);if(old&&!list.some(o=>o.value===selected))list.unshift(old);select.innerHTML=list.map(o=>'<option value="'+E(o.value)+'"'+(o.value===selected?' selected':'')+'>'+E(o.label)+'</option>').join('');}
  function ledgerTools(){return '<label class="finance-ledger-search">ابحث عن الحساب<input type="search" id="finance-ledger-search" placeholder="اسم الحساب أو الكود…" autocomplete="off"></label>';}
  function afterRender(){$('main')?.classList.toggle('finance-workspace',!!$('main')?.querySelector('.finance-section-nav'));const select=$('erp-ledger-account'),input=$('finance-ledger-search');if(select&&input){optionCache.set(select,[...select.options].map(o=>({value:o.value,label:o.textContent,search:o.textContent})));input.addEventListener('input',()=>filterOptions(input,select));input.addEventListener('keydown',event=>{if(event.key!=='Enter')return;event.preventDefault();const matches=matchesFor(input,select);if(matches.length===1){select.value=matches[0].value;select.dispatchEvent(new Event('change',{bubbles:true}));}else select.focus();});}}
  function decorate(command){
    const editor=$('erp-editor');if(!editor)return;editor.dataset.financeCommand=command;
    if(!editor.querySelector('.finance-form-steps'))editor.insertAdjacentHTML('afterbegin','<div class="finance-form-steps"><b>١ · إدخال البيانات</b><span>٢ · مراجعة الأثر</span><span>٣ · تأكيد الحفظ</span></div>');
    const titles={accountSave:'بيانات الحساب وتبعيته',accountBalanceAdjustment:'الرصيد المطلوب والحساب المقابل',journalPost:'بيانات القيد',partyPayment:'الطرف والمبلغ وحساب السداد',expense:'المصروف والدفع',moneyOpening:'الرصيد الافتتاحي',moneyTransfer:'المصدر والوجهة والمبلغ'};
    if(titles[command]){const grid=editor.querySelector(':scope > .form-grid');if(grid){const group=document.createElement('fieldset');group.className='form-section finance-form-section';const legend=document.createElement('legend');legend.textContent=titles[command];grid.before(group);group.append(legend,grid);}}
    if(command==='accountSave')editor.querySelectorAll('select:disabled,input[readonly]').forEach(x=>{x.closest('.field')?.classList.add('finance-fixed-field');x.setAttribute('title','هذا الحقل ثابت وفق صلاحيتك أو ارتباطات الحساب.');});
    if(command==='partyPayment'){const type=$('erp-payment-preview')?.dataset.partyType;addSearch($('modal-form').elements.partyId,'ابحث بالاسم أو الهاتف…',type);}
    if(command==='journalPost')syncJournal();
  }
  function syncJournal(){
    const host=$('erp-journal-lines');if(!host)return;journalError='';let debit=0n,credit=0n;
    const rows=[...host.children];for(const row of rows){addSearch(row.querySelector('[name="erp-account"]'),'اسم الحساب أو الكود…');try{const d=M.amount(row.querySelector('[name="erp-debit"]').value||'0'),c=M.amount(row.querySelector('[name="erp-credit"]').value||'0');debit+=BigInt(d);credit+=BigInt(c);const bad=(d>0)===(c>0);row.classList.toggle('finance-entry-error',bad&&!!(d||c));if(bad)journalError='أدخل مبلغًا في المدين أو الدائن فقط لكل سطر.';}catch(error){row.classList.add('finance-entry-error');journalError=error.message;}}
    const f=$('modal-form');if(rows.length<2||rows.length>100)journalError='القيد يحتاج من سطرين إلى ١٠٠ سطر.';
    if(debit!==credit)journalError='القيد غير متوازن؛ استكمل فرق المدين والدائن.';
    if(!debit&&!credit)journalError='أدخل مبالغ القيد أولًا.';
    if(!f.elements.memo.value.trim())journalError='اكتب بيان القيد.';
    if(!M.validDay(f.elements.date.value)||f.elements.date.value>H().today()||(S().ledger.closedThrough&&f.elements.date.value<=S().ledger.closedThrough))journalError='اختر تاريخًا صحيحًا في فترة مفتوحة حتى اليوم.';
    const total=$('erp-journal-total');try{total.innerHTML='<span>إجمالي المدين <b>'+H().cash(exact(debit))+'</b></span><span>إجمالي الدائن <b>'+H().cash(exact(credit))+'</b></span><span>الفرق <b>'+H().cash(exact(debit-credit))+'</b></span><small>'+(journalError?E(journalError):'القيد متوازن وجاهز للمراجعة.')+'</small>';}catch(error){journalError=error.message;total.textContent=error.message;}
    total.classList.add('finance-journal-summary');total.classList.toggle('finance-journal-invalid',!!journalError);total.setAttribute('role','status');H().refreshSubmit?.();
  }
  function description(key,tab){const tips={'accounting:overview':'ابدأ بالعملية المطلوبة أو افتح تقريرًا؛ أرصدة النقدية والمديونيات حتى نهاية الفترة، والربح يخص الفترة المحددة.','accounting:chart':'تعريف الحسابات الحالي: وسّع المجموعات أو ابحث، ثم افتح تعديل الحساب أو كشف حركته.','accounting:ledger':'اختر الحساب بالبحث، وحدد الفترة لعرض الحركة ورصيدها الافتتاحي والختامي.','accounting:journals':'راجع مصدر القيد وتوازنه. القيد المرحّل يحتفظ بتاريخه، ويُصحح بقيد عكسي أو من مستنده.','reports:position':'المركز المالي حتى تاريخ «إلى». تغيير بداية الفترة لا يغيّر رصيد المركز المالي.','treasury:cash':'الأرصدة الدفترية حتى تاريخ «إلى». استخدم التحصيل أو السداد أو المطابقة لتسجيل الحركة الفعلية.'};return '<p class="finance-view-description">'+E(tips[key+':'+tab]||'حدد الفترة والتقرير، ثم راجع التفاصيل أو افتح المصدر. الطباعة والتصدير يتبعان التقرير والبحث المعروضين.')+'</p>';}
  async function action(name,id){
    if(!finance())throw Error('الحسابات والمالية للمحاسب أو المدير.');
    if(name==='refresh'){
      if(refreshing)return;if($('modal')?.open){H().toast('أكمل النموذج أو أغلقه قبل تحديث الملخص؛ بياناتك المكتوبة محفوظة.');return;}
      const generation=++refreshGeneration,context=refreshContext();refreshing=true;
      try{const changed=await H().refreshForReview(()=>generation===refreshGeneration&&context===refreshContext());if(changed&&context===refreshContext())H().render();}
      finally{if(generation===refreshGeneration)refreshing=false;}
      return;
    }
    refreshGeneration++;refreshing=false;
    if(name==='section'){if(!sections.some(x=>x[0]===id))throw Error('قسم مالي غير صحيح.');H().clearSearch();H().navigate(id);return;}
    if(name==='open'){if(!/^(accounting:(overview|chart|journals|ledger|trial|connections)|reports:(income|position|cashflow|customers|suppliers|tax)|treasury:(cash|cheques|reconcile))$/.test(id))throw Error('تقرير غير صحيح.');H().clearSearch();await window.TechDeskAccountingUI.action('tab',id);return;}
    if(name==='command'){const [command,...rest]=id.split('|'),allowed=['party-payment','party-statement','expense-new','journal-new','money-transfer','money-opening','bank-reconcile','account-history','journal','account-ledger'];if(!allowed.includes(command))throw Error('عملية غير صحيحة.');await window.TechDeskAccountingUI.action(command,rest.join('|'));return;}
    if(name==='toggle'){collapsed.has(id)?collapsed.delete(id):collapsed.add(id);H().render();}
    if(name==='expand'){collapsed.clear();H().render();}
    if(name==='collapse'){S().ledger.accounts.filter(a=>a.group).forEach(a=>collapsed.add(a.id));H().render();}
  }
  document.addEventListener('change',event=>{if(event.target.id==='finance-chart-type'){chartType=event.target.value;H().render();}if(event.target.closest('#erp-journal-lines')||event.target.closest('#erp-editor')&&$('erp-journal-lines'))syncJournal();});
  document.addEventListener('input',event=>{if(event.target.closest('#erp-editor')&&$('erp-journal-lines')&&!event.target.classList.contains('finance-option-search'))syncJournal();});
  window.TechDeskFinanceUI={navigation,overview,overviewRows:()=>overviewExport,chartRows,chartVisible,chartTools,chartCell,accountComparison,ledgerTools,afterRender,decorate,syncJournal,description,action,blocksSubmit:()=>!!$('erp-editor')&&!$('erp-editor').hidden&&$('erp-editor').dataset.financeCommand==='journalPost'&&!!journalError};
})();
