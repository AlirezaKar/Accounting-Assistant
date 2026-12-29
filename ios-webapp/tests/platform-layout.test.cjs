const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { join } = require('node:path');
const { test } = require('node:test');
const { JSDOM } = require('jsdom');

const layout = readFileSync(join(__dirname, '../js/features/platform-layout.js'), 'utf8');

test('phone layout fits the keyboard, not a user pinch zoom', () => {
  const { window } = new JSDOM('<main class="ios-content"><input></main>', { runScripts: 'outside-only' });
  try {
    const { document } = window;
    const input = document.querySelector('input');
    const scroller = input.parentElement;
    const viewport = Object.assign(new window.EventTarget(), { height: 800, scale: 1, offsetTop: 0 });
    window.visualViewport = viewport;
    window.innerHeight = 800;
    input.getBoundingClientRect = () => ({ top: 470, bottom: 500 });
    scroller.getBoundingClientRect = () => ({ top: 40, bottom: 480 });
    window.eval(layout);
    const { initKeyboardViewport } = window.AccountingFeatures.platformLayout();
    const { measure } = initKeyboardViewport();
    const keyboardOpen = () => document.body.classList.contains('kb-open');

    input.focus();
    viewport.height = 480;
    viewport.scale = 2;
    measure();
    assert.equal(keyboardOpen(), false);
    assert.equal(scroller.scrollTop, 0);

    viewport.scale = 1;
    measure();
    assert.equal(keyboardOpen(), true);
    assert.equal(scroller.scrollTop, 32, 'only the obscured portion plus breathing room is scrolled');

    input.blur();
    viewport.height = 800;
    measure();
    assert.equal(keyboardOpen(), false);
    assert.equal(document.documentElement.style.getPropertyValue('--kb-height'), '0px');
  } finally {
    window.close();
  }
});
