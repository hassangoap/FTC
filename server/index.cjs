'use strict';
const http=require('node:http'),fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto');
const M=require('../app/model.js'),{AuthStore,need,publicUser,ApiError}=require('./auth.cjs'),{Store,VERSION}=require('./store.cjs');
const MAX=20*1024*1024;
function createApp(config={}){
  const production=config.production??process.env.NODE_ENV==='production';
  const folder=path.resolve(config.dataDir||process.env.FTC_DATA_DIR||path.join(__dirname,'../data'));
  const setupKey=config.setupKey??process.env.FTC_SETUP_KEY??'';
  let origin=config.origin||process.env.PUBLIC_ORIGIN||'';
  need(!production||origin&&new URL(origin).protocol==='https:','اضبط PUBLIC_ORIGIN على رابط HTTPS قبل التشغيل العام');
  if(origin){const parsed=new URL(origin);need(parsed.origin===origin&&['http:','https:'].includes(parsed.protocol),'PUBLIC_ORIGIN يجب أن يكون أصل الرابط فقط دون مسار أو شرطة أخيرة');}
  const store=new Store(folder),auth=new AuthStore(folder,store),root=path.resolve(__dirname,'../app');
  if(auth.setupRequired&&setupKey.length<24){store.close();need(false,'اضبط FTC_SETUP_KEY عشوائيًا بطول ٢٤ خانة على الأقل لتأمين إنشاء المدير');}
  const assets=new Map(fs.readdirSync(root).filter(n=>/\.(js|css|html|svg|png|webmanifest)$/.test(n)).map(n=>[n,fs.readFileSync(path.join(root,n))]));
  const mime={js:'application/javascript',css:'text/css',html:'text/html',svg:'image/svg+xml',png:'image/png',webmanifest:'application/manifest+json'};
  const envelope=(user,current=store.current(),result='')=>({revision:current.revision,data:M.project(current.data,user.role),result,attachedInvoice:null});
  let governmentBusy=false,backupError='';
  const manager=user=>need(user.role==='admin','هذه العملية متاحة للمدير فقط',403);
  function audit(data,user,type,reference=''){data.audit.push({id:crypto.randomUUID(),userId:user.id,userName:user.name,type,reference:String(reference).slice(0,100),at:new Date().toISOString()});data.audit=data.audit.slice(-5000);}
  function reply(res,status,value,type='application/json',embedded=false,extra={}){
    const headers={'Content-Type':type+(type.startsWith('image/')?'':';charset=utf-8'),'Cache-Control':'no-store','X-Content-Type-Options':'nosniff','X-Frame-Options':embedded?'SAMEORIGIN':'DENY','Referrer-Policy':'no-referrer','Content-Security-Policy':"default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; connect-src 'self'; object-src 'none'; base-uri 'none'; frame-src 'self'; frame-ancestors "+(embedded?"'self'":"'none'")+"; form-action 'none'; worker-src 'self'",'Permissions-Policy':'camera=(), microphone=(), geolocation=()'};
    if(production)headers['Strict-Transport-Security']='max-age=31536000';
    res.writeHead(status,{...headers,...extra});res.end(status===304?'':type==='application/json'?JSON.stringify(value):value);
  }
  const ip=req=>config.trustProxy||process.env.TRUST_PROXY==='true'?String(req.headers['x-forwarded-for']||req.socket.remoteAddress).split(',').at(-1).trim():req.socket.remoteAddress;
  async function body(req){
    const parts=[];let size=0;for await(const chunk of req){size+=chunk.length;need(size<=MAX,'حجم الملف أكبر من ٢٠ ميجابايت',413);parts.push(chunk);}
    need(!size||String(req.headers['content-type']).split(';')[0]==='application/json','أرسل بيانات JSON',415);
    let value;try{value=size?JSON.parse(Buffer.concat(parts).toString('utf8')):{};}catch{throw new ApiError(400,'صيغة JSON غير صحيحة');}
    need(value&&typeof value==='object'&&!Array.isArray(value),'الطلب غير صحيح');return value;
  }
  function validateRestore(data,current){
    need(data&&typeof data==='object','ملف النسخة الاحتياطية غير صحيح');
    for(const [count,version,label] of [
      [(current.crm?.tasks?.length||0)+(current.crm?.contacts?.length||0),'crmVersion','متابعات العملاء'],
      [(current.erp?.plans?.length||0)+(current.erp?.requestLinks?.length||0)+(current.erp?.procurements?.length||0),'erpVersion','ربط ERP'],
      [current.customerOrders?.orders.length||0,'customerOrdersVersion','طلبات العملاء']
    ])need(!count||data[version]===1,'النسخة المختارة لا تتضمن '+label+' الحالية. استخدم نسخة احتياطية كاملة.');
    return M.migrate(data);
  }
  const server=http.createServer(async(req,res)=>{
    try{
      need(origin&&req.headers.host===new URL(origin).host,'عنوان الخادم غير صحيح',403);
      const route=new URL(req.url,origin).pathname;
      if(route==='/healthz'){need(req.method==='GET','طريقة غير متاحة',405);return reply(res,200,{ok:true,version:VERSION});}
      if(route.startsWith('/api/')){
        need(['GET','POST'].includes(req.method),'طريقة غير متاحة',405);
        need(req.headers['x-techdesk-token']===store.csrf&&(!req.headers.origin||req.headers.origin===origin)&&!['cross-site','same-site'].includes(req.headers['sec-fetch-site']),'طلب من مصدر غير موثوق',403);
        const p=req.method==='POST'?await body(req):{},session=req.headers['x-techdesk-session'];
        const method=expected=>need(req.method===expected,'طريقة غير متاحة',405);
        if(route==='/api/ping'){method('POST');return reply(res,200,{ok:true,online:true});}
        if(route==='/api/auth/status'){
          method('GET');let user=null;try{if(session)user=auth.user(session,true,false);}catch(e){if(e.status!==401)throw e;}
          return reply(res,200,{setupRequired:auth.setupRequired,user:user?publicUser(user):null,version:VERSION,online:true});
        }
        if(route==='/api/auth/setup'){
          method('POST');need(auth.setupRequired,'تم إنشاء حساب المدير بالفعل',409);store.rate('setup:'+ip(req),5);
          const input=typeof p.setupKey==='string'?p.setupKey:'';
          const actual=crypto.createHash('sha256').update(input).digest(),expected=crypto.createHash('sha256').update(setupKey).digest();
          need(setupKey.length>=24&&crypto.timingSafeEqual(actual,expected),'مفتاح تهيئة المدير غير صحيح. تحصل عليه من مسؤول الاستضافة.',403);
          const result=auth.setup(p);tryDaily();return reply(res,200,result);
        }
        if(route==='/api/auth/login'){
          method('POST');store.rate('login-ip:'+ip(req),60);store.rate('login-user:'+String(p.username||'').trim().toLowerCase().slice(0,80),5);
          const result=auth.login(p);store.clearRate('login-user:'+String(p.username||'').trim().toLowerCase().slice(0,80));return reply(res,200,result);
        }
        if(route==='/api/auth/password'){method('POST');store.rate('password:'+String(session).slice(0,70),10);return reply(res,200,auth.change(session,p));}
        if(route==='/api/auth/logout'){method('POST');auth.logout(session);return reply(res,200,{ok:true});}
        if(route==='/api/changes'||route==='/api/window-state'){
          method('GET');const user=auth.user(session,false,false);return reply(res,200,route==='/api/changes'?{revision:store.revision(),user:publicUser(user)}:envelope(user));
        }
        const user=auth.user(session);
        if(route==='/api/auth/touch'){method('POST');return reply(res,200,{ok:true});}
        if(route==='/api/state'){method('GET');return reply(res,200,envelope(user));}
        if(route==='/api/workspace-favorites')return reply(res,200,{favorites:store.favorites(user,req.method==='POST'?p.favorites:undefined)});
        if(route==='/api/users'){manager(user);return reply(res,200,{users:req.method==='GET'?auth.list():auth.manage(user,p)});}
        if(route==='/api/audit'){method('GET');manager(user);return reply(res,200,{audit:[...store.current().data.audit,...auth.data.audit].sort((a,b)=>b.at.localeCompare(a.at)).slice(0,5000)});}
        if(route==='/api/health'){
          method('GET');manager(user);const current=store.current(),checks=[];
          const check=(label,fn,note)=>{try{fn();checks.push({label,ok:true,note});}catch(e){checks.push({label,ok:false,note:e.message});}};
          check('قاعدة البيانات',()=>need(store.db.prepare('PRAGMA quick_check').get().quick_check==='ok','تحتاج قاعدة البيانات إلى فحص'),'قاعدة مشتركة محفوظة على قرص الخادم.');
          check('الأرصدة والروابط المحاسبية',()=>M.validate(current.data),'الفواتير والمخزون والقيود مترابطة.');
          check('النسخ اليومية',()=>need(!backupError,backupError),'لقطة يومية بتوقيت القاهرة على قرص الخادم، مع الاحتفاظ بآخر ٣٠ لقطة. نزّل نسخة خارج الخادم بانتظام.');
          return reply(res,200,{version:VERSION,checkedAt:new Date().toISOString(),ok:checks.every(c=>c.ok),checks,backupCount:store.backups().length});
        }
        if(route==='/api/backups'){method('GET');manager(user);return reply(res,200,{backups:store.backups()});}
        if(route.startsWith('/api/backups/')){method('GET');manager(user);return reply(res,200,store.backup(route.slice('/api/backups/'.length)));}
        if(route==='/api/catalog'){manager(user);throw new ApiError(410,'قوائم البضاعة القديمة تأتي مع استيراد نسختك الاحتياطية؛ أضف الأصناف أو استوردها من شاشة المخزون.');}
        if(route==='/api/open-data'){method('POST');manager(user);return reply(res,200,{online:true,backups:store.backups()});}
        if(route==='/api/exit'){method('POST');auth.logout(session);return reply(res,200,{ok:true});}
        if(route.startsWith('/api/government/')){
          const action=route.slice('/api/government/'.length);method(action==='status'?'GET':'POST');
          need(!governmentBusy,'يوجد طلب ضريبي قيد التنفيذ. انتظر ثم أعد المحاولة.',409);
          governmentBusy=true;try{return reply(res,200,await require('./government.cjs').handle(action,p,store.current().data,folder,user));}finally{governmentBusy=false;}
        }
        if(route==='/api/command'||route==='/api/restore'){
          method('POST');need(!governmentBusy,'انتظر اكتمال الطلب الضريبي قبل تعديل البيانات.',409);
          const restore=route==='/api/restore';if(restore)manager(user);else need(M.allow(user.role,p.command,p.payload),'هذه العملية غير متاحة لصلاحيتك',403);
          need(restore||!['catalogImport','supplierInvoiceImport'].includes(p.command),'الفاتورة وقائمة البضاعة السابقة تنتقلان ضمن النسخة الاحتياطية ولا تعاد إضافتهما.',410);
          const current=store.commit(user,restore?'restore':'command',p,data=>{
            let command=p.command,payload=p.payload||{};
            if(command==='approvalDecision'&&payload.decision==='approve'){const request=data.enterprise.approvalRequests.find(r=>r.id===payload.id);if(request){command=request.command;payload=request.payload;}}
            if(!restore&&['invoice','voidInvoice'].includes(command)&&payload.id)require('./eta.cjs').assertInvoiceChange(folder,data.invoices.find(i=>i.id===payload.id));
            if(restore&&fs.existsSync(path.join(folder,'government-log.json'))){const records=JSON.parse(fs.readFileSync(path.join(folder,'government-log.json'),'utf8'));need(!records.length,'استعادة بيانات شركة مرتبطة بإرسالات ضريبية تتطلب مراجعة مسؤول الاستضافة لمنع اختلاف المستندات الرسمية.');}
            let next;try{next=restore?{data:validateRestore(p.data,data),result:''}:M.apply(data,p.command,p.payload,undefined,undefined,user);}catch(error){if(!error.status)error.status=400;throw error;}
            audit(next.data,user,restore?'restore':p.command,next.result||p.payload?.id||'');return next;
          });
          return reply(res,200,envelope(user,current,current.result));
        }
        throw new ApiError(404,'مسار غير متاح');
      }
      need(req.method==='GET'||req.method==='HEAD','طريقة غير متاحة',405);
      const name=route==='/'?'index.html':route.slice(1);need(!name.includes('/')&&assets.has(name),'الصفحة غير موجودة',404);
      const ext=name.split('.').at(-1);let value=assets.get(name);
      if(ext==='html')value=value.toString('utf8').replace('__APP_TOKEN__',store.csrf);
      const headers={};if(ext!=='html'&&name!=='sw.js'){headers.ETag='"'+crypto.createHash('sha256').update(value).digest('hex')+'"';headers['Cache-Control']='public,max-age=0,must-revalidate';}
      reply(res,headers.ETag&&req.headers['if-none-match']===headers.ETag?304:200,req.method==='HEAD'?'':value,mime[ext],name==='panel.html',headers);
    }catch(e){if(res.headersSent){res.destroy();return;}if(!e.status&&!(e instanceof SyntaxError))console.error('FTC request failed:',e.message);reply(res,e.status||400,{error:e.status||e instanceof SyntaxError?e.message:'تعذر تنفيذ العملية. لم تُحفظ تغييرات غير مكتملة. راجع السجل لدى مسؤول الاستضافة.'});}
  });
  server.requestTimeout=30000;server.headersTimeout=15000;server.keepAliveTimeout=5000;
  function tryDaily(){try{store.dailyBackup();backupError='';}catch(e){backupError='تعذر حفظ اللقطة اليومية؛ راجع مساحة قرص الخادم وصلاحياته.';console.error(backupError,e.message);}}
  tryDaily();const timer=setInterval(tryDaily,60000);timer.unref();
  let depreciationError='';
  function depreciate(){
    if(governmentBusy)return;
    try{
      const current=store.current(),actor={id:'online-periodic-assets',name:'جدولة إهلاك الأصول',role:'admin'},out=M.apply(current.data,'scheduledDepreciation',{},undefined,undefined,actor);
      if(out.result)store.commit(actor,'command',{revision:current.revision,command:'scheduledDepreciation',requestId:crypto.randomUUID()},()=>{audit(out.data,actor,'scheduledDepreciation',out.result);return out;});depreciationError='';
    }catch(e){depreciationError=e.message;console.error('Scheduled depreciation:',depreciationError);}
  }
  const scheduled=setInterval(depreciate,3600000);scheduled.unref();
  server.on('close',()=>{clearInterval(timer);clearInterval(scheduled);store.close();});
  return {server,store,auth,setOrigin:value=>{origin=value;},startScheduled:depreciate};
}
if(require.main===module){
  const app=createApp(),port=Number(process.env.PORT||3000),host=process.env.HOST||'0.0.0.0';
  app.server.listen(port,host,()=>{if(!process.env.PUBLIC_ORIGIN)app.setOrigin('http://localhost:'+app.server.address().port);app.startScheduled();console.log('FTC Online listening on port '+app.server.address().port);});
  for(const signal of ['SIGINT','SIGTERM'])process.on(signal,()=>app.server.close(()=>process.exit(0)));
}
module.exports={createApp};
