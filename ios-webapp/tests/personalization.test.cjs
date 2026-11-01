const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("fs");
const path = require("path");

const root = path.join(__dirname, "..") + "/";

// The window, the card, the settings row and the reminder, driven through the
// real app: the questions are answered by clicking the rows a person sees.

async function openApp(setup) {
  const { JSDOM } = require("jsdom");
  const { indexedDB } = require("fake-indexeddb");
  const { webcrypto } = require("node:crypto");
  const dom = new JSDOM(fs.readFileSync(root + "index.html", "utf8"), {
    url: "https://test.local",
    runScripts: "outside-only",
    pretendToBeVisual: true
  });
  const w = dom.window;
  const d = w.document;
  const errors = [];
  w.addEventListener("error", (event) => errors.push(String((event.error && event.error.stack) || event.message)));
  w.alert = () => {};
  w.confirm = () => true;
  Object.defineProperty(w, "crypto", { value: webcrypto });
  w.indexedDB = indexedDB;
  w.TextEncoder = TextEncoder;
  w.TextDecoder = TextDecoder;
  w.setInterval = () => 0;
  // A browser that refuses system notifications: the reminder must still show.
  w.Notification = function Notification() {};
  w.Notification.permission = "denied";
  w.Notification.requestPermission = () => Promise.resolve("denied");
  for (const file of ["i18n", "currency-converter", "secure-storage", "store", "jalali-picker", "biometric", "motivation", "app"]) {
    w.eval(fs.readFileSync(root + "js/" + file + ".js", "utf8"));
  }
  await w.AppStore.ready;
  await new Promise((resolve) => setTimeout(resolve, 20));
  d.getElementById("btnTutorialSkip").click();
  if (setup) await setup(w, d);
  const q = (selector) => d.querySelector(selector);
  return { w, d, q, errors, close: () => w.close() };
}

function openPersonalization(page) {
  const { d, q } = page;
  d.querySelector('[data-tab="more"]').click();
  q('#iosContent [data-go-tab="settings"]').click();
  const button = q("#btnOpenMotivation");
  assert.ok(button, "Settings is missing the Personalisation entry");
  button.click();
  return q("#motivationOverlay");
}

// Answers the four questions the way a person would: pick a row, press Next.
function answerAll(page, picks = ["progress", "milestones", "weekly", "reminders"]) {
  const { q } = page;
  picks.forEach((pick, index) => {
    const overlay = q("#motivationOverlay");
    assert.equal(overlay.hidden, false, `question ${index + 1} never opened`);
    const row = q(`#motivationBody [data-motivation-option="${pick}"]`);
    assert.ok(row, `question ${index + 1} is missing the ${pick} row`);
    row.click();
    q("#btnMotivationNext").click();
  });
}

test("every question offers exactly one greyed out coming-soon row that cannot be picked", async () => {
  const page = await openApp();
  try {
    const { w, q } = page;
    const overlay = openPersonalization(page);
    assert.equal(overlay.hidden, false, "the Personalisation button did not open the window");
    assert.equal(q("#motivationTitle").textContent.trim(), w.AppI18n.tr("motivation_q_style", "fa"), "the first question is the motivation style");

    for (let step = 0; step < 4; step += 1) {
      const rows = [...q("#motivationBody").querySelectorAll(".motivation-option")];
      const soon = rows.filter((row) => row.classList.contains("is-soon"));
      assert.equal(soon.length, 1, `question ${step + 1} must have exactly one coming-soon row`);
      assert.equal(soon[0].tagName, "DIV", "the coming-soon row must not be a button");
      assert.equal(soon[0].getAttribute("aria-disabled"), "true");
      assert.match(soon[0].textContent, new RegExp(w.AppI18n.tr("motivation_coming_soon", "fa")));
      // Picking the live rows is the only thing that can move the flow on.
      const live = rows.filter((row) => !row.classList.contains("is-soon"));
      // Four ways to answer "what motivates you", three on each follow-up.
      assert.equal(live.length, step === 0 ? 4 : 3, `question ${step + 1} offers the wrong number of real answers`);
      assert.equal(q("#btnMotivationNext").disabled, true, "Next waits for an answer");
      live[0].click();
      assert.equal(q("#btnMotivationNext").disabled, false, "Next unlocks after one answer");
      // One answer per question: picking another replaces it, never adds.
      live[1].click();
      assert.equal(q("#motivationBody").querySelectorAll(".motivation-option.active").length, 1);
      q("#btnMotivationNext").click();
    }
    assert.deepEqual(page.errors, []);
  } finally {
    page.close();
  }
});

