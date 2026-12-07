(function(root,factory){
  if(typeof module==='object'&&module.exports)module.exports=factory();
  else root.TechDeskAccountAdministration=factory();
})(typeof globalThis!=='undefined'?globalThis:this,function(){
  'use strict';
  const copy=x=>JSON.parse(JSON.stringify(x)),need=(v,m)=>{if(!v)throw Error(m);},MAX=1000000000000;
  const controlled=['ar','ap','inventory','advances','vatIn','vatOut','assetEquipment','assetVehicles','assetBuildings','assetOther','accumDep','staffLoans','deliveredGoods','assetPayable','payrollPayable','payrollTax','payrollInsurance','withholdingReceivable','withholdingPayable','shippingReceivable','shippingPayable'];
  const codeKey=v=>v.normalize('NFKC').replace(/[٠-٩]/g,c=>String(c.charCodeAt(0)-1632)).replace(/[۰-۹]/g,c=>String(c.charCodeAt(0)-1776)).trim().toUpperCase();
  const fields=['id','code','name','parent','type','group','active','system','cashKind','paymentChannel'];
  const definition=a=>Object.fromEntries(fields.map(key=>[key,a[key]??(['group','system'].includes(key)?false:key==='active'?true:'')]));
  const integer=(v,label,min=-MAX)=>{need(Number.isSafeInteger(v)&&v>=min&&v<=MAX,'راجع '+label);return v;};
  const text=(v,label,max=500,required=false)=>{need(typeof v==='string'&&v.trim().length<=max&&(!required||v.trim()),'راجع '+label);return v.trim();};
  function create(M,K){
    const get=(s,id)=>{const a=s.ledger.accounts.find(a=>a.id===id);need(a,'الحساب غير موجود');return a;};
    function ensure(s){
      if(s.ledger.redacted)return s;
      if(!s.ledger.accountAdministration){need(!s.accountAdministrationVersion&&!s.ledger.journals.some(j=>j.sourceType==='accountBalanceAdjustment'||j.sourceType==='accountBalanceAdjustmentReverse'),'سجل إدارة الحسابات مفقود من نسخة حديثة');s.ledger.accountAdministration={version:1,changes:[],adjustments:[]};}
      need(!s.accountAdministrationVersion||s.accountAdministrationVersion===1,'إصدار إدارة الحسابات غير مدعوم');s.accountAdministrationVersion=1;return s;
    }
    const usage=(s,id)=>({posted:s.ledger.journals.some(j=>j.lines.some(l=>l.accountId===id)),children:s.ledger.accounts.some(a=>a.parent===id),linked:s.shipping?.paymentSettings?.instapayAccountId===id||s.shipping?.paymentSettings?.vodafoneAccountId===id||s.ledger.cheques.some(c=>c.accountId===id)||s.ledger.reconciliations.some(r=>r.accountId===id)});
    function save(s,p,ctx){
      const old=p.id?get(s,p.id):null,manager=ctx.actor.role==='admin',before=old?definition(old):null;
      const id=old?.id||ctx.id(),parentId=p.parent??old?.parent??'',parent=parentId?get(s,parentId):null;
      need(!parent||parent.group&&parent.active!==false,'اختر حسابًا تجميعيًا نشطًا');
      const type=parent?.type||p.type||old?.type,group=p.group??old?.group??false,cashKind=p.cashKind??old?.cashKind??'';
      need(['asset','liability','equity','income','expense'].includes(type)&&typeof group==='boolean'&&['','cash','bank','clearing'].includes(cashKind),'تعريف حساب غير صحيح');
      need(!cashKind||type==='asset'&&!group,'حساب النقدية أو البنك يجب أن يكون حساب أصول للترحيل');
      const code=text(p.code??old?.code??'','كود الحساب',50,true),name=text(p.name??old?.name??'','اسم الحساب',160,true);
      need(!s.ledger.accounts.some(a=>a.id!==id&&codeKey(a.code)===codeKey(code)),'كود الحساب مكرر ومستخدم بالفعل');
      let at=parent;const seen=new Set([id]);while(at){need(!seen.has(at.id),'الحساب لا يكون تابعًا لنفسه أو لأحد فروعه');seen.add(at.id);at=at.parent?get(s,at.parent):null;}
      if(old){
        const u=usage(s,id),locked=old.system||u.posted||u.linked||u.children;
        if(locked&&p.type!==undefined)need(p.type===type,'نوع الحساب المختار لا يطابق المجموعة العليا');
        if(locked)need(type===old.type&&group===old.group&&cashKind===old.cashKind,'لا يُغيّر نوع الحساب أو استخدامه لوجود قيود أو ارتباطات؛ عدّل الاسم والكود والتبعية داخل المجموعة نفسها');
        if(old.system&&['assets','liabilities','equity','income','expenses'].includes(id))need(!parentId,'المجموعة الأساسية تبقى في المستوى الرئيسي');
        if(!manager&&old.system)need(code===old.code&&parentId===old.parent&&type===old.type&&group===old.group&&cashKind===old.cashKind,'تعديل تعريف الحساب الأساسي متاح للمدير؛ المحاسب يستطيع تعديل اسمه');
        if(!manager&&u.posted)need(parentId===old.parent,'نقل حساب مرحّل بين المجموعات متاح للمدير');
      }
      const after={id,code,name,parent:parentId,type,group,active:old?.active!==false,system:old?.system||false,cashKind,paymentChannel:old?.paymentChannel||''};
      if(old)Object.assign(old,after);else s.ledger.accounts.push(after);
      if(!before||JSON.stringify(before)!==JSON.stringify(after))s.ledger.accountAdministration.changes.push({id:ctx.id(),accountId:id,at:ctx.now,actorId:ctx.actor.id,actorName:ctx.actor.name,reason:text(typeof p.reason==='string'&&p.reason.trim()?p.reason:'تعديل تعريف الحساب','سبب تعديل الحساب',500,true),before,after:copy(after)});
      return id;
    }
    function plan(s,p){
      need(!s.ledger.redacted,'تصحيح الأرصدة يحتاج بيانات مالية كاملة');
      const account=get(s,p.accountId),counter=get(s,p.counterpartId);
      for(const a of [account,counter])need(a.active!==false&&!a.group&&!controlled.includes(a.id),'الحساب الرقابي يُصحح من مستنده؛ اختر حساب ترحيل عاديًا');
      need(account.id!==counter.id&&!counter.cashKind,'اختر حسابًا مقابلًا مختلفًا وغير نقدي؛ نقل النقدية يتم من شاشة التحويل');
      need(M.validDay(p.date),'تاريخ التصحيح غير صحيح');
      const before=Number(K.balance(s,account.id,p.date)),target=integer(p.targetBalance,'الرصيد المطلوب'),expected=integer(p.expectedBalance,'الرصيد المعروض');
      need(expected===before,'تغير رصيد الحساب؛ حدّث المعاينة وراجع التصحيح');
      const difference=integer(target-before,'فرق الرصيد');need(difference!==0,'الرصيد المطلوب يطابق الرصيد الدفتري');
      need(['operating','investing','financing','opening'].includes(p.flow),'اختر تصنيف أثر التصحيح');
      return {accountId:account.id,counterpartId:counter.id,date:p.date,before,target,difference,flow:p.flow};
    }
    function adjust(s,p,ctx){
      need(ctx.actor.role==='admin','تصحيح رصيد الحساب متاح للمدير فقط');
      const r=plan(s,p);need(r.date<=K.day(ctx.now)&&(!s.ledger.closedThrough||r.date>s.ledger.closedThrough),'تاريخ التصحيح يجب أن يكون في فترة مفتوحة ولا يتجاوز اليوم');
      const matched=s.ledger.reconciliations.filter(x=>x.accountId===r.accountId).sort((a,b)=>a.date.localeCompare(b.date)).at(-1);
      need(!matched||r.date>matched.date,'استخدم تاريخًا بعد آخر مطابقة بنكية للحفاظ على كشف البنك السابق');
      const id=ctx.id(),note=text(p.note,'سبب تصحيح الرصيد',500,true),reference=text(p.reference||'','مرجع التصحيح',120);
      const journalId=K.post(s,'accountBalanceAdjustment',id,'account-balance-adjustment:'+id,r.date,note,[K.line(r.accountId,r.difference),K.line(r.counterpartId,-BigInt(r.difference))],ctx,r.flow);
      s.ledger.accountAdministration.adjustments.push({...r,id,note,reference,journalId,at:ctx.now,actorId:ctx.actor.id,actorName:ctx.actor.name,status:'active'});return id;
    }
    function reverse(s,p,ctx){
      need(ctx.actor.role==='admin','عكس تصحيح الرصيد متاح للمدير فقط');const r=s.ledger.accountAdministration.adjustments.find(r=>r.id===p.id);need(r&&r.status==='active','التصحيح غير موجود أو معكوس');
      const j=s.ledger.journals.find(j=>j.id===r.journalId);need(j&&!j.reversedBy,'قيد التصحيح معكوس');const date=K.day(ctx.now);need(date>=j.date,'تاريخ العكس يسبق التصحيح');
      const matched=s.ledger.reconciliations.filter(x=>x.accountId===r.accountId).sort((a,b)=>a.date.localeCompare(b.date)).at(-1);need(!matched||date>matched.date,'استخدم تاريخًا بعد آخر مطابقة بنكية قبل عكس التصحيح');
      const note=text(p.note,'سبب عكس التصحيح',500,true),reversalId=K.post(s,'accountBalanceAdjustmentReverse',r.id,'account-balance-reverse:'+r.id,date,note,j.lines.map(z=>({...z,debit:z.credit,credit:z.debit})),ctx,j.flow,j.id);
      j.reversedBy=reversalId;r.status='reversed';r.reversalId=reversalId;r.reversedAt=ctx.now;r.reversalReason=note;return r.id;
    }
    function validate(s){
      if(s.ledger.redacted)return true;const x=s.ledger.accountAdministration;
      need(s.accountAdministrationVersion===1&&x?.version===1&&Array.isArray(x.changes)&&x.changes.length<=100000&&Array.isArray(x.adjustments)&&x.adjustments.length<=100000,'سجل إدارة الحسابات غير مكتمل');
      const checkDefinition=(a,id)=>{need(a&&typeof a==='object'&&!Array.isArray(a)&&a.id===id&&Object.keys(a).length===fields.length&&fields.every(k=>Object.hasOwn(a,k)),'نسخة تعريف الحساب غير مكتملة');text(a.code,'كود الحساب المحفوظ',50,true);text(a.name,'اسم الحساب المحفوظ',160,true);need(['asset','liability','equity','income','expense'].includes(a.type)&&typeof a.group==='boolean'&&typeof a.active==='boolean'&&typeof a.system==='boolean'&&['','cash','bank','clearing'].includes(a.cashKind)&&typeof a.parent==='string'&&(!a.parent||s.ledger.accounts.some(x=>x.id===a.parent)),'نسخة تعريف حساب غير صحيحة');need(!a.cashKind||a.type==='asset'&&!a.group,'تعريف الحساب النقدي المحفوظ غير صحيح');text(a.paymentChannel,'قناة الحساب',50);};
      const ids=new Set(),last=new Map();for(const r of x.changes){need(typeof r.id==='string'&&!ids.has(r.id)&&M.validStamp(r.at)&&r.actorId&&r.actorName,'هوية تعديل الحساب غير صحيحة');ids.add(r.id);text(r.id,'معرف التعديل',100,true);text(r.actorId,'منفذ التعديل',100,true);text(r.actorName,'اسم المنفذ',120,true);text(r.reason,'سبب التعديل',500,true);const a=get(s,r.accountId);checkDefinition(r.after,a.id);if(r.before!==null)checkDefinition(r.before,a.id);need(r.after&&r.after.id===a.id,'مرجع تعديل الحساب غير صحيح');if(last.has(a.id))need(JSON.stringify(last.get(a.id))===JSON.stringify(r.before),'تسلسل تعريف الحساب غير متصل');last.set(a.id,r.after);}
      for(const [id,value]of last)need(JSON.stringify(definition(get(s,id)))===JSON.stringify(value),'تعريف الحساب لا يطابق آخر تعديل محفوظ');
      const journals=new Map(s.ledger.journals.map(j=>[j.id,j])),journalIndex=new Map(s.ledger.journals.map((j,i)=>[j.id,i])),records=new Set();
      for(const r of x.adjustments){need(typeof r.id==='string'&&!records.has(r.id)&&M.validStamp(r.at)&&M.validDay(r.date)&&r.date<=K.day(r.at)&&r.actorId&&r.actorName,'سجل تصحيح رصيد غير صحيح');records.add(r.id);text(r.id,'معرف التصحيح',100,true);text(r.actorId,'منفذ التصحيح',100,true);text(r.actorName,'اسم المنفذ',120,true);text(r.note,'سبب التصحيح',500,true);text(r.reference,'مرجع التصحيح',120);get(s,r.accountId);need(!get(s,r.counterpartId).cashKind,'الحساب المقابل للتصحيح غير نقدي');need(!controlled.includes(r.accountId)&&!controlled.includes(r.counterpartId)&&r.accountId!==r.counterpartId,'تصحيح رصيد على حساب رقابي');integer(r.before,'الرصيد السابق');integer(r.target,'الرصيد المطلوب');integer(r.difference,'فرق الرصيد');need(r.difference!==0&&r.target-r.before===r.difference&&['active','reversed'].includes(r.status),'حساب فرق الرصيد غير صحيح');
        const j=journals.get(r.journalId);need(j&&j.sourceType==='accountBalanceAdjustment'&&j.sourceId===r.id&&j.sourceKey==='account-balance-adjustment:'+r.id&&j.date===r.date&&j.flow===r.flow&&['operating','investing','financing','opening'].includes(r.flow)&&j.lines.length===2&&j.memo===r.note&&j.actorId===r.actorId&&j.actorName===r.actorName&&j.createdAt===r.at,'قيد تصحيح الرصيد لا يطابق سجله');
        const prior=s.ledger.journals.slice(0,journalIndex.get(j.id)).filter(v=>v.date<=r.date).flatMap(v=>v.lines.filter(z=>z.accountId===r.accountId)).reduce((n,z)=>n+BigInt(z.debit)-BigInt(z.credit),0n);need(prior===BigInt(r.before),'الرصيد السابق لا يطابق القيود قبل التصحيح');
        need(j.lines[0].accountId===r.accountId&&BigInt(j.lines[0].debit)-BigInt(j.lines[0].credit)===BigInt(r.difference)&&j.lines[1].accountId===r.counterpartId&&BigInt(j.lines[1].debit)-BigInt(j.lines[1].credit)===-BigInt(r.difference),'بنود فرق الرصيد لا تطابق التصحيح');
        if(r.status==='reversed'){const rev=journals.get(r.reversalId);need(rev&&rev.sourceType==='accountBalanceAdjustmentReverse'&&rev.sourceId===r.id&&rev.sourceKey==='account-balance-reverse:'+r.id&&rev.reversalOf===j.id&&rev.memo===r.reversalReason&&rev.createdAt===r.reversedAt&&rev.date===K.day(r.reversedAt)&&rev.date>=j.date&&j.reversedBy===rev.id&&M.validStamp(r.reversedAt),'عكس تصحيح الرصيد غير صحيح');}
        else need(!j.reversedBy,'حالة تصحيح الرصيد لا تطابق القيد');
      }
      for(const j of s.ledger.journals)if(['accountBalanceAdjustment','accountBalanceAdjustmentReverse'].includes(j.sourceType))need(records.has(j.sourceId),'قيد تصحيح دون سجل');return true;
    }
    function signedAmount(v){const raw=M.normalize(v).replace(/−/g,'-'),negative=raw.startsWith('-');return (negative?-1:1)*M.amount(negative?raw.slice(1):raw);}
    return {ensure,save,plan,adjust,reverse,validate,usage,definition,controlled,signedAmount,codeKey};
  }
  return {create};
});
