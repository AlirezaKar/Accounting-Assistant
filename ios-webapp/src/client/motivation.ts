/** Pure motivation, progress, badge, and reminder calculations. */
type MotivationQuestionId = "style" | "progress" | "cadence" | "accountability";
type MotivationStyle = "progress" | "simplicity" | "accountability" | "rewards";
type MotivationProgress = "milestones" | "forecast" | "charts";
type MotivationCadence = "daily" | "weekly" | "monthly";
type MotivationAccountability = "reminders" | "commitments" | "buddy";
type DateInput = Date | string | number;
interface NormalizedAnswers {
  style: "" | MotivationStyle;
  progress: "" | MotivationProgress;
  cadence: "" | MotivationCadence;
  accountability: "" | MotivationAccountability;
}

interface MotivationOption {
  id: string;
  labelKey: string;
  descKey: string;
  icon: string;
  comingSoon?: boolean;
}

interface MotivationQuestion {
  id: MotivationQuestionId;
  titleKey: string;
  bodyKey: string;
  options: MotivationOption[];
}

interface MotivationGoal {
  title?: unknown;
  saved?: unknown;
  target?: unknown;
  pct?: unknown;
}

interface MotivationSummary {
  net_balance?: unknown;
  savings_rate?: unknown;
  total_income?: unknown;
}

interface ActivityStats {
  days: number;
  count: number;
  activeDays: number;
  income: number;
  expense: number;
  net: number;
  lastActivity: string;
}

interface MotivationInput {
  txCount?: unknown;
  summary?: MotivationSummary | null;
  goal?: MotivationGoal | null;
  txs?: unknown;
  now?: DateInput;
  netStreak?: unknown;
}

interface BadgeContext {
  txCount: number;
  summary: MotivationSummary;
  goal: MotivationGoal | null;
  stats: Pick<ActivityStats, "activeDays"> | null;
  days: number;
}

interface MotivationBadge {
  id: string;
  icon: string;
  labelKey: string;
  test(context: BadgeContext): boolean;
}

type MotivationTracker =
  | { kind: "progress"; ratio: number; milestones: readonly number[]; next: number | null }
  | { kind: "quick"; count: number }
  | { kind: "commitment"; activeDays: number; days: number; quiet: number | null; tier: string }
  | { kind: "badges"; unlocked: MotivationBadge[]; total: number }
  | null;

interface MotivationCard {
  style: string;
  progressStyle: string;
  cadence: string;
  accountability: string;
  hasData: boolean;
  stats: ActivityStats;
  quiet: number | null;
  headline: string;
  detail: string;
  metricLabel: string;
  metricValue: string | number;
  headlineKey?: string;
  detailKey?: string;
  metricLabelKey?: string;
  tracker: MotivationTracker;
}

type ReminderResult =
  | { due: false; reason: "unanswered" | "no-history" | "logged-today" | "too-soon" }
  | {
      due: true;
      reason: "due";
      variant: string;
      titleKey: string;
      bodyKey: string;
      values: { days: number; pct: number; count: number; window: number };
    };

interface MotivationSummaryRow {
  index: number;
  questionId: MotivationQuestionId;
  questionKey: string;
  optionId: string;
  labelKey: string;
  icon: string;
  answered: boolean;
}

interface MotivationApi {
  readonly QUESTIONS: readonly MotivationQuestion[];
  readonly BADGES: readonly MotivationBadge[];
  readonly CADENCE_DAYS: Readonly<Record<MotivationCadence, number>>;
  readonly SAVING_MILESTONES: readonly number[];
  questionById(id: unknown): MotivationQuestion | null;
  optionById(questionId: unknown, optionId: unknown): MotivationOption | null;
  normalizeAnswers(answers: unknown): NormalizedAnswers;
  isComplete(answers: unknown): boolean;
  answeredCount(answers: unknown): number;
  answeredAt(answers: unknown): string;
  activity(txs: unknown, days: number, now?: DateInput): ActivityStats;
  daysSinceLastEntry(txs: unknown, now?: DateInput): number | null;
  nextMilestone(ratio: unknown): number | null;
  consistency(activityStats: Partial<ActivityStats> | null | undefined, days: number): number;
  commitmentTier(score: number): string;
  buildMotivation(answers: unknown, input?: MotivationInput | null): MotivationCard | null;
  unlockedBadges(input?: unknown): MotivationBadge[];
  reminderPlan(answers: unknown, state?: MotivationInput & { lastNotifiedAt?: unknown } | null): ReminderResult;
  summaryRows(answers: unknown): MotivationSummaryRow[];
}

interface Window {
  AppMotivation: MotivationApi;
}

