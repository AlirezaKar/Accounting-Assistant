const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("fs");
const path = require("path");

const css = fs.readFileSync(path.join(__dirname, "..", "css", "styles.css"), "utf8");

function blockAfter(marker) {
  const i = css.indexOf(marker);
  assert.notEqual(i, -1, `missing CSS rule: ${marker}`);
  const open = css.indexOf("{", i);
  const close = css.indexOf("}", open);
  return css.slice(open, close);
}

test(" scroll container can shrink inside the flex shell", () => {
  const block = blockAfter("\n.ios-content {");
  assert.match(block, /overflow-y:\s*auto/);
  assert.match(block, /min-height:\s*0/);
});

test("desktop frame mode reserves end clearance above the overlay dock", () => {
  const spacer = blockAfter("body.iphone-frame-mode .ios-content::after");
  const m = spacer.match(/height:\s*(\d+)px/);
  assert.ok(m, "frame-mode spacer height missing");
  // Dock is ~70px tall in frame mode; clearance must exceed it.
  assert.ok(Number(m[1]) >= 72, `spacer ${m[1]}px is shorter than the dock`);
});

test("desktop frame mode has a single (app) scrollbar", () => {
  const body = blockAfter("body.iphone-frame-mode {");
  assert.match(body, /overflow:\s*hidden/);
  assert.match(body, /height:\s*100dvh/);
});

test("phone layout keeps the dock in flow (no overlay clearance needed)", () => {
  const i = css.indexOf("@media (max-width: 599px)");
  assert.notEqual(i, -1);
  const mobile = css.slice(i, i + 700);
  assert.match(mobile, /\.ios-tabbar\s*\{[^}]*position:\s*relative/);
  assert.match(mobile, /\.ios-content\s*\{[^}]*min-height:\s*0/);
});
test("amount keypad and top undo banner have phone-friendly layout rules", () => {
  assert.match(blockAfter(".amount-keypad"), /grid-template-columns:\s*repeat\(3, 1fr\)/);
  assert.match(blockAfter(".undo-banner"), /position:\s*fixed/);
  assert.match(blockAfter(".undo-progress span"), /width:\s*100%/);
  assert.match(blockAfter(".draft-banner"), /display:\s*flex/);
});
test("design tokens define one spacing, radius, icon and control system", () => {
  for (const token of ["--space-1:", "--space-2:", "--space-3:", "--space-4:", "--space-5:", "--space-6:", "--radius-sm:", "--radius-md:", "--radius-lg:", "--icon-size-md:", "--control-height:"]) {
    assert.ok(css.includes(token), `missing token ${token}`);
  }
  assert.match(blockAfter("\n.ios-content {"), /gap:\s*var\(--space-4\)/);
  assert.match(blockAfter(".ios-card"), /padding:\s*var\(--space-4\)/);
  assert.match(blockAfter("\n.btn-primary {"), /min-height:\s*var\(--control-height\)/);
  assert.match(blockAfter(".icon-action-btn svg"), /width:\s*var\(--icon-size-sm\)/);
});

test("interactive states cover focus, disabled, loading, error and selected themes", () => {
  assert.match(css, /:focus-visible\s*\{[^}]*outline:\s*3px solid var\(--focus-ring\)/s);
  assert.match(blockAfter("button:disabled"), /cursor:\s*not-allowed/);
  assert.match(blockAfter(".is-loading::after"), /animation:\s*loading-spin/);
  assert.match(css, /\[aria-invalid="true"\]/);
  assert.match(blockAfter('.theme-swatch[aria-pressed="true"]'), /border-color:\s*var\(--accent\)/);
  assert.match(blockAfter("\n.theme-swatch {"), /min-height:\s*var\(--control-height\)/);
});
