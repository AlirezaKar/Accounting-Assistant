// Self-update plumbing: the built app must notice a new build and reopen itself,
// and the version it is running must be visible in Settings → About.
const { test } = require('node:test');
const { JSDOM } = require('jsdom');
const { indexedDB } = require('fake-indexeddb');
const { webcrypto } = require('node:crypto');
const fs = require('fs');
const assert = require('node:assert/strict');
const root = require('node:path').join(__dirname, '..') + '/';

const read = (file) => fs.readFileSync(root + file, 'utf8');
const { evaluateClientScript } = require('./client-loader.cjs');



module.exports = {};

test("the build identity is visible and the service worker takes over exactly once", async () => {
  // Settings → About names the running build, the patch notes lead with it, and
  // index.html/sw.js pin the same asset versions. Then: a new worker is asked to
  // take over, the page reloads once, never in a loop, and not on first install.
  {
  const dom = new JSDOM(read('index.html'), { url: 'https://test.local', runScripts: 'outside-only', pretendToBeVisual: true });
  const w = dom.window;
  const d = w.document;
  const errors = [];
  w.addEventListener('error', (event) => errors.push(event.error));
  w.alert = () => {};
  w.confirm = () => true;
  Object.defineProperty(w, 'crypto', { value: webcrypto });
  w.indexedDB = indexedDB;
  w.TextEncoder = TextEncoder;
  w.TextDecoder = TextDecoder;
  w.setInterval = () => 0;
  for (const file of ['i18n', 'secure-storage', 'store-models', 'store', 'jalali-picker', 'biometric', 'motivation', 'bank-cards', 'app']) {
    evaluateClientScript(w, file);
  }
  await w.AppStore.ready;
  await new Promise((resolve) => setTimeout(resolve, 20));
  d.getElementById('btnTutorialSkip').click();

  // One build identity, reachable from the outside for a version check.
  assert(w.AppUpdate && w.AppUpdate.build, 'AppUpdate exposes the running build');
  assert.match(w.AppUpdate.build.version, /^\d+\.\d+$/);
  assert.equal(typeof w.AppUpdate.check, 'function');

  // Settings → About shows it next to a "check for updates" button.
  d.querySelector('[data-tab="more"]').click();
  d.querySelector('#iosContent [data-go-tab="settings"]').click();
  await new Promise((resolve) => setTimeout(resolve, 40));
  const buildLabel = d.getElementById('appBuildLabel');
  const checkButton = d.getElementById('btnCheckUpdate');
  assert(buildLabel, 'the About card names the running version');
  assert(buildLabel.textContent.includes(w.AppUpdate.build.label));
  assert(checkButton, 'the About card offers a manual update check');
  assert(checkButton.textContent.trim().length > 0);
  assert(d.querySelector('.build-row'));

  // The newest patch notes entry describes this release.
  const notes = d.querySelector('.patch-notes-card').textContent;
  assert(notes.includes(w.AppUpdate.build.label), 'patch notes lead with the running version');

  // Without a service worker the manual check says so instead of failing silently.
  const before = d.getElementById('iosToast').textContent;
  checkButton.click();
  await new Promise((resolve) => setTimeout(resolve, 20));
  assert.notEqual(d.getElementById('iosToast').textContent, before);
  // The version shown in About is the one declared in the build, so bumping the
  // build is a one-line change that cannot drift from the UI.
  const declared = read('js/app.js').match(/const APP_BUILD = Object\.freeze\(\{ version: "([\d.]+)", label: "v([\d.]+)"/);
  assert(declared, 'the build version is declared once');
  assert.equal(w.AppUpdate.build.version, declared[1], 'the running version matches the declared build');
  assert.equal(declared[1], declared[2], 'the label and the version agree');
  assert.deepEqual(errors, []);
  w.close();
  }

  {
  const app = read('js/app.js');
  const sw = read('sw.js');
  const html = read('index.html');

  // A new worker is asked to take over as soon as it finishes installing…
  assert.match(app, /function registerAppServiceWorker/);
  assert.match(app, /addEventListener\("controllerchange"/);
  assert.match(app, /postMessage\("SKIP_WAITING"\)/);
  assert.match(sw, /addEventListener\("message"/);
  assert.match(sw, /event\.data === "SKIP_WAITING"/);
  // …and the page reloads once, never in a loop, and not on a first install.
  assert.match(app, /if \(swState\.reloading\) return;/);
  assert.match(app, /bootHadController/);
  // A check runs when the app is shown again and periodically.
  assert.match(app, /visibilitychange/);
  assert.match(app, /checkForAppUpdate\(false\)/);
  // The registered worker is still cache-busted, so a new build is fetched.
  assert.match(read('vercel.json'), /sw\.js[\s\S]*no-cache, no-store/);

  // index.html and the service worker must agree on the asset versions,
  // otherwise a stale cache happily keeps serving the previous scripts.
  const versioned = (source) => [...source.matchAll(/\.\/(?:css|js)\/[a-z-]+\.(?:css|js)\?v=([\d.]+)/g)].map((m) => `${m[0].split('?')[0]}@${m[1]}`);
  const fromHtml = new Map(versioned(html).map((entry) => entry.split('@')));
  const fromSw = new Map(versioned(sw).map((entry) => entry.split('@')));
  for (const [asset, version] of fromHtml) {
    assert.equal(fromSw.get(asset), version, `${asset} is pinned to the same version in sw.js`);
  }
  // The cache name carries a build number: it has to keep growing so an older
  // worker can never win the race and serve yesterday's scripts.
  const cache = sw.match(/const CACHE_NAME = "accounting-assistant-ios-v(\d+)"/);
  assert(cache, 'the service worker cache has a versioned name');
  assert.ok(Number(cache[1]) >= 43, 'the cache name moves forward with each release');
  }
});
