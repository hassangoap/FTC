(function(root,factory){if(typeof module==='object'&&module.exports)module.exports=factory();else root.TechDeskCRM=factory();})(typeof globalThis!=='undefined'?globalThis:this,function(){
 'use strict';
 const statuses={open:'متابعة جديدة',in_progress:'قيد المتابعة',waiting:'بانتظار العميل',done:'مكتملة',cancelled:'ملغاة'},priorities={normal:'عادية',high:'عالية',urgent:'عاجلة'};
 const channels={phone:'مكالمة',whatsapp:'واتساب',visit:'زيارة',other:'أخرى'},outcomes={note:'ملاحظة متابعة',prepared:'تم تجهيز رسالة',contacted:'تم التواصل',no_answer:'لم يرد',callback:'طلب الاتصال لاحقًا',awaiting:'بانتظار رد العميل',approved:'أبلغ بالموافقة',declined:'أبلغ بالرفض'};
 const kinds={customer:'العميل',repair:'أمر صيانة',invoice:'فاتورة بيع',request:'طلب عميل'},roles=['admin','accountant','sales','staff','cashier'],commands=['crmTaskSave','crmTaskStatus','crmContactLog'];
 const terminal=s=>['done','cancelled'].includes(s),clone=x=>JSON.parse(JSON.stringify(x)),need=(v,message)=>{if(!v)throw Error(message);};
 const uid=()=>globalThis.crypto?.randomUUID?globalThis.crypto.randomUUID():require('node:crypto').randomUUID();
 const text=(v,label,max=1000,required=false)=>{need(typeof v==='string','بيانات غير صحيحة: '+label);v=v.trim();need(v.length<=max&&(!required||v.length>0),'راجع '+label);return v;};
 const integer=(n,label,min,max)=>{need(Number.isSafeInteger(n)&&n>=min&&n<=max,'قيمة غير صحيحة: '+label);return n;};
 const taskFields=['title','dueDate','dueTime','channel','priority','responsible','note'];
 function extend(B){
  function ensure(s){if(s.crmVersion===undefined&&s.crm===undefined){s.crmVersion=1;s.crm={nextTask:1,tasks:[],contacts:[]};}need(s.crmVersion===1&&s.crm&&typeof s.crm==='object'&&!Array.isArray(s.crm),'سجل متابعة العملاء مفقود أو غير مدعوم؛ استخدم نسخة كاملة.');return s;}
  function day(v,label,required=false){v=text(v||'',label,10,required);need(!v||B.validDay(v),'تاريخ غير صحيح: '+label);return v;}
  function time(v){v=text(v||'','وقت المتابعة',5);need(!v||/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(v),'وقت المتابعة غير صحيح');return v;}
  function link(s,p,index){const customerId=text(p.customerId,'العميل',100,true);need(index?index.customer.has(customerId):s.customers.some(c=>c.id===customerId),'اختر عميلًا مسجلًا');const linkType=p.linkType||'customer',linkId=text(p.linkId||customerId,'مرجع المتابعة',100,true);need(Object.hasOwn(kinds,linkType),'نوع متابعة غير صحيح');const list={customer:s.customers,repair:s.repairs,invoice:s.invoices,request:s.customerOrders?.orders||[]}[linkType],doc=index?index[linkType].get(linkId):list.find(x=>x.id===linkId);need(doc&&(linkType==='customer'?doc.id===customerId:doc.customerId===customerId),'مرجع المتابعة لا يطابق العميل');return {customerId,linkType,linkId};}
  function scope(role,kind){need(roles.includes(role)&&!(role==='cashier'&&kind==='repair'),'متابعة أجهزة الصيانة غير متاحة لهذه الصلاحية.');}
  function fields(p){const channel=p.channel||'phone',priority=p.priority||'normal';need(Object.hasOwn(channels,channel)&&Object.hasOwn(priorities,priority),'قناة أو أولوية متابعة غير صحيحة');const dueDate=day(p.dueDate,'موعد المتابعة',true),dueTime=time(p.dueTime);return {title:text(p.title,'موضوع المتابعة',160,true),dueDate,dueTime,channel,priority,responsible:text(p.responsible||'','مسؤول المتابعة',120),note:text(p.note||'','تفاصيل المتابعة',1500)};}
  const get=(s,id)=>{const x=s.crm.tasks.find(x=>x.id===id);need(x,'المتابعة غير موجودة أو غير متاحة');return x;};
  const checkVersion=(x,p)=>need(p.taskVersion===x.version,'تغيرت المتابعة في نافذة أخرى. أعد فتحها قبل الحفظ.');
  const view=x=>Object.fromEntries(taskFields.map(k=>[k,x[k]]));
  function event(x,type,note,ctx,contactId=''){need(x.history.length<1000,'وصل سجل المتابعة للحد المدعوم');const h={id:ctx.id(),at:ctx.now,actorId:ctx.actor.id,actorName:ctx.actor.name,actorRole:ctx.actor.role,type,note,status:x.status,fields:view(x),contactId};x.history.push(h);x.version=x.history.length;x.updatedAt=ctx.now;}
  function make(s,values,source,ctx){need(s.crm.tasks.length<20000,'وصل عدد المتابعات للحد المدعوم');const sequence=s.crm.nextTask++,x={...source,...values,id:ctx.id(),sequence,number:'CRM-'+String(sequence).padStart(5,'0'),status:'open',version:0,createdAt:ctx.now,updatedAt:ctx.now,history:[]};event(x,'create','تسجيل متابعة',ctx);s.crm.tasks.push(x);return x;}
  function validate(s){
   B.validate(s);ensure(s);need(Array.isArray(s.crm.tasks)&&s.crm.tasks.length<=20000&&Array.isArray(s.crm.contacts)&&s.crm.contacts.length<=100000,'سجل العملاء غير سليم');integer(s.crm.nextTask,'تسلسل المتابعات',1,1000000000);
   const ids=new Set(),numbers=new Set(),tasks=new Map(),contacts=new Map(),bindings=new Map();let max=0;const index={customer:new Map(s.customers.map(x=>[x.id,x])),repair:new Map(s.repairs.map(x=>[x.id,x])),invoice:new Map(s.invoices.map(x=>[x.id,x])),request:new Map((s.customerOrders?.orders||[]).map(x=>[x.id,x]))};
   const unique=(id,label)=>{text(id,label,100,true);need(!ids.has(id),'معرف متابعة أو تواصل مكرر');ids.add(id);};
   for(const x of s.crm.tasks){
    unique(x.id,'معرف المتابعة');tasks.set(x.id,x);link(s,x,index);integer(x.sequence,'رقم المتابعة',1,999999999);max=Math.max(max,x.sequence);need(x.number==='CRM-'+String(x.sequence).padStart(5,'0')&&!numbers.has(x.number),'رقم متابعة غير صحيح أو مكرر');numbers.add(x.number);fields(x);need(Object.hasOwn(statuses,x.status),'حالة متابعة غير صحيحة');
    need(Array.isArray(x.history)&&x.history.length>0&&x.history.length<=1000&&x.version===x.history.length,'نسخة المتابعة لا تطابق تاريخها');need(B.validStamp(x.createdAt)&&B.validStamp(x.updatedAt),'تاريخ سجل المتابعة غير صحيح');
    let previous='';for(let i=0;i<x.history.length;i++){const h=x.history[i];unique(h.id,'معرف حدث المتابعة');need(B.validStamp(h.at)&&roles.includes(h.actorRole)&&Object.hasOwn(statuses,h.status),'حدث متابعة غير سليم');scope(h.actorRole,x.linkType);text(h.actorId,'منفذ المتابعة',100,true);text(h.actorName,'اسم المنفذ',120,true);text(h.note,'نتيجة المتابعة',1500);need(h.fields&&typeof h.fields==='object','بيانات حدث المتابعة مفقودة');fields(h.fields);text(h.contactId,'مرجع التواصل',100);
     if(i===0)need(h.type==='create'&&h.status==='open'&&!h.contactId,'بداية تاريخ المتابعة غير صحيحة');else if(h.type==='status')need(h.status!==previous&&h.note&&(!terminal(previous)||['admin','accountant'].includes(h.actorRole))&&!h.contactId,'تغيير حالة متابعة غير صحيح');else need(['edit','contact'].includes(h.type)&&h.status===previous&&(h.type!=='edit'||!terminal(previous)),'تاريخ حالة المتابعة غير متسق');
     if(h.type==='contact'){need(h.contactId&&!bindings.has(h.contactId),'ربط التواصل غير صحيح');bindings.set(h.contactId,{task:x.id,event:h});}else need(!h.contactId,'تواصل مرتبط بحدث غير صحيح');previous=h.status;
    }
    const last=x.history[x.history.length-1];need(previous===x.status&&JSON.stringify(view(x))===JSON.stringify(view(last.fields))&&x.createdAt===x.history[0].at&&x.updatedAt===last.at,'المتابعة لا تطابق آخر حدث مسجل');
   }
   need(s.crm.nextTask>max,'تسلسل المتابعات غير آمن');
   for(const c of s.crm.contacts){unique(c.id,'معرف التواصل');contacts.set(c.id,c);link(s,c,index);need(B.validStamp(c.at)&&roles.includes(c.actorRole)&&Object.hasOwn(channels,c.channel)&&Object.hasOwn(outcomes,c.outcome),'سجل تواصل غير صحيح');scope(c.actorRole,c.linkType);text(c.actorId,'منفذ التواصل',100,true);text(c.actorName,'اسم المنفذ',120,true);text(c.note,'نتيجة التواصل',1500,true);text(c.taskId,'المتابعة المرتبطة',100);text(c.nextTaskId,'المتابعة القادمة',100);day(c.nextDate,'المتابعة القادمة');time(c.nextTime);need(!c.nextTime||c.nextDate,'حدد تاريخ المتابعة القادمة');if(c.taskId){const t=tasks.get(c.taskId),b=bindings.get(c.id);need(t&&t.customerId===c.customerId&&t.linkType===c.linkType&&t.linkId===c.linkId&&b?.task===c.taskId&&b.event.at===c.at&&b.event.actorId===c.actorId,'التواصل لا يطابق متابعته');}else need(!bindings.has(c.id),'مرجع التواصل مفقود');if(c.nextTaskId){const t=tasks.get(c.nextTaskId);need(t&&t.customerId===c.customerId&&t.linkType===c.linkType&&t.linkId===c.linkId&&t.history[0].fields.dueDate===c.nextDate,'المتابعة القادمة لا تطابق التواصل');}}
   for(const id of bindings.keys())need(contacts.has(id),'حدث التواصل فقد سجله');return true;
  }
  function allow(role,command,p={}){return commands.includes(command)?roles.includes(role)&&!(role==='cashier'&&p.linkType==='repair'):B.allow(role,command,p);}
  function apply(source,command,p={},now=new Date().toISOString(),newId=uid,actor={id:'local',name:'مراجعة محلية',role:'admin'}){
   if(!commands.includes(command)){const out=B.apply(source,command,p,now,newId,actor);ensure(out.data);validate(out.data);return out;}
   need(allow(actor.role,command,p),'هذه المتابعة غير متاحة لصلاحيتك');need(B.validStamp(now),'وقت المتابعة غير صحيح');text(actor.id,'المستخدم',100,true);text(actor.name,'اسم المستخدم',120,true);const s=ensure(clone(source));validate(s);const ctx={now,id:newId,actor};let result;
   if(command==='crmTaskSave'){
    const values=fields(p);if(p.id){const x=get(s,p.id);scope(actor.role,x.linkType);checkVersion(x,p);need(!terminal(x.status),'أعد فتح المتابعة المغلقة قبل تعديلها');need(taskFields.some(k=>x[k]!==values[k]),'لم تتغير بيانات المتابعة');Object.assign(x,values);event(x,'edit','تعديل بيانات المتابعة',ctx);result=x.id;}
    else{const sourceLink=link(s,p);scope(actor.role,sourceLink.linkType);result=make(s,values,sourceLink,ctx).id;}
   }else if(command==='crmTaskStatus'){
    const x=get(s,p.id);scope(actor.role,x.linkType);checkVersion(x,p);need(Object.hasOwn(statuses,p.status)&&p.status!==x.status,'اختر حالة متابعة مختلفة');need(!terminal(x.status)||['admin','accountant'].includes(actor.role),'إعادة فتح المتابعة للمدير أو المحاسب');const note=text(p.note,'نتيجة تغيير الحالة',1500,true);x.status=p.status;event(x,'status',note,ctx);result=x.id;
   }else{
    need(s.crm.contacts.length<100000,'وصل سجل التواصل للحد المدعوم');const task=p.taskId?get(s,p.taskId):null,sourceLink=task?{customerId:task.customerId,linkType:task.linkType,linkId:task.linkId}:link(s,p);scope(actor.role,sourceLink.linkType);if(task)checkVersion(task,p);
    const channel=p.channel||'phone',outcome=p.outcome||'note';need(Object.hasOwn(channels,channel)&&Object.hasOwn(outcomes,outcome),'نوع تواصل غير صحيح');const nextDate=day(p.nextDate,'المتابعة القادمة'),nextTime=time(p.nextTime);need(!nextTime||nextDate,'حدد تاريخ المتابعة القادمة');const note=text(p.note,'نتيجة التواصل',1500,true),c={...sourceLink,id:newId(),at:now,actorId:actor.id,actorName:actor.name,actorRole:actor.role,channel,outcome,note,taskId:task?.id||'',nextTaskId:'',nextDate,nextTime};
    if(task){if(nextDate){need(!terminal(task.status),'أعد فتح المتابعة قبل تغيير موعدها');task.dueDate=nextDate;task.dueTime=nextTime;}event(task,'contact',note,ctx,c.id);}
    else if(nextDate){const values=fields({title:p.nextTitle||'متابعة بعد التواصل',dueDate:nextDate,dueTime:nextTime,channel,priority:p.priority||'normal',responsible:p.responsible||actor.name,note});c.nextTaskId=make(s,values,sourceLink,ctx).id;}
    s.crm.contacts.push(c);result=c.id;
   }
   validate(s);return {data:s,result};
  }
  function project(source,role){const s=ensure(B.project(source,role));if(role==='cashier'){s.crm.tasks=s.crm.tasks.filter(x=>x.linkType!=='repair');const visible=new Set(s.crm.tasks.map(x=>x.id));s.crm.contacts=s.crm.contacts.filter(x=>x.linkType!=='repair'&&(!x.taskId||visible.has(x.taskId))&&(!x.nextTaskId||visible.has(x.nextTaskId)));}return s;}
  function list(s,{customerId='',linkType='',linkId='',status='open',term='',today=B.accounting.day(new Date().toISOString())}={}){
   if(!s.crm.tasks.length)return [];
   const key=B.searchKey(term),tokens=key.split(/\s+/).filter(Boolean),digits=B.normalize(term).replace(/\D/g,''),phoneQuery=/^[0-9+()\s.-]+$/.test(B.normalize(term)),customers=new Map(s.customers.map(x=>[x.id,x])),refs=new Map([...s.repairs,...s.invoices,...(s.customerOrders?.orders||[])].map(x=>[x.id,x]));
   return s.crm.tasks.filter(x=>{const c=customers.get(x.customerId),r=refs.get(x.linkId),hay=B.searchKey([x.number,x.title,x.responsible,x.dueDate,c?.name,c?.phone,r?.number,r?.device,r?.serial].join(' '));return (!customerId||x.customerId===customerId)&&(!linkType||x.linkType===linkType)&&(!linkId||x.linkId===linkId)&&(status==='all'||status==='today'&&!terminal(x.status)&&x.dueDate===today||status==='overdue'&&!terminal(x.status)&&x.dueDate<today||status==='open'&&!terminal(x.status)||x.status===status)&&(!key||tokens.every(t=>hay.includes(t))||phoneQuery&&digits&&B.normalize(c?.phone||'').replace(/\D/g,'').includes(digits));}).slice().sort((a,b)=>a.dueDate.localeCompare(b.dueDate)||a.dueTime.localeCompare(b.dueTime)||b.sequence-a.sequence);
  }
  return {...B,empty:()=>ensure(B.empty()),migrate:source=>{const s=ensure(B.migrate(source));validate(s);return s;},validate,allow,apply,project,crmApi:{statuses,priorities,channels,outcomes,kinds,commands,terminal,list,get}};
 }
 return {extend};
});
