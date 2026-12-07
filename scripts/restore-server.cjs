'use strict';
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto'),zlib=require('node:zlib');
const {Store}=require('../server/store.cjs'),{AuthStore,need}=require('../server/auth.cjs'),M=require('../app/model.js');
function restoreServer(file,target){
  target=path.resolve(target);need(!fs.existsSync(target),'اختر مجلدًا جديدًا غير موجود؛ لا تستبدل قاعدة تعمل بهذا الأمر.');
  need(fs.statSync(file).size<=100*1024*1024,'ملف النسخة أكبر من الحد المدعوم');
  const source=JSON.parse(zlib.gunzipSync(fs.readFileSync(file),{maxOutputLength:100*1024*1024}));
  need(source.format==='ftc-online-server-backup'&&Number.isSafeInteger(source.revision)&&source.revision>=0,'نسخة الخادم غير صحيحة');
  const data=M.migrate(source.data);M.validate(data);need(Buffer.byteLength(JSON.stringify(data))<=20*1024*1024,'بيانات الشركة أكبر من الحد المدعوم');
  const temp=target+'.restore-'+crypto.randomUUID();let store;
  try{
    store=new Store(temp);store.writeAuth(source.auth);const auth=new AuthStore(temp,store);need(!auth.setupRequired,'النسخة لا تحتوي على مدير');
    need(Array.isArray(source.favorites)&&source.favorites.length<=200&&Array.isArray(source.receipts)&&source.receipts.length<=500000,'سجل الخادم غير صحيح');
    store.transaction(()=>{
      store.db.prepare('UPDATE company SET revision=?,data=? WHERE id=1').run(source.revision,JSON.stringify(data));
      const users=new Set();for(const row of source.favorites){need(row&&typeof row.user_id==='string'&&auth.data.users.some(u=>u.id===row.user_id)&&!users.has(row.user_id),'مفضلة مستخدم غير صحيحة');users.add(row.user_id);store.favorites({id:row.user_id},JSON.parse(row.data));}
      const insert=store.db.prepare('INSERT INTO receipts VALUES(?,?,?,?,?)');
      for(const row of source.receipts){need(row&&typeof row.id==='string'&&/^[a-f0-9-]{36}$/i.test(row.id)&&typeof row.user_id==='string'&&row.user_id.length>0&&row.user_id.length<=100&&/^[a-f0-9]{64}$/.test(row.signature)&&typeof row.result==='string'&&row.result.length<=100&&Number.isSafeInteger(row.revision)&&row.revision>0&&row.revision<=source.revision,'إيصال عملية غير صحيح');insert.run(row.id,row.user_id,row.signature,row.result,row.revision);}
    });
    const allowed=new Set(['dev-eta-key.bin','dev-eta-credentials.bin','government-log.json','government-audit.jsonl']);
    need(!source.privateFiles||typeof source.privateFiles==='object'&&!Array.isArray(source.privateFiles),'ملفات خاصة غير صحيحة');
    for(const [name,value]of Object.entries(source.privateFiles||{})){
      need(allowed.has(name)&&typeof value==='string','ملف غير مسموح في نسخة الخادم');const bytes=Buffer.from(value,'base64');need(bytes.toString('base64')===value&&bytes.length<=20*1024*1024,'محتوى ملف الخادم غير صحيح');
      if(name==='dev-eta-key.bin')need(bytes.length===32,'مفتاح الربط غير صحيح');
      if(name==='government-log.json')need(Array.isArray(JSON.parse(bytes.toString('utf8'))),'سجل ضريبي غير صحيح');
      fs.writeFileSync(path.join(temp,name),bytes,{mode:0o600,flag:'wx'});
    }
    need(!source.privateFiles?.['dev-eta-credentials.bin']||source.privateFiles?.['dev-eta-key.bin'],'مفتاح بيانات الربط مفقود من النسخة');
    store.close();store=null;fs.renameSync(temp,target);return {revision:source.revision,products:data.products.length,invoices:data.invoices.length};
  }finally{if(store)store.close();fs.rmSync(temp,{recursive:true,force:true});}
}
if(require.main===module){const args=process.argv.slice(2);if(args.length!==2){console.error('Usage: node scripts/restore-server.cjs /private/backup.json.gz /new/private/data-folder');process.exitCode=1;}else try{console.log('Restored to a new folder:',restoreServer(args[0],args[1]));}catch(error){console.error(error.message);process.exitCode=1;}}
module.exports={restoreServer};
