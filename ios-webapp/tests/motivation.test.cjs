// The rules behind the personalisation, without a page around them: what an
// answer may be, when a nudge is due, and where the next milestone sits.
const test = require("node:test");
const assert = require("node:assert/strict");
const M = require("../js/motivation.js");

const full = { style: "progress", progress: "milestones", cadence: "weekly", accountability: "reminders" };

test("the first question is the motivation style, with one answer per question", () => {
  assert.equal(M.QUESTIONS[0].id, "style");
  assert.equal(M.QUESTIONS[0].titleKey, "motivation_q_style");
  for (const question of M.QUESTIONS) {
    const soon = question.options.filter((o) => o.comingSoon);
    assert.equal(soon.length, 1, `${question.id} must reserve exactly one coming-soon slot`);
    assert.ok(question.options.length >= 4, `${question.id} offers real choices beside the reserved slot`);
    // Every real option names its own copy, so the window never prints a key.
    for (const option of question.options) {
      assert.match(option.labelKey, /^motivation_/);
      assert.notEqual(option.labelKey, option.descKey);
    }
  }
});

test("a coming-soon answer can never be stored, even from a future backup", () => {
  const clean = M.normalizeAnswers({ style: "own_words", progress: "progress_soon", cadence: "cadence_soon", accountability: "accountability_soon" });
  assert.deepEqual(clean, { style: "", progress: "", cadence: "", accountability: "" });
  assert.equal(M.isComplete(clean), false);
  // Garbage and missing keys are treated the same way.
  assert.deepEqual(M.normalizeAnswers({ style: "nonsense" }), { style: "", progress: "", cadence: "", accountability: "" });
  assert.deepEqual(M.normalizeAnswers(null), { style: "", progress: "", cadence: "", accountability: "" });
  assert.equal(M.answeredCount({ style: "rewards", cadence: "daily" }), 2);
});

test("only a complete set of four answers turns personalisation on", () => {
  assert.equal(M.isComplete(full), true);
  assert.equal(M.isComplete({ ...full, accountability: "" }), false);
  assert.equal(M.answeredCount(full), 4);
  assert.equal(M.answeredCount({ ...full, cadence: "" }), 3);
});

test("the next milestone is the first one not yet reached", () => {
  assert.equal(M.nextMilestone(0), 0.1);
  assert.equal(M.nextMilestone(0.1), 0.25, "a reached milestone points at the next one");
  assert.equal(M.nextMilestone(0.6), 0.75);
  assert.equal(M.nextMilestone(0.999), 1);
  assert.equal(M.nextMilestone(1), null, "past the last milestone there is nothing left to chase");
  assert.equal(M.nextMilestone(2), null);
});

test("activity counts a window of whole days ending today", () => {
  const now = new Date("2026-11-01T12:00:00");
  const txs = [
    { iso_date: "2026-11-01", tx_type: "expense", amount_toman: 100 },
    { iso_date: "2026-10-30", tx_type: "income", amount_toman: 5000 },
    { iso_date: "2026-10-31", tx_type: "expense", amount_toman: 250 },
    { iso_date: "2026-10-27", tx_type: "expense", amount_toman: 900 }
  ];
  const week = M.activity(txs, 7, now);
  assert.equal(week.days, 7);
  assert.equal(week.count, 4, "a seven-day window that ends today keeps all four");
  assert.equal(week.activeDays, 4);
  assert.equal(week.income, 5000);
  assert.equal(week.expense, 1250);
  assert.equal(week.net, 3750);
  assert.equal(week.lastActivity, "2026-11-01");
  // A one-day window is just today.
  assert.equal(M.activity(txs, 1, now).count, 1);
  // Nothing in range is not an error.
  assert.equal(M.activity([], 7, now).activeDays, 0);
  assert.equal(M.activity([{ iso_date: "2026-01-01" }], 7, now).count, 0);
});

test("quiet days are counted from midnight, and no history is not zero", () => {
  const now = new Date("2026-11-01T23:30:00");
  assert.equal(M.daysSinceLastEntry([{ iso_date: "2026-11-01" }], now), 0);
  assert.equal(M.daysSinceLastEntry([{ iso_date: "2026-10-30" }], now), 2);
  assert.equal(M.daysSinceLastEntry([], now), null, "no history must not read as a streak");
});

