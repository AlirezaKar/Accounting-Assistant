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




































// --- Feedback (the one page that talks to a server) ------------------------
const appSource = fs.readFileSync(path.join(__dirname, "..", "js", "app.js"), "utf8");
const i18nSource = fs.readFileSync(path.join(__dirname, "..", "js", "i18n.js"), "utf8");
const swSource = fs.readFileSync(path.join(__dirname, "..", "sw.js"), "utf8");
const repoRoot = path.join(__dirname, "..");

test("phone and desktop shells scroll without a deadzone", () => {
  // One scroll container per mode, one phone media block, and no composited
  // layer that can offset a tap from what is painted under the finger.
  {
  const block = blockAfter("\n.ios-content {");
  assert.match(block, /overflow-y:\s*auto/);
  assert.match(block, /min-height:\s*0/);
  }

  {
  const spacer = blockAfter("body.iphone-frame-mode .ios-content::after");
  const m = spacer.match(/height:\s*(\d+)px/);
  assert.ok(m, "frame-mode spacer height missing");
  // Dock is ~70px tall in frame mode; clearance must exceed it.
  assert.ok(Number(m[1]) >= 72, `spacer ${m[1]}px is shorter than the dock`);
  }

  {
  const body = blockAfter("body.iphone-frame-mode {");
  assert.match(body, /overflow:\s*hidden/);
  assert.match(body, /height:\s*100dvh/);
  }

  {
  const i = css.indexOf("@media (max-width: 599px)");
  assert.notEqual(i, -1);
  const mobile = css.slice(i, i + 700);
  assert.match(mobile, /\.ios-tabbar\s*\{[^}]*position:\s*relative/);
  assert.match(mobile, /\.ios-content\s*\{[^}]*min-height:\s*0/);
  }

  {
  // Same specificity (.ios-tabbar) => the later declaration wins, so the phone
  // block must come after the desktop (fixed) dock definition or the dock
  // floats over the last rows of every page again.
  const phoneBlock = css.indexOf("@media (max-width: 599px)");
  const fixedDock = css.indexOf(".ios-tabbar {\n  position: fixed;");
  assert.notEqual(phoneBlock, -1, "missing phone media query");
  assert.notEqual(fixedDock, -1, "missing desktop dock rule");
  assert.ok(
    phoneBlock > fixedDock,
    "phone layout block must be declared after the desktop dock rule"
  );
  assert.equal(css.indexOf("@media (max-width: 599px)", phoneBlock + 1), -1, "phone block should be defined once");

  // Only the inner scroller may move on phones: no document-level bounce.
  const phone = css.slice(phoneBlock, css.length);
  assert.match(phone, /html,\s*body\s*\{[^}]*overflow:\s*hidden/s);
  assert.match(phone, /\.app-shell\s*\{[^}]*height:\s*100dvh/s);
  }

  {
  const mobileStart = css.indexOf("@media (max-width: 599px)");
  assert.notEqual(mobileStart, -1);
  const mobile = css.slice(mobileStart, mobileStart + 900);
  assert.match(mobile, /\.ios-content\s*\{[^}]*flex:\s*1 1 0;[^}]*height:\s*0;[^}]*min-height:\s*0;/s);
  const frame = blockAfter("body.iphone-frame-mode .ios-content {");
  assert.match(frame, /flex-basis:\s*0/);
  assert.match(frame, /height:\s*0/);
  assert.match(blockAfter("\n.ios-content {"), /overscroll-behavior-y:\s*contain/);
  }

  {
  const dock = blockAfter("\n.ios-tabbar {");
  assert.match(dock, /padding:\s*var\(--space-1\)\s+var\(--space-2\)\s+calc\(var\(--space-1\) \+ env\(safe-area-inset-bottom, 6px\)\)/);
  assert.match(blockAfter(".tab-item {"), /min-height:\s*var\(--control-height\)/);
  assert.match(blockAfter(".tab-fab {"), /min-height:\s*var\(--control-height\)/);
  assert.match(blockAfter("body.iphone-frame-mode .ios-tabbar {"), /padding-bottom:\s*var\(--space-2\)/);
  }

  {
  // Only the inner scroller may move; the document is pinned to the viewport so
  // the painted app can never drift away from its hit areas.
  const phoneStart = css.indexOf("@media (max-width: 599px)");
  const phone = css.slice(phoneStart);
  assert.match(phone, /html,\s*body\s*\{[^}]*position:\s*fixed/s);
  assert.match(phone, /\.app-shell\s*\{[^}]*position:\s*fixed[^}]*inset:\s*0/s);

  // The scroll container keeps native momentum scrolling but drops the legacy
  // compositing layer that used to offset touches, and never re-anchors content
  // under a finger.
  const scroller = blockAfter("\n.ios-content {");
  assert.doesNotMatch(scroller, /-webkit-overflow-scrolling/);
  assert.match(scroller, /touch-action:\s*pan-y/);
  assert.match(scroller, /overflow-anchor:\s*none/);

  // No transform on freshly rendered rows, and no sticky header inside a
  // non-scrolling flex parent (both leave stale composited hit layers on iOS).
  const appear = css.slice(css.indexOf("@keyframes appear"), css.indexOf("@keyframes appear") + 120);
  assert.doesNotMatch(appear, /transform/);
  assert.match(blockAfter("\n.ios-header {"), /position:\s*relative/);

  // Nothing hidden may intercept a tap.
  assert.match(css, /\[hidden\]\s*\{[^}]*pointer-events:\s*none/s);
  assert.match(css, /\.modal-backdrop:not\(\.open\)/);
  }
});

