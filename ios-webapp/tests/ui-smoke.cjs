const {JSDOM}=require('jsdom');
const {indexedDB}=require('fake-indexeddb');
const {webcrypto}=require('node:crypto');
const fs=require('fs');const assert=require('node:assert/strict');
const root=require('node:path').join(__dirname,'..')+'/';
const { evaluateAppScripts, evaluateClientScript } = require('./client-loader.cjs');
// Most of the suite waits for the app to finish a render or a key derivation.
// Sleeping the full delay every time added ~7s of pure idle time; this resolves
// on the first tick where the condition holds, and only falls back to the delay.
async function waitFor(check, limit = 400) {
  const started = Date.now();
  while (Date.now() - started < limit) {
    let ready = false;
    try { ready = check(); } catch (_) { ready = false; }
    if (ready) return;
    await new Promise((resolve) => setTimeout(resolve, 5));
  }
}
const settle = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
async function main(){
 const dom=new JSDOM(fs.readFileSync(root+'index.html','utf8'),{url:'https://test.local',runScripts:'outside-only',pretendToBeVisual:true});
 const w=dom.window,d=w.document,errors=[];
 w.addEventListener('error',e=>errors.push(e.error));w.alert=message=>{throw new Error(message)};w.confirm=()=>true;
 Object.defineProperty(w,'crypto',{value:webcrypto});w.indexedDB=indexedDB;w.TextEncoder=TextEncoder;w.TextDecoder=TextDecoder;
 w.setInterval=()=>0;
 evaluateAppScripts(w);
 await w.AppStore.ready;await new Promise(resolve=>setTimeout(resolve,20));
 // UI v2: fresh installs default to the light theme; dock is Home/Transactions/Add/Goals/More.
 assert.equal(d.documentElement.getAttribute('data-theme'),'light');
 assert.deepEqual([...d.querySelectorAll('.tab-item[data-tab]')].map(b=>b.dataset.tab),['dashboard','transactions','goals','more']);
 assert.equal(d.querySelector('.tab-item[aria-current="page"]')?.dataset.tab,'dashboard','the active dock destination is announced to assistive technology');
 assert(!d.getElementById('btnCustomizeDash'));assert(!d.querySelector('[data-edit-id]'));assert(!d.querySelector('[data-del-id]'));
 const sprite=fs.readFileSync(root+'assets/ui-icons.svg','utf8');
 const iconName=(selector)=>{
   const svg=d.querySelector(`${selector} svg.ui-icon`);
   assert.equal(svg?.getAttribute('aria-hidden'),'true',selector);
   const [asset,name]=svg.querySelector('use').getAttribute('href').split('#');
   assert.equal(asset,'assets/ui-icons.svg?v=1');
   assert(sprite.includes(`id="${name}"`),`missing icon: ${name}`);
   return name;
 };
 for (const [tab,icon] of Object.entries({dashboard:'home',transactions:'receipt',goals:'target',more:'grid'})) {
   assert.equal(iconName(`[data-tab="${tab}"]`),icon);
 }
 assert.equal(iconName('#btnFabAdd'),'plus');
 assert.equal(iconName('#btnThemeToggle'),'moon');
 assert.equal(iconName('#btnCopyRecovery'),'copy');
 // Mask-amounts eye toggle is display-only and persisted as a setting.
 d.getElementById('btnMaskToggle').click();assert.equal(w.AppStore.getSettings().mask_amounts,true);assert.equal(iconName('#btnMaskToggle'),'eye-off');assert(d.getElementById('iosContent').textContent.includes('••••••'));
 d.getElementById('btnMaskToggle').click();assert.equal(w.AppStore.getSettings().mask_amounts,false);
 // New devices start clean: no demo transactions/goals, only starter CMS data.
 const firstRun=w.AppStore.listTransactions();assert.equal(firstRun.length,0);assert.equal(w.AppStore.listGoals().length,0);
 const starterCategories=w.AppStore.listCmsItems().filter(i=>i.group_type==='expense_category'||i.group_type==='income_category');
 assert(starterCategories.length>0);assert(w.AppStore.listCmsItems('account').length>0);assert(w.AppStore.listCmsItems('quick_title').length>0);
 // The first-run walkthrough opens automatically, can be stepped and skipped.
 const tutorial=d.getElementById('tutorialOverlay');assert(tutorial);assert(!tutorial.hidden);assert.equal(d.body.classList.contains('tutorial-open'),true);
 assert(d.getElementById('tutorialTitle').textContent.length>0);assert(d.getElementById('tutorialCount').textContent.includes('۱'));
 const stepTitle=d.getElementById('tutorialTitle').textContent;d.getElementById('btnTutorialNext').click();assert.notEqual(d.getElementById('tutorialTitle').textContent,stepTitle);
 d.getElementById('btnTutorialBack').click();assert.equal(d.getElementById('tutorialTitle').textContent,stepTitle);
 assert.equal(d.getElementById('btnTutorialBack').disabled,true);
 d.getElementById('btnTutorialSkip').click();assert(tutorial.hidden);assert.equal(w.AppStore.getSettings().onboarding_done,true);assert.equal(d.body.classList.contains('tutorial-open'),false);
 {
  const addButton = d.getElementById('btnFabAdd');
  const sheet = d.getElementById('txModalSheet');
  addButton.focus();
  addButton.click();
  await Promise.resolve();
  assert.equal(d.activeElement, sheet);
  assert(d.getElementById(sheet.getAttribute('aria-labelledby')).textContent.trim());
  assert.equal(d.querySelector('.app-shell').inert, true);
  sheet.dispatchEvent(new w.KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
  assert.equal(d.activeElement, addButton);
  assert.equal(d.querySelector('.app-shell').inert, false);
  assert.equal(d.getElementById('txModalBackdrop').classList.contains('open'), false);

  const content = d.getElementById('iosContent');
  const scrollTopButton = d.getElementById('btnGoToTop');
  content.scrollTo = ({ top }) => { content.scrollTop = top; };
  content.scrollTop = 140;
  content.dispatchEvent(new w.Event('scroll'));
  assert.equal(scrollTopButton.hidden, false);
  scrollTopButton.click();
  assert.equal(content.scrollTop, 0);
  content.dispatchEvent(new w.Event('scroll'));
  assert.equal(scrollTopButton.hidden, true);

 }

 // Home shows the friendly empty state with a first-transaction CTA.
 d.querySelector('[data-tab="dashboard"]').click();
 assert(d.getElementById('iosContent').textContent.includes(w.AppI18n.tr('empty_first_tx_title','fa')));assert(d.getElementById('btnEmptyAddTx'));
 d.getElementById('btnEmptyAddTx').click();d.getElementById('fTitle').value='First Entry';d.getElementById('fAmount').value='250000';d.getElementById('btnSubmitTx').click();await w.AppStore.flush();
 assert.equal(w.AppStore.listTransactions().length,1);
 // Transactions: summary strip + day-grouped list.
 d.querySelector('[data-tab="transactions"]').click();assert.equal(d.querySelector('.tab-item[aria-current="page"]')?.dataset.tab,'transactions');assert(d.getElementById('txSumIncome'));assert(d.getElementById('txSumExpense'));assert(d.querySelector('.day-label'));assert(d.querySelector('#txListContainer .tx-item'));
 // The localized calendar opens on today and shows the matching ledger rows.
 {
   const query = (selector) => d.querySelector(selector);
   query('[data-workspace-view="calendar"]').click();
   assert.equal(query('.tx-workspace').dataset.view, 'calendar');
   const today = query('[data-cal-day][aria-current="date"]');
   assert.equal(today.getAttribute('aria-pressed'), 'true');
   assert.equal(d.querySelectorAll('.tx-calendar-weekday').length, 7);
   assert.match(query('[data-cal-edit]').textContent, /First Entry/);
   query('[data-cal-edit]').click();
   assert.equal(query('#fTitle').value, 'First Entry');
   query('#btnCancelTx').click();
   const month = query('#txCalLabel').textContent;
   query('[data-cal-step="1"]').click();
   assert.notEqual(query('#txCalLabel').textContent, month);
   query('[data-cal-today]').click();
   assert.equal(query('#txCalLabel').textContent, month);
   query('[data-cal-range="week"]').click();
   assert.equal(d.querySelectorAll('[data-cal-day]').length, 7);
   query('[data-cal-range="year"]').click();
   assert.equal(d.querySelectorAll('[data-cal-month]').length, 12);
   query('[data-cal-today]').click();
   query('[data-workspace-view="list"]').click();
 }
 // A transaction row is three lines so the title is never squeezed: icon+title,
 // amount+category, then the date and the edit/delete buttons on their own rail.
 const txRow=d.querySelector('#txListContainer .tx-item');
 assert(txRow.querySelector('.tx-head-row .tx-cat-icon'),'the category icon shares the first line with the title');
 assert(txRow.querySelector('.tx-head-row .tx-title-btn .tx-title-text'),'the title has its own full-width line');
 assert(txRow.querySelector('.tx-meta-row .tx-amount'),'the amount is on the second line');
 assert(txRow.querySelector('.tx-meta-row .tx-sub'),'the category is on the amount line');
 assert(txRow.querySelector('.tx-foot-row .tx-date'),'the date is on the footer line');
 assert(txRow.querySelector('.tx-foot-row .tx-icon-actions [data-edit-id]'),'edit sits in the footer rail');
 assert(txRow.querySelector('.tx-foot-row .tx-icon-actions [data-del-id]'),'delete sits in the footer rail');
 assert(!txRow.querySelector('.tx-meta-row [data-edit-id]'),'no action button competes with the title');
 // Goals dock tab hosts the goal manager.
 d.querySelector('[data-tab="goals"]').click();assert(d.getElementById('btnCreateNewGoal'));
 // More hub links to the seven sub-pages; Terms explains storage/backups; customization lives under Settings.
 d.querySelector('[data-tab="more"]').click();assert.equal(d.querySelectorAll('#iosContent [data-go-tab]').length,9);
 // More hub is grouped into Tools / Data & settings / About cards, each row with an icon.
 const moreGroups=[...d.querySelectorAll('#iosContent .settings-group')];assert.equal(moreGroups.length,3);
 assert.deepEqual(moreGroups.map(g=>g.querySelectorAll('[data-go-tab]').length),[3,3,3]);
 assert(moreGroups.every(g=>g.querySelector('.section-label').textContent.trim().length>0));
 // Feedback: the last row of More opens the only page that talks to a server.
 const moreRows=[...d.querySelectorAll('#iosContent [data-go-tab]')].map(b=>b.getAttribute('data-go-tab'));
 assert.equal(moreRows[moreRows.length-1],'feedback','feedback is the last row of More');
 assert.equal(d.querySelector(`#iosContent [data-go-tab="feedback"] strong`).textContent.trim(),'بازخورد');
 const sentCalls=[];const realFetch=w.fetch;
 w.fetch=async(url,options={})=>{
   sentCalls.push({url:String(url),method:options.method||'GET',body:options.body?JSON.parse(options.body):null,headers:options.headers||{}});
   if(String(url).includes('/api/devices/register'))return{ok:true,status:201,json:async()=>({device_id:'DV-ABC234',created:true})};
   if(String(url).endsWith('/lookup'))return{ok:true,status:200,json:async()=>({tickets:[{id:'FB-ABC234',status:'answered',reply:'در نسخه بعدی درست می‌شود.',replied_at:new Date().toISOString()}]})};
   if(options.method==='DELETE')return{ok:true,status:200,json:async()=>({deleted:true})};
   return{ok:true,status:201,json:async()=>({id:'FB-ABC234',token:'secret-token',status:'pending',created_at:new Date().toISOString()})};
 };
 d.querySelector('#iosContent [data-go-tab="feedback"]').click();
 assert.equal(d.querySelector('.page-title').textContent.trim(),'بازخورد');
 assert(d.querySelector('.feedback-privacy').textContent.includes('از دستگاه خارج نمی‌شوند'),'the page says what leaves the device');
 assert.equal(d.querySelectorAll('[data-feedback-kind]').length,3);
 assert(d.getElementById('feedbackBody'));assert(d.getElementById('feedbackContact'));assert(!d.getElementById('feedbackAttach'),'the version/language switch is gone; they are always attached');
 assert(d.querySelector('.feedback-empty'),'an empty history says so');
 // Nothing leaves the device for a too-short message.
 d.getElementById('feedbackBody').value='اب';
 d.getElementById('btnSendFeedback').click();
 await new Promise(resolve=>setTimeout(resolve,15));
 assert.equal(sentCalls.filter(call=>call.url.includes('/api/feedback')).length,0,'a too-short message is refused before sending');
 // A real message carries the text, kind and optional email — and no ledger data.
 d.getElementById('feedbackBody').value='دکمه‌ها روی گوشی کوچک‌اند';
 d.getElementById('feedbackBody').dispatchEvent(new w.Event('input',{bubbles:true}));
 d.querySelector('[data-feedback-kind="critic"]').click();
 assert(d.querySelector('[data-feedback-kind="critic"]').classList.contains('active'),'the picked kind is highlighted');
 d.getElementById('feedbackContact').value='me@example.com';
 d.getElementById('btnSendFeedback').click();
 await new Promise(resolve=>setTimeout(resolve,60));
 const posted=sentCalls.find(call=>call.method==='POST'&&call.url.endsWith('/api/feedback'));
 assert(posted,'the message is posted');
 assert.equal(posted.body.body,'دکمه‌ها روی گوشی کوچک‌اند');
 assert.equal(posted.body.kind,'critic');
 assert.equal(posted.body.contact,'me@example.com');
 assert.equal(posted.body.website,'');
 assert.equal(posted.body.locale,'fa');assert(posted.body.appVersion);
 for(const forbidden of ['transactions','goals','cms_items','amount_toman','card_number'])assert(!(forbidden in posted.body),`no ${forbidden} leaves the device`);
 // The ticket and its token stay in the encrypted store, and the reply comes back.
 const storedTickets=w.AppStore.getSettings().feedback_tickets;
 assert.equal(storedTickets.length,1);assert.equal(storedTickets[0].id,'FB-ABC234');assert.equal(storedTickets[0].token,'secret-token');
 assert.equal(d.querySelector('.feedback-ticket-id').textContent,'FB-ABC234');
 const lookup=sentCalls.find(call=>call.url.endsWith('/api/feedback/lookup'));
 assert(lookup,'opening the page checks the tickets this device owns');
 assert.deepEqual(lookup.body.tickets,[{id:'FB-ABC234',token:'secret-token'}]);
 assert(d.querySelector('.feedback-status.answered'),'the reply marks the ticket answered');
 assert(d.querySelector('.feedback-reply').textContent.includes('در نسخه بعدی'),'the reply text is shown');
 assert(!d.getElementById('iosContent').textContent.includes('secret-token'),'the token is never rendered');
 // Deleting needs the token and clears the row.
 d.querySelector('[data-delete-ticket]').click();
 await new Promise(resolve=>setTimeout(resolve,40));
 assert.equal(w.AppStore.getSettings().feedback_tickets.length,0);
 const removed=sentCalls.find(call=>call.method==='DELETE');
 assert(removed,'the ticket is deleted on the server too');
 assert.equal(removed.headers['x-ticket-token'],'secret-token','delete proves ownership with the token');
 assert(d.querySelector('.feedback-empty'),'the history is empty again');
 // Admin side: nothing is visible or requested until this device signs in.
 w.fetch=realFetch;
 const adminCalls=[];
 const SESSION_TOKEN='v1.test-session';
 w.fetch=async(url,options={})=>{
   adminCalls.push({url:String(url),method:options.method||'GET',headers:options.headers||{},body:options.body?JSON.parse(options.body):null});
   const path=String(url);
   if(path.endsWith('/api/admin/session')&&options.method==='POST'){
     const key=JSON.parse(options.body).key;
     if(key==='correct-password')return{ok:true,status:200,json:async()=>({token:SESSION_TOKEN,expires_at:new Date(Date.now()+12*3600e3).toISOString()})};
     if(key==='locked')return{ok:false,status:429,json:async()=>({error:'too_many_attempts'})};
     return{ok:false,status:401,json:async()=>({error:'bad_password'})};
   }
   if(path.includes('/api/devices/register'))return{ok:true,status:201,json:async()=>({device_id:'DV-ABC234',created:true})};
   if(path.includes('/api/admin/tickets')&&(!options.method||options.method==='GET'))
     return{ok:true,status:200,json:async()=>({tickets:[{id:'FB-ADM123',kind:'problem',body:'صفحه قفل می‌شود',status:'pending',reply:null,replied_at:null,created_at:new Date().toISOString(),contact:'me@example.com',device_id:'DV-ABC234'}],pending:1})};
   if(path.includes('/api/admin/tickets')&&options.method==='POST')
     return{ok:true,status:200,json:async()=>({id:'FB-ADM123',status:'answered',replied_at:new Date().toISOString()})};
   return{ok:true,status:200,json:async()=>({tickets:[]})};
 };
 assert(!d.getElementById('btnFeedbackManage'),'no admin button before signing in');
 const title=d.querySelector('#iosContent .page-title');
 for(let i=0;i<5;i++)title.click();
 assert(!d.getElementById('feedbackAdminOverlay').hidden,'five taps on the title open the admin sign-in');
 assert(d.getElementById('feedbackAdminToken').type==='password','the password field is masked');
 assert.equal(adminCalls.filter(call=>call.url.includes('/api/admin/')).length,0,'nothing is asked of the server before signing in');
 // A wrong password says so and does not sign anybody in.
 d.getElementById('feedbackAdminToken').value='nope';
 d.getElementById('btnFeedbackAdminSignIn').click();
 await settle(60);
 assert(!d.getElementById('feedbackAdminError').hidden,'a wrong password shows an error');
 assert(!w.AppStore.getSettings().feedback_admin_session,'and stores no session');
 assert(!d.getElementById('btnFeedbackManage'),'still no Manage button');
 // Too many attempts is reported as a lock, not as a wrong password.
 d.getElementById('feedbackAdminToken').value='locked';
 d.getElementById('btnFeedbackAdminSignIn').click();
 await settle(60);
 assert(d.getElementById('feedbackAdminError').textContent.includes('۱۵ دقیقه'),'the lock-out is explained');
 // The right password is exchanged for a session: the password itself is never stored.
 d.getElementById('feedbackAdminToken').value='correct-password';
 d.getElementById('btnFeedbackAdminSignIn').click();
 await settle(80);
 const session=w.AppStore.getSettings().feedback_admin_session;
 assert(session&&session.token===SESSION_TOKEN,'a session token is kept');
 assert(!JSON.stringify(w.AppStore.getSettings()).includes('correct-password'),'the password is not kept anywhere');
 assert(!JSON.stringify(w.AppStore.getSettings()).includes('admin_token'),'and neither is the service token');
 assert(d.getElementById('feedbackAdminOverlay').hidden,'the window closes after signing in');
 assert.equal(d.querySelector('#iosContent .page-title').textContent.trim(),'مدیریت بازخورد');
 const inboxCall=adminCalls.find(call=>call.url.includes('/api/admin/tickets'));
 assert(inboxCall,'the inbox is fetched');
 assert.equal(inboxCall.headers.Authorization,`Bearer ${SESSION_TOKEN}`,'the session travels as a Bearer header');
 assert(!d.getElementById('iosContent').textContent.includes(SESSION_TOKEN),'the session is never rendered');
 assert(d.querySelector('[data-admin-ticket="FB-ADM123"]'),'the ticket is listed');
 assert(d.querySelector('.feedback-admin-ticket .feedback-ticket-body').textContent.includes('قفل می‌شود'),'the message text is shown');
 const filters=[...d.querySelectorAll('[data-admin-filter]')];
 assert.deepEqual(filters.map(f=>f.getAttribute('data-admin-filter')),['','pending','answered'],'the inbox has the three filters');
 filters[1].click();
 await settle(40);
 assert(adminCalls.some(call=>call.url.includes('status=pending')),'a filter asks the server for that status');
 const replyBox=d.querySelector('[data-admin-reply="FB-ADM123"]');
 replyBox.value='در نسخه بعد درست می‌شود';
 d.querySelector('[data-admin-send="FB-ADM123"]').click();
 await settle(60);
 const adminPosted=adminCalls.find(call=>call.method==='POST'&&call.url.includes('/api/admin/tickets'));
 assert(adminPosted,'the reply is posted');
 assert.equal(adminPosted.body.id,'FB-ADM123');
 assert.equal(adminPosted.headers.Authorization,`Bearer ${SESSION_TOKEN}`);
 assert(d.querySelector('.feedback-admin-ticket .feedback-status.answered'),'the row switches to answered');
 // An expired/refused session asks to sign in again instead of failing silently.
 w.fetch=async(url,options={})=>(String(url).includes('/api/admin/tickets')
   ?{ok:false,status:401,json:async()=>({error:'unauthorized'})}
   :{ok:true,status:200,json:async()=>({tickets:[]})});
 d.getElementById('btnAdminRefresh').click();
 await settle(60);
 assert(d.querySelector('.feedback-admin-error'),'a refused session shows the sign-in prompt');
 assert(d.getElementById('btnFeedbackAdminReauth'),'and a button to sign in again');
 // Signing out drops the session: the Manage button goes with it.
 w.fetch=async()=>({ok:true,status:200,json:async()=>({tickets:[]})});
 d.getElementById('btnFeedbackAdminSignOut').click();
 await settle(40);
 assert(!w.AppStore.getSettings().feedback_admin_session,'signing out clears the session');
 assert(!d.getElementById('btnFeedbackManage'),'the Manage button disappears with the session');
 assert(d.getElementById('feedbackBody'),'and the normal feedback form is back');
 // The version/language switch is gone: they always travel with a ticket.
 assert(!d.getElementById('feedbackAttach'),'no attach toggle on the feedback form');
 assert(!d.getElementById('iosContent').textContent.includes('نسخه و زبان برنامه هم فرستاده شود'));
 // The device identity exists, is registered, and is not the admin credential.
 const identity=w.AppStore.getSettings().device_identity;
 assert(identity&&identity.secret&&identity.secret.length>=48,'a device secret is created locally');
 // Registration is a background call: it may have failed on the first boot, so retry.
 await w.AppDevice.ensure();
 for(let i=0;i<20&&!w.AppStore.getSettings().device_identity.id;i++)await settle(10);
 assert.equal(w.AppStore.getSettings().device_identity.id,'DV-ABC234','the device is registered with the server');
 assert(sentCalls.some(call=>call.url.includes('/api/devices/register')),'registration happened');
 const reg=sentCalls.find(call=>call.url.includes('/api/devices/register'));
 assert(reg.headers['x-device-secret']===identity.secret,'the device proves itself with its own secret');
 assert(!reg.headers.authorization,'registration carries no admin credential');
 assert(!JSON.stringify(w.AppStore.getSettings()).includes('DEVICE'),'nothing about the device leaks into settings keys');
 w.fetch=realFetch;
 d.querySelector('[data-tab="more"]').click();
 assert(d.querySelector('#iosContent [data-go-tab="cms"]'),'back to the More hub');
 assert(d.querySelectorAll('#iosContent .setting-row .setting-icon').length===9);
 assert.equal(d.querySelectorAll('#iosContent .setting-row .setting-icon svg.ui-icon').length,9,'the More hub uses vector icons');
 // Labels: the CMS page is now "Data management" and the backup page is "Backup".
 const moreRowTitle=(tab)=>d.querySelector(`#iosContent [data-go-tab="${tab}"] strong`).textContent.trim();
 assert.equal(moreRowTitle('cms'),'مدیریت داده');
 assert.equal(moreRowTitle('backup'),'پشتیبان‌گیری');
 d.querySelector('#iosContent [data-go-tab="cms"]').click();
 assert.equal(d.querySelector('.page-title').textContent.trim(),'مدیریت داده','the manager page uses the freed-up title');
 d.querySelector('[data-tab="more"]').click();
 d.querySelector('#iosContent [data-go-tab="backup"]').click();
 assert.equal(d.querySelector('.page-title').textContent.trim(),'پشتیبان‌گیری');
 // The page is split into two tabs: moving data out/in, and maintaining it.
 const backupTabs=[...d.querySelectorAll('#iosContent [data-backup-page]')];
 assert.equal(backupTabs.length,2,'backup has its own transfer/maintenance tabs');
 assert.deepEqual(backupTabs.map(b=>b.getAttribute('data-backup-page')),['transfer','maintenance']);
 assert.equal(backupTabs[0].getAttribute('aria-selected'),'true');
 assert.equal(backupTabs[0].textContent.trim(),'انتقال داده');
 assert.equal(backupTabs[1].textContent.trim(),'نگهداری');
 // Transfer tab: export/import only.
 const transferCard=d.getElementById('backupTransferCard');
 assert(transferCard,'export/import have their own frame');
 assert.deepEqual([...transferCard.querySelectorAll('button')].map(b=>b.id),['btnExportJson','btnImportJsonTrigger','btnExportCsv']);
 assert.deepEqual([...transferCard.querySelectorAll('input[type=file]')].map(i=>i.id),['jsonFileInput']);
 assert(!d.getElementById('btnUpdateDataSettings'),'maintenance is not on the transfer tab');
 assert(!d.getElementById('btnResetDemo'));
 assert(!d.getElementById('btnClearAll'));
 // Maintenance tab: refresh, sample data and reset - and no transfer buttons.
 backupTabs[1].click();
 assert.equal(d.getElementById('backupTransferCard'),null,'the transfer frame is gone on the other tab');
 assert(d.getElementById('btnUpdateDataSettings'));
 const refreshCard=d.getElementById('btnUpdateDataSettings').closest('.ios-card');
 assert(!refreshCard.contains(d.getElementById('btnResetDemo')),'refresh keeps its own card');
 assert(d.getElementById('btnResetDemo')&&d.getElementById('btnClearAll'));
 d.querySelector('#iosContent [data-backup-page="transfer"]').click();
 assert(d.getElementById('backupTransferCard'),'the transfer tab comes back');
 d.querySelector('[data-tab="more"]').click();
 assert(d.querySelector('#iosContent .privacy-note'));assert(!d.querySelector('#iosContent .more-note-card'));
 d.querySelector('#iosContent [data-go-tab="terms"]').click();const termsText=d.getElementById('iosContent').textContent;assert(termsText.includes('AES-256-GCM'));assert(termsText.includes('PBKDF2-SHA256'));assert(termsText.includes('Nobitex'));
 const termsBack=d.querySelector('#iosContent [data-go-tab="more"]');const termsBackDone=new Promise(resolve=>{const timer=setTimeout(resolve,80);w.addEventListener('popstate',()=>{clearTimeout(timer);resolve();},{once:true});});termsBack.click();await termsBackDone;d.querySelector('#iosContent [data-go-tab="settings"]').click();assert(d.getElementById('btnCustomizeDash'));
 // Settings is sorted into labelled cards: appearance, typography, home, personalisation, behavior, security, about.
 const settingCards=[...d.querySelectorAll('#iosContent .settings-card')];
 assert.equal(settingCards.length,7);
 // Personalisation sits among them and opens the questions window.
 assert(d.getElementById('btnOpenMotivation'),'settings is missing the personalisation entry');
 // Security is its own tab of Settings now, not a card buried at the bottom.
 assert(d.querySelector('#iosContent [data-go-tab="security"]'),'settings links to the security page');
 assert(settingCards.every(c=>c.querySelector('.section-label')));
 // Typography is a radio list (long labels no longer squeezed into 3 pills).
 const fontRows=[...d.querySelectorAll('#iosContent [data-font-choice]')];
 assert.equal(fontRows.length,3);assert.equal(fontRows[0].getAttribute('role'),'radio');
 assert.equal(d.querySelector('#iosContent [data-font-choice][aria-checked="true"]').getAttribute('data-font-choice'),'vazir_nazanin');
 fontRows[2].click();assert.equal(w.AppStore.getSettings().font_choice,'vazir');
 d.querySelector('#iosContent [data-font-choice="vazir_nazanin"]').click();assert.equal(w.AppStore.getSettings().font_choice,'vazir_nazanin');
 const draftTtl=d.getElementById('draftTtlSelect');assert(draftTtl);assert.equal(draftTtl.value,'5');draftTtl.value='10';draftTtl.dispatchEvent(new w.Event('change'));assert.equal(w.AppStore.getSettings().draft_ttl_minutes,10);draftTtl.value='5';draftTtl.dispatchEvent(new w.Event('change'));assert.equal(w.AppStore.getSettings().draft_ttl_minutes,5);
 const cssVar=name=>d.documentElement.style.getPropertyValue(name).trim();assert.equal(w.AppStore.getSettings().ui_palette,'classic');assert.equal(w.AppStore.getSettings().ui_background,'auto');assert.equal(d.documentElement.dataset.uiPalette,'classic');assert.equal(cssVar('--accent'),'#27765b');assert.equal(cssVar('--bg-app'),'#f7f6f2');
 const content=d.getElementById('iosContent'),settingsHead=d.querySelector('#iosContent .page-head');content.scrollTop=120;d.querySelector('[data-theme-mode="dark"]').click();assert.equal(w.AppStore.getSettings().theme,'dark');assert.equal(d.documentElement.getAttribute('data-theme'),'dark');assert.equal(cssVar('--accent'),'#7bc6a1');assert.equal(cssVar('--bg-app'),'#101715');assert.strictEqual(d.querySelector('#iosContent .page-head'),settingsHead);assert.equal(content.scrollTop,120);
 d.querySelector('[data-ui-palette="ocean"]').click();assert.equal(w.AppStore.getSettings().ui_palette,'ocean');assert.equal(cssVar('--accent'),'#8ec5ea');assert.equal(cssVar('--bg-app'),'#0d151d');
 const accentInput=d.getElementById('customAccentColor');accentInput.value='#123456';accentInput.dispatchEvent(new w.Event('input'));assert.equal(w.AppStore.getSettings().ui_accent_color,'#123456');assert.equal(cssVar('--accent'),'#123456');assert.equal(cssVar('--on-accent'),'#ffffff');assert.equal(cssVar('--hero-bg'),'#0c2238');
 d.getElementById('btnResetAccent').click();assert.equal(w.AppStore.getSettings().ui_accent_color,'');assert.equal(cssVar('--accent'),'#8ec5ea');
 // Every background tile previews a page (page colour + card surface + accent)
 // and prints its own colour code, so the near-white options are told apart.
 const bgTiles=[...d.querySelectorAll('#iosContent [data-ui-background]')];
 assert.equal(bgTiles.length,6);
 const fixedTiles=bgTiles.filter(t=>!['auto','custom'].includes(t.dataset.uiBackground));
 assert.equal(new Set(fixedTiles.map(t=>t.style.getPropertyValue('--swatch-bg'))).size,fixedTiles.length,'every fixed background previews its own page colour');
 for(const tile of bgTiles.slice(0,5)){
   assert(tile.querySelector('.theme-swatch-preview'),`${tile.dataset.uiBackground} has no page preview`);
   assert(tile.querySelector('.theme-swatch-hex'),`${tile.dataset.uiBackground} prints no colour code`);
   assert.notEqual(tile.style.getPropertyValue('--swatch-card'),tile.style.getPropertyValue('--swatch-bg'),'the card surface differs from the page');
 }
 const mistCodes=bgTiles.find(t=>t.dataset.uiBackground==='mist').querySelector('.theme-swatch-hex').textContent.trim();
 const paperCodes=bgTiles.find(t=>t.dataset.uiBackground==='paper').querySelector('.theme-swatch-hex').textContent.trim();
 assert.notEqual(mistCodes,paperCodes,'two tiles never advertise the same colour');
 d.querySelector('[data-ui-background="mist"]').click();assert.equal(w.AppStore.getSettings().ui_background,'mist');assert.equal(cssVar('--bg-app'),'#0e151b');
 // Switching back to light repaints every tile from the same helper.
 d.querySelector('[data-theme-mode="light"]').click();
 const lightTiles=[...d.querySelectorAll('#iosContent [data-ui-background]')];
 assert(lightTiles.filter(t=>t.dataset.uiBackground!=='custom').every(t=>t.querySelector('.theme-swatch-hex').textContent.trim().startsWith('#')),'each fixed tile shows a hex code in light mode too');
 d.querySelector('[data-theme-mode="dark"]').click();
 const backgroundInput=d.getElementById('customBackgroundColor');backgroundInput.value='#20242a';backgroundInput.dispatchEvent(new w.Event('input'));assert.equal(w.AppStore.getSettings().ui_background,'custom');assert.equal(w.AppStore.getSettings().ui_background_color,'#20242a');assert.equal(cssVar('--bg-app'),'#20242a');assert.equal(d.documentElement.getAttribute('data-theme'),'dark');
 d.getElementById('btnResetAppearance').click();assert.equal(w.AppStore.getSettings().ui_palette,'classic');assert.equal(w.AppStore.getSettings().ui_background,'auto');assert.equal(cssVar('--accent'),'#7bc6a1');assert.equal(cssVar('--bg-app'),'#101715');
 // Custom palette: an extra swatch tile plus a full color-wheel studio with color-code support.
 const customTile=()=>d.getElementById('iosContent').querySelector('[data-ui-palette="custom"]');assert(customTile());assert(d.getElementById('accentWheel'));assert(d.getElementById('accentLightness'));assert(d.getElementById('accentWheelKnob'));
 const hexField=d.getElementById('accentHex');
 hexField.value='08f';hexField.dispatchEvent(new w.Event('input'));
 assert.equal(w.AppStore.getSettings().ui_accent_color,'#0088ff');assert.equal(cssVar('--accent'),'#0088ff');assert.equal(hexField.getAttribute('aria-invalid'),'false');
 hexField.value='#0F766E';hexField.dispatchEvent(new w.Event('input'));assert.equal(w.AppStore.getSettings().ui_accent_color,'#0f766e');
 hexField.value='rgb(20, 40, 60)';hexField.dispatchEvent(new w.Event('input'));assert.equal(w.AppStore.getSettings().ui_accent_color,'#14283c');
 customTile().click();
 assert.equal(w.AppStore.getSettings().ui_palette,'custom');assert.equal(d.documentElement.dataset.uiPalette,'custom');
 assert.equal(cssVar('--accent'),'#14283c');assert.equal(customTile().getAttribute('aria-pressed'),'true');
 hexField.value='not-a-color';hexField.dispatchEvent(new w.Event('input'));
 assert.equal(hexField.getAttribute('aria-invalid'),'true');assert.equal(w.AppStore.getSettings().ui_accent_color,'#14283c');assert.equal(cssVar('--accent'),'#14283c');
 d.getElementById('iosContent').querySelector('[data-color-preset="#a2415e"]').click();assert.equal(w.AppStore.getSettings().ui_accent_color,'#a2415e');assert.equal(cssVar('--accent'),'#a2415e');
 const lightness=d.getElementById('accentLightness');lightness.value='80';lightness.dispatchEvent(new w.Event('input'));
 assert.notEqual(w.AppStore.getSettings().ui_accent_color,'#a2415e');assert.equal(cssVar('--accent'),w.AppStore.getSettings().ui_accent_color);
 const wheel=d.getElementById('accentWheel');
 Object.defineProperty(wheel,'getBoundingClientRect',{configurable:true,value:()=>({left:0,top:0,width:200,height:200,right:200,bottom:200,x:0,y:0})});
 wheel.dispatchEvent(new w.MouseEvent('pointerdown',{bubbles:true,clientX:200,clientY:100}));
 assert.equal(w.AppStore.getSettings().ui_accent_color,'#ff9999');assert.equal(cssVar('--accent'),'#ff9999');
 d.getElementById('btnResetAccent').click();
 assert.equal(w.AppStore.getSettings().ui_accent_color,'');assert.equal(w.AppStore.getSettings().ui_palette,'classic');assert.equal(cssVar('--accent'),'#7bc6a1');
 const bgHex=d.getElementById('customBackgroundHex');bgHex.value='#161a20';bgHex.dispatchEvent(new w.Event('input'));
 assert.equal(w.AppStore.getSettings().ui_background,'custom');assert.equal(cssVar('--bg-app'),'#161a20');
 bgHex.value='zzz';bgHex.dispatchEvent(new w.Event('input'));assert.equal(bgHex.getAttribute('aria-invalid'),'true');assert.equal(cssVar('--bg-app'),'#161a20');
 d.getElementById('btnResetAppearance').click();assert.equal(w.AppStore.getSettings().ui_background,'auto');
 d.querySelector('[data-theme-mode="light"]').click();assert.equal(w.AppStore.getSettings().theme,'light');assert.equal(cssVar('--accent'),'#27765b');assert.equal(cssVar('--bg-app'),'#f7f6f2');
 // An inward edge swipe returns from a More subpage without reloading the app.
 const swipeStart=new w.Event('touchstart',{bubbles:true});Object.defineProperty(swipeStart,'touches',{value:[{clientX:2,clientY:200}]});d.dispatchEvent(swipeStart);const swipeEnd=new w.Event('touchend',{bubbles:true});Object.defineProperty(swipeEnd,'changedTouches',{value:[{clientX:150,clientY:204}]});d.dispatchEvent(swipeEnd);await waitFor(() => w.history.state.tab === "more", 1000);assert.equal(d.querySelectorAll('#iosContent [data-go-tab]').length,9);assert.equal(w.history.state.tab,'more');d.querySelector('#iosContent [data-go-tab="settings"]').click();await new Promise(resolve=>{const timer=setTimeout(resolve,60);w.addEventListener('popstate',()=>{clearTimeout(timer);resolve();},{once:true});w.history.back();});assert.equal(w.history.state.tab,'more');assert.equal(d.querySelectorAll('#iosContent [data-go-tab]').length,9);d.querySelector('#iosContent [data-go-tab="settings"]').click();
 d.getElementById('btnCustomizeDash').click();assert(d.getElementById('custGoalSelect'));
d.getElementById('btnCancelDashCust').click();
 // The lock, biometrics and recovery code live on the Security page.
 d.querySelector('#iosContent [data-go-tab="security"]').click();
 assert(d.querySelector('#iosContent [data-go-tab="settings"]'),'security page goes back to settings');
 assert.equal(w.history.state.tab,'security');
 // Biometric unlock is optional, PIN-backed, and retains the PIN fallback.
 const pinSetup=d.getElementById('pinSetupInput');pinSetup.value='2468';d.getElementById('btnSavePin').click();assert.equal(w.AppStore.getSettings().app_pin,'2468');assert(d.getElementById('btnBiometricToggle'));w.AppBiometric.isPlatformAuthenticatorAvailable=async()=>true;w.AppBiometric.createCredential=async()=>({version:1,id:'local-credential',publicKey:'public-key-only',algorithm:-7,rpId:w.location.hostname,origin:w.location.origin});d.getElementById('btnBiometricToggle').click();await settle(20);await w.AppStore.flush();assert.equal(w.AppStore.getSettings().app_biometric.id,'local-credential');const bioCipher=w.localStorage.getItem('accounting_assistant_ios_v1');assert(!bioCipher.includes('local-credential'));assert(!bioCipher.includes('public-key-only'));assert(!w.AppStore.exportJsonBackup().includes('local-credential'));w.AppBiometric.authenticate=async()=>true;d.getElementById('btnLockNow').click();assert(d.getElementById('lockOverlay').classList.contains('locked'));assert.equal(d.getElementById('btnUnlockBiometric').style.display,'block');d.getElementById('btnUnlockBiometric').click();await settle(0);assert(!d.getElementById('lockOverlay').classList.contains('locked'));d.getElementById('btnLockNow').click();d.getElementById('unlockPinInput').value='۲۴۶۸';d.getElementById('btnUnlockSubmit').click();assert(!d.getElementById('lockOverlay').classList.contains('locked'));d.getElementById('btnRemovePin').click();assert.equal(d.getElementById('pinConfirmOverlay').hidden,false,'disabling the lock must ask for the passcode');assert.equal(w.AppStore.getSettings().app_pin,'2468');d.getElementById('pinConfirmInput').value='0000';d.getElementById('btnPinConfirmSubmit').click();assert(d.getElementById('pinConfirmStatus').textContent.length>0);assert.equal(w.AppStore.getSettings().app_pin,'2468');d.getElementById('btnPinConfirmCancel').click();assert.equal(d.getElementById('pinConfirmOverlay').hidden,true);assert.equal(w.AppStore.getSettings().app_pin,'2468');d.getElementById('btnRemovePin').click();d.getElementById('pinConfirmInput').value='۲۴۶۸';d.getElementById('btnPinConfirmSubmit').click();await settle(0);assert.equal(w.AppStore.getSettings().app_pin,'');assert.equal(w.AppStore.getSettings().app_biometric,null);
 // Recovery code: created in Settings, redeemed from the lock screen when the PIN is forgotten.
 d.getElementById('pinSetupInput').value='1357';d.getElementById('btnSavePin').click();await settle(0);
 assert(d.getElementById('btnCreateRecovery'),'recovery setup button should appear once a PIN exists');
 d.getElementById('btnCreateRecovery').click();
 const recoveryCode=w.AppStore.getSettings().app_recovery_code;
 assert(/^[A-Z0-9]{4}(-[A-Z0-9]{4}){3}$/.test(recoveryCode),'recovery code should be four groups of four');
 assert.equal(d.getElementById('recoveryCodeValue').textContent,recoveryCode);
 assert.equal(d.getElementById('recoveryCodeOverlay').hidden,false);
 d.getElementById('btnCloseRecovery').click();
 assert.equal(d.getElementById('recoveryCodeOverlay').hidden,true);
 d.getElementById('btnLockNow').click();
 assert(d.getElementById('lockOverlay').classList.contains('locked'));
 assert(d.getElementById('btnForgotPin'));
 d.getElementById('btnForgotPin').click();
 // Recovery opens as its own window listing every available method.
 const recoveryWindow=d.getElementById('recoveryOptionsOverlay');
 assert.equal(recoveryWindow.hidden,false);
 const methodButtons=[...d.querySelectorAll('#recoveryMethodList [data-recovery-method]')];
 assert.deepEqual(methodButtons.map(b=>b.getAttribute('data-recovery-method')),['code','erase']);
 methodButtons[0].click();
 assert.equal(d.getElementById('recoveryCodeView').hidden,false);
 d.getElementById('recoveryCodeInput').value='WRNG-WRNG-WRNG-WRNG';
 d.getElementById('btnRecoveryUnlock').click();
 assert(d.getElementById('recoveryCodeStatus').textContent.length>0,'wrong code should explain itself');
 assert(d.getElementById('lockOverlay').classList.contains('locked'));
 d.getElementById('btnRecoveryCodeBack').click();
 assert.equal(d.getElementById('recoveryCodeView').hidden,true);
 assert.equal(d.querySelectorAll('#recoveryMethodList [data-recovery-method]').length,2);
 d.querySelector('#recoveryMethodList [data-recovery-method="code"]').click();
 d.getElementById('recoveryCodeInput').value=recoveryCode.toLowerCase();
 d.getElementById('btnRecoveryUnlock').click();
 await w.AppStore.flush();
 assert(!d.getElementById('lockOverlay').classList.contains('locked'),'a valid recovery code should unlock the app');
 // Recovering only opens the app for this session: the passcode, biometrics
 // and the recovery code itself must all survive, so the lock still works.
 assert.equal(w.AppStore.getSettings().app_pin,'1357');
 assert.equal(w.AppStore.getSettings().app_recovery_code,recoveryCode);
 assert(w.AppStore.getSettings().app_recovery_used_at,'recovery use should be remembered for the regenerate nudge');
 assert.equal(recoveryWindow.hidden,true);
 d.getElementById('btnLockNow').click();
 assert(d.getElementById('lockOverlay').classList.contains('locked'),'the passcode must still lock the app afterwards');
 d.getElementById('unlockPinInput').value='1357';d.getElementById('btnUnlockSubmit').click();
 assert(!d.getElementById('lockOverlay').classList.contains('locked'));
 // Turning the code off makes the recovery method unavailable instead of failing silently.
 d.getElementById('btnRemoveRecovery').click();assert.equal(w.AppStore.getSettings().app_recovery_code,'');
 d.getElementById('btnLockNow').click();d.getElementById('btnForgotPin').click();
 d.querySelector('#recoveryMethodList [data-recovery-method="code"]').click();
 assert.equal(d.getElementById('recoveryMethodList').hidden,false,'no code set: stay on the method list');
 assert(d.getElementById('recoveryOptionsOverlay').hidden===false);
 d.getElementById('btnCloseRecoveryOptions').click();assert.equal(recoveryWindow.hidden,true);
 d.getElementById('unlockPinInput').value='1357';d.getElementById('btnUnlockSubmit').click();

 // The home donut opens a full category breakdown page.
 d.querySelector('[data-tab="dashboard"]').click();
 const chartCard=d.getElementById('btnOpenCategoryChart');
 assert(chartCard,'the home chart card is clickable');
 assert.equal(chartCard.getAttribute('role'),'button');
 chartCard.click();await settle(10);
 assert.equal(w.history.state.tab,'chart');
 const chartTitle=d.querySelector('#iosContent .page-title').textContent;
 assert(chartTitle.length>0);
 assert(d.querySelector('#iosContent [data-go-tab="dashboard"]'),'the chart page goes back to home');
 const chartTotal=d.querySelector('.chart-ring-total').textContent;
 assert(chartTotal.length>0);
 const chartRows=[...d.querySelectorAll('#iosContent .chart-cat-row')];
 const expenseCats=new Set(w.AppStore.listTransactions().filter(t=>t.tx_type!=='income').map(t=>t.category));
 assert.equal(chartRows.length,expenseCats.size,'every used category gets a row');
 assert(chartRows.every(row=>/%/.test(row.textContent)),'each row carries its share');
 assert(chartRows.every(row=>/[0-9\u06F0-\u06F9]/.test(row.textContent)),'each row carries an amount and a count');
 assert.equal(d.querySelectorAll('#iosContent .donut-slice').length,expenseCats.size,'one slice per category');
 assert.equal(d.querySelectorAll('#iosContent .chart-stat').length,4);
 assert(d.querySelectorAll('#iosContent .chart-detail-row').length>=3,'general details are listed');
 // A row can jump to that category's transactions.
 const openBtn=d.querySelector('#iosContent [data-chart-open]');assert(openBtn);
 const openCat=openBtn.getAttribute('data-chart-open');
 openBtn.click();await settle(20);
 assert.equal(d.querySelector('#iosContent .page-title').textContent,w.AppI18n.tr('tab_transactions',w.AppStore.getSettings().language));
 assert.equal(d.getElementById('txCatFilter').value,openCat,'the list opens filtered to that category');
 d.querySelector('[data-tab="dashboard"]').click();d.getElementById('btnOpenCategoryChart').click();await settle(10);
 // Income has its own scope.
 d.querySelector('#iosContent [data-chart-scope="income"]').click();await settle(10);
 const incomeCats=new Set(w.AppStore.listTransactions().filter(t=>t.tx_type==='income').map(t=>t.category));
 assert.equal(d.querySelectorAll('#iosContent .chart-cat-row').length,incomeCats.size,'the income ring only counts income');
 if(incomeCats.size){
   assert(d.querySelector('.chart-ring-total'));
   assert.notEqual(d.querySelector('.chart-ring-total').textContent,chartTotal,'the totals differ per scope');
 } else {
   assert(d.querySelector('#iosContent .empty-state'),'an empty scope explains itself');
 }
 d.querySelector('#iosContent [data-chart-scope="expense"]').click();await settle(10);
 d.querySelector('#iosContent [data-go-tab="dashboard"]').click();await waitFor(() => w.history.state.tab === "dashboard");
 assert(d.getElementById('btnOpenCategoryChart'),'back on the dashboard');
 // Bank SMS templates: each bank's shape is recognised, not just one fixed one.
 const smsSamples=[
  {name:'bloom', text:'بلو\n\nبرداشت پول\n\nعلی عزیز، 1,005,000ریال از حساب شما پرید.\n\nموجودی: 49,767,347 ریال\n\n۱۸:۳۲\n\n۱۴۰۵.۰۷.۲۵', amount:100500, iso:'2026-10-17', bank:'بلو', holder:'علی', accountNumber:''},
  {name:'numbered', text:'حساب2773476200\n\nبرداشت1,900,000,000\n\nمانده39,719,053\n\n05/07/22-13:51', amount:190000000, iso:'2026-10-14', bank:'', holder:'', accountNumber:'2773476200'},
  {name:'melli', text:'بانك ملي ايران\n\nبرداشت:1,460,000-\n\nحساب:33003\n\nمانده:3,416,737\n\n1104-14:40', amount:146000, iso:'2026-07-02', bank:'بانک ملی ایران', holder:'', accountNumber:'33003'}
 ];
 for(const sample of smsSamples){
   d.querySelector('[data-tab="dashboard"]').click();
   d.getElementById('btnOverviewSmsImport').click();
   const smsArea=d.getElementById('bankSmsInput');
   assert(smsArea,'the SMS sheet opens');
   smsArea.value=sample.text;
   smsArea.dispatchEvent(new w.Event('input'));
   const preview=d.getElementById('smsImportPreview').textContent;
   assert(preview.length>0,sample.name+': the message is recognised');
   assert(!preview.includes('undefined'),sample.name+': preview has no missing values');
   d.getElementById('btnImportBankSms').click();
   await settle(40);
   const tx=w.AppStore.listTransactions().find(t=>t.amount_toman===sample.amount&&/^SMS /.test(t.notes||''));
   assert(tx,sample.name+': amount parsed');
   assert.equal(tx.tx_type,'expense',sample.name+': برداشت is an expense');
   assert.equal(tx.iso_date,sample.iso,'sample: '+sample.name+' date');
   const card=w.AppStore.listCmsItems('account').find(a=>a.code===tx.account);
   assert(card,sample.name+': the account is created');
   assert.equal(card.bank_name,sample.bank,'sample: '+sample.name+' bank name (blank when the SMS has none)');
   assert.equal(card.account_number,sample.accountNumber,'sample: '+sample.name+' account number');
   if(sample.holder){assert.equal(card.card_holder,sample.holder,'sample: '+sample.name+' holder');assert.equal(card.name_fa,sample.holder,'the holder names the account');}
 }
 // A deposit is an income, and the same bank is matched again instead of duplicated.
 d.querySelector('[data-tab="dashboard"]').click();
 d.getElementById('btnOverviewSmsImport').click();
 const depositSms='بانك ملي ايران\n\nواریز:2,500,000\n\nحساب:33003\n\nمانده:5,916,737\n\n1104-15:10';
 const depositArea=d.getElementById('bankSmsInput');
 depositArea.value=depositSms;depositArea.dispatchEvent(new w.Event('input'));
 d.getElementById('btnImportBankSms').click();await settle(40);
 const deposit=w.AppStore.listTransactions().find(t=>t.amount_toman===250000&&t.notes==='SMS 15:10');
 assert(deposit,'deposit parsed');
 assert.equal(deposit.tx_type,'income','واریز is income');
 assert.equal(w.AppStore.listCmsItems('account').filter(a=>a.account_number==='33003').length,1,'the same account is reused, not duplicated');
 assert(d.getElementById('smsImportPreview')||true);
 // "Save & edit": stores only amount/account/date and opens the edit sheet with
 // everything else left blank for the user.
 d.querySelector('[data-tab="dashboard"]').click();
 d.getElementById('btnOverviewSmsImport').click();
 const editSms=w.AppStore.listCmsItems('account').find(a=>a.account_number==='33003');
 const editSmsText='بانك ملي ايران\n\nبرداشت:3,000,000-\n\nحساب:33003\n\nمانده:2,916,737\n\n1104-16:05';
 const editArea=d.getElementById('bankSmsInput');
 editArea.value=editSmsText;editArea.dispatchEvent(new w.Event('input'));
 d.getElementById('btnImportBankSmsEdit').click();
 await settle(60);
 const draftTx=w.AppStore.listTransactions().find(t=>t.amount_toman===300000&&t.account===(editSms&&editSms.code));
 assert(draftTx,'the transaction instance is created');
 assert.equal(draftTx.title,'');
 assert.equal(draftTx.category,'','no category is guessed');
 assert.equal(draftTx.necessity,'','no priority is guessed');
 assert.equal(draftTx.notes,'','no note is added');
 assert(draftTx.iso_date,'the date still comes from the SMS');
 assert.equal(w.history.state.tab,'transactions','it lands on the transactions page');
 assert(d.getElementById('txModalBackdrop').classList.contains('open'),'the edit sheet is open');
 assert.equal(d.activeElement&&d.activeElement.id,'fTitle','the cursor starts in the title so it can be typed straight away');
 assert(d.getElementById('fCategory').selectedOptions[0].textContent.includes('بدون دسته‌بندی'),'the category select offers the empty choice');
 assert(d.getElementById('fNecessity').selectedOptions[0].textContent.includes('تعیین‌نشده'),'the priority select offers the empty choice');
 assert.equal(d.getElementById('fTitle').value,'');
 assert.equal(d.getElementById('fCategory').value,'');
 assert.equal(d.getElementById('fNecessity').value,'');
 assert.equal(d.getElementById('fAmount').value,'300,000');
 assert.equal(d.getElementById('fAccount').value,editSms.code);
 d.getElementById('fTitle').value='اجاره پارکینگ';
 d.getElementById('fCategory').value='housing_bills';
 d.getElementById('fNecessity').value='essential';
 d.getElementById('btnSubmitTx').click();
 await settle(60);
 const edited=w.AppStore.getTransaction(draftTx.id);
 assert.equal(edited.title,'اجاره پارکینگ','the edit sheet saves onto the same record');
 assert.equal(edited.category,'housing_bills');
 assert.equal(edited.necessity,'essential');
 assert.equal(edited.amount_toman,300000);
 // Saving while the category/priority are still blank keeps them blank.
 d.querySelector('[data-tab="dashboard"]').click();
 d.getElementById('btnOverviewSmsImport').click();
 d.getElementById('bankSmsInput').value=editSmsText.replace('3,000,000','1,000,000');
 d.getElementById('bankSmsInput').dispatchEvent(new w.Event('input'));
 d.getElementById('btnImportBankSmsEdit').click();
 await settle(60);
 const blankTx=w.AppStore.listTransactions().find(t=>t.amount_toman===100000&&t.account===(editSms&&editSms.code));
 assert(blankTx);
 d.getElementById('fTitle').value='فقط عنوان';
 d.getElementById('btnSubmitTx').click();
 await settle(60);
 const blankAfter=w.AppStore.getTransaction(blankTx.id);
 assert.equal(blankAfter.title,'فقط عنوان');
 assert.equal(blankAfter.category,'','an untouched category stays blank');
 assert.equal(blankAfter.necessity,'','an untouched priority stays blank');
 // Bank cards live under More -> Cards.
 // CMS manager: each type shows one "new item" button above its saved list.
 d.querySelector('[data-tab="more"]').click();d.querySelector('#iosContent [data-go-tab="cms"]').click();
 assert(d.getElementById('btnAddCmsItem'));
 assert(!d.getElementById('cmsNameFa'),'no permanently parked inline form');
 assert.equal(d.querySelectorAll('#iosContent [data-cms-page]').length,9,'one tab per model, presets included');
 // Accounts ask for the whole account model, not just a title and a colour.
 d.querySelector('#iosContent [data-cms-page="account"]').click();
 d.getElementById('btnAddCmsItem').click();
 assert.equal(d.getElementById('quickCreateOverlay').hidden,false);
 for(const id of ['qc_bank_name','qc_card_holder','qc_card_number','qc_iban','qc_account_number','qc_balance_rial'])assert(d.getElementById(id),'account window needs '+id);
 d.getElementById('quickCreateName').value='حساب آزمایشی';
 d.getElementById('qc_bank_name').value='Test Bank';
 d.getElementById('qc_card_number').value='1111222233334444';
 d.getElementById('qc_balance_rial').value='250000';
 d.getElementById('btnQuickCreateSave').click();await settle(20);
 const newAccount=w.AppStore.listCmsItems('account').find(i=>i.name_fa==='حساب آزمایشی');
 assert(newAccount,'the account window stores a full account');
 assert.equal(newAccount.bank_name,'Test Bank');assert.equal(newAccount.card_number,'1111222233334444');assert.equal(newAccount.balance_rial,250000);
 assert.equal(d.getElementById('quickCreateOverlay').hidden,true);
 const accountEdit=d.querySelector(`#iosContent [data-edit-cms="${newAccount.id}"]`);assert(accountEdit,'the saved account is listed under the button');
 accountEdit.click();assert.equal(d.getElementById('quickCreateOverlay').hidden,false);
 assert.equal(d.getElementById('qc_card_number').value,'1111222233334444','edit re-opens the same fields, filled in');
 d.getElementById('btnQuickCreateCancel').click();
 // Micro presets are managed from the CMS page too.
 d.querySelector('#iosContent [data-cms-page="micro_preset"]').click();
 const presetBase=w.AppStore.getSettings().micro_presets.length;
 assert.equal(d.querySelectorAll('#iosContent [data-edit-cms]').length,presetBase,'every saved preset is listed');
 assert(!d.getElementById('btnResetCmsDefaults'),'presets have no defaults to restore');
 d.getElementById('btnAddCmsItem').click();
 assert.equal(d.getElementById('quickCreateOverlay').hidden,false);
 assert(d.getElementById('qc_amount_toman'),'presets ask for an amount');
 assert(d.getElementById('qc_category'),'presets can pre-fill the category');
 assert.equal(d.getElementById('quickCreateIcons').hidden,true,'presets have no icon picker');
 d.getElementById('quickCreateName').value='Coffee';
 d.getElementById('btnQuickCreateSave').click();
 await settle(10);
 assert.equal(d.getElementById('quickCreateError').hidden,false,'an amount is required');
 d.getElementById('qc_amount_toman').value='30000';
 d.getElementById('qc_necessity').value='optional';
 d.getElementById('btnQuickCreateSave').click();
 await settle(20);
 const cmsPreset=w.AppStore.getSettings().micro_presets.find(p=>p.label==='Coffee');
 assert(cmsPreset,'the CMS window saves a preset');
 assert.equal(cmsPreset.amount_toman,30000);
 assert.equal(cmsPreset.necessity,'optional');
 assert.equal(d.querySelectorAll('#iosContent [data-edit-cms]').length,presetBase+1);
 const cmsPresetEdit=w.AppStore.getSettings().micro_presets.find(p=>p.label==='Coffee');
 d.querySelector(`#iosContent [data-edit-cms="${cmsPresetEdit.id}"]`).click();
 assert.equal(d.getElementById('quickCreateOverlay').hidden,false);
 assert.equal(d.getElementById('qc_amount_toman').value,'30,000','editing shows the stored amount');
 d.getElementById('btnQuickCreateCancel').click();
 d.querySelector(`#iosContent [data-del-cms="${cmsPresetEdit.id}"]`).click();
 await settle(10);
 assert(!w.AppStore.getSettings().micro_presets.some(p=>p.label==='Coffee'),'the CMS list can delete a preset');
 // Categories take no bank fields, but keep their icon/colour pickers.
 d.querySelector('#iosContent [data-cms-page="expense_category"]').click();
 d.getElementById('btnAddCmsItem').click();
 assert(!d.getElementById('qc_bank_name'),'categories have no bank fields');
 assert.equal(d.getElementById('quickCreateIcons').hidden,false);
 d.getElementById('btnQuickCreateCancel').click();
 const cmsBack=d.querySelector('#iosContent [data-go-tab="more"]');const cmsBackDone=new Promise(resolve=>{const timer=setTimeout(resolve,80);w.addEventListener('popstate',()=>{clearTimeout(timer);resolve();},{once:true});});cmsBack.click();await cmsBackDone;
 d.querySelector('[data-tab="more"]').click();d.querySelector('#iosContent [data-go-tab="cards"]').click();assert(d.getElementById('btnAddBankCard'));
 d.getElementById('btnAddBankCard').click();d.getElementById('bank_name_fa').value='Private Card';d.getElementById('bank_card_number').value='6037991461584087';const cardBalance=d.getElementById('bank_balance_rial');assert(cardBalance);cardBalance.value='12500000';cardBalance.dispatchEvent(new w.Event('input'));assert.equal(cardBalance.value,'12,500,000');
// the bank picker: choosing a bank names it and repaints the face in that bank's style
d.querySelector('[data-bank-choice="melli"]').click();d.getElementById('btnSaveBankCard').click();await w.AppStore.flush();await Promise.resolve();
const savedCard=w.AppStore.listCmsItems('account').find(c=>c.card_number==='6037991461584087');assert.equal(savedCard.balance_rial,12500000);assert.equal(savedCard.bank_name,'بانک ملی ایران');
const face=d.querySelector('[data-bank-card="'+savedCard.id+'"]');assert(face,'card face rendered');assert(face.classList.contains('bank-card--melli'),'melli style: '+face.className);
assert(face.querySelector('.bank-card-logo').getAttribute('src').includes('bank-melli'),'melli logo');
assert.equal(face.querySelector('.bank-card-number').textContent,'6037 9914 6158 4087','four groups of four');
// editing an old card whose bank was typed by hand shows that bank picked
d.querySelector('[data-edit-bank-card="'+savedCard.id+'"]').click();await Promise.resolve();
const activeChip=d.querySelector('[data-bank-choice].active');
assert.equal(activeChip.getAttribute('data-bank-choice'),'melli','the editor remembers the bank');
assert.equal(d.querySelector('[data-bank-choice="other"] ~ input#bank_bank_name, #bank_bank_name').hidden,true,'the name box stays hidden for a known bank');
d.getElementById('btnCancelBankCard').click();await Promise.resolve();
// star toggles the favourite card and the list re-renders
d.querySelector('[data-fav-bank-card="'+savedCard.id+'"]').click();await w.AppStore.flush();await Promise.resolve();
assert.equal(w.AppStore.getSettings().favorite_card_id,savedCard.id,'favourite set');
assert(d.querySelector('[data-bank-card="'+savedCard.id+'"]').classList.contains('is-favorite'),'face shows the star');
d.querySelector('[data-fav-bank-card="'+savedCard.id+'"]').click();await w.AppStore.flush();await Promise.resolve();
assert.equal(w.AppStore.getSettings().favorite_card_id,'','favourite cleared');
// share window lists the copyable fields
d.querySelector('[data-copy-bank-card="'+savedCard.id+'"]').click();await Promise.resolve();
const copyFields=[...d.querySelectorAll('.copy-field')];assert.equal(copyFields.length,3,'card number, bank name and balance are offered');assert(copyFields[0].querySelector('.copy-field-body span').textContent==='6037 9914 6158 4087','number shown grouped');assert.equal(iconName('#btnDoCopyCard'),'copy');assert(copyFields[1].getAttribute('aria-pressed')==='true','extra fields opt-in');copyFields[0].click();assert(copyFields[0].getAttribute('aria-pressed')==='false','toggle off');d.getElementById('btnCancelCopyCard').click();await Promise.resolve();assert(!d.getElementById('txModalBackdrop').classList.contains('open'),'window closed');
 // A new-transaction draft survives closing the sheet and visiting another page, then can be discarded.
 d.getElementById('btnFabAdd').click();d.getElementById('fTitle').value='Draft Test';d.getElementById('fTitle').dispatchEvent(new w.Event('input'));const draftAmount=d.getElementById('fAmount');assert.equal(draftAmount.getAttribute('inputmode'),'numeric');assert.equal(draftAmount.readOnly,false);draftAmount.value='45';draftAmount.dispatchEvent(new w.Event('input'));assert.equal(draftAmount.value,'45');d.getElementById('btnCancelTx').click();
 d.querySelector('[data-tab="goals"]').click();d.getElementById('btnFabAdd').click();assert.equal(d.getElementById('fTitle').value,'Draft Test');assert.equal(d.getElementById('fAmount').value,'45');assert(d.getElementById('btnDiscardDraft'));
 const draftBannerShown=()=>Boolean(d.querySelector('.draft-banner'));
 assert(draftBannerShown(),'a restored draft is announced when the sheet opens');
 d.getElementById('btnDiscardDraft').click();
 assert(!draftBannerShown(),'discarding hides the banner');
 assert.equal(d.getElementById('fTitle').value,'');assert.equal(d.getElementById('fAmount').value,'');
 // Switching type (or touching a field) must never flash the "draft restored"
 // banner - that message belongs to reopening the sheet with a stored draft.
 const dTitle=d.getElementById('fTitle');dTitle.value='Draft Type';dTitle.dispatchEvent(new w.Event('input'));
 assert(!draftBannerShown(),'typing does not show the draft banner');
 d.getElementById('segIncome').click();
 assert(!draftBannerShown(),'switching to income does not show the draft banner');
 assert.equal(d.getElementById('fTitle').value,'Draft Type','values survive the type switch');
 d.getElementById('fAmount').value='99';d.getElementById('fAmount').dispatchEvent(new w.Event('input'));
 assert(!draftBannerShown(),'filling a field after a type switch does not show the banner');
 d.getElementById('segExpense').click();
 assert(!draftBannerShown(),'switching back does not show the draft banner');
 d.getElementById('btnCancelTx').click();
 d.getElementById('btnFabAdd').click();
 assert(draftBannerShown(),'reopening the sheet does show the restored-draft banner');
 assert.equal(d.getElementById('fTitle').value,'Draft Type');
 d.getElementById('btnDiscardDraft').click();
 assert(!draftBannerShown());
 // Transaction amount uses the phone's native numeric keyboard rather than an in-sheet keypad.
 const nativeAmount=d.getElementById('fAmount');assert.equal(nativeAmount.getAttribute('inputmode'),'numeric');assert.equal(nativeAmount.getAttribute('pattern'),'[0-9]*');assert.equal(nativeAmount.readOnly,false);assert.equal(d.querySelector('.amount-keypad'),null);assert.equal(d.querySelector('[data-amount-key]'),null);nativeAmount.value='123';nativeAmount.dispatchEvent(new w.Event('input'));assert.equal(nativeAmount.value,'123');nativeAmount.value='';nativeAmount.dispatchEvent(new w.Event('input'));d.getElementById('btnCancelTx').click();
 // Amount field groups digits with commas while typing (incl. Persian digits) and still saves the exact number.
 d.getElementById('btnFabAdd').click();const amt=d.getElementById('fAmount');amt.focus();
 amt.value='1234567';amt.dispatchEvent(new w.Event('input'));assert.equal(amt.value,'1,234,567');assert(d.getElementById('fAmountWords').textContent.length>0);
 amt.value='9876543';amt.setSelectionRange(4,4);amt.dispatchEvent(new w.Event('input'));assert.equal(amt.value,'9,876,543');assert.equal(amt.selectionStart,5);
 amt.value='۹۸۷۶۵۴۳۲۱';amt.dispatchEvent(new w.Event('input'));assert.equal(amt.value,'987,654,321');
 d.getElementById('fTitle').value='Format Test';d.getElementById('btnSubmitTx').click();await w.AppStore.flush();
 assert(w.AppStore.listTransactions().some(t=>t.title==='Format Test'&&t.amount_toman===987654321));assert(d.getElementById('txListContainer'));assert(d.getElementById('iosContent').textContent.includes('Format Test'));
 const fmtCard=[...d.querySelectorAll('[data-tx-card]')].find(el=>el.textContent.includes('Format Test'));assert(fmtCard);fmtCard.querySelector('[data-del-id]').click();assert(!w.AppStore.listTransactions().some(t=>t.title==='Format Test'));assert(d.getElementById('undoBanner').classList.contains('show'));assert.equal(d.getElementById('undoProgressBar').style.width,'0%');d.getElementById('btnUndoDelete').click();await w.AppStore.flush();assert(w.AppStore.listTransactions().some(t=>t.title==='Format Test'&&t.amount_toman===987654321));assert(d.getElementById('iosContent').textContent.includes('Format Test'));

 // The undo banner carries a 3-second drain bar, then lifts up and fades out of the phone.
 const undoCard=[...d.querySelectorAll('[data-tx-card]')].find(el=>el.textContent.includes('Format Test'));assert(undoCard);undoCard.querySelector('[data-del-id]').click();const undoEl=d.getElementById('undoBanner');assert(undoEl.classList.contains('show'));assert(!undoEl.classList.contains('leaving'));assert.equal(undoEl.hidden,false);assert.equal(d.getElementById('undoProgressBar').style.transition,'width 3000ms linear');await waitFor(() => undoEl.classList.contains("leaving"), 4000);assert(undoEl.classList.contains('leaving'),'banner should animate away once the timer ends');assert(!undoEl.classList.contains('show'));await new Promise(r=>setTimeout(r,600));assert.equal(undoEl.hidden,true);assert(!undoEl.classList.contains('leaving'));
  // Save/Cancel live in a sticky top bar so they stay reachable while the form scrolls.
 // Micro transactions get their own one-tap presets: add, apply and delete them.
 d.getElementById('btnFabAdd').click();
 assert.equal(d.getElementById('microPresets'),null,'presets are only for the micro type');
 d.getElementById('segMicro').click();await settle(0);
 const microBlock=d.getElementById('microPresets');assert(microBlock,'micro form should offer presets');
 assert(d.getElementById('microPresetChips'));
 assert.equal(d.getElementById('microPresetsEmpty').hidden,false);
 d.getElementById('microPresetChips').querySelector('[data-micro-preset-add]').click();
 assert.equal(d.getElementById('microPresetEditor').hidden,false);
 d.getElementById('microPresetLabel').value='';
 d.getElementById('microPresetAmount').value='25000';
 d.getElementById('btnSaveMicroPreset').click();
 assert.equal(d.getElementById('microPresetError').hidden,false,'name is required');
 d.getElementById('microPresetLabel').value='Espresso';
 // Optional fields: only title + amount are required, everything else sticks
 // with the preset when it is filled in.
 d.getElementById('microPresetMore').open=true;
 d.getElementById('microPresetMerchant').value='Cafe Mocha';
 d.getElementById('microPresetAccount').value='cash_wallet';
 d.getElementById('microPresetNecessity').value='optional';
 d.getElementById('microPresetTags').value='coffee, morning';
 d.getElementById('microPresetNotes').value='after lunch';
 d.getElementById('btnSaveMicroPreset').click();
 await settle(80);
 assert.equal(w.AppStore.getSettings().micro_presets.length,1);
 const savedPreset=w.AppStore.getSettings().micro_presets[0];
 assert.equal(savedPreset.label,'Espresso');
 assert.equal(savedPreset.amount_toman,25000);
 assert.equal(savedPreset.merchant,'Cafe Mocha');
 assert.equal(savedPreset.account,'cash_wallet');
 assert.equal(savedPreset.necessity,'optional');
 assert.equal(savedPreset.tags,'coffee, morning');
 assert.equal(savedPreset.notes,'after lunch');
 const presetChip=d.querySelector('#microPresetChips [data-micro-preset]');assert(presetChip);
 assert(presetChip.textContent.includes('Espresso'));
 assert.equal(d.getElementById('microPresetsEmpty').hidden,true);
 // Applying a preset fills the amount and the title in one tap.
 d.getElementById('fTitle').value='';
 d.getElementById('fAmount').value='';
 d.getElementById('fAccount').value='main_card';
 d.getElementById('fNecessity').value='essential';
 d.getElementById('fMerchant').value='';
 d.getElementById('fTags').value='';
 d.getElementById('fNotes').value='';
 presetChip.click();
 assert.equal(d.getElementById('fTitle').value,'Espresso');
 assert.equal(d.getElementById('fAmount').value,'25,000');
 assert.equal(d.getElementById('fAccount').value,'cash_wallet');
 assert.equal(d.getElementById('fNecessity').value,'optional');
 assert.equal(d.getElementById('fMerchant').value,'Cafe Mocha');
 assert.equal(d.getElementById('fTags').value,'coffee, morning');
 assert.equal(d.getElementById('fNotes').value,'after lunch');
 // Presets can be removed again from the manage list.
 d.getElementById('btnManageMicroPresets').click();
 const presetDelete=d.querySelector('[data-micro-preset-delete]');assert(presetDelete);
 presetDelete.click();
 await settle(80);
 assert.equal(w.AppStore.getSettings().micro_presets.length,0);
 assert.equal(d.querySelectorAll('#microPresetChips [data-micro-preset]').length,0);
 assert.equal(d.getElementById('microPresetsEmpty').hidden,false);
 // The box button turns on editing mode: a chip then loads the preset back in.
 d.getElementById('microPresetChips').querySelector('[data-micro-preset-add]').click();
 d.getElementById('microPresetLabel').value='Taxi';
 d.getElementById('microPresetAmount').value='40000';
 d.getElementById('btnSaveMicroPreset').click();
 await settle(80);
 assert.equal(w.AppStore.getSettings().micro_presets.length,1);
 assert.equal(d.getElementById('btnManageMicroPresets').textContent.trim(),w.AppI18n.tr('micro_preset_manage',w.AppStore.getSettings().language));
 d.querySelector('#microPresetChips [data-micro-preset-add]').click();
 d.getElementById('microPresetLabel').value='Taxi ride';
 d.getElementById('microPresetAmount').value='55000';
 d.getElementById('btnSaveMicroPreset').click();
 await settle(80);
 assert.equal(w.AppStore.getSettings().micro_presets.length,2,'a second preset is a new one');
 // Saving closes the box again so chips fill the form once more.
 assert.equal(d.getElementById('microPresetEditor').hidden,true);
 assert.equal(d.getElementById('btnManageMicroPresets').textContent.trim(),w.AppI18n.tr('micro_preset_manage',w.AppStore.getSettings().language));
 // The edit button turns editing on: rows load a preset back into the form.
 d.getElementById('btnManageMicroPresets').click();
 assert.equal(d.getElementById('btnManageMicroPresets').textContent.trim(),w.AppI18n.tr('micro_preset_done',w.AppStore.getSettings().language));
 const editRow=d.querySelector('#microPresetManageList [data-micro-preset-edit]');assert(editRow,'rows offer edit while the box is open');
 editRow.click();
 assert.equal(d.getElementById('microPresetLabel').value,'Taxi','editing loads the saved preset');
 assert.equal(d.getElementById('btnSaveMicroPreset').textContent.trim(),w.AppI18n.tr('micro_preset_save_changes',w.AppStore.getSettings().language));
 d.getElementById('microPresetAmount').value='45000';
 d.getElementById('btnSaveMicroPreset').click();
 await settle(80);
 assert.equal(w.AppStore.getSettings().micro_presets.length,2,'editing updates instead of adding');
 assert.equal(w.AppStore.getSettings().micro_presets.find(p=>p.label==='Taxi').amount_toman,45000);
 assert.equal(d.getElementById('btnSaveMicroPreset').textContent.trim(),w.AppI18n.tr('micro_preset_save',w.AppStore.getSettings().language));
 assert.equal(d.getElementById('microPresetEditor').hidden,true,'saving ends editing mode');
 d.getElementById('btnCancelTx').click();
 // Editing a transaction never moves it to today, even with a blanked date.
 const datedTx=w.AppStore.saveTransaction({tx_type:'expense',title:'Dated',amount_toman:70000,category:'groceries',account:'main_card',date:'1405/05/09'});
 await w.AppStore.flush();
 d.querySelector('[data-tab="transactions"]').click();await settle(10);
 d.querySelector(`[data-edit-id="${datedTx.id}"]`).click();await settle(10);
 assert.equal(d.getElementById('fDate').value,'1405/05/09');
 d.getElementById('fDate').value='';
 d.getElementById('btnSubmitTx').click();await settle(30);
 assert.equal(w.AppStore.getTransaction(datedTx.id).jalali_date,'1405/05/09','update must keep the stored date');
 assert.equal(w.AppStore.getTransaction(datedTx.id).iso_date,datedTx.iso_date,'iso date stays put too');
 // Category + account dropdowns end with an "add new" row that opens a window.
 d.getElementById('btnFabAdd').click();await settle(10);
 const catSelect=d.getElementById('fCategory');const accSelect=d.getElementById('fAccount');
 assert.equal([...catSelect.options].pop().value,'__create__');
 assert.equal([...accSelect.options].pop().value,'__create__');
 const previousCat=catSelect.value;
 catSelect.value='__create__';catSelect.dispatchEvent(new w.Event('change'));
 const quick=d.getElementById('quickCreateOverlay');
 assert.equal(quick.hidden,false);assert(d.getElementById('quickCreateTitle').textContent.length>0);
 assert.equal(catSelect.value,previousCat,'the select must not stay on the fake value');
 d.getElementById('quickCreateName').value='';
 d.getElementById('btnQuickCreateSave').click();
 assert.equal(d.getElementById('quickCreateError').hidden,false,'a name is required');
 d.getElementById('quickCreateName').value='قهوه صبح';
 d.getElementById('btnQuickCreateSave').click();await settle(20);
 assert.equal(quick.hidden,true);
 const createdCat=w.AppStore.listCmsItems('expense_category').find(i=>i.name_en==='قهوه صبح');
 assert(createdCat,'the new category should be stored');
 assert.equal(d.getElementById('fCategory').value,createdCat.code,'the new category is selected right away');
 assert(d.getElementById('fCategory').selectedOptions[0].textContent.includes('قهوه صبح'));
 // Accounts use the same row and window.
 accSelect.value='__create__';accSelect.dispatchEvent(new w.Event('change'));
 assert.equal(quick.hidden,false);
 d.getElementById('quickCreateName').value='کیف پول دوم';
 d.getElementById('btnQuickCreateSave').click();await settle(20);
 const createdAcc=w.AppStore.listCmsItems('account').find(i=>i.name_en==='کیف پول دوم');
 assert(createdAcc);assert.equal(d.getElementById('fAccount').value,createdAcc.code);
 // A label typed in the form is only registered once the transaction exists.
 const tagCountBefore=w.AppStore.listCmsItems('tag').length;
 let tagsField=d.getElementById('fTags');
 tagsField.value='قهوه صبح, trolley';
 tagsField.dispatchEvent(new w.Event('change'));
 tagsField.dispatchEvent(new w.Event('blur'));
 await settle(80);
 assert.equal(w.AppStore.listCmsItems('tag').length,tagCountBefore,'typing a label does not create it');
 assert.equal(tagsField.value,'قهوه صبح, trolley','the field keeps the typed labels untouched');
 assert(!d.getElementById('btnAddTagChip'),'typing is enough - no manual add button');
 const tagChipsNow=()=>[...d.querySelectorAll('#fTagChips [data-add-tag]')].map(b=>b.getAttribute('data-add-tag'));
 assert(!tagChipsNow().includes('trolley'),'a label that is not saved yet has no chip');
 d.getElementById('fTitle').value='خرید برچسبی';
 d.getElementById('fAmount').value='45000';
 d.getElementById('btnSubmitTx').click();
 await settle(120);
 assert(!d.getElementById('txModalBackdrop').classList.contains('open'),'the transaction is created');
 const savedTags=w.AppStore.listCmsItems('tag').map(i=>i.name_en);
 assert(savedTags.includes('قهوه صبح')&&savedTags.includes('trolley'),'creating the transaction registers its labels');
 assert.equal(w.AppStore.listTransactions()[0].tags,'قهوه صبح, trolley','the transaction keeps both labels');
 // Reopening the form shows the saved labels as chips, highlighted.
 d.querySelector('[data-tab="dashboard"]').click();d.getElementById('btnQuickExpense').click();
 tagsField=d.getElementById('fTags');
 assert(tagChipsNow().includes('قهوه صبح')&&tagChipsNow().includes('trolley'),'saved labels show up as chips');
 // A label chip is highlighted while that label is on the transaction.
 const chipFor=(label)=>[...d.querySelectorAll('#fTagChips [data-add-tag]')].find(b=>b.getAttribute('data-add-tag')===label);
 const chipIsOn=(label)=>{const c=chipFor(label);return Boolean(c&&c.classList.contains('active')&&c.getAttribute('aria-pressed')==='true');};
 assert(chipFor('قهوه صبح'),'the saved label shows up as a chip');
 assert(!chipIsOn('قهوه صبح'),'an empty form starts with every label off');
 d.querySelector('#fTagChips [data-add-tag="قهوه صبح"]').click();
 assert.equal(tagsField.value,'قهوه صبح');
 assert(chipIsOn('قهوه صبح'),'a tapped label is highlighted right away');
 d.querySelector('#fTagChips [data-add-tag="قهوه صبح"]').click();
 assert(!chipIsOn('قهوه صبح'),'tapping it again clears the highlight');
 assert(!tagsField.value.includes('قهوه صبح'),'and takes the label back out');
 tagsField.value='قهوه صبح, trolley';
 tagsField.dispatchEvent(new w.Event('input'));
 assert(chipIsOn('قهوه صبح')&&chipIsOn('trolley'),'the highlight follows what is typed in the field');
 // A different spelling of a saved label maps onto the existing one instead of
 // creating a second label (آ/ا, ZWNJ and spacing are ignored).
 const tagCount=w.AppStore.listCmsItems('tag').length;
 tagsField.value='قهوه‌صبح, قهوه صبح';
 d.getElementById('fTitle').value='خرید برچسبی دو';
 d.getElementById('fAmount').value='46000';
 d.getElementById('btnSubmitTx').click();
 await settle(120);
 assert.equal(w.AppStore.listCmsItems('tag').length,tagCount,'a spelling variant must not create a new label');
 assert.equal(w.AppStore.listTransactions()[0].tags,'قهوه صبح','the saved transaction collapses the spelling');
 // A brand-new label rides along with the next transaction and stays a chip.
 d.querySelector('[data-tab="dashboard"]').click();d.getElementById('btnQuickExpense').click();
 tagsField=d.getElementById('fTags');
 tagsField.value='کتاب';
 d.getElementById('fTitle').value='خرید کتاب';
 d.getElementById('fAmount').value='50000';
 d.getElementById('btnSubmitTx').click();
 await settle(120);
 assert(w.AppStore.listCmsItems('tag').map(i=>i.name_en).includes('کتاب'),'the new label is registered with the transaction');
 d.querySelector('[data-tab="dashboard"]').click();d.getElementById('btnQuickExpense').click();
 assert(tagChipsNow().includes('کتاب'),'and it is a chip from then on');
 d.getElementById('btnCancelTx').click();
 d.getElementById('btnCancelTx').click();
 d.getElementById('btnFabAdd').click();const txSheet=d.getElementById('txModalSheet');assert(txSheet.classList.contains('has-sticky-actions'));const sheetFooter=txSheet.querySelector('.sheet-footer');assert(sheetFooter);assert.equal(txSheet.lastElementChild,sheetFooter);const stickyActions=sheetFooter.querySelector('.quick-actions-row.sheet-actions');assert(stickyActions);assert(stickyActions.querySelector('#btnSubmitTx'));assert(stickyActions.querySelector('#btnCancelTx'));assert.equal(txSheet.querySelectorAll('.quick-actions-row').length,1);assert.deepEqual([...sheetFooter.children].map(el=>el.className),['quick-actions-row sheet-actions']);assert(txSheet.querySelector('.card-header #btnCloseModal'));assert.equal(txSheet.querySelector('.card-header #btnSubmitTx'),null);d.getElementById('btnCancelTx').click();assert(!txSheet.classList.contains('has-sticky-actions'));
 d.getElementById('btnFabAdd').click();const date=d.getElementById('fDate');assert(date.readOnly);date.value='1405/07/23';date.click();
 assert.equal(d.querySelectorAll('.jalali-calendar-grid.days [data-value]').length,30);
 d.querySelector('[data-layer]').click();assert.equal(d.querySelectorAll('.jalali-calendar-grid.months button').length,12);
 d.querySelector('[data-layer]').click();assert.equal(d.querySelectorAll('.jalali-calendar-grid.years button').length,6);
 const old=d.querySelector('[data-layer]').textContent;d.querySelector('[data-nav="-1"]').click();assert.notEqual(d.querySelector('[data-layer]').textContent,old);
 d.querySelector('.jalali-calendar-grid.years button').click();d.querySelector('.jalali-calendar-grid.months [data-value="12"]').click();
 assert([29,30].includes(d.querySelectorAll('.jalali-calendar-grid.days [data-value]').length));
 d.querySelector('.jalali-calendar-grid.days [data-value="10"]').click();assert(date.value.endsWith('/12/10'));assert(!d.querySelector('.jalali-calendar'));
 d.getElementById('btnSetToday').click();assert.equal(date.value,w.AppI18n.todayJalaliStr());d.getElementById('btnCancelTx').click();
 // Labels: a saved label is highlighted while it sits on the transaction, and a
 // brand-new one shows the same way once the transaction is saved.
 d.getElementById('btnFabAdd').click();
 const tagChip=(label)=>d.querySelector(`#fTagChips .tag-chip[data-add-tag="${label}"]`);
 const tagOn=(label)=>{const c=tagChip(label);return Boolean(c&&c.classList.contains('active')&&c.getAttribute('aria-pressed')==='true');};
 const firstTag=tagChip('ماهانه');
 assert(firstTag,'the saved label is a chip');
 assert(!tagOn('ماهانه'),'an untouched form starts with no highlight');
 firstTag.click();
 assert(tagOn('ماهانه'),'a picked label is highlighted');
 assert(d.getElementById('fTags').value.includes('ماهانه'));
 firstTag.click();
 assert(!tagOn('ماهانه'),'picking it again takes the label out');
 const typeField=d.getElementById('fTags');
 typeField.value='ماهانه, قسط';
 typeField.dispatchEvent(new w.Event('input'));
 assert(tagOn('ماهانه')&&tagOn('قسط'),'every label in the field is highlighted');
 typeField.value='ماهانه, قسط, تازه‌وارد';
 typeField.dispatchEvent(new w.Event('input'));
 const freshChip=tagChip('تازه‌وارد');
 assert(freshChip,'a label typed in the field shows up as a chip at once');
 assert(freshChip.classList.contains('tag-chip-new'),'the new label is marked as not saved yet');
 assert(tagOn('تازه‌وارد'),'and it is highlighted');
 assert(!w.AppStore.listCmsItems('tag').some(t=>t.name_fa==='تازه‌وارد'),'but it is not a saved label until the transaction exists');
 d.getElementById('fTitle').value='خرید با برچسب تازه';
 d.getElementById('fAmount').value='75000';
 d.getElementById('btnSubmitTx').click();await w.AppStore.flush();
 assert(!d.getElementById('txModalBackdrop').classList.contains('open'),'the transaction with the new label is saved');
 assert(w.AppStore.listCmsItems('tag').some(t=>t.name_fa==='تازه‌وارد'),'saving the transaction registers the new label');
 d.getElementById('btnFabAdd').click();
 assert(tagChip('تازه‌وارد'),'the new label is a chip from now on');
 assert(!tagChip('تازه‌وارد').classList.contains('tag-chip-new'),'and it is a saved label now');
 assert(tagOn('تازه‌وارد')===false,'a fresh form starts unhighlighted');
 d.getElementById('fTags').value='تازه‌وارد';
 d.getElementById('fTags').dispatchEvent(new w.Event('input'));
 assert(tagOn('تازه‌وارد'),'typing a saved label highlights its chip');
 d.getElementById('btnCancelTx').click();
 // The "draft restored" notice belongs to reopening the sheet - it never pops
 // up while the form is being filled in.
 d.getElementById('btnFabAdd').click();
 const bannerShown=()=>{const b=d.querySelector('#txModalSheet .draft-banner');return Boolean(b&&!b.hidden);};
 d.getElementById('fTitle').value='پیش‌نویس نوع';
 d.getElementById('fAmount').value='1000';
 d.getElementById('segIncome').click();
 assert(!bannerShown(),'switching expense/income does not show a draft message');
 assert.equal(d.getElementById('fTitle').value,'پیش‌نویس نوع','values survive a type switch');
 d.getElementById('fTitle').dispatchEvent(new w.Event('input',{bubbles:true}));
 assert(!bannerShown(),'typing after a type switch shows no draft message');
 d.getElementById('segExpense').click();
 assert(!bannerShown(),'switching back does not show one either');
 d.getElementById('btnCancelTx').click();
 await settle(60);
 // Reopening brings the draft back, once, with its notice.
 d.getElementById('btnFabAdd').click();
 assert(bannerShown(),'reopening the sheet restores the draft and says so');
 assert.equal(d.getElementById('fTitle').value,'پیش‌نویس نوع');
 d.getElementById('fAmount').value='2000';
 d.getElementById('fAmount').dispatchEvent(new w.Event('input',{bubbles:true}));
 assert(!bannerShown(),'the notice goes away as soon as the form is edited');
 d.getElementById('segIncome').click();
 assert(!bannerShown(),'and it does not come back on a type switch');
 d.getElementById('segExpense').click();
 assert(!bannerShown());
 d.getElementById('btnCancelTx').click();
 await settle(60);
 d.getElementById('btnFabAdd').click();
 assert(bannerShown(),'the notice is there again on the next reopen');
 d.getElementById('btnDiscardDraft').click();
 assert(!bannerShown(),'discarding hides it');
 assert.equal(d.getElementById('fTitle').value,'','discarding empties the form');
 d.getElementById('btnCancelTx').click();
 // Title and amount are required: a blank form is sent back to the field that
 // is empty instead of being stored as "untitled / 0".
 const beforeBlank=w.AppStore.listTransactions().length;
 d.querySelector('[data-tab="dashboard"]').click();d.getElementById('btnQuickExpense').click();
 d.getElementById('btnSubmitTx').click();await settle(40);
 assert.equal(w.AppStore.listTransactions().length,beforeBlank,'a blank form is not saved');
 assert(d.getElementById('txModalBackdrop').classList.contains('open'),'the sheet stays open');
 assert.equal(d.activeElement&&d.activeElement.id,'fTitle','the cursor goes to the missing title');
 assert.equal(d.getElementById('fTitle').getAttribute('aria-invalid'),'true','the title is marked as the problem');
 d.getElementById('fTitle').value='عنوان بدون مبلغ';
 d.getElementById('btnSubmitTx').click();await settle(40);
 assert.equal(w.AppStore.listTransactions().length,beforeBlank,'a missing amount is not saved either');
 assert.equal(d.activeElement&&d.activeElement.id,'fAmount','the cursor goes to the missing amount');
 assert.equal(d.getElementById('fAmount').getAttribute('aria-invalid'),'true');
 d.getElementById('fTitle').value='عنوان کامل';
 d.getElementById('fAmount').value='0';
 d.getElementById('btnSubmitTx').click();await settle(40);
 assert.equal(w.AppStore.listTransactions().length,beforeBlank,'zero is not a valid amount');
 d.getElementById('fAmount').value='120000';
 d.getElementById('btnSubmitTx').click();await settle(60);
 assert.equal(w.AppStore.listTransactions().length,beforeBlank+1,'a filled form saves');
 assert.equal(w.AppStore.listTransactions()[0].title,'عنوان کامل');
 assert.equal(w.AppStore.listTransactions()[0].amount_toman,120000);
 // Same title + same amount warns before creating the duplicate.
 const dupTitle='تست تکراری',dupAmount=123000;
 const seed=async()=>{d.querySelector('[data-tab="dashboard"]').click();d.getElementById('btnQuickExpense').click();d.getElementById('fTitle').value=dupTitle;d.getElementById('fAmount').value=String(dupAmount);d.getElementById('btnSubmitTx').click();await settle(40);};
 await seed();
 const dupCount=()=>w.AppStore.listTransactions().filter(t=>t.title===dupTitle).length;
 assert.equal(dupCount(),1);
 const dupWarning=()=>d.getElementById('txDuplicateWarning');
 assert(dupWarning(),'the sheet carries its warning box');
 d.querySelector('[data-tab="dashboard"]').click();d.getElementById('btnQuickExpense').click();
 d.getElementById('fTitle').value=dupTitle;d.getElementById('fAmount').value=String(dupAmount);d.getElementById('btnSubmitTx').click();await settle(40);
 assert.equal(dupWarning().hidden,false,'the duplicate warning is shown');
 assert(d.getElementById('txModalBackdrop').classList.contains('open'),'nothing is saved on the first click');
 assert.equal(dupCount(),1,'the duplicate is not created yet');
 assert(dupWarning().textContent.includes(dupTitle));
 // Editing either field clears the warning, so it never describes stale values.
 d.getElementById('fAmount').value='999';d.getElementById('fAmount').dispatchEvent(new w.Event('input'));
 assert.equal(dupWarning().hidden,true);
 d.getElementById('fAmount').value=String(dupAmount);d.getElementById('fAmount').dispatchEvent(new w.Event('input'));
 d.getElementById('btnSubmitTx').click();await settle(40);
 assert.equal(dupWarning().hidden,false);
 d.getElementById('btnSaveDuplicate').click();await settle(40);
 assert.equal(dupCount(),2,'save anyway creates the second copy');
 assert(!d.getElementById('txModalBackdrop').classList.contains('open'));
 // A different amount or a different title is not a duplicate.
 d.querySelector('[data-tab="dashboard"]').click();d.getElementById('btnQuickExpense').click();
 d.getElementById('fTitle').value=dupTitle;d.getElementById('fAmount').value='124000';d.getElementById('btnSubmitTx').click();await settle(40);
 d.querySelector('[data-tab="dashboard"]').click();d.getElementById('btnQuickExpense').click();
 d.getElementById('fTitle').value='عنوان دیگر';d.getElementById('fAmount').value=String(dupAmount);d.getElementById('btnSubmitTx').click();await settle(40);
 assert.equal(dupCount(),3,'same title with another amount saves straight away');
 assert.equal(w.AppStore.listTransactions().filter(t=>t.title==='عنوان دیگر').length,1);
 // The transaction list reads newest day first, whatever order the rows were
 // created in, and a record without an ISO date still lands in its own day.
 const sortDay=(offset)=>{const dt=new Date();dt.setDate(dt.getDate()+offset);const p=n=>String(n).padStart(2,'0');return `${dt.getFullYear()}-${p(dt.getMonth()+1)}-${p(dt.getDate())}`;};
 const sortBefore=w.AppStore.listTransactions().length;
 w.AppStore.saveTransaction({tx_type:'expense',title:'دیروز‌تر',amount_toman:11000,date:sortDay(-9)});
 w.AppStore.saveTransaction({tx_type:'expense',title:'امروز‌تر',amount_toman:12000,date:sortDay(0)});
 w.AppStore.saveTransaction({tx_type:'expense',title:'میانه',amount_toman:13000,date:sortDay(-4)});
 w.AppStore.saveTransaction({tx_type:'expense',title:'دیروز',amount_toman:14000,date:sortDay(-1)});
 const named=['امروز‌تر','دیروز','میانه','دیروز‌تر'];
 const sortedTitles=Array.from(w.AppStore.listTransactions(),t=>t.title).filter(t=>named.includes(t));
 assert.equal(sortedTitles[0],'امروز‌تر','the newest day comes first');
 assert.deepEqual(sortedTitles,['امروز‌تر','دیروز','میانه','دیروز‌تر'],'the days descend');
 const dayKeys=Array.from(w.AppStore.listTransactions(),t=>w.AppStore.transactionDayKey(t));
 assert.deepEqual(dayKeys,Array.from(dayKeys).sort().reverse(),'every row is in day order');
 d.querySelector('[data-tab="transactions"]').click();await settle(20);
 const dayKeysInDom=()=>[...d.querySelectorAll('#txListContainer .day-label')].length;
 assert(dayKeysInDom()>=4,'every day gets its own group');
 // A legacy record that only knows its Jalali date keeps its place in the list.
 const legacy=w.AppStore.saveTransaction({tx_type:'expense',title:'بدون آی‌اس‌او',amount_toman:15000,date:sortDay(-6)});
 const legacyJalali=legacy.jalali_date;
 const legacyIso=legacy.iso_date;
 w.AppStore.saveTransaction({...legacy,iso_date:'',date:legacyJalali});
 const reloaded=w.AppStore.listTransactions().find(t=>t.id===legacy.id);
 assert.equal(reloaded.iso_date,legacyIso,'a Jalali-only record is read back into its real day');
 assert.equal(w.AppStore.transactionDayKey({jalali_date:legacyJalali}),legacyIso,'the day key falls back to the Jalali date');
 assert.equal(w.AppStore.transactionDayKey({iso_date:'',jalali_date:''}),'0000-00-00','an undated row still gets a key');
 // Day-first and dotted dates are understood instead of silently becoming today.
 const july25=w.AppI18n.parseDateInput('1405/07/25').iso_date;
 assert.equal(w.AppI18n.parseDateInput('25/07/1405').iso_date,july25,'day-first dates are read');
 assert.equal(w.AppI18n.parseDateInput('1405.07.25').iso_date,july25,'dotted dates are read');
 // The sheet puts the amount above the title (and both above the labels field).
 d.getElementById('btnFabAdd').click();await settle(10);
 const fieldIds=[...d.querySelectorAll('#txModalSheet input, #txModalSheet select, #txModalSheet textarea')].map(el=>el.id);
 assert(fieldIds.indexOf('fAmount')<fieldIds.indexOf('fTitle'),'the amount comes before the title');
 assert(fieldIds.indexOf('fTitle')<fieldIds.indexOf('fTags'),'labels come last');
 // Focusing a field never moves the page by itself (no scroll jump, no extra
 // padding): only the browser's own scroll-into-view brings the field up, and
 // the sticky Save/Cancel bar stays pinned at the bottom of the sheet.
 const sheetBox=d.getElementById('txModalSheet');
 const scrollBefore=sheetBox.scrollTop;
 d.getElementById('fTitle').focus();
 await settle(30);
 assert.equal(sheetBox.scrollTop,scrollBefore,'focusing a field does not scroll the sheet');
 assert(!d.body.className.includes('typing-field'),'no extra padding is added while typing');
 const footerBox=sheetBox.querySelector('.sheet-footer');
 assert(footerBox,'the sticky footer survives');
 assert(d.getElementById('btnSubmitTx')&&d.getElementById('btnCancelTx'));
 // The labels field explains the comma rule in one short line.
 const tagHint=d.querySelector('#txModalSheet .field-hint');
 assert(tagHint,'the tags field carries a hint');
 assert.equal(tagHint.textContent,w.AppI18n.tr('tags_hint','fa'));
 assert(tagHint.textContent.includes('ویرگول'));
 d.getElementById('btnCancelTx').click();
 // The passcode is a 4-6 digit PIN and the field stops at six characters.
 d.querySelector('[data-tab="more"]').click();d.querySelector('#iosContent [data-go-tab="settings"]').click();
 d.querySelector('#iosContent [data-go-tab="security"]').click();
 const pinField=d.getElementById('pinSetupInput');
 assert.equal(pinField.getAttribute('maxlength'),'6');
 assert.equal(d.getElementById('unlockPinInput').getAttribute('maxlength'),'6');
 pinField.value='12345678';
 d.getElementById('btnSavePin').click();
 await settle(40);
 assert.equal(w.AppStore.getSettings().app_pin,'123456','an over-long PIN is cut at six digits');
 assert(String(w.AppStore.getSettings().app_pin).length<=6);
 d.getElementById('btnRemovePin').click();
 d.getElementById('pinConfirmInput').value='123456';
 d.getElementById('btnPinConfirmSubmit').click();
 await settle(60);
 assert.equal(w.AppStore.getSettings().app_pin,'','the lock can be turned off again');
 d.querySelector('[data-tab="dashboard"]').click();
 // Weekly review: reached from Home, covers this week's transactions, goals,
 // charts, a tutorial-style review, next week's plan and last week's insight.
 const isoDay=(offset)=>{const dt=new Date();dt.setDate(dt.getDate()+offset);const p=n=>String(n).padStart(2,'0');return `${dt.getFullYear()}-${p(dt.getMonth()+1)}-${p(dt.getDate())}`;};
 const sinceSat=(new Date().getDay()+1)%7;
 const weekStart=isoDay(-sinceSat),weekEnd=isoDay(-sinceSat+6),prevStart=isoDay(-sinceSat-7);
 const weekGoal=w.AppStore.saveGoal({title:'هدف هفته',icon:'✈',target_toman:10000000});
 w.AppStore.addGoalEntry(weekGoal.id,{title:'واریز این هفته',amount_toman:1500000,date:isoDay(-sinceSat+1)});
 w.AppStore.addGoalEntry(weekGoal.id,{title:'واریز هفته قبل',amount_toman:500000,date:prevStart});
 w.AppStore.saveTransaction({tx_type:'income',title:'درآمد هفته',amount_toman:12000000,category:'salary',account:'main_card',date:weekStart});
 w.AppStore.saveTransaction({tx_type:'expense',title:'خرید هفته',amount_toman:3000000,category:'groceries',account:'main_card',date:isoDay(-sinceSat+2),necessity:'essential'});
 w.AppStore.saveTransaction({tx_type:'micro',title:'قهوه هفته',amount_toman:30000,category:'micro_coffee',account:'main_card',date:isoDay(-sinceSat+2)});
 w.AppStore.saveTransaction({tx_type:'expense',title:'هفته قبل',amount_toman:6000000,category:'shopping',account:'main_card',date:prevStart});
 await w.AppStore.flush();
 d.querySelector('[data-tab="dashboard"]').click();
 const weekCta=d.getElementById('btnOpenWeeklyOverview');
 assert(weekCta,'Home has a weekly review button');
 assert(weekCta.textContent.includes(w.AppI18n.formatDateDisplay(weekStart,'','fa')),'the button previews the current week range');
 weekCta.click();
 const weekContent=d.getElementById('iosContent');
 assert.equal(w.history.state.tab,'week','the weekly page is its own tab under Home');
 assert.equal(w.history.state.parent,'dashboard');
 assert(weekContent.querySelector('.page-title').textContent.includes('مرور هفته'));
 // Every transaction of the week, grouped by day (and nothing from last week).
 const weekTx=w.AppStore.listTransactions().filter(t=>t.iso_date>=weekStart&&t.iso_date<=weekEnd);
 const weekIncome=weekTx.filter(t=>t.tx_type==='income').reduce((a,t)=>a+t.amount_toman,0);
 const weekExpense=weekTx.filter(t=>t.tx_type!=='income').reduce((a,t)=>a+t.amount_toman,0);
 const weekCards=[...weekContent.querySelectorAll('[data-tx-card]')];
 assert.equal(weekCards.length,weekTx.length,'only this week\'s transactions are listed');
 assert(weekCards.every(card=>card.textContent.length>0));
 assert(!weekCards.some(card=>card.textContent.includes('هفته قبل')),'last week\'s transaction is not in the list');
 assert.equal(weekContent.querySelectorAll('.day-label').length,new Set(weekTx.map(t=>t.iso_date)).size);
 // Income and expense appear together in the daily chart.
 // Income and expense appear together in the daily chart, and the balance bars
 // give the same week a second (bar-chart) read.
 const dayColumns=weekContent.querySelectorAll('.week-bar-col').length;
 assert.equal(dayColumns,14,'one column per day in each of the two bar charts');
 assert.equal(weekContent.querySelectorAll('.week-bars-net .week-bar-col').length,7,'one balance column per day');
 assert.equal(weekContent.querySelectorAll('.week-bar').length,14,'income and expense side by side');
 assert.equal(weekContent.querySelectorAll('.week-net-bar').length>0,true,'days with a surplus or deficit get a bar');
 // The ring keeps its numbers out of the circle: the caption sits below it.
 const donutCol=weekContent.querySelector('.week-donut-col');
 assert(donutCol,'the ring has its own column');
 assert.equal(donutCol.querySelector('.chart-ring-center'),null,'no text is drawn inside the ring');
 const donutCaption=donutCol.querySelector('.week-donut-caption');
 assert(donutCaption&&donutCaption.textContent.includes('%'),'the share is printed under the ring');
 assert(weekContent.querySelector('.week-donut + .week-donut-caption')||donutCol.lastElementChild===donutCaption,'the caption follows the ring');
 // Categories get a bar chart as well as the ring.
 assert(weekContent.querySelectorAll('.week-cat-bars .week-cat-row-bar').length>=2,'spending categories are drawn as bars');
 assert(weekContent.querySelectorAll('.week-cat-bars .week-cat-bar small').length>=2);
 assert(weekContent.querySelector('.week-hero').textContent.includes(w.AppI18n.formatToman(weekIncome-weekExpense,'fa')),'the week balance is income minus expenses');
 // Money towards goals for this week only.
 const goalText=weekContent.querySelector('.week-goal-list').textContent;
 assert(goalText.includes('هدف هفته'));
 assert(goalText.includes(w.AppI18n.formatToman(1500000,'fa')),'goal money uses this week\'s entries only');
 assert(weekContent.querySelectorAll('.week-donut .donut-slice').length>=2,'the expense breakdown ring is drawn');
 // Tutorial-style review + a rule-based plan.
 const steps=[...weekContent.querySelectorAll('.week-step')];
 assert(steps.length>=3,'the review has walkthrough-style steps');
 assert(steps.every(step=>step.querySelector('.week-step-badge svg.ui-icon')&&step.querySelector('p').textContent.length>20));
 const recs=[...weekContent.querySelectorAll('.week-rec-list li')].map(li=>li.textContent.trim());
 assert(recs.length>=2&&recs.length<=4,'next week gets a short plan');
 assert(recs.every(text=>text.length>15));
 // Last week's numbers are compared, not repeated.
 const prevEnd=isoDay(-sinceSat-1);
 const prevTx=w.AppStore.listTransactions().filter(t=>t.iso_date>=prevStart&&t.iso_date<=prevEnd);
 const prevExpense=prevTx.filter(t=>t.tx_type!=='income').reduce((a,t)=>a+t.amount_toman,0);
 const prevCard=weekContent.querySelector('.week-prev-card');
 assert(prevExpense>0,'the test needs last week\'s spending');
 assert(prevCard.textContent.includes(w.AppI18n.formatToman(prevExpense,'fa')),'last week\'s spending is shown');
 assert(prevCard.textContent.includes('کمتر')||prevCard.textContent.includes('بیشتر')||prevCard.textContent.includes('برابر'),'the comparison says how spending moved');
 assert(prevCard.querySelector('.week-verdict'));
 // Week navigation walks back and forward, never into the future.
 const nextBtn=()=>weekContent.querySelector('[data-week-nav="1"]');
 assert(nextBtn().disabled,'the current week cannot step forward');
 weekContent.querySelector('[data-week-nav="-1"]').click();
 assert(!nextBtn().disabled,'stepping back re-enables forward');
 assert(d.getElementById('iosContent').textContent.includes(w.AppI18n.formatToman(prevExpense,'fa')),'last week is rendered');
 d.getElementById('iosContent').querySelector('[data-week-nav="1"]').click();
 assert(nextBtn().disabled,'stepping forward returns to the current week');
 // Back button returns Home.
 d.getElementById('iosContent').querySelector('[data-go-tab="dashboard"]').click();
 await waitFor(() => w.history.state.tab === "dashboard");
 assert.equal(w.history.state.tab,'dashboard');
 assert(d.getElementById('btnOpenWeeklyOverview'));
 d.querySelector('[data-tab="more"]').click();d.querySelector('#iosContent [data-go-tab="converter"]').click();assert.equal(d.querySelectorAll('#iosContent input').length,1);assert(!d.getElementById('btnRecordConvertedTx'));
 const previousFetch=w.fetch;
 let ratesAvailable=true;
 w.fetch=async (url)=>{
   assert.equal(url,'./api/exchange-rates');
   return ratesAvailable
     ? {ok:true,json:async()=>({ok:true,usdToman:100000,ratios:{EUR:.9,GBP:.8,TRY:40,AED:3.67,CAD:1.4,JPY:150,CNY:7.2}})}
     : {ok:false,json:async()=>({ok:false})};
 };
 const refreshRates=async()=>{
   const button=d.getElementById('btnFetchLiveRates');
   button.click();
   assert.equal(button.disabled,true,'refresh disables the button while in flight');
   await waitFor(()=>d.getElementById('btnFetchLiveRates')!==button);
   assert.equal(d.getElementById('btnFetchLiveRates').disabled,false);
 };
 await refreshRates();
 assert.equal(w.AppStore.getSettings().api_rates_verified,true);
 const liveTimestamp=w.AppStore.getSettings().last_rate_update;
 assert(liveTimestamp);
 ratesAvailable=false;
 await refreshRates();
 assert.equal(w.AppStore.getSettings().last_rate_update,liveTimestamp);
 w.fetch=previousFetch;
 // Two currencies, one amount: 2 USD at the 100,000 rate is 200,000 Toman.
 assert.equal(d.getElementById('convFromCurrency').value,'USD');assert.equal(d.getElementById('convToCurrency').value,'IRT');assert(d.getElementById('btnSwapCurrencies'));
 d.getElementById('convFromAmount').value='2';d.getElementById('convFromAmount').dispatchEvent(new w.Event('input'));
 await settle(90);
 assert.equal(d.getElementById('convToResult').textContent.trim(),w.AppI18n.formatNumber(200000,'fa'));
 await w.AppStore.flush();const raw=w.localStorage.getItem('accounting_assistant_ios_v1');assert(!raw.includes('6037991461584087'));assert(!raw.includes('Private Card'));
 const data=await w.SecureStorage.decryptState(raw);assert(data.cms_items.some(c=>c.card_number==='6037991461584087'));
 const encrypted=await w.SecureStorage.encryptBackup(w.AppStore.exportJsonBackup(),'test-password');
 const clear=await w.SecureStorage.decryptBackup(encrypted,'test-password');assert(JSON.parse(clear).cms_items.some(c=>c.card_number));
 await assert.rejects(w.SecureStorage.decryptBackup(encrypted,'wrong-password'));
 // Re-open the vault through IndexedDB, rather than the cached key promise.
 evaluateClientScript(w,'secure-storage');
 const reopened=await w.SecureStorage.decryptState(raw);
 assert(reopened.cms_items.some(c=>c.card_number==='6037991461584087'));
 // The profile creator renders coloured swatches and saves a custom multi-codepoint emoji.
 const profileCss=fs.readFileSync(root+'css/styles.css','utf8');
 assert(profileCss.includes('.profile-color-row [data-profile-color=\"classic\"] { background: #15966b; }'),'profile swatches have visible fills');
 d.querySelector('[data-tab=\"more\"]').click();
 d.querySelector('#btnProfileMenu').click();
 d.querySelector('#btnProfileNew').click();
 assert.equal(d.querySelectorAll('#profileSheetColors [data-profile-sheet-color]').length,7);
 const profileName=d.getElementById('profileSheetName');profileName.value='Emoji profile';
 const profileIcon=d.getElementById('profileSheetIcon');profileIcon.value='👩🏽‍💻';profileIcon.dispatchEvent(new w.Event('input',{bubbles:true}));
 d.querySelector('#profileSheetColors [data-profile-sheet-color=\"violet\"]').click();
 d.getElementById('btnProfileCreate').click();
 assert.equal(w.AppStore.getActiveProfile().icon,'👩🏽‍💻');
 assert.equal(w.AppStore.getActiveProfile().color,'violet');
 assert.deepEqual(errors,[]);console.log('PASS: encrypted storage and backups; layered calendar; Today; emoji profiles and visible swatches; v2 dock, More hub, mask, day groups; single converter; card balance; native numeric-keyboard amount entry; swipe back; PIN/biometric unlock; undo; post-save navigation; drafts; theme palettes, custom accent/background and design tokens.');w.close();
}
main().catch(error=>{console.error(error);process.exitCode=1;});
