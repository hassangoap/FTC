'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const {createApp}=require('../server/index.cjs');
test('FTC Online browser: desktop, separate mobile device, invoice, windows, PWA and printing',{timeout:180000},async t=>{
  const {chromium}=require(process.env.FTC_PLAYWRIGHT_MODULE||'playwright'),dir=fs.mkdtempSync(path.join(os.tmpdir(),'ftc-web-browser-')),key='browser-setup-test-key-private-32-characters';
  const app=createApp({dataDir:dir,setupKey:key,production:false});await new Promise(resolve=>app.server.listen(0,'127.0.0.1',resolve));const origin='http://127.0.0.1:'+app.server.address().port;app.setOrigin(origin);
  let browser,page,mobile,invoice,product,customer;const errors=[],failedAssets=[];
  const output=process.env.FTC_BROWSER_OUTPUT;
  const shot=async(name,p=page)=>{if(output){fs.mkdirSync(output,{recursive:true});await p.screenshot({path:path.join(output,name+'.png'),animations:'disabled'});}};
  const watch=p=>{p.setDefaultTimeout(12000);p.on('pageerror',e=>errors.push(e.message));p.on('response',r=>{if(r.status()>=400&&/\.(js|css|png|svg|webmanifest)(\?|$)/.test(r.url()))failedAssets.push(r.status()+' '+r.url());});p.on('dialog',d=>d.accept());};
  const perform=(name,id='',p=page)=>p.evaluate(([name,id])=>window.TechDeskERP.perform(name,id),[name,id]);
  const state=(p=page)=>p.evaluate(()=>window.TechDeskERP.api('window-state'));
  const field=(name,p=page)=>p.locator('#modal-form [name="'+name+'"]');
  const quick=name=>page.locator('#quick-entry-form [name="'+name+'"]');
  const close=async(p=page)=>{if(await p.locator('#modal').evaluate(e=>e.open))await p.locator('#modal [data-action="close-modal"]').first().click();};
  const login=async(p,setup=false)=>{
    await p.goto(origin);const form=p.locator('#auth-form');await form.waitFor();
    const values={username:'browser_admin',password:'BrowserAdmin!9876',...(setup?{name:'مدير النسخة',setupKey:key,confirmPassword:'BrowserAdmin!9876'}:{})};
    for(const [name,value]of Object.entries(values))await form.locator('[name="'+name+'"]').fill(value);
    await p.locator('#auth-submit').click();await p.waitForFunction(()=>!!window.TechDeskERP?.state());
  };
  try{
    browser=await chromium.launch({executablePath:process.env.FTC_BROWSER_PATH,headless:true,args:['--no-sandbox','--disable-dev-shm-usage']});
    page=await browser.newPage({viewport:{width:1440,height:950},locale:'ar-EG',timezoneId:'Africa/Cairo'});watch(page);
    await t.test('First-run setup is usable and opens an empty shared ERP',async()=>{await login(page,true);assert.equal((await state()).data.products.length,0);assert.equal(await page.locator('#save-indicator').textContent().then(x=>x.includes('الخادم')),true);await shot('01-dashboard-desktop');});
    await t.test('An invoice can add a missing customer and product without losing the draft',async()=>{
      await perform('new-invoice');await field('note').fill('ملاحظة محفوظة أثناء إضافة الصنف');
      await page.locator('#new-customer-toggle').check();await field('newCustomerName').fill('عميل نسخة الويب');await field('newCustomerPhone').fill('01000000000');
      assert.equal((await state()).data.customers.length,0);
      await page.locator('#invoice-search').fill('شاشة أونلاين');await page.locator('#picker-results [data-action="quick-entry-product"]').click();
      await quick('price').fill('150.25');await quick('cost').fill('80.10');await quick('stock').fill('5');await page.locator('#quick-entry-save').click();await page.locator('#quick-entry').waitFor({state:'hidden'});
      product=(await state()).data.products[0].id;assert.equal(await field('note').inputValue(),'ملاحظة محفوظة أثناء إضافة الصنف');assert.equal(await field('newCustomerName').inputValue(),'عميل نسخة الويب');assert.equal(await page.locator('[name="line-product"]').inputValue(),product);
      assert.ok(await page.locator('.line-cost-preview').isVisible());await field('discount').fill('2.00');await page.locator('#full-payment').uncheck();await field('amount').fill('100.00');await shot('02-invoice-desktop');
    });
    await t.test('Review does not post early; final confirmation posts one exact invoice',async()=>{
      const revision=(await state()).revision;await page.locator('#submit-modal').click();await page.locator('#invoice-review').waitFor({state:'visible'});assert.equal((await state()).revision,revision);
      await page.locator('#submit-modal').click();await page.waitForFunction(()=>window.TechDeskERP.state().invoices.length===1);const s=(await state()).data;invoice=s.invoices[0].id;customer=s.customers[0].id;assert.equal(s.invoices[0].customerId,customer);assert.equal(s.invoices[0].total,14825);assert.equal(s.products[0].stock,4);await close();
    });
    await t.test('WhatsApp opens a reviewable message and keeps private costs out of the customer text',async()=>{
      await page.evaluate(()=>{window.openedMessages=[];window.open=(url)=>{window.openedMessages.push(url);return null;};});
      await perform('invout-contact',invoice);await page.locator('#invoice-message-text').waitFor();const text=await page.locator('#invoice-message-text').inputValue();assert.match(text,/عميل نسخة الويب/);assert.ok(!text.includes('80.10'));assert.ok(!text.includes('٨٠٫١٠'));
      await shot('03-whatsapp-review');await page.locator('#invoice-message-dialog [data-action="invout-close"]').click();assert.equal(await page.evaluate(()=>window.openedMessages.length),0);
    });
    await t.test('A second internal window stays in the same browser tab and authenticates correctly',async()=>{
      const count=page.context().pages().length;await perform('window-manager');await page.locator('#window-section').selectOption('customers');await page.locator('[data-action="window-open"]').click();
      await page.waitForFunction(()=>[...document.querySelectorAll('iframe')].some(f=>f.contentWindow?.TechDeskERP?.state()));assert.equal(page.context().pages().length,count);assert.ok(await page.locator('iframe').count());
      const frames=page.frames().filter(f=>f.url().includes('/panel.html'));assert.ok(frames.length);assert.equal((await frames[0].evaluate(()=>window.TechDeskERP.api('window-state'))).data.invoices.length,1);await shot('04-internal-windows');
      await perform('window-close');
    });
    await t.test('A4 invoice preview renders and produces a PDF',async()=>{
      await close();await perform('print-invoice',invoice);await page.waitForFunction(()=>document.body.classList.contains('print-mode'));
      if(output)await page.pdf({path:path.join(output,'invoice-a4-test.pdf'),format:'A4',printBackground:true});assert.match(await page.locator('#print-area').textContent(),/عميل نسخة الويب/);await perform('close-print');
    });
    await t.test('An independent mobile session sees the saved stock and invoice without copying local storage',async()=>{
      const context=await browser.newContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true,locale:'ar-EG',timezoneId:'Africa/Cairo'});mobile=await context.newPage();watch(mobile);await login(mobile);const s=(await state(mobile)).data;assert.equal(s.invoices[0].id,invoice);assert.equal(s.products[0].stock,4);
      assert.ok(await mobile.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+2));await shot('05-dashboard-mobile',mobile);
      await perform('new-invoice','',mobile);await mobile.locator('#invoice-search').fill('شاشة');await mobile.locator('#invoice-search').press('Enter');await shot('06-invoice-mobile',mobile);
      const bounds=await mobile.locator('#modal').boundingBox();assert.ok(bounds.width<=392);assert.ok(bounds.x>=-2);assert.equal(await mobile.locator('[name="line-product"]').inputValue(),product);await close(mobile);
    });
    await t.test('Mobile viewport 360px has no page overflow and can navigate between key sections',async()=>{
      await mobile.setViewportSize({width:360,height:780});
      for(const view of ['sales','products','repairs','customers','reports','settings']){await mobile.evaluate(v=>window.TechDeskERP.navigate(v),view);await mobile.waitForTimeout(50);assert.ok(await mobile.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+2),view);assert.ok(!(await mobile.locator('#main').textContent()).includes('تعذر عرض'));}
      await shot('07-settings-mobile',mobile);
    });
    await t.test('PWA caches only public assets and displays an honest offline screen',async()=>{
      await mobile.evaluate(()=>navigator.serviceWorker.ready);await mobile.reload();await mobile.waitForFunction(()=>!!navigator.serviceWorker.controller);
      const urls=await mobile.evaluate(async()=>{const names=await caches.keys();return (await Promise.all(names.map(async name=>(await(await caches.open(name)).keys()).map(r=>new URL(r.url).pathname)))).flat();});
      assert.ok(urls.includes('/offline.html'));assert.ok(urls.every(url=>!url.startsWith('/api/')&&url!=='/'&&url!=='/index.html'&&url!=='/panel.html'));
      await mobile.context().setOffline(true);await mobile.goto(origin);await mobile.getByRole('heading',{name:'راجع اتصال الإنترنت'}).waitFor();await shot('08-offline-mobile',mobile);await mobile.context().setOffline(false);
      await mobile.goto(origin);await mobile.waitForFunction(()=>!!window.TechDeskERP?.state());assert.equal((await state(mobile)).data.invoices.length,1);
    });
    await t.test('No browser exceptions or missing application assets',()=>{assert.deepEqual(errors,[]);assert.deepEqual(failedAssets,[]);});
  }finally{if(browser)await browser.close();app.server.closeAllConnections();await new Promise(resolve=>app.server.close(resolve));fs.rmSync(dir,{recursive:true,force:true});}
});