test("the transaction sheet keeps save/cancel reachable and the undo banner animates", () => {
  // Native amount entry (no in-sheet keypad), a sticky footer, and the
  // three-second drain that lifts the undo card out of the phone.
  {
  assert.doesNotMatch(css, /\.amount-keypad|\.amount-key\s*\{/);
  assert.match(blockAfter(".undo-banner"), /position:\s*fixed/);
  assert.match(blockAfter(".undo-progress span"), /width:\s*100%/);
  assert.match(blockAfter(".draft-banner"), /display:\s*flex/);
  }

  {
  assert.match(blockAfter(".undo-banner {"), /transition:[^;]*transform/);
  const leaving = blockAfter(".undo-banner.leaving");
  assert.match(leaving, /opacity:\s*0/);
  assert.match(leaving, /transform:\s*translate\(-50%,\s*-\d+%\)/);
  assert.match(leaving, /transition:[^;]*cubic-bezier/);
  assert.match(blockAfter(".undo-progress span"), /border-radius/);
  }

  {
  const bar = blockAfter("\n.sheet-footer {");
  assert.match(bar, /position:\s*sticky/);
  assert.match(bar, /bottom:\s*0;/);
  assert.match(bar, /margin:[^;]*calc\(-1 \* var\(--space-5\)\)/);
  assert.match(bar, /background:\s*var\(--bg-app\)/);
  assert.match(bar, /env\(safe-area-inset-bottom/);
  assert.doesNotMatch(css, /\.sheet-topbar/);
  const sheet = blockAfter("\n.ios-sheet.has-sticky-actions {");
  assert.match(sheet, /padding-bottom:\s*0/);
  assert.match(sheet, /scroll-padding-bottom:/);
  assert.match(blockAfter(".ios-sheet.has-sticky-actions .form-group"), /margin-bottom:\s*var\(--space-5\)/);
  }
});

test("design system: tokens, states, compact buttons, settings and dock layout", () => {
  // Tokens drive spacing/radius/controls, interactive states are visible, and
  // compact buttons win the cascade over the full-width base buttons.
  {
  for (const token of ["--space-1:", "--space-2:", "--space-3:", "--space-4:", "--space-5:", "--space-6:", "--radius-sm:", "--radius-md:", "--radius-lg:", "--icon-size-md:", "--control-height:"]) {
    assert.ok(css.includes(token), `missing token ${token}`);
  }
  assert.match(blockAfter("\n.ios-content {"), /gap:\s*var\(--space-4\)/);
  assert.match(blockAfter(".ios-card"), /padding:\s*var\(--space-4\)/);
  assert.match(blockAfter("\n.btn-primary {"), /min-height:\s*var\(--control-height\)/);
  assert.match(blockAfter(".icon-action-btn svg"), /width:\s*var\(--icon-size-sm\)/);
  // A transaction row is three stacked lines: icon + full title, amount +
  // category, then the date and the action buttons on their own rail. The
  // title may wrap to two lines instead of being cut to a handful of glyphs.
  assert.match(blockAfter("\n.tx-main-row {"), /flex-direction:\s*column/);
  assert.match(blockAfter("\n.tx-title-btn {"), /flex:\s*1/);
  assert.match(blockAfter(".tx-title-text {"), /-webkit-line-clamp:\s*2/);
  assert.match(blockAfter(".tx-meta-row {"), /padding-inline-start:\s*calc\(var\(--icon-badge-size\)/);
  assert.match(blockAfter(".tx-foot-row {"), /justify-content:\s*space-between/);
  }

  {
  assert.match(css, /:focus-visible\s*\{[^}]*outline:\s*3px solid var\(--focus-ring\)/s);
  assert.match(blockAfter("button:disabled"), /cursor:\s*not-allowed/);
  assert.match(blockAfter(".is-loading::after"), /animation:\s*loading-spin/);
  assert.match(css, /\[aria-invalid="true"\]/);
  assert.match(blockAfter('.theme-swatch[aria-pressed="true"]'), /border-color:\s*var\(--accent\)/);
  assert.match(blockAfter("\n.theme-swatch {"), /min-height:\s*var\(--control-height\)/);
  // Background tiles preview a page, not one flat colour: a page-coloured
  // square, a card surface inside it, an accent bar, and the colour code.
  assert.match(blockAfter(".theme-swatch-preview {"), /width:\s*34px/);
  assert.match(blockAfter(".theme-swatch-preview::before"), /background:\s*var\(--swatch-card\)/);
  assert.match(blockAfter(".theme-swatch-preview::after"), /background:\s*var\(--swatch-accent\)/);
  assert.match(blockAfter(".theme-swatch-hex {"), /font-size:\s*10\.5px/);
  }

  {
  // .btn-primary/.btn-secondary are width:100%; a later compact modifier must
  // override that or in-card actions render as giant full-width bars.
  const base = css.indexOf("\n.btn-primary {");
  const modifier = css.indexOf(".btn-primary.btn-compact,");
  assert.notEqual(base, -1, "missing .btn-primary base");
  assert.notEqual(modifier, -1, "missing compact button modifier");
  assert.ok(modifier > base, "compact modifier must be declared after the base buttons");
  const block = css.slice(css.indexOf("{", modifier), css.indexOf("}", modifier));
  assert.match(block, /width:\s*auto/);
  assert.match(block, /min-height:\s*var\(--control-height-sm\)/);
  }

  {
  assert.match(blockAfter("\n.settings-card {"), /display:\s*grid/);
  const block = blockAfter("\n.setting-block {");
  assert.match(block, /border-top:\s*1px solid var\(--border-color\)/, "blocks separate with hairlines");
  assert.match(blockAfter("\n.segmented {"), /grid-auto-flow:\s*column/);
  assert.match(blockAfter("\n.option-row {"), /min-height:\s*var\(--control-height\)/);
  assert.match(blockAfter("\n.option-row.active .option-check"), /background:\s*var\(--accent\)/);
  assert.match(blockAfter("\n.color-studio {"), /border:\s*1px solid var\(--border-color\)/);
  assert.match(blockAfter("\n.color-code-row {"), /border-top:\s*1px solid var\(--border-color\)/);
  }

  {
  assert.match(blockAfter("\n.settings-group {"), /display:\s*grid/);
  assert.match(blockAfter("\n.setting-row + .setting-row"), /border-top:\s*1px solid var\(--border-color\)/);
  const labels = blockAfter("\n.tab-item span:last-child,");
  assert.match(labels, /word-break:\s*normal/);
  assert.doesNotMatch(labels, /overflow-wrap:\s*anywhere/, "dock labels must not break mid-word");
  }

  {
  assert.match(blockAfter("\n.color-wheel {"), /touch-action:\s*none/);
  const wheel = blockAfter("\n.color-wheel-wrap {");
  assert.ok(/conic-gradient/.test(wheel), "wheel needs a gradient fallback");
  assert.match(blockAfter("\n.color-wheel-knob {"), /pointer-events:\s*none/);
  assert.match(blockAfter("\n.color-hex-input {"), /direction:\s*ltr/);
  assert.match(blockAfter(".color-hex-input.invalid"), /border-color:\s*var\(--expense\)/);
  assert.match(blockAfter(".color-preset {" ), /border-radius:\s*50%/);
  // The custom tile's rainbow marker moved from a dot onto the shared preview
  // element when both swatch grids were unified; it must still be a rainbow.
  assert.match(blockAfter(".theme-swatch-custom .theme-swatch-preview::after"), /conic-gradient/);
  // No rule may target the retired dot class, or the marker would vanish.
  assert.equal(css.indexOf(".theme-swatch-dot-custom"), -1);
  assert.match(blockAfter(".color-lightness-input::-webkit-slider-runnable-track"), /linear-gradient/);
  }
});

test("every phrase in both dictionaries matches and stays short", () => {
  // fa and en define the same keys, no Persian leaks into English, hints stay
  // to one line, and every key a page asks for exists in both languages.
  {
  const src = fs.readFileSync(path.join(__dirname, "..", "js", "i18n.js"), "utf8");
  const faBlock = src.slice(src.indexOf("    fa: {"), src.indexOf("    en: {"));
  const enStart = src.indexOf("    en: {");
  const enBlock = src.slice(enStart, src.indexOf("  };", enStart));
  const keysOf = (block) => new Set([...block.matchAll(/^\s{6}([a-zA-Z0-9_]+):/gm)].map((m) => m[1]));
  const fa = keysOf(faBlock);
  const en = keysOf(enBlock);
  assert.deepEqual([...fa].filter((k) => !en.has(k)), [], "keys missing from en");
  assert.deepEqual([...en].filter((k) => !fa.has(k)), [], "keys missing from fa");
  // And no Persian copy may leak into the English dictionary.
  assert.doesNotMatch(enBlock, /[\u0600-\u06FF]/);
  }

  {
  const i18n = fs.readFileSync(path.join(__dirname, "..", "js", "i18n.js"), "utf8");
  const faBlock = i18n.slice(i18n.indexOf("    fa: {"), i18n.indexOf("    en: {"));
  const enBlock = i18n.slice(i18n.indexOf("    en: {"), i18n.indexOf("\n  };", i18n.indexOf("    en: {")));
  const hintKeys = /(hint|desc|_sub|subtitle|_tip)$/;
  const long = [];
  for (const [lang, block] of [["fa", faBlock], ["en", enBlock]]) {
    const entries = block.matchAll(/^ {6}(\w+): "((?:[^"\\]|\\.)*)",$/gm);
    for (const [, key, value] of entries) {
      if (hintKeys.test(key) && value.length > 80) long.push(`${lang}.${key} (${value.length})`);
    }
  }
  assert.deepEqual(long, [], "hints and descriptions must stay brief");
  }

  {
  const block = (marker) => {
    const start = i18nSource.indexOf(marker);
    const end = i18nSource.indexOf("  };\n", start);
    return i18nSource.slice(start, end);
  };
  const fa = block("    fa: {\n");
  const en = block("    en: {\n");
  const keys = (text) => new Set([...text.matchAll(/^\s{6}(feedback_[a-z0-9_]+):/gm)].map((m) => m[1]));
  const faKeys = keys(fa);
  const enKeys = keys(en);
  assert.ok(faKeys.size >= 25, "feedback copy is present");
  assert.deepEqual([...faKeys].sort(), [...enKeys].sort(), "fa and en feedback keys match");
  }

  {
  const app = fs.readFileSync(path.join(__dirname, "..", "js", "app.js"), "utf8");
  const i18n = fs.readFileSync(path.join(__dirname, "..", "js", "i18n.js"), "utf8");
  const tagsField = app.slice(app.indexOf('id="fTags"'), app.indexOf('id="fNotes"'));
  assert.match(tagsField, /<p class="field-hint">\$\{tr\("tags_hint", lang\)\}<\/p>/);
  const faHint = i18n.match(/tags_hint: "([^"]+)"/);
  assert.ok(faHint, "tags_hint is missing");
  assert.match(faHint[1], /ویرگول/);
  assert.ok(faHint[1].length <= 45, `hint is too long: ${faHint[1]}`);
  assert.match(blockAfter("\n.field-hint {"), /font-size:\s*11px/);
  }
});

