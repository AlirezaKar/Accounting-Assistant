// Notices, viewport and customisation: three cross-cutting rules that belong to
// no single page, so they are checked against the source rather than a boot.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const root = path.join(__dirname, '..') + '/';

test('every notice carries a close that takes it away at once', () => {
  const app = require('./client-loader.cjs').readClientScript('features/notices');
  const html = fs.readFileSync(root + 'index.html', 'utf8');
  const css = fs.readFileSync(root + 'css/styles.css', 'utf8');
  // The toast has the same ✕ as the text fields, wired once at boot.
  assert.match(html, /id="btnDismissToast"/);
  assert.match(html, /class="ios-toast-text" id="iosToastText"/);
  assert.match(app, /function hideToast\(\)/);
  assert.match(app, /getElementById\("btnDismissToast"\)/);
  // Inline warnings are marked, and one module-level handler closes any of them.
  assert.match(app, /function bindNoticeCloses\(root\)/);
  assert.match(app, /data-notice/);
  assert.match(app, /function closeNotice\(node\)/);
  // The toast must be clickable while it is showing (it used to be a dead pill).
  assert.match(css, /\.ios-toast\.show \{[^}]*pointer-events:\s*auto/s);
  assert.match(css, /\.notice-close \{/);
});

test('the section under the keyboard is the visual viewport, not the layout one', () => {
  const app = require('./client-loader.cjs').readAppSource();
  const css = fs.readFileSync(root + 'css/styles.css', 'utf8');
  // The shell, the sheet and the centred windows follow visualViewport while a
  // keyboard is up, and the dock gives its strip to the form.
  assert.match(css, /body\.kb-open \.app-shell \{[^}]*height:\s*var\(--vv-height/s);
  assert.match(css, /body\.kb-open \.ios-sheet \{[^}]*max-height:\s*calc\(var\(--vv-height/s);
  assert.match(css, /body\.kb-open \.ios-toast \{[^}]*bottom:\s*calc\(var\(--kb-height/s);
  // The measurement itself, and the field being typed in is scrolled into view.
  assert.match(app, /const keyboard = Math\.max\(0, Math\.round\(layoutHeight - visible - top\)\)/);
  assert.match(app, /function keepFocusedFieldVisible\(\)/);
});

test('a CMS item can take any icon and any colour, not just the presets', () => {
  const app = require('./client-loader.cjs').readAppSource();
  const html = fs.readFileSync(root + 'index.html', 'utf8');
  const i18n = fs.readFileSync(root + 'js/i18n.js', 'utf8');
  const css = fs.readFileSync(root + 'css/styles.css', 'utf8');
  // A free text field for the icon, with the current glyph shown in the grid.
  assert.match(html, /id="quickCreateIconCustom"/);
  assert.match(app, /function normalizeCustomIcon\(value\)/);
  assert.match(app, /class="quick-create-swatch active is-custom"/);
  // Any colour: the platform wheel, a typed hex code, and a normaliser that
  // accepts short/full codes with or without the hash.
  assert.match(html, /type="color" id="quickCreateColorPicker"/);
  assert.match(html, /id="quickCreateColorHex"/);
  assert.match(app, /function normalizeCmsHexColor\(value\)/);
  assert.match(app, /class="quick-create-dot active is-custom"/);
  // A bad code is reported instead of being saved as a preset colour.
  assert.match(app, /quick_create_color_invalid/);
  assert.match(i18n, /quick_create_icon_custom_ph/);
  assert.match(i18n, /quick_create_color_pick/);
  assert.match(css, /\.quick-create-custom-row \{/);
  assert.match(css, /\.quick-create-color-pick input\[type="color"\]/);
});
