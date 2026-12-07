(function(root,factory){
  'use strict';
  if(typeof module==='object'&&module.exports)module.exports=factory(require('./model.js'));
  else root.TechDeskMovementChart=factory(root.TechDeskModel);
})(typeof globalThis!=='undefined'?globalThis:this,function(M){
  'use strict';
  const A=M.accounting,DAY=86400000;
  const definitions=Object.freeze([
    Object.freeze({key:'sales',label:'المبيعات',scope:'حركة الفترة',kind:'flow',color:'#168465'}),
    Object.freeze({key:'purchases',label:'المشتريات',scope:'حركة الفترة',kind:'flow',color:'#dc8b26'}),
    Object.freeze({key:'receivables',label:'مدين العملاء · لنا',scope:'رصيد نهاية اليوم',kind:'balance',color:'#8661c1'}),
    Object.freeze({key:'payables',label:'دائن الموردين · علينا',scope:'رصيد نهاية اليوم',kind:'balance',color:'#347cca'})
  ]);
  const need=(ok,message)=>{if(!ok)throw Error(message);};
  const number=value=>{const n=Number(value);need(Number.isSafeInteger(n),'إجمالي الرسم يتجاوز دقة العرض المتاحة.');return n;};
  const esc=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  function series(role){need(M.access.canView(role,'dashboard'),'هذا الرسم غير متاح لصلاحيتك.');return definitions.filter(d=>M.financial(role)||d.key==='sales');}
  function range(today,days){
    need(M.validDay(today)&&[7,30,90].includes(days),'فترة الرسم غير صحيحة.');
    return {from:new Date(Date.parse(today+'T12:00:00Z')-(days-1)*DAY).toISOString().slice(0,10),to:today};
  }
  function build(state,role,from,to){
    const allowed=series(role),financial=M.financial(role);
    need(M.validDay(from)&&M.validDay(to)&&from<=to,'راجع تاريخ الرسم.');
    const count=(Date.parse(to+'T12:00:00Z')-Date.parse(from+'T12:00:00Z'))/DAY+1;
    need(count<=90,'اختر فترة لا تتجاوز ٩٠ يومًا للرسم.');
    if(financial)need(state.ledger&&!state.ledger.redacted&&Array.isArray(state.ledger.journals),'بيانات الدفتر المالي غير متاحة.');
    const buckets=new Map(),days=[];
    for(let i=0;i<count;i++){const date=new Date(Date.parse(from+'T12:00:00Z')+i*DAY).toISOString().slice(0,10);days.push(date);buckets.set(date,Object.fromEntries(allowed.map(d=>[d.key,0n])));}
    const add=(date,key,value)=>{const bucket=buckets.get(date);if(bucket)bucket[key]+=BigInt(value);};
    const originals=new Map();for(const edit of state.ledger?.invoiceAmendments||[])if(!originals.has(edit.invoiceId))originals.set(edit.invoiceId,edit.before);
    for(const doc of state.invoices){
      const original=originals.get(doc.id)||doc;
      add(A.day(doc.createdAt),'sales',BigInt(original.subtotal)-BigInt(original.discount));
      if(doc.status==='cancelled')add(A.day(doc.voidAt),'sales',-BigInt(doc.subtotal)+BigInt(doc.discount));
    }
    for(const edit of state.ledger?.invoiceAmendments||[])add(A.day(edit.at),'sales',BigInt(edit.after.subtotal)-BigInt(edit.after.discount)-BigInt(edit.before.subtotal)+BigInt(edit.before.discount));
    for(const credit of state.ledger?.returns||[])if(credit.type==='sale')add(credit.date,'sales',-BigInt(credit.net));
    let receivables=0n,payables=0n;
    if(financial){
      const purchaseIds=new Set();
      for(const doc of state.ledger.purchases){purchaseIds.add(doc.id);add(doc.date,'purchases',BigInt(doc.subtotal)-BigInt(doc.discount));}
      for(const credit of state.ledger.returns)if(credit.type==='purchase')add(credit.date,'purchases',-BigInt(credit.net));
      // Standalone purchase entries have stock movements but no supplier invoice.
      // Invoice-generated movements must not duplicate their purchase document.
      for(const movement of state.movements)if(movement.kind==='purchase'&&!purchaseIds.has(movement.refId))add(A.day(movement.at),'purchases',BigInt(movement.delta)*BigInt(movement.unitCost));
      for(const journal of state.ledger.journals){
        if(journal.date>to)continue;
        let ar=0n,ap=0n;
        for(const line of journal.lines){if(line.accountId==='ar')ar+=BigInt(line.debit)-BigInt(line.credit);if(line.accountId==='ap')ap+=BigInt(line.credit)-BigInt(line.debit);}
        if(journal.date<from){receivables+=ar;payables+=ap;}else{add(journal.date,'receivables',ar);add(journal.date,'payables',ap);}
      }
    }
    const opening=financial?{receivables:number(receivables),payables:number(payables)}:{};
    const totals=Object.fromEntries(allowed.filter(d=>d.kind==='flow').map(d=>[d.key,0n]));
    const rows=days.map(date=>{
      const bucket=buckets.get(date),row={date};
      for(const d of allowed){if(d.kind==='flow'){totals[d.key]+=bucket[d.key];row[d.key]=number(bucket[d.key]);}}
      if(financial){receivables+=bucket.receivables;payables+=bucket.payables;row.receivables=number(receivables);row.payables=number(payables);}
      return Object.freeze(row);
    });
    const summary=Object.fromEntries(allowed.map(d=>[d.key,d.kind==='flow'?number(totals[d.key]):rows.at(-1)[d.key]]));
    return Object.freeze({from,to,financial,series:Object.freeze(allowed),opening:Object.freeze(opening),summary:Object.freeze(summary),rows:Object.freeze(rows)});
  }
  function decimal(cents){
    const n=BigInt(cents),v=n<0n?-n:n;
    return (n<0n?'-':'')+(v/100n).toString()+'.'+(v%100n).toString().padStart(2,'0');
  }
  function selected(snapshot,keys){
    need(Array.isArray(keys)&&keys.length&&new Set(keys).size===keys.length&&keys.every(key=>snapshot.series.some(d=>d.key===key)),'اختر مؤشرًا متاحًا واحدًا على الأقل.');
    return snapshot.series.filter(d=>keys.includes(d.key));
  }
  function csv(snapshot,keys){
    need(snapshot.financial,'تصدير الرسم للمحاسب أو المدير.');const defs=selected(snapshot,keys);
    return M.csv([
      ['حركة المبيعات والمشتريات والمديونيات'],['من',snapshot.from,'إلى',snapshot.to],
      ['المبيعات والمشتريات قبل الضريبة بعد الخصم والمرتجعات؛ المدين والدائن رصيد نهاية اليوم. جميع المبالغ بالجنيه المصري.'],
      ['التاريخ',...defs.map(d=>d.label+' · '+d.scope)],
      ...snapshot.rows.map(row=>[row.date,...defs.map(d=>decimal(row[d.key]))]),
      ['إجمالي الحركة / الرصيد الختامي',...defs.map(d=>decimal(snapshot.summary[d.key]))]
    ]);
  }
  function plot(snapshot,keys,mode='mixed',date=snapshot.to){
    need(['mixed','line','bar'].includes(mode),'نوع الرسم غير صحيح.');
    const defs=selected(snapshot,keys),rows=snapshot.rows,active=rows.findIndex(r=>r.date===date);
    need(active>=0,'اليوم خارج فترة الرسم.');
    const values=rows.flatMap(r=>defs.map(d=>r[d.key])),lo=Math.min(0,...values),hi=Math.max(0,...values),span=Math.max(100,hi-lo);
    const left=92,right=978,top=25,bottom=285,width=right-left,step=width/rows.length;
    const x=i=>left+step*(i+.5),y=value=>bottom-(value-lo)/span*(bottom-top),zero=y(0),fmt=new Intl.NumberFormat('ar-EG',{maximumFractionDigits:2});
    const output=['<svg id="movement-svg" viewBox="0 0 1000 335" role="group" aria-label="حركة المبيعات والمشتريات والمديونيات" xmlns="http://www.w3.org/2000/svg">'];
    for(let i=0;i<=4;i++){const value=lo+span*i/4,yy=y(value);output.push('<line x1="'+left+'" x2="'+right+'" y1="'+yy+'" y2="'+yy+'" class="movement-grid"/><text x="'+(left-14)+'" y="'+(yy+5)+'" text-anchor="end" class="movement-axis" direction="ltr">'+esc(fmt.format(value/100))+'</text>');}
    output.push('<text x="'+(left-14)+'" y="14" text-anchor="end" class="movement-axis">ج.م</text><line x1="'+left+'" x2="'+right+'" y1="'+zero+'" y2="'+zero+'" class="movement-zero"/>');
    const bars=defs.filter(d=>mode==='bar'||mode==='mixed'&&d.kind==='flow'),lines=defs.filter(d=>mode==='line'||mode==='mixed'&&d.kind==='balance');
    const barWidth=Math.max(.8,step*.78/Math.max(1,bars.length));
    for(const d of bars)for(let i=0;i<rows.length;i++){const value=rows[i][d.key];if(!value)continue;output.push('<rect data-series="'+d.key+'" x="'+(x(i)-bars.length*barWidth/2+bars.indexOf(d)*barWidth)+'" y="'+Math.min(zero,y(value))+'" width="'+Math.max(.6,barWidth-.5)+'" height="'+Math.max(.7,Math.abs(y(value)-zero))+'" rx="1" fill="'+d.color+'" opacity=".86"><title>'+esc(rows[i].date+' · '+d.label+' · '+decimal(value)+' ج.م')+'</title></rect>');}
    for(const d of lines)output.push('<path data-series="'+d.key+'" d="'+rows.map((r,i)=>(i?'L':'M')+x(i)+','+y(r[d.key])).join(' ')+'" fill="none" stroke="'+d.color+'" stroke-width="3"'+(d.kind==='balance'?' stroke-dasharray="8 4"':'')+' vector-effect="non-scaling-stroke"/>');
    output.push('<line x1="'+x(active)+'" x2="'+x(active)+'" y1="'+top+'" y2="'+bottom+'" class="movement-focus-line"/>');
    for(const d of defs)output.push('<circle cx="'+x(active)+'" cy="'+y(rows[active][d.key])+'" r="4.5" fill="'+d.color+'" stroke="#fff" stroke-width="2"/>');
    const interval=Math.max(1,Math.ceil(rows.length/7));
    for(let i=0;i<rows.length;i++){
      if(i%interval===0||i===rows.length-1)output.push('<text x="'+x(i)+'" y="314" text-anchor="middle" class="movement-axis" direction="ltr">'+esc(rows[i].date.slice(5))+'</text>');
      output.push('<rect class="movement-hit" data-action="mc-day" data-id="'+rows[i].date+'" x="'+(left+i*step)+'" y="'+top+'" width="'+step+'" height="'+(bottom-top)+'" fill="transparent" tabindex="'+(i===active?'0':'-1')+'" role="button" aria-label="'+esc(rows[i].date+' · '+defs.map(d=>d.label+' '+decimal(rows[i][d.key])+' جنيه').join(' · '))+'"><title>'+esc(rows[i].date+' · '+defs.map(d=>d.label+' '+decimal(rows[i][d.key])+' ج.م').join(' · '))+'</title></rect>');
    }
    output.push('</svg>');return output.join('');
  }
  return {series,range,build,decimal,selected,csv,plot};
});