test("the new-transaction form validates, de-duplicates and labels itself", () => {
  // Title + amount are required, duplicates warn first, labels are only saved
  // once the transaction exists, and editing never re-dates a record.
  {
  const app = fs.readFileSync(path.join(__dirname, "..", "js", "app.js"), "utf8");
  const i18n = fs.readFileSync(path.join(__dirname, "..", "js", "i18n.js"), "utf8");
  // Both fields must be filled in: an empty one is marked and focused instead of
  // being stored as "untitled / 0".
  const submit = app.slice(app.indexOf("const submitTransaction"), app.indexOf('const saveButton = document.getElementById("btnSubmitTx")'));
  assert.doesNotMatch(submit, /tx_untitled/, "a blank title is not turned into a default any more");
  assert.match(submit, /if \(!title\) \{[\s\S]*?markFieldError\(titleField\)[\s\S]*?showToast\(tr\("err_title", lang\)\)/);
  assert.match(submit, /if \(!\(amt > 0\)\) \{[\s\S]*?markFieldError\(amountField\)[\s\S]*?showToast\(tr\("err_amount", lang\)\)/);
  assert.match(i18n, /err_title: "لطفاً عنوان را وارد کنید\."/);
  assert.match(i18n, /err_amount: "لطفاً مبلغ معتبری بزرگتر از صفر وارد کنید\."/);
  // The amount comes before the title, and both sit above the labels field.
  // The amount block itself is built once by amountEntryHtml() so the
  // transaction, goal and goal-entry sheets cannot drift apart.
  const amountAt = app.indexOf('${amountEntryHtml({');
  const titleAt = app.indexOf('id="fTitle"');
  const tagsAt = app.indexOf('id="fTags"');
  assert.ok(amountAt > 0 && amountAt < titleAt, "the amount field is above the title field");
  assert.ok(titleAt < tagsAt, "the amount and title are above the labels field");
  // Duplicates compare only the title and the amount, and are matched leniently.
  assert.match(app, /function findDuplicateTransaction\(title, amountToman, ignoreId\)/);
  const dupFn = app.slice(app.indexOf("function findDuplicateTransaction"), app.indexOf("// Display name of a saved tag"));
  assert.match(dupFn, /amount_toman\) \|\| 0\) === amount/);
  assert.match(dupFn, /normalizeTagKey\(tx\.title\) === key/);
  // The warning is a real warning box inside the sheet, not an alert, and it
  // only appears for new transactions (never while editing a record).
  assert.match(app, /id="txDuplicateWarning"/);
  assert.match(app, /if \(!modalState\.editingId && !skipDuplicateCheck\)/);
  assert.match(app, /id="btnSaveDuplicate"/);
  assert.match(i18n, /dup_save_anyway:/);
  assert.match(i18n, /dup_warning:/);
  assert.match(blockAfter("\n.sheet-warning {"), /background:\s*var\(--warning-soft\)/);
  assert.match(blockAfter("\n.sheet-warning[hidden] {"), /display:\s*none/);
  // The warning's own actions stay out of .quick-actions-row, which ui-smoke
  // asserts is unique inside the sheet (the sticky footer).
  assert.match(app, /class="sheet-warning-actions"/);
  assert.match(blockAfter("\n.sheet-warning-actions {"), /display:\s*flex/);
  }

  {
  const app = fs.readFileSync(path.join(__dirname, "..", "js", "app.js"), "utf8");
  const submit = app.slice(app.indexOf("const submitTransaction"), app.indexOf('const saveButton = document.getElementById("btnSubmitTx")'));
  assert.match(submit, /tags: resolveTagParts\(\)\.join\(", "\)/);
  assert.ok(
    submit.indexOf("Store.saveTransaction(") < submit.indexOf("persistNewTags()"),
    "labels are stored after the transaction exists"
  );
  // Typing (or leaving the field) no longer writes anything to the label list.
  const tagBlock = app.slice(
    app.indexOf('const tagsField = document.getElementById("fTags");'),
    app.indexOf("// ---- Dropdowns end with \"add new\" ----")
  );
  assert.match(tagBlock, /addEventListener\("input", syncTagChipState\)/);
  assert.doesNotMatch(tagBlock, /addEventListener\("change"/);
  assert.doesNotMatch(tagBlock, /addEventListener\("blur"/);
  assert.doesNotMatch(tagBlock, /persistNewTags/);
  assert.match(app, /const resolveTagParts = \(\) => \{/);
  }

  {
  const app = fs.readFileSync(path.join(__dirname, "..", "js", "app.js"), "utf8");
  // Chips carry state, and a shared helper keeps it in sync with the field.
  assert.match(app, /class="chip-btn tag-chip" aria-pressed="false" data-add-tag=/);
  assert.match(app, /const syncTagChipState = \(\) => \{/);
  assert.match(app, /btn\.classList\.toggle\("active", isOn\)/);
  assert.match(app, /btn\.setAttribute\("aria-pressed", String\(isOn\)\)/);
  // Tapping an active chip removes the label, tapping a plain one adds it.
  assert.match(app, /if \(btn\.classList\.contains\("active"\)\) removeTagFromField\(tag\);\s*\n\s*else addTagToField\(tag\);/);
  // Typing in the field re-syncs the highlight, and so does a fresh render.
  assert.match(app, /tagsField\.addEventListener\("input", syncTagChipState\)/);
  assert.match(app, /bindTagChipRow\(\);\s*\n\s*syncTagChipState\(\);/);
  assert.match(blockAfter("\n.tag-chip.active {"), /background:\s*var\(--accent\)/);
  assert.match(blockAfter("\n.tag-chip.active {"), /color:\s*var\(--on-accent\)/);
  }

  {
  const app = fs.readFileSync(path.join(__dirname, "..", "js", "app.js"), "utf8");
  const i18n = fs.readFileSync(path.join(__dirname, "..", "js", "i18n.js"), "utf8");
  // The trailing row is part of the select and always rendered last.
  assert.match(app, /sel_add_category/);
  assert.match(app, /sel_add_account/);
  assert.match(app, /value="__create__"/);
  assert.match(app, /function bindSelectCreate/);
  assert.match(app, /function refreshTxSelect/);
  // Empty groups say so instead of showing an empty dropdown.
  assert.match(app, /sel_empty_category/);
  assert.match(app, /sel_empty_account/);
  // One window serves category, account and tag creation.
  assert.match(app, /function openQuickCreate/);
  assert.match(app, /group_type: groupType/);
  assert.match(i18n, /quick_create_tag/);
  // Typed tags are persisted to the CMS list...
  assert.match(app, /function persistNewTags|const persistNewTags/);
  assert.match(app, /group_type: "tag"/);
  // ...but a word that already exists in a slightly different spelling is
  // recognised instead of being saved twice.
  assert.match(app, /function normalizeTagKey/);
  assert.match(app, /function findSavedTag/);
  assert.match(app, /replace\(\/\[أإآٱ\]\/g, "ا"\)/);
  assert.match(css, /\.quick-create-card/);
  // The manual "new label" button is gone: typing is enough.
  assert.ok(!/tag-add-chip/.test(css), "no add-tag chip styling");
  assert.ok(!/btnAddTagChip/.test(app), "no add-tag chip button");
  assert.ok(!/sel_add_tag/.test(i18n), "no add-tag copy");
  }

  {
  const store = fs.readFileSync(path.join(__dirname, "..", "js", "store.js"), "utf8");
  const i18n = fs.readFileSync(path.join(__dirname, "..", "js", "i18n.js"), "utf8");
  // parseDateInput accepts a fallback and only defaults to today when nothing
  // usable is available at all.
  assert.match(i18n, /function parseDateInput\(dateStr, fallbackStr = ""\)/);
  assert.match(i18n, /return parseDateInput\(fallback, ""\)/);
  // saveTransaction feeds the record's previous date in as that fallback.
  assert.match(store, /const previousDate = previous \? previous\.jalali_date \|\| previous\.iso_date/);
  assert.match(store, /parseDateInput\(incomingDate, previousDate\)/);
  }
});

test("the list is ordered by real dates and drafts survive reopening once", () => {
  {
  const store = fs.readFileSync(path.join(__dirname, "..", "js", "store.js"), "utf8");
  const app = fs.readFileSync(path.join(__dirname, "..", "js", "app.js"), "utf8");
  const i18n = fs.readFileSync(path.join(__dirname, "..", "js", "i18n.js"), "utf8");
  assert.match(store, /function transactionDayKey\(tx\) \{/);
  assert.match(store, /function compareTransactions\(a, b\) \{/);
  assert.match(store, /\.sort\(compareTransactions\)/);
  assert.doesNotMatch(store, /localeCompare\(String\(a\.iso_date/, "locale collation is not used on dates");
  // Records without an ISO date fall back to their Jalali date, never to "".
  const keyFn = store.slice(store.indexOf("function transactionDayKey"), store.indexOf("function compareTransactions"));
  assert.match(keyFn, /jalali_date/);
  assert.match(keyFn, /return "0000-00-00"/);
  // The page groups days with the same key, so one day cannot split in two.
  assert.match(app, /const key = Store\.transactionDayKey\(tx\)/);
  // Reading a date never silently falls back to today for a valid day-first or
  // dotted value.
  assert.match(i18n, /replace\(\/\[-\.\]\/g, "\/"\)/);
  assert.match(i18n, /if \(!yearFirst && yearLast\) parts = \[c, b, a\]/);
  }

  {
  const app = fs.readFileSync(path.join(__dirname, "..", "js", "app.js"), "utf8");
  // The banner is tied to the restore path, not to any re-render.
  assert.match(app, /function renderModalForm\(existing, prefillAmount, prefillNotes, lang, formData = null, options = \{\}\)/);
  assert.match(app, /const showDraftBanner = Boolean\(modalState\.draftBanner && validDraft && !existing\)/);
  assert.match(app, /\{ fromDraft: Boolean\(draft\) \}/);
  // Drafts are written when the sheet closes, not on every keystroke...
  assert.doesNotMatch(app, /el\.addEventListener\("input", captureTxDraftFromForm\)/);
  assert.match(app, /function closeTransactionModal\(\) \{\s*\n\s*if \(!suppressTxDraftCapture\) captureTxDraftFromForm\(\);/);
  // ...and a type switch keeps the values without touching the draft.
  const switchFn = app.slice(app.indexOf("const switchTxType"), app.indexOf('document.getElementById("segExpense")'));
  assert.doesNotMatch(switchFn, /storeTxDraft/);
  assert.match(switchFn, /renderModalForm\(existing, null, "", lang, currentForm\)/);
  }
});

test("lock screen, recovery code and the six-digit passcode", () => {
  {
  const html = fs.readFileSync(path.join(__dirname, "..", "index.html"), "utf8");
  const app = fs.readFileSync(path.join(__dirname, "..", "js", "app.js"), "utf8");
  assert.match(html, /id="btnForgotPin"/);
  assert.match(html, /id="recoveryOptionsOverlay"/);
  assert.match(html, /id="recoveryMethodList"/);
  assert.match(html, /id="recoveryCodeInput"/);
  assert.match(html, /id="pinConfirmOverlay"/);
  // Methods are data, so adding one is a single entry.
  assert.match(app, /const RECOVERY_METHODS = \[/);
  assert.match(app, /function renderRecoveryMethods/);
  assert.match(app, /data-recovery-method/);
  assert.match(app, /function generateRecoveryCode/);
  assert.match(app, /function normalizeRecoveryCode/);
  assert.match(app, /app_recovery_code/);
  // Turning the lock off must ask for the current passcode.
  assert.match(app, /pin_confirm_disable_title/);
  assert.match(css, /\.lock-forgot-btn/);
  assert.match(css, /\.recovery-window/);
  assert.match(css, /\.recovery-option/);
  assert.match(css, /\.recovery-code-value/);
  }

  {
  const app = fs.readFileSync(path.join(__dirname, "..", "js", "app.js"), "utf8");
  const html = fs.readFileSync(path.join(__dirname, "..", "index.html"), "utf8");
  const i18n = fs.readFileSync(path.join(__dirname, "..", "js", "i18n.js"), "utf8");
  const setup = app.slice(app.indexOf('id="pinSetupInput"'), app.indexOf('placeholder="${tr("pin_placeholder"'));
  assert.match(setup, /maxlength="6"/);
  assert.match(app, /toEnglishDigits\(pinInput\.value\.trim\(\)\)\.replace\(\/\[\^0-9\]\/g, ""\)\.slice\(0, 6\)/);
  for (const id of ["unlockPinInput", "pinConfirmInput"]) {
    const block = html.slice(html.indexOf(`id="${id}"`), html.indexOf("/>", html.indexOf(`id="${id}"`)));
    assert.match(block, /maxlength="6"/, `${id} must stop at six digits`);
  }
  assert.match(i18n, /err_pin_invalid: "رمز عبور باید بین ۴ تا ۶ رقم باشد\."/);
  assert.match(i18n, /err_pin_invalid: "The passcode must be 4 to 6 digits\."/);
  }
});

test("micro presets, CMS item windows and bank-SMS templates", () => {
  // The data models, the one window that renders them, and the per-bank SMS
  // shapes that fill a transaction from a message.
  {
  const app = fs.readFileSync(path.join(__dirname, "..", "js", "app.js"), "utf8");
  const i18n = fs.readFileSync(path.join(__dirname, "..", "js", "i18n.js"), "utf8");
  const store = fs.readFileSync(path.join(__dirname, "..", "js", "store.js"), "utf8");
  // Presets live in settings, one list per transaction type. `micro_presets`
  // stays as the key it has always been, so presets saved before expense and
  // income got their own lists keep working.
  assert.match(store, /micro_presets: \[\]/);
  assert.match(app, /function getMicroPresets/);
  assert.match(app, /function getTxPresets/);
  assert.match(app, /expense_presets/);
  assert.match(app, /income_presets/);
  // The form reads the list for whichever type is open, not micro only.
  assert.match(app, /const microPresets = getTxPresets\(txType\)/);
  // ...and the box is rendered above the amount, for every type.
  assert.equal(/txType === "micro"\s*\n?\s*\? `<div class="form-group micro-presets"/.test(app), false);
  assert.match(app, /data-micro-preset-add/);
  assert.match(app, /data-micro-preset-delete/);
  assert.match(app, /function saveMicroPresets|const saveMicroPresets/);
  assert.match(i18n, /micro_presets_title/);
  assert.match(css, /\.micro-presets \{/);
  assert.match(css, /\.preset-chip/);
  assert.match(css, /\.micro-preset-editor/);
  // Compact layout: name + amount share a row, optional fields fold away.
  assert.match(blockAfter(".micro-preset-row"), /grid-template-columns:\s*1\.4fr 1fr/);
  assert.match(blockAfter(".micro-preset-grid"), /grid-template-columns:\s*1fr 1fr/);
  assert.match(css, /\.micro-preset-more/);
  }

  {
  const app = fs.readFileSync(path.join(__dirname, "..", "js", "app.js"), "utf8");
  const i18n = fs.readFileSync(path.join(__dirname, "..", "js", "i18n.js"), "utf8");
  // A micro-preset tab lives next to the other CMS models.
  assert.match(app, /"micro_preset",/);
  assert.match(app, /function presetToCmsItem/);
  assert.match(app, /function cmsGroupItems/);
  assert.match(i18n, /cms_group_micro_preset/);
  // The window renders the preset model (amount + optional transaction fields).
  assert.match(app, /micro_preset: \[/);
  assert.match(app, /key: "amount_toman"/);
  assert.match(app, /type: "select", source: "micro_category"/);
  assert.match(app, /function cmsFieldOptions/);
  // Presets are edited through settings, not as CMS rows.
  assert.match(app, /saveMicroPresets\(getMicroPresets\(\)\.filter/);
  // The in-sheet editor writes to the open type's list.
  assert.match(app, /saveTxPresets\(txType, presets\)/);
  // The preset box button turns on an editing mode instead of just opening a form.
  assert.match(app, /function startPresetEdit|const startPresetEdit/);
  assert.match(app, /const presetEditorIsEditing/);
  assert.match(app, /data-micro-preset-edit/);
  assert.match(i18n, /micro_preset_save_changes/);
  assert.match(css, /\.micro-preset-edit/);
  }

  {
  const app = fs.readFileSync(path.join(__dirname, "..", "js", "app.js"), "utf8");
  const i18n = fs.readFileSync(path.join(__dirname, "..", "js", "i18n.js"), "utf8");
  // One declarative field list per model: accounts carry more than a name.
  assert.match(app, /const CMS_MODEL_FIELDS = \{/);
  assert.match(app, /function cmsModelFields/);
  assert.match(app, /function cmsModelHasVisuals/);
  assert.match(app, /bank_name|card_holder/);
  assert.match(app, /id="qc_\$\{field\.key\}"/);
  // The transaction form and the CMS page share that window.
  assert.match(app, /function openCmsItemForm/);
  assert.match(app, /function openQuickCreate/);
  // CMS page = one "new item" button above the list, no permanently parked form.
  assert.match(app, /id="btnAddCmsItem"/);
  assert.match(app, /function cmsItemDetail/);
  assert.ok(!/id="btnSaveCmsItem"/.test(app), "the parked CMS form is gone");
  assert.ok(!/id="cmsNameFa"/.test(app), "the parked CMS name fields are gone");
  assert.match(i18n, /cms_btn_new_item/);
  assert.match(i18n, /cms_empty_group/);
  // CMS now sits in the same More group as Backup and Settings.
  const dataGroup = app.slice(app.indexOf('key: "data"'), app.indexOf('key: "about"'));
  assert.match(dataGroup, /\["cms", "cms"/);
  // Security owns a page reached from Settings.
  assert.match(app, /function renderSecurity/);
  assert.match(app, /else if \(currentTab === "security"\)/);
  assert.match(app, /MORE_SUBPAGES = new Set\(\[[^\]]*"security"/);
  assert.match(app, /moreRowHtml\("security"/);
  assert.match(i18n, /page_security_title/);
  assert.match(css, /\.quick-create-fields/);
  }

  {
  const app = fs.readFileSync(path.join(__dirname, "..", "js", "app.js"), "utf8");
  const i18n = fs.readFileSync(path.join(__dirname, "..", "js", "i18n.js"), "utf8");
  // A registry of shapes instead of one hard-coded message.
  assert.match(app, /const SMS_TEMPLATES = \[/);
  for (const id of ['"bloom"', '"melli"', '"numbered"', '"generic"']) {
    assert.ok(app.includes(`id: ${id}`), `missing SMS template ${id}`);
  }
  assert.match(app, /detect: \(text(, lines)?\) =>/);
  assert.match(app, /template: template\.id/);
  // Balance lines ("موجودی" and "مانده") never become the amount.
  assert.match(app, /lines\.filter\(\(line\) => !\/\(موجودی\|مانده\)\/\.test\(line\)\)/);
  // Dates: full Jalali, two-digit years and the compact month+day form.
  assert.match(app, /function parseSmsDate/);
  assert.match(app, /function pickSmsIso/);
  assert.match(app, /1400 \+ a/);
  // Templates with no bank name keep the card's bank blank.
  assert.match(app, /bank_name: parsed\.bank_name/);
  assert.match(i18n, /sms_account_name/);
  assert.match(i18n, /sms_templates_title/);
  assert.match(css, /\.sms-templates/);
  // A second submit stores only what the message knew and opens the edit sheet.
  assert.match(app, /id="btnImportBankSmsEdit"/);
  assert.match(app, /openTransactionModal\(saved\.tx_type, saved\.id\)/);
  assert.match(app, /category: "",\s*\n\s*necessity: ""/);
  assert.match(app, /function resolveSmsAccount|const resolveSmsAccount/);
  // Blank values survive a save when the caller passes "" explicitly...
  const store = fs.readFileSync(path.join(__dirname, "..", "js", "store.js"), "utf8");
  assert.match(store, /const provided = \(key\) => Object\.prototype\.hasOwnProperty\.call\(data, key\)/);
  assert.match(store, /provided\("category"\)/);
  assert.match(store, /provided\("necessity"\)/);
  // ...and the edit form offers an explicit empty choice for them.
  assert.match(app, /sel_no_category/);
  assert.match(app, /sel_no_necessity/);
  assert.match(i18n, /sms_save_and_edit:/);
  assert.match(i18n, /sel_no_category:/);
  }
});

test("home breakdown and weekly review pages", () => {
  {
  const app = fs.readFileSync(path.join(__dirname, "..", "js", "app.js"), "utf8");
  const i18n = fs.readFileSync(path.join(__dirname, "..", "js", "i18n.js"), "utf8");
  // The home card is a real control, not a dead image.
  assert.match(app, /id="btnOpenCategoryChart" role="button" tabindex="0"/);
  assert.match(app, /function openCategoryChart/);
  assert.match(app, /function renderCategoryChart/);
  assert.match(app, /function getCategoryBreakdown/);
  assert.match(app, /else if \(currentTab === "chart"\)/);
  // Rows carry the share, the amount, the transaction count and the average.
  assert.match(app, /class="chart-cat-row"/);
  assert.match(app, /chart_col_amount/);
  assert.match(app, /chart_col_avg/);
  assert.match(app, /chart_col_biggest/);
  assert.match(app, /class="chart-stat"/);
  assert.match(app, /class="chart-ring-wrap"/);
  // Expenses and income are separate scopes.
  assert.match(app, /expense: \["expense", "micro"\]/);
  assert.match(app, /income: \["income"\]/);
  // Back returns to Home, and the edge swipe works there too.
  assert.match(app, /TAB_PARENTS = \{ security: "settings", chart: "dashboard", week: "dashboard" \}/);
  assert.match(app, /backTo: "dashboard"/);
  assert.match(i18n, /chart_page_title/);
  assert.match(css, /\.chart-ring-card/);
  assert.match(css, /\.chart-cat-row/);
  assert.match(css, /\.donut-slice\.is-active/);
  }

  {
  const app = fs.readFileSync(path.join(__dirname, "..", "js", "app.js"), "utf8");
  const i18n = fs.readFileSync(path.join(__dirname, "..", "js", "i18n.js"), "utf8");
  // Reached from a Home button, rendered as its own page under Home.
  assert.match(app, /id="btnOpenWeeklyOverview"/);
  assert.match(app, /function openWeeklyOverview\(\)/);
  assert.match(app, /week: "dashboard"/, "the page sits under the Home dock item");
  assert.match(app, /else if \(currentTab === "week"\)/);
  // Weeks run Saturday -> Friday and the current week never steps forward.
  assert.match(app, /const sinceSaturday = \(new Date\(y, m - 1, d\)\.getDay\(\) \+ 1\) % 7;/);
  assert.match(app, /Math\.min\(0, weekOffset \+ step\)/);
  assert.match(app, /\$\{isCurrentWeek \? "disabled" : ""\}/);
  // Income and expense together, both per day and as one split bar.
  assert.match(app, /class="week-bar inc"/);
  assert.match(app, /class="week-bar exp"/);
  assert.match(app, /week-flow-inc/);
  assert.match(app, /class="week-flow-exp"/);
  // Goal money only counts the entries dated inside the reviewed week.
  assert.match(app, /const entries = allEntries\.filter\(\(entry\) => inRange\(entry\.iso_date\)\);/);
  // Review walkthrough + recommendations are computed, never asked from a model.
  assert.match(app, /function weekReviewSteps\(stats, lang\)/);
  assert.match(app, /function weekRecommendations\(stats, lang\)/);
  assert.doesNotMatch(app, /fetch\([^)]*week/i);
  assert.match(app, /class="week-step"/);
  // The last-week insight compares two week windows.
  assert.match(app, /function weekPrevInsight\(stats, prev, lang\)/);
  assert.match(app, /const prev = getWeekStats\(weekOffset - 1\);/);
  // Copy exists in both languages for every key the page asks for.
  const used = [...app.matchAll(/tr\("(week_[a-z0-9_]+)"/g)].map((m) => m[1]);
  const keys = new Set(used);
  assert.ok(keys.size > 25, "the weekly page uses its own copy keys");
  for (const key of keys) {
    assert.match(i18n, new RegExp(`\\b${key}:`), `missing i18n key ${key}`);
  }
  // Styles + a narrow-phone override that stays at the end of the file.
  assert.match(blockAfter("\n.week-entry-btn {"), /display:\s*flex/);
  assert.match(blockAfter("\n.week-bars {"), /grid-template-columns:\s*repeat\(7/);
  assert.match(blockAfter("\n.week-step-badge {"), /background:\s*var\(--accent-soft\)/);
  assert.match(blockAfter("\n.week-verdict-attention {"), /color:\s*var\(--expense\)/);
  const lastMedia = css.lastIndexOf("@media (max-width: 380px)");
  assert.ok(lastMedia > css.indexOf(".week-rec-list li"), "narrow-phone weekly rules stay at EOF");
  }
});

test("backup page and the keyboard/viewport handling", () => {
  // The backup page is two tabs, and the shell follows the visual viewport so
  // the keyboard never hides the field being typed in.
  {
  const app = fs.readFileSync(path.join(__dirname, "..", "js", "app.js"), "utf8");
  const i18n = fs.readFileSync(path.join(__dirname, "..", "js", "i18n.js"), "utf8");
  // "Data management" now belongs to the CMS page; the backup page says backup.
  assert.match(i18n, /backup_title: "پشتیبان‌گیری"/);
  assert.match(i18n, /cms_title: "مدیریت داده"/);
  assert.match(i18n, /backup_title: "Backup"/);
  assert.match(i18n, /cms_title: "Data Management"/);
  // The page is two tabs: transfer (export/import) and maintenance (refresh,
  // sample data, reset), so neither half is crowded by the other.
  const backupFn = app.slice(app.indexOf("function renderBackup(container)"), app.indexOf("function syncAppearanceControls"));
  assert.match(backupFn, /data-backup-page="\$\{id\}"/);
  assert.match(backupFn, /tabBtn\("transfer"[\s\S]*?tabBtn\("maintenance"/);
  const transferView = backupFn.slice(backupFn.indexOf("const transferHtml"), backupFn.indexOf("const maintenanceHtml"));
  const maintenanceView = backupFn.slice(backupFn.indexOf("const maintenanceHtml"), backupFn.indexOf("container.innerHTML ="));
  assert.match(transferView, /id="backupTransferCard"/);
  assert.match(transferView, /id="btnExportJson"/);
  assert.match(transferView, /id="btnImportJsonTrigger"/);
  assert.match(transferView, /id="btnExportCsv"/);
  assert.doesNotMatch(transferView, /btnUpdateDataSettings|btnResetDemo|btnClearAll/, "maintenance stays off the transfer tab");
  assert.match(maintenanceView, /id="btnUpdateDataSettings"/);
  assert.match(maintenanceView, /id="btnResetDemo"/);
  assert.match(maintenanceView, /id="btnClearAll"/);
  assert.doesNotMatch(maintenanceView, /btnExportJson|btnImportJsonTrigger/, "export/import stay off the maintenance tab");
  assert.match(i18n, /backup_tab_transfer: "انتقال داده"/);
  assert.match(i18n, /backup_tab_maintenance: "نگهداری"/);
  assert.match(i18n, /backup_tab_transfer: "Transfer"/);
  assert.match(i18n, /backup_refresh_title:/);
  }

  {
  const app = fs.readFileSync(path.join(__dirname, "..", "js", "app.js"), "utf8");
  // A phone keyboard shrinks the visual viewport, not the layout viewport, so
  // the shell is bound to visualViewport while a keyboard is up: the focused
  // field, the sheet's sticky footer and the end of the page all stay reachable.
  assert.match(app, /function initKeyboardViewport\(\)/);
  assert.match(app, /window\.visualViewport/);
  assert.match(app, /--kb-height/);
  assert.match(app, /document\.body\.classList\.toggle\("kb-open", open\)/);
  // The focused field is scrolled into the visible band, inside its own scroller.
  assert.match(app, /function keepFocusedFieldVisible\(\)/);
  assert.match(app, /active\.closest\("\.ios-sheet"\) \|\| active\.closest\("\.ios-content"\)/);
  // …and the document-level "snap back to 0,0" must not fight the panned
  // visual viewport while typing.
  assert.match(app, /if \(document\.body\.classList\.contains\("kb-open"\)\) return;/);
  // CSS: the shell, the backdrop and the sheet follow the visual viewport, and
  // the dock gives its space to the form instead of sitting under the keyboard.
  assert.match(css, /body\.kb-open \.app-shell \{[^}]*height:\s*var\(--vv-height/s);
  assert.match(css, /body\.kb-open \.modal-backdrop \{[^}]*height:\s*var\(--vv-height/s);
  assert.match(css, /body\.kb-open \.ios-tabbar \{[^}]*display:\s*none/s);
  // The sticky Save/Cancel bar still rides the bottom edge of the sheet.
  assert.match(blockAfter("\n.sheet-footer {"), /position:\s*sticky/);
  assert.match(blockAfter("\n.sheet-footer {"), /bottom:\s*0/);
  // The phone block stays a single media query (cascade order matters).
  assert.equal(css.indexOf("@media (max-width: 599px)", css.indexOf("@media (max-width: 599px)") + 1), -1);
  }
});

test("feedback: payload, token, guard, styles and the admin inbox", () => {
  // The one page that talks to a server: what it sends, what it never sends,
  // how the reply is unlocked, and how the inbox behaves without a session.
  {
  // Membership, not position: these subpages are matched by the router whichever
  // order they appear in the set.
  assert.match(appSource, /const MORE_SUBPAGES = new Set\(\[[^\]]*"feedback"[^\]]*\]\)/);
  const more = appSource.slice(appSource.indexOf("function renderMore(container)"), appSource.indexOf("// --- 10. Terms of Service"));
  const aboutGroup = more.slice(more.indexOf('key: "about"'));
  const rows = [...aboutGroup.matchAll(/\["([a-z]+)", "[a-z]+",/g)].map((m) => m[1]);
  assert.deepEqual(rows.slice(0, 3), ["guide", "terms", "feedback"], "feedback is the last row of More");
  }

  {
  const start = appSource.indexOf("async function sendFeedback(");
  assert.notEqual(start, -1, "sendFeedback is missing");
  const body = appSource.slice(start, appSource.indexOf("function renderFeedback("));
  const payload = body.slice(body.indexOf("body: JSON.stringify("), body.indexOf("})\n    });"));
  for (const key of ["body", "kind", "contact", "locale", "appVersion", "website"]) {
    assert.match(payload, new RegExp(`${key}`), `payload carries ${key}`);
  }
  // There is no switch any more: version and language always travel.
  assert.doesNotMatch(payload, /attachInfo/, "no attach toggle in the payload");
  assert.doesNotMatch(body, /feedbackAttach/, "the toggle is gone from the page");
  assert.match(body, /ensureDeviceIdentity\(\)/, "the request carries the device identity");
  assert.match(body, /\.\.\.deviceHeaders\(\)/, "the device header is added to the request");
  for (const forbidden of ["transactions", "goals", "cms_items", "amount", "card_number"]) {
    assert.doesNotMatch(payload, new RegExp(forbidden), `payload must not carry ${forbidden}`);
  }
  assert.match(appSource, /feedback_privacy_hint/, "the page states what leaves the device");
  }

  {
  const read = appSource.slice(appSource.indexOf("function readFeedbackTickets("), appSource.indexOf("function writeFeedbackTickets("));
  assert.match(read, /Store\.getSettings\(\)\.feedback_tickets/);
  const lookup = appSource.slice(appSource.indexOf("async function refreshFeedbackTickets("), appSource.indexOf("function answerQuestionKey("));
  assert.match(lookup, /\/lookup/);
  assert.match(lookup, /token: ticket\.token/);
  assert.doesNotMatch(lookup, /localStorage\.setItem/, "tokens go through the encrypted store, not plain localStorage");
  }

  {
  assert.match(blockAfter("\n.feedback-textarea {"), /min-height:\s*\d+px/);
  assert.match(blockAfter("\n.feedback-textarea,"), /width:\s*100%/);
  assert.match(blockAfter("\n.feedback-ticket-body {"), /white-space:\s*pre-wrap/);
  assert.match(blockAfter("\n.feedback-status.answered {"), /var\(--accent\)/);
  assert.match(blockAfter("\n.feedback-reply {"), /background:\s*var\(--accent-soft\)/);
  }

  {
  const fetchHandler = swSource.slice(swSource.indexOf('self.addEventListener("fetch"'));
  assert.match(fetchHandler, /pathname\.startsWith\("\/api\/"\)\) return;/, "api requests bypass the cache-first fallback");
  }

  {
  const create = fs.readFileSync(path.join(repoRoot, "api", "feedback.js"), "utf8");
  assert.match(create, /MIN_BODY/);
  assert.match(create, /MAX_BODY/);
  assert.match(create, /honeypot/);
  assert.match(create, /RATE_MAX/);
  assert.match(create, /sha256\(clientIp\(req\), salt\)/, "the IP is stored only as a salted hash");
  assert.match(create, /tokenHash/);

  const single = fs.readFileSync(path.join(repoRoot, "api", "feedback", "[id].js"), "utf8");
  assert.match(single, /x-ticket-token/);
  assert.match(single, /token_hash = \$2|sha256\(token, salt\)/);

  const admin = fs.readFileSync(path.join(repoRoot, "api", "admin", "tickets.js"), "utf8");
  assert.match(admin, /require\("\.\.\/_lib\/adminAuth"\)/);
  assert.match(admin, /requireAdmin\(req, "service"|requireAdmin\(req/, "the inbox shares one guard");

  // Two credentials: a machine token for scripts, a page password for people.
  const guard = fs.readFileSync(path.join(repoRoot, "api", "_lib", "adminAuth.js"), "utf8");
  assert.match(guard, /ADMIN_TOKEN/);
  assert.match(guard, /ADMIN_PAGE_KEY/);
  assert.match(guard, /timingSafeEqual|secretsMatch/);
  assert.match(guard, /LOCK_MAX_FAILURES/);

  const store = fs.readFileSync(path.join(repoRoot, "api", "_lib", "tickets.js"), "utf8");
  const migrations = fs
    .readdirSync(path.join(repoRoot, "db", "migrations"))
    .filter((file) => file.endsWith(".sql"))
    .map((file) => fs.readFileSync(path.join(repoRoot, "db", "migrations", file), "utf8"))
    .join("\n");
  // Schema is code: the table comes from a migration, never from a request.
  assert.match(migrations, /CREATE TABLE IF NOT EXISTS feedback_tickets/);
  assert.match(migrations, /token_hash text NOT NULL/);
  assert.doesNotMatch(store, /CREATE TABLE/i, "handlers must not create tables");
  // The wired driver is node-postgres with one shared pool.
  assert.match(store, /require\("pg"\)/);
  assert.match(store, /attachDatabasePool/);
  assert.match(store, /process\.env\.DATABASE_URL/);
  }

  {
  // No token → no button, no gate class, no request.
  const render = appSource.slice(appSource.indexOf("function renderFeedback(container)"), appSource.indexOf("function renderTerms("));
  assert.match(render, /feedbackAdminSignedIn\(\)/, "the button follows the signed-in state");
  assert.match(render, /btnFeedbackManage/, "the Manage button exists for the admin");
  assert.match(render, /feedbackView === "admin" && feedbackAdminSignedIn\(\)/, "the admin view itself needs a session");
  // The session lives in the encrypted settings store, never in localStorage keys or markup.
  assert.match(appSource, /Store\.updateSetting\("feedback_admin_session"/);
  assert.match(appSource, /\/api\/admin\/session/, "signing in exchanges the password for a session");
  assert.doesNotMatch(appSource, /localStorage\.setItem\([^)]*admin_/i, "no admin secret in plain localStorage");
  assert.doesNotMatch(appSource, /feedbackAdminToken\(\)/, "the old token getter is gone");
  // Signing in is a discreet five-tap gesture on the page title, and that is the
  // only way in: no button on the page advertises the admin at all.
  const gate = appSource.slice(appSource.indexOf("function bindFeedbackAdminGate("), appSource.indexOf("function bindFeedbackAdminSignIn("));
  assert.match(gate, /feedbackTitleTaps >= 5/);
  assert.match(gate, /setTimeout\([\s\S]*2000/, "the tap counter expires");
  assert.doesNotMatch(appSource, /btnFeedbackAdminOpen/, "no visible admin button on the Feedback page");
  assert.doesNotMatch(appSource, /feedback-admin-entry/, "no admin entry card is rendered");
  }

  {
  // The Telegram script has to stay usable on a machine that only holds the bot
  // token: a read-only check and a menu-only re-register, both without secrets.
  const script = fs.readFileSync(path.join(repoRoot, "scripts", "telegram-webhook.cjs"), "utf8");
  assert.match(script, /args\.includes\("--check"\)/, "there is a read-only check");
  assert.match(script, /args\.includes\("--commands"\)/, "the menu can be re-registered alone");
  assert.match(script, /getWebhookInfo/, "the check reads what Telegram actually has");
  assert.match(script, /last_error_message/, "delivery failures are reported");
  assert.match(script, /pending_update_count/, "queued updates are reported");
  assert.match(script, /all_private_chats/, "the private chat gets its own menu scope");
  assert.match(script, /TELEGRAM_API_BASE/, "the endpoint can be pointed at a mock");
  }

  {
  const fetchFn = appSource.slice(appSource.indexOf("async function fetchAdminTickets("), appSource.indexOf("async function loadFeedbackAdminTickets("));
  assert.match(fetchFn, /Authorization: `Bearer \$\{session\.token\}`/);
  assert.doesNotMatch(fetchFn, /ADMIN_TOKEN|feedbackAdminToken/, "the page never holds the machine token");
  assert.match(fetchFn, /status === 401[\s\S]*kind: "auth"/);
  assert.match(fetchFn, /status === 503[\s\S]*kind: "config"/);
  const reply = appSource.slice(appSource.indexOf("async function sendFeedbackAdminReply("), appSource.indexOf("function renderFeedbackAdmin(container)"));
  assert.match(reply, /method: "POST"/);
  assert.match(reply, /JSON\.stringify\(\{ id, reply \}\)/);
  assert.match(reply, /status === 401[\s\S]*renderFeedbackAdminTickets\(\)/, "a refused reply re-prompts for sign-in");
  const ui = appSource.slice(appSource.indexOf("function renderFeedbackAdminTickets("), appSource.indexOf("async function sendFeedbackAdminReply("));
  assert.match(ui, /feedback_admin_expired/, "an expired token explains itself");
  }

  {
  assert.match(blockAfter("\n.feedback-admin-filters {"), /margin-bottom/);
  assert.match(blockAfter("\n.feedback-admin-reply {"), /min-height/);
  assert.match(blockAfter("\n.feedback-admin-error .note-text {"), /var\(--expense\)/);
  const panel = appSource.slice(appSource.indexOf("function renderFeedbackAdmin(container)"), appSource.indexOf("function bindFeedbackAdminGate("));
  assert.match(panel, /pageHeadHtml\(\{/, "the panel keeps the page head + back button");
  assert.match(panel, /data-admin-filter=/, "filters are chips");
  assert.match(panel, /btnFeedbackAdminSignOut/, "there is a way out of admin mode");
  for (const key of ["feedback_manage", "feedback_admin_title", "feedback_admin_signed_out", "feedback_admin_expired"]) {
    assert.match(i18nSource, new RegExp(`${key}:`), `${key} exists`);
  }
  }
});

test("the bank card face: one artwork per bank, the printed shape, and the copy window", () => {
  // The face is the size of a real card, and it is a block that the tools row
  // below it does not float over.
  assert.match(blockAfter("\n.bank-card {"), /aspect-ratio:\s*1\.6/, "card proportions");
  assert.match(blockAfter("\n.bank-card {"), /position:\s*relative/, "the sheen and ridge live inside the face");
  assert.match(blockAfter("\n.bank-card-tools {"), /display:\s*flex/);

  // Every bank in the catalogue has a style rule, so a new bank is artwork plus
  // one data entry, never a code branch.
  const moduleSource = fs.readFileSync(path.join(__dirname, "..", "js", "bank-cards.js"), "utf8");
  const styles = [...moduleSource.matchAll(/style:\s*"([a-z]+)"/g)].map((match) => match[1]);
  assert.ok(styles.length >= 3, "the catalogue lists the banks");
  for (const style of new Set([...styles, "generic"])) {
    assert.match(blockAfter(`\n.bank-card--${style} {`), /background:/, `${style} paints its card`);
  }

  // The number is printed in groups, never wrapped mid-group.
  assert.match(blockAfter("\n.bank-card-number {"), /letter-spacing|font-variant/);
  assert.match(blockAfter("\n.bank-card-middle {"), /justify-content:\s*space-between/, "holder left, balance right");
  assert.match(blockAfter("\n.bank-card-balance {"), /font-weight|font-size/);
  assert.match(blockAfter("\n.bank-card-label {"), /font-size/);
  assert.match(blockAfter("\n.bank-card-fav {"), /opacity|color/, "the star dims until the card is favourite");

  // The copy window is a list of toggles with a tick that only shows on a
  // selected row.
  assert.match(blockAfter("\n.copy-field-list {"), /display:\s*grid|display:\s*flex/);
  assert.match(blockAfter("\n.copy-field {"), /width:\s*100%/);
  // The tick is always in the layout (`color: transparent` while off) so the
  // label never jumps sideways when a row is selected.
  assert.match(blockAfter("\n.copy-field-tick {"), /color:\s*transparent/);
  assert.match(blockAfter(".copy-field[aria-pressed=\"true\"] .copy-field-tick"), /color:\s*var\(--on-accent\)/);
});

test("the five reported appearance and preset defects stay fixed", () => {
  const app = fs.readFileSync(path.join(__dirname, "..", "js", "app.js"), "utf8");

  // 1. Profile colour circles: the sheet paints every palette entry, and the
  //    stylesheet colours each one through the attribute the sheet writes.
  assert.match(app, /data-profile-sheet-color/);
  const store = fs.readFileSync(path.join(__dirname, "..", "js", "store.js"), "utf8");
  const profileColors = store.match(/PROFILE_COLORS\s*=\s*\[([^\]]+)\]/);
  assert.ok(profileColors, "the profile colour list exists");
  const paletteIds = profileColors[1].match(/"[a-z]+"/g).map((s) => s.slice(1, -1));
  assert.equal(paletteIds.length, 7, "seven colours are offered");
  for (const id of paletteIds) {
    // The paint goes on the circle itself, so the swatch is visible before any
    // name or tick is drawn.
    assert.match(blockAfter(`.profile-color[data-profile-sheet-color="${id}"] > span`), /background:\s*#/, `${id} paints its circle`);
  }
  // A circle with no paint rule would be invisible - the exact reported bug.
  assert.doesNotMatch(css, /\.profile-color\[data-profile-color\]/, "the old attribute is gone, not merely unused");

  // 2. Background tiles read the same state as the accent tiles. The accent
  //    grid was reading `settingsSurfaceTheme` while the background grid still
  //    read `resolvedTheme`, so the two grids described different themes.
  assert.doesNotMatch(app, /backgroundSwatchColors\(id, resolvedTheme/, "no background tile reads the raw mode");
  assert.match(app, /backgroundSwatchColors\(id, settingsSurfaceTheme, palette\)/);
  assert.match(app, /backgroundSwatchColors\(id, surfaceTheme, palette\)/);
  // Both grids share one preview element, so they read as one control.
  assert.match(app, /class="theme-swatch theme-swatch-background"/);
  assert.match(app, /class="theme-swatch theme-swatch-accent/);
  assert.match(app, /--swatch-card:/);

  // 3. Light/Dark: the surface follows the mode, never the background colour,
  //    and a custom colour that fights the mode is adapted instead of winning.
  const surface = app.slice(app.indexOf("function resolveSurface()"), app.indexOf("function getAppliedAccentColor()"));
  assert.match(surface, /const mode = getResolvedTheme\(\)/);
  assert.match(surface, /surfaceTheme: mode/, "the mode decides the surface");
  assert.match(surface, /agreesWithMode/, "a custom colour that agrees with the mode is used as picked");
  assert.match(surface, /mixHexColors\(custom, mode === "dark" \? "#0b100e" : "#ffffff", 0\.9\)/,
    "a custom colour that fights the mode is adapted to it");

  // 4/5. The preset box: above the amount for every type, and Edit lists the
  //      saved presets without opening the create form.
  // Anchored to the transaction sheet: `amountEntryHtml` is also used by the
  // goal forms higher up the file.
  const boxAt = app.indexOf('<div class="form-group micro-presets"');
  const amountAt = app.indexOf("${amountEntryHtml({", boxAt);
  assert.ok(boxAt !== -1 && amountAt !== -1 && boxAt < amountAt, "presets sit above the amount");
  assert.match(app, /const microPresets = getTxPresets\(txType\)/, "the list belongs to the open type");
  const listOpen = app.slice(app.indexOf("const setPresetListOpen ="), app.indexOf("const renderMicroPresetChips"));
  assert.match(listOpen, /list\.hidden = !presetListOpen \|\| !hasPresets/, "Edit reveals the saved list");
  assert.match(listOpen, /micro_preset_done" : "micro_preset_manage"/, "Edit relabels itself");
  assert.match(listOpen, /if \(presetListOpen\) setPresetEditorOpen\(false\)/, "Edit closes the create form");
  const editorOpen = app.slice(app.indexOf("const setPresetEditorOpen ="), app.indexOf("const setPresetListOpen ="));
  assert.match(editorOpen, /if \(open && presetListOpen\) setPresetListOpen\(false\)/, "\"+\" closes the list");
  assert.doesNotMatch(editorOpen, /btnManageMicroPresets\.textContent/, "the form never relabels the Edit button");
});
