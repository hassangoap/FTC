'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),os=require('node:os'),path=require('node:path'),crypto=require('node:crypto'),zlib=require('node:zlib');
const {createApp}=require('../server/index.cjs'),M=require('../app/model.js');
const KEY='test-bootstrap-key-private-32-characters';
async function start(folder){const app=createApp({dataDir:folder,setupKey:KEY,production:false});await new Promise(resolve=>app.server.listen(0,'127.0.0.1',resolve));const origin='http://127.0.0.1:'+app.server.address().port;app.setOrigin(origin);const html=await(await fetch(origin)).text();const token=html.match(/name="techdesk-token" content="([^"]+)"/)[1];
  return {...app,origin,token,async send(session,route,p,headers={}){const response=await fetch(origin+'/api/'+route,{method:p===undefined?'GET':'POST',headers:{'Content-Type':'application/json','X-TechDesk-Token':token,'X-TechDesk-Session':session||'',...headers},body:p===undefined?undefined:JSON.stringify(p)});return {status:response.status,body:await response.json()};},async close(){app.server.closeAllConnections();await new Promise(resolve=>app.server.close(resolve));}};
}
test('Online ERP: real HTTP, shared records, roles, atomic writes, restart and legacy import',{timeout:60000},async t=>{
  const folder=fs.mkdtempSync(path.join(os.tmpdir(),'ftc-online-'));let app=await start(folder),admin,sales,revision=0,customer,product,invoice,replay;
  const command=(name,payload,rev=revision)=>({revision:rev,requestId:crypto.randomUUID(),command:name,payload});
  const run=async(name,payload)=>{const r=await app.send(admin,'command',command(name,payload));assert.equal(r.status,200,JSON.stringify(r.body));revision=r.body.revision;return r;};
  try{
    await t.test('First administrator requires a private one-time setup key',async()=>{
      assert.equal((await app.send('','state')).status,401);assert.equal((await app.send('','auth/status')).body.setupRequired,true);
      assert.equal((await app.send('','auth/setup',{name:'مدير',username:'online_admin',password:'123'})).status,403);
      const r=await app.send('','auth/setup',{setupKey:KEY,name:'مدير',username:'online_admin',password:'123'});assert.equal(r.status,200);admin=r.body.session;
      assert.equal((await app.send('','auth/setup',{setupKey:KEY,name:'مهاجم',username:'other',password:'123'})).status,409);
      assert.equal((await app.send(admin,'state')).body.data.products.length,0);
    });
    await t.test('Origin, Host, session and method controls protect private APIs and server files',async()=>{
      assert.equal((await app.send(admin,'state',undefined,{'X-TechDesk-Token':'bad'})).status,403);
      assert.equal((await app.send(admin,'command',{}, {Origin:'https://other.example'})).status,403);
      assert.equal((await app.send(admin,'state',undefined,{'Sec-Fetch-Site':'cross-site'})).status,403);
      assert.equal((await fetch(app.origin+'/api/state',{headers:{Host:'other.example'}})).status,403);
      assert.equal((await app.send(admin,'command')).status,405);
      for(const resource of ['/server/auth.cjs','/ftc.sqlite','/company.json','/users.json','/.env','/catalog.json','/supplier-invoice-73961.json','/eta.cjs'])assert.equal((await fetch(app.origin+resource)).status,404,resource);
      const panel=await fetch(app.origin+'/panel.html');assert.match(panel.headers.get('content-security-policy'),/frame-ancestors 'self'/);assert.match((await fetch(app.origin)).headers.get('content-security-policy'),/frame-ancestors 'none'/);
      const asset=await fetch(app.origin+'/app.js');assert.ok(asset.headers.get('etag'));assert.equal((await fetch(app.origin+'/app.js',{headers:{'If-None-Match':asset.headers.get('etag')}})).status,304);assert.equal((await fetch(app.origin)).headers.get('etag'),null);
    });
    await t.test('Two devices read the same stock and the original accounting engine posts the sale',async()=>{
      customer=(await run('customer',{name:'عميل أونلاين',phone:'01000000000',note:''})).body.result;
      product=(await run('product',{sku:'ONLINE-1',name:'جهاز اختبار',category:'أجهزة',price:15000,cost:10000,stock:5,low:1})).body.result;
      const deviceB=await app.send('','auth/login',{username:'online_admin',password:'123'});assert.equal(deviceB.status,200);
      assert.equal((await app.send(deviceB.body.session,'state')).body.revision,revision);
      replay=command('invoice',{customerId:customer,lines:[{productId:product,qty:2,price:15000}],discount:500,amount:10000,method:'cash',note:''});
      const r=await app.send(admin,'command',replay);assert.equal(r.status,200,JSON.stringify(r.body));revision=r.body.revision;invoice=r.body.result;
      const state=(await app.send(deviceB.body.session,'window-state')).body;assert.equal(state.data.products[0].stock,3);assert.equal(M.due(state.data.invoices[0]),19500);M.validate(state.data);
      const report=M.report(state.data,'2000-01-01','2100-12-31');assert.equal(report.sales,29500);assert.equal(report.margin,9500);
    });
    await t.test('A lost response/retry cannot duplicate a posted invoice; reusing its ID for a different request is rejected',async()=>{
      const r=await app.send(admin,'command',replay);assert.equal(r.status,200);assert.equal(r.body.revision,revision);assert.equal(r.body.result,invoice);assert.equal(r.body.data.invoices.length,1);
      assert.equal((await app.send(admin,'command',{...replay,payload:{...replay.payload,amount:0}})).status,409);
    });
    await t.test('Simultaneous revisions accept one edit and reject the other without losing a record',async()=>{
      const both=await Promise.all([app.send(admin,'command',command('customer',{name:'جهاز أ',phone:'',note:''})),app.send(admin,'command',command('customer',{name:'جهاز ب',phone:'',note:''}))]);
      assert.deepEqual(both.map(r=>r.status).sort(),[200,409]);revision=both.find(r=>r.status===200).body.revision;
      assert.equal((await app.send(admin,'state')).body.data.customers.length,2);
    });
    await t.test('A rejected oversale keeps stock, journal, backup count and revision unchanged',async()=>{
      const before=app.store.current(),snapshots=app.store.backups().length;
      const r=await app.send(admin,'command',command('invoice',{lines:[{productId:product,qty:9,price:15000}],discount:0,amount:135000,method:'cash'}));
      assert.equal(r.status,400);assert.match(r.body.error,/رصيد|كمية/);assert.deepEqual(app.store.current(),before);assert.equal(app.store.backups().length,snapshots);
    });
    await t.test('Server permission checks redact costs and reject privileged writes even with a forged client',async()=>{
      let r=await app.send(admin,'users',{action:'create',username:'online_sales',name:'مبيعات',role:'sales',password:'456'});assert.equal(r.status,200);
      r=await app.send('','auth/login',{username:'online_sales',password:'456'});sales=r.body.session;assert.equal((await app.send(sales,'state')).status,428);
      r=await app.send(sales,'auth/password',{currentPassword:'456',password:'789'});sales=r.body.session;
      const state=(await app.send(sales,'state')).body;assert.equal(state.data.products[0].cost,0);assert.equal(state.data.ledger.suppliers,undefined);
      for(const route of ['users','audit','backups','health'])assert.equal((await app.send(sales,route)).status,403,route);
      assert.equal((await app.send(sales,'command',command('product',{sku:'FORGED',name:'ممنوع',category:'أجهزة',price:1,cost:1,stock:1,low:0}))).status,403);
      assert.equal((await app.send(sales,'restore',{revision,requestId:crypto.randomUUID(),data:M.empty()})).status,403);
    });
    await t.test('Each user has independent, durable favorites and admin-downloadable pre-change backups',async()=>{
      assert.equal((await app.send(admin,'workspace-favorites',{favorites:['sales','customers']})).status,200);
      assert.deepEqual((await app.send(sales,'workspace-favorites')).body.favorites,[]);
      const backups=(await app.send(admin,'backups')).body.backups;assert.ok(backups.length>=4);
      const backup=await app.send(admin,'backups/'+backups[0].id);assert.equal(backup.status,200);M.validate(backup.body.data);assert.equal(backup.body.data.invoices.length,1);
      app.store.dailyBackup();const name=fs.readdirSync(path.join(folder,'DailyBackups'))[0],daily=JSON.parse(zlib.gunzipSync(fs.readFileSync(path.join(folder,'DailyBackups',name))));assert.equal(daily.format,'ftc-online-server-backup');assert.ok(daily.auth.users.length);assert.ok(!JSON.stringify(backup.body).includes('"hash"'));
    });
    await t.test('Restart retains financial data, receipts, users and favorites; stale sessions expire safely',async()=>{
      await app.close();app=await start(folder);assert.equal((await app.send(admin,'state')).status,401);
      const r=await app.send('','auth/login',{username:'online_admin',password:'123'});admin=r.body.session;assert.ok(admin);
      assert.equal((await app.send(admin,'state')).body.revision,revision);assert.deepEqual((await app.send(admin,'workspace-favorites')).body.favorites,['sales','customers']);
      const retry=await app.send(admin,'command',replay);assert.equal(retry.status,200);assert.equal(retry.body.result,invoice);assert.equal(retry.body.data.invoices.length,1);assert.equal(retry.body.revision,revision);
    });
    await t.test('Windows legacy backup import preserves exact accounting and saves the previous online dataset',async()=>{
      const source=require('./fixtures/calculation-legacy-v519.json').data,original=JSON.stringify(source),expected=M.migrate(source);
      const r=await app.send(admin,'restore',{revision,requestId:crypto.randomUUID(),data:source});assert.equal(r.status,200,JSON.stringify(r.body));revision=r.body.revision;
      assert.equal(JSON.stringify(source),original);assert.deepEqual(r.body.data.invoices,expected.invoices);assert.deepEqual(r.body.data.ledger.journals,expected.ledger.journals);assert.deepEqual(r.body.data.products,expected.products);M.validate(r.body.data);
      assert.ok(app.store.backups().some(b=>b.reason==='before-restore'));assert.equal((await app.send('','auth/login',{username:'online_admin',password:'123'})).status,200);
    });
    await t.test('Invalid backup import rolls back every table and keeps the current company',async()=>{
      const before=app.store.current(),snapshots=app.store.backups();const bad=structuredClone(before.data);bad.products[0].stock=-2;
      const r=await app.send(admin,'restore',{revision,requestId:crypto.randomUUID(),data:bad});assert.equal(r.status,400);assert.deepEqual(app.store.current(),before);assert.deepEqual(app.store.backups(),snapshots);
      assert.equal((await app.send(admin,'health')).body.ok,true);
    });
    await t.test('Logout never stops the shared server, and another device remains connected',async()=>{
      const second=(await app.send('','auth/login',{username:'online_admin',password:'123'})).body.session;assert.ok(second);
      assert.equal((await app.send(admin,'exit',{})).status,200);assert.equal((await app.send(admin,'state')).status,401);assert.equal((await app.send(second,'state')).status,200);assert.equal((await fetch(app.origin+'/healthz')).status,200);
    });
  }finally{await app.close();fs.rmSync(folder,{recursive:true,force:true});}
});
test('Production refuses plain HTTP origin or an unprotected initial setup',()=>{
  const folder=fs.mkdtempSync(path.join(os.tmpdir(),'ftc-online-config-'));
  try{assert.throws(()=>createApp({dataDir:folder,production:true,origin:'http://example.com',setupKey:KEY}),/HTTPS/);assert.throws(()=>createApp({dataDir:folder,production:false,setupKey:''}),/FTC_SETUP_KEY/);}finally{fs.rmSync(folder,{recursive:true,force:true});}
});
test('Failed-login limits survive server restart and do not lock out a different username',{timeout:20000},async()=>{
  const folder=fs.mkdtempSync(path.join(os.tmpdir(),'ftc-online-rate-'));let app=await start(folder);
  try{await app.send('','auth/setup',{setupKey:KEY,name:'مدير',username:'rate_admin',password:'123'});for(let i=0;i<5;i++)assert.equal((await app.send('','auth/login',{username:'rate_admin',password:'wrong'})).status,401);
    await app.close();app=await start(folder);assert.equal((await app.send('','auth/login',{username:'rate_admin',password:'123'})).status,429);assert.equal((await app.send('','auth/login',{username:'another',password:'wrong'})).status,401);
  }finally{await app.close();fs.rmSync(folder,{recursive:true,force:true});}
});
