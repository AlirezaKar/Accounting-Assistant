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
