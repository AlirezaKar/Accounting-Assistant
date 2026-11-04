"""
Tests for the card-face model (ported from iOS v1.34).

The face itself is a painter; what matters is that a saved card resolves to the
right bank, the right number grouping and the right copyable fields.
"""

import sys
import unittest
from pathlib import Path

BASE_DIR = Path(__file__).resolve().parent.parent
if str(BASE_DIR) not in sys.path:
    sys.path.insert(0, str(BASE_DIR))

from core import card_faces as F  # noqa: E402


CARD = {
    "name_fa": "کارت اصلی",
    "bank_name": "بانک ملی ایران",
    "card_number": "6037991461584087",
    "card_holder": "ALI NAZARZADEH",
    "iban": "IR120170000000123456789012",
}


class TestBankCatalogue(unittest.TestCase):
    def test_spelling_variants_all_find_the_same_bank(self):
        for typed in ("بانک ملی", "بانك ملي", "بانک ملي", "ملی", "Melli", "bank melli"):
            bank = F.find_bank(typed)
            self.assertIsNotNone(bank, typed)
            self.assertEqual(bank["id"], "melli", typed)

    def test_a_branch_name_still_finds_the_bank(self):
        self.assertEqual(F.find_bank("بانک ملی ایران شعبه ونک")["id"], "melli")

    def test_karafarin_and_blu(self):
        self.assertEqual(F.find_bank("كارآفرين")["id"], "karafarin")
        self.assertEqual(F.find_bank("BLU Bank")["id"], "blu")

    def test_an_unknown_bank_is_not_guessed(self):
        self.assertIsNone(F.find_bank("بانک صادرات"))


class TestFormatting(unittest.TestCase):
    def test_card_numbers_group_in_fours(self):
        self.assertEqual(F.group_digits("6037991461584087"), "6037 9914 6158 4087")
        self.assertEqual(F.group_digits(""), "")

    def test_a_sheba_is_shown_as_one_line(self):
        face = F.resolve_face({"name_fa": "x", "iban": CARD["iban"]})
        self.assertEqual(face["numberGroups"], 1)
        self.assertEqual(face["numberKind"], "iban")

    def test_a_card_with_no_number_keeps_its_shape(self):
        self.assertEqual(F.pad_groups(""), "•••• •••• •••• ••••")

    def test_the_masked_expiry_never_invents_a_date(self):
        # The app does not store an expiry, so the face must not show one.
        self.assertEqual(F.resolve_face(CARD)["dateLabel"], "**/۰۰")


class TestResolveFace(unittest.TestCase):
    def test_the_bank_wins_over_the_cards_own_name(self):
        face = F.resolve_face(CARD)
        self.assertEqual(face["style"], "melli")
        self.assertEqual(face["bankName"], "بانک ملی ایران")
        self.assertEqual(face["number"], "6037 9914 6158 4087")

    def test_an_unknown_bank_gets_a_neutral_face_with_an_initial(self):
        face = F.resolve_face({"name_fa": "x", "bank_name": "صادرات", "card_number": "1234"})
        self.assertEqual(face["style"], F.GENERIC_STYLE)
        self.assertEqual(face["initial"], "ص")

    def test_an_empty_card_still_resolves(self):
        face = F.resolve_face({})
        self.assertEqual(face["style"], F.GENERIC_STYLE)
        self.assertEqual(face["number"], "")


class TestCopyFields(unittest.TestCase):
    def test_digits_are_copied_without_spaces(self):
        fields = F.copyable_fields({"card_number": "6037 9914 6158 4087", "iban": "ir12"})
        by_key = {f["key"]: f for f in fields}
        self.assertEqual(by_key["card_number"]["value"], "6037991461584087")
        self.assertEqual(by_key["iban"]["value"], "IR12")

    def test_a_zero_balance_is_nothing_to_copy(self):
        keys = [f["key"] for f in F.copyable_fields({"card_number": "1234", "balance_rial": 0})]
        self.assertNotIn("balance_rial", keys)
        keys = [f["key"] for f in F.copyable_fields({"card_number": "1234", "balance_rial": 500})]
        self.assertIn("balance_rial", keys)


if __name__ == "__main__":
    unittest.main()
