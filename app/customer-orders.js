(function(root,factory){if(typeof module==='object'&&module.exports)module.exports=factory();else root.TechDeskCustomerOrders=factory();})(typeof globalThis!=='undefined'?globalThis:this,function(){
  'use strict';
  const statuses={new:'طلب جديد',confirmed:'تم التأكيد',awaiting_supply:'بانتظار التوريد',preparing:'قيد التجهيز',ready:'جاهز للتسليم',shipped:'تم الشحن',delivered:'تم التسليم',cancelled:'ملغي'};
  const priorities={normal:'عادية',high:'عالية',urgent:'عاجلة'},sources={store:'داخل الفرع',phone:'الهاتف',whatsapp:'واتساب',online:'أونلاين',other:'أخرى'};
  const commands=['customerOrderSave','customerOrderStatus','customerOrderNote'],roles=['admin','accountant','sales','staff','cashier'];
  const terminal=s=>['delivered','cancelled'].includes(s),clone=x=>JSON.parse(JSON.stringify(x));
  const need=(ok,message)=>{if(!ok)throw Error(message);};
  function text(value,label,max=300,required=false){need(typeof value==='string','بيانات غير صحيحة: '+label);const s=value.trim();need(s.length<=max&&(!required||s.length>0),'راجع '+label);return s;}
  const integer=(value,label,min=0,max=1000000)=>{need(Number.isSafeInteger(value)&&value>=min&&value<=max,'قيمة غير صحيحة: '+label);return value;};
  const uid=()=>globalThis.crypto?.randomUUID?globalThis.crypto.randomUUID():require('node:crypto').randomUUID();
  function extend(B){
    function ensure(s){
      if(s.customerOrdersVersion===undefined&&s.customerOrders===undefined){s.customerOrdersVersion=1;s.customerOrders={nextOrder:1,orders:[]};}
      need(s.customerOrdersVersion===1&&s.customerOrders&&typeof s.customerOrders==='object'&&!Array.isArray(s.customerOrders),'سجل طلبات العملاء مفقود أو غير مدعوم؛ استعد نسخة كاملة.');return s;
    }
    const get=(s,id)=>{const x=s.customerOrders.orders.find(x=>x.id===id);need(x,'طلب العميل غير موجود');return x;};
    function version(x,p){need(p.orderVersion===x.version,'تغيّر الطلب في نافذة أخرى. أعد فتح تفاصيله وراجع آخر تحديث قبل الحفظ.');}
    function date(value,label){const x=text(value||'',label,10);need(!x||B.validDay(x),'تاريخ غير صحيح: '+label);return x;}
    function fields(s,p){
      const customerId=text(p.customerId,'العميل',100,true),customer=s.customers.find(x=>x.id===customerId);need(customer,'اختر عميلًا مسجلًا.');
      const productId=text(p.productId||'','الصنف',100),product=productId?s.products.find(x=>x.id===productId):null;need(!productId||product&&!product.archived,'الصنف المحدد غير متاح؛ اختر صنفًا آخر أو اكتب المطلوب في التفاصيل.');
      const invoiceId=text(p.invoiceId||'','الفاتورة المرتبطة',100),invoice=invoiceId?s.invoices.find(x=>x.id===invoiceId):null;need(!invoiceId||invoice&&invoice.status!=='cancelled'&&invoice.customerId===customerId,'اختر فاتورة نشطة لنفس العميل.');
      const priority=p.priority||'normal',source=p.source||'store';need(Object.hasOwn(priorities,priority)&&Object.hasOwn(sources,source),'حقل حالة الطلب غير صحيح');
      return {customerId,customerName:customer.name,customerPhone:customer.phone,title:text(p.title,'موضوع الطلب',160,true),details:text(p.details||'','تفاصيل المطلوب',3000),productId,productName:product?.name||'',quantity:integer(p.quantity??1,'الكمية',1),priority,source,responsible:text(p.responsible||'','مسؤول المتابعة',120),expectedDate:date(p.expectedDate,'التسليم المطلوب'),nextFollowUp:date(p.nextFollowUp,'المتابعة القادمة'),invoiceId};
    }
    const changedFields=['customerId','customerName','customerPhone','title','details','productId','productName','quantity','priority','source','responsible','expectedDate','nextFollowUp','invoiceId'];
    function event(x,type,note,changes,ctx,fromStatus=x.status){
      need(x.history.length<2000,'وصل سجل متابعة الطلب للحد المدعوم.');x.version++;
      x.history.push({id:ctx.id(),version:x.version,type,at:ctx.now,actorId:ctx.actor.id,actorName:ctx.actor.name,actorRole:ctx.actor.role,status:x.status,fromStatus,note,changes});x.updatedAt=ctx.now;
    }
    function validate(s){
      B.validate(s);ensure(s);const module=s.customerOrders;integer(module.nextOrder,'تسلسل طلبات العملاء',1,1000000000);need(Array.isArray(module.orders)&&module.orders.length<=50000,'قائمة طلبات العملاء غير سليمة');
      const ids=new Set(),numbers=new Set(),events=new Set();let max=0;
      for(const x of module.orders){
        text(x.id,'معرف الطلب',100,true);need(!ids.has(x.id),'طلب عميل مكرر');ids.add(x.id);integer(x.sequence,'رقم الطلب',1,999999999);max=Math.max(max,x.sequence);need(x.number==='REQ-'+String(x.sequence).padStart(5,'0')&&!numbers.has(x.number),'رقم طلب غير صحيح أو مكرر');numbers.add(x.number);
        need(s.customers.some(c=>c.id===x.customerId),'عميل الطلب مفقود');text(x.customerName,'اسم عميل الطلب',120,true);text(x.customerPhone,'هاتف العميل',50);text(x.title,'موضوع الطلب',160,true);text(x.details,'تفاصيل المطلوب',3000);text(x.responsible,'مسؤول المتابعة',120);date(x.expectedDate,'التسليم المطلوب');date(x.nextFollowUp,'المتابعة القادمة');
        need(Object.hasOwn(statuses,x.status)&&Object.hasOwn(priorities,x.priority)&&Object.hasOwn(sources,x.source),'حالة طلب غير صحيحة');integer(x.quantity,'كمية الطلب',1);
        text(x.productId,'الصنف',100);text(x.productName,'اسم الصنف',160);need(!x.productId||s.products.some(p=>p.id===x.productId),'صنف الطلب مفقود');text(x.invoiceId,'الفاتورة المرتبطة',100);need(!x.invoiceId||s.invoices.some(i=>i.id===x.invoiceId&&i.customerId===x.customerId),'الفاتورة المرتبطة بطلب عميل لا تطابق عميله؛ راجع ربط الطلب.');
        need(B.validStamp(x.createdAt)&&B.validStamp(x.updatedAt)&&Array.isArray(x.history)&&x.history.length>0&&x.history.length<=2000,'سجل متابعة الطلب غير سليم');integer(x.version,'نسخة الطلب',1,2000);need(x.version===x.history.length,'نسخة الطلب لا تطابق تاريخه');
        let previous='';for(let i=0;i<x.history.length;i++){const h=x.history[i];text(h.id,'معرف المتابعة',100,true);need(!events.has(h.id),'معرف متابعة مكرر');events.add(h.id);need(h.version===i+1&&B.validStamp(h.at)&&roles.includes(h.actorRole)&&Object.hasOwn(statuses,h.status),'متابعة طلب غير صحيحة');text(h.actorId,'منفذ المتابعة',100,true);text(h.actorName,'اسم المنفذ',120,true);text(h.note,'ملاحظة المتابعة',1500);need(['create','edit','status','note'].includes(h.type),'نوع متابعة غير صحيح');need(h.fromStatus===previous,'تسلسل حالات الطلب غير سليم');if(i===0)need(h.type==='create'&&h.status==='new','بداية سجل الطلب غير سليمة');else if(h.type==='status')need(h.status!==previous&&h.note.length>0&&(!terminal(previous)||['admin','accountant'].includes(h.actorRole)),'تغيير حالة غير سليم');else need(h.status===previous,'الحالة تغيرت دون متابعة حالة');
          need(Array.isArray(h.changes)&&h.changes.length<=changedFields.length,'تفاصيل تعديل الطلب غير سليمة');for(const c of h.changes){need(changedFields.includes(c.field),'حقل تعديل الطلب غير صحيح');text(c.before,'قيمة سابقة',3100);text(c.after,'قيمة جديدة',3100);}previous=h.status;}
        need(previous===x.status&&x.createdAt===x.history[0].at&&x.updatedAt===x.history[x.history.length-1].at,'حالة الطلب لا تطابق سجل متابعته');
      }
      need(module.nextOrder>max,'تسلسل طلبات العملاء غير آمن');return true;
    }
    function allow(role,command,p={}){return commands.includes(command)?roles.includes(role):B.allow(role,command,p);}
    function apply(source,command,p={},now=new Date().toISOString(),newId=uid,actor={id:'local',name:'مراجعة محلية',role:'admin'}){
      if(!commands.includes(command)){const out=B.apply(ensure(clone(source)),command,p,now,newId,actor);validate(out.data);return out;}
      need(allow(actor.role,command,p),'هذه العملية غير متاحة لصلاحيتك');need(B.validStamp(now),'تاريخ المتابعة غير صحيح');text(actor.id,'المستخدم',100,true);text(actor.name,'اسم المستخدم',120,true);
      const s=ensure(clone(source));validate(s);const ctx={now,id:newId,actor};let x;
      if(command==='customerOrderSave'){
        const values=fields(s,p);if(p.id){x=get(s,p.id);version(x,p);need(!terminal(x.status),'أعد فتح الطلب المنتهي أو الملغي قبل تعديل بياناته.');
          const changes=changedFields.filter(k=>String(x[k])!==String(values[k])).map(k=>({field:k,before:String(x[k]),after:String(values[k])}));need(changes.length,'لم تتغير بيانات الطلب.');Object.assign(x,values);event(x,'edit','تعديل بيانات الطلب',changes,ctx);
        }else{const sequence=s.customerOrders.nextOrder++;x={...values,id:newId(),sequence,number:'REQ-'+String(sequence).padStart(5,'0'),status:'new',version:0,createdAt:now,updatedAt:now,history:[]};event(x,'create','تم تسجيل طلب العميل',[],ctx,'');s.customerOrders.orders.push(x);}
      }else{x=get(s,p.id);version(x,p);
        if(command==='customerOrderStatus'){
          const status=p.status;need(Object.hasOwn(statuses,status)&&status!==x.status,'اختر حالة مختلفة وصحيحة.');need(!terminal(x.status)||['admin','accountant'].includes(actor.role),'إعادة فتح الطلب المنتهي أو الملغي للمدير أو المحاسب.');const note=text(p.note,'سبب تغيير الحالة',1500,true),from=x.status;x.status=status;if(p.nextFollowUp!==undefined)x.nextFollowUp=date(p.nextFollowUp,'المتابعة القادمة');event(x,'status',note,[],ctx,from);
        }else{need(!terminal(x.status),'أعد فتح الطلب قبل إضافة متابعة جديدة.');const note=text(p.note,'ملاحظة المتابعة',1500,true);if(p.nextFollowUp!==undefined)x.nextFollowUp=date(p.nextFollowUp,'المتابعة القادمة');event(x,'note',note,[],ctx);}
      }
      validate(s);return {data:s,result:x.id};
    }
    return {...B,allow,empty:()=>ensure(B.empty()),migrate:source=>{const s=ensure(B.migrate(source));validate(s);return s;},validate,apply,project:(s,role)=>ensure(B.project(s,role)),customerOrdersApi:{statuses,priorities,sources,commands,terminal,get}};
  }
  return {extend};
});
