(function () {
  'use strict';
  const M = window.TechDeskModel;
  const $ = id => document.getElementById(id);
  const escape = value => String(value ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const number = n => new Intl.NumberFormat('ar-EG', { maximumFractionDigits: 0 }).format(n);
  const decimal = n => new Intl.NumberFormat('ar-EG', { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(n / 100);
  const cash = n => `<span class="money${n < 0 ? ' negative' : ''}">${decimal(n)} <small>ج.م</small></span>`;
  const inputMoney = n => (n / 100).toFixed(2);
  const localDate = at => new Date(at).toLocaleDateString('ar-EG', { timeZone:'Africa/Cairo', year: 'numeric', month: 'short', day: 'numeric' });
  const today = () => M.accounting?.day(new Date().toISOString()) || M.date(new Date().toISOString());
  const monthStart = () => today().slice(0, 7) + '-01';
  const methodNames = { cash: 'نقدي', card: 'بطاقة', transfer: 'تحويل', instapay:'إنستا باي', vodafone:'فودافون كاش', cod:'حصّله الناقل' };
  const statusNames = { received: 'تم الاستلام', in_progress: 'تحت الفحص والإصلاح', ready: 'جاهز للتسليم', delivered: 'تم التسليم', cancelled: 'ملغي' };
  const moveNames = { invoiceAmendment:'فرق تعديل فاتورة', salesReturn:'مرتجع بيع جزئي',purchaseReturn:'مرتجع شراء', opening: 'رصيد افتتاحي', purchase: 'توريد', adjustment: 'تسوية', sale: 'بيع', return: 'مرتجع إلغاء' };
  const nav = M.access.navigation, navGroups = M.access.groups;
  let navSearch = '', navigationView = '', navigationUser = '', openNavGroups = new Set(['sales']);
  const drawerScreen = window.matchMedia('(max-width: 1100px)'), sidebarKey = 'ftc-sidebar-expanded';
  let sidebarExpanded = false, sidebarOpener = null;
  try { sidebarExpanded = sessionStorage.getItem(sidebarKey) === '1'; } catch {}

  const adminActions = new Set(['online-backup-download', 'new-product', 'edit-product', 'edit-invoice', 'invoice-history', 'invoice-history-detail', 'purchase', 'stock-count', 'stock-tab', 'stock-history', 'stock-history-export', 'stock-ledger-export', 'stock-ledger-print', 'purchase-detail', 'purchase-print', 'batch-pick', 'batch-remove', 'inventory-edit-review', 'ledger-apply', 'ledger-reset', 'ledger-prev', 'ledger-next', 'adjust-stock', 'archive', 'void-invoice', 'new-expense', 'void-expense', 'backup', 'export', 'restore', 'open-data', 'save-settings', 'exit', 'new-user', 'edit-user', 'reset-user', 'refresh-users', 'refresh-audit', 'catalog', 'price-list', 'fill-prices', 'price-increase-all', 'price-decrease-all', 'row-price-up', 'row-price-down', 'product-price-up', 'product-price-down', 'health', 'health-download']);
  const isAdmin = () => currentUser && currentUser.role === 'admin';
  const isFinance = () => currentUser && ['admin','accountant'].includes(currentUser.role);
  const cashierHidden=new Set(['new-quote','edit-quote','quote-detail','quote-status','convert-quote','print-quote','new-repair','edit-repair','repair-detail','repair-payment','print-repair','go-quotes','go-repairs']);
  const canAction = action => !(currentUser?.role==='cashier'&&cashierHidden.has(action)) && (!adminActions.has(action) || isAdmin() || currentUser?.role === 'accountant' && !['backup','restore','open-data','save-settings','exit','new-user','edit-user','reset-user','refresh-users','refresh-audit','health','health-download'].includes(action));
  const canView = key => M.access.canView(currentUser?.role,key);
  const paths = {
    grid: '<rect x="3" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="3" width="7" height="7" rx="1.5"/><rect x="3" y="14" width="7" height="7" rx="1.5"/><rect x="14" y="14" width="7" height="7" rx="1.5"/>',
    receipt: '<path d="M6 3h12v18l-3-2-3 2-3-2-3 2V3z"/><path d="M9 7h6M9 11h6M9 15h3"/>',
    box: '<path d="m12 3 9 5v9l-9 5-9-5V8l9-5zM3 8l9 5 9-5M12 13v9M7 5.8l10 5.4"/>',
    users: '<circle cx="9" cy="8" r="3"/><path d="M3 21v-3a6 6 0 0 1 12 0v3M17 5a3 3 0 0 1 0 6M18 15a5 5 0 0 1 3 5"/>',
    tool: '<path d="m14 6-5 5-3-1-3 3 8 8 3-3-1-3 5-5a6 6 0 0 0 3-7l-4 4-3-1z"/>',
    wallet: '<path d="M4 7V5a2 2 0 0 1 2-2h13v4M3 7h18v14H3V7zM21 12h-6v5h6"/><circle cx="17" cy="14.5" r=".5"/>',
    chart: '<path d="M3 3v18h18M7 15l4-4 4 2 5-7"/><path d="M16 6h4v4"/>',
    settings: '<path d="m10 3-1 3-3 1-3-1-1 4 3 2v3l-2 2 3 3 3-1 2 2 3-1 1-3 3-1 2 1 2-4-3-2V9l1-3-3-2-2 2-3-1-1-2z"/><circle cx="12" cy="12" r="3"/>',
    plus: '<path d="M12 5v14M5 12h14"/>',
    down: '<path d="M12 3v12m-5-5 5 5 5-5M4 16v5h16v-5"/>',
    print: '<path d="M6 8V3h12v5M6 17H3V9h18v8h-3M6 14h12v7H6z"/><path d="M17 11h1"/>',
    phone: '<rect x="6" y="2" width="12" height="20" rx="3"/><path d="M10 18h4M10 5h4"/>',
    camera: '<rect x="3" y="7" width="18" height="14" rx="2"/><path d="m7 7 2-4h6l2 4"/><circle cx="12" cy="14" r="4"/>',
    monitor: '<rect x="3" y="3" width="18" height="13" rx="2"/><path d="M8 21h8M12 16v5"/>',
    arrow: '<path d="m14 7-5 5 5 5M9 12h12M3 5v14"/>',
    check: '<path d="m5 12 4 4L19 6"/>',
    search: '<circle cx="10.5" cy="10.5" r="6.5"/><path d="m16 16 5 5"/>',
    chevron: '<path d="m14 6-6 6 6 6"/>',
    calendar: '<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M7 3v4M17 3v4M3 10h18"/>'
  };
  const icon = name => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${paths[name] || paths.grid}</svg>`;
  const routeStockAction = action => window.TechDeskStockUI ? ({purchase:'sw-purchase','stock-count':'sw-count','erp-purchase-new':'sw-purchase','erp-warehouse-count':'sw-count','erp-warehouse-transfer':'sw-transfer'}[action] || action) : action;
  const button = (label, action, id = '', style = 'primary', name = '') => canAction(action) ? `<button type="button" class="button ${style}" data-action="${routeStockAction(action)}" data-id="${escape(id)}">${name ? icon(name) : ''}${label}</button>` : '';
  const rowButton = (label, action, id) => canAction(action) ? `<button type="button" data-action="${routeStockAction(action)}" data-id="${escape(id)}">${label}</button>` : '';
  const badge = (label, style = '') => `<span class="badge ${style}">${escape(label)}</span>`;
  const recordStatus = x => x.status === 'cancelled' ? badge('ملغي', 'gray') : M.due(x) === 0 ? badge('مسدد') : M.paid(x) > 0 ? badge('سداد جزئي', 'orange') : badge('غير مسدد', 'red');
  const repairBadge = x => badge(statusNames[x.status], ({ received: 'blue', in_progress: 'orange', ready: '', delivered: 'gray', cancelled: 'red' })[x.status]);
  const emptyView = (title, description, action = '', label = '', name = 'box') => `<div class="empty">${icon(name)}<h3>${title}</h3><p>${description}</p>${action ? button(label, action, '', 'light', 'plus') : ''}</div>`;
  const table = (headers, rows, empty = 'لا توجد سجلات مطابقة.') => `<div class="table-wrap" tabindex="0" role="region" aria-label="جدول البيانات؛ استخدم الأسهم للتمرير"><table><thead><tr>${headers.map(x => `<th>${x}</th>`).join('')}</tr></thead><tbody>${rows.join('') || `<tr><td colspan="${headers.length}">${emptyView('لا توجد بيانات للعرض', empty)}</td></tr>`}</tbody></table></div>`;
  const match = x => !query || M.normalize(JSON.stringify(x)).toLowerCase().includes(M.normalize(query).toLowerCase());
  const find = (list, id) => list.find(x => x.id === id);
  let attachedInvoice=null,invoiceOutput=null,formAssist=null;
  let state, revision = 0, busy = false, blocked = false, query = '', view = 'dashboard', modalSubmit, toastTimer, windows=null, settingsBaseline='',discardAllowed=false;
  let currentUser = null, usersData = null, auditData = null, sessionToken = sessionStorage.getItem('techdesk-session') || '', authWorking = false;
  let modalMode = '', modalWorking = false, cartInvalid = false, productPage = 1, healthData = null, lastActivity = Date.now(), lastTouch = 0;
  let modalBaseline = '', invoiceReview = null, editingInvoiceId = '', quickEntry = null, layout = null, work = null, modalGeneration = 0;
  const overviewPeriods = [['today','اليوم'],['week','آخر ٧ أيام'],['month','هذا الشهر']];
  let overviewPeriod = 'today';
  let inventoryReview = null, inventoryMatches = [], salesPage = 1, salesFrom = '', salesTo = '', salesPreset = 'all';
  let stockWarehouse = 'all';
  let stockTab = 'products', ledgerPage = 1, ledgerFrom = '', ledgerTo = '', ledgerKind = 'all';
  let reportTab = 'profit', reportPreset = 'month', financeQuery = '', financePage = 1, cashFilter = 'all';
  for (const action of ['report-tab', 'report-preset', 'report-apply', 'report-prev', 'report-next', 'report-print', 'report-export', 'report-collect', 'report-clear', 'expense-detail', 'customer-collect']) adminActions.add(action);
  let filters = { department: 'all', category: '', product: 'active', sales: 'all', repairs: 'open', quotes: 'open' }, reportFrom = monthStart(), reportTo = today();
  const productQty = (x,lookup) => stockWarehouse==='all'?x.stock:lookup?lookup(stockWarehouse,x.id):(state.ledger?.bins||[]).find(b=>b.warehouseId===stockWarehouse&&b.productId===x.id)?.stock||0;
  const shownProducts = (lookup=stockWarehouse==='all'?null:M.warehouseStockLookup(state)) => M.searchProducts(state.products.filter(x => (filters.product === 'all' || (filters.product === 'archived' ? x.archived : !x.archived)) && (filters.product !== 'low' || productQty(x,lookup) <= x.low) && (filters.product !== 'zero' || !productQty(x,lookup)) && (filters.product !== 'unpriced' || !x.priceSet)), query, filters.department, filters.category);
  const shownSales = () => M.searchInvoices(state, { term: query, status: filters.sales, from: salesFrom, to: salesTo });
  const shownRepairs = () => state.repairs.filter(x => match(x) && (filters.repairs === 'all' || filters.repairs === 'open' && !['delivered', 'cancelled'].includes(x.status) || x.status === filters.repairs));
  const token = document.querySelector('meta[name="techdesk-token"]').content;

  function activeSession(){return windows?.isEmbedded()?windows.session():sessionToken;}
  async function api(path, method = 'GET', data) {
    const requestSession=activeSession(),options = { method, headers: { 'X-TechDesk-Token': token } };
    if (requestSession) options.headers['X-TechDesk-Session'] = requestSession;
    if (data !== undefined) { options.body = JSON.stringify(data); options.headers['Content-Type'] = 'application/json'; }
    const response = await fetch('/api/' + path, options);
    if (!response.ok) {
      const value = await response.json().catch(() => ({}));
      const error = new Error(value.error || 'تعذر الاتصال أو حفظ البيانات.');
      if (response.status === 401 && requestSession===activeSession() && !['auth/login', 'auth/setup', 'auth/status'].includes(path)) {if(windows?.isEmbedded())windows.authenticationLost(requestSession);else showAuth(false, 'انتهت الجلسة. سجّل الدخول لمتابعة العمل.');}
      error.status = response.status; throw error;
    }
    return response.json();
  }
  function toast(message, error = false) {
    clearTimeout(toastTimer); $('toast').textContent = message; $('toast').className = error ? 'error' : ''; $('toast').hidden = false;
    toastTimer = setTimeout(() => { $('toast').hidden = true; }, error ? 9000 : 4000);
  }
  function block(message) {
    blocked = true; $('connection-warning').hidden = false;
    $('connection-warning').innerHTML = `${escape(message)} ${button('إعادة التحميل', 'reload', '', 'secondary small')}`;
  }
  function saving(active) {
    busy = active; document.body.classList.toggle('busy', active); $('save-indicator').classList.toggle('saving', active);
    $('save-indicator').querySelector('span').textContent = active ? 'جاري الحفظ…' : 'محفوظ على الخادم';
    updateSubmit();
  }
  async function transact(endpoint, payload, message) {
    if (busy) throw new Error('انتظر اكتمال الحفظ');
    if (blocked) throw new Error('أعد تحميل البرنامج قبل الحفظ');
    if (!currentUser) throw new Error('سجّل الدخول أولًا');
    if (windows?.pending()) throw new Error('توجد تحديثات في نافذة أخرى. حمّل التحديثات وراجع النموذج قبل الحفظ؛ البيانات المكتوبة باقية هنا.');
    const request = { revision, requestId: (globalThis.crypto?.randomUUID?globalThis.crypto.randomUUID():typeof require==='function'?require('node:crypto').randomUUID():'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g,c=>{const r=globalThis.crypto.getRandomValues(new Uint8Array(1))[0]&15;return(c==='x'?r:r&3|8).toString(16);})), ...payload }; saving(true);
    try {
      let result;
      try { result = await api(endpoint, 'POST', request); }
      catch (error) {
        if (error.status === 409) { if(windows)windows.conflict();else block('البيانات اتغيرت في نافذة أخرى. احتفظ بأي بيانات لم تحفظ ثم أعد التحميل.');throw error; }
        if (error.status && error.status < 500) throw error;
        try { result = await api(endpoint, 'POST', request); }
        catch (confirmError) { if (currentUser) block('لم يتم تأكيد الحفظ. أعد فتح البرنامج وراجع آخر سجل قبل تكرار العملية.'); throw confirmError; }
      }
      M.validate(result.data); revision = result.revision; state = result.data; attachedInvoice=result.attachedInvoice||null; auditData = null;
      windows?.committed();
      toast(result.result?.startsWith('approval:')?'حُفظ طلب ينتظر الموافقة؛ لم تُرحّل العملية':message || 'تم الحفظ'); render(); return result.result;
    } finally { saving(false); }
  }
  async function commit(next, message) { if (!isAdmin()) throw new Error('الاستعادة متاحة للمدير فقط'); return transact('restore', { data: M.migrate(next) }, message); }
  async function execute(command, payload, message) {
    const center=$('modal').open?$('modal-form').elements.costCenterId:null;if(center&&payload.costCenterId===undefined)payload={...payload,costCenterId:center.value};
    if (!currentUser || !M.allow(currentUser.role, command, payload)) throw new Error('هذه العملية متاحة للمدير فقط');
    return transact('command', { command, payload }, message);
  }
  const heading = (title, subtitle, actions = '', eyebrow = '') => `<div class="page-heading"><div class="page-title"><span class="page-emblem" aria-hidden="true">${icon(nav.find(x=>x[0]===view)?.[2]||'grid')}</span><div>${eyebrow ? `<div class="eyebrow">${eyebrow}</div>` : ''}<h1>${title}</h1><p class="subtitle">${subtitle}</p></div></div><div class="heading-actions">${actions}</div></div>`;
  const stat = (label, value, note, name, style = '', currency = true) => `<article class="stat"><div class="stat-top"><span>${label}</span><span class="stat-icon ${style}">${icon(name)}</span></div><div class="stat-value">${currency ? decimal(value) : number(value)}${currency ? '<span>ج.م</span>' : ''}</div><div class="stat-bottom">${note}</div></article>`;
  function chart() {
    const days = [];
    for (let i = 6; i >= 0; i--) { const date = new Date(); date.setDate(date.getDate() - i); const key = M.date(date.toISOString()); days.push({ key, label: date.toLocaleDateString('ar-EG', { weekday: 'short' }), value: (M.accounting ? M.accounting.operatingSummary(state,key,key) : M.report(state,key,key)).sales / 100 }); }
    const max = Math.max(...days.map(x => x.value), 100), min = Math.min(0, ...days.map(x => x.value));
    const y = value => 165 - (value - min) / (max - min) * 135, zero = y(0), points = days.map((x, i) => `${55 + i * 69},${y(x.value)}`);
    return `<svg viewBox="0 0 510 218" role="img" aria-label="صافي المبيعات اليومية خلال آخر سبعة أيام"><defs><linearGradient id="chart-fill" x1="0" x2="0" y1="0" y2="1"><stop offset="0%" stop-color="#70af8e" stop-opacity=".2"/><stop offset="100%" stop-color="#70af8e" stop-opacity=".01"/></linearGradient></defs>${[0, 1, 2, 3].map(i => { const value = min + (max - min) * i / 3; return `<line x1="45" x2="485" y1="${y(value)}" y2="${y(value)}" stroke="#edf1ef" stroke-dasharray="3 5"/><text class="chart-axis" x="37" y="${y(value) + 4}" text-anchor="end">${number(Math.round(value))}</text>`; }).join('')}<path d="M${55},${zero} L${points.join(' L')} L469,${zero} Z" fill="url(#chart-fill)"/><path d="M${points.join(' L')}" fill="none" stroke="#3e8c6b" stroke-width="2.5" stroke-linejoin="round"/>${days.map((x, i) => `<circle cx="${55 + i * 69}" cy="${y(x.value)}" r="3.5" fill="#fff" stroke="#3e8c6b" stroke-width="2"><title>${escape(x.key)}: ${decimal(x.value * 100)} ج.م</title></circle><text class="chart-axis" x="${55 + i * 69}" y="196" text-anchor="middle">${x.label}</text>`).join('')}</svg>`;
  }
  function overviewSummary() {
    const to = today(), from = overviewPeriod === 'week' ? new Date(Date.parse(to + 'T12:00:00Z') - 6 * 86400000).toISOString().slice(0,10) : overviewPeriod === 'month' ? to.slice(0,7) + '-01' : to;
    const report = M.accounting ? M.accounting.operatingSummary(state,from,to) : M.report(state,from,to);
    const invoices = state.invoices.filter(x => {
      if(x.status === 'cancelled')return false;
      const date = M.accounting?.day(x.createdAt) || M.date(x.createdAt);
      return date >= from && date <= to;
    }).length;
    const cards = [
      ['sales','صافي المبيعات',report.sales,'بعد الخصم والمرتجعات، دون الضريبة','receipt',true],
      ['collections','صافي التحصيلات',report.receipts-report.refunds,'المبالغ المستلمة بعد رد المبالغ','wallet',true],
      ['invoices','فواتير البيع',invoices,'الفواتير المسجلة غير الملغاة','check',false]
    ];
    const dateLabel = date => localDate(date+'T12:00:00Z');
    return `<div class="overview-section-head"><div><h2 id="overview-summary-title">ملخص الفترة</h2><p id="overview-period-range" role="status">${dateLabel(from)}${from===to?'':' — '+dateLabel(to)}</p></div>
      <div class="overview-periods" role="group" aria-label="فترة ملخص نظرة عامة">${overviewPeriods.map(([id,label])=>`<button type="button" data-action="overview-period" data-id="${id}" aria-pressed="${id===overviewPeriod}">${label}</button>`).join('')}</div></div>
      <div class="overview-metrics">${cards.map(([id,label,value,description,name,money])=>`<article class="overview-metric" data-overview-metric="${id}"><span class="overview-metric-icon">${icon(name)}</span><div><h3>${label}</h3><div class="overview-value${value<0?' overview-negative':''}">${money?cash(value):number(value)}</div><p>${description}</p></div></article>`).join('')}</div>`;
  }
  function overviewFollowup(low, ready) {
    const rows = [
      ['orders','طلبات تحتاج متابعة',window.TechDeskCustomerOrdersUI?.followUpCount() || 0,'cr-follow-up','', 'check','customerorders'],
      ['payments','فواتير تحتاج تحصيل',state.invoices.filter(x=>M.due(x)>0).length,'overview-filter','unpaid','wallet','sales'],
      ['stock','أصناف منخفضة الرصيد',low.length,'overview-filter','stock','box','products'],
      ['repairs','أجهزة جاهزة للتسليم',ready,'overview-filter','repairs','tool','repairs']
    ].filter(([, , ,action, , ,section])=>canView(section)&&canAction(action));
    return `<section class="overview-followups" aria-labelledby="overview-followup-title"><div class="overview-section-head"><div><h2 id="overview-followup-title">متابعة الآن</h2><p>اضغط على بند لعرض سجلاته.</p></div></div><ul>${rows.map(([id,label,n,action,key,name])=>`<li><button type="button" class="overview-follow-item" data-overview-followup="${id}" data-action="${action}" data-id="${key}"><span class="overview-follow-icon">${icon(name)}</span><span class="overview-follow-label">${label}</span><strong class="${n?'overview-follow-active':''}">${number(n)}</strong><span class="overview-follow-arrow" aria-hidden="true">←</span></button></li>`).join('')}</ul></section>`;
  }
  function renderDashboard() {
    const openRepairs = canView('repairs') ? state.repairs.filter(x => !['delivered','cancelled'].includes(x.status)) : [];
    const low = state.products.filter(x => !x.archived && x.stock <= x.low).sort((a,b)=>a.stock-b.stock);
    const latest = state.invoices.slice(-5).reverse();
    const counts = ['received','in_progress','ready'].map(status=>openRepairs.filter(x=>x.status===status).length);
    const repairsPanel = canView('repairs') ? `<section class="panel"><div class="panel-header"><h2>متابعة الصيانة</h2><button class="text-button" data-action="go-repairs">عرض الكل ←</button></div><div class="repair-overview"><div class="repair-big">${number(openRepairs.length)}<span>جهاز قيد المتابعة</span></div>${counts.map((n,i)=>`<div class="status-row"><i class="${['','orange','green'][i]}"></i><span>${['تم الاستلام','تحت الفحص والإصلاح','جاهز للتسليم'][i]}</span><strong>${number(n)}</strong></div>`).join('')}</div></section>` : '';
    return `<div class="overview-page"><header class="welcome-hero overview-heading"><div class="overview-heading-main"><span class="overview-heading-mark" aria-hidden="true">${icon('grid')}</span><div><h1>نظرة عامة</h1><p>أهلًا، ${escape(currentUser.name.split(' ')[0])}. تابع حركة العمل والمهام اليومية.</p></div></div>${canView('erp')?button('مركز ERP ←','go-erp','','secondary'):''}<time datetime="${today()}" class="overview-today">${new Date().toLocaleDateString('ar-EG',{timeZone:'Africa/Cairo',weekday:'long',day:'numeric',month:'long'})}</time></header>
      <section id="overview-summary" class="overview-summary" aria-labelledby="overview-summary-title">${overviewSummary()}</section>
      <div class="overview-workflow"><div class="overview-work">${work?.dashboard()||''}</div>${overviewFollowup(low,counts[2])}</div>` +
      (!state.products.length ? catalogBanner() : '') +
      (!state.products.length && isAdmin() ? `<div class="onboarding"><span class="stat-icon">${icon('monitor')}</span><div><h3>ابدأ بتنظيم شركتك</h3><p>أضف بيانات الشركة، ثم سجّل الأصناف والعملاء لإنشاء أول فاتورة.</p></div>${button('بيانات الشركة','go-settings','','secondary small')}${button('إضافة أول صنف','new-product','','primary small','plus')}</div>` : '') +
      (window.TechDeskEnterpriseUI ? window.TechDeskEnterpriseUI.dashboard() : `<section class="panel"><div class="panel-header"><h2>حركة المبيعات · آخر ٧ أيام</h2></div><div class="chart-body">${chart()}</div></section>`) +
      `<div class="grid-dashboard"><section class="panel"><div class="panel-header"><div><h2>أحدث فواتير البيع</h2><p class="panel-subtitle">آخر العمليات المسجلة</p></div><button class="text-button" data-action="overview-filter" data-id="all-sales">كل الفواتير ←</button></div>${table(['الفاتورة','العميل','الإجمالي','الحالة',''], latest.map(x=>`<tr><td><span class="mono table-title">${escape(x.number)}</span><small class="table-note">${localDate(x.createdAt)}</small></td><td>${escape(x.customerName)}</td><td>${cash(x.total)}</td><td>${recordStatus(x)}</td><td><div class="row-actions">${rowButton('عرض','invoice-detail',x.id)}</div></td></tr>`),'أول فاتورة ستظهر هنا بمجرد حفظها.')}<div class="table-footer"><span>${number(state.invoices.length)} فاتورة مسجلة</span><span>تحديث تلقائي بعد كل عملية</span></div></section><div class="dashboard-side-stack">${repairsPanel}
      <section class="panel"><div class="panel-header"><div><h2>تنبيهات المخزون</h2><p class="panel-subtitle">أصناف وصلت إلى حد التنبيه</p></div>${badge(number(low.length)+' صنف','orange')}</div>${table(['الصنف','الرصيد',''],low.slice(0,5).map(x=>`<tr><td><span class="table-title">${escape(x.name)}</span><small class="table-note mono">${escape(x.sku)}</small></td><td class="low-stock">${number(x.stock)}</td><td><div class="row-actions">${rowButton('توريد','purchase',x.id)}</div></td></tr>`),'لا توجد أصناف تحتاج إلى توريد حاليًا.')}<div class="table-footer"><span>حد التنبيه قابل للتعديل لكل صنف</span><button class="text-button" data-action="overview-filter" data-id="stock">المخزون المنخفض ←</button></div></section></div></div></div>`;
  }
  const departmentIcon = d => ({ computer: 'monitor', phones: 'phone', cameras: 'camera', other: 'box' })[d] || 'grid';
  const productPrice = x => x.priceSet ? cash(x.price) : badge('بانتظار التسعير', 'orange');
  function departmentTabs(selected, action, list = state.products.filter(x => !x.archived)) {
    return `<div class="department-tabs" aria-label="أقسام البضاعة">${[['all', 'كل البضاعة'], ...Object.entries(M.departments)].map(([id, label]) => `<button type="button" class="department-tab ${id === selected ? 'selected' : ''}" data-action="${action}" data-id="${id}" aria-pressed="${id === selected}"><span class="department-icon">${icon(departmentIcon(id))}</span><span>${label}<small>${number(list.filter(x => id === 'all' || x.department === id).length)} صنف</small></span></button>`).join('')}</div>`;
  }
  function catalogBanner() {
    if (!isAdmin()) return '';
    const batch = state.catalogBatches.find(x => x.id === 'supplied-stock-20261017-v1');
    return `<div class="catalog-banner"><span class="catalog-symbol">${icon(batch ? 'check' : 'box')}</span><div><b>${batch ? 'قائمة البضاعة جاهزة في المخزون' : 'قائمة البضاعة المرسلة جاهزة للإضافة'}</b><p>${batch ? `${number(batch.count)} صنف مضاف · ${number(batch.units)} وحدة افتتاحية${batch.skipped ? ` · ${number(batch.skipped)} صنف موجود تم تخطيه` : ''}` : '٩٣ صنفًا بالكميات والتكلفة وضمان المورد. يمكنك مراجعتها قبل الإضافة.'}</p></div>${button(batch ? 'عرض القائمة' : 'مراجعة وإضافة', 'catalog', '', 'secondary small')}</div>`;
  }
  function renderProducts() {
    if (stockTab === 'ledger' && isFinance()) return renderInventoryLedger();
    const lookup=stockWarehouse==='all'?null:M.warehouseStockLookup(state), items = shownProducts(lookup), active = state.products.filter(x => !x.archived), pending = active.filter(x => !x.priceSet);
    const pageSize = 25, pageCount = Math.max(1, Math.ceil(items.length / pageSize)); productPage = Math.min(Math.max(1, productPage), pageCount);
    const pageItems = items.slice((productPage - 1) * pageSize, productPage * pageSize);
    const categories = [...new Set(state.products.filter(x => filters.department === 'all' || x.department === filters.department).map(x => x.category))].sort((a, b) => a.localeCompare(b, 'ar'));
    return heading('البضاعة والمخزون', 'ابحث عن المنتج، تابع رصيده وسجّل التوريد والجرد من مكان واحد.', button('إضافة صنف', 'new-product', '', 'secondary', 'plus') + button('ملصقات الباركود', 'labels-open', '', 'secondary', 'box') + button('فاتورة شراء', 'purchase', '', 'primary', 'down'), 'دليل منتجاتك') + inventoryTabs() + (isFinance() ? `<div class="inventory-shortcuts">${button('جرد مخزن', 'stock-count', '', 'secondary', 'check')+button('تحويل بضاعة','sw-transfer','','secondary')}${button('تسعير البضاعة', 'price-list', '', 'secondary', 'receipt')}<span>اختر المخزن لعرض كمياته. التسعير والتكلفة موحدان للصنف على مستوى الشركة.</span></div>` : '') + catalogBanner() +
      `<div class="inventory-metrics"><div><small>أصناف نشطة</small><b>${number(active.length)}</b></div><div><small>وحدات متاحة</small><b>${number(active.reduce((n, x) => n + productQty(x,lookup), 0))}</b></div><div><small>بانتظار التسعير</small><b>${number(pending.length)}</b></div><div><small>${isFinance() ? 'قيمة المخزون بالتكلفة' : 'أصناف نفدت'}</small><b>${isFinance() ? decimal(state.products.reduce((n, x) => n + productQty(x,lookup) * x.cost, 0)) + ' <small>ج.م</small>' : number(active.filter(x => !productQty(x,lookup)).length)}</b></div></div>` + departmentTabs(filters.department, 'stock-department') +
      `<section class="panel inventory-panel"><div class="stock-catalog-search"><label for="product-query">بحث الصنف</label><input type="search" id="product-query" value="${escape(query)}" autocomplete="off" maxlength="160" placeholder="الاسم، كود الصنف أو امسح الباركود…"><span role="status">${number(items.length)} نتيجة</span></div><div class="toolbar"><label class="stock-scope-control">المخزن<select id="stock-warehouse" aria-label="مخزن عرض الرصيد">${options([['all','إجمالي الشركة'],...(state.ledger?.warehouses||[]).filter(w=>w.active!==false).map(w=>[w.id,w.name])],stockWarehouse)}</select></label><select id="product-category" aria-label="التصنيف الفرعي">${options([['', 'كل التصنيفات'], ...categories.map(x => [x, x])], filters.category)}</select><select id="product-filter" aria-label="حالة المخزون">${options([['active', 'الأصناف النشطة'], ['unpriced', 'بانتظار التسعير'], ['low', 'مخزون منخفض'], ['zero', 'نفد المخزون'], ...(isFinance() ? [['archived', 'المؤرشفة'], ['all', 'كل الأصناف']] : [])], filters.product)}</select>${button('تصدير CSV', 'export', '', 'secondary small', 'down')}</div>${table(['الصنف', 'القسم / التصنيف', ...(isFinance() ? ['التكلفة'] : []), 'سعر البيع', 'الرصيد', 'الإجراءات'], pageItems.map(x => `<tr><td><div class="product-cell"><span class="product-letter ${x.department}">${icon(departmentIcon(x.department))}</span><div><b class="table-title">${escape(x.name)}</b><small class="table-note"><span class="mono">${escape(x.sku)}</span>${x.sourceCode ? ' · الأصلي <bdi>' + escape(x.sourceCode) + '</bdi>' : ''}${x.barcode ? ' · باركود <bdi>' + escape(x.barcode) + '</bdi>' : ''}</small></div></div></td><td><span class="department-label">${M.departments[x.department]}</span><small class="table-note">${escape(x.category)}</small></td>${isFinance() ? `<td>${cash(x.cost)}</td>` : ''}<td>${productPrice(x)}</td><td><b class="stock-number ${productQty(x,lookup) === 0 ? 'low-stock' : ''}">${number(productQty(x,lookup))}</b><small class="table-note">${escape(x.unit)}${stockWarehouse!=='all'?' · إجمالي الشركة '+number(x.stock):''}${x.archived ? ' · مؤرشف' : productQty(x,lookup) === 0 ? ' · غير متاح' : ''}</small></td><td><div class="row-actions">${rowButton('تفاصيل', 'product-detail', x.id) + (x.archived ? '' : rowButton('باركود', 'labels-open', x.id))}${rowButton('تعديل', 'edit-product', x.id)}${rowButton('حركات', 'stock-history', x.id)}${isFinance() ? rowButton(x.archived ? 'تفعيل' : 'أرشفة', 'archive', x.id) : ''}</div></td></tr>`), 'لا توجد أصناف مطابقة. جرّب اسمًا أقصر أو غيّر القسم أو التصنيف.')}<div class="pagination"><span>عرض ${number(items.length ? (productPage - 1) * pageSize + 1 : 0)}–${number(Math.min(productPage * pageSize, items.length))} من ${number(items.length)}</span><div><button type="button" class="button secondary small" data-action="products-prev"${productPage === 1 ? ' disabled' : ''}>السابق</button><b>${number(productPage)} / ${number(pageCount)}</b><button type="button" class="button secondary small" data-action="products-next"${productPage === pageCount ? ' disabled' : ''}>التالي</button></div></div></section>`;
  }
  function productDetail(id) {
    const x = find(state.products, id);
    showDialog(x.name, `<div class="detail-list"><div><small>الكود الداخلي</small><p class="mono">${escape(x.sku)}</p></div><div><small>الكود الأصلي للمورد</small><p class="mono">${escape(x.sourceCode || 'غير محدد')}</p></div><div><small>الباركود المستخدم في الطباعة</small><p class="mono"><bdi>${escape(M.labelCode(x) || 'غير محدد')}</bdi></p></div><div><small>القسم والتصنيف</small><p>${M.departments[x.department]} · ${escape(x.category)}</p></div><div><small>الرصيد المتاح</small><p>${number(x.stock)} ${escape(x.unit)}</p></div><div><small>سعر البيع</small><p>${productPrice(x)}</p></div>${isFinance() ? `<div><small>تكلفة الوحدة</small><p>${cash(x.cost)}</p></div>` : ''}<div class="full"><small>ضمان المورد كما ورد في القائمة</small><p>${escape(x.warranty || 'غير محدد في المصدر')}</p></div>${x.note ? `<div class="full"><small>ملاحظات الصنف</small><p class="paragraph">${escape(x.note)}</p></div>` : ''}</div><div class="action-grid">${button('تعديل الصنف', 'edit-product', id, 'primary')}${x.archived ? '' : button('طباعة باركود', 'labels-open', id, 'secondary')}${button('فاتورة جديدة', 'new-invoice', id, 'secondary', 'receipt')}</div>`, null, 'وصف الضمان مرجع من المورد. راجع شروط ضمان العميل قبل اعتمادها على الفاتورة.');
  }
  async function catalogForm() {
    const catalog = await api('catalog'), batch = state.catalogBatches.find(x => x.id === catalog.id), rows = M.catalogPreview(state, catalog), fresh = rows.filter(x => !x.existing);
    showDialog(batch ? 'قائمة البضاعة المرسلة' : 'مراجعة إضافة البضاعة', `<div class="summary-strip"><div><small>عدد الأصناف</small><strong>${number(rows.length)}</strong></div><div><small>إجمالي الوحدات</small><strong>${number(rows.reduce((n, x) => n + x.stock, 0))}</strong></div><div><small>قيمة القائمة بالتكلفة</small><strong>${decimal(rows.reduce((n, x) => n + x.sourceTotal, 0))} ج.م</strong></div></div><p class="notice">الأسعار تكلفة شراء؛ سعر البيع غير محدد. تُضاف الكميات كرصيد افتتاحي دون حركة نقدية. كل صنف مستقل حتى لو تكرر كود المورد.</p>${!batch && fresh.length !== rows.length ? `<p class="notice orange">سيُتخطى ${number(rows.length - fresh.length)} صنفًا لوجود نفس الاسم بالفعل؛ لن تتغير كمياته أو تكلفته. ستُضاف ${number(fresh.length)} أصناف جديدة.</p>` : ''}${batch ? `<p class="notice">أُضيفت القائمة بتاريخ ${localDate(batch.at)}. لا تُضاف مرة أخرى عند التحديث أو إعادة التشغيل.</p>` : ''}${table(['الكود الداخلي / الأصلي', 'اسم المنتج', 'الكمية', 'تكلفة الوحدة', 'الإجمالي', 'ضمان المورد'], rows.map(x => `<tr><td><span class="mono">${escape(x.sku)}</span><small class="table-note mono">${escape(x.sourceCode)}</small></td><td>${escape(x.name)}${!batch && x.existing ? '<small class="table-note low-stock">موجود — سيُتخطى</small>' : ''}</td><td>${number(x.stock)}</td><td>${cash(x.cost)}</td><td>${cash(x.sourceTotal)}</td><td>${escape(x.warranty || 'غير محدد')}</td></tr>`))}<h3 style="margin-top:20px">سياسة المورد المرسلة</h3><p class="paragraph muted">${escape(catalog.policy)}</p>`, batch ? null : async () => {
      await execute('catalogImport', {}, 'تمت إضافة البضاعة دون تكرار القائمة'); closeDialog(); navigate('products');
    }, batch ? 'نسخة مرجعية من المصدر؛ الرصيد الحالي يظهر في صفحة البضاعة.' : 'راجع المطابقة، ثم أضف الأصناف والكميات مرة واحدة.', true, 'إضافة البضاعة للمخزون');
  }
  function applyPercentValue(baseValue, percentBp, direction) {
    if (direction < 0 && percentBp >= 10000) throw new Error('نسبة التخفيض يجب أن تكون أقل من ١٠٠٪');
    const factor = 10000n + BigInt(direction) * BigInt(percentBp);
    const computed = Number((BigInt(baseValue) * factor + 5000n) / 10000n);
    if(!Number.isSafeInteger(computed)||computed<0||computed>1000000000000)throw new Error('السعر الناتج يتجاوز الحد المدعوم؛ راجع السعر والنسبة');
    return computed;
  }
  function priceList() {
    const items = shownProducts().filter(x => !x.archived), rows = items;
    if (!rows.length) { toast('لا توجد أصناف للتسعير ضمن العرض الحالي', true); return; }
    showDialog('تسعير البضاعة والتحكم في نسب الأسعار', `<div class="notice">تحكّم في نسبة زيادة أو خفض الأسعار للبضاعة كلها دفعة واحدة أو لكل منتج لوحده، أو اكتب سعر البيع مباشرة.</div><div class="pricing-tools"><label>النسبة % <input id="pricing-margin" inputmode="decimal" value="10" placeholder="مثال: 15" aria-label="نسبة الزيادة أو التخفيض"></label><label>حساب النسبة من <select id="pricing-base" aria-label="أساس حساب النسبة"><option value="price">سعر البيع الحالي (أو التكلفة لغير المسعّر)</option><option value="cost">تكلفة الشراء</option></select></label><label>تطبيق على <select id="pricing-scope" aria-label="نطاق التطبيق"><option value="all">كل الأصناف الظاهرة</option><option value="priced">الأصناف المسعّرة فقط</option><option value="unpriced">الأصناف غير المسعّرة فقط</option></select></label>${button('+ زيادة الكل بالنسبة %', 'price-increase-all', '', 'primary small')}${button('− تخفيض الكل بالنسبة %', 'price-decrease-all', '', 'secondary small')}${button('تعبئة الخانات الفارغة', 'fill-prices', '', 'secondary small')}</div><label class="batch-search" style="margin:10px 0"><span>بحث سريع داخل قائمة التسعير</span><input id="pricing-search" type="search" autocomplete="off" placeholder="ابحث باسم المنتج أو الكود لتعديل أسعاره فقط…"></label>${table(['الصنف / الكود', 'التكلفة', 'نسبة المنتج لوحده %', 'سعر البيع (ج.م)'], rows.map(x => `<tr class="pricing-row" data-product-id="${escape(x.id)}"><td><b>${escape(x.name)}</b><small class="table-note mono">${escape(x.sku)}</small></td><td>${cash(x.cost)}</td><td><div class="row-actions"><input class="row-percent-input" data-ephemeral="true" data-product-id="${escape(x.id)}" inputmode="decimal" placeholder="%" aria-label="نسبة تعديل ${escape(x.name)}" style="width:72px;direction:ltr;text-align:center"><button type="button" data-action="row-price-up" data-id="${escape(x.id)}" aria-label="زيادة سعر ${escape(x.name)} بالنسبة">+%</button><button type="button" data-action="row-price-down" data-id="${escape(x.id)}" aria-label="تخفيض سعر ${escape(x.name)} بالنسبة">−%</button></div></td><td><input class="price-list-input" data-product-id="${escape(x.id)}" aria-label="سعر ${escape(x.name)}" inputmode="decimal" value="${x.priceSet ? inputMoney(x.price) : ''}" placeholder="غير محدد"></td></tr>`))}`, async () => {
      const prices = [...$('modal-content').querySelectorAll('.price-list-input')].filter(el => el.value.trim()).map(el => ({ id: el.dataset.productId, price: M.amount(el.value) }));
      if (!prices.length) throw new Error('أدخل سعرًا واحدًا على الأقل');
      await execute('priceList', { items: prices }, 'تم حفظ أسعار البيع'); closeDialog();
    }, 'تعديل أسعار البضاعة كلها بنسبة مئوية أو تسعير كل صنف لوحده.', true, 'حفظ أسعار البيع');
  }

  const canEditInvoice = x => isFinance() && x && (!state.ledger.closedThrough||M.accounting.day(x.createdAt)>state.ledger.closedThrough) && x.status === 'active' && !(x.creditTotal || 0) && !(state.ledger?.returns || []).some(r=>r.type==='sale'&&r.documentId===x.id) && !x.deliveryId && !x.quoteId && !(state.ledger?.orders || []).some(o => o.kind === 'sale' && o.status === 'converted' && o.documentId === x.id) && !(state.shipping?.shipments || []).some(s => s.invoiceId === x.id && ['draft', 'in_transit', 'delivered', 'returning'].includes(s.status)) && !x.payments.some(p => p.method === 'cod');
  function renderSales() {
    const items = shownSales(), summary = M.invoiceSummary(items), page = pageSlice(items, salesPage); salesPage = page.page;
    return heading('المبيعات والفواتير', 'ابحث برقم الفاتورة أو العميل أو الهاتف أو اسم أي منتج فيها.', button('فاتورة جديدة', 'new-invoice', '', 'primary', 'plus')) +
      `<div class="inventory-metrics sales-metrics"><div><small>صافي الفواتير بعد المرتجعات</small><b>${decimal(summary.total)} <small>ج.م</small></b></div><div><small>صافي المحصّل بعد المردود</small><b>${decimal(summary.paid)} <small>ج.م</small></b></div><div><small>المتبقي عليها الآن</small><b>${decimal(summary.due)} <small>ج.م</small></b></div><div><small>نتائج البحث</small><b>${number(summary.count)} <small>فاتورة</small></b><small>منها ${number(summary.cancelled)} ملغاة</small></div></div>
      <section class="panel"><div class="document-period">${[['all', 'كل الفترات'], ['today', 'اليوم'], ['week', 'آخر ٧ أيام'], ['month', 'هذا الشهر']].map(([id, label]) => `<button type="button" class="button ${salesPreset === id ? 'light' : 'secondary'} small" data-action="sales-preset" data-id="${id}" aria-pressed="${salesPreset === id}">${label}</button>`).join('')}<label>من <input id="sales-from" type="date" value="${salesFrom}"></label><label>إلى <input id="sales-to" type="date" value="${salesTo}"></label>${button('تطبيق الفترة', 'sales-apply', '', 'secondary small')}${button('مسح الفلاتر', 'sales-reset', '', 'secondary small')}</div><p class="scope-note">الفترة حسب تاريخ إصدار الفاتورة. التحصيل والمتبقي يعرضان الحالة الحالية؛ الفواتير الملغاة مستبعدة من الإجماليات.</p><div class="toolbar"><select id="sales-filter" aria-label="حالة الفاتورة">${options([['all', 'كل الفواتير'], ['unpaid', 'مبالغ مستحقة'], ['partial', 'سداد جزئي'], ['paid', 'فواتير مسددة'], ['cancelled', 'فواتير ملغاة']], filters.sales)}</select><span class="count">${number(items.length)} فاتورة</span>${button('تصدير CSV', 'export', '', 'secondary small', 'down')}</div>${table(['الفاتورة / التاريخ', 'العميل', 'الإجمالي الأصلي', 'المدفوع الأصلي', 'المتبقي', 'الحالة', 'الإجراءات'], page.items.map(x => `<tr><td><b class="table-title mono">${escape(x.number)}</b><small class="table-note">${localDate(x.createdAt)}</small></td><td>${escape(x.customerName)}<small class="table-note mono">${escape(x.customerPhone)}</small></td><td>${cash(x.total)}${x.creditTotal?'<small class="table-note">مرتجعات '+decimal(x.creditTotal)+' ج.م</small>':''}</td><td>${cash(M.paid(x))}${x.status === 'cancelled' ? '<small class="table-note">تم رد المبلغ</small>' : ''}</td><td>${cash(M.due(x))}</td><td>${recordStatus(x)}</td><td><div class="row-actions">${rowButton('عرض', 'invoice-detail', x.id)}${canEditInvoice(x) ? rowButton('تعديل', 'edit-invoice', x.id) : ''}${M.due(x) ? rowButton('تحصيل', 'invoice-payment', x.id) : ''}${rowButton('طباعة', 'print-invoice', x.id)}${invoiceOutput?rowButton('واتساب', 'invout-contact', x.id):''}${rowButton('نسخ لفاتورة جديدة', 'repeat-invoice', x.id)}</div></td></tr>`), 'لا توجد فواتير مطابقة. جرّب مسح الفلاتر أو تغيير الفترة.')}${pageNavigation(page, 'sales')}</section>`;
  }
  function renderCustomers() {
    const careView=window.TechDeskCareUI?.render();if(careView)return careView;
    const items = state.customers.filter(match);
    return heading('العملاء', 'بيانات التواصل وأرصدة البيع والصيانة في سجل واحد.', button('إضافة عميل', 'new-customer', '', 'primary', 'plus')) + (window.TechDeskCareUI?.navigation()||'') +
      `<section class="panel"><div class="toolbar"><span class="tag-count">${number(items.length)} عميل</span><span class="count">الأرصدة تشمل الصيانة غير المسلّمة؛ التفصيل في كشف الحساب</span>${button('تصدير CSV', 'export', '', 'secondary small', 'down')}</div>${table(['العميل', 'رقم الهاتف', 'فواتير البيع', 'أوامر الصيانة', 'الرصيد المتبقي *', 'الإجراءات'], items.slice().reverse().map(x => `<tr><td><b class="table-title">${escape(x.name)}</b><small class="table-note">${escape(x.note.slice(0, 60))}</small></td><td><span class="mono">${escape(x.phone || '—')}</span></td><td>${number(state.invoices.filter(z => z.customerId === x.id).length)}</td><td>${number(state.repairs.filter(z => z.customerId === x.id).length)}</td><td>${cash(M.customerDue(state, x.id))}</td><td><div class="row-actions">${rowButton('كشف حساب', 'customer-detail', x.id)}${rowButton('تعديل', 'edit-customer', x.id)}${window.TechDeskCareUI?rowButton('ملف العميل CRM','crm-profile',x.id):''}</div></td></tr>`), 'أضف العملاء لتسجيل البيع الآجل وأوامر الصيانة.')}</section>`;
  }
  function renderRepairs() {
    const items = shownRepairs();
    return heading('مركز الصيانة', 'من استلام الجهاز إلى تسليمه… كل التفاصيل محفوظة.', button('استلام جهاز', 'new-repair', '', 'primary', 'plus')+(window.TechDeskCareUI?button('متابعات الصيانة','crm-board','repair','secondary'):'')) +
      `<section class="panel"><div class="toolbar"><select id="repair-filter" aria-label="حالة الصيانة">${options([['open', 'أجهزة قيد المتابعة'], ['all', 'كل الأوامر'], ...Object.entries(statusNames)], filters.repairs)}</select><span class="count">${number(items.length)} أمر صيانة</span>${button('تصدير CSV', 'export', '', 'secondary small', 'down')}</div>${table(['أمر الصيانة', 'الجهاز / العميل', 'التسليم المتوقع', 'القيمة / المتبقي', 'الحالة', 'الإجراءات'], items.slice().reverse().map(x => `<tr><td><b class="table-title mono">${x.number}</b><small class="table-note">${localDate(x.createdAt)}</small></td><td><b class="table-title">${escape(x.device)}</b><small class="table-note">${escape(x.customerName)}</small></td><td>${x.expected ? localDate(x.expected + 'T12:00:00') : 'غير محدد'}${x.expected && x.expected < today() && !['delivered', 'cancelled'].includes(x.status) ? '<small class="table-note low-stock">تجاوز الموعد المتوقع</small>' : ''}</td><td>${cash(x.total)}<small class="table-note">المتبقي ${decimal(M.due(x))}</small></td><td>${repairBadge(x)}</td><td><div class="row-actions">${rowButton('تفاصيل', 'repair-detail', x.id)}${!['delivered', 'cancelled'].includes(x.status) ? rowButton('تحديث', 'edit-repair', x.id) : ''}${M.due(x) ? rowButton('تحصيل', 'repair-payment', x.id) : ''}${window.TechDeskCareUI?rowButton('واتساب','crm-message','repair:'+x.id):''}</div></td></tr>`), 'أضف أمر استلام جديدًا لمتابعة الجهاز هنا.')}</section>`;
  }
  function renderExpenses() {
    const items = state.expenses.filter(match).slice().reverse();
    return heading('المصروفات', 'سجّل المصروفات التشغيلية لمتابعة نتيجة أعمالك.', button('تسجيل مصروف', 'new-expense', '', 'primary', 'plus')) +
      `<div class="notice">توريد البضاعة يُسجّل من «الأصناف والمخزون ← توريد مخزون» حتى لا يُحسب مرتين.</div><section class="panel"><div class="toolbar"><span class="tag-count">${number(items.length)} مصروف مسجل</span><span class="count">إجمالي النشط ${decimal(items.filter(x => x.status === 'active').reduce((n, x) => n + x.amount, 0))} ج.م</span>${button('تصدير CSV', 'export', '', 'secondary small', 'down')}</div>${table(['التاريخ', 'وصف المصروف', 'التصنيف', 'المبلغ', 'الحالة / ملاحظات', ''], items.map(x => `<tr><td>${localDate(x.at)}</td><td class="table-title">${escape(x.title)}</td><td>${escape(x.category)}</td><td>${cash(x.amount)}</td><td class="paragraph">${x.status === 'cancelled' ? badge('ملغي • تم استرداده', 'gray') : ''}${escape(x.note)}</td><td><div class="row-actions">${rowButton('عرض التفاصيل', 'expense-detail', x.id)}${x.status === 'active' ? rowButton('إلغاء واسترداد', 'void-expense', x.id) : ''}</div></td></tr>`), 'لا توجد مصروفات مسجلة.')}</section>`;
  }
  const reportTabs = { profit: 'الأرباح والخسائر', cash: 'حركة الأموال', balances: 'مستحقات العملاء' };
  const periodNames = { today: 'اليوم', week: 'آخر ٧ أيام', month: 'الشهر الحالي', 'last-month': 'الشهر السابق', year: 'السنة الحالية', all: 'كل السجلات' };
  const periodLabel = () => localDate(reportFrom + 'T12:00:00') + ' — ' + localDate(reportTo + 'T12:00:00');
  function reportControls() {
    return `<section class="panel finance-period"><div class="period-presets">${Object.entries(periodNames).map(([key, name]) => `<button type="button" class="${reportPreset === key ? 'selected' : ''}" data-action="report-preset" data-id="${key}" aria-pressed="${reportPreset === key}">${name}</button>`).join('')}</div><div class="finance-dates"><label>من <input type="date" id="report-from" value="${reportFrom}" aria-label="بداية التقرير"></label><label>إلى <input type="date" id="report-to" value="${reportTo}" aria-label="نهاية التقرير"></label>${button('عرض النتيجة', 'report-apply', '', 'primary small', 'check')}<small>عدّل التاريخين ثم اضغط «عرض النتيجة». التاريخ حسب جهازك.</small></div></section>`;
  }
  function profitRows(r) {
    return [
      ['مبيعات قبل الخصم', r.grossSales, 'الفواتير التي صدرت خلال الفترة', ''],
      ['خصومات البيع', -r.discounts, 'خصم الفواتير الصادرة خلال الفترة', ''],
      ['إلغاءات فواتير البيع', -r.salesReturns, 'تُخصم بتاريخ إلغاء الفاتورة', ''],
      ['صافي المبيعات', r.sales, 'بعد الخصومات والإلغاءات', 'subtotal'],
      ['تكلفة البضاعة المباعة', -r.cogs, 'تكلفة وقت البيع بعد عكس تكلفة الفواتير الملغاة', ''],
      ['مجمل ربح البيع', r.margin, 'صافي المبيعات ناقص تكلفة البضاعة المباعة', 'subtotal'],
      ['إيراد الصيانة المسلّمة', r.repairRevenue, 'تدخل الإيراد عند تسليم الجهاز', ''],
      ['صافي المصروفات', -r.expenses, 'المصروفات المسجلة ناقص ما تم استرداده', ''],
      [r.profit < 0 ? 'صافي الخسارة المسجلة' : r.profit > 0 ? 'صافي الربح المسجل' : 'صافي النتيجة', r.profit, 'قبل الضرائب وبحسب التكاليف المسجلة', 'total']
    ];
  }
  function profitTable(r) {
    return table(['البيان', 'القيمة (ج.م)', 'طريقة الحساب'], profitRows(r).map(([label, value, note, cls]) => `<tr class="finance-${cls || 'row'}"><td>${label}</td><td>${cash(value)}</td><td class="finance-note-cell">${note}</td></tr>`));
  }
  function expenseCategoryTable(r) {
    return table(['نوع المصروف', 'مدفوع', 'مسترد', 'الصافي'], r.expenseCategories.map(x => `<tr><td>${escape(x.category)}</td><td>${cash(x.paid)}</td><td>${cash(x.refunded)}</td><td>${cash(x.net)}</td></tr>`), 'لم تُسجّل مصروفات أو استردادات خلال الفترة.');
  }
  function financeNotes(r) {
    return `<p class="finance-accounting-note">النتيجة حسب السجلات المسجلة وقبل الضرائب. الصيانة تُحسب عند التسليم، وتكاليفها وقطع غيارها تُسجّل كمصروفات. شراء المخزون لا يُخصم من الربح مرة ثانية؛ تدخل تكلفة البضاعة عند بيعها.</p>${r.stockLoss || r.stockGain ? `<div class="notice orange"><strong>فروق جرد تحتاج مراجعة:</strong> عجز بالتكلفة ${decimal(r.stockLoss)} ج.م، وزيادة بالتكلفة ${decimal(r.stockGain)} ج.م. تظهر للمراجعة خارج صافي النتيجة؛ قد تكون تكلفتها مسجلة كمصروف بالفعل. راجع السبب والقيد قبل تسجيل أي مصروف إضافي.</div>` : ''}`;
  }
  function profitBody(r) {
    const cls = r.profit < 0 ? 'loss' : r.profit > 0 ? 'gain' : 'balanced', name = r.profit < 0 ? 'صافي خسارة' : r.profit > 0 ? 'صافي ربح' : 'لا ربح ولا خسارة';
    return `<section class="finance-result ${cls}"><div><span class="eyebrow">${escape(periodLabel())}</span><h2>${name}</h2><strong class="finance-result-value">${decimal(Math.abs(r.profit))} <small>ج.م</small></strong><p>حسب السجلات المسجلة · قبل الضرائب${r.profitMargin === null ? '' : ' · نسبة النتيجة للإيراد ' + new Intl.NumberFormat('ar-EG', { maximumFractionDigits: 1 }).format(r.profitMargin) + '٪'}</p></div><aside><span>${icon('wallet')} صافي حركة الأموال</span><b>${cash(r.cash)}</b><small>الداخل ناقص الخارج خلال الفترة، لكل طرق الدفع.<br>قد يختلف عن الربح، ولا يمثل رصيد خزنة.</small>${button('تفاصيل حركة الأموال', 'report-tab', 'cash', 'secondary small')}</aside></section><div class="stats finance-stats">${stat('صافي المبيعات', r.sales, 'بعد الخصومات والإلغاءات', 'receipt')}${stat('تكلفة البضاعة المباعة', r.cogs, 'تكلفة المنتجات وقت بيعها', 'box', 'orange')}${stat('الصيانة المسلّمة', r.repairRevenue, 'أوامر تسلّمت خلال الفترة', 'tool', 'blue')}${stat('صافي المصروفات', r.expenses, 'بعد استردادات المصروفات', 'wallet', 'purple')}</div><section class="panel finance-breakdown"><div class="panel-header"><div><h2>كيف وصلنا للنتيجة؟</h2><p class="panel-subtitle">كل مبلغ وتأثيره على الربح أو الخسارة</p></div></div>${profitTable(r)}</section><details class="panel finance-details"><summary>تفاصيل المصروفات حسب النوع <span>${number(r.expenseCategories.length)} تصنيف</span></summary>${expenseCategoryTable(r)}</details>${financeNotes(r)}`;
  }
  const financeMatches = value => !M.searchKey(financeQuery) || M.searchKey(financeQuery).split(/\s+/).every(t => M.searchKey(value).includes(t)) || M.searchKey(value).replace(/ /g, '').includes(M.searchKey(financeQuery).replace(/ /g, ''));
  function cashEntries(r) { return r.entries.filter(x => (cashFilter === 'all' || cashFilter === 'in' && x.amount > 0 || cashFilter === 'out' && x.amount < 0) && financeMatches(x.label)); }
  function balanceRows() { return M.accountBalances(state).filter(x => financeMatches(x.name + ' ' + x.phone)); }
  function financeTotal(rows, key) {
    const n = Number(rows.reduce((sum, x) => sum + BigInt(x[key]), 0n));
    if (!Number.isSafeInteger(n)) throw new Error('مجموع الأرصدة أكبر من الدقة المدعومة؛ راجع القيم الكبيرة.'); return n;
  }
  function financePagination(items) {
    const count = Math.max(1, Math.ceil(items.length / 25)); financePage = Math.max(1, Math.min(financePage, count));
    return { rows: items.slice((financePage - 1) * 25, financePage * 25), html: `<div class="pagination"><span>عرض ${number(items.length ? (financePage - 1) * 25 + 1 : 0)}–${number(Math.min(financePage * 25, items.length))} من ${number(items.length)}</span><div><button type="button" class="button secondary small" data-action="report-prev"${financePage === 1 ? ' disabled' : ''}>السابق</button><b>${number(financePage)} / ${number(count)}</b><button type="button" class="button secondary small" data-action="report-next"${financePage === count ? ' disabled' : ''}>التالي</button></div></div>` };
  }
  const financeSearch = label => `<label class="finance-search"><input id="finance-search" type="search" value="${escape(financeQuery)}" placeholder="${label}" aria-label="${label}" autocomplete="off"></label>${financeQuery ? button('مسح البحث', 'report-clear', '', 'secondary small') : ''}`;
  function cashTable(entries, links = true) {
    return table(['التاريخ', 'البيان', 'طريقة التحصيل', 'داخل', 'خارج', ...(links ? ['السجل'] : [])], entries.map(x => `<tr><td>${localDate(x.at)}</td><td class="finance-label-cell">${escape(x.label)}</td><td>${methodNames[x.method] || 'غير مسجل'}</td><td>${x.amount > 0 ? cash(x.amount) : '—'}</td><td>${x.amount < 0 ? cash(-x.amount) : '—'}</td>${links ? `<td>${['invoice', 'repair', 'product', 'expense'].includes(x.source) ? rowButton('فتح', x.source + '-detail', x.refId) : '—'}</td>` : ''}</tr>`), 'لا توجد حركات مطابقة خلال الفترة.');
  }
  function cashBody(r) {
    const items = cashEntries(r), page = financePagination(items);
    return `<div class="stats finance-cash-stats">${stat('إجمالي الأموال الداخلة', r.inflow, 'تحصيلات العملاء + استرداد المصروفات', 'down')}${stat('إجمالي الأموال الخارجة', r.outflow, 'رد مبالغ + توريد مخزون + مصروفات', 'wallet', 'orange')}${stat('صافي حركة الفترة', r.cash, 'الداخل ناقص الخارج · كل طرق الدفع', 'chart', 'blue')}</div><div class="collection-methods">${r.collections.map(x => `<div><small>تحصيل ${methodNames[x.method]}</small><b>${cash(x.amount)}</b></div>`).join('')}</div><p class="finance-accounting-note">هذه حركة الأموال المسجلة خلال الفترة، وليست رصيد خزنة أو بنك. طرق الدفع أعلاه للتحصيلات فقط؛ طريقة صرف المصروفات والمرتجعات والتوريد غير مسجلة.</p><section class="panel"><div class="toolbar finance-toolbar">${financeSearch('ابحث برقم الفاتورة أو العميل أو البيان…')}<select id="finance-cash-filter" aria-label="نوع حركة الأموال">${options([['all', 'كل الحركات'], ['in', 'أموال داخلة'], ['out', 'أموال خارجة']], cashFilter)}</select><span class="count">${number(items.length)} حركة مطابقة</span></div><p class="finance-filter-note">الإجماليات بالأعلى لكل الفترة. البحث والفلتر يحددان جدول التفاصيل والطباعة والتصدير.</p>${cashTable(page.rows)}${page.html}</section>`;
  }
  function balancesTable(rows, links = true) {
    return table(['العميل / الهاتف', 'فواتير بيع', 'صيانة مسلّمة', 'إجمالي مستحق', 'صيانة لم تُسلّم *', ...(links ? ['الإجراءات'] : [])], rows.map(x => `<tr><td><b>${escape(x.name)}</b><small class="table-note mono">${escape(x.phone || '—')}</small></td><td>${cash(x.sales)}</td><td>${cash(x.repairs)}</td><td><b>${cash(x.due)}</b></td><td>${cash(x.pending)}</td>${links ? `<td><div class="row-actions">${x.due ? rowButton('تحصيل', 'customer-collect', x.id) : ''}${rowButton('كشف الحساب', 'customer-detail', x.id)}</div></td>` : ''}</tr>`), 'لا توجد أرصدة مطابقة.');
  }
  function balancesBody() {
    const all = M.accountBalances(state), rows = balanceRows(), page = financePagination(rows);
    return `<div class="finance-current"><b>الأرصدة الحالية حتى الآن</b><span>لا تتغير باختيار فترة التقرير · ${localDate(new Date().toISOString())}</span></div><div class="stats finance-stats">${stat('مستحقات فواتير البيع', financeTotal(all, 'sales'), 'متبقي فواتير البيع غير الملغاة', 'receipt')}${stat('مستحقات صيانة مسلّمة', financeTotal(all, 'repairs'), 'أجهزة تم تسليمها ولم تُسدد بالكامل', 'tool', 'blue')}${stat('إجمالي المستحق', financeTotal(all, 'due'), 'البيع + الصيانة المسلّمة', 'wallet', 'orange')}${stat('رصيد صيانة لم تُسلّم *', financeTotal(all, 'pending'), 'قيمة متبقية قابلة للتحديث قبل التسليم', 'tool', 'purple')}</div><p class="finance-accounting-note">* رصيد الصيانة غير المسلّمة يُعرض منفصلًا؛ لا يدخل إيراد الصيانة ولا إجمالي المستحق أعلاه. كشف الحساب التفصيلي يعرضه أيضًا ضمن أرصدة العميل.</p><section class="panel"><div class="toolbar finance-toolbar">${financeSearch('ابحث باسم العميل أو رقم الهاتف…')}<span class="count">${number(rows.length)} عميل له رصيد مطابق</span>${button('فتح الفواتير للتحصيل', 'report-collect', '', 'light small')}</div><p class="finance-filter-note">الملخص لكل العملاء. البحث يحدد جدول التفاصيل والطباعة والتصدير.</p>${balancesTable(page.rows)}${page.html}</section>`;
  }
  function renderReports() {
    if (!isAdmin()) return emptyView('الحسابات متاحة للمدير', 'سجّل الدخول بحساب مدير لعرض التكاليف والأرباح.');
    const header = heading('الحسابات والأرباح', 'اختَر ما تريد مراجعته، والأرقام موضّحة خطوة بخطوة.', button('تسجيل مصروف', 'new-expense', '', 'primary', 'plus') + button('طباعة / PDF', 'report-print', '', 'secondary', 'print') + button('تصدير التقرير CSV', 'report-export', '', 'secondary', 'down')) + `<div class="finance-tabs" aria-label="أقسام الحسابات">${Object.entries(reportTabs).map(([key, label]) => `<button type="button" data-action="report-tab" data-id="${key}" class="${reportTab === key ? 'selected' : ''}" aria-pressed="${reportTab === key}">${label}</button>`).join('')}</div>`;
    try { return header + (reportTab === 'balances' ? balancesBody() : reportControls() + (reportTab === 'cash' ? cashBody(M.report(state, reportFrom, reportTo)) : profitBody(M.report(state, reportFrom, reportTo)))); }
    catch (error) { return header + (reportTab === 'balances' ? '' : reportControls()) + `<p class="notice danger" role="alert">${escape(error.message)}</p>`; }
  }
  function reportExportRows() {
    if (!isAdmin()) throw new Error('التقرير المالي متاح للمدير فقط');
    const header = [[state.settings.companyName], [reportTabs[reportTab]], [reportTab === 'balances' ? 'أرصدة حالية في' : 'من', reportTab === 'balances' ? today() : reportFrom], ...(reportTab === 'balances' ? [] : [['إلى', reportTo]])];
    if (reportTab === 'balances') {
      const rows = balanceRows();
      return [...header, ['البحث', financeQuery], ['رصيد الصيانة غير المسلّمة منفصل عن المستحق'], ['إجمالي المستحق للنتائج المطابقة', inputMoney(financeTotal(rows, 'due'))], ['رصيد الصيانة غير المسلّمة للنتائج المطابقة', inputMoney(financeTotal(rows, 'pending'))], [], ['العميل', 'الهاتف', 'فواتير بيع', 'صيانة مسلّمة', 'إجمالي مستحق', 'صيانة لم تُسلّم'], ...rows.map(x => [x.name, x.phone, inputMoney(x.sales), inputMoney(x.repairs), inputMoney(x.due), inputMoney(x.pending)])];
    }
    const r = M.report(state, reportFrom, reportTo);
    if (reportTab === 'cash') return [...header, ['الأموال الداخلة لكل الفترة', inputMoney(r.inflow)], ['الأموال الخارجة لكل الفترة', inputMoney(r.outflow)], ['صافي حركة كل الفترة', inputMoney(r.cash)], ['البحث', financeQuery], ['نوع الحركة', { all: 'الكل', in: 'داخلة', out: 'خارجة' }[cashFilter]], ['الحركة لا تمثل رصيد خزنة؛ الإجماليات لكل الفترة والجدول حسب الفلتر'], [], ['التاريخ', 'البيان', 'طريقة التحصيل', 'داخل', 'خارج'], ...cashEntries(r).map(x => [M.date(x.at), x.label, methodNames[x.method] || 'غير مسجل', x.amount > 0 ? inputMoney(x.amount) : '', x.amount < 0 ? inputMoney(-x.amount) : ''])];
    return [...header, ['حسب السجلات المسجلة وقبل الضرائب؛ فروق الجرد للمراجعة خارج النتيجة'], [], ['البيان', 'القيمة بالجنيه', 'طريقة الحساب'], ...profitRows(r).map(([label, value, note]) => [label, inputMoney(value), note]), [], ['عجز جرد بالتكلفة خارج النتيجة', inputMoney(r.stockLoss)], ['زيادة جرد بالتكلفة خارج النتيجة', inputMoney(r.stockGain)], [], ['نوع المصروف', 'مدفوع', 'مسترد', 'صافي'], ...r.expenseCategories.map(x => [x.category, inputMoney(x.paid), inputMoney(x.refunded), inputMoney(x.net)])];
  }
  function exportFinancialReport() {
    download('FTC-' + reportTab + '-' + (reportTab === 'balances' ? today() : reportFrom + '_' + reportTo) + '.csv', M.csv(reportExportRows()), 'text/csv;charset=utf-8'); toast('تم تجهيز التقرير للتنزيل');
  }
  function printFinancialReport() {
    if (!isAdmin()) throw new Error('التقرير المالي متاح للمدير فقط');
    const c = state.settings, r = reportTab === 'balances' ? null : M.report(state, reportFrom, reportTo), balances = reportTab === 'balances' ? balanceRows() : null;
    const content = reportTab === 'profit' ? `<h3>الأرباح والخسائر حسب السجلات</h3>${profitTable(r)}<h3>المصروفات حسب النوع</h3>${expenseCategoryTable(r)}${financeNotes(r)}` : reportTab === 'cash' ? `<div class="summary-strip"><div><small>داخل لكل الفترة</small><strong>${cash(r.inflow)}</strong></div><div><small>خارج لكل الفترة</small><strong>${cash(r.outflow)}</strong></div><div><small>صافي كل الفترة</small><strong>${cash(r.cash)}</strong></div></div><p class="finance-accounting-note">ليست رصيد خزنة. الجدول حسب البحث: ${escape(financeQuery || 'بدون')} · ${escape({ all: 'كل الحركات', in: 'داخلة', out: 'خارجة' }[cashFilter])}. الإجماليات لكل الفترة.</p>${cashTable(cashEntries(r), false)}` : `<p>أرصدة حالية؛ الصيانة غير المسلّمة منفصلة عن إجمالي المستحق. البحث: ${escape(financeQuery || 'بدون')}.</p><div class="summary-strip"><div><small>عملاء مطابقون</small><strong>${number(balances.length)}</strong></div><div><small>إجمالي المستحق للنتائج</small><strong>${cash(financeTotal(balances, 'due'))}</strong></div><div><small>صيانة لم تُسلّم للنتائج</small><strong>${cash(financeTotal(balances, 'pending'))}</strong></div></div>${balancesTable(balances, false)}`;
    $('print-area').innerHTML = `<div class="print-toolbar"><span>معاينة ${reportTabs[reportTab]}</span><div class="heading-actions">${button('رجوع', 'close-print', '', 'secondary')}${button('طباعة / حفظ PDF', 'print-now', '', 'primary', 'print')}</div></div><article class="document finance-document"><div class="document-brand"><div><h2>${escape(c.companyName)}</h2><p class="paragraph">${escape(c.address)}</p><p class="mono">${escape(c.phone)}</p></div><div class="document-title"><b>${reportTabs[reportTab]}</b><p>${reportTab === 'balances' ? 'أرصدة حالية · ' + localDate(new Date().toISOString()) : escape(periodLabel())}</p></div></div>${content}<footer class="finance-print-footer">FTC · أُعد في ${new Date().toLocaleString('ar-EG')} · القيم بالجنيه المصري</footer></article>`;
    $('print-area').hidden = false; document.body.classList.add('print-mode');
  }
  async function onlineBackups(){
    const result=await api('backups');
    showDialog('النسخ السابقة على الخادم','<p class="notice">نزّل النسخة المطلوبة، ثم استخدم «اختيار ملف استعادة» من الإعدادات لمراجعتها واستعادتها. الاستعادة تستبدل بيانات كل الأجهزة وتحفظ نسخة من الحالة الحالية.</p>'+table(['التاريخ','إصدار البيانات','التحميل'],result.backups.map(x=>'<tr><td>'+escape(new Date(x.createdAt).toLocaleString('ar-EG',{timeZone:'Africa/Cairo'}))+'</td><td>'+number(x.revision)+'</td><td>'+rowButton('تنزيل النسخة','online-backup-download',x.id)+'</td></tr>'),'لا توجد تعديلات سابقة بعد.'),null);
  }
  async function healthForm() {
    healthData = await api('health');
    showDialog('فحص البرنامج', `<div class="health-summary ${healthData.ok ? 'ok' : 'failed'}">${icon(healthData.ok ? 'check' : 'tool')}<div><h3>${healthData.ok ? 'الفحص اكتمل بنجاح' : 'توجد نقاط تحتاج مراجعة'}</h3><p>الإصدار ${escape(healthData.version)} · ${new Date(healthData.checkedAt).toLocaleString('ar-EG')}</p></div></div><div class="health-checks">${healthData.checks.map(x => `<div><span>${badge(x.ok ? 'سليم' : 'مراجعة', x.ok ? '' : 'orange')}</span><div><b>${escape(x.label)}</b><p>${escape(x.note)}</p></div></div>`).join('')}</div><p class="inline-hint">عدد النسخ التلقائية: ${number(healthData.backupCount)}. الفحص لا يغيّر بياناتك.</p><div class="action-grid">${button('إعادة الفحص', 'health', '', 'primary')}${button('تنزيل تقرير الفحص', 'health-download', '', 'secondary', 'down')}</div>`, null, 'فحص للملفات والسجلات المحفوظة على جهازك.');
  }
  function invoiceLogoSettings(value) {
    return `<section class="invoice-logo-settings full" aria-labelledby="invoice-logo-title"><div class="invoice-logo-preview"><img id="invoice-logo-preview" alt="معاينة شعار الفاتورة" ${value?'src="'+escape(value)+'"':'hidden'}><span id="invoice-logo-empty" ${value?'hidden':''}>بدون شعار</span></div><div><h3 id="invoice-logo-title">شعار فاتورة العميل</h3><p>اختر صورة PNG أو JPG أو WebP حتى ٤ ميجابايت. يظهر الشعار المحفوظ في معاينة فاتورة البيع وطباعتها.</p><label class="field"><span>اختيار ملف الشعار</span><input type="file" id="invoice-logo-file" accept=".png,.jpg,.jpeg,.webp,image/png,image/jpeg,image/webp"></label><input type="hidden" name="invoiceLogo" value="${escape(value)}"><div class="invoice-logo-actions">${button('إزالة الشعار','invoice-logo-clear','','secondary small')}<span id="invoice-logo-status" role="status"></span></div></div></section>`;
  }
  let invoiceLogoRead=0;
  function syncInvoiceLogo(form, message='') {
    if(!form?.elements.invoiceLogo)return;
    const value=form.elements.invoiceLogo.value, preview=$('invoice-logo-preview');
    preview.hidden=!value;$('invoice-logo-empty').hidden=!!value;
    if(value)preview.src=value;else preview.removeAttribute('src');
    $('invoice-logo-status').textContent=message;
  }
  async function selectInvoiceLogo(input) {
    const form=input.form, file=input.files?.[0];if(!file||!form||!isAdmin())return;
    const read=++invoiceLogoRead;
    form.dataset.logoLoading='true';$('invoice-logo-status').textContent='تجهيز الصورة…';
    try {
      const type=file.type||(/\.png$/i.test(file.name)?'image/png':/\.jpe?g$/i.test(file.name)?'image/jpeg':/\.webp$/i.test(file.name)?'image/webp':'');
      if(!['image/png','image/jpeg','image/webp'].includes(type)||file.size>4*1024*1024)throw Error('اختر صورة PNG أو JPG أو WebP حجمها لا يزيد على ٤ ميجابايت.');
      const data=await new Promise((resolve,reject)=>{const reader=new FileReader();reader.onload=()=>resolve(String(reader.result));reader.onerror=()=>reject(Error('تعذّرت قراءة ملف الشعار'));reader.readAsDataURL(file);});
      const img=new Image();img.src='data:'+type+';base64,'+data.slice(data.indexOf(',')+1);
      try{await img.decode();}catch{throw Error('تعذّر فتح الصورة؛ اختر ملف صورة صالحًا.');}
      const w=img.naturalWidth,h=img.naturalHeight;
      if(!w||!h||w*h>24000000)throw Error('أبعاد الصورة كبيرة. صغّرها ثم اخترها مرة أخرى.');
      const scale=Math.min(1,640/w,240/h),canvas=document.createElement('canvas');
      canvas.width=Math.max(1,Math.round(w*scale));canvas.height=Math.max(1,Math.round(h*scale));
      const ctx=canvas.getContext('2d');
      ctx.drawImage(img,0,0,canvas.width,canvas.height);
      let logo=canvas.toDataURL('image/png');
      if(logo.length>131072){
        ctx.clearRect(0,0,canvas.width,canvas.height);ctx.fillStyle='#fff';ctx.fillRect(0,0,canvas.width,canvas.height);
        ctx.drawImage(img,0,0,canvas.width,canvas.height);
        logo=canvas.toDataURL('image/jpeg',0.82);
      }
      if(read!==invoiceLogoRead||!form.isConnected)return;
      form.elements.invoiceLogo.value=M.invoiceLogo(logo);syncInvoiceLogo(form,'الصورة جاهزة؛ احفظ الإعدادات لتطبيقها.');
      windows?.modalChanged();
    }catch(error){
      if(read===invoiceLogoRead&&form.isConnected){$('invoice-logo-status').textContent=error.message;toast(error.message,true);}
    }finally{
      if(read===invoiceLogoRead&&form.isConnected){delete form.dataset.logoLoading;input.value='';}
    }
  }
  function renderSettings() {
    const s = state.settings;
    return heading('إعدادات الشركة', 'بيانات تظهر في فواتيرك، وأدوات للحفاظ على سجلاتك.') +
      `<div class="settings-grid"><section class="panel"><div class="panel-header"><h2>البيانات الأساسية</h2></div><div class="panel-body"><form id="settings-form" novalidate><div class="form-grid">${field('اسم الشركة', 'companyName', s.companyName, 'text', 'full', 'maxlength="120"')}${field('رقم الهاتف', 'phone', s.phone, 'text', '', 'maxlength="50" dir="ltr"')}${field('العملة', 'currency', 'الجنيه المصري (ج.م)', 'text', '', 'readonly')}${field('العنوان', 'address', s.address, 'text', 'full', 'maxlength="250"')}${textarea('عبارة أسفل الفاتورة', 'invoiceNote', s.invoiceNote, 'full', 500)}${invoiceLogoSettings(state.invoiceLogo||'')}</div>${button('حفظ الإعدادات', 'save-settings', '', 'primary', 'check')}</form></div></section>
      <section class="panel"><div class="panel-header"><h2>النسخ الاحتياطي والبيانات</h2></div><div class="panel-body"><div class="backup-card"><h3>نسخة معك خارج الخادم</h3><p>نزّل نسخة من سجلات الشركة بانتظام. حسابات الدخول منفصلة ولا تتغيّر باستعادة هذه النسخة.</p>${button('تنزيل نسخة احتياطية', 'backup', '', 'light', 'down')}</div><div class="backup-card"><h3>استعادة نسخة محفوظة</h3><p>الاستعادة تستبدل البيانات الحالية. تُحفَظ نسخة تلقائية من الحالة السابقة.</p>${button('اختيار ملف استعادة', 'restore', '', 'secondary')}</div><div class="backup-card"><h3>النسخ التلقائية</h3><p>يحتفظ الخادم بآخر ٢٠ نسخة قبل التعديلات و٣٠ لقطة يومية بتوقيت القاهرة. نزّل نسخة إضافية خارج الخادم بانتظام. استعادة البيانات متاحة للمدير.</p>${button('النسخ المحفوظة على الخادم', 'open-data', '', 'secondary small')}</div><div class="backup-card"><h3>فحص البرنامج</h3><p>راجع سلامة الملفات، والأرصدة والفواتير، والحسابات والنسخ التلقائية.</p>${button('تشغيل الفحص', 'health', '', 'secondary', 'check')}</div><div class="backup-card"><h3>عن هذه النسخة</h3><p>FTC Online 5.25 · مبيعات وصيانة وشحن ومخزون وحسابات مشتركة من الكمبيوتر والموبايل. تظهر التحديثات بين الأجهزة مع الحفاظ على المسودات. تسجيل العمليات يحتاج اتصالًا بالخادم.</p></div></div></section></div>`;
  }
  const quoteStates = { draft: 'مسودة', sent: 'تم إرساله', accepted: 'مقبول', declined: 'مرفوض', converted: 'تحوّل لفاتورة', cancelled: 'ملغي' };
  const quoteBadge = q => badge(quoteStates[q.status], ({ draft: 'gray', sent: 'blue', accepted: '', declined: 'red', converted: 'purple', cancelled: 'gray' })[q.status]);
  const shownQuotes = () => state.quotes.filter(x => match(x) && (filters.quotes === 'all' || filters.quotes === 'open' && ['draft', 'sent', 'accepted'].includes(x.status) || filters.quotes === 'expired' && !['converted', 'cancelled', 'declined'].includes(x.status) && x.validUntil < today() || x.status === filters.quotes));
  function renderQuotes() {
    const items = shownQuotes(), open = state.quotes.filter(x => ['draft', 'sent', 'accepted'].includes(x.status));
    return heading('عروض الأسعار', 'عرض واضح لعميلك… ومتابعة من أول اقتراح لحد فاتورة البيع.', button('عرض سعر جديد', 'new-quote', '', 'primary', 'plus'), 'قبل البيع') +
      `<div class="summary-strip"><div><small>عروض مفتوحة</small><strong>${number(open.length)}</strong></div><div><small>عروض مقبولة</small><strong>${number(state.quotes.filter(x => x.status === 'accepted').length)}</strong></div><div><small>تحولت إلى مبيعات</small><strong>${number(state.quotes.filter(x => x.status === 'converted').length)}</strong></div><div><small>قيمة العروض المفتوحة</small><strong>${decimal(open.reduce((n, x) => n + x.total, 0))} <small>ج.م</small></strong></div></div><div class="notice">عرض السعر لا يحجز المخزون ولا يُحسب إيرادًا. عند قبول العرض وتحويله لفاتورة، يفحص البرنامج الكميات المتاحة ويُثبت البيع بالأسعار المتفق عليها.</div><section class="panel"><div class="toolbar"><select id="quote-filter" aria-label="حالة عرض السعر">${options([['open', 'عروض مفتوحة'], ['all', 'كل العروض'], ['expired', 'منتهية الصلاحية'], ...Object.entries(quoteStates)], filters.quotes)}</select><span class="count">${number(items.length)} عرض سعر</span>${button('تصدير CSV', 'export', '', 'secondary small', 'down')}</div>${table(['عرض السعر', 'العميل', 'القيمة', 'صالح حتى', 'الحالة', 'الإجراءات'], items.slice().reverse().map(x => `<tr><td><b class="table-title mono">${x.number}</b><small class="table-note">${localDate(x.createdAt)} · إصدار ${number(x.version)}</small></td><td>${escape(x.customerName)}</td><td>${cash(x.total)}</td><td>${localDate(x.validUntil + 'T12:00:00')}${x.validUntil < today() && !['converted', 'cancelled'].includes(x.status) ? '<small class="table-note low-stock">انتهت الصلاحية</small>' : ''}</td><td>${quoteBadge(x)}</td><td><div class="row-actions">${rowButton('تفاصيل', 'quote-detail', x.id)}${rowButton('طباعة', 'print-quote', x.id)}${x.status === 'accepted' ? rowButton('تحويل لفاتورة', 'convert-quote', x.id) : ''}</div></td></tr>`), 'أضف عميلًا وأصنافًا ثم جهّز أول عرض سعر.')}</section>`;
  }
  function renderUsers() {
    if (usersData === null) {
      usersData = [];
      api('users').then(result => { usersData = result.users; if (view === 'users') render(); }).catch(error => toast(error.message, true));
      return heading('إدارة المستخدمين', 'حسابات مستقلة وصلاحيات واضحة لكل شخص.') + '<div class="loading"><span class="spinner"></span></div>';
    }
    const users = usersData.filter(match);
    return heading('إدارة المستخدمين', 'أضف حسابًا، حدّد دوره، وتابع حالة وصوله للبرنامج.', button('تحديث القائمة', 'refresh-users', '', 'secondary') + button('إضافة مستخدم', 'new-user', '', 'primary', 'plus'), 'الإدارة') +
      `${window.TechDeskWorkspaceCare?.permissionGuide()||''}<section class="panel"><div class="panel-header"><h2>حسابات الشركة</h2><span class="tag-count">${number(usersData.filter(x => x.active).length)} حساب نشط</span></div>${table(['المستخدم', 'اسم الدخول', 'الصلاحية', 'الحالة', 'تاريخ الإنشاء', 'الإجراءات'], users.map(x => `<tr><td><b class="table-title">${escape(x.name)} ${x.id === currentUser.id ? '<span class="self-label">أنت</span>' : ''}</b></td><td class="mono">${escape(x.username)}</td><td>${badge(M.roles?.[x.role] || (x.role === 'admin' ? 'مدير' : 'موظف'), x.role === 'admin' ? 'purple' : 'blue')}</td><td>${badge(x.active ? 'نشط' : 'معطّل', x.active ? '' : 'gray')}${x.mustChangePassword ? '<small class="table-note">يلزمه تغيير كلمة المرور</small>' : ''}</td><td>${localDate(x.createdAt)}</td><td><div class="row-actions">${rowButton('تعديل', 'edit-user', x.id)}${x.id !== currentUser.id ? rowButton('كلمة مرور مؤقتة', 'reset-user', x.id) : rowButton('تغيير كلمتي', 'password', '')}</div></td></tr>`))}</section><p class="report-note" style="margin-top:16px">تعطيل الحساب أو تغيير صلاحياته أو إعادة تعيين كلمة مروره ينهي جلساته القائمة. يحتفظ البرنامج بسجل العمليات السابقة.</p>`;
  }
  const actionNames = { crmTaskSave:'حفظ متابعة عميل',crmTaskStatus:'حالة متابعة عميل',crmContactLog:'تسجيل تواصل مع عميل', accountBalanceAdjustment:'تصحيح رصيد حساب',accountBalanceAdjustmentReverse:'عكس تصحيح رصيد', scheduledDepreciation:'إهلاك مجدول للأصول',costCenterSave:'حفظ مركز تكلفة',assetSave:'حفظ أصل ثابت',depreciationRun:'ترحيل إهلاك الأصول',assetDispose:'استبعاد أصل ثابت',assetPayment:'سداد مستحق أصل',employeeSave:'حفظ بيانات موظف',payrollSettings:'إعداد احتساب الأجور',employeeLoan:'صرف سلفة موظف',employeeLoanRepay:'سداد سلفة موظف',payrollAccrue:'استحقاق مرتبات شهرية',payrollPay:'صرف مرتبات',payrollRemit:'توريد ضرائب وتأمينات الأجور',taxWithholding:'تسوية بخصم ضريبي',taxRemit:'توريد أو تسوية خصم ضريبي',approvalRuleSave:'حفظ قاعدة موافقة',approvalDecision:'قرار اعتماد طلب',approvalCancel:'سحب طلب موافقة',deliveryIssue:'إصدار إذن تسليم مخزني',deliveryInvoice:'فوترة إذن تسليم',deliveryCancel:'إلغاء إذن تسليم وإرجاع البضاعة',quoteOrder:'تحويل عرض سعر لأمر بيع',bulkProducts:'استيراد دفعة أصناف أو أسعار',governmentSettings:'إعداد الربط الحكومي', carrierSave:'حفظ شركة شحن',shipmentSave:'حفظ شحنة',shipmentDispatch:'تسليم شحنة للناقل',shipmentStatus:'حالة الشحنة',shipmentCod:'تحديث تحصيل الشحنة',shipmentCollect:'تحصيل الناقل',shipmentCollectionReverse:'عكس تحصيل الناقل',carrierCharge:'مصروف شركة شحن',carrierChargeVoid:'عكس مصروف الشحن',carrierSettle:'تسوية شركة شحن',carrierSettleReverse:'عكس تسوية الشحن',paymentSettings:'إعداد وسائل الدفع',paymentTransfer:'حركة بنك أو محفظة',paymentTransferReverse:'عكس حركة بنك أو محفظة', supplierInvoiceImport:'إضافة فاتورة المورد المرفقة', accountSave:'حفظ حساب',journalPost:'قيد يدوي',journalReverse:'عكس قيد',ledgerSettings:'إعداد المحاسبة',ledgerClose:'إقفال فترة',supplier:'حفظ مورد',partyProfile:'بيانات طرف ضريبية',partyOpening:'رصيد طرف افتتاحي',purchaseInvoice:'فاتورة شراء',purchaseReturn:'مرتجع شراء',salesReturn:'مرتجع بيع',partyPayment:'تحصيل أو سداد',moneyTransfer:'تحويل مالي',moneyOpening:'رصيد نقدي افتتاحي',warehouse:'تعريف مخزن',warehouseTransfer:'تحويل مخزني',warehouseCount:'جرد مخزن',tradeOrder:'أمر بيع أو شراء',orderApprove:'اعتماد أمر',orderConvert:'تحويل أمر',orderCancel:'إلغاء أمر',cheque:'تسجيل شيك',chequeUpdate:'تحديث شيك',bankReconcile:'مطابقة بنكية', purchaseBatch: 'توريد عدة أصناف', stockCount: 'اعتماد جرد المخزون', catalogImport: 'إضافة قائمة البضاعة', priceList: 'تسعير البضاعة', settings: 'تحديث بيانات الشركة', customer: 'حفظ عميل', product: 'حفظ صنف', archive: 'تغيير حالة صنف', purchase: 'توريد مخزون', adjust: 'تسوية مخزون', invoice: 'فاتورة بيع', invoicePayment: 'تحصيل فاتورة', voidInvoice: 'إلغاء فاتورة', repair: 'استلام جهاز', repairUpdate: 'تحديث صيانة', repairPayment: 'تحصيل صيانة', expense: 'تسجيل مصروف', voidExpense: 'استرداد مصروف', quote: 'حفظ عرض سعر', quoteStatus: 'تحديث حالة عرض', quoteConvert: 'تحويل عرض لفاتورة', restore: 'استعادة بيانات', userSetup: 'إنشاء أول مدير', login: 'تسجيل دخول', logout: 'تسجيل خروج', passwordChange: 'تغيير كلمة المرور', 'user-create': 'إضافة مستخدم', 'user-update': 'تعديل مستخدم', 'user-reset': 'إعادة تعيين كلمة مرور' };
  function renderAudit() {
    if (auditData === null) {
      auditData = [];
      api('audit').then(result => { auditData = result.audit; if (view === 'audit') render(); }).catch(error => toast(error.message, true));
      return heading('سجل العمليات', 'من نفّذ العملية؟ ومتى؟') + '<div class="loading"><span class="spinner"></span></div>';
    }
    const rows = auditData.filter(match);
    return heading('سجل العمليات', 'متابعة آخر عمليات الشركة وتغييرات حسابات المستخدمين.', button('تحديث السجل', 'refresh-audit', '', 'secondary'), 'الإدارة') + `<section class="panel"><div class="panel-header"><h2>أحدث ٢٠٠ عملية مطابقة</h2><span class="tag-count">${number(rows.length)} نتيجة</span></div>${table(['الوقت', 'المستخدم', 'العملية', 'المرجع'], rows.slice(0, 200).map(x => {
      const record = [...state.invoices, ...state.repairs, ...state.quotes, ...state.products, ...state.customers, ...(state.ledger?.purchases || []), ...(state.ledger?.suppliers || []), ...(state.ledger?.returns || []), ...(state.ledger?.orders || []), ...(state.shipping?.shipments || []), ...(state.shipping?.carriers || []), ...(state.enterprise?.assets || []), ...(state.enterprise?.employees || []), ...(state.enterprise?.costCenters || []), ...(state.enterprise?.deliveries || []), ...(state.enterprise?.payrolls || [])].find(z => z.id === x.reference);
      return `<tr><td class="mono">${new Date(x.at).toLocaleString('ar-EG')}</td><td class="table-title">${escape(x.userName)}</td><td>${escape(actionNames[x.type] || x.type)}</td><td>${escape(record ? record.number || record.name || record.code || record.month : x.reference || '—')}</td></tr>`;
    }))}<div class="table-footer"><span>يحتفظ السجل بآخر ٥٠٠٠ عملية أعمال وآخر ٥٠٠٠ عملية دخول وإدارة مستخدمين.</span></div></section>`;
  }
  function options(list, selected) { return list.map(([value, label]) => `<option value="${escape(value)}"${value === selected ? ' selected' : ''}>${escape(label)}</option>`).join(''); }
  function field(label, name, value = '', type = 'text', cls = '', attrs = '') {
    const numeric=window.TechDeskFormAssist?.numberField(type,attrs);if(numeric){type=numeric.type;attrs=numeric.attrs;}
    const completion = /\bautocomplete\s*=/.test(attrs) ? '' : ' autocomplete="off"';
    return `<label class="field ${cls}"><span>${label}</span><input type="${type}" name="${name}" value="${escape(value)}" ${attrs}${completion}></label>`;
  }
  function textarea(label, name, value = '', cls = '', max = 1000) {
    return `<label class="field ${cls}"><span>${label}</span><textarea name="${name}" maxlength="${max}">${escape(value)}</textarea></label>`;
  }
  function select(label, name, items, selected = '', cls = '') {
    return `<label class="field ${cls}"><span>${label}</span><select name="${name}">${options(items, selected)}</select></label>`;
  }
  const paymentSelect = (cls='') => select('طريقة الدفع', 'method', Object.entries(methodNames).filter(([key])=>key!=='cod'), 'cash',cls);
  const formSection = (title, step, fields, description = '') => `<fieldset class="form-section"><legend><span class="section-number" aria-hidden="true">${number(step)}</span>${escape(title)}</legend>${description ? `<p class="form-section-description">${escape(description)}</p>` : ''}<div class="form-grid">${fields}</div></fieldset>`;
  function matchingCustomers(term) {
    const key = M.searchKey(term), tokens = key.split(/\s+/).filter(Boolean), digits = M.normalize(term).replace(/[^0-9]/g, '');
    return state.customers.filter(x => !key || tokens.every(t => M.searchKey(x.name + ' ' + x.phone).includes(t)) || digits.length > 0 && /^[0-9+()\s.-]+$/.test(M.normalize(term)) && M.normalize(x.phone).replace(/[^0-9]/g, '').includes(digits))
      .sort((a, b) => a.name.localeCompare(b.name, 'ar'));
  }
  function customerOptions(term, selected, required) {
    const matches = matchingCustomers(term), items = matches.slice(0, 50), chosen = find(state.customers, selected);
    if (chosen && !items.some(x => x.id === chosen.id)) items.unshift(chosen);
    return options([['', required ? 'اختر العميل' : 'عميل نقدي'], ...items.map(x => [x.id, x.name + (x.phone ? ' • ' + x.phone : '')])], selected);
  }
  function customerSelect(required = false, selected = '', allowQuick = false) {
    return `<div class="customer-picker full" data-required="${required}"><label class="field"><span>العميل${required ? ' *' : ''}</span><input id="customer-search" type="search" autocomplete="off" placeholder="ابحث باسم العميل أو أي جزء من هاتفه…" aria-label="البحث عن عميل بالاسم أو الهاتف" aria-describedby="customer-search-help"></label><div class="customer-choice"><select name="customerId" id="customer-select" aria-label="اختيار العميل">${customerOptions('', selected, required)}</select><button class="text-button" type="button" data-action="clear-customer">مسح الاختيار</button>${allowQuick && M.allow(currentUser.role,'customer',{}) ? button('عميل جديد','quick-entry-customer','','secondary small','plus') : ''}</div><p id="customer-search-help" class="inline-hint">البحث يعرض أول ٥٠ نتيجة. اختر العميل من القائمة؛ الكتابة وحدها لا تغيّر الاختيار.</p><p id="customer-selection" class="customer-selection" role="status"></p></div>`;
  }
  function refreshCustomerPicker() {
    const input = $('customer-search'), select = $('customer-select'); if (!input || !select) return;
    const selected = select.value, required = input.closest('.customer-picker').dataset.required === 'true', matches = matchingCustomers(input.value);
    input.closest('.customer-picker').querySelector('[data-action="clear-customer"]').disabled = select.disabled;
    select.innerHTML = customerOptions(input.value, selected, required);
    $('customer-search-help').textContent = (matches.length ? number(matches.length) + ' عميل مطابق' + (matches.length > 50 ? ' · أول ٥٠ نتيجة؛ أكمل البحث' : '') : 'لا يوجد عميل مطابق') + '. اختر من القائمة؛ البحث لا يغيّر العميل المحدد.';
    const chosen = find(state.customers, selected);
    $('customer-selection').textContent = chosen ? 'المحدد: ' + chosen.name + (chosen.phone ? ' · ' + chosen.phone : '') + ' · رصيد سابق (بيع وصيانة) ' + decimal(M.customerDue(state, chosen.id)) + ' ج.م' : required ? 'لم يتم اختيار عميل بعد.' : 'الاختيار الحالي: عميل نقدي.';
  }
  function customerSearchKeydown(event) {
    if (event.target.id !== 'customer-search' || event.key !== 'Enter' || event.isComposing) return;
    event.preventDefault(); if (!M.searchKey(event.target.value)) return;
    const matches = matchingCustomers(event.target.value);
    if (matches.length === 1) { $('customer-select').value = matches[0].id; refreshCustomerPicker(); if ($('cart-lines')) cartTotals(); }
    else toast(matches.length ? 'أكثر من عميل مطابق؛ اختر العميل من القائمة.' : 'لا يوجد عميل مطابق.', true);
  }
  function renderNavigation() {
    const owner = currentUser?.id || currentUser?.username || '';
    if (navigationUser !== owner) {
      navigationUser = owner; navigationView = ''; openNavGroups = new Set(['sales']);
      navSearch = ''; $('nav-search').value = '';
    } else if (!navSearch && !document.body.classList.contains('sidebar-rail')) {
      $('navigation').querySelectorAll('details[data-group]').forEach(el => {
        if (el.open) openNavGroups.add(el.dataset.group); else openNavGroups.delete(el.dataset.group);
      });
    }
    if (navigationView !== view) {
      const group = navGroups.find(g => g[3].includes(view));
      if (group) openNavGroups = new Set([group[0]]);
      navigationView = view;
    }
    const matches = key => canView(key) && (!navSearch || M.searchKey(nav.find(x => x[0] === key)[1]).includes(M.searchKey(navSearch)));
    const link = key => {
      const [,label,name] = nav.find(x => x[0] === key);
      return `<a href="#${key}" class="nav-item ${key === view ? 'active' : ''}" title="${label}" aria-label="${label}" ${key === view ? 'aria-current="page"' : ''}>${icon(name)}<span>${label}</span>${key === 'repairs' && state.repairs.some(x => x.status === 'ready') ? `<b class="nav-dot">${number(state.repairs.filter(x => x.status === 'ready').length)}</b>` : ''}</a>`;
    };
    const pinned = ['dashboard','erp','notifications'].filter(matches);
    const groups = navGroups.map(([key,label,name,keys]) => {
      const visible = keys.filter(matches);
      const expanded = !document.body.classList.contains('sidebar-rail') && (navSearch || openNavGroups.has(key));
      return visible.length ? `<details class="nav-group" data-group="${key}"${expanded ? ' open' : ''}><summary title="${label}" aria-label="${label}">${icon(name)}<span>${label}</span><span class="nav-group-count">${number(visible.length)}</span><span class="nav-chevron">${icon('chevron')}</span></summary><div class="nav-group-items">${visible.map(link).join('')}</div></details>` : '';
    }).join('');
    $('navigation').innerHTML = (pinned.length ? `<div class="nav-pinned">${pinned.map(link).join('')}</div>` : '') + groups || '<p class="nav-empty" role="status">لا يوجد قسم بهذا الاسم.</p>';
  }
  function syncSidebar() {
    const body=document.body, peek=body.classList.contains('sidebar-peek');
    const rail=!drawerScreen.matches&&!sidebarExpanded&&!peek;
    const wasRail=body.classList.contains('sidebar-rail');
    const groups=[...$('navigation').querySelectorAll('details[data-group]')];
    if(rail!==wasRail){
      if(rail&&!navSearch&&groups.length)openNavGroups=new Set(groups.filter(group=>group.open).map(group=>group.dataset.group));
      for(const group of groups)group.open=!rail&&!!(navSearch||openNavGroups.has(group.dataset.group)||group.querySelector('.nav-item.active'));
    }
    body.classList.toggle('sidebar-rail',rail);
    body.classList.toggle('sidebar-expanded',sidebarExpanded);
    const toggle=$('sidebar-toggle');
    const label=sidebarExpanded?'طي القائمة الجانبية':peek?'تثبيت القائمة مفتوحة':'توسيع القائمة الجانبية';
    toggle.title=label;toggle.setAttribute('aria-label',label);toggle.setAttribute('aria-expanded',String(sidebarExpanded||peek));
    $('sidebar-toggle-label').textContent=sidebarExpanded?'طي القائمة':peek?'تثبيت القائمة':'توسيع القائمة';
  }
  function clearNavSearch(){
    if(!navSearch)return;
    navSearch='';$('nav-search').value='';
    if(currentUser&&state)renderNavigation();
  }
  function peekSidebar(from) {
    if(!document.body.classList.contains('sidebar-rail'))return;
    sidebarOpener=from;document.body.classList.add('sidebar-peek');syncSidebar();
  }
  function closeSidebarPeek(restoreFocus = false) {
    if(!document.body.classList.contains('sidebar-peek'))return;
    const opener=sidebarOpener;sidebarOpener=null;
    document.body.classList.remove('sidebar-peek');syncSidebar();clearNavSearch();
    if(restoreFocus)(opener?.isConnected?opener:$('sidebar-toggle')).focus({preventScroll:true});
  }
  function toggleSidebar() {
    if(drawerScreen.matches)return;
    if(document.body.classList.contains('sidebar-peek')){
      sidebarExpanded=true;sidebarOpener=null;document.body.classList.remove('sidebar-peek');
    }else sidebarExpanded=!sidebarExpanded;
    try { sessionStorage.setItem(sidebarKey,sidebarExpanded?'1':'0'); } catch {}
    syncSidebar();if(!sidebarExpanded)clearNavSearch();
  }
  function setMenu(open, restoreFocus = false) {
    const compact = drawerScreen.matches;
    closeSidebarPeek();syncSidebar();
    open=compact&&open;
    document.body.classList.toggle('menu-open', open);
    document.querySelector('.sidebar').inert = compact && !open;
    document.querySelector('.workspace').inert = compact && open;
    document.querySelector('.mobile-toggle').setAttribute('aria-expanded', String(open));
    if (open) $('nav-search').focus();
    else if (restoreFocus) document.querySelector('.mobile-toggle').focus();
  }
  function render() {
    if (!state || !currentUser || currentUser.mustChangePassword) return;
    if (!canView(view)) view = 'dashboard';
    document.body.classList.remove('auth-mode'); $('auth-screen').hidden = true;
    $('user-label').textContent = currentUser.name; $('user-role').textContent = M.roles?.[currentUser.role] || 'موظف';
    $('user-avatar').textContent = currentUser.name.trim().slice(0, 1);
    document.querySelectorAll('.admin-only, [data-action="exit"]').forEach(el => { el.hidden = !isAdmin(); });
    $('company-label').textContent = state.settings.companyName;
    renderNavigation();
    $('breadcrumb').textContent = nav.find(x => x[0] === view)[1];
    $('page-search').placeholder = view === 'products' ? stockTab === 'ledger' && isFinance() ? 'الصنف، الكود، المورد أو الفاتورة…' : 'اسم الصنف أو كوده أو الباركود…' : view === 'purchasing' ? 'مورد، مستند، اسم صنف أو باركود…' : view === 'sales' ? 'فاتورة، عميل، هاتف أو منتج…' : 'ابحث في الصفحة الحالية…';
    $('search-area').hidden = ['dashboard', 'settings'].includes(view);
    const erpView = () => window.TechDeskAccountingUI ? window.TechDeskAccountingUI.render(view) : '<p class="notice">جاري تجهيز الدفتر…</p>';
    const extView=()=>window.TechDeskEnterpriseUI?window.TechDeskEnterpriseUI.render(view):'<p class="notice">جاري تجهيز الوحدة…</p>';
    const shipView=()=>window.TechDeskShippingUI?window.TechDeskShippingUI.render(view):'<p class="notice">جاري تجهيز الشحن ووسائل الدفع…</p>';
    const views = { erp:()=>window.TechDeskERPHubUI?window.TechDeskERPHubUI.render():window.TechDeskOperationsUI?window.TechDeskOperationsUI.render():'<p class="notice">جاري تجهيز مركز ERP…</p>', customerorders:()=>window.TechDeskCustomerOrdersUI?window.TechDeskCustomerOrdersUI.render():'<p class="notice">جاري تجهيز طلبات العملاء…</p>', shipping:shipView,payments:shipView,assets:extView,costcenters:extView,payroll:extView,compliance:extView,approvals:extView,workflow:extView,dataexchange:extView,notifications:extView,accounting: erpView, purchasing: erpView, treasury: erpView, warehouses: erpView, orders: erpView, dashboard: renderDashboard, quotes: renderQuotes, users: renderUsers, audit: renderAudit, products: renderProducts, sales: renderSales, customers: renderCustomers, repairs: renderRepairs, expenses: renderExpenses, reports: erpView, settings: renderSettings };
    try { $('main').innerHTML = (window.TechDeskFinanceUI?.navigation(view)||'')+views[view]();window.TechDeskEnterpriseUI?.afterRender();window.TechDeskFinanceUI?.afterRender();window.TechDeskReportUI?.afterRender();window.TechDeskWorkspaceCare?.afterRender();window.TechDeskCareUI?.afterRender(view); $('main').querySelectorAll('[data-action]').forEach(el=>{if(!canAction(el.dataset.action))el.hidden=true;}); }
    catch (error) { $('main').innerHTML = heading('تعذر عرض هذه الصفحة', 'سجلاتك محفوظة. يمكنك الانتقال إلى صفحة أخرى ومراجعة القيم.') + `<p class="notice danger" role="alert">${escape(error.message)}</p>` + (isAdmin() ? button('فتح الحسابات واختيار فترة أخرى', 'go-reports', '', 'secondary') : ''); }
    settingsBaseline=view==='settings'&&$('settings-form')?JSON.stringify(values($('settings-form'))):'';
    windows?.bind(); work?.bind();
  }
  function navigate(target) { if (!canView(target)) throw new Error('هذه الصفحة متاحة للمدير فقط'); setMenu(false); if(windows?.isHost())windows.withinPrimary(target);else location.hash = target; }
  function formSnapshot() {
    return JSON.stringify([...$('modal-content').querySelectorAll('input, select, textarea')].filter(el => !['invoice-search', 'customer-search', 'picker-category', 'pricing-margin', 'pricing-base', 'pricing-scope', 'pricing-search', 'product-percent', 'product-percent-base', 'inventory-search'].includes(el.id) && el.dataset?.ephemeral !== 'true').map(el => [el.name || el.id || (el.dataset || {}).productId || '', el.type === 'checkbox' ? el.checked : el.value]));
  }
  function hasUnsavedChanges() { return !!(currentUser && (quickEntry?.dirty() || $('modal').open && modalSubmit && modalBaseline !== formSnapshot())); }
  function closeDialog() { if (!busy) { formAssist?.reset(); quickEntry?.close(true); modalGeneration++; $('modal').close(); modalBaseline = ''; invoiceReview = null; editingInvoiceId = ''; inventoryReview = null; $('window-draft-hint')?.remove();windows?.modalChanged(); } }
  function requestCloseDialog() {
    if (busy || modalWorking) return;
    if (hasUnsavedChanges() && !window.confirm('توجد بيانات لم تُحفظ. هل تريد تجاهلها وإغلاق النموذج؟')) return;
    closeDialog();
  }
  function entryFormTools(submit) {
    const footer=$('submit-modal')?.parentElement;document.getElementById('entry-shortcuts')?.remove?.();
    if(!footer||!submit||!$('modal-content').querySelector('.entry-workspace'))return;
    const nav=document.createElement('nav');nav.id='entry-shortcuts';nav.className='entry-shortcuts';nav.setAttribute('aria-label','الانتقال داخل الفاتورة');nav.innerHTML=button('بيانات الفاتورة','entry-focus','party','secondary small')+button('الأصناف','entry-focus','lines','secondary small')+button('الدفع','entry-focus','payment','secondary small');footer.prepend(nav);
  }
  function showDialog(title, content, submit, description = '', wide = false, saveLabel = 'حفظ') {
    if (quickEntry?.open()) throw new Error('أكمل الإضافة السريعة أو أغلقها أولًا.');
    formAssist?.reset();modalGeneration++;
    windows?.ensurePrimary?.();
    modalMode = ''; cartInvalid = false; invoiceReview = null; editingInvoiceId = ''; inventoryReview = null;
    $('modal-title').textContent = title; $('modal-description').textContent = description;
    $('modal-content').innerHTML = content; $('form-error').hidden = true;
    $('modal').className = wide ? 'wide' : ''; if(submit)$('modal').classList.add('entry-form-modal');entryFormTools(submit);$('submit-modal').hidden = !submit;
    $('submit-modal').textContent = saveLabel; modalSubmit = submit; updateSubmit();
    if (!$('modal').open) {if(windows?.isHost())$('modal').show();else $('modal').showModal();}
    refreshCustomerPicker();window.TechDeskEnterpriseUI?.decorateModal(title,submit);window.TechDeskShippingUI?.decorateModal(title,submit);window.TechDeskWorkspaceCare?.decorateModal(); modalBaseline = formSnapshot();
    windows?.modalChanged();
    if(!formAssist?.focusFirst()){const first = $('modal-content').querySelector('input:not([readonly]), select, textarea'); if (first) first.focus();}formAssist?.sync();
  }
  function values(form) { const result=Object.fromEntries(new FormData(form));return window.TechDeskFormAssist?window.TechDeskFormAssist.normalizeValues(result,[...form.querySelectorAll('[data-number-field="true"]')].map(el=>el.name)):result; }

  function showAuth(setup = false, message = '', change = false) {
    window.TechDeskMovementChartUI?.reset();formAssist?.reset();window.TechDeskERPHubUI?.reset();window.TechDeskCareUI?.reset();invoiceOutput?.reset();quickEntry?.close(true);modalGeneration++;
    if(windows?.isEmbedded()){windows.failure(message||'تعذر فتح هذه النافذة. أعد فتحها من قائمة النوافذ.');return;}
    setMenu(false);
    if (!change) { currentUser = null; sessionToken = ''; sessionStorage.removeItem('techdesk-session'); }
    state = null; overviewPeriod='today'; work?.reset(); windows?.bind();$('window-draft-warning').hidden=true;attachedInvoice=null; usersData = null; auditData = null; blocked = false; query = ''; modalBaseline = ''; invoiceReview = null;
    reportTab = 'profit'; reportPreset = 'month'; financeQuery = ''; financePage = 1; cashFilter = 'all'; reportFrom = monthStart(); reportTo = today();
    $('modal').close(); $('modal-content').innerHTML = ''; modalSubmit = null; $('main').innerHTML = ''; $('navigation').innerHTML = ''; $('print-area').innerHTML = ''; $('print-area').hidden = true;
    $('user-label').textContent = ''; $('company-label').textContent = 'شركة الكمبيوتر';
    document.body.classList.remove('print-mode', 'menu-open'); document.body.classList.add('auth-mode');
    $('connection-warning').hidden = true; $('auth-screen').hidden = false;
    $('auth-screen').innerHTML = `<div class="auth-layout"><div class="auth-form-side"><a class="brand auth-brand" href="#"><span class="brand-icon ftc-mark">FTC</span><span><b dir="ltr">FTC</b><small>إدارة شركة الكمبيوتر</small></span></a><div class="auth-card"><span class="auth-step">${change ? 'خطوة أخيرة لحماية حسابك' : setup ? 'البداية من هنا' : 'أهلًا بعودتك'}</span><h1>${change ? 'غيّر كلمة المرور المؤقتة' : setup ? 'جهّز حساب المدير' : 'سجّل دخولك'}</h1><p>${change ? 'اختر كلمة مرور تخصك قبل فتح بيانات الشركة.' : setup ? 'هذا أول تشغيل. أدخل مفتاح التهيئة من مسؤول النسخة ثم أنشئ حساب المدير.' : 'ادخل إلى مساحة عملك وتابع أعمال اليوم.'}</p><form id="auth-form" data-mode="${change ? 'change' : setup ? 'setup' : 'login'}" novalidate>${setup ? field('مفتاح تهيئة النسخة', 'setupKey', '', 'password', 'full', 'maxlength="128" autocomplete="off"') + field('اسمك', 'name', '', 'text', '', 'maxlength="120" autocomplete="name"') : ''}${!change ? field('اسم الدخول', 'username', '', 'text', '', 'dir="ltr" maxlength="40" autocomplete="username" placeholder="username"') : field('كلمة المرور المؤقتة / الحالية', 'currentPassword', '', 'password', '', 'autocomplete="current-password" maxlength="128"')}${field(change ? 'كلمة المرور الجديدة' : setup ? 'اختر كلمة مرور' : 'كلمة المرور', 'password', '', 'password', '', 'maxlength="128" autocomplete="' + (setup || change ? 'new-password' : 'current-password') + '"')}${setup || change ? field('تأكيد كلمة المرور', 'confirmPassword', '', 'password', '', 'maxlength="128" autocomplete="new-password"') : ''}<div id="auth-error" class="auth-error" role="alert"${message ? '' : ' hidden'}>${escape(message)}</div><button type="submit" class="button primary auth-submit" id="auth-submit">${change ? 'حفظ كلمة المرور والدخول' : setup ? 'إنشاء الحساب والبدء' : 'دخول مساحة العمل'} <span>←</span></button></form><p class="auth-hint">${setup || change ? 'يمكن استخدام ٣ خانات حسب إعداد البرنامج. يُفضّل كلمة مرور طويلة وفريدة للنسخة الأونلاين.' : 'لحساب موظف جديد أو إعادة تعيين كلمة المرور، تواصل مع مدير الشركة.'}</p>${change ? '<button class="text-button" data-action="logout">تسجيل الخروج</button>' : ''}</div><small class="auth-footer">FTC Online 5.25 · حساباتك على كل أجهزتك</small></div><aside class="auth-visual"><div class="auth-visual-copy"><span class="auth-visual-chip">شغلك أوضح. يومك أسهل.</span><h2>من عرض السعر<br>إلى آخر عملية بيع.</h2><p>المبيعات، الصيانة، العملاء، وفريق العمل<br>كل التفاصيل مترتبة في مكان واحد.</p></div><div class="auth-illustration" aria-hidden="true"><div class="illustration-window"><div class="illustration-top"><i></i><i></i><i></i><span>FTC Workspace</span></div><div class="illustration-content"><div class="illustration-nav"></div><div class="illustration-dashboard"><div class="illustration-line"></div><div class="illustration-cards"><i></i><i></i><i></i></div><svg viewBox="0 0 300 115"><path d="M0 95 40 70 80 82 125 45 165 58 220 18 265 32 300 8" fill="none" stroke="#48bca3" stroke-width="5" stroke-linejoin="round"/><path d="M0 95 40 70 80 82 125 45 165 58 220 18 265 32 300 8V115H0Z" fill="#48bca3" opacity=".12"/></svg><div class="illustration-rows"><i></i><i></i><i></i></div></div></div></div><div class="floating-card top">${icon('check')}<span>صلاحيات واضحة للفريق</span></div><div class="floating-card bottom">${icon('receipt')}<span>عروض أسعار تتحول لمبيعات</span></div></div><div class="auth-visual-footer"><span>● قاعدة بيانات مشتركة</span><span>● حسابات مستقلة</span><span>● متابعة يومية</span></div></aside></div>`;
    $('auth-form').querySelector('input').focus();
  }
  function acceptSession(result) { if(sessionToken&&sessionToken!==result.session)windows?.authChanged();sessionToken = result.session; currentUser = result.user; sessionStorage.setItem('techdesk-session', sessionToken); }
  async function loadWorkspace() {
    const result = await api('state'); M.validate(result.data); state = result.data; attachedInvoice=result.attachedInvoice||null; revision = result.revision; lastActivity = Date.now();
    const target = location.hash.slice(1); view = nav.some(x => x[0] === target && canView(target)) ? target : 'dashboard'; render();
  }
  async function authSubmit(form) {
    if (authWorking) return; authWorking = true; const submit = $('auth-submit'); submit.disabled = true; $('auth-error').hidden = true;
    try {
      const p = values(form), mode = form.dataset.mode;
      if (mode !== 'login' && p.password !== p.confirmPassword) throw new Error('كلمتا المرور غير متطابقتين');
      const result = await api(mode === 'setup' ? 'auth/setup' : mode === 'change' ? 'auth/password' : 'auth/login', 'POST', p);
      acceptSession(result);
      if (currentUser.mustChangePassword) showAuth(false, '', true); else await loadWorkspace();
    } catch (error) {
      if (form.dataset.mode === 'setup' && error.status === 409) showAuth(false, 'تم إنشاء حساب المدير. سجّل الدخول ببياناتك.');
      else if ($('auth-error')) { $('auth-error').textContent = error.message; $('auth-error').hidden = false; }
    }
    finally { authWorking = false; if ($('auth-submit')) $('auth-submit').disabled = false; }
  }
  function userForm(id) {
    const x = id ? usersData.find(z => z.id === id) : null, self = x && x.id === currentUser.id;
    showDialog(x ? 'تعديل المستخدم' : 'إضافة مستخدم', `<div class="form-grid">${field('الاسم الظاهر *', 'name', x ? x.name : '', 'text', 'full', 'maxlength="120"')}${field('اسم الدخول *', 'username', x ? x.username : '', 'text', '', 'dir="ltr" maxlength="40" autocomplete="off"')}${select('الصلاحية', 'role', [['staff', 'موظف'], ['sales','مبيعات'], ['cashier','كاشير'], ['accountant','محاسب'], ['admin', 'مدير']], x ? x.role : 'staff').replace('<select ',self?'<select disabled ': '<select ')}${!x ? field('كلمة مرور مؤقتة *', 'password', '', 'password', '', 'minlength="3" maxlength="128" autocomplete="new-password"') + field('تأكيد كلمة المرور *', 'confirmPassword', '', 'password', '', 'maxlength="128" autocomplete="new-password"') : `<label class="checkbox full"><input name="active" type="checkbox"${x.active ? ' checked' : ''}${self ? ' disabled' : ''}>حساب نشط</label>`}</div><p class="inline-hint">${self ? 'يمكنك تعديل اسم دخولك؛ لا يمكن تعطيل حسابك أو تغيير صلاحيتك من هنا.' : x ? 'تغيير اسم الدخول أو الصلاحية أو تعطيل الحساب ينهي جلسات المستخدم القائمة. كلمة المرور تبقى كما هي.' : 'سيُطلب من المستخدم تغيير كلمة مروره المؤقتة عند أول دخول.'}</p>`, async p => {
      if (!x && p.password !== p.confirmPassword) throw new Error('كلمتا المرور غير متطابقتين');
      const result = await api('users', 'POST', x ? { action: 'update', id, expectedUser:x, username: p.username, name: p.name, role: self ? x.role : p.role, active: self ? x.active : p.active === 'on' } : { action: 'create', name: p.name, username: p.username, role: p.role, password: p.password });
      usersData = result.users; if (self) currentUser = usersData.find(z => z.id === id); auditData = null;
      closeDialog(); render(); toast('تم حفظ المستخدم');
    }, 'اختَر دور المستخدم حسب مسؤولياته؛ وصف الصلاحية يظهر بجوار اختياره.');
  }
  function resetUser(id) {
    const x = usersData.find(z => z.id === id);
    showDialog('كلمة مرور مؤقتة • ' + x.name, field('كلمة المرور المؤقتة', 'password', '', 'password', '', 'maxlength="128" autocomplete="new-password"') + field('تأكيد كلمة المرور', 'confirmPassword', '', 'password', '', 'maxlength="128" autocomplete="new-password"'), async p => {
      if (p.password !== p.confirmPassword) throw new Error('كلمتا المرور غير متطابقتين');
      const result = await api('users', 'POST', { action: 'reset', id, expectedUser:x, password: p.password }); usersData = result.users; auditData = null; closeDialog(); render(); toast('تم تعيين كلمة مرور مؤقتة وإنهاء الجلسات السابقة');
    }, 'المستخدم سيختار كلمة مروره الخاصة عند تسجيل الدخول التالي.');
  }
  function passwordForm() {
    showDialog('تغيير كلمة مروري', field('كلمة المرور الحالية', 'currentPassword', '', 'password', '', 'maxlength="128" autocomplete="current-password"') + field('كلمة المرور الجديدة', 'password', '', 'password', '', 'maxlength="128" autocomplete="new-password"') + field('تأكيد كلمة المرور الجديدة', 'confirmPassword', '', 'password', '', 'maxlength="128" autocomplete="new-password"'), async p => {
      if (p.password !== p.confirmPassword) throw new Error('كلمتا المرور غير متطابقتين');
      acceptSession(await api('auth/password', 'POST', p)); closeDialog(); render(); toast('تم تغيير كلمة المرور وإنهاء الجلسات الأخرى');
    }, '٣ خانات على الأقل. ستظل هذه الجلسة مفتوحة بكلمة المرور الجديدة.');
  }
  function quoteForm(id) {
    if (!state.customers.length || !state.products.some(x => !x.archived)) { toast('أضف عميلًا وصنفًا واحدًا على الأقل أولًا', true); return; }
    const q = id ? find(state.quotes, id) : null, expiry = new Date(); expiry.setDate(expiry.getDate() + 14);
    showDialog(q ? 'تعديل عرض ' + q.number : 'عرض سعر جديد', `<div class="form-grid">${customerSelect(true, q ? q.customerId : '')}${field('صالح حتى *', 'validUntil', q ? q.validUntil : M.date(expiry.toISOString()), 'date')}${field('الخصم على العرض (ج.م)', 'discount', q ? inputMoney(q.discount) : '0.00', 'text', '', 'inputmode="decimal"')}${field('ضريبة العرض %','taxRate',inputMoney(q ? q.taxRateBp || 0 : state.ledger?.taxRateBp || 0),'text','','inputmode="decimal"')}</div>${pickerPanel(true)}${cartTable(q ? q.lines.map(line => lineRow(true, line)).join('') : '', true)}<div class="invoice-summary"><div>${textarea('ملاحظات العرض', 'note', q ? q.note : '', '', 1500)}${textarea('شروط العرض والتسليم', 'terms', q ? q.terms : 'الأسعار بالجنيه المصري. التوريد حسب توافر الكميات وقت اعتماد الفاتورة.', '', 1500)}</div><div><div class="total-box"><div><span>الإجمالي قبل الخصم</span><span id="cart-subtotal">—</span></div><div><span>الخصم</span><span id="cart-discount">—</span></div><div><span>الضريبة</span><span id="cart-tax">—</span></div><div class="grand-total"><span>إجمالي العرض</span><span id="cart-total">—</span></div></div><p class="inline-hint" style="margin-top:12px">حفظ العرض لا يخصم أو يحجز أي كمية من المخزون.</p></div></div>`, async p => {
      const result = await execute('quote', { ...p, id, lines: cartData(), discount: M.amount(p.discount), taxRateBp:M.amount(p.taxRate || '0') }, 'تم حفظ عرض السعر'); closeDialog(); quoteDetail(result);
    }, q ? 'أي تعديل يعيد العرض إلى مسودة للمراجعة قبل القبول والتحويل.' : 'حدّد الأصناف والأسعار والصلاحية والشروط، ثم اطبع العرض للعميل.', true, 'حفظ عرض السعر');
    modalMode = 'quote'; pickerDepartment = 'all'; refreshPicker(); cartTotals(); modalBaseline = formSnapshot();
  }
  function quoteDetail(id) {
    const q = find(state.quotes, id), open = !q.orderId && !['converted', 'cancelled'].includes(q.status), invoice = q.invoiceId && find(state.invoices, q.invoiceId);
    showDialog('عرض السعر ' + q.number, `<div class="detail-list"><div><small>العميل</small><p>${escape(q.customerName)}</p></div><div><small>حالة العرض</small><p>${quoteBadge(q)}</p></div><div><small>صالح حتى</small><p>${localDate(q.validUntil + 'T12:00:00')}</p></div><div><small>الإصدار</small><p>${number(q.version)} · ${localDate(q.updatedAt)}</p></div></div>${table(['الصنف', 'الكمية', 'سعر الوحدة', 'الإجمالي'], q.lines.map(line => `<tr><td>${escape(line.name)}</td><td>${number(line.qty)}</td><td>${cash(line.price)}</td><td>${cash(line.total)}</td></tr>`))}<div class="summary-strip" style="margin-top:18px"><div><small>الخصم</small><strong>${decimal(q.discount)}</strong></div><div><small>إجمالي العرض</small><strong>${decimal(q.total)} ج.م</strong></div></div>${q.note ? `<h3>ملاحظات</h3><p class="paragraph muted">${escape(q.note)}</p>` : ''}${q.terms ? `<h3 style="margin-top:12px">الشروط</h3><p class="paragraph muted">${escape(q.terms)}</p>` : ''}${invoice ? `<p class="notice">تم التحويل إلى فاتورة <span class="mono">${invoice.number}</span>.</p>` : ''}<div class="action-grid">${button('طباعة العرض', 'print-quote', id, 'primary', 'print')}${open ? button('تعديل العرض', 'edit-quote', id, 'secondary') + button('تحديث الحالة', 'quote-status', id, 'secondary') : ''}${q.status === 'accepted' && !q.orderId ? button('تحويل لفاتورة بيع', 'convert-quote', id, 'light') : ''}${invoice ? button('فتح الفاتورة', 'invoice-detail', invoice.id, 'secondary') : ''}${q.orderId ? button('متابعة أمر البيع والتسليم','ext-navigate','workflow','secondary') : ''}</div>`, null, 'عرض السعر مستقل عن التحصيل والمخزون حتى يتم تحويله إلى فاتورة.', true);
  }
  function quoteStatusForm(id) {
    const q = find(state.quotes, id);
    showDialog('حالة عرض السعر ' + q.number, select('الحالة', 'status', Object.entries(quoteStates).filter(([key]) => key !== 'converted' && (key !== 'cancelled' || isAdmin())), q.status), async p => {
      await execute('quoteStatus', { id, status: p.status }, 'تم تحديث حالة العرض'); closeDialog();
    }, 'اختَر مقبول بعد موافقة العميل على الأسعار والشروط.');
  }
  function convertQuote(id) {
    const q = find(state.quotes, id);
    showDialog('تحويل عرض ' + q.number + ' لفاتورة', `<div class="notice">العميل: ${escape(q.customerName)} · قيمة العرض ${decimal(q.total)} ج.م</div><div class="form-grid">${field('المدفوع الآن (ج.م)', 'amount', inputMoney(q.total), 'text', '', 'inputmode="decimal"')}${paymentSelect()}</div><p class="inline-hint">سيُخصم المخزون وتُثبت الفاتورة بأسعار العرض. لا يمكن تحويل العرض مرة أخرى بعد الحفظ.</p>`, async p => {
      const invoice = await execute('quoteConvert', { id, amount: M.amount(p.amount), method: p.method, ...(p.accountId?{accountId:p.accountId}:{}), ...(p.paymentReference?{paymentReference:p.paymentReference}:{}) }, 'تم تحويل العرض لفاتورة وتحديث المخزون'); closeDialog(); invoiceDetail(invoice);
    }, 'يشترط قبول العرض وسريان صلاحيته وتوافر الأصناف.', false, 'تأكيد التحويل والبيع');
  }

  function productForm(id) {
    const x = id ? find(state.products, id) : { sku: '', name: '', department: filters.department === 'all' ? 'computer' : filters.department, category: '', price: 0, priceSet: false, cost: 0, stock: 0, low: 1, sourceCode: '', warranty: '', note: '', unit: 'قطعة' };
    const categories = [...new Set(['أجهزة كمبيوتر', 'شواحن لابتوب', 'ماوس وكيبورد', 'شبكات', 'موبايلات', 'شواحن موبايل', 'كابلات موبايل', 'كاميرات مراقبة', 'مسجلات كاميرات', 'مستلزمات كاميرات', ...state.products.map(x => x.category)])];
    showDialog(id ? 'تعديل الصنف' : 'إضافة صنف جديد', `<div class="organized-form">${formSection('بيانات الصنف', 1, `${field('اسم الصنف *', 'name', x.name, 'text', 'full', 'maxlength="160"')}${field('كود الصنف *', 'sku', x.sku, 'text', '', 'maxlength="60" dir="ltr"')}${field('الباركود (اختياري)', 'barcode', x.barcode || '', 'text', '', 'maxlength="60" dir="ltr" autocomplete="off" placeholder="يُستخدم كود الصنف عند تركه فارغًا"')}${field('كود المورد الأصلي', 'sourceCode', x.sourceCode, 'text', '', 'maxlength="100" dir="ltr"')}${select('القسم الرئيسي *', 'department', Object.entries(M.departments), x.department)}${field('التصنيف الفرعي *', 'category', x.category, 'text', '', 'maxlength="80" list="categories" placeholder="مثل شواحن لابتوب"')}<datalist id="categories">${categories.map(x => `<option>${escape(x)}</option>`).join('')}</datalist>${field('الوحدة *', 'unit', x.unit, 'text', '', 'maxlength="30" placeholder="قطعة / كيس / بكرة"')}`, 'الاسم والكود والقسم يساعدونك في الوصول للصنف أثناء البيع.')}${formSection('التسعير والمخزون', 2, `${field('تكلفة الوحدة (ج.م)', 'cost', inputMoney(x.cost), 'text', '', 'inputmode="decimal"' + (id ? ' readonly' : ''))}${field('سعر البيع (ج.م)', 'price', x.priceSet ? inputMoney(x.price) : '', 'text', '', 'inputmode="decimal" placeholder="اتركه فارغًا لحين التسعير"')}<div class="field full pricing-tools" style="margin:4px 0 12px;padding:10px 12px;background:#f4f9f6;border:1px solid #dcebe2;border-radius:8px"><label>تعديل سعر هذا المنتج بالنسبة % <input id="product-percent" data-ephemeral="true" inputmode="decimal" value="10" placeholder="10" style="width:75px;direction:ltr;text-align:center"></label><label>من <select id="product-percent-base" data-ephemeral="true"><option value="price">السعر الحالي / التكلفة</option><option value="cost">التكلفة</option></select></label>${button('+ زيادة %', 'product-price-up', id || '', 'secondary small')}${button('− تخفيض %', 'product-price-down', id || '', 'secondary small')}</div>${field(id ? 'الرصيد الحالي' : 'الرصيد الافتتاحي', 'stock', x.stock, 'text', '', 'inputmode="numeric"' + (id ? ' readonly' : ''))}${field('حد تنبيه المخزون', 'low', x.low, 'text', '', 'inputmode="numeric"')}`, id ? 'التكلفة تُحدّث من التوريد، والرصيد من التسوية مع حفظ سجل الحركة.' : 'الرصيد الافتتاحي لا يُسجل كمبلغ مدفوع. يمكن تحديد سعر البيع لاحقًا.')}${formSection('الضمان والملاحظات', 3, `${field('ضمان المورد', 'warranty', x.warranty, 'text', 'full', 'maxlength="250" placeholder="غير محدد"')}${textarea('ملاحظات الصنف', 'note', x.note, 'full', 1000)}`)}</div>`, async p => {
      await execute('product', { ...p, id, price: p.price.trim() ? M.amount(p.price) : 0, priceSet: !!p.price.trim(), cost: M.amount(p.cost), stock: M.quantity(p.stock, true), low: M.quantity(p.low, true) }, 'تم حفظ الصنف'); closeDialog();
    }, 'ابحث بالاسم أو الكود أو الباركود. لا يلزم إدخال باركود منفصل إذا كان كود الصنف قابلًا للطباعة.', true);
  }
  function customerForm(id) {
    const x = id ? find(state.customers, id) : { name: '', phone: '', note: '' };
    showDialog(id ? 'تعديل بيانات العميل' : 'إضافة عميل', `<div class="form-grid">${field('اسم العميل *', 'name', x.name, 'text', 'full', 'maxlength="120"')}${field('رقم الهاتف', 'phone', x.phone, 'text', 'full', 'dir="ltr" inputmode="tel" maxlength="50"')}${textarea('ملاحظات', 'note', x.note, 'full')}</div>`, async p => {
      await execute('customer', { ...p, id }, 'تم حفظ العميل'); closeDialog();
    });
  }
  function pageSlice(items, selected, size = 25) {
    const pages = Math.max(1, Math.ceil(items.length / size)), page = Math.min(Math.max(1, selected), pages);
    return { page, pages, total: items.length, start: items.length ? (page - 1) * size + 1 : 0, end: Math.min(page * size, items.length), items: items.slice((page - 1) * size, page * size) };
  }
  function pageNavigation(page, prefix) {
    return `<div class="pagination"><span>عرض ${number(page.start)}–${number(page.end)} من ${number(page.total)}</span><div><button type="button" class="button secondary small" data-action="${prefix}-prev"${page.page === 1 ? ' disabled' : ''}>السابق</button><b>${number(page.page)} / ${number(page.pages)}</b><button type="button" class="button secondary small" data-action="${prefix}-next"${page.page === page.pages ? ' disabled' : ''}>التالي</button></div></div>`;
  }
  function inventoryTabs() {
    return isFinance() ? `<div class="inventory-tabs" role="group" aria-label="عرض المخزون">${[['products', 'قائمة البضاعة'], ['ledger', 'حركة المخزون']].map(([id, label]) => `<button type="button" class="${stockTab === id ? 'selected' : ''}" data-action="stock-tab" data-id="${id}" aria-pressed="${stockTab === id}">${label}</button>`).join('')}</div>` : '';
  }
  const ledgerRows = productId => M.stockLedger(state, productId ? { productId } : { term: query, department: filters.department, kind: ledgerKind, from: ledgerFrom, to: ledgerTo });
  function ledgerTable(rows, showProduct = true, links = true) {
    return table(['التاريخ / الحركة', ...(showProduct ? ['الصنف / الكود'] : []), 'الداخل', 'الخارج', 'قبل', 'بعد', 'تكلفة الوحدة', 'البيان / المرجع'], rows.map(x => `<tr><td>${localDate(x.at)}<small class="table-note">${moveNames[x.kind]}</small></td>${showProduct ? `<td><b class="table-title">${escape(x.name)}</b><small class="table-note mono">${escape(x.sku)}</small></td>` : ''}<td>${x.delta > 0 ? number(x.delta) + ' ' + escape(x.unit) : '—'}</td><td>${x.delta < 0 ? number(-x.delta) + ' ' + escape(x.unit) : '—'}</td><td>${number(x.before)}</td><td><b>${number(x.after)}</b></td><td>${cash(x.unitCost)}</td><td><span class="paragraph">${escape([x.supplier, x.note].filter(Boolean).join(' · ') || '—')}</span>${x.invoiceNumber ? `<small class="table-note mono">${escape(x.invoiceNumber)}</small>` : ''}${links && (x.invoiceNumber || x.kind === 'purchase') ? `<div class="row-actions">${rowButton(x.invoiceNumber ? 'عرض الفاتورة' : 'عرض التوريد', x.invoiceNumber ? 'invoice-detail' : 'purchase-detail', x.refId)}</div>` : ''}</td></tr>`), 'لا توجد حركات مطابقة للفترة والبحث.');
  }
  function renderInventoryLedger() {
    const rows = ledgerRows(), page = pageSlice(rows, ledgerPage); ledgerPage = page.page;
    return heading('حركة المخزون', 'رصيد كل صنف قبل الحركة وبعدها، مع مرجع البيع أو التوريد.', button('توريد بضاعة', 'purchase', '', 'primary', 'down') + button('جرد المخزون', 'stock-count', '', 'secondary', 'check')) + inventoryTabs() + departmentTabs(filters.department, 'stock-department') + `<section class="panel"><div class="document-period"><label>من <input type="date" id="ledger-from" value="${ledgerFrom}"></label><label>إلى <input type="date" id="ledger-to" value="${ledgerTo}"></label>${button('تطبيق الفترة', 'ledger-apply', '', 'secondary small')}${button('كل الفترات والفلاتر', 'ledger-reset', '', 'secondary small')}</div><div class="toolbar"><select id="ledger-kind" aria-label="نوع حركة المخزون">${options([['all', 'كل الحركات'], ...Object.entries(moveNames)], ledgerKind)}</select><span class="count">${number(rows.length)} حركة</span>${button('تصدير CSV', 'stock-ledger-export', '', 'secondary small', 'down')}${button('طباعة الكشف', 'stock-ledger-print', '', 'secondary small', 'print')}</div><p class="scope-note">الرصيد قبل وبعد الحركة محسوب من السجل الكامل حسب ترتيب التسجيل، حتى عند اختيار فترة أو نوع حركة. يشمل الأصناف المؤرشفة.</p>${ledgerTable(page.items)}${pageNavigation(page, 'ledger')}</section>`;
  }
  function exportStockLedger(productId = '') {
    const rows = ledgerRows(productId);
    const data = [['التاريخ', 'نوع الحركة', 'الصنف', 'الكود', 'الوحدة', 'داخل', 'خارج', 'الرصيد قبل', 'الرصيد بعد', 'تكلفة الوحدة', 'المورد', 'البيان', 'الفاتورة', 'مرجع العملية'], ...rows.map(x => [M.date(x.at), moveNames[x.kind], x.name, x.sku, x.unit, Math.max(x.delta, 0), Math.max(-x.delta, 0), x.before, x.after, inputMoney(x.unitCost), x.supplier, x.note, x.invoiceNumber, x.refId])];
    download('FTC-Stock-' + (productId ? find(state.products, productId).sku + '-' : '') + today() + '.csv', M.csv(data), 'text/csv;charset=utf-8'); toast('تم تجهيز كشف كل الحركات المطابقة');
  }
  function showPrintPreview(title, markup) {
    invoiceOutput?.clearPrint();closeDialog();document.body.classList.add('print-mode');$('print-area').hidden=false;
    $('print-area').innerHTML=`<div class="print-toolbar"><span>${escape(title)}</span><div class="heading-actions">${button('رجوع','close-print','','secondary')}${button('طباعة / حفظ PDF','print-now','','primary','print')}</div></div>`+markup;
    $('print-area').querySelector('[data-action="print-now"]')?.focus({preventScroll:true});
  }
  function printInventory(title, description, body) {
    showPrintPreview(title,`<article class="document inventory-document"><div class="document-brand"><div><h2>${escape(state.settings.companyName)}</h2><p>${escape(state.settings.address)}</p><p class="mono">${escape(state.settings.phone)}</p></div><div><h2>${escape(title)}</h2><p>${localDate(new Date().toISOString())}</p></div></div><p class="scope-note">${escape(description)}</p>${body}</article>`);
  }
  function printStockLedger() {
    printInventory('كشف حركة المخزون', `${ledgerFrom || 'بداية السجل'} — ${ledgerTo || 'نهاية السجل'} · ${M.departments[filters.department] || 'كل الأقسام'} · ${moveNames[ledgerKind] || 'كل الحركات'}${query ? ' · البحث: ' + query : ''}. الأرصدة حسب ترتيب تسجيل الحركات الكامل.`, ledgerTable(ledgerRows(), true, false));
  }
  function purchaseSummary(id) {
    const rows = M.stockLedger(state).filter(x => x.kind === 'purchase' && x.refId === id).reverse();
    if (!rows.length) throw new Error('التوريد غير موجود');
    const value = rows.reduce((n, x) => n + BigInt(x.delta) * BigInt(x.unitCost), 0n), total = Number(value);
    if (!Number.isSafeInteger(total)) throw new Error('قيمة التوريد تتجاوز الدقة المدعومة');
    return { rows, total, first: rows[0] };
  }
  function purchaseMarkup(id) {
    const { rows, total, first } = purchaseSummary(id);
    return `<div class="detail-list"><div><small>المورد</small><p>${escape(first.supplier || 'غير محدد')}</p></div><div><small>تاريخ التسجيل</small><p>${localDate(first.at)}</p></div><div class="full"><small>مرجع العملية</small><p class="mono">${escape(id)}</p></div></div>${first.note ? `<p class="notice paragraph">${escape(first.note)}</p>` : ''}${table(['الصنف / الكود', 'الكمية الواردة', 'تكلفة الوحدة', 'الإجمالي'], rows.map(x => `<tr><td>${escape(x.name)}<small class="table-note mono">${escape(x.sku)}</small></td><td>${number(x.delta)} ${escape(x.unit)}</td><td>${cash(x.unitCost)}</td><td>${cash(x.delta * x.unitCost)}</td></tr>`))}<div class="total-box"><div class="grand-total"><span>إجمالي التوريد المدفوع</span>${cash(total)}</div></div><p class="inline-hint">مستند داخلي لتوريد مدفوع بالكامل. الأرصدة الحالية قد تتغير بالحركات اللاحقة.</p>`;
  }
  function purchaseDetail(id) {
    if(state.ledger?.purchases?.some(x=>x.id===id))return window.TechDeskAccountingUI.action('purchase-detail',id);
    showDialog('تفاصيل توريد البضاعة', purchaseMarkup(id) + `<div class="action-grid">${button('طباعة / حفظ PDF', 'purchase-print', id, 'primary', 'print')}${isFinance()?button('القيود المرتبطة','link-trace','legacyPurchase:'+id,'secondary'):''}</div>`, null, 'أصناف العملية محفوظة تحت مرجع واحد، دون تغيير أسعار البيع.', true);
  }
  function purchaseForm(productId = '') {
    if (!state.products.some(x => !x.archived)) { toast('أضف صنفًا أولًا لتسجيل التوريد', true); return; }
    showDialog('توريد بضاعة • عدة أصناف', `<div id="inventory-editor"><p class="notice">توريد مدفوع بالكامل. تُضاف الكميات وتتحدّث متوسطات التكلفة عند التأكيد بعد المراجعة.</p><div class="form-grid">${field('اسم المورد', 'supplier', '', 'text', '', 'maxlength="150"')}${field('رقم مستند المورد', 'supplierInvoice', '', 'text', '', 'maxlength="80"')}${textarea('ملاحظة التوريد', 'note', '', 'full', 400)}</div><label class="batch-search"><span>ابحث عن صنف لإضافته</span><input id="inventory-search" type="search" autocomplete="off" placeholder="اسم الصنف أو أي جزء منه أو الكود"><small>Enter يضيف نتيجة واحدة مؤكدة؛ الكود المشترك يحتاج اختيارًا.</small></label><div id="inventory-results" class="batch-results"></div><div class="table-wrap"><table class="batch-table"><thead><tr><th>الصنف / الرصيد الحالي</th><th>الكمية الواردة</th><th>تكلفة الوحدة (ج.م)</th><th>الإجمالي</th><th></th></tr></thead><tbody id="inventory-lines"></tbody></table></div><div class="batch-summary" id="inventory-summary"></div><p id="inventory-feedback" class="cart-feedback" role="status"></p></div><section id="inventory-review" hidden></section>`, submitInventory, 'أضف الأصناف، اكتب الكميات والتكاليف، ثم راجع التوريد قبل الحفظ.', true, 'مراجعة التوريد');
    modalMode = 'purchaseBatch'; refreshInventoryPicker(); inventoryTotals(); modalBaseline = formSnapshot();
    if (productId) addInventoryProduct(productId); else $('inventory-search').focus();
  }
  function stockCountForm() {
    const items = (stockTab === 'ledger' ? M.searchProducts(state.products, '', filters.department) : shownProducts()).filter(x => !x.archived);
    if (!items.length) throw new Error('لا توجد أصناف نشطة مطابقة للجرد');
    if (items.length > 1000) throw new Error('اختر قسمًا أو ضيّق البحث لجرد ١٠٠٠ صنف كحد أقصى');
    showDialog('جرد المخزون', `<div id="inventory-editor"><p class="notice">الجرد يشمل ${number(items.length)} صنفًا مطابقًا لفلاتر البضاعة. اكتب الرصيد الفعلي للأصناف التي راجعتها؛ الخانة الفارغة لا تغيّر الرصيد، والصفر يعني نفاد الصنف.</p>${textarea('سبب / بيان الجرد *', 'note', '', '', 500)}<label class="batch-search"><span>البحث داخل أصناف الجرد</span><input id="inventory-search" type="search" autocomplete="off" placeholder="اسم الصنف أو الكود"><small>البحث يخفي الصفوف فقط؛ القيم المدخلة محفوظة وتظهر كلها في المراجعة.</small></label><div class="table-wrap"><table class="batch-table"><thead><tr><th>الصنف / الكود</th><th>الرصيد المسجل</th><th>الرصيد الفعلي</th><th>الفرق</th></tr></thead><tbody id="inventory-lines">${items.map(x => `<tr class="inventory-row" data-product-id="${escape(x.id)}" data-expected-stock="${x.stock}"><td><b>${escape(x.name)}</b><small class="table-note mono">${escape(x.sku)}</small></td><td>${number(x.stock)} ${escape(x.unit)}</td><td><input name="count-stock" inputmode="numeric" value="" placeholder="لم يُجرد" aria-label="الرصيد الفعلي ${escape(x.name)}"></td><td class="batch-line-total">—</td></tr>`).join('')}</tbody></table></div><div class="batch-summary" id="inventory-summary"></div><p id="inventory-feedback" class="cart-feedback" role="status"></p><p class="inline-hint">تعدّل التسوية الكميات فقط. فروق الجرد تظهر للمراجعة في الحسابات خارج صافي الربح، دون تسجيل مصروف تلقائي.</p></div><section id="inventory-review" hidden></section>`, submitInventory, 'كل الفروق تحتاج مراجعة وتأكيدًا واحدًا قبل تعديل أي رصيد.', true, 'مراجعة فروق الجرد');
    modalMode = 'stockCount'; inventoryTotals(); modalBaseline = formSnapshot();
  }
  function inventoryPayload(p) {
    const items = [...$('inventory-lines').querySelectorAll('.inventory-row')].flatMap(row => {
      const productId = row.dataset.productId;
      if (modalMode === 'purchaseBatch') return [{ productId, qty: M.quantity(row.querySelector('[name="batch-qty"]').value), cost: M.amount(row.querySelector('[name="batch-cost"]').value) }];
      const value = row.querySelector('[name="count-stock"]').value;
      return value.trim() ? [{ productId, expectedStock: M.quantity(row.dataset.expectedStock, true), stock: M.quantity(value, true) }] : [];
    });
    return { items, note: p.note || '', ...(modalMode === 'purchaseBatch' ? { supplier: p.supplier || '', supplierInvoice: p.supplierInvoice || '' } : {}) };
  }
  function inventoryTotals() {
    if (!['purchaseBatch', 'stockCount'].includes(modalMode) || inventoryReview) return;
    let message = '', total = 0, changed = 0;
    const rows = [...$('inventory-lines').querySelectorAll('.inventory-row')];
    for (const row of rows) {
      const cell = row.querySelector('.batch-line-total');
      try {
        if (modalMode === 'purchaseBatch') {
          const qty = M.quantity(row.querySelector('[name="batch-qty"]').value), cost = M.amount(row.querySelector('[name="batch-cost"]').value), x = find(state.products, row.dataset.productId);
          if (qty + x.stock > 1000000) throw new Error('رصيد الصنف يتجاوز الحد المدعوم');
          const value = qty * cost;
          if (!Number.isSafeInteger(value) || value > 1000000000000 || total + value > 1000000000000) throw new Error('إجمالي التوريد يتجاوز الحد المدعوم');
          total += value; cell.innerHTML = cash(value); changed++;
        } else {
          const value = row.querySelector('[name="count-stock"]').value;
          if (!value.trim()) { cell.textContent = '—'; continue; }
          const delta = M.quantity(value, true) - Number(row.dataset.expectedStock);
          cell.textContent = delta > 0 ? '+' + number(delta) : number(delta); if (delta) changed++;
        }
      } catch (error) { cell.textContent = '—'; if (!message) message = error.message; }
    }
    if (!message && !changed) message = modalMode === 'purchaseBatch' ? 'أضف صنفًا واحدًا على الأقل.' : 'اكتب رصيدًا فعليًا مختلفًا لصنف واحد على الأقل.';
    if (!message && modalMode === 'stockCount' && !$('modal-form').elements.note.value.trim()) message = 'اكتب سبب / بيان الجرد.';
    $('inventory-summary').innerHTML = message ? 'الإجمالي يتحدّث بعد استكمال القيم المطلوبة.' : `<b>${number(changed)} صنف ${modalMode === 'purchaseBatch' ? 'للتوريد' : 'به فرق جرد'}</b>${modalMode === 'purchaseBatch' ? cash(total) : '<span>لن يُعدل المخزون قبل التأكيد.</span>'}`;
    $('inventory-feedback').textContent = message; $('inventory-feedback').hidden = !message; cartInvalid = !!message; updateSubmit();
  }
  function refreshInventoryPicker() {
    if (modalMode !== 'purchaseBatch') return;
    inventoryMatches = M.searchProducts(state.products.filter(x => !x.archived), $('inventory-search').value);
    $('inventory-results').innerHTML = inventoryMatches.slice(0, 30).map(x => `<button type="button" data-action="batch-pick" data-id="${escape(x.id)}"><b>${escape(x.name)}</b><small><bdi>${escape(x.sku)}</bdi> · رصيد ${number(x.stock)}</small><span>+ إضافة</span></button>`).join('') || '<p class="inline-hint">لا توجد أصناف مطابقة.</p>';
  }
  function addInventoryProduct(id) {
    if (modalMode !== 'purchaseBatch' || inventoryReview) return;
    const x = find(state.products, id); if (!x || x.archived) throw new Error('الصنف غير متاح');
    const rows = [...$('inventory-lines').querySelectorAll('.inventory-row')], row = rows.find(z => z.dataset.productId === id);
    const qty = row ? M.quantity(row.querySelector('[name="batch-qty"]').value) + 1 : 1;
    if (qty + x.stock > 1000000) throw new Error('راجع الكمية؛ الرصيد بعد التوريد يتجاوز الحد المدعوم');
    if (row) row.querySelector('[name="batch-qty"]').value = qty;
    else {
      if (rows.length >= 100) throw new Error('الحد الأقصى ١٠٠ صنف للتوريد الواحد');
      $('inventory-lines').insertAdjacentHTML('beforeend', `<tr class="inventory-row" data-product-id="${escape(id)}"><td><b>${escape(x.name)}</b><small class="table-note"><bdi>${escape(x.sku)}</bdi> · رصيد ${number(x.stock)} ${escape(x.unit)}</small></td><td><input name="batch-qty" inputmode="numeric" value="1" aria-label="كمية توريد ${escape(x.name)}"></td><td><input name="batch-cost" inputmode="decimal" value="${inputMoney(x.cost)}" aria-label="تكلفة توريد ${escape(x.name)}"></td><td class="batch-line-total">—</td><td><button type="button" class="remove-line" data-action="batch-remove" aria-label="حذف ${escape(x.name)}">×</button></td></tr>`);
    }
    inventoryTotals(); $('inventory-search').focus(); if ($('inventory-search').select) $('inventory-search').select();
  }
  function editInventoryReview() {
    inventoryReview = null; $('inventory-editor').hidden = false; $('inventory-review').hidden = true;
    $('submit-modal').textContent = modalMode === 'purchaseBatch' ? 'مراجعة التوريد' : 'مراجعة فروق الجرد'; inventoryTotals();
  }
  async function submitInventory(p) {
    const payload = inventoryPayload(p), command = modalMode;
    if (!inventoryReview) {
      const plan = M.inventoryPlan(state, command, payload); M.apply(state, command, payload);
      inventoryReview = { revision, command, signature: JSON.stringify(payload) };
      $('inventory-review').innerHTML = `<div class="review-heading"><div><h3>مراجعة ${command === 'purchaseBatch' ? 'توريد البضاعة' : 'فروق الجرد'}</h3><p>راجع كل الأصناف؛ لم يُحفظ أي تغيير بعد.</p></div></div>${plan.supplier ? `<p class="notice">المورد: ${escape(plan.supplier)}</p>` : ''}${plan.note ? `<p class="notice paragraph">${escape(plan.note)}</p>` : ''}${table(['الصنف / الكود', 'الرصيد قبل', 'الفرق', 'الرصيد بعد', ...(command === 'purchaseBatch' ? ['تكلفة التوريد / وحدة', 'متوسط التكلفة بعد'] : [])], plan.items.map(x => `<tr><td>${escape(x.name)}<small class="table-note mono">${escape(x.sku)}</small></td><td>${number(x.before)}</td><td>${x.delta > 0 ? '+' : ''}${number(x.delta)}</td><td><b>${number(x.after)}</b></td>${command === 'purchaseBatch' ? `<td>${cash(x.cost)}</td><td>${cash(x.newCost)}</td>` : ''}</tr>`))}${command === 'purchaseBatch' ? `<div class="total-box"><div class="grand-total"><span>إجمالي التوريد المدفوع</span>${cash(plan.total)}</div></div>` : '<p class="notice orange">هذه التسوية تغيّر الكميات فقط ولا تسجّل حركة أموال أو مصروفًا تلقائيًا.</p>'}<div class="action-grid">${button('رجوع للتعديل', 'inventory-edit-review', '', 'secondary')}</div>`;
      $('inventory-editor').hidden = true; $('inventory-review').hidden = false; $('submit-modal').textContent = command === 'purchaseBatch' ? 'تأكيد التوريد والمدفوع' : 'تأكيد فروق الجرد'; cartInvalid = false; updateSubmit(); return;
    }
    if (inventoryReview.command !== command || inventoryReview.revision !== revision || inventoryReview.signature !== JSON.stringify(payload)) { editInventoryReview(); throw new Error('تغيرت البيانات بعد المراجعة؛ راجع العملية من جديد.'); }
    const id = await execute(command, payload, command === 'purchaseBatch' ? 'تم حفظ التوريد وتحديث المخزون والتكلفة' : 'تم اعتماد فروق الجرد دون تغيير الأصناف الأخرى');
    closeDialog(); if (command === 'purchaseBatch') purchaseDetail(id);
  }
  function stockHistory(id) {
    const x = find(state.products, id);
    showDialog('حركة الصنف • ' + x.name, `<div class="summary-strip"><div><small>الرصيد الحالي</small><strong>${number(x.stock)} ${escape(x.unit)}</strong></div><div><small>متوسط تكلفة الوحدة</small><strong>${decimal(x.cost)} ج.م</strong></div></div>${ledgerTable(ledgerRows(id), false)}<div class="action-grid">${button('توريد للصنف', 'purchase', id, 'light')}${button('تسوية الرصيد', 'adjust-stock', id, 'secondary')}${button('تصدير كل حركات الصنف', 'stock-history-export', id, 'secondary', 'down')}${isFinance()?button('المستندات والقيود المرتبطة','link-trace','product:'+id,'secondary'):''}</div>`, null, 'الرصيد قبل وبعد كل حركة حسب ترتيب التسجيل، مع بقاء التاريخ الكامل محفوظًا.', true);
  }
  function adjustStock(id) {
    const x = find(state.products, id);
    showDialog('تسوية رصيد المخزون', `<p class="notice">الصنف: ${escape(x.name)} · الرصيد الحالي ${number(x.stock)}. التسوية تعدّل الكمية فقط ولا تسجل تحصيلًا أو مصروفًا.</p>${field('الرصيد الفعلي بعد الجرد *', 'stock', x.stock, 'text', '', 'inputmode="numeric"')}${textarea('سبب التسوية *', 'note', '', '', 500)}`, async p => {
      await execute('adjust', { productId: id, stock: M.quantity(p.stock, true), note: p.note }, 'تم تسجيل التسوية'); closeDialog();
    });
  }
  function pickerPanel(quote = false, compact = false) {
    if(compact)return `<section class="product-picker entry-picker"><div class="entry-picker-bar"><label class="picker-search"><span aria-hidden="true">⌕</span><input id="invoice-search" type="search" autocomplete="off" placeholder="اسم الصنف، الكود أو الباركود…" aria-label="البحث عن صنف بالاسم أو الكود أو الباركود"><kbd>Enter</kbd></label>${!quote&&M.allow(currentUser.role,'product',{})?button('صنف جديد','quick-entry-product','','secondary small','plus'):''}</div><div class="entry-picker-filters"><div id="picker-departments">${departmentTabs('all','cart-department')}</div><select id="picker-category" aria-label="تصنيف البضاعة"><option value="">كل التصنيفات</option>${[...new Set(state.products.filter(x=>!x.archived).map(x=>x.category))].sort((a,b)=>a.localeCompare(b,'ar')).map(x=>`<option>${escape(x)}</option>`).join('')}</select></div><div class="picker-status"><span id="picker-count"></span><button type="button" class="text-button" data-action="reset-picker">مسح الفلاتر</button></div><div id="picker-results" class="picker-results"></div><p class="picker-help">امسح الباركود ثم Enter، أو اختر الصنف من النتائج. عدّل الكمية والسعر في الجدول.</p></section>`;
    return `<section class="product-picker"><div class="picker-heading"><span class="eyebrow">${quote ? 'أضف إلى العرض' : 'أضف إلى الفاتورة'}</span><h3>اختَر البضاعة</h3><p>ابحث بالاسم أو الكود، أو امسح الباركود واضغط Enter.</p>${!quote && M.allow(currentUser.role,'product',{}) ? button('صنف جديد','quick-entry-product','','secondary small','plus') : ''}</div><label class="picker-search"><span aria-hidden="true">⌕</span><input id="invoice-search" type="search" autocomplete="off" placeholder="اسم الصنف، الكود أو الباركود…" aria-label="البحث عن صنف بالاسم أو الكود أو الباركود"><kbd>Enter</kbd></label><div id="picker-departments">${departmentTabs('all', 'cart-department')}</div><select id="picker-category" aria-label="تصنيف البضاعة"><option value="">كل التصنيفات</option>${[...new Set(state.products.filter(x => !x.archived).map(x => x.category))].sort((a,b) => a.localeCompare(b,'ar')).map(x => `<option>${escape(x)}</option>`).join('')}</select><div class="picker-status"><span id="picker-count"></span><button type="button" class="text-button" data-action="reset-picker">مسح الفلاتر</button></div><div id="picker-results" class="picker-results"></div><p class="picker-help">قارئ الباركود: امسح الكود ثم Enter. الأكواد المشتركة تعرض كل المنتجات المطابقة للاختيار.</p></section>`;
  }
  let pickerDepartment = 'all', pickerMatches = [];
  function editingOldQty(productId, warehouseId = null) {
    if (!editingInvoiceId) return 0;
    const inv = find(state.invoices, editingInvoiceId), line = inv?.lines.find(z => z.productId === productId);
    if (!line) return 0;
    if (warehouseId && state.ledger?.invoiceWarehouses && (state.ledger.invoiceWarehouses[editingInvoiceId] || 'main') !== warehouseId) return 0;
    return line.qty;
  }
  function productMaxStock(x) { return x.stock + editingOldQty(x.id); }
  function productWarehouseAvailable(x,lookup) {
    const chosenWarehouse = $('modal-form')?.elements.warehouseId?.value || 'main';
    if (!state.ledger?.bins) return productMaxStock(x);
    return (lookup?lookup(chosenWarehouse,x.id):(state.ledger.bins.find(z => z.warehouseId === chosenWarehouse && z.productId === x.id)?.stock || 0)) + editingOldQty(x.id, chosenWarehouse);
  }
  function refreshPicker() {
    if (!$('invoice-search')) return;
    const lookup=M.warehouseStockLookup(state);
    pickerMatches = M.searchProducts(state.products.filter(x => !x.archived), $('invoice-search').value, pickerDepartment, $('picker-category').value);
    $('picker-count').textContent = number(pickerMatches.length) + ' منتج' + (pickerMatches.length > 60 ? ' · أول ٦٠، أكمل الاسم لتضييق البحث' : '');
    const inCart = new Map([...$('cart-lines').querySelectorAll('.cart-line')].map(row => [row.querySelector('[name="line-product"]').value, Number(M.normalize(row.querySelector('[name="line-qty"]').value)) || 0]));
    $('picker-results').innerHTML = pickerMatches.slice(0, 60).map(x => {
      const avail = modalMode === 'quote' ? productMaxStock(x) : productWarehouseAvailable(x,lookup), left = avail - (inCart.get(x.id) || 0), unavailable = modalMode !== 'quote' && left <= 0;
      return `<button type="button" class="pick-product ${unavailable ? 'unavailable' : ''}" data-action="pick-product" data-id="${escape(x.id)}"${unavailable ? ' disabled' : ''}><span class="pick-icon ${x.department}">${icon(departmentIcon(x.department))}</span><span class="pick-name"><b>${escape(x.name)}</b><small><bdi>${escape(x.sku)}</bdi>${x.sourceCode ? ' · كود المورد <bdi>' + escape(x.sourceCode) + '</bdi>' : ''}${x.barcode ? ' · باركود <bdi>' + escape(x.barcode) + '</bdi>' : ''}</small><span class="pick-meta"><span>${avail ? 'متاح ' + number(avail) + ' ' + escape(x.unit) : 'نفد المخزون'}${inCart.has(x.id) ? ' · في الفاتورة ' + number(inCart.get(x.id)) : ''}</span><strong>${x.priceSet ? decimal(x.price) + ' ج.م' : 'حدد سعر البيع'}</strong></span>${modalMode==='invoice'&&isFinance() ? '<small class="picker-cost">متوسط التكلفة: '+cash(x.cost)+'</small>' : ''}</span><span class="pick-plus" aria-hidden="true">+</span></button>`;
    }).join('') || '<div class="picker-empty">' + icon('box') + '<h3>لا توجد منتجات مطابقة</h3><p>جرّب كلمة أخرى أو امسح الفلاتر.</p>' + (modalMode==='invoice' && M.allow(currentUser.role,'product',{}) ? button('إضافة الصنف غير الموجود','quick-entry-product','','secondary small','plus') : '') + '</div>';
  }
  function cartTable(initial = '', quote = false) {
    return `<div class="cart-title"><h3>${quote ? 'أصناف عرض السعر' : 'أصناف الفاتورة'}</h3><span id="cart-count" class="tag-count">٠ صنف</span></div><div class="invoice-lines"><table><thead><tr><th>المنتج</th><th>الكمية</th><th>سعر الوحدة</th><th>الإجمالي</th><th></th></tr></thead><tbody id="cart-lines">${initial}</tbody></table></div><div id="cart-empty" class="cart-empty">${icon('receipt')}<b>${quote ? 'العرض جاهز لأول صنف' : 'الفاتورة جاهزة لأول صنف'}</b><p>اختَر منتجًا من القائمة، ثم حدّد الكمية وسعر البيع.</p></div><p id="cart-feedback" class="cart-feedback" role="status" hidden></p>`;
  }
  function lineRow(quote = false, initial = null) {
    if (!initial) return '';
    const x = find(state.products, initial.productId);
    if (!x) throw new Error('الصنف غير موجود');
    const price = initial.price === null || initial.price === undefined ? '' : inputMoney(initial.price);
    return `<tr class="cart-line"><td><input type="hidden" name="line-product" value="${escape(x.id)}"><b class="cart-product-name">${escape(x.name)}</b><small class="table-note"><bdi>${escape(x.sku)}</bdi> · رصيد ${number(x.stock)}</small>${!quote && isFinance() ? '<small class="table-note line-cost-preview"></small>' : ''}<small class="line-error" role="status"></small></td><td><div class="quantity-control"><button type="button" data-action="qty-plus" aria-label="زيادة كمية ${escape(x.name)}">+</button><input class="qty-input" name="line-qty" value="${initial.qty}" inputmode="numeric" aria-label="كمية ${escape(x.name)}"><button type="button" data-action="qty-minus" aria-label="تقليل كمية ${escape(x.name)}">−</button></div></td><td><input class="cart-price" name="line-price" value="${price}" inputmode="decimal" aria-label="سعر ${escape(x.name)}" placeholder="حدد السعر"></td><td class="line-total">—</td><td><button class="remove-line" type="button" data-action="remove-line" aria-label="حذف ${escape(x.name)}">×</button></td></tr>`;
  }
  function cartData() {
    const rows = [...$('cart-lines').querySelectorAll('.cart-line')];
    if (!rows.length) throw new Error('أضف منتجًا واحدًا على الأقل إلى الفاتورة');
    return rows.map(row => {
      const productId = row.querySelector('[name="line-product"]').value, x = find(state.products, productId);
      const qty = M.quantity(row.querySelector('[name="line-qty"]').value), price = M.amount(row.querySelector('[name="line-price"]').value);
      if (!x.priceSet && !price) throw new Error('حدد سعر البيع للصنف: ' + x.name);
      if (modalMode !== 'quote' && qty > productWarehouseAvailable(x)) throw new Error('الرصيد غير كافٍ للصنف: ' + x.name);
      return { productId, qty, price };
    });
  }
  function updateSubmit() {
    window.TechDeskShippingUI?.syncPaymentControls(); $('submit-modal').disabled = busy || modalWorking || cartInvalid || !!window.TechDeskStockUI?.blocksSubmit() || !!window.TechDeskFinanceUI?.blocksSubmit(); formAssist?.sync(); }
  function invoiceCostMarkup() {
    return !isFinance() ? '' : `<section id="invoice-cost-summary" class="invoice-cost-summary" aria-label="مراجعة تكلفة البيع"><h4>التكلفة والخصم <small>داخلي فقط</small></h4><div><span>تكلفة الأصناف</span><strong id="invoice-cost-total">—</strong></div><div><span>الفرق بعد الخصم وقبل الضريبة</span><strong id="invoice-cost-margin">—</strong></div><p id="invoice-cost-hint" role="status">أضف أصنافًا لعرض تكلفة البيع.</p></section>`;
  }
  function renderInvoiceCost(total, net) {
    const box=$('invoice-cost-summary');
    if(!box||!isFinance())return;
    const valid=net!==null&&total<=BigInt(Number.MAX_SAFE_INTEGER);
    const margin=valid?BigInt(net)-total:0n;
    box.classList.toggle('below-cost',valid&&margin<0n);
    $('invoice-cost-total').innerHTML=valid?cash(Number(total)):'—';
    $('invoice-cost-margin').innerHTML=valid?cash(Number(margin)):'—';
    $('invoice-cost-hint').textContent=valid?(margin<0n?'صافي البيع أقل من التكلفة بعد الخصم.':margin===0n?'صافي البيع يساوي التكلفة.':'خصم إضافي قبل الوصول للتكلفة: '+decimal(Number(margin))+' ج.م'):'أكمل الكميات والأسعار والخصم لعرض الفرق.';
  }
  function cartTotals() {
    if (!$('cart-lines')) return;
    const rows = [...$('cart-lines').querySelectorAll('.cart-line')]; let subtotal = 0, firstError = '', costTotal=0n, netForCost=null;
    const withCost=modalMode==='invoice'&&isFinance(), previous=withCost&&editingInvoiceId?find(state.invoices,editingInvoiceId):null;
    rows.forEach(row => {
      const x = find(state.products, row.querySelector('[name="line-product"]').value); let message = '';
      const costNote=withCost?row.querySelector('.line-cost-preview'):null;
      const old=previous?.lines.find(line=>line.productId===x?.id);
      if(costNote)costNote.innerHTML=x?'تكلفة الوحدة: '+cash(old?.cost??x.cost):'';
      try {
        if (!x || x.archived) throw new Error('الصنف غير متاح');
        const qty = M.quantity(row.querySelector('[name="line-qty"]').value), rawPrice = row.querySelector('[name="line-price"]').value;
        if(withCost){const cost=M.invoiceUnitCost(x,qty,old);costTotal+=BigInt(cost)*BigInt(qty);if(costNote)costNote.innerHTML='تكلفة الوحدة: '+cash(cost);}
        if (!rawPrice.trim()) throw new Error('حدد سعر البيع');
        const price = M.amount(rawPrice);
        if (!x.priceSet && !price) throw new Error('حدد سعر بيع أكبر من صفر');
        const available = productWarehouseAvailable(x);
        if (modalMode !== 'quote' && qty > available) throw new Error('المتاح بالمخزن ' + number(available) + ' فقط');
        const total = qty * price;
        if (!Number.isSafeInteger(total) || total > 1000000000000 || subtotal + total > 1000000000000) throw new Error('الإجمالي يتجاوز الحد المدعوم');
        subtotal += total; row.querySelector('.line-total').innerHTML = cash(total);
      } catch (error) { message = error.message; if (!firstError) firstError = message; row.querySelector('.line-total').textContent = '—'; }
      row.querySelector('.line-error').textContent = message; row.classList.toggle('invalid-line', !!message);
    });
    $('cart-empty').hidden = rows.length > 0; $('cart-count').textContent = number(rows.length) + ' صنف';
    $('cart-subtotal').innerHTML = firstError ? '—' : cash(subtotal);
    $('cart-discount').textContent = '—'; $('cart-total').textContent = '—'; if($('cart-tax'))$('cart-tax').textContent='—';
    if ($('cart-due')) $('cart-due').textContent = '—';
    cartInvalid = true;
    try {
      if (!rows.length) { if ($('full-payment') && $('full-payment').checked) $('modal-form').elements.amount.value = '0.00'; throw new Error('أضف منتجًا واحدًا على الأقل.'); }
      if (firstError) throw new Error(firstError);
      const discount = M.amount($('modal-form').elements.discount.value), net = subtotal - discount;
      const taxRateBp = M.amount($('modal-form').elements.taxRate?.value || '0'); if (taxRateBp > 10000) throw new Error('راجع نسبة الضريبة');
      const taxTotal = Number((BigInt(net) * BigInt(taxRateBp) + 5000n) / 10000n), total = net + taxTotal;
      if (!Number.isSafeInteger(total) || total > 1000000000000) throw new Error('الإجمالي بعد الضريبة يتجاوز الحد المدعوم');
      if ($('cart-tax')) $('cart-tax').innerHTML = cash(taxTotal);
      if (net < 0) throw new Error('الخصم أكبر من قيمة الأصناف');
      netForCost=net;
      $('cart-discount').innerHTML = cash(discount); $('cart-total').innerHTML = cash(total);
      if ($('full-payment') && $('full-payment').checked) $('modal-form').elements.amount.value = inputMoney(total);
      if (modalMode === 'invoice') {
        const value = M.amount($('modal-form').elements.amount.value);
        if(editingInvoiceId&&value<M.paid(find(state.invoices,editingInvoiceId)))throw new Error('التحصيلات السابقة محفوظة؛ استخدم المرتجع لرد مبلغ فعلي');
        if (value > total) throw new Error('المدفوع أكبر من إجمالي الفاتورة');
        $('cart-due').innerHTML = cash(total - value);
        const toggle = $('new-customer-toggle'), creating = toggle && toggle.checked;
        if (creating && !$('modal-form').elements.newCustomerName.value.trim()) throw new Error('اكتب اسم العميل الجديد.');
        if (value < total && !creating && !$('modal-form').elements.customerId.value) throw new Error('حدّد عميلًا مسجلًا أو أضف عميلًا جديدًا للبيع الآجل.');
      }
      cartInvalid = false;
    } catch (error) { firstError = error.message; }
    renderInvoiceCost(costTotal,netForCost);
    const feedback = $('cart-feedback');
    if (feedback) { feedback.hidden = !cartInvalid; feedback.textContent = cartInvalid ? firstError : ''; }
    updateSubmit();
  }

  function addCartProduct(id) {
    const x = find(state.products, id); if (!x || x.archived) throw new Error('الصنف غير متاح');
    const rows = [...$('cart-lines').querySelectorAll('.cart-line')], row = rows.find(el => el.querySelector('[name="line-product"]').value === id);
    const qty = row ? M.quantity(row.querySelector('[name="line-qty"]').value) + 1 : 1;
    if (modalMode !== 'quote' && qty > productWarehouseAvailable(x)) throw new Error('لا توجد كمية إضافية للصنف: ' + x.name);
    if (row) row.querySelector('[name="line-qty"]').value = qty;
    else {
      if (rows.length >= 100) throw new Error('الحد الأقصى ١٠٠ صنف');
      $('cart-lines').insertAdjacentHTML('beforeend', lineRow(modalMode === 'quote', { productId: id, qty: 1, price: x.priceSet ? x.price : null }));
    }
    cartTotals(); refreshPicker();
    const chosen = row || $('cart-lines').lastElementChild;
    if (!x.priceSet && !row) chosen.querySelector('[name="line-price"]').focus(); else { $('invoice-search').focus(); if ($('invoice-search').select) $('invoice-search').select(); }
  }
  function quickCustomer() {
    return `<div class="full quick-customer"><label class="checkbox"><input type="checkbox" id="new-customer-toggle">إضافة عميل جديد مع الفاتورة</label><div id="new-customer-fields" class="form-grid" hidden>${field('اسم العميل الجديد *', 'newCustomerName', '', 'text', '', 'maxlength="120"')}${field('هاتف العميل الجديد', 'newCustomerPhone', '', 'text', '', 'maxlength="50" inputmode="tel" dir="ltr"')}</div></div>`;
  }
  function invoicePayload(p) {
    return { ...(editingInvoiceId ? { id: editingInvoiceId,invoiceVersion:M.accounting.invoiceVersion(state,editingInvoiceId),amendmentReason:p.amendmentReason||'' } : {}), costCenterId:p.costCenterId||'', customerId: p.customerId || (editingInvoiceId?find(state.invoices,editingInvoiceId).customerId:''), newCustomer: $('new-customer-toggle').checked ? { name: p.newCustomerName, phone: p.newCustomerPhone } : undefined,
      lines: cartData(), amount: M.amount(p.amount), discount: M.amount(p.discount), taxRateBp: M.amount(p.taxRate || '0'), warehouseId: p.warehouseId || (editingInvoiceId?state.ledger.invoiceWarehouses[editingInvoiceId]:'') || 'main', dueDate: p.dueDate || today(), method: p.method, ...(p.accountId?{accountId:p.accountId}:{}), ...(p.paymentReference?{paymentReference:p.paymentReference}:{}), note: p.note || '' };
  }
  function invoiceReviewMarkup(x, payload) {
    return `<div class="review-heading"><span class="stat-icon">${icon('check')}</span><div><span class="eyebrow">${editingInvoiceId ? 'قبل حفظ التعديل' : 'قبل إصدار الفاتورة'}</span><h3 id="invoice-review-title" tabindex="-1">راجع التفاصيل مع العميل</h3><p>${editingInvoiceId ? 'لم يُحفظ التعديل بعد؛ سيُحدّث المخزون والقيد عند التأكيد.' : 'لم تُحفظ الفاتورة ولم يتغيّر المخزون بعد.'}</p></div>${button('الرجوع للتعديل', 'edit-invoice-review', '', 'secondary')}</div><div class="review-customer"><div><small>العميل${payload.newCustomer ? ' · سيُضاف عند الإصدار' : ''}</small><b>${escape(x.customerName)}</b>${x.customerPhone ? `<bdi>${escape(x.customerPhone)}</bdi>` : ''}</div><div><small>${editingInvoiceId?'وسيلة التحصيل الإضافي':'طريقة الدفع'}</small><b>${escape(methodNames[payload.method])}</b></div><div><small>عدد الوحدات</small><b>${number(x.lines.reduce((n, line) => n + line.qty, 0))}</b></div></div>${editingInvoiceId?'<p class="notice">القيمة السابقة '+cash(find(state.invoices,editingInvoiceId).total)+' · فرق القيمة '+cash(x.total-find(state.invoices,editingInvoiceId).total)+' · تحصيل إضافي جديد '+cash(M.paid(x)-M.paid(find(state.invoices,editingInvoiceId)))+(payload.amendmentReason?' · السبب: '+escape(payload.amendmentReason):'')+'</p>':''}${table(['الصنف', 'الكمية', 'سعر الوحدة', 'الإجمالي'], x.lines.map(line => `<tr><td class="review-product"><b>${escape(line.name)}</b><small><bdi>${escape(line.sku)}</bdi></small></td><td>${number(line.qty)}</td><td>${cash(line.price)}</td><td>${cash(line.total)}</td></tr>`))}<div class="review-bottom"><div>${x.note ? `<h3>ملاحظات / شروط الضمان المتفق عليها</h3><p class="paragraph">${escape(x.note)}</p>` : '<p class="muted">لم تُضف ملاحظات خاصة لهذه الفاتورة.</p>'}<p class="inline-hint">${editingInvoiceId ? 'تحديث الفاتورة والأرصدة يتم عند الضغط على «تأكيد حفظ التعديل».' : 'رقم الفاتورة وخصم الكميات وتسجيل التحصيل تتم عند الضغط على «تأكيد وإصدار الفاتورة».'}</p></div><div class="total-box"><div><span>قبل الخصم</span>${cash(x.subtotal)}</div><div><span>الخصم</span>${cash(x.discount)}</div><div><span>الضريبة</span>${cash(x.taxTotal || 0)}</div><div class="grand-total"><span>الإجمالي</span>${cash(x.total)}</div><div><span>${editingInvoiceId?'إجمالي المدفوع بعد التعديل':'المدفوع الآن'}</span>${cash(M.paid(x))}</div><div><span>المتبقي على العميل</span>${cash(M.due(x))}</div></div></div>`;
  }
  function reviewInvoice(p) {
    const payload = invoicePayload(p), checked = M.apply(state, 'invoice', payload,undefined,undefined,currentUser), queued=String(checked.result).startsWith('approval:');
    let simulated=checked;
    if(queued){const preview=JSON.parse(JSON.stringify(state));preview.enterprise.approvalRules=[];simulated=M.apply(preview,'invoice',payload,undefined,undefined,currentUser);}
    const x=find(simulated.data.invoices,simulated.result);
    invoiceReview = { key: JSON.stringify(payload), revision,queued };
    $('invoice-review').innerHTML = (queued?'<p class="notice">هذه العملية تحتاج موافقة المسؤول. التأكيد يحفظ طلب الموافقة دون تغيير المخزون أو الحسابات.</p>':'')+invoiceReviewMarkup(x, payload); $('invoice-editor').hidden = true; $('invoice-review').hidden = false;
    $('modal-title').textContent = editingInvoiceId ? 'مراجعة تعديل الفاتورة' : 'مراجعة فاتورة البيع'; $('modal-description').textContent = 'تأكد من العميل والأصناف والمدفوع قبل التأكيد.';
    $('submit-modal').textContent = editingInvoiceId ? 'تأكيد حفظ التعديل' : 'تأكيد وإصدار الفاتورة'; $('invoice-review-title').focus();
  }
  function editInvoiceReview() {
    invoiceReview = null; $('invoice-review').hidden = true; $('invoice-review').innerHTML = ''; $('invoice-editor').hidden = false;
    $('modal-title').textContent = editingInvoiceId ? 'تعديل فاتورة ' + (find(state.invoices, editingInvoiceId)?.number || '') : 'فاتورة بيع جديدة'; $('modal-description').textContent = 'اختَر المنتجات، راجع الكميات والأسعار ثم انتقل للمراجعة.';
    $('submit-modal').textContent = editingInvoiceId ? 'مراجعة التعديل' : 'مراجعة الفاتورة'; $('form-error').hidden = true; cartTotals(); $('invoice-search').focus();
  }
  async function submitInvoice(p) {
    if (!invoiceReview) { reviewInvoice(p); return; }
    const payload = invoicePayload(p);
    if (invoiceReview.key !== JSON.stringify(payload) || invoiceReview.revision !== revision) { editInvoiceReview(); throw new Error('تغيّرت بيانات الفاتورة؛ راجعها من جديد قبل الإصدار.'); }
    const id = await execute('invoice', payload, editingInvoiceId ? 'تم حفظ تعديل الفاتورة وتحديث المخزون والحسابات' : 'تم حفظ الفاتورة وتحديث المخزون'); closeDialog(); invoiceDetail(id);
  }
  function invoiceForm(initialProduct = '', initialInvoice = null, editInvoiceObj = null) {
    if (!initialInvoice && !editInvoiceObj && !state.products.some(x => !x.archived && x.stock > 0) && !M.allow(currentUser.role,'product',{})) { toast('أضف صنفًا برصيد متاح أولًا لإنشاء فاتورة', true); return; }
    if (editInvoiceObj && !canEditInvoice(editInvoiceObj)) throw new Error('لا يمكن تعديل هذه الفاتورة؛ تأكد أنها نشطة ولا توجد عليها مرتجعات أو شحنات');
    const invNum = editInvoiceObj ? editInvoiceObj.number : 'INV-' + String(state.counters.invoice).padStart(5, '0');
    showDialog(editInvoiceObj ? 'تعديل فاتورة ' + editInvoiceObj.number : 'فاتورة بيع جديدة', `<div id="invoice-editor" class="entry-workspace entry-sale"><fieldset class="form-section entry-party"><legend><span class="section-number" aria-hidden="true">١</span>العميل وبيانات الفاتورة <bdi class="invoice-number">${escape(invNum)}</bdi></legend><div class="entry-party-grid"><div class="entry-party-customer">${customerSelect(false)}${quickCustomer()}</div><div class="entry-party-metadata form-grid">${select('مخزن البيع','warehouseId',(state.ledger?.warehouses||[{id:'main',name:'المخزن الرئيسي'}]).filter(w=>w.active!==false).map(w=>[w.id,w.name]),'main')}${field('تاريخ الاستحقاق','dueDate',today(),'date')}<div id="document-context-fields" class="form-grid full"></div></div></div></fieldset><div class="entry-document-grid"><section class="entry-main"><div class="entry-section-heading"><span aria-hidden="true">٢</span><h3>الأصناف والكميات</h3></div><div class="pos-layout">${pickerPanel(false,true)}</div><section class="checkout">${cartTable()}${invoiceCostMarkup()}</section></section><aside class="entry-payment" id="entry-payment"><fieldset class="form-section"><legend><span class="section-number" aria-hidden="true">٣</span>الإجمالي والدفع</legend><div class="form-grid"><div class="total-box full"><div><span>قبل الخصم</span><span id="cart-subtotal">—</span></div><div><span>الخصم</span><span id="cart-discount">—</span></div><div><span>الضريبة</span><span id="cart-tax">—</span></div><div class="grand-total"><span>إجمالي الفاتورة</span><span id="cart-total">—</span></div><div><span>المتبقي على العميل</span><span id="cart-due">—</span></div></div>${field('خصم الفاتورة (ج.م)','discount','0.00','text','','inputmode="decimal"')}${field('الضريبة %','taxRate',inputMoney(state.ledger?.taxRateBp||0),'text','','inputmode="decimal"')}${paymentSelect('full')}<label class="checkbox full entry-full-payment"><input type="checkbox" id="full-payment" checked>سداد الفاتورة بالكامل</label>${field(editInvoiceObj?'إجمالي المدفوع بعد التعديل (ج.م)':'المدفوع الآن (ج.م)','amount','0.00','text','full','readonly inputmode="decimal"')}<div id="document-payment-fields" class="form-grid full"></div><p class="inline-hint full">للآجل أو الدفعة الجزئية: اختر العميل، وألغِ السداد الكامل، ثم حدّد المدفوع.</p>${textarea('ملاحظات / شروط ضمان متفق عليها','note','','full',500)}</div></fieldset></aside></div></div><section id="invoice-review" class="invoice-review" aria-labelledby="invoice-review-title" hidden></section>`, submitInvoice, 'اختَر المنتجات، راجع الكميات والأسعار ثم انتقل للمراجعة.', true, editInvoiceObj ? 'مراجعة التعديل' : 'مراجعة الفاتورة');
    modalMode = 'invoice'; editingInvoiceId = editInvoiceObj ? editInvoiceObj.id : ''; $('modal').classList.add('pos-modal'); pickerDepartment = 'all'; refreshPicker(); cartTotals(); modalBaseline = formSnapshot();
    const sourceInv = editInvoiceObj || initialInvoice;
    if (sourceInv) {
      $('cart-lines').innerHTML = sourceInv.lines.map(x => lineRow(false, x)).join('');
      $('modal-form').elements.discount.value = inputMoney(sourceInv.discount);
      if ($('modal-form').elements.taxRate) $('modal-form').elements.taxRate.value = inputMoney(sourceInv.taxRateBp || 0);
      $('modal-form').elements.note.value = sourceInv.note;
      $('modal-form').elements.customerId.value = sourceInv.customerId;
      if (editInvoiceObj) {
        if ($('modal-form').elements.warehouseId && state.ledger?.invoiceWarehouses?.[editInvoiceObj.id]) $('modal-form').elements.warehouseId.value = state.ledger.invoiceWarehouses[editInvoiceObj.id];
        if ($('modal-form').elements.dueDate) $('modal-form').elements.dueDate.value = state.ledger?.terms?.[editInvoiceObj.id] || M.date(editInvoiceObj.createdAt);
        if ($('modal-form').elements.costCenterId && editInvoiceObj.costCenterId) $('modal-form').elements.costCenterId.value = editInvoiceObj.costCenterId;
        const paidNow = M.paid(editInvoiceObj), form=$('modal-form');
        $('invoice-editor').dataset.existingPaid=String(paidNow);
        $('full-payment').checked=false;$('full-payment').disabled=false;
        form.elements.amount.value=inputMoney(paidNow);form.elements.amount.readOnly=false;
        if(form.elements.warehouseId)form.elements.warehouseId.disabled=true;
        if(form.elements.method)form.elements.method.value='cash';
        if(form.elements.accountId)form.elements.accountId.value='cash';
        if(form.elements.paymentReference)form.elements.paymentReference.value='';
        if(paidNow){form.elements.customerId.disabled=true;$('customer-search').disabled=true;$('new-customer-toggle').disabled=true;}
        $('invoice-editor').insertAdjacentHTML('afterbegin',field('سبب التعديل','amendmentReason','','text','full','maxlength="500" placeholder="مثل تصحيح كمية أو سعر متفق عليه"'));
        window.TechDeskShippingUI?.syncPaymentControls();
      }
      refreshCustomerPicker(); cartTotals(); refreshPicker();
      if (editInvoiceObj) {
        modalBaseline = formSnapshot();
        $('invoice-editor').insertAdjacentHTML('afterbegin', `<p class="notice repeat-banner">تعديل ${escape(editInvoiceObj.number)}. التحصيلات والقيود السابقة محفوظة. اكتب إجمالي المدفوع بعد التعديل؛ الزيادة فقط تُسجل كدفعة جديدة بتاريخ اليوم. مخزن الإصدار محفوظ، ولا يتغير العميل بعد تسجيل تحصيل.</p>`);
      } else {
        $('invoice-editor').insertAdjacentHTML('afterbegin', `<p class="notice repeat-banner">فاتورة جديدة من ${escape(initialInvoice.number)} بالأسعار والكميات السابقة. راجع الرصيد والأسعار قبل الإصدار؛ دفعات الفاتورة السابقة لا تُنسخ.</p>`);
      }
    } else if (initialProduct && find(state.products, initialProduct)) addCartProduct(initialProduct);
    $('invoice-search').focus();
  }

  function paymentsTable(x) {
    return table(['تاريخ الدفعة', 'طريقة الدفع', 'المبلغ'], x.payments.map(p => `<tr><td>${localDate(p.at)}</td><td>${methodNames[p.method]||p.method}${p.reference?'<small class="table-note mono">'+escape(p.reference)+'</small>':''}</td><td>${cash(p.amount)}</td></tr>`), 'لم تُسجل دفعات بعد.');
  }
  function invoiceHistory(id, revisionId = '') {
    if (!isFinance()) throw new Error('سجل التعديلات للمحاسب أو المدير');
    const doc=find(state.invoices,id),rows=(state.ledger.invoiceAmendments||[]).filter(r=>r.invoiceId===id);
    if(revisionId){
      const r=rows.find(r=>r.id===revisionId);if(!r)throw new Error('التعديل غير موجود');
      const items=[...new Set([...r.before.lines,...r.after.lines].map(z=>z.productId))];
      showDialog('تعديل '+doc.number+' · '+number(r.version),'<p class="notice">'+escape(r.reason)+' · '+escape(r.actorName)+' · '+localDate(r.at)+'</p>'+table(['الصنف','الكمية السابقة','الكمية الحالية','السعر السابق','السعر الحالي'],items.map(id=>{const a=r.before.lines.find(z=>z.productId===id),b=r.after.lines.find(z=>z.productId===id);return '<tr><td>'+escape((b||a).name)+'</td><td>'+number(a?.qty||0)+'</td><td>'+number(b?.qty||0)+'</td><td>'+cash(a?.price||0)+'</td><td>'+cash(b?.price||0)+'</td></tr>';}))+'<div class="summary-strip"><div><small>الإجمالي السابق</small><strong>'+cash(r.before.total)+'</strong></div><div><small>الإجمالي بعد التعديل</small><strong>'+cash(r.after.total)+'</strong></div><div><small>التحصيل الإضافي</small><strong>'+cash(r.addedPaymentAmount)+'</strong></div></div><div class="action-grid">'+(r.journalId?button('قيد فرق الفاتورة','link-journal',r.journalId,'secondary'):'')+button('كل التعديلات','invoice-history',id,'secondary')+'</div>',null,'النسخ السابقة للعرض؛ القيود والمدفوعات الأصلية محفوظة.',true);return;
    }
    showDialog('سجل تعديلات '+doc.number,table(['التعديل','التاريخ','المستخدم','الإجمالي السابق','الإجمالي الحالي','التحصيل الجديد','السبب'],rows.slice().reverse().map(r=>'<tr><td>'+button('فتح '+number(r.version),'invoice-history-detail',r.id,'secondary small')+'</td><td>'+localDate(r.at)+'</td><td>'+escape(r.actorName)+'</td><td>'+cash(r.before.total)+'</td><td>'+cash(r.after.total)+'</td><td>'+cash(r.addedPaymentAmount)+'</td><td>'+escape(r.reason)+'</td></tr>')),null,'كل تعديل له نسخة سابقة ونسخة حالية، والفروق المالية بتاريخ التعديل.',true);
  }
  function invoiceDetail(id) {
    if(id?.startsWith('approval:')){window.TechDeskEnterpriseUI?.approvalNotice(id);return;}
    const x = find(state.invoices, id);
    showDialog('فاتورة ' + x.number, `${x.status === 'cancelled' ? `<p class="notice danger">فاتورة ملغاة · ${escape(x.voidReason)} · تم رد ${decimal(x.refund)} ج.م</p>` : ''}<div class="detail-list"><div><small>العميل</small><p>${escape(x.customerName)}</p></div><div><small>التاريخ</small><p>${localDate(x.createdAt)}</p></div></div>${table(['الصنف', 'الكمية', 'سعر الوحدة', 'الإجمالي'], x.lines.map(line => `<tr><td>${escape(line.name)}</td><td>${number(line.qty)}</td><td>${cash(line.price)}</td><td>${cash(line.total)}</td></tr>`))}<div class="summary-strip" style="margin-top:18px"><div><small>الخصم</small><strong>${decimal(x.discount)}</strong></div><div><small>الإجمالي</small><strong>${decimal(x.total)}</strong></div><div><small>المدفوع</small><strong>${decimal(M.paid(x))}</strong></div><div><small>المتبقي</small><strong>${decimal(M.due(x))}</strong></div></div><h3>سجل الدفعات</h3>${paymentsTable(x)}${x.creditTotal ? `<p class="notice">مرتجعات مسجلة ${decimal(x.creditTotal)} ج.م · مبلغ مردود ${decimal(x.refundTotal || 0)} ج.م · صافي قيمة البيع ${decimal(x.total-x.creditTotal)} ج.م</p>` : ''}${x.note ? `<p class="notice paragraph">${escape(x.note)}</p>` : ''}<div class="action-grid">${button('طباعة الفاتورة', 'print-invoice', id, 'primary', 'print')}${invoiceOutput?button(M.due(x)?'رسالة تحصيل واتساب':'إرسال الفاتورة واتساب','invout-contact',id,'secondary','phone'):''}${canEditInvoice(x) ? button('تعديل الفاتورة', 'edit-invoice', id, 'secondary') : ''}${isFinance()&&(state.ledger.invoiceAmendments||[]).some(r=>r.invoiceId===id)?button('سجل تعديلات الفاتورة','invoice-history',id,'secondary'):''}${button('نسخ لفاتورة جديدة', 'repeat-invoice', id, 'secondary', 'receipt')}${x.status==='active'?button('إنشاء / متابعة الشحن','ship-invoice',id,'secondary','box'):''}${M.due(x) ? button('تسجيل تحصيل', 'invoice-payment', id, 'secondary') : ''}${isFinance() && x.status !== 'cancelled' ? button('مرتجع أصناف', 'erp-sales-return', id, 'secondary') : ''}${isFinance()?button('القيود والحركات المرتبطة','link-trace','invoice:'+id,'secondary'):''}${isFinance() ? button('تحضير ملف ضريبي', 'erp-tax-draft', id, 'secondary') : ''}${x.status !== 'cancelled' && !(x.creditTotal || 0) && !(state.ledger?.returns || []).some(r=>r.type==='sale'&&r.documentId===x.id) && !x.deliveryId && !state.shipping?.shipments.some(s=>s.invoiceId===id&&['draft','in_transit','delivered','returning'].includes(s.status)) ? button('إلغاء الفاتورة', 'void-invoice', id, 'danger') : ''}</div>`, null, 'تعرض الفاتورة أسماء الأصناف والأسعار وبيانات العميل وقت إصدارها.', true);
  }
  function paymentForm(id, type) {
    const x = find(type === 'invoice' ? state.invoices : state.repairs, id);
    showDialog('تسجيل تحصيل • ' + x.number, `<div class="notice">العميل: ${escape(x.customerName)} · المتبقي ${decimal(M.due(x))} ج.م</div><div class="form-grid">${field('المبلغ المحصّل (ج.م)', 'amount', inputMoney(M.due(x)), 'text', '', 'inputmode="decimal"')}${paymentSelect()}</div>`, async p => {
      await execute(type + 'Payment', { id, amount: M.amount(p.amount), method: p.method, ...(p.accountId?{accountId:p.accountId}:{}), ...(p.paymentReference?{paymentReference:p.paymentReference}:{}) }, 'تم تسجيل الدفعة'); closeDialog();
    });
  }
  function voidInvoice(id) {
    const x = find(state.invoices, id);
    showDialog('إلغاء فاتورة ' + x.number, `<p class="notice danger">سيتم إرجاع كل الأصناف إلى المخزون وإثبات رد المبلغ المدفوع (${decimal(M.paid(x))} ج.م) للعميل. تأكد من استلام البضاعة ورد المبلغ فعليًا قبل التأكيد.</p>${textarea('سبب الإلغاء *', 'reason', '', '', 500)}`, async p => {
      await execute('voidInvoice', { id, reason: p.reason }, 'تم إلغاء الفاتورة وتسجيل المرتجع'); closeDialog();
    }, 'يبقى أصل الفاتورة وسجل دفعاتها محفوظين.', false, 'تأكيد الإلغاء ورد المبلغ');
  }
  function customerDetail(id) {
    const x = find(state.customers, id), records = [...state.invoices, ...state.repairs].filter(z => z.customerId === id).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    const opening=(state.ledger?.openings||[]).filter(o=>o.partyType==='customer'&&o.partyId===id);
    const balance = M.accountBalances(state).find(z => z.id === id) || { due: 0, pending: 0 };
    showDialog('كشف حساب • ' + x.name, `<div class="detail-list"><div><small>الهاتف</small><p class="mono">${escape(x.phone || '—')}</p></div><div><small>${balance.opening ? 'مستحق مسجّل وأرصدة افتتاحية' : 'مستحق بيع وصيانة مسلّمة'}</small><p>${cash(balance.due)}</p></div><div><small>رصيد صيانة لم تُسلّم</small><p>${cash(balance.pending)}</p></div></div><p class="inline-hint">الصيانة غير المسلّمة قابلة للتحديث؛ يُعرض رصيدها منفصلًا ولا يُحسب إيرادًا قبل التسليم.</p>${x.note ? `<p class="notice paragraph">${escape(x.note)}</p>` : ''}${table(['السجل', 'التاريخ', 'الحالة', 'الإجمالي', 'المدفوع', 'الرصيد المتبقي', ''], records.map(z => `<tr><td class="mono">${z.number}</td><td>${localDate(z.createdAt)}</td><td>${z.number.startsWith('INV') ? recordStatus(z) : repairBadge(z)}</td><td>${cash(z.total)}</td><td>${cash(M.paid(z))}</td><td>${cash(M.due(z))}</td><td><div class="row-actions">${rowButton('عرض', z.number.startsWith('INV') ? 'invoice-detail' : 'repair-detail', z.id)}</div></td></tr>`))}${opening.length?'<h3>الأرصدة الافتتاحية السابقة</h3>'+table(['التاريخ','الاستحقاق','الأصل','المتبقي'],opening.map(o=>'<tr><td>'+escape(o.date)+'</td><td>'+escape(o.dueDate)+'</td><td>'+cash(o.amount)+'</td><td>'+cash(o.amount-o.paid)+'</td></tr>')):''}${isFinance()||currentUser.role==='cashier'?button('تحصيل على الحساب','erp-party-payment','customer:'+id,'secondary'):''}${isFinance()?button('كشف الأستاذ للطرف','erp-party-statement','customer:'+id,'secondary'):''}`, null, 'كشف للأرصدة الحالية. سجلات الإلغاء لا تضيف مبالغ مستحقة.', true);
  }
  function repairForm() {
    showDialog('استلام جهاز للصيانة', `<div class="organized-form">${formSection('العميل والجهاز', 1, `${customerSelect(true, '', true)}${field('الجهاز / الموديل *', 'device', '', 'text', '', 'maxlength="200"')}${field('الرقم التسلسلي', 'serial', '', 'text', '', 'maxlength="120" dir="ltr"')}`, 'اختر العميل أو أضف عميلًا جديدًا من هنا، ثم سجّل الجهاز المستلم.')}${formSection('حالة الجهاز والتسليم', 2, `${textarea('وصف العطل الظاهر عند الاستلام *', 'issue', '', 'full', 1500)}${field('الملحقات المستلمة', 'accessories', '', 'text', 'full', 'maxlength="500"')}${field('موعد التسليم المتوقع', 'expected', '', 'date')}${textarea('ملاحظات الفني', 'note', '', 'full', 1500)}`, 'سجّل حالة الجهاز وملحقاته لتظهر بوضوح في إيصال الاستلام.')}${formSection('القيمة والتحصيل', 3, `${field('قيمة الصيانة المتفق عليها (ج.م)', 'total', '0.00', 'text', '', 'inputmode="decimal"')}${field('دفعة مقدمة (ج.م)', 'amount', '0.00', 'text', '', 'inputmode="decimal"')}${paymentSelect()}<div id="document-context-fields" class="form-grid full"></div><div id="document-payment-fields" class="form-grid full"></div>`, 'يمكن تعديل القيمة قبل التسليم، وتُسجل قطع الغيار كمصروف مستقل.')}</div>`, async p => {
      const id = await execute('repair', { ...p, total: M.amount(p.total), amount: M.amount(p.amount) }, 'تم تسجيل استلام الجهاز'); closeDialog(); repairDetail(id);
    }, 'رقم أمر صيانة متسلسل وإيصال استلام قابل للطباعة.', true, 'حفظ أمر الاستلام');
    modalMode = 'repair';
  }
  function repairDetail(id) {
    const x = find(state.repairs, id);
    showDialog('أمر الصيانة ' + x.number, `<div class="detail-list"><div><small>العميل</small><p>${escape(x.customerName)}</p></div><div><small>الهاتف</small><p class="mono">${escape(x.customerPhone || '—')}</p></div><div><small>الجهاز</small><p>${escape(x.device)}</p></div><div><small>الرقم التسلسلي</small><p class="mono">${escape(x.serial || '—')}</p></div><div><small>الحالة</small><p>${repairBadge(x)}</p></div><div><small>التسليم المتوقع</small><p>${x.expected ? localDate(x.expected + 'T12:00:00') : 'غير محدد'}</p></div><div class="full"><small>العطل عند الاستلام</small><p class="paragraph">${escape(x.issue)}</p></div><div><small>الملحقات</small><p class="paragraph">${escape(x.accessories || '—')}</p></div><div><small>ملاحظات الفني</small><p class="paragraph">${escape(x.note || '—')}</p></div></div><div class="summary-strip"><div><small>قيمة الصيانة</small><strong>${decimal(x.total)}</strong></div><div><small>المدفوع</small><strong>${decimal(M.paid(x))}</strong></div><div><small>المتبقي</small><strong>${decimal(M.due(x))}</strong></div></div>${x.status === 'cancelled' ? `<p class="notice danger">أمر ملغي. تم تسجيل رد ${decimal(x.refund)} ج.م للعميل.</p>` : ''}<h3>سجل الدفعات</h3>${paymentsTable(x)}<h3 style="margin-top:20px">مراحل الصيانة</h3><ul class="history">${x.history.map(h => `<li>${statusNames[h.status]}<small>${new Date(h.at).toLocaleString('ar-EG')}</small></li>`).join('')}</ul><div class="action-grid">${button('طباعة إيصال الاستلام', 'print-repair', id, 'primary', 'print')}${!['delivered', 'cancelled'].includes(x.status) ? button('تحديث حالة الجهاز', 'edit-repair', id, 'secondary') : ''}${M.due(x) ? button('تسجيل تحصيل', 'repair-payment', id, 'secondary') : ''}</div>${window.TechDeskCareUI?.repairTools(id)||''}${isFinance()?button('القيود والتحصيلات','link-trace','repair:'+id,'secondary'):''}`, null, 'تظهر بيانات العميل كما سُجلت وقت الاستلام.', true);
  }
  function repairUpdate(id) {
    const x = find(state.repairs, id);
    const transitions = { received: ['received', 'in_progress', 'ready', 'cancelled'], in_progress: ['in_progress', 'ready', 'cancelled'], ready: ['ready', 'in_progress', 'delivered', 'cancelled'] }[x.status];
    const allowed = transitions && transitions.filter(key => key !== 'cancelled' || isAdmin());
    if (!allowed) throw new Error('أمر الصيانة مغلق');
    showDialog('تحديث الصيانة • ' + x.number, `<p class="notice">${escape(x.device)} · ${escape(x.customerName)} · المحصّل ${decimal(M.paid(x))} ج.م</p><div class="form-grid">${select('حالة الجهاز', 'status', allowed.map(key => [key, statusNames[key]]), x.status)}${field('قيمة الصيانة النهائية (ج.م)', 'total', inputMoney(x.total), 'text', '', 'inputmode="decimal"')}${textarea('ملاحظات الفني', 'note', x.note, 'full', 1500)}</div><div class="notice orange" id="repair-cancel-note" hidden>عند الإلغاء سيُسجّل رد كامل المبلغ المحصّل. تأكد من رده فعليًا للعميل.</div>`, async p => {
      if (p.status === 'cancelled' && !window.confirm('تأكيد إلغاء الصيانة ورد المبلغ المدفوع للعميل؟')) return;
      await execute('repairUpdate', { ...p, id, total: M.amount(p.total) }, 'تم تحديث أمر الصيانة'); closeDialog();
    }, 'بعد التسليم أو الإلغاء يُغلق أمر الصيانة. تحصيل المتبقي يظل متاحًا بعد التسليم.');
  }
  function expenseForm() {
    showDialog('تسجيل مصروف', `<div class="form-grid">${field('وصف المصروف *', 'title', '', 'text', 'full', 'maxlength="250"')}${select('التصنيف', 'category', ['تشغيل', 'إيجار', 'رواتب', 'مرافق', 'نقل', 'قطع غيار صيانة', 'أخرى'].map(x => [x, x]), 'تشغيل')}${field('المبلغ المدفوع (ج.م) *', 'amount', '', 'text', '', 'inputmode="decimal"')}${textarea('ملاحظات', 'note', '', 'full', 500)}</div>`, async p => {
      await execute('expense', { ...p, amount: M.amount(p.amount) }, 'تم تسجيل المصروف'); closeDialog();
    }, 'يسجّل المصروف بتاريخ اليوم كتدفق مالي صادر.');
  }
  function expenseDetail(id) {
    const x = find(state.expenses, id); if (!x) throw new Error('المصروف غير موجود');
    showDialog('تفاصيل المصروف', `<div class="detail-list"><div><small>البيان</small><p>${escape(x.title)}</p></div><div><small>التصنيف</small><p>${escape(x.category)}</p></div><div><small>المبلغ</small><p>${cash(x.amount)}</p></div><div><small>تاريخ الدفع</small><p>${localDate(x.at)}</p></div></div>${x.note ? `<p class="notice paragraph">${escape(x.note)}</p>` : ''}${x.status === 'cancelled' ? `<p class="notice">استُرد المبلغ بتاريخ ${localDate(x.voidAt)} · ${escape(x.voidReason)}</p>` : `<div class="action-grid">${button('إلغاء واسترداد المصروف', 'void-expense', id, 'danger')}</div>`}${isFinance()?button('القيد وحساب الدفع','link-trace','expense:'+id,'secondary'):''}`, null, 'يظهر الدفع والاسترداد كلٌّ في تاريخ حدوثه.');
  }
  function customerCollect(id) {
    const x = find(state.customers, id); if (!x) throw new Error('العميل غير موجود');
    const records = [...state.invoices, ...state.repairs.filter(z => z.status === 'delivered')].filter(z => z.customerId === id && M.due(z) > 0);
    showDialog('تحصيل من ' + x.name, table(['المستند', 'التاريخ', 'المتبقي', ''], records.map(z => `<tr><td class="mono">${escape(z.number)}</td><td>${localDate(z.createdAt)}</td><td>${cash(M.due(z))}</td><td>${rowButton('تسجيل دفعة', z.number.startsWith('INV') ? 'invoice-payment' : 'repair-payment', z.id)}</td></tr>`), 'لا يوجد متبقي على فواتير البيع أو الصيانة المسلّمة.'), null, 'اختر المستند الذي تستلم له الدفعة. الصيانة غير المسلّمة تظهر في كشف الحساب.', true);
  }
  function printRecord(id, type) {
    if(type==='invoice'&&invoiceOutput)return invoiceOutput.print(id);
    invoiceOutput?.clearPrint();
    const x = find(type === 'invoice' ? state.invoices : state.repairs, id), c = x.company, logo=type==='invoice'?state.invoiceLogo:'';
    closeDialog();
    $('print-area').hidden = false; document.body.classList.add('print-mode');
    $('print-area').innerHTML = `<div class="print-toolbar"><span>معاينة ${type === 'invoice' ? 'فاتورة البيع' : 'إيصال استلام الصيانة'}</span><div class="heading-actions">${button('رجوع', 'close-print', '', 'secondary')}${button('طباعة / حفظ PDF', 'print-now', '', 'primary', 'print')}</div></div><article class="document${type==='invoice'?' sale-document':''}"><div class="document-brand"><div class="document-company">${logo?'<img class="sale-company-logo" alt="شعار الشركة" src="'+escape(logo)+'">':''}<div><h2>${escape(c.companyName)}</h2><p class="paragraph">${escape(c.address)}</p><p class="mono">${escape(c.phone)}</p></div></div><div class="document-title"><b>${type === 'invoice' ? 'فاتورة بيع' : 'إيصال استلام صيانة'}</b><p class="mono">${x.number}</p>${type==='invoice'&&M.accounting.invoiceVersion(state,id)?'<small>نسخة حالية بعد '+number(M.accounting.invoiceVersion(state,id))+' تعديل</small>':''}</div></div>${x.status === 'cancelled' ? '<div class="cancelled-mark">ملغي • تم رد المبلغ المدفوع</div>' : ''}<div class="detail-list"><div><small>العميل</small><p>${escape(x.customerName)}</p></div><div><small>التاريخ</small><p>${localDate(x.createdAt)}</p></div><div><small>الهاتف</small><p class="mono">${escape(x.customerPhone || '—')}</p></div><div><small>الحالة</small><p>${type === 'invoice' ? recordStatus(x) : repairBadge(x)}</p></div></div>${type === 'invoice' ? table(['م', 'الصنف', 'الكمية', 'سعر الوحدة', 'الإجمالي'], x.lines.map((line, i) => `<tr><td>${number(i + 1)}</td><td>${escape(line.name)}<small class="table-note mono">${escape(line.sku)}</small></td><td>${number(line.qty)}</td><td>${cash(line.price)}</td><td>${cash(line.total)}</td></tr>`)) : `<div class="detail-list"><div><small>الجهاز / الموديل</small><p>${escape(x.device)}</p></div><div><small>الرقم التسلسلي</small><p class="mono">${escape(x.serial || '—')}</p></div><div class="full"><small>العطل المسجل عند الاستلام</small><p class="paragraph">${escape(x.issue)}</p></div><div><small>الملحقات المستلمة</small><p class="paragraph">${escape(x.accessories || '—')}</p></div><div><small>التسليم المتوقع</small><p>${x.expected ? localDate(x.expected + 'T12:00:00') : 'يُحدد بعد الفحص'}</p></div></div>`}<div class="total-box">${type === 'invoice' ? `<div><span>الإجمالي قبل الخصم</span>${cash(x.subtotal)}</div><div><span>الخصم</span>${cash(x.discount)}</div><div><span>الصافي قبل الضريبة</span>${cash(x.subtotal-x.discount)}</div>` : ''}${type === 'invoice' ? `<div><span>الضريبة</span>${cash(x.taxTotal || 0)}</div>${x.creditTotal ? `<div><span>مرتجعات مسجلة</span>${cash(x.creditTotal)}</div>` : ''}${x.refundTotal ? `<div><span>مبالغ مرتدة</span>${cash(x.refundTotal)}</div>` : ''}` : ''}<div class="grand-total"><span>${type === 'invoice' ? 'إجمالي الفاتورة' : 'قيمة الصيانة المسجلة'}</span>${cash(x.total)}</div><div><span>${type==='invoice'?'المدفوع / التسويات':'المدفوع'}</span>${cash(M.paid(x))}</div><div><span>المتبقي</span>${cash(M.due(x))}</div></div>${x.payments.length ? `<h3 style="margin-top:22px">الدفعات المسجلة</h3>${paymentsTable(x)}` : ''}<div class="document-notes">${type === 'repair' && !['delivered', 'cancelled'].includes(x.status) ? '<p>هذا إيصال استلام للجهاز بالحالة والملحقات الموضحة. قيمة الصيانة قابلة للتحديث بالاتفاق قبل التسليم.</p>' : ''}${x.note ? `<p class="paragraph">${escape(x.note)}</p>` : ''}<p class="paragraph">${escape(c.invoiceNote)}</p></div><div class="signature"><span>توقيع مسؤول الشركة: ………………………</span><span>توقيع العميل: ………………………</span></div></article>`;
  }
  function printQuote(id) {
    const q = find(state.quotes, id), c = q.company; closeDialog();
    document.body.classList.add('print-mode'); $('print-area').hidden = false;
    $('print-area').innerHTML = `<div class="print-toolbar"><span>معاينة عرض السعر</span><div class="heading-actions">${button('رجوع', 'close-print', '', 'secondary')}${button('طباعة / حفظ PDF', 'print-now', '', 'primary', 'print')}</div></div><article class="document document-quote"><div class="document-brand"><div><h2>${escape(c.companyName)}</h2><p class="paragraph">${escape(c.address)}</p><p class="mono">${escape(c.phone)}</p></div><div class="document-title"><b>عرض سعر</b><p class="mono">${q.number}</p><p>الإصدار ${number(q.version)}</p></div></div><div class="detail-list"><div><small>مقدّم إلى</small><p>${escape(q.customerName)}</p></div><div><small>تاريخ الإصدار</small><p>${localDate(q.updatedAt)}</p></div><div><small>هاتف العميل</small><p class="mono">${escape(q.customerPhone || '—')}</p></div><div><small>العرض صالح حتى</small><p>${localDate(q.validUntil + 'T12:00:00')}</p></div></div>${q.status === 'cancelled' ? '<div class="cancelled-mark">عرض ملغي</div>' : ''}${table(['م', 'الصنف', 'الكمية', 'سعر الوحدة', 'الإجمالي'], q.lines.map((line, i) => `<tr><td>${number(i + 1)}</td><td>${escape(line.name)}<small class="table-note mono">${escape(line.sku)}</small></td><td>${number(line.qty)}</td><td>${cash(line.price)}</td><td>${cash(line.total)}</td></tr>`))}<div class="total-box"><div><span>الإجمالي قبل الخصم</span>${cash(q.subtotal)}</div><div><span>الخصم</span>${cash(q.discount)}</div><div><span>الضريبة</span>${cash(q.taxTotal || 0)}</div><div class="grand-total"><span>إجمالي عرض السعر</span>${cash(q.total)}</div></div><div class="document-notes">${q.note ? `<h3>ملاحظات</h3><p class="paragraph">${escape(q.note)}</p>` : ''}${q.terms ? `<h3 style="margin-top:15px">شروط العرض</h3><p class="paragraph">${escape(q.terms)}</p>` : ''}<p style="margin-top:18px">هذا المستند عرض سعر. حجز المخزون والتحصيل يتمان عند إصدار فاتورة البيع.</p></div><div class="signature"><span>اعتماد الشركة: ………………………</span><span>موافقة العميل: ………………………</span></div></article>`;
  }
  function download(name, value, type) {
    const blob = new Blob([value], { type }), url = URL.createObjectURL(blob), a = document.createElement('a');
    a.href = url; a.download = name; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 2000);
  }
  function backup() {
    download('FTC-Backup-' + today() + '.json', JSON.stringify({ format: 'techdesk-backup', version: 3, exportedAt: new Date().toISOString(), data: state }, null, 2), 'application/json;charset=utf-8');
    toast('تم تجهيز النسخة الاحتياطية للتنزيل');
  }
  function currentReportSnapshot() {
    if(!isFinance())throw Error('استخراج هذا التقرير للمحاسب أو المدير');
    const F=window.TechDeskReportFormat,summaryFromScreen=()=>[...document.querySelectorAll('#main .inventory-metrics>div')].map(x=>({label:x.querySelector('small')?.textContent.trim()||'',text:x.querySelector('b,strong')?.textContent.trim()||''}));
    let title='',scope='الحالة الحالية · '+today(),raw=[],moneyColumns=[],summary=summaryFromScreen(),notes=[];
    if(view==='sales'){
      title='تقرير المبيعات والفواتير';scope='فواتير صدرت خلال '+(salesFrom||'بداية السجل')+' — '+(salesTo||'آخر السجل')+' · الحالة: '+({all:'كل الفواتير',unpaid:'مبالغ مستحقة',partial:'سداد جزئي',paid:'مسددة',cancelled:'ملغاة'}[filters.sales]||filters.sales);
      raw=[['الفاتورة','التاريخ','العميل','الهاتف','الإجمالي الأصلي','إشعارات المرتجعات','المدفوع الأصلي','المبلغ المردود','المتبقي الحالي','الحالة'],...shownSales().map(x=>[x.number,M.date(x.createdAt),x.customerName,x.customerPhone,x.total,x.creditTotal||0,M.paid(x),x.refund||x.refundTotal||0,M.due(x),x.status==='cancelled'?'ملغاة':M.due(x)===0?'مسددة':M.paid(x)>0?'سداد جزئي':'غير مسددة'])];moneyColumns=[4,5,6,7,8];notes=['الفترة حسب تاريخ إصدار الفاتورة. التحصيل والمتبقي يعرضان الحالة الحالية؛ الفواتير الملغاة مستبعدة من إجماليات الملخص.'];
    }else if(view==='products'&&stockTab==='ledger'){
      title='كشف حركة المخزون';scope=(ledgerFrom||'بداية السجل')+' — '+(ledgerTo||'آخر السجل')+' · '+(M.departments[filters.department]||'كل الأقسام')+' · '+(moveNames[ledgerKind]||'كل الحركات');
      raw=[['التاريخ','نوع الحركة','الصنف','الكود','الوحدة','داخل','خارج','الرصيد قبل','الرصيد بعد','تكلفة الوحدة','المورد','البيان','الفاتورة','مرجع العملية'],...ledgerRows().map(x=>[M.date(x.at),moveNames[x.kind]||x.kind,x.name,x.sku,x.unit,Math.max(x.delta,0),Math.max(-x.delta,0),x.before,x.after,x.unitCost,x.supplier,x.note,x.invoiceNumber,x.refId])];moneyColumns=[9];summary=[];notes=['الأرصدة قبل وبعد الحركة من ترتيب السجل الكامل، حتى عند تصفية الفترة أو نوع الحركة.'];
    }else if(view==='products'){
      title='تقرير البضاعة والمخزون';scope+=' · '+(stockWarehouse==='all'?'كل المخازن':state.ledger.warehouses.find(w=>w.id===stockWarehouse)?.name||stockWarehouse)+' · '+(M.departments[filters.department]||'كل الأقسام')+' · التصنيف: '+(filters.category==='all'?'كل التصنيفات':filters.category||'كل التصنيفات')+' · حالة الأصناف: '+({all:'كل الأصناف',active:'الأصناف النشطة',archived:'المؤرشفة',low:'منخفضة الرصيد',zero:'نفد الرصيد',unpriced:'غير مسعرة'}[filters.product]||filters.product);
      raw=[['الكود الداخلي','كود المورد','الباركود','الصنف','التصنيف','تكلفة الوحدة','سعر البيع','رصيد النطاق','الوحدة','إجمالي الشركة'],...shownProducts().map(x=>[x.sku,x.sourceCode||'',x.barcode||'',x.name,x.category,x.cost,x.priceSet?x.price:0,productQty(x),x.unit,x.stock])];moneyColumns=[5,6];notes=['الأرصدة الحالية وقت الاستخراج. تكلفة الوحدة متوسط مرجح على مستوى الشركة. الصنف غير المسعّر موضح بعبارة «غير محدد».'];
    }else if(view==='customers'){
      title='تقرير العملاء والمستحقات';raw=[['العميل','الهاتف','المستحق الحالي','ملاحظات'],...state.customers.filter(match).map(x=>[x.name,x.phone,M.customerDue(state,x.id),x.note])];moneyColumns=[2];summary=[];notes=['المستحقات بالحالة الحالية؛ لا تمثل أرصدة تاريخية.'];
    }else if(view==='expenses'){
      title='تقرير المصروفات';raw=[['التاريخ','المصروف','التصنيف','المبلغ الأصلي','الحالة','تاريخ الاسترداد','سبب الاسترداد','ملاحظات'],...state.expenses.filter(match).map(x=>[M.date(x.at),x.title,x.category,x.amount,x.status==='active'?'نشط':'ملغى',x.voidAt?M.date(x.voidAt):'',x.voidReason||'',x.note])];moneyColumns=[3];summary=[];notes=['يشمل المصروفات المطابقة للبحث بكل تواريخها، مع الحالة الحالية والاسترداد عند وجوده.'];
    }else throw Error('لا يوجد تقرير قابل للاستخراج لهذه الشاشة');
    const packet=F.fromCents({key:view+(view==='products'?'-'+stockTab:''),title,scope,summary,notes},raw,moneyColumns);if(view==='products'&&stockTab!=='ledger')shownProducts().forEach((x,i)=>{if(!x.priceSet){packet.rows[i+1][6]='غير محدد';packet.displayRows[i+1][6]='غير محدد';}});return packet;
  }
  function exportCsv() {
    if (view === 'reports') return exportFinancialReport();
    if (view === 'products' && stockTab === 'ledger') return exportStockLedger();
    let rows;
    if (view === 'quotes') rows = [['عرض السعر', 'العميل', 'التاريخ', 'صالح حتى', 'الإجمالي', 'الحالة', 'الإصدار', 'الفاتورة'], ...shownQuotes().map(x => [x.number, x.customerName, M.date(x.createdAt), x.validUntil, inputMoney(x.total), quoteStates[x.status], x.version, x.invoiceId ? find(state.invoices, x.invoiceId).number : ''])];
    else if (view === 'products') rows = [['الكود الداخلي', 'الكود الأصلي', 'الصنف', 'القسم', 'التصنيف', 'تكلفة الوحدة', 'سعر البيع', stockWarehouse === 'all' ? 'الرصيد' : 'رصيد المخزن', ...(stockWarehouse === 'all' ? [] : ['المخزن', 'إجمالي الشركة']), 'الوحدة', 'ضمان المورد', 'ملاحظات'], ...shownProducts().map(x => [x.sku, x.sourceCode, x.name, M.departments[x.department], x.category, inputMoney(x.cost), x.priceSet ? inputMoney(x.price) : 'غير محدد', productQty(x), ...(stockWarehouse === 'all' ? [] : [state.ledger.warehouses.find(w => w.id === stockWarehouse)?.name || stockWarehouse, x.stock]), x.unit, x.warranty || 'غير محدد', x.note])];
    else if (view === 'customers') rows = [['العميل', 'الهاتف', 'المستحق', 'ملاحظات'], ...state.customers.filter(match).map(x => [x.name, x.phone, inputMoney(M.customerDue(state, x.id)), x.note])];
    else if (view === 'sales') { const items = shownSales(), sum = M.invoiceSummary(items); rows = [['فواتير حسب تاريخ الإصدار', salesFrom || 'البداية', salesTo || 'النهاية'], ['البحث', query, 'حالة الفواتير', filters.sales], ['المبالغ النشطة المطابقة / الحالة الحالية', 'القيمة', inputMoney(sum.total), 'المحصّل', inputMoney(sum.paid), 'المتبقي', inputMoney(sum.due)], ['الملغاة مستبعدة من هذه الإجماليات؛ الدفعات والمتبقي بالحالة الحالية'], [], ['الفاتورة', 'التاريخ', 'العميل', 'الهاتف', 'الإجمالي الأصلي', 'إشعارات المرتجعات', 'المدفوع الأصلي', 'المبلغ المردود', 'المتبقي الآن', 'الحالة'], ...items.map(x => [x.number, M.date(x.createdAt), x.customerName, x.customerPhone, inputMoney(x.total),inputMoney(x.creditTotal||0), inputMoney(M.paid(x)), inputMoney(x.refund || x.refundTotal || 0), inputMoney(M.due(x)), x.status === 'cancelled' ? 'ملغي' : M.due(x) === 0 ? 'مسدد' : M.paid(x) > 0 ? 'سداد جزئي' : 'غير مسدد'])]; }
    else if (view === 'repairs') rows = [['أمر الصيانة', 'التاريخ', 'العميل', 'الجهاز', 'السيريال', 'العطل', 'التسليم المتوقع', 'القيمة', 'المدفوع', 'المتبقي', 'الحالة'], ...shownRepairs().map(x => [x.number, M.date(x.createdAt), x.customerName, x.device, x.serial, x.issue, x.expected, inputMoney(x.total), inputMoney(M.paid(x)), inputMoney(M.due(x)), statusNames[x.status]])];
    else if (view === 'expenses') rows = [['التاريخ', 'المصروف', 'التصنيف', 'المبلغ الأصلي', 'الحالة', 'تاريخ الاسترداد', 'سبب الاسترداد', 'ملاحظات'], ...state.expenses.filter(match).map(x => [M.date(x.at), x.title, x.category, inputMoney(x.amount), x.status === 'active' ? 'نشط' : 'ملغي', x.voidAt ? M.date(x.voidAt) : '', x.voidReason || '', x.note])];
    else rows = [['التاريخ', 'البيان', 'الطريقة', 'وارد', 'صادر'], ...M.report(state, reportFrom, reportTo).entries.map(x => [M.date(x.at), x.label, methodNames[x.method] || '', x.amount >= 0 ? inputMoney(x.amount) : '', x.amount < 0 ? inputMoney(-x.amount) : ''])];
    download('FTC-' + view + '-' + today() + '.csv', M.csv(rows), 'text/csv;charset=utf-8'); toast('تم تجهيز ملف CSV للتنزيل');
  }
  async function action(name, id, element) {
    if (busy) return;
    if (!canAction(name)) throw new Error('هذه العملية متاحة للمدير فقط');
    if(name.startsWith('hub-')){if(!window.TechDeskERPHubUI)throw Error('أعد فتح البرنامج لتحميل مركز ERP.');await window.TechDeskERPHubUI.action(name.slice(4),id);return;}
    if(name.startsWith('crm-')){if(!window.TechDeskCareUI)throw Error('أعد فتح البرنامج لتحميل المتابعات.');await window.TechDeskCareUI.action(name.slice(4),id);return;}
    if(name.startsWith('invout-')){if(!invoiceOutput)throw Error('أعد فتح البرنامج لتحميل أدوات الفاتورة.');await invoiceOutput.action(name.slice(7),id);return;}
    if(name==='entry-focus'){
      const root=$('modal-content').querySelector('.entry-workspace:not([hidden])');if(!$('modal').open||!root)return;
      const form=$('modal-form'),target=id==='lines'?root.querySelector('#cart-lines [name="line-qty"],#stock-lines [name="stock-qty"]')||root.querySelector('#invoice-search,#stock-search'):id==='payment'?form.elements.paymentMode||form.elements.method||$('full-payment')||form.elements.amount:id==='party'?root.querySelector('[name="amendmentReason"]')||root.querySelector('.entry-party input:not([disabled]):not([readonly]):not([type="hidden"]),.entry-party select:not([disabled])'):null;
      if(target){target.focus();target.scrollIntoView({block:'nearest'});if(target.tagName==='INPUT'&&!['checkbox','date'].includes(target.type))target.select();}return;
    }
    if(['daily-customer-payment','daily-supplier-payment'].includes(name)){
      const partyType=name==='daily-customer-payment'?'customer':'supplier';
      if(!M.allow(currentUser.role,'partyPayment',{partyType})||partyType==='supplier'&&!isFinance())throw Error('هذه العملية غير متاحة لصلاحيتك.');
      await window.TechDeskAccountingUI.action('party-payment',partyType+':');return;
    }
    if(name.startsWith('care-')){await window.TechDeskWorkspaceCare.action(name.slice(5),id);return;}
    if(name.startsWith('rpt-')){await window.TechDeskReportUI.action(name.slice(4),id);return;}
    if(name.startsWith('ops-')){await window.TechDeskOperationsUI.action(name.slice(4),id,element);return;}
    if(name.startsWith('labels-')){window.TechDeskLabelsUI?.action(name.slice(7),id);return;}
    if (name==='quick-entry-customer'||name==='quick-entry-product') { quickEntry.show(name.endsWith('customer')?'customer':'product');return; }
    if(name==='ship-invoice'){const shipment=state.shipping?.shipments.find(s=>s.invoiceId===id&&!['cancelled','returned'].includes(s.status));await window.TechDeskShippingUI.action(shipment?'detail':'new',shipment?.id||id);return;}
    if(name.startsWith('mc-')){await window.TechDeskMovementChartUI.action(name.slice(3),id,element);return;}
    if(name.startsWith('fin-')){await window.TechDeskFinanceUI.action(name.slice(4),id);return;}
    if(name.startsWith('sw-')){await window.TechDeskStockUI.action(name.slice(3),id,element);return;}
    if(name.startsWith('cr-')){await window.TechDeskCustomerOrdersUI.action(name.slice(3),id);return;}
    if(name.startsWith('ship-')){await window.TechDeskShippingUI.action(name.slice(5),id);return;}
    if(name.startsWith('link-')){if(!isFinance())throw Error('هذه المراجعة للمحاسب أو المدير');await window.TechDeskLinksUI.action(name.slice(5),id);return;}
    if(name.startsWith('ext-')){await window.TechDeskEnterpriseUI.action(name.slice(4),id,element);return;}
    if (name.startsWith('erp-')) { await window.TechDeskAccountingUI.action(name.slice(4), id, element); return; }
    if (name.startsWith('go-')) { navigate(name.slice(3)); return; }
    switch (name) {
      case 'layout-density':layout.toggle();break;
      case 'window-open-section':if(!canView(id))throw Error('هذا القسم غير متاح لصلاحيتك');$('window-manager').close();windows.open(id);break;
      case 'window-manager':windows.manager();break;
      case 'window-manager-close':$('window-manager').close();break;
      case 'window-open':windows.open($('window-section').value);break;
      case 'window-copy':windows.open(windows.currentView());break;
      case 'window-focus':windows.focus(id);break;
      case 'mdi-large':windows.arrange('large');break;case 'mdi-tile':windows.arrange('tile');break;case 'mdi-cascade':windows.arrange('cascade');break;case 'mdi-close':windows.close(id);break;
      case 'window-close':windows.close();break;
      case 'window-refresh':await windows.refresh();break;
      case 'new-product': productForm(); break;
      case 'edit-product': productForm(id); break;
      case 'new-customer': customerForm(); break;
      case 'edit-customer': customerForm(id); break;
      case 'new-invoice': invoiceForm(id); break;
      case 'edit-invoice': invoiceForm('', null, find(state.invoices, id)); break;
      case 'repeat-invoice': invoiceForm('', find(state.invoices, id)); break;
      case 'overview-period': {
        if(view!=='dashboard'||!overviewPeriods.some(([key])=>key===id)||$('modal').open)break;
        const summary=$('overview-summary');if(!summary||overviewPeriod===id)break;
        overviewPeriod=id;summary.innerHTML=overviewSummary();
        summary.querySelector('[data-id="'+id+'"]').focus({preventScroll:true});break;
      }
      case 'overview-filter': {
        if(view!=='dashboard'||$('modal').open)break;
        if(id==='stock'&&canView('products')){
          stockTab='products';stockWarehouse='all';filters.product='low';filters.department='all';filters.category='';navigate('products');
        }else if(id==='repairs'&&canView('repairs')){
          filters.repairs='ready';navigate('repairs');
        }else if(['all-sales','unpaid'].includes(id)&&canView('sales')){
          filters.sales=id==='unpaid'?'unpaid':'all';salesFrom=salesTo='';salesPreset='all';navigate('sales');
        }
        break;
      }
      case 'sales-preset': {
        const range = id === 'all' ? { from: '', to: '' } : M.reportRange(state, id);
        salesFrom = range.from; salesTo = range.to; salesPreset = id; salesPage = 1; render(); break;
      }
      case 'sales-apply': {
        const from = $('sales-from').value, to = $('sales-to').value;
        if (!M.validDay(from) || !M.validDay(to) || from > to) throw new Error('حدد بداية ونهاية صحيحتين للفترة');
        salesFrom = from; salesTo = to; salesPreset = 'custom'; salesPage = 1; render(); break;
      }
      case 'sales-reset': salesFrom = ''; salesTo = ''; salesPreset = 'all'; salesPage = 1; filters.sales = 'all'; query = ''; $('page-search').value = ''; render(); break;
      case 'sales-prev': salesPage--; render(); break;
      case 'sales-next': salesPage++; render(); break;
      case 'report-tab':
        if (!Object.hasOwn(reportTabs, id)) throw new Error('قسم حسابات غير معروف');
        reportTab = id; financeQuery = ''; financePage = 1; cashFilter = 'all'; render(); break;
      case 'report-preset': {
        const range = M.reportRange(state, id); reportFrom = range.from; reportTo = range.to; reportPreset = id; financePage = 1; render(); break;
      }
      case 'report-apply': {
        const from = $('report-from').value, to = $('report-to').value;
        if (!M.validDay(from) || !M.validDay(to) || from > to) throw new Error('حدد فترة صحيحة: البداية قبل النهاية.');
        reportFrom = from; reportTo = to; reportPreset = 'custom'; financePage = 1; render(); break;
      }
      case 'report-prev': financePage--; render(); break;
      case 'report-next': financePage++; render(); break;
      case 'report-clear': financeQuery = ''; financePage = 1; render(); break;
      case 'report-print': printFinancialReport(); break;
      case 'report-export': exportFinancialReport(); break;
      case 'report-collect': filters.sales = 'unpaid'; salesFrom = ''; salesTo = ''; salesPreset = 'all'; salesPage = 1; navigate('sales'); break;
      case 'customer-collect': customerCollect(id); break;
      case 'expense-detail': expenseDetail(id); break;
      case 'new-quote': quoteForm(); break;
      case 'edit-quote': quoteForm(id); break;
      case 'quote-detail': quoteDetail(id); break;
      case 'quote-status': quoteStatusForm(id); break;
      case 'convert-quote': convertQuote(id); break;
      case 'print-quote': printQuote(id); break;
      case 'new-user': userForm(); break;
      case 'edit-user': userForm(id); break;
      case 'reset-user': resetUser(id); break;
      case 'password': passwordForm(); break;
      case 'refresh-users': usersData = null; render(); break;
      case 'refresh-audit': auditData = null; render(); break;
      case 'toggle-menu': setMenu(!document.body.classList.contains('menu-open'), document.body.classList.contains('menu-open')); break;
      case 'sidebar-toggle': toggleSidebar(); break;
      case 'sidebar-search': peekSidebar(element || $('sidebar-search-button')); $('nav-search').focus(); break;
      case 'account': showDialog('حسابي', `<div class="profile-card"><span class="user-avatar large">${escape(currentUser.name.slice(0, 1))}</span><h2>${escape(currentUser.name)}</h2><p class="mono">${escape(currentUser.username)}</p>${badge(M.roles?.[currentUser.role] || 'موظف', 'blue')}</div><div class="action-grid">${button('تغيير كلمة المرور', 'password', '', 'primary')}${button('تسجيل الخروج', 'logout', '', 'secondary')}${button('إغلاق النافذة الداخلية','window-close','','secondary')}${button('إغلاق البرنامج', 'exit', '', 'secondary')}</div>`, null); break;
      case 'shortcuts': showDialog('اختصارات تساعدك', `<div class="shortcuts-list"><div><span>الوصول السريع إلى المهام والأقسام</span><kbd>Ctrl + K</kbd></div><div><span>فاتورة بيع جديدة</span><kbd>Ctrl + Alt + N</kbd></div><div><span>عرض سعر جديد</span><kbd>Ctrl + Alt + Q</kbd></div><div><span>نافذة داخلية جديدة لنفس القسم</span><kbd>Ctrl + Alt + W</kbd></div><div><span>البحث داخل الصفحة</span><kbd>/</kbd></div><div><span>إغلاق النافذة الحالية</span><kbd>Esc</kbd></div></div>`, null); break;
      case 'logout':
        if(windows?.isEmbedded()){window.parent.TechDeskERP.perform('logout');break;}
        windows?.authChanged();
        try { if (sessionToken) await api('auth/logout', 'POST'); } finally { windows?.authChanged();showAuth(); }
        break;
      case 'invoice-detail': invoiceDetail(id); break;
      case 'invoice-history': invoiceHistory(id); break;
      case 'invoice-history-detail': {const r=state.ledger.invoiceAmendments.find(r=>r.id===id);if(!r)throw Error('التعديل غير موجود');invoiceHistory(r.invoiceId,id);break;}
      case 'customer-detail': customerDetail(id); break;
      case 'purchase': purchaseForm(id); break;
      case 'stock-count': stockCountForm(); break;
      case 'stock-tab': if (!['products', 'ledger'].includes(id)) throw new Error('عرض مخزون غير صحيح'); stockTab = id; productPage = 1; ledgerPage = 1; render(); break;
      case 'ledger-apply': {
        const from = $('ledger-from').value, to = $('ledger-to').value;
        if (!M.validDay(from) || !M.validDay(to) || from > to) throw new Error('حدد بداية ونهاية صحيحتين للفترة');
        ledgerFrom = from; ledgerTo = to; ledgerPage = 1; render(); break;
      }
      case 'ledger-reset': ledgerFrom = ''; ledgerTo = ''; ledgerPage = 1; ledgerKind = 'all'; filters.department = 'all'; query = ''; $('page-search').value = ''; render(); break;
      case 'ledger-prev': ledgerPage--; render(); break;
      case 'ledger-next': ledgerPage++; render(); break;
      case 'stock-history-export': exportStockLedger(id); break;
      case 'stock-ledger-export': exportStockLedger(); break;
      case 'stock-ledger-print': printStockLedger(); break;
      case 'purchase-detail': purchaseDetail(id); break;
      case 'purchase-print': if(state.ledger?.purchases?.some(x=>x.id===id)){await window.TechDeskAccountingUI.action('purchase-print',id);break;} printInventory('مستند توريد بضاعة', 'توريد مدفوع بالكامل · بيانات العملية وقت التسجيل.', purchaseMarkup(id)); break;
      case 'batch-pick': addInventoryProduct(id); break;
      case 'batch-remove': element.closest('tr').remove(); inventoryTotals(); break;
      case 'inventory-edit-review': editInventoryReview(); break;
      case 'stock-history': stockHistory(id); break;
      case 'adjust-stock': adjustStock(id); break;
      case 'archive': {
        const x = find(state.products, id);
        if (window.confirm((x.archived ? 'تفعيل' : 'أرشفة') + ' الصنف «' + x.name + '»؟ تظل الحركات السابقة محفوظة.')) await execute('archive', { id }, 'تم تحديث حالة الصنف');
        break;
      }
      case 'health': await healthForm(); break;
      case 'health-download': if (healthData) download('FTC-check-' + today() + '.json', JSON.stringify(healthData, null, 2), 'application/json;charset=utf-8'); break;
      case 'catalog': await catalogForm(); break;
      case 'price-list': priceList(); break;
      case 'product-detail': productDetail(id); break;
      case 'fill-prices': {
        const percent = M.amount($('pricing-margin').value); if (percent > 100000) throw new Error('أقصى زيادة ١٠٠٠٪');
        const plan=[];
        $('modal-content').querySelectorAll('.price-list-input').forEach(el => { if (!el.value.trim()) { const x = find(state.products, el.dataset.productId);plan.push({el,value:inputMoney(applyPercentValue(x.cost,percent,1))}); } });
        for(const row of plan)row.el.value=row.value;
        break;
      }
      case 'price-increase-all': case 'price-decrease-all': {
        const direction = name === 'price-increase-all' ? 1 : -1;
        const percent = M.amount($('pricing-margin').value || '0');
        if (!percent) throw new Error('أدخل نسبة مئوية أكبر من صفر');
        if (percent > 100000) throw new Error('أقصى نسبة ١٠٠٠٪');
        const baseMode = $('pricing-base')?.value || 'price', scope = $('pricing-scope')?.value || 'all';
        const plan=[];
        $('modal-content').querySelectorAll('.pricing-row').forEach(row => {
          if (row.hidden) return;
          const el = row.querySelector('.price-list-input'), x = find(state.products, el.dataset.productId);
          const hasPrice = !!el.value.trim();
          if (scope === 'priced' && !hasPrice || scope === 'unpriced' && hasPrice) return;
          const currentVal = hasPrice ? M.amount(el.value) : (x.priceSet ? x.price : 0);
          const baseVal = baseMode === 'cost' ? x.cost : hasPrice||x.priceSet ? currentVal : x.cost;
          if (!baseVal && !hasPrice && !x.priceSet) return;
          plan.push({el,value:inputMoney(applyPercentValue(baseVal,percent,direction))});
        });
        if (!plan.length) throw new Error('لا توجد أصناف مطابقة للنطاق المحدد أو تكلفتها صفر');
        for(const row of plan)row.el.value=row.value;
        break;
      }
      case 'row-price-up': case 'row-price-down': {
        const direction = name === 'row-price-up' ? 1 : -1;
        const row = element.closest('tr'), el = row.querySelector('.price-list-input'), pctInput = row.querySelector('.row-percent-input');
        const rawPct = pctInput?.value.trim() || $('pricing-margin')?.value || '0';
        const percent = M.amount(rawPct);
        if (!percent) throw new Error('أدخل نسبة التعديل لهذا الصنف أو في خانة النسبة بالأعلى');
        if (percent > 100000) throw new Error('أقصى نسبة ١٠٠٠٪');
        const x = find(state.products, id), baseMode = $('pricing-base')?.value || 'price';
        const currentVal = el.value.trim() ? M.amount(el.value) : (x.priceSet ? x.price : 0);
        const baseVal = baseMode === 'cost' ? x.cost : (el.value.trim()||x.priceSet?currentVal:x.cost);
        if (!baseVal&&!el.value.trim()&&!x.priceSet) throw new Error('حدد سعرًا مبدئيًا أو تكلفة للصنف أولًا');
        el.value = inputMoney(applyPercentValue(baseVal, percent, direction));
        break;
      }
      case 'product-price-up': case 'product-price-down': {
        const direction = name === 'product-price-up' ? 1 : -1;
        const percent = M.amount($('product-percent')?.value || '0');
        if (!percent) throw new Error('أدخل نسبة مئوية أكبر من صفر');
        if (percent > 100000) throw new Error('أقصى نسبة ١٠٠٠٪');
        const priceEl = $('modal-form').elements.price, costEl = $('modal-form').elements.cost;
        const baseMode = $('product-percent-base')?.value || 'price';
        const currentPrice = priceEl.value.trim() ? M.amount(priceEl.value) : 0;
        const currentCost = costEl.value.trim() ? M.amount(costEl.value) : 0;
        const baseVal = baseMode === 'cost' ? currentCost : (priceEl.value.trim()?currentPrice:currentCost);
        if (!baseVal&&!priceEl.value.trim()) throw new Error('أدخل سعر البيع أو تكلفة الوحدة أولًا لحساب النسبة');
        priceEl.value = inputMoney(applyPercentValue(baseVal, percent, direction));
        break;
      }
      case 'products-prev': productPage--; render(); break;
      case 'products-next': productPage++; render(); break;
      case 'stock-department': productPage = 1; ledgerPage = 1; filters.department = id; filters.category = ''; render(); break;
      case 'cart-department': pickerDepartment = id; $('picker-departments').innerHTML = departmentTabs(id, 'cart-department'); $('picker-category').value = ''; refreshPicker(); break;
      case 'reset-picker': pickerDepartment = 'all'; $('invoice-search').value = ''; $('picker-category').value = ''; $('picker-departments').innerHTML = departmentTabs('all', 'cart-department'); refreshPicker(); $('invoice-search').focus(); break;
      case 'pick-product': addCartProduct(id); break;
      case 'qty-plus': case 'qty-minus': {
        const row = element.closest('tr'), input = row.querySelector('[name="line-qty"]'), x = find(state.products, row.querySelector('[name="line-product"]').value), qty = M.quantity(input.value) + (name === 'qty-plus' ? 1 : -1);
        if (qty < 1) throw new Error('استخدم زر الحذف لإزالة الصنف');
        if (modalMode !== 'quote' && qty > productWarehouseAvailable(x)) throw new Error('المتاح من الصنف ' + number(productWarehouseAvailable(x)));
        input.value = qty; cartTotals(); refreshPicker(); break;
      }
      case 'remove-line': element.closest('tr').remove(); cartTotals(); refreshPicker(); break;
      case 'edit-invoice-review': editInvoiceReview(); break;
      case 'clear-customer':
        if (!$('customer-select').disabled) { $('customer-select').value = ''; refreshCustomerPicker(); if ($('cart-lines')) cartTotals(); }
        break;
      case 'invoice-payment': paymentForm(id, 'invoice'); break;
      case 'void-invoice': voidInvoice(id); break;
      case 'new-repair': repairForm(); break;
      case 'edit-repair': repairUpdate(id); break;
      case 'repair-detail': repairDetail(id); break;
      case 'repair-payment': paymentForm(id, 'repair'); break;
      case 'new-expense': expenseForm(); break;
      case 'void-expense':
        showDialog('إلغاء مصروف واسترداد قيمته', '<p class="notice orange">يُثبت الإلغاء استرداد قيمة المصروف بالكامل بتاريخ اليوم. استخدمه بعد استرداد المبلغ فعليًا.</p>' + textarea('سبب الإلغاء *', 'reason', '', '', 500), async p => {
          await execute('voidExpense', { id, reason: p.reason }, 'تم إلغاء المصروف وتسجيل الاسترداد'); closeDialog();
        }, '', false, 'تأكيد الاسترداد'); break;
      case 'close-modal': requestCloseDialog(); break;
      case 'print-invoice': await printRecord(id, 'invoice'); break;
      case 'print-repair': printRecord(id, 'repair'); break;
      case 'print-now': window.print(); break;
      case 'close-print': invoiceOutput?.clearPrint();document.body.classList.remove('print-mode'); $('print-area').hidden = true; $('print-area').innerHTML = ''; break;
      case 'backup': backup(); break;
      case 'export': exportCsv(); break;
      case 'restore': $('restore-file').value = ''; $('restore-file').click(); break;
      case 'open-data': await onlineBackups(); break;
      case 'online-backup-download': { const record=await api('backups/'+encodeURIComponent(id));download('FTC-Server-Backup-'+today()+'.json',JSON.stringify(record,null,2),'application/json;charset=utf-8'); break; }
      case 'invoice-logo-clear': {
        const form=$('settings-form');
        if(!isAdmin()||!form)break;
        invoiceLogoRead++;delete form.dataset.logoLoading;$('invoice-logo-file').value='';
        form.elements.invoiceLogo.value='';syncInvoiceLogo(form,'احفظ الإعدادات لتطبيق إزالة الشعار.');windows?.modalChanged();break;
      }
      case 'save-settings': {
        const form=$('settings-form');if(!form)break;
        if(form.dataset.logoLoading)throw Error('انتظر تجهيز صورة الشعار ثم احفظ الإعدادات.');
        await execute('settings', values(form), 'تم حفظ بيانات الشركة');break;
      }
      case 'reload': location.reload(); break;
      case 'exit':
        if(window.confirm('تسجيل الخروج من FTC؟ تأكد من حفظ النماذج المفتوحة.'))await action('logout');
        break;
    }
  }
  document.addEventListener('click', event => {
    const summary=event.target.closest('#navigation details > summary');
    if(summary&&document.body.classList.contains('sidebar-rail')){
      event.preventDefault();peekSidebar(summary);
      const selected=summary.parentElement;
      openNavGroups=new Set([selected.dataset.group]);
      for(const group of $('navigation').querySelectorAll('details[data-group]'))group.open=group===selected;
      return;
    }
    const internalLink=event.target.closest('#navigation a.nav-item,.sidebar .brand');
    if(internalLink&&windows?.isHost()){event.preventDefault();setMenu(false);clearNavSearch();windows.navigate(internalLink.getAttribute('href')?.slice(1)||'dashboard');return;}
    if (document.body.classList.contains('sidebar-peek') && !event.target.closest('.sidebar')) closeSidebarPeek();
    if (event.target.closest('#navigation a, .sidebar .brand')) setMenu(false);
    if (document.body.classList.contains('menu-open') && !event.target.closest('.sidebar, [data-action="toggle-menu"]')) setMenu(false);
    const element = event.target.closest('[data-action]'); if (!element) return; event.preventDefault();
    if (modalWorking) return;
    action(element.dataset.action, element.dataset.id || '', element).catch(error => toast(error.message, true));
  });
  document.addEventListener('focusin', event => {
    if(document.body.classList.contains('sidebar-peek')&&!event.target.closest('.sidebar'))closeSidebarPeek();
  });
  $('modal-form').addEventListener('submit', async event => {
    event.preventDefault(); if (!modalSubmit || busy || modalWorking) return;
    modalWorking = true; $('submit-modal').disabled = true;formAssist?.sync();
    $('form-error').hidden = true;
    try { await modalSubmit(values($('modal-form'))); }
    catch (error) { $('form-error').textContent = error.message; $('form-error').hidden = false; $('form-error').scrollIntoView({ block: 'nearest' });formAssist?.error(error); }
    finally { modalWorking = false; updateSubmit(); }
  });
  $('modal').addEventListener('cancel', event => { event.preventDefault(); requestCloseDialog(); });
  window.addEventListener('beforeunload', event => { if (!discardAllowed&&(hasUnsavedChanges()||settingsDirty()||windows?.hasOpenDrafts())) { event.preventDefault(); event.returnValue = ''; } });
  document.addEventListener('submit', event => {
    if (event.target.id === 'auth-form') { event.preventDefault(); authSubmit(event.target); }
    if (event.target.id === 'settings-form') { event.preventDefault(); action('save-settings').catch(error => toast(error.message, true)); }
  });
  $('nav-search').addEventListener('input', event => { navSearch = event.target.value; renderNavigation(); });
  $('nav-search').addEventListener('keydown', event => {
    if (event.key === 'Escape' && navSearch) { event.preventDefault(); event.stopPropagation(); navSearch = ''; event.target.value = ''; renderNavigation(); }
    if (event.key === 'Enter') { event.preventDefault(); $('navigation').querySelector('a')?.focus(); }
  });
  document.addEventListener('input', event=>{
    const input=event.target;
    if(input.id!=='product-query'||event.isComposing||view!=='products')return;
    const cursor=input.selectionStart;query=input.value;productPage=1;$('page-search').value=query;render();
    const next=$('product-query');next?.focus({preventScroll:true});if(next&&cursor!==null)next.setSelectionRange(cursor,cursor);
  });
  $('page-search').addEventListener('input', event => { if(windows?.search?.(event.target.value))return;query = event.target.value; productPage = 1; salesPage = 1; ledgerPage = 1; render(); });
  document.addEventListener('change', event => {
    const el = event.target;
    if(el.id==='invoice-logo-file'){selectInvoiceLogo(el);return;}
    if (el.id === 'picker-category') { refreshPicker(); }
    if (el.id === 'stock-warehouse') { stockWarehouse=el.value;productPage=1;render(); }
    if (el.id === 'product-category') { productPage = 1; filters.category = el.value; render(); }
    if (el.id === 'product-filter') { productPage = 1; filters.product = el.value; render(); }
    if (el.id === 'sales-filter') { filters.sales = el.value; salesPage = 1; render(); }
    if (el.id === 'ledger-kind') { ledgerKind = el.value; ledgerPage = 1; render(); }
    if (el.id === 'repair-filter') { filters.repairs = el.value; render(); }
    if (el.id === 'quote-filter') { filters.quotes = el.value; render(); }
    if (el.id === 'finance-cash-filter') { cashFilter = ['in', 'out'].includes(el.value) ? el.value : 'all'; financePage = 1; render(); }
    if (el.id === 'new-customer-toggle') { $('new-customer-fields').hidden = !el.checked; $('modal-form').elements.customerId.disabled = el.checked; $('customer-search').disabled = el.checked; if (el.checked) { $('modal-form').elements.customerId.value = ''; $('modal-form').elements.newCustomerName.focus(); } refreshCustomerPicker(); cartTotals(); }
    if (el.name === 'customerId') { refreshCustomerPicker(); if ($('cart-lines')) cartTotals(); }
    if (el.name === 'warehouseId' && modalMode === 'invoice') { cartTotals();refreshPicker(); }
    if (el.id === 'full-payment') { $('modal-form').elements.amount.readOnly = el.checked; cartTotals(); }
    if (el.name === 'status' && $('repair-cancel-note')) $('repair-cancel-note').hidden = el.value !== 'cancelled';
    if (el.name === 'productId' && $('modal-form').elements.cost) {
      const x = find(state.products, el.value); if (x) $('modal-form').elements.cost.value = inputMoney(x.cost);
    }
  });
  $('modal-content').addEventListener('input', event => {
    if (event.target.id === 'pricing-search') {
      const ids = new Set(M.searchProducts(state.products, event.target.value).map(x => x.id));
      $('modal-content').querySelectorAll('.pricing-row').forEach(row => { row.hidden = !ids.has(row.dataset.productId); });
      return;
    }
    if (event.target.id === 'inventory-search') {
      if (modalMode === 'purchaseBatch') refreshInventoryPicker();
      else if (modalMode === 'stockCount') {
        const ids = new Set(M.searchProducts(state.products, event.target.value).map(x => x.id));
        $('inventory-lines').querySelectorAll('.inventory-row').forEach(row => { row.hidden = !ids.has(row.dataset.productId); });
      }
      return;
    }
    if (['purchaseBatch', 'stockCount'].includes(modalMode)) { inventoryTotals(); return; }
    if (event.target.id === 'customer-search') { refreshCustomerPicker(); return; }
    if (event.target.id === 'invoice-search') { refreshPicker(); return; }
    if (event.target.name === 'line-qty') refreshPicker();
    if (['line-qty', 'line-price', 'discount', 'taxRate', 'amount', 'newCustomerName', 'newCustomerPhone'].includes(event.target.name)) cartTotals();
  });
  document.addEventListener('input', event => {
    if (event.target.id !== 'finance-search' || view !== 'reports' || !isAdmin()) return;
    const caret = event.target.selectionStart; financeQuery = event.target.value; financePage = 1; render();
    const input = $('finance-search'); if (input) { input.focus(); if (caret !== null && input.setSelectionRange) input.setSelectionRange(caret, caret); }
  });
  function cartKeydown(event) {
    if (!['invoice', 'quote'].includes(modalMode) || event.key !== 'Enter' || event.isComposing) return;
    const input = event.target;
    if (input.id === 'invoice-search') {
      event.preventDefault();
      if (!M.normalize(input.value)) return;
      const chosen = M.resolveProduct(pickerMatches, input.value);
      if (chosen) {
        try { addCartProduct(chosen.id); input.value = ''; refreshPicker(); }
        catch (error) { toast(error.message, true); }
      } else toast(pickerMatches.length ? 'أكثر من منتج مطابق؛ اختَر المنتج المطلوب من النتائج.' : 'لا يوجد منتج مطابق.', true);
    } else if (input.tagName === 'INPUT' && ['line-qty', 'line-price', 'discount', 'taxRate', 'dueDate', 'amount', 'newCustomerName', 'newCustomerPhone'].includes(input.name)) {
      event.preventDefault();
      if (input.name === 'line-qty') {
        const price = input.closest('tr').querySelector('[name="line-price"]'); price.focus(); if (price.select) price.select();
      } else if (input.name === 'line-price') { $('invoice-search').focus(); if ($('invoice-search').select) $('invoice-search').select(); }
    }
  }
  $('modal-content').addEventListener('keydown', cartKeydown);
  $('modal-content').addEventListener('keydown', customerSearchKeydown);
  $('modal-content').addEventListener('keydown', event => {
    if (!['purchaseBatch', 'stockCount'].includes(modalMode) || event.key !== 'Enter' || event.isComposing || event.target.tagName !== 'INPUT') return;
    event.preventDefault();
    if (event.target.id === 'inventory-search' && modalMode === 'purchaseBatch' && !inventoryReview && M.normalize(event.target.value)) {
      const chosen = M.resolveProduct(inventoryMatches, event.target.value);
      if (!chosen) { toast(inventoryMatches.length ? 'أكثر من صنف مطابق؛ اختر الصنف من النتائج.' : 'لا يوجد صنف مطابق.', true); return; }
      try { addInventoryProduct(chosen.id); event.target.value = ''; refreshInventoryPicker(); } catch (error) { toast(error.message, true); }
    } else if (!inventoryReview && modalMode === 'purchaseBatch' && event.target.name === 'batch-qty') {
      const input = event.target.closest('tr').querySelector('[name="batch-cost"]'); input.focus(); input.select();
    } else if (!inventoryReview && modalMode === 'purchaseBatch' && event.target.name === 'batch-cost') {
      $('inventory-search').focus(); $('inventory-search').select();
    } else if (!inventoryReview && modalMode === 'stockCount' && event.target.name === 'count-stock') {
      const inputs = [...$('inventory-lines').querySelectorAll('.inventory-row')].filter(row => !row.hidden).map(row => row.querySelector('[name="count-stock"]'));
      const next = inputs[inputs.indexOf(event.target) + 1]; if (next) { next.focus(); next.select(); }
    }
  });
  $('restore-file').addEventListener('change', async event => {
    const file = event.target.files[0]; if (!file) return;
    try {
      if (file.size > 20 * 1024 * 1024) throw new Error('حجم الملف أكبر من الحد المدعوم (٢٠ ميجابايت)');
      const record = JSON.parse((await file.text()).replace(/^\uFEFF/, ''));
      if (!record || !record.data) throw new Error('ملف النسخة الاحتياطية غير صحيح');
      record.data = M.migrate(record.data);
      if (!window.confirm('استبدال البيانات الحالية بالنسخة المختارة؟\nالنسخة تضم ' + number(record.data.products.length) + ' صنف و' + number(record.data.invoices.length) + ' فاتورة.\nستُحفَظ نسخة تلقائية من البيانات الحالية.')) return;
      await commit(record.data, 'تمت استعادة النسخة الاحتياطية');
    } catch (error) { toast('تعذرت الاستعادة: ' + error.message, true); }
  });
  function applyView(target){
    view=nav.some(x=>x[0]===target&&canView(target))?target:'dashboard';navSearch='';$('nav-search').value='';query='';productPage=salesPage=ledgerPage=1;$('page-search').value='';render();setMenu(false);$('main').scrollTop=0;$('main').focus({preventScroll:true});window.scrollTo(0,0);
  }
  window.addEventListener('hashchange',()=>{const target=location.hash.slice(1);if(windows?.isHost())windows.navigate(target||'dashboard');else applyView(target);});
  function activity() {
    windows?.activity?.();lastActivity = Date.now();
    if (currentUser && !currentUser.mustChangePassword && lastActivity - lastTouch > 60000) { lastTouch = lastActivity; api('auth/touch', 'POST').catch(() => {}); }
  }
  document.addEventListener('pointerdown', activity, { passive: true });
  document.addEventListener('keydown', event => {
    if(work&&currentUser&&state&&!blocked&&!event.repeat&&event.ctrlKey&&!event.altKey&&!event.shiftKey&&event.code==='KeyK'){
      if(!quickEntry?.open()&&!document.body.classList.contains('print-mode')){event.preventDefault();activity();windows?.access();}
      return;
    }
    if($('work-dialog')?.open){activity();return;}
    if($('window-manager').open){activity();return;}
    if(quickEntry?.open()&&event.key==='Escape'){event.preventDefault();return;}
    if(event.key==='Escape'&&document.body.classList.contains('sidebar-peek')){event.preventDefault();closeSidebarPeek(true);activity();return;}
    if (event.key === 'Tab' && document.body.classList.contains('menu-open') && !$('modal').open) {
      const items = [...document.querySelector('.sidebar').querySelectorAll('a[href], button, input, summary')].filter(el => !el.disabled && el.getClientRects().length);
      const first = items[0], last = items[items.length - 1];
      if (event.shiftKey && event.target === first) { event.preventDefault(); last?.focus(); }
      else if (!event.shiftKey && event.target === last) { event.preventDefault(); first?.focus(); }
    }
    if (event.key === 'Escape' && !$('modal').open && document.body.classList.contains('menu-open')) setMenu(false, true);
    activity();
    if(currentUser&&state&&!busy&&event.ctrlKey&&event.altKey&&event.code==='KeyW'){event.preventDefault();windows?.open(windows.currentView());return;}
    if(event.key==='Escape'&&$('modal').open&&windows?.isHost()){event.preventDefault();requestCloseDialog();return;}
    if(currentUser&&state&&event.ctrlKey&&event.altKey&&['KeyN','KeyQ'].includes(event.code)){
      const quote=event.code==='KeyQ';
      if(work&&!event.repeat&&!quickEntry?.open()&&(!quote||canAction('new-quote'))){
        event.preventDefault();try{work.run(quote?'quote':'sale');}catch(error){toast(error.message,true);}return;
      }
      if(!work&&!busy&&windows?.perform?.(quote?'new-quote':'new-invoice')){event.preventDefault();return;}
      if(work)return;
    }
    if (!currentUser || !state || busy || $('modal').open) return;
    if (event.ctrlKey && event.altKey && event.code === 'KeyN') { event.preventDefault(); invoiceForm(); }
    if (canAction('new-quote') && event.ctrlKey && event.altKey && event.code === 'KeyQ') { event.preventDefault(); quoteForm(); }
    if (event.key === '/' && !['INPUT', 'TEXTAREA', 'SELECT'].includes(event.target.tagName) && !$('search-area').hidden) { event.preventDefault(); $('page-search').focus(); }
  });
  drawerScreen.addEventListener('change', () => setMenu(false));
  setMenu(false);
  async function init() {
    try {
      const result = await api('auth/status');
      if (result.setupRequired) showAuth(true);
      else if (!result.user) showAuth();
      else { currentUser = result.user; if (currentUser.mustChangePassword) showAuth(false, '', true); else await loadWorkspace(); }
    } catch (error) {
      showAuth(false, error.status === 401 ? 'سجّل دخولك لفتح البرنامج.' : 'تعذر الاتصال بالخادم. راجع الإنترنت ثم أعد تحميل الصفحة.');
    }
    if(windows?.isEmbedded())return;
    setInterval(() => api('ping', 'POST').catch(() => { if (currentUser) block('انقطع الاتصال بالخادم. احتفظ بالمسودات وراجع اتصال الإنترنت قبل متابعة العمل.'); }), 45000);
    setInterval(() => { if (currentUser && Date.now() - lastActivity >= 1800000) showAuth(false, 'تم قفل الجلسة بعد ٣٠ دقيقة دون نشاط.'); }, 10000);
  }
  function settingsDirty(){return !!(view==='settings'&&$('settings-form')&&settingsBaseline!==JSON.stringify(values($('settings-form'))));}
  function installWindowState(result,preserve){
    M.validate(result.data);const baseSettings=settingsBaseline?JSON.parse(settingsBaseline):{},draft=preserve&&settingsDirty()?Object.fromEntries(Object.entries(values($('settings-form'))).filter(([key,value])=>value!==baseSettings[key])):null,scroll=window.scrollY;
    state=result.data;revision=result.revision;attachedInvoice=result.attachedInvoice||null;usersData=null;auditData=null;healthData=null;
    if(preserve&&$('modal').open){
      if($('invoice-editor'))editInvoiceReview();
      if($('inventory-editor'))editInventoryReview();
      window.TechDeskOperationsUI?.invalidateReview();window.TechDeskStockUI?.invalidateReview();window.TechDeskAccountingUI?.invalidateReview();window.TechDeskEnterpriseUI?.invalidateReview();window.TechDeskShippingUI?.invalidateReview();
      $('window-draft-hint')?.remove();const hint=document.createElement('p');hint.id='window-draft-hint';hint.className='notice';hint.textContent='تم تحميل أحدث البيانات مع الاحتفاظ بما كتبته. راجع المدخلات والمعاينة من جديد قبل الحفظ.';$('modal-content').prepend(hint);
    }
    render();formAssist?.sync();
    if(draft&&$('settings-form')){const form=$('settings-form');for(const [key,value]of Object.entries(draft)){const el=form.elements.namedItem(key);if(el)el.value=value;}syncInvoiceLogo(form);}
    window.scrollTo(0,scroll);if(preserve)toast('تم تحديث البيانات؛ راجع المسودة قبل الحفظ.');
  }
  layout=window.TechDeskLayout?.create({groups:navGroups,pages:()=>nav.filter(([key])=>canView(key)),currentView:()=>windows?.currentView()||view,searchKey:M.searchKey,escape,icon,number});
  const workReady=()=>!!(state&&currentUser&&!currentUser.mustChangePassword&&!blocked&&!document.body.classList.contains('print-mode'));
  const taskReady=()=>workReady()&&!busy&&!modalWorking&&!$('modal').open&&!settingsDirty();
  windows=window.TechDeskMultiWindow?.create({
    taskReady,canStartTask:(target,name)=>!!work?.canRun(target,name),
    performTask:async(target,name)=>{
      if(view!==target||!taskReady()||!work?.canRun(target,name))throw Error('تعذر فتح المهمة في هذه النافذة. أعد المحاولة من الوصول السريع.');
      await action(name,'');
    },
    openAccess:()=>work?.open(),favoriteKeys:()=>work?.favoriteKeys()||[],updatePins:()=>work?.updatePins(),
    directory:()=>layout?.directory(),api,user:()=>currentUser,session:()=>sessionToken,view:()=>view,revision:()=>revision,pages:()=>nav.filter(([key])=>canView(key)),number,escape,button,toast,query:()=>query,perform:(name,id)=>action(name,id),search:value=>{query=value;$('page-search').value=value;productPage=salesPage=ledgerPage=1;render();},navigatePrimary:applyView,allowDiscard:()=>{discardAllowed=true;},discardPrimary:()=>{closeDialog();if(settingsDirty())render();},activity,expire:()=>showAuth(false,'انتهت الجلسة. سجّل الدخول لمتابعة العمل.'),busy:()=>busy||modalWorking,blocked:()=>blocked,hasDraft:()=>hasUnsavedChanges()||settingsDirty(),deferRefresh:()=>!!($('modal').open||busy||modalWorking||document.body.classList.contains('print-mode')||settingsDirty()),installState:installWindowState,userUpdated:user=>{if(currentUser&&user.id===currentUser.id){currentUser=user;$('user-label').textContent=user.name;$('user-avatar').textContent=user.name.slice(0,1);}},stopped:()=>block('تم إغلاق البرنامج من نافذة أخرى. افتحه من اختصار سطح المكتب لاستكمال العمل.')});
  work=window.TechDeskWorkAccess?.create({
    groups:navGroups,pages:()=>nav.filter(([key])=>canView(key)),escape,icon,number,toast,api,searchKey:M.searchKey,
    ready:workReady,owner:()=>currentUser?.id||'',isHost:()=>!!windows?.isHost(),closeMenu:()=>setMenu(false,document.body.classList.contains('menu-open')),
    allowed:(target,name,command,payload={})=>canView(target)&&canAction(name)&&M.allow(currentUser.role,command,payload),
    request:()=>windows?.access(),navigate:target=>windows?.section(target),launch:(target,name)=>windows?.launch(target,name),
    sharedKeys:()=>windows?.favoriteKeys()||[],pinsChanged:()=>windows?.favoritesChanged()
  });
  window.TechDeskERP = { refreshForHub:async guard=>{if(!currentUser||!M.access.canView(currentUser.role,'erp')||view!=='erp'||busy||modalWorking||$('modal').open||hasUnsavedChanges()||settingsDirty()||document.body.classList.contains('print-mode'))return false;const owner=activeSession(),result=await api('window-state');if(owner!==activeSession()||!currentUser||!M.access.canView(currentUser.role,'erp')||view!=='erp'||busy||modalWorking||$('modal').open||hasUnsavedChanges()||settingsDirty()||document.body.classList.contains('print-mode')||typeof guard!=='function'||!guard()||result.revision<revision)return false;installWindowState(result,false);return true;}, refreshForReview:async guard=>{const owner=activeSession(),result=await api('window-state');if(owner!==activeSession()||!currentUser||!isFinance()||busy||modalWorking||$('modal').open||typeof guard!=='function'||!guard()||result.revision<revision)return false;installWindowState(result,false);return true;}, reportSnapshot:currentReportSnapshot,markFormBaseline:()=>{modalBaseline=formSnapshot();},stockWarehouse:()=>stockWarehouse,stockDepartment:()=>filters.department,quickEntry:kind=>quickEntry.show(kind),refreshSubmit:updateSubmit,perform:action, api,attachedInvoice:()=>attachedInvoice,state:()=>state, user:()=>currentUser, clearSearch:()=>{query='';$('page-search').value='';productPage=salesPage=ledgerPage=1;}, revision:()=>revision, view:()=>view, query:()=>query, execute, dialog:showDialog, close:closeDialog, render, navigate, field, select, textarea, customerSelect, table, cash, number, decimal, inputMoney, today, escape, button, rowButton, download, invoiceDetail, repairDetail, expenseDetail, stockHistory, purchaseDetail, printInventory, showPrintPreview, toast };
  quickEntry=window.TechDeskQuickEntry?.create({model:M,escape,field,select,textarea,execute,toast,activity,state:()=>state,owner:()=>modalGeneration,documentOpen:()=>$('modal').open,isHost:()=>!!windows?.isHost(),changed:()=>windows?.modalChanged(),
    canOpen:kind=>!!currentUser&&!!state&&!!modalSubmit&&$('modal').open&&M.allow(currentUser.role,kind,{})&&(kind==='customer'?(modalMode==='repair'||!!$('customer-order-editor'))&&!!$('customer-select')&&!$('customer-select').disabled:kind==='supplier'?!!window.TechDeskStockUI?.editing()&&window.TechDeskStockUI.mode()==='purchase':modalMode==='invoice'&&!!$('invoice-editor')&&!$('invoice-editor').hidden||!!window.TechDeskStockUI?.editing()&&window.TechDeskStockUI.mode()==='purchase'),
    productContext:()=>window.TechDeskStockUI?.editing()&&window.TechDeskStockUI.mode()==='purchase'?'purchase':'invoice',
    search:kind=>$(kind==='customer'?'customer-search':kind==='supplier'?'stock-supplier-search':window.TechDeskStockUI?.editing()?'stock-search':'invoice-search')?.value||'',department:()=>pickerDepartment==='all'?'computer':pickerDepartment,
    warehouse:()=>{const id=$('modal-form').elements.warehouseId?.value||'main';return state.ledger.warehouses.find(w=>w.id===id)||{id,name:id};},
    hasProductRoom:()=>window.TechDeskStockUI?.editing()?window.TechDeskStockUI.hasRoom():$('cart-lines').children.length<100,
    canAttachProduct:id=>{if(window.TechDeskStockUI?.editing())return window.TechDeskStockUI.canAttach(id);const x=find(state.products,id),row=[...$('cart-lines').children].find(r=>r.querySelector('[name="line-product"]').value===id);return !!x&&!x.archived&&productWarehouseAvailable(x)>(row?Number(M.normalize(row.querySelector('[name="line-qty"]').value))||0:0)&&!!(row||$('cart-lines').children.length<100);},
    selectCustomer:id=>{const x=find(state.customers,id);if(!x)throw Error('تعذر العثور على العميل المحفوظ؛ حمّل أحدث البيانات.');$('customer-search').value=x.name;$('customer-select').innerHTML=customerOptions(x.name,id,true);refreshCustomerPicker();$('customer-select').dispatchEvent(new Event('change',{bubbles:true}));},
    selectSupplier:id=>window.TechDeskStockUI.selectSupplier(id),
    addProduct:(id,draft)=>{if(window.TechDeskStockUI?.editing()){window.TechDeskStockUI.addProduct(id,draft);return;}invoiceReview=null;addCartProduct(id);pickerDepartment='all';$('invoice-search').value='';$('picker-category').value='';$('picker-departments').innerHTML=departmentTabs('all','cart-department');refreshPicker();},
    refresh:async owner=>{const session=activeSession(),result=await api('window-state');if(session!==activeSession()||owner!==modalGeneration||!currentUser)throw Error('تغيّرت الجلسة أو النموذج. أعد فتحه.');if(result.revision>=revision){installWindowState(result,true);refreshCustomerPicker();if($('invoice-search')){cartTotals();refreshPicker();}windows?.modalChanged();}}
  });
  formAssist=window.TechDeskFormAssist?.create(window,{read:()=>{
    const submit=$('submit-modal'),active=!!(currentUser&&$('modal').open&&modalSubmit&&!submit.hidden);let reason='';
    if(cartInvalid){const feedback=$('cart-feedback')||$('inventory-feedback');if(feedback&&!feedback.hidden)reason=feedback.textContent;}
    if(window.TechDeskStockUI?.blocksSubmit())reason=$('stock-feedback')?.textContent||reason;
    if(window.TechDeskFinanceUI?.blocksSubmit())reason=$('erp-journal-total')?.querySelector(':scope > small')?.textContent||$('erp-journal-total')?.textContent||reason;
    return {active,busy:busy||modalWorking,reason,revision,caption:submit.textContent,owner:[activeSession(),currentUser?.id,currentUser?.role,modalGeneration,view].join('|')};
  }});
  invoiceOutput=window.TechDeskInvoiceOutput?.createUI(window,{owner:()=>[activeSession(),currentUser?.id,currentUser?.role,modalGeneration,view].join('|'),canPrint:()=>!hasUnsavedChanges()&&!settingsDirty()});
  window.TechDeskERPHubUI?.configure({owner:()=>[activeSession(),currentUser?.id,currentUser?.role,modalGeneration,view].join('|')});
  window.TechDeskCareUI?.configure({owner:()=>[activeSession(),currentUser?.id,currentUser?.role,modalGeneration,view].join('|'),canReplace:()=>!hasUnsavedChanges()&&!settingsDirty()});
  init();
})();