test("the summary lists all four answers, each edit lands on that one question", async () => {
  const page = await openApp();
  try {
    const { w, q } = page;
    openPersonalization(page);
    answerAll(page, ["rewards", "charts", "monthly", "buddy"]);

    const rows = [...q("#motivationBody").querySelectorAll(".motivation-summary-row")];
    assert.equal(rows.length, 4, "the summary shows every question");
    assert.match(rows[0].textContent, /[1۱]/, "rows are numbered");
    assert.match(rows[0].textContent, new RegExp(w.AppI18n.tr("motivation_style_rewards", "fa")));
    assert.match(rows[2].textContent, new RegExp(w.AppI18n.tr("motivation_cadence_monthly", "fa")));

    // Row 3 opens question 3 alone, and answering it comes back to the list.
    rows[2].click();
    assert.equal(q("#motivationTitle").textContent.trim(), w.AppI18n.tr("motivation_q_cadence", "fa"));
    q('#motivationBody [data-motivation-option="daily"]').click();
    q("#btnMotivationNext").click();
    const back = [...q("#motivationBody").querySelectorAll(".motivation-summary-row")];
    assert.equal(back.length, 4, "editing one row returns to the whole list");
    assert.match(back[2].textContent, new RegExp(w.AppI18n.tr("motivation_cadence_daily", "fa")));

    // Nothing is stored before the final submit.
    assert.equal(w.AppStore.getSettings().motivation.style, "", "closing halfway must not save anything");
    q("#btnMotivationNext").click();
    const saved = w.AppStore.getSettings().motivation;
    assert.equal(saved.style, "rewards");
    assert.equal(saved.progress, "charts");
    assert.equal(saved.cadence, "daily");
    assert.equal(saved.accountability, "buddy");
    assert.ok(saved.completedAt, "a finished personalisation records when it happened");
    assert.equal(q("#motivationOverlay").hidden, true, "the window closes after finishing");

    // Settings repainted itself after finishing: the entry is now "Edit", and
    // reopening it lands on the summary with a way back into the questions.
    const reopen = q("#btnOpenMotivation");
    assert.match(reopen.textContent, new RegExp(w.AppI18n.tr("motivation_cta_edit", "fa")));
    reopen.click();
    assert.equal(q("#motivationBody").querySelectorAll(".motivation-summary-row").length, 4);
    assert.equal(q("#btnMotivationBack").hidden, false, "the summary reached by Edit can walk back into the questions");
    q("#btnMotivationBack").click();
    assert.equal(q("#motivationTitle").textContent.trim(), w.AppI18n.tr("motivation_q_accountability", "fa"));
    assert.deepEqual(page.errors, []);
  } finally {
    page.close();
  }
});

