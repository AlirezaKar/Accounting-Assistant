const {JSDOM}=require('jsdom');
const {indexedDB}=require('fake-indexeddb');
const {webcrypto}=require('node:crypto');
const fs=require('fs');const assert=require('node:assert/strict');
const root=require('node:path').join(__dirname,'..')+'/';
const { evaluateAppScripts } = require('./client-loader.cjs');
async function main(){
 const dom=new JSDOM(fs.readFileSync(root+'index.html','utf8'),{url:'https://test.local',runScripts:'outside-only',pretendToBeVisual:true});
 const w=dom.window,d=w.document,errors=[];
 w.addEventListener('error',e=>errors.push(String(e.error&&e.error.message||e.message)));
 w.alert=()=>{};w.confirm=()=>true;
 Object.defineProperty(w,'crypto',{value:webcrypto});w.indexedDB=indexedDB;w.TextEncoder=TextEncoder;w.TextDecoder=TextDecoder;
 w.setInterval=()=>0;
 evaluateAppScripts(w);
 await w.AppStore.ready;await new Promise(r=>setTimeout(r,20));
 const KEY_RE=/\b(home_greeting|quick_income|quick_expense|more_title|more_subtitle|more_cms_sub|more_converter_sub|more_cards_sub|more_reports_sub|more_backup_sub|more_settings_sub|reports_title|reports_subtitle|backup_title|backup_subtitle|data_danger_title|cards_page_sub|goals_page_sub|tx_page_sub|shown_income|shown_expense|mask_amounts|appearance_title|dark_theme|privacy_local_title|privacy_local_desc|terms_title|terms_subtitle|more_terms_sub|terms_updated|theme_mode_title|theme_palette_title|theme_background_title|theme_accent_custom|theme_background_custom|palette_classic|bg_auto|biometric_setting_desc|biometric_requires_pin|biometric_enable|biometric_disable|biometric_unlock|biometric_unsupported|lock_screen_biometric_sub|tab_more|page_settings_title|btn_back|week_page_title|week_rec_title|week_review_title|week_prev_title|week_nav_prev|week_nav_next|week_cta)\b/;
 function scan(label){
   const txt=d.getElementById('iosContent').textContent+' '+d.body.textContent;
   assert(!txt.includes('undefined'), label+': contains "undefined"');
   assert(!txt.includes('NaN'), label+': contains NaN');
   const m=txt.match(KEY_RE); assert(!m, label+': raw i18n key leaked: '+(m&&m[0]));
 }
 async function backTo(button, tab) {
   const changed = new Promise((resolve, reject) => {
     const timer = setTimeout(() => reject(new Error('Back did not reach ' + tab)), 1000);
     w.addEventListener('popstate', () => { clearTimeout(timer); resolve(); }, { once: true });
   });
   button.click();
   await changed;
   assert.equal(w.history.state.tab, tab);
 }
 async function visitAll(label){
   for(const tab of ['dashboard','transactions','goals','more']){
     d.querySelector(`[data-tab="${tab}"]`).click(); scan(label+':'+tab);
   }
   // The home donut opens its own breakdown page.
   d.querySelector('[data-tab="dashboard"]').click();
   const chartCard=d.getElementById('btnOpenCategoryChart'); assert(chartCard, label+': home chart card missing');
   chartCard.click(); scan(label+':chart');
   const chartBack=d.querySelector('#iosContent [data-go-tab="dashboard"]'); assert(chartBack, label+': no back btn on chart');
   await backTo(chartBack, "dashboard"); scan(label+':chart-back');
   // Home also opens the weekly review page.
   d.querySelector('[data-tab="dashboard"]').click();
   const weekCta=d.getElementById('btnOpenWeeklyOverview'); assert(weekCta, label+': home is missing the weekly review button');
   weekCta.click(); scan(label+':week');
   assert(d.querySelector('#iosContent .week-review-list, #iosContent .week-rec-list'), label+': weekly page lost its review/plan cards');
   for(const step of [1,2]){
     assert(d.querySelector('#iosContent [data-week-nav]'), label+': weekly page is missing its week navigation');
     d.querySelector('#iosContent [data-week-nav="-1"]').click(); scan(label+':week-'+step);
   }
   // Walking back must re-enable the forward arrow.
   const nextWeekBtn=d.querySelector('#iosContent [data-week-nav="1"]'); assert(nextWeekBtn && !nextWeekBtn.disabled, label+': cannot walk forward again after going back');
   const weekBack=d.querySelector('#iosContent [data-go-tab="dashboard"]'); assert(weekBack, label+': no back btn on week'); await backTo(weekBack, "dashboard"); scan(label+':week-back');
   for(const sub of ['cms','converter','cards','reports','backup','settings','guide','terms','feedback']){
     d.querySelector('[data-tab="more"]').click();
     const row=d.querySelector(`#iosContent [data-go-tab="${sub}"]`); assert(row, label+': missing more row '+sub);
     row.click(); scan(label+':'+sub);
     // back button returns to More
     const back=d.querySelector('#iosContent [data-go-tab="more"]'); assert(back, label+': no back btn on '+sub); await backTo(back, "more");
   }
   // Security has its own page, reached from Settings rather than from More.
   d.querySelector('[data-tab="more"]').click();
   d.querySelector('#iosContent [data-go-tab="settings"]').click();
   const securityLink=d.querySelector('#iosContent [data-go-tab="security"]'); assert(securityLink, label+': settings is missing the security row');
   securityLink.click(); scan(label+':security');
   const securityBack=d.querySelector('#iosContent [data-go-tab="settings"]'); assert(securityBack, label+': no back btn on security'); await backTo(securityBack, "settings");
   // Transaction sheet in both quick-action flavors + type switching
   d.querySelector('[data-tab="dashboard"]').click();
   d.getElementById('btnQuickIncome').click(); assert(d.getElementById('fAmount')); scan(label+':sheet-income');
   d.getElementById('segMicro').click(); scan(label+':sheet-micro');
   d.getElementById('segExpense').click(); d.getElementById('btnCancelTx').click();
   // Goal modal + customize modal
   d.querySelector('[data-tab="goals"]').click(); d.getElementById('btnCreateNewGoal').click(); scan(label+':goal-modal'); d.getElementById('btnCancelGoal').click();
   d.querySelector('[data-tab="more"]').click(); d.querySelector('#iosContent [data-go-tab="settings"]').click();
   d.getElementById('btnCustomizeDash').click(); scan(label+':customize'); d.getElementById('btnCancelDashCust').click();
 }
 await visitAll('fa-light');
 // Switch to English (LTR) + dark via header toggles, then sweep again.
 d.getElementById('btnLangToggle').click(); d.getElementById('btnThemeToggle').click();
 assert.equal(d.documentElement.dir,'ltr'); assert.equal(d.documentElement.getAttribute('data-theme'),'dark');
 await visitAll('en-dark');
 // Mask on: no formatted demo amounts should leak in Home hero.
 d.querySelector('[data-tab="dashboard"]').click(); d.getElementById('btnMaskToggle').click();
 assert.equal(w.AppStore.getSettings().mask_amounts,true);
 assert(d.querySelector('.hero-balance-value').textContent.includes('•••'));
 assert.equal(d.querySelector('.hero-balance-words').textContent.trim(),'');
 assert.deepEqual(errors,[]);
 await w.AppStore.flush();
 console.log('SWEEP PASS: all pages render in fa/light + en/dark with no undefined/NaN/raw keys or window errors.');
 w.close();
}
main().catch(e=>{console.error(e);process.exitCode=1;});
