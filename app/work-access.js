(function () {
  'use strict';
  const tasks = [
    ['sale', 'فاتورة بيع جديدة', 'sales', 'new-invoice', 'invoice', 'receipt', 'اختَر العميل والأصناف وسجّل البيع.', 'بيع مبيعات كاشير نقطة بيع pos', true],
    ['customer-order', 'طلب عميل جديد', 'customerorders', 'cr-new', 'customerOrderSave', 'check', 'سجّل ما طلبه العميل وحدّد موعد المتابعة.', 'طلبات متابعة حجز اوردر order', true],
    ['purchase', 'فاتورة شراء جديدة', 'purchasing', 'sw-purchase', 'purchaseInvoice', 'box', 'سجّل فاتورة المورد وحدّد مخزن الاستلام.', 'مشتريات مورد توريد وارد purchase', true],
    ['repair', 'استلام جهاز', 'repairs', 'new-repair', 'repair', 'tool', 'سجّل الجهاز والعطل وموعد التسليم.', 'صيانة تذكرة إصلاح repair', true],
    ['customer', 'إضافة عميل', 'customers', 'new-customer', 'customer', 'users', 'احفظ بيانات العميل للتعاملات القادمة.', 'عميل جديد زبون سجل العملاء customer', true],
    ['quote', 'عرض سعر جديد', 'quotes', 'new-quote', 'quote', 'receipt', 'جهّز عرضًا للعميل قبل إصدار الفاتورة.', 'تسعير عروض اسعار عرض أسعار quote', true],
    ['customer-payment', 'تحصيل من عميل', 'customers', 'daily-customer-payment', 'partyPayment', 'wallet', 'اختر العميل ووزّع التحصيل على مستنداته قبل الحفظ.', 'تحصيل قبض سند ايصال إيصال مديونية عميل customer payment receipt', false, 'money', {partyType:'customer'}],
    ['supplier-payment', 'سداد لمورد', 'purchasing', 'daily-supplier-payment', 'partyPayment', 'wallet', 'اختر المورد وحساب الدفع وراجع توزيع السداد.', 'دفع سداد مورد تسوية مديونية supplier payment', false, 'money', {partyType:'supplier'}],
    ['expense', 'تسجيل مصروف', 'expenses', 'new-expense', 'expense', 'wallet', 'سجّل المبلغ والتصنيف وحساب الدفع.', 'مصروف مصروفات تشغيل إداري ايجار إيجار expense', false, 'money'],
    ['product', 'إضافة صنف', 'products', 'new-product', 'product', 'box', 'سجّل منتجًا جديدًا في المخزون.', 'منتج جديد باركود بضاعة product'],
    ['stock-count', 'جرد المخزون', 'warehouses', 'sw-count', 'warehouseCount', 'check', 'قارن الكمية الفعلية بالرصيد المسجل.', 'تسوية عجز زيادة جرد stock count'],
    ['stock-transfer', 'تحويل بين المخازن', 'warehouses', 'sw-transfer', 'warehouseTransfer', 'box', 'انقل كميات من مخزن إلى آخر.', 'نقل مخزني حركة مخزون stock transfer'],
    ['journal', 'قيد يومية جديد', 'accounting', 'erp-journal-new', 'journalPost', 'receipt', 'أدخل طرفي القيد وراجعهما قبل الترحيل.', 'قيد محاسبي مدين دائن دفتر journal']
  ].map(([id, title, view, action, command, icon, description, keywords, daily, group, payload]) => ({id, title, view, action, command, icon, description, keywords, daily, group:group||(daily?'operations':'other'),payload:payload||{}}));
  const aliases = {
    erp: 'erp إدارة موارد المؤسسة دورة طلب توريد مبيعات مشتريات مستندات تخطيط احتياج',
    sales: 'فاتورة بيع فواتير نقطة البيع الكاشير pos', products: 'منتجات بضاعة أصناف ارصدة مخزون stock',
    purchasing: 'شراء موردين توريد فواتير الشراء', customers: 'عميل زبون كشف عميل',
    customerorders: 'حالة الطلب طلب اوردر متابعة طلب', repairs: 'استلام جهاز تصليح صيانة',
    accounting: 'حسابات يومية قيد دليل حسابات أستاذ ميزان مراجعة',
    reports: 'تقارير دخل ميزانية مركز مالي تدفقات نقدية ارباح خسائر',
    treasury: 'صندوق خزنة بنك سيولة نقدية مقبوضات مدفوعات شيكات',
    payments: 'انستا انستاباي انستا باي فودافون كاش محفظة instapay vodafone',
    warehouses: 'مخزن جرد تحويلات', shipping: 'شحنة توصيل شركة شحن تحصيل',
    notifications: 'تنبيه متابعة موعد', users: 'مدير صلاحيات حسابات المستخدمين'
  };

  function create(H) {
    const $ = id => document.getElementById(id);
    const dialog = $('work-dialog'), search = $('work-search'), results = $('work-results');
    const filters = ['all', 'task', 'section', 'favorites'];
    let dashboardMode='operations';
    let filter = 'all', owner = '', keys = [], loadState = 'idle', saving = false, generation = 0, returnFocus = null;
    const escape = H.escape;
    const available = task => H.ready() && H.allowed(task.view, task.action, task.command,task.payload);
    function canRun(view, action) {
      const task = tasks.find(task => task.view === view && task.action === action);
      return !!task && available(task);
    }
    function sections() {
      const groupNames = new Map(H.groups.flatMap(([, label, , views]) => views.map(view => [view, label])));
      return H.pages().map(([view, title, icon]) => ({
        id: 'section:' + view, title, icon, view, description: groupNames.get(view) || 'مساحة العمل',
        keywords: aliases[view] || '', kind: 'section'
      }));
    }
    const favorites = () => H.isHost() ? keys : H.sharedKeys();
    const keyList = value => [...new Set(Array.isArray(value) ? value.filter(key => typeof key === 'string' && /^[a-z]{1,32}$/.test(key)) : [])].slice(0, 32);
    function pins() {
      const pages = new Map(sections().map(section => [section.view, section]));
      return favorites().map(key => pages.get(key)).filter(Boolean).map(section =>
        '<button type="button" class="work-pin" data-work-action="run" data-work-id="' + section.id + '">' + H.icon(section.icon) + escape(section.title) + '</button>').join('');
    }
    function dashboardCards() {
      return tasks.filter(task => task.group===dashboardMode && available(task)).map(task =>
        '<button type="button" class="work-card' + (task.id === 'sale' ? ' work-card-primary' : '') + '" data-work-action="run" data-work-id="' + task.id + '"><span class="work-card-icon">' + H.icon(task.icon) + '</span><span><strong>' + escape(task.title) + '</strong><small>' + escape(task.description) + '</small></span><span class="work-arrow" aria-hidden="true">←</span></button>').join('');
    }
    function moneyTasks(){return tasks.some(task=>task.group==='money'&&available(task));}
    function switchDashboard(group){
      if(!['operations','money'].includes(group)||group==='money'&&!moneyTasks())throw Error('هذه المهام غير متاحة لصلاحيتك.');
      dashboardMode=group;const cards=$('work-task-cards');if(!cards)return;cards.innerHTML=dashboardCards();
      document.querySelectorAll('.work-daily-groups button').forEach(button=>button.setAttribute('aria-pressed',String(button.dataset.workId===group)));
      $('work-dashboard-note').textContent=group==='money'?'عمليات التحصيل والدفع المتاحة لدورك، مع مراجعة قبل الحفظ.':'ابدأ العملية المطلوبة مباشرة.';
    }
    function dashboard() {
      const money=moneyTasks();if(!money)dashboardMode='operations';
      const groups=money?'<div class="work-daily-groups" role="group" aria-label="نوع المهام اليومية">'+[['operations','البيع والمتابعة'],['money','التحصيل والمدفوعات']].map(([id,label])=>'<button type="button" data-work-action="daily-group" data-work-id="'+id+'" aria-pressed="'+(dashboardMode===id)+'">'+label+'</button>').join('')+'</div>':'';
      const pinned = pins();
      return '<section class="work-dashboard" aria-labelledby="work-dashboard-title"><div class="work-dashboard-head"><div><h2 id="work-dashboard-title">المهام اليومية</h2><p id="work-dashboard-note">'+(dashboardMode==='money'?'عمليات التحصيل والدفع المتاحة لدورك، مع مراجعة قبل الحفظ.':'ابدأ العملية المطلوبة مباشرة.')+'</p></div><div class="work-dashboard-tools">'+groups+'<button type="button" class="work-more" data-work-action="open" aria-haspopup="dialog">كل المهام والأقسام <span aria-hidden="true">←</span></button></div></div><div class="work-cards" id="work-task-cards">' + dashboardCards() + '</div></section>' +
        '<section id="work-pins" class="work-pins" aria-label="الأقسام المفضلة"' + (pinned ? '' : ' hidden') + '><b>★ المفضلة</b><div id="work-pin-buttons">' + pinned + '</div></section>';
    }
    function updatePins() {
      const wrapper = $('work-pins');
      if (!wrapper) return;
      const html = pins(), buttons = $('work-pin-buttons');
      if (buttons.innerHTML !== html) buttons.innerHTML = html;
      wrapper.hidden = !html;
    }
    function items() {
      const pages = sections(), operations = tasks.filter(available).map(task => ({...task, kind: 'task'}));
      const pinned = favorites();
      const filtered = filter === 'favorites' ? pinned.map(key => pages.find(page => page.view === key)).filter(Boolean) :
        filter === 'section' ? pages : filter === 'task' ? operations : [...operations, ...pages];
      const query = H.searchKey(search.value);
      if (!query) return filtered;
      const words = query.split(' ');
      return filtered.map(item => {
        const title = H.searchKey(item.title);
        const body = H.searchKey([item.title, item.description, item.keywords].join(' '));
        return {item, score: !words.every(word => body.includes(word)) ? 0 :
          title === query ? 5 : title.startsWith(query) ? 4 : title.includes(query) ? 3 : words.every(word => title.includes(word)) ? 2 : 1};
      }).filter(row => row.score).sort((a, b) => b.score - a.score).map(row => row.item);
    }
    function renderResults() {
      const list = items(), pinned = favorites();
      dialog.querySelectorAll('[data-work-action="filter"]').forEach(button =>
        button.setAttribute('aria-pressed', String(button.dataset.workId === filter)));
      $('work-count').textContent = list.length ? H.number(list.length) + ' نتيجة' : 'لا توجد نتائج';
      results.innerHTML = list.map(item => {
        const isPinned = pinned.includes(item.view);
        const star = item.kind === 'section' ? '<button type="button" class="work-star" data-work-action="pin" data-work-id="' + item.view + '" aria-pressed="' + isPinned + '" aria-label="تثبيت قسم ' + escape(item.title) + ' في المفضلة" title="' + (isPinned ? 'إزالة من المفضلة' : 'تثبيت في المفضلة') + '">' + (isPinned ? '★' : '☆') + '</button>' : '';
        return '<li class="work-result"><button type="button" class="work-result-main" data-work-action="run" data-work-id="' + item.id + '"><span class="work-result-icon">' + H.icon(item.icon) + '</span><span><strong>' + escape(item.title) + '</strong><small>' + escape(item.description) + '</small></span><span class="work-result-kind">' + (item.kind === 'task' ? 'مهمة' : 'قسم') + '</span></button>' + star + '</li>';
      }).join('');
      const empty = $('work-empty');
      empty.hidden = list.length > 0;
      empty.textContent = H.searchKey(search.value) ? 'جرّب اسمًا آخر أو اختر «الكل».' :
        filter === 'favorites' ? 'اضغط ☆ بجوار أي قسم لتثبيته هنا وعلى الرئيسية.' : 'لا توجد عناصر متاحة في هذا العرض.';
    }
    function message(text) { $('work-message').textContent = text; }
    function publish() {
      updatePins();
      H.pinsChanged();
      if (dialog.open) {
        const focused = document.activeElement;
        const wasResult = results.contains(focused);
        const action = focused?.dataset.workAction, id = focused?.dataset.workId;
        renderResults();
        if (wasResult) ([...results.querySelectorAll('button')].find(button =>
          button.dataset.workAction === action && button.dataset.workId === id) || search).focus();
      }
    }
    function load() {
      if (!owner || loadState === 'loading' || loadState === 'ready') return;
      const request = generation;
      loadState = 'loading';
      if (dialog.open) message('جاري تحميل المفضلة…');
      H.api('workspace-favorites').then(value => {
        if (request !== generation) return;
        keys = keyList(value.favorites); loadState = 'ready';
        if (dialog.open) message('');
        publish();
      }).catch(() => {
        if (request !== generation) return;
        loadState = 'error';
        if (dialog.open) message('تعذر تحميل المفضلة. أعد فتح البحث للمحاولة مرة أخرى.');
      });
    }
    function bind() {
      if (!H.isHost() || !H.ready()) return;
      const user = H.owner();
      if (user !== owner) {
        reset();
        owner = user;
        updatePins();
      }
      if (loadState === 'idle') load();
    }
    function dismiss(restore = true) {
      if (!dialog.open) return;
      const previous = returnFocus;
      returnFocus = null;
      dialog.close();
      $('work-button').setAttribute('aria-expanded', 'false');
      if (restore && previous?.isConnected) previous.focus({preventScroll: true});
    }
    function reset() {
      dismiss(false); dashboardMode='operations'; owner = ''; keys = []; loadState = 'idle'; saving = false; generation++;
      results.replaceChildren(); search.value = ''; message('');
    }
    function open() {
      if (!H.isHost() || !H.ready() || dialog.open || document.querySelector('dialog[open]:not(#modal)')) return;
      bind();
      H.closeMenu();
      returnFocus = document.activeElement;
      try { returnFocus = returnFocus.contentDocument?.activeElement || returnFocus; } catch {}
      filter = 'all'; search.value = ''; results.scrollTop = 0;
      message(saving ? 'جاري حفظ المفضلة…' : loadState === 'loading' ? 'جاري تحميل المفضلة…' : '');
      renderResults();
      dialog.showModal();
      $('work-button').setAttribute('aria-expanded', 'true');
      if (loadState === 'error') load();
      search.focus();
    }
    function run(id) {
      if (!H.ready()) return;
      if (id.startsWith('section:')) {
        const section = sections().find(section => section.id === id);
        if (!section) throw Error('هذا القسم غير متاح لصلاحيتك.');
        dismiss(false); H.navigate(section.view); return;
      }
      const task = tasks.find(task => task.id === id);
      if (!task || !available(task)) throw Error('هذه المهمة غير متاحة لصلاحيتك.');
      dismiss(false); H.launch(task.view, task.action);
    }
    async function pin(key) {
      if (!H.ready() || !sections().some(section => section.view === key) || saving) return;
      if (loadState !== 'ready') { load(); return; }
      const before = generation;
      const remove = keys.includes(key);
      const next = remove ? keys.filter(id => id !== key) : [...keys, key];
      if (next.length > 32) { message('أزل قسمًا من المفضلة قبل تثبيت قسم آخر.'); return; }
      saving = true;
      message('جاري حفظ المفضلة…');
      try {
        const value = await H.api('workspace-favorites', 'POST', { favorites: next });
        if (before !== generation) return;
        keys = keyList(value.favorites);
        publish();
        if (dialog.open) message(remove ? 'أُزيل القسم من المفضلة.' : 'تم تثبيت القسم على الرئيسية.');
      } catch {
        if (before === generation && dialog.open) message('تعذر حفظ المفضلة. حاول مرة أخرى.');
      } finally {
        if (before === generation) saving = false;
      }
    }
    document.addEventListener('click', event => {
      const button = event.target.closest('[data-work-action]');
      if (!button) return;
      event.preventDefault();
      const id = button.dataset.workId || '';
      try {
        switch (button.dataset.workAction) {
          case 'open': H.request(); break;
          case 'close': dismiss(); break;
          case 'run': run(id); break;
          case 'daily-group': switchDashboard(id); break;
          case 'filter':
            if (filters.includes(id)) { filter = id; renderResults(); results.scrollTop = 0; }
            break;
          case 'pin': pin(id); break;
        }
      } catch (error) { if (dialog.open) message(error.message); else H.toast(error.message, true); }
    });
    search.addEventListener('input', () => { renderResults(); results.scrollTop = 0; });
    dialog.addEventListener('cancel', event => { event.preventDefault(); dismiss(); });
    dialog.addEventListener('keydown', event => {
      if (event.altKey || event.ctrlKey || event.metaKey || event.isComposing) return;
      const rows = [...results.querySelectorAll('.work-result-main')];
      if (event.target === search && event.key === 'Enter') {
        event.preventDefault();
        if (H.searchKey(search.value)) rows[0]?.click();
        return;
      }
      if (!['ArrowUp', 'ArrowDown'].includes(event.key) || event.target !== search && !results.contains(event.target)) return;
      const index = rows.indexOf(event.target.closest('li')?.querySelector('.work-result-main'));
      event.preventDefault();
      if (event.key === 'ArrowDown') rows[index + 1]?.focus();
      else if (index > 0) rows[index - 1].focus();
      else search.focus();
    });
    return { dashboard, updatePins, bind, reset, open, run, canRun, favoriteKeys: () => keys.slice() };
  }
  window.TechDeskWorkAccess = { create };
})();
