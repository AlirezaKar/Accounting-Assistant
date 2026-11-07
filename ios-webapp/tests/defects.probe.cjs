// Walks the five defects a user reported on a phone and prints PASS/FAIL for
// each. Run with: node tests/defects.probe.cjs
//
// It loads the real stylesheet into the document - jsdom never fetches one - so
// the profile colour circles and the swatch grids are judged by their painted
// colours, not by their class names.
const path = require("path");
const {JSDOM}=require(path.join(__dirname,'node_modules/jsdom'));
const {indexedDB}=require(path.join(__dirname,'node_modules/fake-indexeddb'));
const {webcrypto}=require('node:crypto');const fs=require('fs');
const root=path.join(__dirname,'..')+'/';
const errs=[];
const results=[];
const record=(n,ok)=>{results.push({n,ok});return ok?'PASS':'FAIL';};
(async()=>{
  const html=fs.readFileSync(root+'index.html','utf8')
    // jsdom does not fetch external stylesheets: inline them so getComputedStyle
    // sees the real rules (the colour circles live in them).
    .replace(/<link rel="stylesheet" href="[^"]*" \/>/, () => '<style>'+fs.readFileSync(root+'css/styles.css','utf8')+'</style>');
  const dom=new JSDOM(html,{url:'https://test.local',runScripts:'outside-only',pretendToBeVisual:true});
  const w=dom.window,d=w.document; w.alert=()=>{};w.confirm=()=>true;
  Object.defineProperty(w,'crypto',{value:webcrypto});
  w.indexedDB=indexedDB;w.TextEncoder=TextEncoder;w.TextDecoder=TextDecoder;w.setInterval=()=>0;
  w.HTMLCanvasElement.prototype.getContext=()=>null; // jsdom has no canvas; the app must survive that
  w.addEventListener('error',e=>errs.push(e.message));
  for(const f of ['i18n','currency-converter','secure-storage','store','jalali-picker','biometric','motivation','bank-cards','app'])
    w.eval(fs.readFileSync(root+'js/'+f+'.js','utf8'));
  await w.AppStore.ready;await new Promise(r=>setTimeout(r,30));
  const tut=d.getElementById('tutorialOverlay'); if(tut&&!tut.hidden){const s=d.getElementById('btnTutorialSkip');if(s)s.click();}
  await new Promise(r=>setTimeout(r,60));
  const cssVar=n=>d.documentElement.style.getPropertyValue(n).trim();
  const sleep=ms=>new Promise(r=>setTimeout(r,ms));

  // ── 1. profile colour circles ────────────────────────────────────────────
  d.querySelector('[data-tab="more"]').click(); await sleep(200);
  d.getElementById('btnProfileMenu').click(); await sleep(150);
  d.getElementById('btnProfileNew').click(); await sleep(200);
  const circles=[...d.querySelectorAll('[data-profile-sheet-color]')];
  const paint=b=>{const inner=b.firstElementChild||b;return w.getComputedStyle(inner).backgroundColor;};
  const painted=circles.filter(b=>{const s=paint(b);return s&&s!=='transparent'&&s!=='rgba(0, 0, 0, 0)';});
  console.log(`1. profile circles: ${painted.length}/${circles.length} painted  ${record('1 profile circles',painted.length===7&&circles.length===7)}`);
  console.log('   ' + circles.map(b=>b.dataset.profileSheetColor+'='+paint(b)).join('  '));

  // leave the sheet
  const back=d.querySelector('#profileCreateSheet [data-close], #profileCreateSheet .sheet-close-btn, #btnCancelProfileCreate');
  if(back) back.click(); await sleep(120);
  d.body.click(); await sleep(120);

  // ── 2 & 3. settings appearance ───────────────────────────────────────────
  d.querySelector('[data-tab="more"]').click(); await sleep(180);
  d.querySelector('#iosContent [data-go-tab="settings"]').click(); await sleep(400);
  const c=d.getElementById('iosContent');
  const setMode=m=>{const b=c.querySelector(`[data-theme-mode="${m}"]`); if(b) b.click();};
  setMode('dark'); await sleep(120);
  const dk0=[d.documentElement.dataset.theme,cssVar('--bg-app')];
  setMode('light'); await sleep(120);
  const lt0=[d.documentElement.dataset.theme,cssVar('--bg-app')];
  console.log(`\n3. light/dark switch: dark=${dk0.join(' ')}   light=${lt0.join(' ')}  ${record('3 light/dark switch',dk0[0]==='dark'&&lt0[0]==='light')}`);

  const bgTiles=[...c.querySelectorAll('[data-ui-background]')];
  const accTiles=[...c.querySelectorAll('[data-ui-palette]')];
  const sameMarkup=bgTiles.length>0&&accTiles.length>0
    &&bgTiles.every(t=>t.classList.contains('theme-swatch')&&t.querySelector('.theme-swatch-preview')&&t.querySelector('.theme-swatch-hex'))
    &&accTiles.every(t=>t.classList.contains('theme-swatch')&&t.querySelector('.theme-swatch-preview')&&t.querySelector('.theme-swatch-hex'));
  console.log(`2. background tiles ${bgTiles.length} / accent tiles ${accTiles.length} | same control markup: ${record('2 swatch markup',sameMarkup)}`);
  const seen=[];
  for(const id of ['paper','mist','sand','graphite']){
    const t=c.querySelector(`[data-ui-background="${id}"]`); if(!t){seen.push(id+':missing');continue;}
    t.click(); await sleep(100);
    seen.push(`${id}=${cssVar('--bg-app')},pressed:${t.getAttribute('aria-pressed')},stored:${d.documentElement.dataset.uiBackground}`);
  }
  console.log('   ' + seen.join('  '));
  console.log('   four different page colours: ' + record('2 background selection', new Set(seen.map(s=>s.split('=')[1].split(',')[0])).size===4));
  c.querySelector('[data-ui-background="mist"]').click(); await sleep(100);
  setMode('light'); await sleep(120); const l=[d.documentElement.dataset.theme,cssVar('--bg-app')];
  setMode('dark'); await sleep(120); const dk=[d.documentElement.dataset.theme,cssVar('--bg-app')];
  console.log(`   mode over a chosen background: light=${l.join(' ')} dark=${dk.join(' ')}  ${record('3 mode over background',l[0]==='light'&&dk[0]==='dark')}`);
  const resetBtn=c.querySelector('#btnResetAppearance'); if(resetBtn){resetBtn.click(); await sleep(150);}

  // ── 4 & 5. presets ───────────────────────────────────────────────────────
  const dashTab=d.querySelector('[data-tab="dashboard"]');
  if(dashTab){dashTab.click(); await sleep(300);}
  const quick=d.getElementById('btnQuickExpense');
  if(!quick){console.log('\n4/5. could not reach the quick-expense button');process.exit(1);}
  quick.click();
  const waitFor=async(fn,ms=4000)=>{const t=Date.now();while(Date.now()-t<ms){const v=fn();if(v)return v;await sleep(50);}return null;};
  const box=await waitFor(()=>d.getElementById('microPresets'));
  if(!box){console.log('\n4. the preset box never appeared  FAIL');process.exit(1);}
  const amtEl=d.getElementById('fAmount');
  const order=[]; const walk=el=>{if(!el)return; if(el.id==='microPresets'||el.id==='fAmount')order.push(el.id); [...el.children].forEach(walk);};
  walk(d.body);
  console.log(`\n4. form order: ${order.join(' -> ')}  ${record('4 presets above amount',order[0]==='microPresets')}`);
  const per=[];
  for(const seg of ['segExpense','segIncome','segMicro']){
    const b=d.getElementById(seg); if(!b){per.push(seg+':missing');continue;}
    b.click(); await sleep(180);
    const box=d.getElementById('microPresets'), amt=d.getElementById('fAmount');
    per.push(`${seg.replace('seg','')}:` + (box&&amt ? (box.compareDocumentPosition(amt)&4 ? 'above-amount' : 'BELOW-amount') : 'NO-BOX'));
  }
  console.log('   ' + per.join('  '));
  record('4 presets on every type', per.length===3 && per.every(x=>x.endsWith('above-amount')));

  d.getElementById('segExpense')?.click(); await sleep(180);
  d.querySelector('#microPresetChips [data-micro-preset-add]').click(); await sleep(200);
  const formOpened=d.getElementById('microPresetEditor').hidden===false;
  d.getElementById('microPresetLabel').value='قهوه';
  d.getElementById('microPresetAmount').value='25000';
  d.getElementById('btnSaveMicroPreset').click(); await sleep(250);
  const label0=d.getElementById('btnManageMicroPresets').textContent.trim();
  const list0=d.getElementById('microPresetManageList').hidden;
  const form0=d.getElementById('microPresetEditor').hidden;
  d.getElementById('btnManageMicroPresets').click(); await sleep(200);
  const label1=d.getElementById('btnManageMicroPresets').textContent.trim();
  const list1=d.getElementById('microPresetManageList').hidden;
  const form1=d.getElementById('microPresetEditor').hidden;
  const rows=d.querySelectorAll('#microPresetManageList [data-micro-preset-edit]').length;
  const ok5 = label1!==label0 && !list1 && rows===1 && form1 && formOpened && form0;
  console.log(`5. "+" opens the form: ${formOpened?'yes':'no'} | saving closes it: ${form0?'yes':'no'} | Edit: "${label0}" -> "${label1}" | list ${list0?'hidden':'shown'} -> ${list1?'hidden':'shown'} (${rows} row) | form stays ${form1?'closed':'OPEN'}  ${record('5 Edit lists presets',ok5)}`);
  const st=w.AppStore.getSettings();
  console.log('   per-type lists:', JSON.stringify({expense:(st.expense_presets||[]).map(p=>p.label),income:(st.income_presets||[]).length,micro:(st.micro_presets||[]).length}));
  console.log('\nerrors:', errs.length?errs.join('; '):'none');
  
  const failed = results.filter(r => !r.ok);
  console.log(`\n${failed.length ? 'FAILED: ' + failed.map(r=>r.n).join(', ') : 'all five defects PASS'}`);
  process.exit(failed.length ? 1 : 0);
})().catch(e=>{console.log('CRASH',e.message);process.exit(1)});