test("the dashboard card follows the chosen style and leads back to the answers", async () => {
  const page = await openApp(async (w) => {
    w.AppStore.updateSetting("motivation", { style: "progress", progress: "milestones", cadence: "weekly", accountability: "reminders", completedAt: "2026-10-30T10:00:00.000Z" });
  }, "");
  try {
    const { w, d, q } = page;
    d.querySelector('[data-tab="dashboard"]').click();
    const card = q("#iosContent .motivation-card");
    assert.ok(card, "an answered user gets the motivation card on the dashboard");
    assert.match(card.className, /style-progress/);
    assert.match(card.textContent, new RegExp(w.AppI18n.tr("motivation_empty_progress_h", "fa")), "an empty ledger gets the first-step wording");
    assert.ok(q("#btnMotivationEdit"), "the card has its own Edit button");

    // Switch the style: the same page now paints a different card.
    w.AppStore.updateSetting("motivation", { style: "rewards", progress: "charts", cadence: "weekly", accountability: "buddy", completedAt: "2026-10-30T10:00:00.000Z" });
    d.querySelector('[data-tab="dashboard"]').click();
    const rewards = q("#iosContent .motivation-card");
    assert.match(rewards.className, /style-rewards/);
    assert.match(rewards.textContent, new RegExp(w.AppI18n.tr("motivation_empty_rewards_h", "fa")));

    // The Edit button on the card opens the same window.
    q("#btnMotivationEdit").click();
    assert.equal(q("#motivationOverlay").hidden, false);
    assert.equal(q("#motivationBody").querySelectorAll(".motivation-summary-row").length, 4);
    q("#btnMotivationClose").click();
    assert.equal(q("#motivationOverlay").hidden, true);
    assert.deepEqual(page.errors, []);
  } finally {
    page.close();
  }
});

test("a due reminder reaches a refused-notification browser as an in-app banner", async () => {
  const page = await openApp(async (w) => {
    w.AppStore.updateSetting("motivation", { style: "accountability", progress: "milestones", cadence: "daily", accountability: "reminders", completedAt: "2026-10-01T10:00:00.000Z" });
    // Ten quiet days on a daily cadence: a nudge is due.
    w.AppStore.saveTransaction({ iso_date: "2020-01-05", tx_type: "expense", amount_toman: 50000, category: "food" });
  });
  try {
    const { w, d, q } = page;
    assert.equal(w.Notification.permission, "denied", "the test browser refuses notifications");
    const banner = q("#motivationBanner");
    assert.ok(banner, "the banner exists in the shell");
    assert.equal(banner.hidden, true);

    // Coming back to the app is when a nudge is looked at.
    Object.defineProperty(d, "visibilityState", { value: "visible", configurable: true });
    d.dispatchEvent(new w.Event("visibilitychange"));

    assert.equal(banner.hidden, false, "a refused browser still gets the in-app reminder");
    const today = new Date();
    const pad = (n) => String(n).padStart(2, "0");
    assert.equal(
      w.AppStore.getSettings().motivation_last_notice,
      `${today.getFullYear()}-${pad(today.getMonth() + 1)}-${pad(today.getDate())}`,
      "the day it was shown is recorded, so a reload cannot repeat it"
    );
    assert.match(q("#motivationBannerTitle").textContent, new RegExp(w.AppI18n.tr("reminder_accountability_title", "fa")));
    assert.ok(q("#motivationBannerBody").textContent.trim().length > 0);

    // Twice in the same window is not allowed.
    d.dispatchEvent(new w.Event("visibilitychange"));
    assert.equal(banner.hidden, false);
    q("#btnDismissMotivationBanner").click();
    assert.equal(banner.hidden, true, "the banner has a close that takes it away");
    d.dispatchEvent(new w.Event("visibilitychange"));
    assert.equal(banner.hidden, true, "a second visit inside the cadence window stays quiet");
    assert.deepEqual(page.errors, []);
  } finally {
    page.close();
  }
});

test("personalisation defaults exist so a backup restores into a working card", async () => {
  const page = await openApp();
  try {
    const { w } = page;
    const settings = w.AppStore.getSettings();
    assert.deepEqual(
      Object.assign({}, settings.motivation),
      { style: "", progress: "", cadence: "", accountability: "", completedAt: "" }
    );
    assert.equal(settings.motivation_last_notice, "");
    // A backup carrying an impossible answer cannot turn the card on.
    assert.equal(w.AppMotivation.isComplete({ style: "own_words", progress: "forecast", cadence: "daily", accountability: "buddy" }), false);
    assert.equal(w.AppMotivation.isComplete({ style: "rewards", progress: "progress_soon", cadence: "daily", accountability: "buddy" }), false);
  } finally {
    page.close();
  }
});
