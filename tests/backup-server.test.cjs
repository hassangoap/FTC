'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),os=require('node:os'),path=require('node:path'),crypto=require('node:crypto'),zlib=require('node:zlib');
const {Store}=require('../server/store.cjs'),{AuthStore}=require('../server/auth.cjs'),{restoreServer}=require('../scripts/restore-server.cjs'),M=require('../app/model.js');
test('Complete server backup restores users, exact company data, replay receipts, favorites and private integration files into a new folder',()=>{
  const folder=fs.mkdtempSync(path.join(os.tmpdir(),'ftc-full-backup-')),source=path.join(folder,'source'),target=path.join(folder,'restored');let store=new Store(source),restored;
  try{
    const auth=new AuthStore(source,store),issued=auth.setup({username:'backup_admin',name:'مدير النسخ',password:'123'}),user=auth.user(issued.session);
    const request={revision:0,requestId:crypto.randomUUID(),command:'customer',payload:{name:'عميل اختبار استعادة',phone:'',note:''}};
    const posted=store.commit(user,'command',request,data=>M.apply(data,request.command,request.payload,undefined,undefined,user));store.favorites(user,['customers']);
    fs.writeFileSync(path.join(source,'dev-eta-key.bin'),crypto.randomBytes(32),{mode:0o600});fs.writeFileSync(path.join(source,'government-log.json'),'[]',{mode:0o600});
    store.dailyBackup();const file=path.join(source,'DailyBackups',fs.readdirSync(path.join(source,'DailyBackups'))[0]);const bytes=fs.readFileSync(file);
    const result=restoreServer(file,target);assert.equal(result.revision,posted.revision);assert.deepEqual(fs.readFileSync(file),bytes);
    restored=new Store(target);assert.deepEqual(restored.current(),{revision:posted.revision,data:posted.data});assert.deepEqual(restored.favorites(user),['customers']);
    const restoredAuth=new AuthStore(target,restored),session=restoredAuth.login({username:'backup_admin',password:'123'});assert.equal(session.user.id,user.id);
    assert.equal(restored.commit(user,'command',request,()=>assert.fail('A replay must not reapply the financial operation')).result,posted.result);
    assert.deepEqual(fs.readFileSync(path.join(target,'dev-eta-key.bin')),fs.readFileSync(path.join(source,'dev-eta-key.bin')));
    assert.equal(restored.readAuth().users[0].hash,auth.data.users[0].hash);
    const wrong=JSON.parse(zlib.gunzipSync(bytes));wrong.privateFiles['../outside']='eA==';const bad=path.join(folder,'bad.json.gz');fs.writeFileSync(bad,zlib.gzipSync(JSON.stringify(wrong)));
    assert.throws(()=>restoreServer(bad,path.join(folder,'invalid')),/غير مسموح/);assert.ok(!fs.existsSync(path.join(folder,'invalid')));assert.ok(!fs.readdirSync(folder).some(name=>name.startsWith('invalid.restore-')));assert.ok(!fs.existsSync(path.join(folder,'outside')));
    fs.writeFileSync(path.join(folder,'corrupt.json.gz'),Buffer.from('bad'));assert.throws(()=>restoreServer(path.join(folder,'corrupt.json.gz'),path.join(folder,'corrupt')));assert.ok(!fs.existsSync(path.join(folder,'corrupt')));
  }finally{if(restored)restored.close();store.close();fs.rmSync(folder,{recursive:true,force:true});}
});
test('Server recovery refuses to overwrite an existing company directory',()=>{
  const folder=fs.mkdtempSync(path.join(os.tmpdir(),'ftc-recovery-guard-'));try{const marker=path.join(folder,'company-marker.txt');fs.writeFileSync(marker,'keep');assert.throws(()=>restoreServer('/does-not-exist',folder),/مجلدًا جديدًا/);assert.equal(fs.readFileSync(marker,'utf8'),'keep');}finally{fs.rmSync(folder,{recursive:true,force:true});}
});
