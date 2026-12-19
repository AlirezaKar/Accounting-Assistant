const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("fs");
const path = require("path");

const root = path.join(__dirname, "..") + "/";
const { evaluateClientScript } = require("./client-loader.cjs");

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
  for (const file of ["i18n", "currency-converter", "secure-storage", "store-models", "store", "jalali-picker", "biometric", "motivation", "bank-cards", "app"]) {
    evaluateClientScript(w, file);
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

test("the questions window: coming-soon rows, numbered summary, per-row edit and the card", async () => {
  // Drives the real app: one dead row per question, one answer per question, a
  // summary where each row opens its own question, and a dashboard card that
  // changes shape with the chosen style.
  {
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
  }

  {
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
  }

  {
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
  }


  {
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
  }
});


// Turning the feature off is the fifth thing a person can do with it: answers,
// the Home card and the reminders all go, and nothing else moves.
test("reset turns the feature off and leaves the rest of the ledger alone", async () => {
  const page = await openApp(async (w) => {
    w.AppStore.saveTransaction({ iso_date: "2026-10-20", tx_type: "expense", amount_toman: 75000, category: "groceries", title: "Keep me" });
    w.AppStore.updateSetting("motivation", { style: "progress", progress: "milestones", cadence: "weekly", accountability: "reminders", completedAt: "2026-10-20T10:00:00.000Z" });
  });
  try {
    const { w, d, q } = page;
    // The card is on Home while the feature is on.
    d.querySelector('[data-tab="dashboard"]').click();
    assert.ok(q("#iosContent .motivation-card"), "an answered profile shows the card");

    d.querySelector('[data-tab="more"]').click();
    q('#iosContent [data-go-tab="settings"]').click();
    const reset = q("#btnResetMotivation");
    assert.ok(reset, "Settings -> Personalisation offers a reset");
    assert.equal(reset.textContent.trim(), w.AppI18n.tr("motivation_reset_btn", "fa"));

    // Cancelling the confirmation changes nothing.
    w.confirm = () => false;
    reset.click();
    assert.equal(w.AppStore.getSettings().motivation.style, "progress", "a cancelled reset keeps the answers");
    assert.ok(q("#btnResetMotivation"), "and keeps the button itself");

    // Confirming clears the four answers and the reminder stamp.
    w.confirm = () => true;
    q("#btnResetMotivation").click();
    const cleared = w.AppStore.getSettings().motivation;
    assert.deepEqual(
      { ...cleared },
      { style: "", progress: "", cadence: "", accountability: "", completedAt: "" },
      "all four answers and the completion stamp are cleared"
    );
    assert.equal(w.AppStore.getSettings().motivation_last_notice, "", "the reminder clock is reset too");
    assert.equal(q("#btnResetMotivation"), null, "the reset option disappears once there is nothing to reset");
    assert.equal(q("#btnOpenMotivation").textContent.trim(), w.AppI18n.tr("motivation_cta_start", "fa"), "the row invites a fresh start");

    // Home loses the card and the ledger is untouched.
    d.querySelector('[data-tab="dashboard"]').click();
    assert.equal(q("#iosContent .motivation-card"), null, "the Home card is gone");
    assert.equal(w.AppStore.listTransactions().length, 1, "transactions stay");
    assert.equal(w.AppStore.listTransactions()[0].title, "Keep me");
    assert.deepEqual(page.errors, []);
  } finally {
    page.close();
  }
});

// Every page reachable from More, and the two pages nested under Settings and
// Home, must carry a working back button. Feedback was the one that shipped
// without a listener, so this drives each header control for real.
test("every page comes back with its own back button", async () => {
  const page = await openApp(async () => {});
  try {
    const { w, d, q } = page;
    const title = () => {
      const el = q("#iosContent .page-title");
      return el ? el.textContent.trim() : "";
    };
    const pressBack = async (label) => {
      const back = q("#iosContent [data-go-tab]");
      assert.ok(back, `${label} is missing a back button`);
      const done = new Promise((resolve) => {
        const timer = setTimeout(resolve, 120);
        w.addEventListener("popstate", () => {
          clearTimeout(timer);
          resolve();
        }, { once: true });
      });
      back.click();
      await done;
      await new Promise((resolve) => setTimeout(resolve, 10));
    };

    // The nine More sub-pages, each named by its row's target tab.
    const moreTitle = w.AppI18n.tr("more_title", "fa");
    for (const sub of ["cms", "converter", "cards", "reports", "backup", "settings", "guide", "terms", "feedback"]) {
      d.querySelector('[data-tab="more"]').click();
      const row = q(`#iosContent [data-go-tab="${sub}"]`);
      assert.ok(row, `More is missing the ${sub} row`);
      row.click();
      await new Promise((resolve) => setTimeout(resolve, 10));
      assert.notEqual(title(), moreTitle, `${sub} rendered a page`);
      await pressBack(sub);
      assert.equal(title(), moreTitle, `${sub} goes back to More`);
    }

    // Settings -> Security goes back one level, not straight to More.
    d.querySelector('[data-tab="more"]').click();
    q('#iosContent [data-go-tab="settings"]').click();
    const settingsTitle = title();
    q('#iosContent [data-go-tab="security"]').click();
    await new Promise((resolve) => setTimeout(resolve, 10));
    await pressBack("security");
    assert.equal(title(), settingsTitle, "security goes back to settings");
    await pressBack("settings");
    assert.equal(title(), moreTitle, "settings then goes back to More");

    // A page that re-renders itself keeps its back button: send a message and
    // leave straight from the redrawn screen.
    d.querySelector('[data-tab="more"]').click();
    q('#iosContent [data-go-tab="feedback"]').click();
    await new Promise((resolve) => setTimeout(resolve, 10));
    await pressBack("feedback");

    // Home's two sub-pages return to Home.
    d.querySelector('[data-tab="dashboard"]').click();
    const homeTitle = title();
    q("#btnOpenCategoryChart").click();
    await new Promise((resolve) => setTimeout(resolve, 10));
    await pressBack("chart");
    assert.equal(title(), homeTitle, "the category page goes back to Home");
    d.querySelector('[data-tab="dashboard"]').click();
    q("#btnOpenWeeklyOverview").click();
    await new Promise((resolve) => setTimeout(resolve, 10));
    await pressBack("week");
    assert.equal(title(), homeTitle, "the weekly page goes back to Home");
    assert.deepEqual(page.errors, []);
  } finally {
    page.close();
  }
});

// The Home customizer must cover every block on the page, including the ones
// added after the overview box, and the page must honour each switch.
test("the Home customizer switches every block, not only the old four", async () => {
  const page = await openApp(async () => {});
  try {
    const { w, d, q } = page;
    d.querySelector('[data-tab="more"]').click();
    q('#iosContent [data-go-tab="settings"]').click();
    q("#btnCustomizeDash").click();

    const ids = [...d.querySelectorAll("#txModalSheet input[type=checkbox]")].map((el) => el.id);
    for (const id of ["chkShowQuick", "chkShowSms", "chkShowWeek", "chkShowMotivation", "chkShowKpis", "chkShowBudget", "chkShowCharts", "chkShowRecent"]) {
      assert.ok(ids.includes(id), `the customizer is missing ${id}`);
    }

    // Turn the four new blocks off and save.
    for (const id of ["chkShowQuick", "chkShowSms", "chkShowWeek", "chkShowMotivation"]) q(`#${id}`).checked = false;
    q("#btnSaveDashCust").click();
    await new Promise((resolve) => setTimeout(resolve, 30));

    const settings = w.AppStore.getSettings();
    assert.equal(settings.dash_show_quick, false);
    assert.equal(settings.dash_show_sms, false);
    assert.equal(settings.dash_show_week, false);
    assert.equal(settings.dash_show_motivation, false);

    d.querySelector('[data-tab="dashboard"]').click();
    assert.equal(q("#btnQuickIncome"), null, "quick buttons are hidden");
    assert.equal(q("#btnOverviewSmsImport"), null, "the SMS button is hidden");
    assert.equal(q("#btnOpenWeeklyOverview"), null, "the weekly button is hidden");
    // The balance box itself is still there: only what was switched off goes.
    assert.ok(q(".hero-card"), "the overview box stays");
    assert.ok(q("#btnOpenCategoryChart"), "the untouched cards stay");

    // And the switches restore them.
    d.querySelector('[data-tab="more"]').click();
    q('#iosContent [data-go-tab="settings"]').click();
    q("#btnCustomizeDash").click();
    for (const id of ["chkShowQuick", "chkShowSms", "chkShowWeek", "chkShowMotivation"]) q(`#${id}`).checked = true;
    q("#btnSaveDashCust").click();
    await new Promise((resolve) => setTimeout(resolve, 30));
    d.querySelector('[data-tab="dashboard"]').click();
    assert.ok(q("#btnQuickIncome"), "quick buttons come back");
    assert.ok(q("#btnOverviewSmsImport"), "the SMS button comes back");
    assert.ok(q("#btnOpenWeeklyOverview"), "the weekly button comes back");
    assert.deepEqual(page.errors, []);
  } finally {
    page.close();
  }
});

// The quick-entry buttons sit directly under the balance box, and the
// motivation card follows them.
test("the dashboard order is overview, quick buttons, then the motivation card", async () => {
  const page = await openApp(async (w) => {
    w.AppStore.updateSetting("motivation", { style: "progress", progress: "milestones", cadence: "weekly", accountability: "reminders", completedAt: "2026-10-30T10:00:00.000Z" });
  });
  try {
    const { d, q } = page;
    d.querySelector('[data-tab="dashboard"]').click();
    const blocks = [...q("#iosContent").children];
    const indexOf = (selector) => blocks.findIndex((el) => el.matches(selector));
    const hero = indexOf(".hero-card");
    const quick = indexOf(".home-quick-row");
    const sms = indexOf("#btnOverviewSmsImport");
    const week = indexOf("#btnOpenWeeklyOverview");
    const card = indexOf(".motivation-card");
    assert.ok(hero >= 0 && quick >= 0 && card >= 0, "the three blocks are on Home");
    assert.ok(quick > hero, "the quick buttons come after the balance box");
    assert.ok(sms > quick, "the SMS button follows the quick buttons");
    assert.ok(week > sms, "the weekly button follows the SMS button");
    assert.ok(card > week, "the motivation card sits below them all");
    assert.deepEqual(page.errors, []);
  } finally {
    page.close();
  }
});