test("a reminder honours the chosen cadence", () => {
  const now = new Date("2026-11-01T09:00:00");
  const txs = [{ iso_date: "2026-10-20", tx_type: "expense", amount_toman: 1000 }];
  const base = { txs, txCount: 1, now };

  assert.deepEqual(M.reminderPlan({}, base), { due: false, reason: "unanswered" });
  assert.deepEqual(M.reminderPlan(full, { ...base, txs: [] }), { due: false, reason: "no-history" });
  assert.deepEqual(
    M.reminderPlan(full, { ...base, txs: [{ iso_date: "2026-11-01" }] }),
    { due: false, reason: "logged-today" },
    "someone who already logged today is never nudged"
  );

  const weekly = M.reminderPlan({ ...full, cadence: "weekly" }, { ...base, lastNotifiedAt: "2026-10-28" });
  assert.equal(weekly.due, false, "three days after a weekly nudge is still inside the week");
  assert.equal(weekly.reason, "too-soon");

  const due = M.reminderPlan({ ...full, cadence: "weekly" }, { ...base, lastNotifiedAt: "2026-10-25" });
  assert.equal(due.due, true);
  assert.equal(due.variant, "progress_plain", "no goal means no percentage to quote");
  assert.equal(due.titleKey, "reminder_progress_plain_title");
  assert.equal(due.values.days, 12);

  // Daily fires the day after last time; monthly waits a month.
  assert.equal(M.reminderPlan({ ...full, cadence: "daily" }, { ...base, lastNotifiedAt: "2026-10-31" }).due, true);
  assert.equal(M.reminderPlan({ ...full, cadence: "monthly" }, { ...base, lastNotifiedAt: "2026-10-31" }).due, false);
  // And nothing is due before a first nudge either way.
  assert.equal(M.reminderPlan({ ...full, cadence: "daily" }, base).due, true);
});

test("the reminder speaks in the style that was chosen", () => {
  const now = new Date("2026-11-01T09:00:00");
  const txs = [{ iso_date: "2026-10-20" }];
  const goal = { saved: 600000, target: 1000000 };
  const plan = (style) => M.reminderPlan({ ...full, style }, { txs, txCount: 1, goal, now, lastNotifiedAt: "" });

  const progress = plan("progress");
  assert.equal(progress.variant, "progress_goal");
  assert.equal(progress.values.pct, 60);
  assert.match(progress.bodyKey, /^reminder_progress_goal_body$/);
  assert.equal(plan("simplicity").titleKey, "reminder_simplicity_title");
  assert.equal(plan("accountability").titleKey, "reminder_accountability_title");
  assert.equal(plan("rewards").titleKey, "reminder_rewards_title");
});

test("the card leads with the style and stays honest on an empty ledger", () => {
  const empty = M.buildMotivation(full, { txCount: 0, txs: [], now: new Date("2026-11-01T09:00:00") });
  assert.equal(empty.headlineKey, "motivation_empty_progress_h");
  assert.equal(empty.hasData, false);
  assert.equal(empty.tracker, null);

  const now = new Date("2026-11-01T09:00:00");
  const txs = [{ iso_date: "2026-10-31", tx_type: "expense", amount_toman: 100 }];
  const input = { txCount: 1, txs, now, summary: { savings_rate: 10 }, goal: { saved: 250000, target: 1000000 } };

  const progress = M.buildMotivation(full, input);
  assert.equal(progress.headlineKey, "motivation_progress_h");
  assert.equal(progress.tracker.kind, "progress");
  assert.equal(progress.tracker.ratio, 0.25);
  assert.equal(progress.tracker.next, 0.5);

  const quick = M.buildMotivation({ ...full, style: "simplicity" }, input);
  assert.equal(quick.tracker.kind, "quick");
  assert.equal(quick.metricValue, 1);

  const commit = M.buildMotivation({ ...full, style: "accountability" }, input);
  assert.equal(commit.tracker.kind, "commitment");
  assert.equal(commit.tracker.tier, "starting");

  // Badges are derived, never stored: one entry already earns two of them.
  const rewards = M.buildMotivation({ ...full, style: "rewards" }, input);
  assert.equal(rewards.tracker.kind, "badges");
  const ids = M.unlockedBadges({ txCount: 1, summary: {}, goal: null, stats: { activeDays: 0 }, days: 7 }).map((b) => b.id);
  assert.deepEqual(ids, ["first_entry"]);
  assert.equal(M.unlockedBadges({ txCount: 0, summary: {}, goal: { saved: 5, target: 10 }, stats: { activeDays: 0 }, days: 7 }).some((b) => b.id === "first_goal"), true);

  // No answer at all paints nothing at all.
  assert.equal(M.buildMotivation({}, input), null);
});

test("the summary lists the questions in order with their answers", () => {
  const rows = M.summaryRows({ style: "rewards", progress: "charts", cadence: "monthly", accountability: "" });
  assert.deepEqual(rows.map((r) => r.index), [1, 2, 3, 4]);
  assert.deepEqual(rows.map((r) => r.questionId), ["style", "progress", "cadence", "accountability"]);
  assert.equal(rows[0].labelKey, "motivation_style_rewards");
  assert.equal(rows[3].answered, false);
  assert.equal(rows[3].labelKey, "");
});
