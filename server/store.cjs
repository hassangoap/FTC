'use strict';
const {DatabaseSync}=require('node:sqlite');
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto'),zlib=require('node:zlib');
const M=require('../app/model.js');
const {need}=require('./auth.cjs');
const VERSION='5.25.0-online';
class Store {
  constructor(folder){
    fs.mkdirSync(folder,{recursive:true,mode:0o700});this.folder=folder;
    this.db=new DatabaseSync(path.join(folder,'ftc.sqlite'));this.db.exec(`
      PRAGMA journal_mode=WAL; PRAGMA synchronous=FULL; PRAGMA busy_timeout=5000; PRAGMA foreign_keys=ON;
      CREATE TABLE IF NOT EXISTS company (id INTEGER PRIMARY KEY CHECK(id=1),revision INTEGER NOT NULL,data TEXT NOT NULL);
      CREATE TABLE IF NOT EXISTS auth (id INTEGER PRIMARY KEY CHECK(id=1),data TEXT NOT NULL);
      CREATE TABLE IF NOT EXISTS receipts (id TEXT PRIMARY KEY,user_id TEXT NOT NULL,signature TEXT NOT NULL,result TEXT NOT NULL,revision INTEGER NOT NULL);
      CREATE TABLE IF NOT EXISTS snapshots (id TEXT PRIMARY KEY,revision INTEGER NOT NULL,data TEXT NOT NULL,created_at TEXT NOT NULL,reason TEXT NOT NULL);
      CREATE TABLE IF NOT EXISTS favorites (user_id TEXT PRIMARY KEY,data TEXT NOT NULL);
      CREATE TABLE IF NOT EXISTS rate_limits (id TEXT PRIMARY KEY,count INTEGER NOT NULL,until INTEGER NOT NULL);
      CREATE TABLE IF NOT EXISTS settings (id TEXT PRIMARY KEY,value TEXT NOT NULL);
    `);
    fs.chmodSync(path.join(folder,'ftc.sqlite'),0o600);
    this.db.prepare('INSERT OR IGNORE INTO company VALUES(1,0,?)').run(JSON.stringify(M.empty()));
    this.db.prepare('INSERT OR IGNORE INTO settings VALUES(?,?)').run('csrf',crypto.randomBytes(32).toString('base64url'));
    this.csrf=this.db.prepare('SELECT value FROM settings WHERE id=?').get('csrf').value;
    const current=this.current();const upgraded=M.migrate(current.data);M.validate(upgraded);
    if(JSON.stringify(upgraded)!==JSON.stringify(current.data))this.transaction(()=>{this.snapshot(current,'upgrade');this.db.prepare('UPDATE company SET revision=revision+1,data=? WHERE id=1').run(JSON.stringify(upgraded));});
  }
  transaction(fn){this.db.exec('BEGIN IMMEDIATE');try{const out=fn();this.db.exec('COMMIT');return out;}catch(e){this.db.exec('ROLLBACK');throw e;}}
  current(){const row=this.db.prepare('SELECT revision,data FROM company WHERE id=1').get();return {revision:row.revision,data:JSON.parse(row.data)};}
  revision(){return this.db.prepare('SELECT revision FROM company WHERE id=1').get().revision;}
  readAuth(){const row=this.db.prepare('SELECT data FROM auth WHERE id=1').get();return row?JSON.parse(row.data):null;}
  writeAuth(data){this.db.prepare('INSERT INTO auth VALUES(1,?) ON CONFLICT(id) DO UPDATE SET data=excluded.data').run(JSON.stringify(data));}
  snapshot(current,reason){this.db.prepare('INSERT INTO snapshots VALUES(?,?,?,?,?)').run(crypto.randomUUID(),current.revision,JSON.stringify(current.data),new Date().toISOString(),reason);this.db.exec('DELETE FROM snapshots WHERE rowid NOT IN (SELECT rowid FROM snapshots ORDER BY rowid DESC LIMIT 20)');}
  commit(user,route,p,apply){
    need(typeof p.requestId==='string'&&/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i.test(p.requestId),'معرف العملية غير صحيح');
    const signature=crypto.createHash('sha256').update(route+'\n'+JSON.stringify(p)).digest('hex');
    return this.transaction(()=>{
      const current=this.current(),receipt=this.db.prepare('SELECT * FROM receipts WHERE id=?').get(p.requestId);
      if(receipt){need(receipt.user_id===user.id&&receipt.signature===signature,'معرف العملية مستخدم لطلب آخر',409);return {...current,result:receipt.result,replayed:true};}
      need(Number.isSafeInteger(p.revision)&&p.revision===current.revision,'البيانات اتغيرت على جهاز أو نافذة أخرى. حدّث البيانات وراجع المسودة قبل الحفظ.',409);
      const next=apply(current.data);M.validate(next.data);
      const raw=JSON.stringify(next.data);need(Buffer.byteLength(raw)<=20*1024*1024,'حجم بيانات الشركة يتجاوز ٢٠ ميجابايت',413);
      this.snapshot(current,route==='restore'?'before-restore':p.command);
      this.db.prepare('UPDATE company SET revision=?,data=? WHERE id=1').run(current.revision+1,raw);
      if(route==='restore')this.db.exec('DELETE FROM receipts');
      this.db.prepare('INSERT INTO receipts VALUES(?,?,?,?,?)').run(p.requestId,user.id,signature,String(next.result||''),current.revision+1);
      // Keep receipts for the lifetime of this dataset. A delayed retry can never post twice.
      return {revision:current.revision+1,data:next.data,result:next.result||''};
    });
  }
  favorites(user,value){
    if(value!==undefined){need(Array.isArray(value)&&value.length<=32&&value.every(k=>typeof k==='string'&&/^[a-z]{1,32}$/.test(k))&&new Set(value).size===value.length,'قائمة المفضلة غير صحيحة');this.db.prepare('INSERT INTO favorites VALUES(?,?) ON CONFLICT(user_id) DO UPDATE SET data=excluded.data').run(user.id,JSON.stringify(value));}
    const row=this.db.prepare('SELECT data FROM favorites WHERE user_id=?').get(user.id);return row?JSON.parse(row.data):[];
  }
  rate(key,maximum,period=900000){
    const now=Date.now(),id=crypto.createHash('sha256').update(key).digest('hex');
    this.db.prepare('DELETE FROM rate_limits WHERE until<?').run(now);
    const previous=this.db.prepare('SELECT count,until FROM rate_limits WHERE id=?').get(id);
    need(!previous||previous.count<maximum,'محاولات كثيرة؛ انتظر ١٥ دقيقة ثم حاول مرة أخرى',429);
    this.db.prepare('INSERT INTO rate_limits VALUES(?,1,?) ON CONFLICT(id) DO UPDATE SET count=count+1').run(id,now+period);
  }
  clearRate(key){this.db.prepare('DELETE FROM rate_limits WHERE id=?').run(crypto.createHash('sha256').update(key).digest('hex'));}
  dailyBackup(){
    if(!this.readAuth()?.users.length)return;
    const day=new Intl.DateTimeFormat('en-CA',{timeZone:'Africa/Cairo',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date()),folder=path.join(this.folder,'DailyBackups'),file=path.join(folder,day+'.json.gz');
    fs.mkdirSync(folder,{recursive:true,mode:0o700});if(fs.existsSync(file))return;
    const record=this.transaction(()=>({format:'ftc-online-server-backup',version:VERSION,exportedAt:new Date().toISOString(),...this.current(),auth:this.readAuth(),favorites:this.db.prepare('SELECT * FROM favorites').all(),receipts:this.db.prepare('SELECT * FROM receipts').all(),privateFiles:Object.fromEntries(['dev-eta-key.bin','dev-eta-credentials.bin','government-log.json','government-audit.jsonl'].filter(name=>fs.existsSync(path.join(this.folder,name))).map(name=>[name,fs.readFileSync(path.join(this.folder,name)).toString('base64')]))}));
    const bytes=zlib.gzipSync(JSON.stringify(record)),temp=file+'.'+crypto.randomUUID()+'.tmp';let fd;
    try{fd=fs.openSync(temp,'wx',0o600);fs.writeFileSync(fd,bytes);fs.fsyncSync(fd);fs.closeSync(fd);fd=undefined;fs.renameSync(temp,file);}finally{if(fd!==undefined)fs.closeSync(fd);fs.rmSync(temp,{force:true});}
    fs.readdirSync(folder).filter(n=>/^\d{4}-\d{2}-\d{2}\.json\.gz$/.test(n)).sort().slice(0,-30).forEach(n=>fs.unlinkSync(path.join(folder,n)));
  }
  backups(){return this.db.prepare('SELECT id,revision,created_at AS createdAt,reason FROM snapshots ORDER BY rowid DESC').all();}
  backup(id){const row=this.db.prepare('SELECT data FROM snapshots WHERE id=?').get(id);need(row,'النسخة غير موجودة',404);return {format:'techdesk-backup',version:3,exportedAt:new Date().toISOString(),data:JSON.parse(row.data)};}
  close(){this.db.close();}
}
module.exports={Store,VERSION};
