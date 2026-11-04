"""
Tests for the motivation model (ported from iOS v1.32-1.33).

The card itself is a thin painter, so the behaviour that matters - which style
leads with what, when a badge is earned, and when a nudge is *not* due - is all
decided here and tested without a display.
"""

import sys
import unittest
from datetime import date
from pathlib import Path

BASE_DIR = Path(__file__).resolve().parent.parent
if str(BASE_DIR) not in sys.path:
    sys.path.insert(0, str(BASE_DIR))

from core import motivation as M  # noqa: E402

TODAY = date(2026, 11, 4)

TXS = [
    {"iso_date": "2026-11-04", "amount_toman": 100, "tx_type": "income"},
    {"iso_date": "2026-11-03", "amount_toman": 50, "tx_type": "expense"},
    {"iso_date": "2026-11-03", "amount_toman": 25, "tx_type": "expense"},
    {"iso_date": "2026-09-01", "amount_toman": 999, "tx_type": "expense"},
]
SUMMARY = {"savings_rate": 25.0, "net_balance": 25.0}
GOAL = {"title": "Laptop", "saved": 300, "target": 1000}


def inputs(**overrides):
    data = {"txCount": 4, "summary": SUMMARY, "goal": GOAL, "txs": TXS, "now": TODAY}
    data.update(overrides)
    return data


class TestAnswers(unittest.TestCase):
    def test_unknown_answers_are_dropped(self):
        clean = M.normalize_answers({"style": "progress", "cadence": "hourly", "x": "y"})
        self.assertEqual(clean, {"style": "progress"})

    def test_complete_needs_all_four(self):
        self.assertTrue(
            M.is_complete(
                {"style": "progress", "progress": "charts", "cadence": "weekly", "accountability": "reminders"}
            )
        )
        self.assertFalse(M.is_complete({"style": "progress"}))
        self.assertEqual(M.answered_count({"style": "progress", "cadence": "daily"}), 2)


class TestActivity(unittest.TestCase):
    def test_window_counts_only_recent_rows(self):
        stats = M.activity(TXS, 7, TODAY)
        self.assertEqual(stats["count"], 3)          # the September row is outside
        self.assertEqual(stats["activeDays"], 2)     # two distinct days
        self.assertEqual(stats["net"], 25)           # 100 in, 75 out

    def test_quiet_days(self):
        self.assertEqual(M.days_since_last_entry(TXS, TODAY), 0)
        self.assertEqual(M.days_since_last_entry([{"iso_date": "2026-10-20"}], TODAY), 15)
        self.assertIsNone(M.days_since_last_entry([], TODAY))

    def test_milestones(self):
        self.assertEqual(M.next_milestone(0.3), 0.5)
        self.assertEqual(M.next_milestone(0.1), 0.25)
        self.assertIsNone(M.next_milestone(1.0))


class TestCard(unittest.TestCase):
    def test_each_style_leads_with_its_own_tracker(self):
        expected = {
            "progress": ("motivation_progress_h", "progress"),
            "simplicity": ("motivation_simple_h", "quick"),
            "accountability": ("motivation_account_h", "commitment"),
            "rewards": ("motivation_rewards_h", "badges"),
        }
        for style, (headline, tracker) in expected.items():
            card = M.build_motivation({"style": style, "cadence": "weekly"}, inputs())
            self.assertEqual(card["headlineKey"], headline, style)
            self.assertEqual(card["tracker"]["kind"], tracker, style)
            # Every card names a metric label, so the painter never guesses.
            self.assertTrue(card["metricLabelKey"])

    def test_progress_style_reports_goal_ratio(self):
        card = M.build_motivation({"style": "progress"}, inputs())
        self.assertAlmostEqual(card["tracker"]["ratio"], 0.3)
        self.assertEqual(card["tracker"]["next"], 0.5)

    def test_progress_style_without_a_goal_does_not_divide_by_zero(self):
        card = M.build_motivation({"style": "progress"}, inputs(goal=None))
        self.assertEqual(card["tracker"]["ratio"], 0.0)
        self.assertEqual(card["tracker"]["next"], 0.1)

    def test_an_empty_ledger_gets_a_first_step_not_a_score(self):
        for style in ("progress", "simplicity", "accountability", "rewards"):
            card = M.build_motivation({"style": style}, inputs(txCount=0, txs=[]))
            self.assertFalse(card["hasData"], style)
            self.assertTrue(card["headlineKey"].startswith("motivation_empty_"), style)
            self.assertIsNone(card["tracker"], style)

    def test_no_answers_means_no_card(self):
        self.assertIsNone(M.build_motivation({}, inputs()))
        self.assertIsNone(M.build_motivation(None, inputs()))

    def test_badges_are_derived_not_stored(self):
        stats = M.activity(TXS, 7, TODAY)
        earned = [b["id"] for b in M.unlocked_badges(
            {"txCount": 12, "summary": SUMMARY, "goal": GOAL, "stats": stats, "days": 7}
        )]
        self.assertIn("first_entry", earned)
        self.assertIn("ten_entries", earned)
        self.assertIn("first_goal", earned)
        self.assertIn("saver", earned)          # savings rate 25% >= 20%
        self.assertNotIn("fifty_entries", earned)
        self.assertNotIn("goal_done", earned)   # only 30% saved

    def test_a_missing_goal_earns_no_goal_badges(self):
        earned = [b["id"] for b in M.unlocked_badges(
            {"txCount": 1, "summary": {}, "goal": None, "stats": {}, "days": 7}
        )]
        self.assertEqual(earned, ["first_entry"])


class TestReminders(unittest.TestCase):
    def test_unanswered_never_nudges(self):
        self.assertEqual(M.reminder_plan({}, {"txs": TXS, "now": TODAY})["reason"], "unanswered")

    def test_no_history_never_nudges(self):
        plan = M.reminder_plan({"style": "progress", "cadence": "daily"}, {"txs": [], "now": TODAY})
        self.assertFalse(plan["due"])
        self.assertEqual(plan["reason"], "no-history")

    def test_logging_today_never_nudges(self):
        plan = M.reminder_plan({"style": "progress", "cadence": "daily"}, {"txs": TXS, "now": TODAY})
        self.assertEqual(plan["reason"], "logged-today")

    def test_recent_nudge_waits_for_the_cadence(self):
        plan = M.reminder_plan(
            {"style": "progress", "cadence": "weekly"},
            {"txs": [{"iso_date": "2026-10-20"}], "now": TODAY, "lastNotifiedAt": "2026-11-01"},
        )
        self.assertFalse(plan["due"])
        self.assertEqual(plan["reason"], "too-soon")

    def test_a_quiet_ledger_gets_nudged(self):
        plan = M.reminder_plan(
            {"style": "progress", "cadence": "daily"},
            {"txs": [{"iso_date": "2026-10-20"}], "now": TODAY},
        )
        self.assertTrue(plan["due"])
        self.assertEqual(plan["days"], 15)


class TestSummaryRows(unittest.TestCase):
    def test_only_answered_questions_appear(self):
        rows = M.summary_rows({"style": "rewards", "cadence": "monthly"})
        self.assertEqual([r["question"] for r in rows], ["style", "cadence"])
        self.assertEqual(rows[0]["valueKey"], "motivation_style_rewards")


if __name__ == "__main__":
    unittest.main()
