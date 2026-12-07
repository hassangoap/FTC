(function(root,factory){if(typeof module==='object'&&module.exports)module.exports=factory();else root.TechDeskAccess=factory();})(typeof globalThis!=='undefined'?globalThis:this,function(){
  'use strict';
  const navigation=[['dashboard','نظرة عامة','grid'],['erp','مركز ERP','grid'],['quotes','عروض الأسعار','receipt'],['sales','المبيعات والفواتير','receipt'],['products','البضاعة والمخزون','box'],['customers','العملاء','users'],['customerorders','طلبات العملاء','receipt'],['repairs','مركز الصيانة','tool'],['expenses','المصروفات','wallet'],['reports','القوائم المالية','chart'],['accounting','المحاسبة والدفاتر','receipt'],['purchasing','المشتريات والموردون','box'],['treasury','الخزينة والبنوك','wallet'],['warehouses','المخازن والتحويلات','box'],['orders','أوامر البيع والشراء','receipt'],['assets','الأصول الثابتة','box'],['costcenters','مراكز التكلفة والمشاريع','chart'],['payroll','الموظفون والمرتبات','users'],['compliance','الضرائب والربط الحكومي','receipt'],['approvals','الموافقات والاعتمادات','check'],['workflow','التسليم والدورة المستندية','receipt'],['dataexchange','استيراد وتصدير البيانات','box'],['notifications','التنبيهات','check'],['shipping','الشحن والتحصيل','box'],['payments','إنستا باي وفودافون كاش','wallet'],['users','إدارة المستخدمين','users'],['audit','سجل العمليات','check'],['settings','إعدادات الشركة','settings']];
  const groups=[['sales','المبيعات والعملاء','receipt',['sales','quotes','customers','customerorders','repairs','shipping']],['stock','المشتريات والمخزون','box',['products','purchasing','warehouses','orders','workflow']],['finance','الحسابات والمالية','wallet',['accounting','treasury','payments','expenses','reports','assets','costcenters','compliance']],['team','الفريق والاعتمادات','users',['payroll','approvals']],['system','الإدارة والإعدادات','settings',['dataexchange','users','audit','settings']]];
  const operations=['dashboard','erp','quotes','sales','products','customers','customerorders','repairs','orders','workflow','shipping','notifications'],cashier=['dashboard','sales','products','customers','customerorders','treasury','shipping','notifications'],managerViews=['users','audit','settings'];
  const descriptions={admin:'إدارة البرنامج والمستخدمين، الحسابات الأساسية والأرصدة، التقارير والتكاليف والنسخ الاحتياطي.',accountant:'المحاسبة والمشتريات والمخزون والتقارير والتكاليف والأجور، مع حدود تعديل الحسابات الأساسية.',sales:'البيع والتحصيل والعملاء والعروض والأوامر والصيانة والشحن، دون التكاليف أو الدفاتر المالية.',staff:'التعاملات اليومية للعملاء والبيع والصيانة والأوامر والشحن، دون التكاليف أو الدفاتر المالية.',cashier:'البيع والتحصيل وطلبات العملاء والشحن وعرض المخزون؛ دون المشتريات أو التكاليف أو القيود.'};
  function extend(B){
    const names=new Set(navigation.map(x=>x[0])),roles=Object.keys(B.roles);
    const canView=(role,key)=>names.has(key)&&(role==='admin'||role==='accountant'&&!managerViews.includes(key)||['sales','staff'].includes(role)&&operations.includes(key)||role==='cashier'&&cashier.includes(key));
    function capabilities(role){if(!roles.includes(role))throw Error('دور مستخدم غير معروف');const command=(name,p={})=>B.allow(role,name,p),manager=role==='admin';return [
      ['sale','إصدار فواتير البيع والتحصيل',command('invoice')&&command('invoicePayment'),'حسب العميل والرصيد والموافقات المطبقة.'],
      ['amend','تعديل فاتورة محفوظة أو مرتجع بيع',command('invoice',{id:'existing'})&&command('salesReturn'),'تعديل الفاتورة يحتفظ بأثره ومستنداته.'],
      ['purchase','المشتريات والموردون',command('purchaseInvoice'),'فواتير الشراء والمرتجعات والسداد وفق المستند.'],
      ['stock','الجرد والتحويل بين المخازن',command('warehouseCount')&&command('warehouseTransfer'),'عرض الكميات لا يمنح صلاحية تعديل المخزون.'],
      ['journals','القيود اليدوية والدفاتر',command('journalPost'),'القيود متوازنة والفترات المفتوحة فقط.'],
      ['accounts','تعريفات الحسابات المسموحة',command('accountSave'),'للمحاسب حدود إضافية عند تعديل الحسابات الأساسية أو المرحّلة.'],
      ['base-accounts','تعديل تعريف الحسابات الأساسية',manager,'النوع والاستخدام يظلان محميين حسب الارتباطات.'],
      ['balances','تصحيح أرصدة الحسابات',command('accountBalanceAdjustment'),'للمدير، بسبب مسجل وحساب مقابل وقيد متوازن.'],
      ['reports','التكاليف والتقارير المالية واستخراجها',B.financial(role),'يشمل الأرباح والخسائر ومراجعة الربط.'],
      ['payroll','الأصول والمرتبات',command('assetSave')&&command('payrollAccrue'),'السجلات المالية وفق صلاحيات الوحدة.'],
      ['delivery','تسليم أوامر البيع وفوترتها',command('deliveryIssue')&&command('deliveryInvoice'),'أوامر البيع المعتمدة فقط، مع مراجعة المخزون.'],
      ['shipping','الشحن وإثبات تحصيل الناقل',command('shipmentSave')&&command('shipmentCollect'),'تسوية الناقل ومصروفاته لها صلاحيات مالية مستقلة.'],
      ['carrier-finance','مصروفات وتسويات شركات الشحن',command('carrierCharge')&&command('carrierSettle'),'لا يمنح تجهيز الشحنة صلاحية إثبات مصروف.'],
      ['users','إدارة المستخدمين وصلاحياتهم',manager,'التغيير ينهي الجلسات السابقة وفق نظام الحسابات.'],
      ['audit','سجل العمليات العام',manager,'تبقى تفاصيل المستندات وقيودها متاحة وفق دور المستخدم.'],
      ['backup','النسخ الاحتياطي والاستعادة والإعدادات',manager,'صلاحيات إدارة الشركة.']
    ].map(([id,label,allowed,note])=>({id,label,allowed:!!allowed,note}));}
    function profile(role){if(!roles.includes(role))throw Error('دور مستخدم غير معروف');return {role,name:B.roles[role],description:descriptions[role],views:navigation.filter(x=>canView(role,x[0])).map(x=>({id:x[0],label:x[1]})),capabilities:capabilities(role)};}
    function project(source,role){const s=B.project(source,role);if(role!=='admin')s.audit=[];return s;}
    return {...B,project,access:{navigation,groups,roles,canView,profile,capabilities,descriptions}};
  }
  return {extend};
});