(function (root: typeof globalThis & { AppMotivation?: MotivationApi }) {
  "use strict";

  function asRecord(value: unknown): Record<string, unknown> | null {
    return value !== null && typeof value === "object" ? value as Record<string, unknown> : null;
  }

  function asDate(value?: DateInput): Date {
    if (value instanceof Date) return new Date(value.getTime());
    return value ? new Date(value) : new Date();
  }

  // --- the questions ------------------------------------------------------
  // One answer per question. `comingSoon: true` options are rendered greyed and
  // cannot be picked: the slot is reserved for a later release, and saying so is
  // more honest than pretending the feature exists.
  const QUESTIONS: MotivationQuestion[] = [
    {
      id: "style",
      titleKey: "motivation_q_style",
      bodyKey: "motivation_q_style_body",
      options: [
        {
          id: "progress",
          labelKey: "motivation_style_progress",
          descKey: "motivation_style_progress_desc",
          icon: "chart"
        },
        {
          id: "simplicity",
          labelKey: "motivation_style_simplicity",
          descKey: "motivation_style_simplicity_desc",
          icon: "spark"
        },
        {
          id: "accountability",
          labelKey: "motivation_style_accountability",
          descKey: "motivation_style_accountability_desc",
          icon: "handshake"
        },
        {
          id: "rewards",
          labelKey: "motivation_style_rewards",
          descKey: "motivation_style_rewards_desc",
          icon: "medal"
        },
        {
          id: "own_words",
          labelKey: "motivation_style_own_words",
          descKey: "motivation_style_own_words_desc",
          icon: "pen",
          comingSoon: true
        }
      ]
    },
    {
      id: "progress",
      titleKey: "motivation_q_progress",
      bodyKey: "motivation_q_progress_body",
      options: [
        { id: "milestones", labelKey: "motivation_progress_milestones", descKey: "motivation_progress_milestones_desc", icon: "flag" },
        { id: "forecast", labelKey: "motivation_progress_forecast", descKey: "motivation_progress_forecast_desc", icon: "trend" },
        { id: "charts", labelKey: "motivation_progress_charts", descKey: "motivation_progress_charts_desc", icon: "chart" },
        {
          id: "progress_soon",
          labelKey: "motivation_progress_soon",
          descKey: "motivation_progress_soon_desc",
          icon: "clock",
          comingSoon: true
        }
      ]
    },
    {
      id: "cadence",
      titleKey: "motivation_q_cadence",
      bodyKey: "motivation_q_cadence_body",
      options: [
        { id: "daily", labelKey: "motivation_cadence_daily", descKey: "motivation_cadence_daily_desc", icon: "sun" },
        { id: "weekly", labelKey: "motivation_cadence_weekly", descKey: "motivation_cadence_weekly_desc", icon: "calendar" },
        { id: "monthly", labelKey: "motivation_cadence_monthly", descKey: "motivation_cadence_monthly_desc", icon: "moon" },
        {
          id: "cadence_soon",
          labelKey: "motivation_cadence_soon",
          descKey: "motivation_cadence_soon_desc",
          icon: "clock",
          comingSoon: true
        }
      ]
    },
    {
      id: "accountability",
      titleKey: "motivation_q_accountability",
      bodyKey: "motivation_q_accountability_body",
      options: [
        { id: "reminders", labelKey: "motivation_account_reminders", descKey: "motivation_account_reminders_desc", icon: "bell" },
        { id: "commitments", labelKey: "motivation_account_commitments", descKey: "motivation_account_commitments_desc", icon: "target" },
        { id: "buddy", labelKey: "motivation_account_buddy", descKey: "motivation_account_buddy_desc", icon: "users" },
        {
          id: "accountability_soon",
          labelKey: "motivation_account_soon",
          descKey: "motivation_account_soon_desc",
          icon: "clock",
          comingSoon: true
        }
      ]
    }
  ];

  // Days each cadence puts between two nudges.
  const CADENCE_DAYS: Readonly<Record<MotivationCadence, number>> = { daily: 1, weekly: 7, monthly: 30 };

  function questionById(id: unknown): MotivationQuestion | null {
    return QUESTIONS.find((q) => q.id === id) || null;
  }

  function optionById(questionId: unknown, optionId: unknown): MotivationOption | null {
    const question = questionById(questionId);
    if (!question) return null;
    return question.options.find((o) => o.id === optionId) || null;
  }

  /** Answers that are missing or not a real option are treated as unanswered. */
  function normalizeAnswers(answers: unknown): NormalizedAnswers {
    const source = asRecord(answers);
    const out: Record<MotivationQuestionId, string> = {
      style: "",
      progress: "",
      cadence: "",
      accountability: ""
    };
    for (const question of QUESTIONS) {
      const value = source?.[question.id];
      const option = value ? optionById(question.id, value) : null;
      // A "coming soon" option can never be a stored answer, even if a backup
      // from the future carried one.
      out[question.id] = option && !option.comingSoon ? option.id : "";
    }
    return out as NormalizedAnswers;
  }

  function isComplete(answers: unknown): boolean {
    const clean = normalizeAnswers(answers);
    return QUESTIONS.every((question) => Boolean(clean[question.id]));
  }

  /** How many of the questions have an answer, for "2 of 4 answered". */
  function answeredCount(answers: unknown): number {
    const clean = normalizeAnswers(answers);
    return QUESTIONS.filter((question) => Boolean(clean[question.id])).length;
  }

  function answeredAt(answers: unknown): string {
    const completedAt = asRecord(answers)?.completedAt;
    return completedAt ? String(completedAt) : "";
  }

  // --- the daily/weekly numbers a reminder and the card both read ---------
  function dayKey(date?: DateInput): string {
    const d = asDate(date);
    if (Number.isNaN(d.getTime())) return "";
    const pad = (n: number) => String(n).padStart(2, "0");
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  }

  /**
   * What happened in the window that ends today: how many transactions, on how
   * many distinct days, and the net flow. `days` is the size of the window.
   */
  function activity(txs: unknown, days: number, now?: DateInput): ActivityStats {
    const end = asDate(now);
    const start = new Date(end.getTime());
    start.setDate(start.getDate() - (Math.max(1, days) - 1));
    const startKey = dayKey(start);
    const endKey = dayKey(end);
    const inWindow = (Array.isArray(txs) ? txs : [])
      .map(asRecord)
      .filter((tx): tx is Record<string, unknown> => {
        const key = String(tx?.iso_date || "").slice(0, 10);
        return Boolean(key && key >= startKey && key <= endKey);
      });
    const dayKeys = new Set(inWindow.map((tx) => String(tx.iso_date).slice(0, 10)));
    let income = 0;
    let expense = 0;
    for (const tx of inWindow) {
      const amount = Number(tx.amount_toman) || 0;
      if (tx.tx_type === "income") income += amount;
      else expense += amount;
    }
    return {
      days: Math.max(1, days),
      count: inWindow.length,
      activeDays: dayKeys.size,
      income,
      expense,
      net: income - expense,
      lastActivity: inWindow.length
        ? inWindow.reduce((latest, tx) => {
            const key = String(tx.iso_date).slice(0, 10);
            return key > latest ? key : latest;
          }, "")
        : ""
    };
  }

  /** Quiet days since the most recent transaction, or null with no history. */
  function daysSinceLastEntry(txs: unknown, now?: DateInput): number | null {
    const today = asDate(now);
    const keys = (Array.isArray(txs) ? txs : [])
      .map((tx: unknown) => String(asRecord(tx)?.iso_date || "").slice(0, 10))
      .filter(Boolean)
      .sort();
    if (!keys.length) return null;
    const last = new Date(`${keys[keys.length - 1]}T00:00:00`);
    if (Number.isNaN(last.getTime())) return null;
    const midnight = new Date(today.getFullYear(), today.getMonth(), today.getDate());
    return Math.max(0, Math.round((midnight.getTime() - last.getTime()) / 86400000));
  }

  // --- the motivation card -------------------------------------------------
  // Half-open ranges from 0 to 1. The next milestone is the first one the figure
  // has not passed yet, so there is always a near, concrete next step.
  const SAVING_MILESTONES: readonly number[] = [0.1, 0.25, 0.5, 0.75, 1];

  function nextMilestone(ratio: unknown): number | null {
    const value = Number(ratio) || 0;
    return SAVING_MILESTONES.find((m) => value < m) || null;
  }

  /**
   * How well the last `days` went, as a plain 0–1 number the score can use.
   * No history is not a failure: an empty ledger scores as "nothing to judge".
   */
  function consistency(activityStats: Partial<ActivityStats> | null | undefined, days: number): number {
    const active = (activityStats && activityStats.activeDays) || 0;
    return Math.max(0, Math.min(1, active / Math.max(1, days)));
  }

  /**
   * The headline and the supporting lines for this user.
   *
   * `input` carries the numbers the dashboard already has:
   *   { txCount, summary: { net_balance, savings_rate, total_income },
   *     goal: { title, saved, target, pct }, txs, netStreak? }
   * Every branch returns the same shape so the painter stays dumb.
   */
  function buildMotivation(answers: unknown, input?: MotivationInput | null): MotivationCard | null {
    const clean = normalizeAnswers(answers);
    if (!clean.style) return null;
    const data = input || {};
    const summary = data.summary || {};
    const goal = data.goal || null;
    const txs = data.txs || [];
    const hasData = (Number(data.txCount) || 0) > 0;
    const days = clean.cadence ? CADENCE_DAYS[clean.cadence] || 7 : 7;
    const stats = activity(txs, days, data.now);
    const quiet = daysSinceLastEntry(txs, data.now);
    const style = clean.style;

    // What each style leads with. The others still appear, lower down: the style
    // decides the emphasis, not what the user is allowed to see.
    const base: MotivationCard = {
      style,
      progressStyle: clean.progress,
      cadence: clean.cadence,
      accountability: clean.accountability,
      hasData,
      stats,
      quiet,
      headline: "",
      detail: "",
      metricLabel: "",
      metricValue: "",
      tracker: null
    };

    if (!hasData) {
      // Nothing logged yet: every style starts from the same first step, worded
      // the way that style likes to hear it.
      const firstSteps: Record<MotivationStyle, { headline: string; detail: string }> = {
        progress: { headline: "motivation_empty_progress_h", detail: "motivation_empty_progress_d" },
        simplicity: { headline: "motivation_empty_simplicity_h", detail: "motivation_empty_simplicity_d" },
        accountability: { headline: "motivation_empty_accountability_h", detail: "motivation_empty_accountability_d" },
        rewards: { headline: "motivation_empty_rewards_h", detail: "motivation_empty_rewards_d" }
      };
      const firstStep = firstSteps[style];
      return { ...base, headlineKey: firstStep.headline, detailKey: firstStep.detail, tracker: null };
    }

    if (style === "progress") {
      const pct = goal && Number(goal.target) > 0 ? Math.max(0, Math.min(1, Number(goal.saved) / Number(goal.target))) : 0;
      const next = nextMilestone(pct);
      base.headlineKey = "motivation_progress_h";
      base.detailKey = "motivation_progress_d";
      base.metricLabelKey = "motivation_metric_goal_pct";
      base.metricValue = pct;
      base.tracker = {
        kind: "progress",
        ratio: pct,
        milestones: SAVING_MILESTONES,
        next
      };
      return base;
    }

    if (style === "simplicity") {
      base.headlineKey = "motivation_simple_h";
      base.detailKey = "motivation_simple_d";
      base.metricLabelKey = "motivation_metric_entries";
      base.metricValue = stats.count;
      base.tracker = { kind: "quick", count: stats.count };
      return base;
    }

    if (style === "accountability") {
      const score = Math.round(consistency(stats, days) * 100);
      base.headlineKey = "motivation_account_h";
      base.detailKey = "motivation_account_d";
      base.metricLabelKey = "motivation_metric_consistency";
      base.metricValue = score;
      base.tracker = {
        kind: "commitment",
        activeDays: stats.activeDays,
        days,
        quiet,
        tier: commitmentTier(score)
      };
      return base;
    }

    // rewards
    const unlocked = unlockedBadges({ txCount: data.txCount, summary, goal, stats, days });
    const shown = unlocked.slice(-3);
    base.headlineKey = "motivation_rewards_h";
    base.detailKey = "motivation_rewards_d";
    base.metricLabelKey = "motivation_metric_badges";
    base.metricValue = unlocked.length;
    base.tracker = { kind: "badges", unlocked: shown, total: BADGES.length };
    return base;
  }

  // --- badges --------------------------------------------------------------
  // Small, earnable, and derived from numbers the app already has: nothing to
  // store, so a badge can never be "lost" and a backup always rebuilds them.
  const BADGES: MotivationBadge[] = [
    { id: "first_entry", icon: "🌱", labelKey: "badge_first_entry", test: (c) => c.txCount >= 1 },
    { id: "ten_entries", icon: "📒", labelKey: "badge_ten_entries", test: (c) => c.txCount >= 10 },
    { id: "fifty_entries", icon: "📚", labelKey: "badge_fifty_entries", test: (c) => c.txCount >= 50 },
    { id: "first_goal", icon: "🎯", labelKey: "badge_first_goal", test: (c) => Boolean(c.goal && Number(c.goal.target) > 0) },
    { id: "goal_half", icon: "🌗", labelKey: "badge_goal_half", test: (c) => Boolean(c.goal && Number(c.goal.target) > 0 && Number(c.goal.saved) / Number(c.goal.target) >= 0.5) },
    { id: "goal_done", icon: "🏆", labelKey: "badge_goal_done", test: (c) => Boolean(c.goal && Number(c.goal.target) > 0 && Number(c.goal.saved) >= Number(c.goal.target)) },
    { id: "steady_week", icon: "📅", labelKey: "badge_steady_week", test: (c) => c.stats !== null && c.stats.activeDays >= Math.min(5, c.days) },
    { id: "saver", icon: "🐖", labelKey: "badge_saver", test: (c) => Number(c.summary.savings_rate) >= 20 }
  ];

  function unlockedBadges(input?: unknown): MotivationBadge[] {
    const data = asRecord(input) || {};
    const stats = asRecord(data.stats);
    const ctx: BadgeContext = {
      txCount: Number(data.txCount) || 0,
      summary: (asRecord(data.summary) || {}) as MotivationSummary,
      goal: asRecord(data.goal) as MotivationGoal | null,
      stats: stats ? { activeDays: Number(stats.activeDays) || 0 } : null,
      days: Number(data.days) || 7
    };
    return BADGES.filter((badge) => {
      try {
        return Boolean(badge.test(ctx));
      } catch (_) {
        return false;
      }
    });
  }

  function commitmentTier(score: number): string {
    if (score >= 80) return "strong";
    if (score >= 40) return "steady";
    return "starting";
  }

  // --- reminders -----------------------------------------------------------
  /**
   * Whether a nudge is due, and which message it is.
   *
   * Deliberately conservative: it never nudges a brand-new install, never nudges
   * within the cadence window of the last one, and never nudges someone who has
   * logged something today. Returns `{ due: false, reason }` otherwise, so the
   * reason can be tested instead of guessed at.
   */
  function reminderPlan(answers: unknown, state?: MotivationInput & { lastNotifiedAt?: unknown } | null): ReminderResult {
    const clean = normalizeAnswers(answers);
    if (!clean.style) return { due: false, reason: "unanswered" };
    const ctx = state || {};
    const txs = ctx.txs || [];
    const days = clean.cadence ? CADENCE_DAYS[clean.cadence] || 7 : 7;
    const today = dayKey(ctx.now);
    const quiet = daysSinceLastEntry(txs, ctx.now);
    if (quiet === null) return { due: false, reason: "no-history" };
    if (quiet === 0) return { due: false, reason: "logged-today" };
    const last = ctx.lastNotifiedAt ? String(ctx.lastNotifiedAt).slice(0, 10) : "";
    if (last) {
      const gap = Math.round((new Date(`${today}T00:00:00`).getTime() - new Date(`${last}T00:00:00`).getTime()) / 86400000);
      if (Number.isFinite(gap) && gap < days) return { due: false, reason: "too-soon" };
    }
    const stats = activity(txs, days, ctx.now);
    const goal = ctx.goal || null;
    const pct = goal && Number(goal.target) > 0 ? Math.round(Math.max(0, Math.min(1, Number(goal.saved) / Number(goal.target))) * 100) : null;
    // The style decides which of the available facts the message leads with.
    const variant = {
      progress: pct === null ? "progress_plain" : "progress_goal",
      simplicity: "simplicity",
      accountability: "accountability",
      rewards: Number(ctx.txCount || 0) > 0 ? "rewards" : "rewards_start"
    }[clean.style];
    return {
      due: true,
      reason: "due",
      variant,
      titleKey: `reminder_${variant}_title`,
      bodyKey: `reminder_${variant}_body`,
      values: { days: quiet, pct: pct === null ? 0 : pct, count: stats.count, window: days }
    };
  }

  /** A stable, human-readable label for an answer, for the summary list. */
  function summaryRows(answers: unknown): MotivationSummaryRow[] {
    const clean = normalizeAnswers(answers);
    return QUESTIONS.map((question, index) => {
      const option = clean[question.id] ? optionById(question.id, clean[question.id]) : null;
      return {
        index: index + 1,
        questionId: question.id,
        questionKey: question.titleKey,
        optionId: clean[question.id] || "",
        labelKey: option ? option.labelKey : "",
        icon: option ? option.icon : "",
        answered: Boolean(option)
      };
    });
  }

  const api: MotivationApi = {
    QUESTIONS,
    BADGES,
    CADENCE_DAYS,
    SAVING_MILESTONES,
    questionById,
    optionById,
    normalizeAnswers,
    isComplete,
    answeredCount,
    answeredAt,
    activity,
    daysSinceLastEntry,
    nextMilestone,
    consistency,
    commitmentTier,
    buildMotivation,
    unlockedBadges,
    reminderPlan,
    summaryRows
  };

  if (typeof module === "object" && module && module.exports) module.exports = api;
  if (root) root.AppMotivation = api;
})(typeof window !== "undefined" ? window : globalThis);
