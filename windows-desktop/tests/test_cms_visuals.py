"""
Tests for the CMS icon/colour rules (ported from iOS v1.31).

The page used to fall back to a preset when it could not read what was typed,
which filed an item under a colour nobody chose. These tests pin the rules.
"""

import sys
import unittest
from pathlib import Path

BASE_DIR = Path(__file__).resolve().parent.parent
if str(BASE_DIR) not in sys.path:
    sys.path.insert(0, str(BASE_DIR))

from core import cms_visuals as V  # noqa: E402


class TestHexColours(unittest.TestCase):
    def test_accepted_spellings(self):
        for typed, expected in (
            ("#27765B", "#27765b"),
            ("27765b", "#27765b"),
            ("  #27765b  ", "#27765b"),
            ("#27f", "#2277ff"),
            ("27f", "#2277ff"),
            ("#ABC", "#aabbcc"),
        ):
            self.assertEqual(V.normalize_hex_color(typed), expected, typed)

    def test_persian_digits_are_understood(self):
        self.assertEqual(V.normalize_hex_color("#۲۷۷۶۵b"), "#27765b")

    def test_nonsense_is_rejected_rather_than_replaced(self):
        for typed in ("", None, "zzz", "#12345", "#1234567", "rgb(1,2,3)", "#gggggg"):
            self.assertEqual(V.normalize_hex_color(typed), "", repr(typed))

    def test_a_missing_colour_falls_back_once(self):
        self.assertEqual(V.resolve_color("nonsense"), "#8b5cf6")
        self.assertEqual(V.resolve_color(None, "#10B981"), "#10b981")


class TestIcons(unittest.TestCase):
    def test_an_emoji_survives(self):
        self.assertEqual(V.normalize_icon("🫖"), "🫖")
        self.assertEqual(V.normalize_icon("  🏦 "), "🏦")

    def test_a_sentence_is_cut_to_four_characters(self):
        self.assertEqual(V.normalize_icon("coffee shop on the corner"), "coff")

    def test_an_empty_icon_is_allowed(self):
        self.assertEqual(V.normalize_icon(""), "")
        self.assertEqual(V.normalize_icon(None), "")

    def test_a_name_can_suggest_an_icon(self):
        self.assertEqual(V.suggest_icon_from_name("قهوه"), "ق")
        self.assertEqual(V.suggest_icon_from_name(""), "")


class TestGroupShapes(unittest.TestCase):
    def test_tags_and_titles_carry_no_visuals(self):
        self.assertFalse(V.group_has_visuals("tag"))
        self.assertFalse(V.group_has_visuals("quick_title"))
        for group in ("expense_category", "income_category", "micro_category", "account", "merchant"):
            self.assertTrue(V.group_has_visuals(group), group)

    def test_an_unknown_group_is_assumed_to_have_visuals(self):
        self.assertTrue(V.group_has_visuals("something_new"))

    def test_a_tag_payload_loses_its_icon_and_keeps_its_colour_untouched(self):
        payload = V.apply_visuals(
            {"icon": "🏦", "color": "#10B981", "name_fa": "سفر", "name_en": ""}, "tag"
        )
        self.assertEqual(payload["icon"], "")
        # Left alone rather than blanked: the caller re-sends whatever it read.
        self.assertEqual(payload["color"], "#10B981")
        # A tag is not given an English title it never had.
        self.assertEqual(payload["name_en"], "")

    def test_an_account_payload_is_normalised(self):
        payload = V.apply_visuals({"icon": " a long sentence ", "color": "27f"}, "account")
        self.assertEqual(payload["icon"], "a lo")
        self.assertEqual(payload["color"], "#2277ff")


if __name__ == "__main__":
    unittest.main()
