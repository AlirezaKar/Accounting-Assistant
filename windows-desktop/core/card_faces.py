"""
Card-face model, ported from the iOS build (js/bank-cards.js) for v1.34.

A saved card is a CMS "account" item. This module turns that item into the same
thing the bank prints: a colour scheme, the bank's mark, the number in four
groups, the holder and the balance. It is pure - no Qt - so the catalogue and the
formatting are tested on their own, exactly as the JS version is.

Only non-secret fields are ever drawn: CVV2 and the expiry are never stored, so
they cannot leak onto a face.
"""

import re
from typing import Any, Dict, List, Optional

# --- the banks ------------------------------------------------------------
# `style` picks the artwork; `alias` is matched against whatever was typed in the
# bank field, ignoring Persian spelling differences and "bank"/"بانک" prefixes.
BANKS: List[Dict[str, Any]] = [
    {
        "id": "karafarin",
        "name_fa": "بانک کارآفرین",
        "name_en": "Karafarin Bank",
        "style": "karafarin",
        "logo": "bank-karafarin-mark.png",
        "alias": ["کارافرین", "کارآفرین", "karafarin", "karafarinn"],
    },
    {
        "id": "melli",
        "name_fa": "بانک ملی ایران",
        "name_en": "Bank Melli Iran",
        "style": "melli",
        "logo": "bank-melli.png",
        "alias": ["ملی", "ملی ایران", "بانک ملی", "melli", "bank melli", "melli iran", "bmi"],
    },
    {
        "id": "blu",
        "name_fa": "بلو",
        "name_en": "Blu",
        "style": "blu",
        "logo": "bank-blu.png",
        "alias": ["بلو", "blu", "blubank", "blu bank"],
    },
]

# A card whose bank is not in the catalogue still gets a face: a neutral style
# with the bank's initial where a logo would be.
GENERIC_STYLE = "generic"
STYLE_IDS = ["karafarin", "melli", "blu", "generic"]

# Face colours per style, mirroring the gradients in the web app's stylesheet:
# (top, bottom) for the plastic, (ink, soft) for the text on it.
FACE_COLORS = {
    "karafarin": {"top": "#d8f3cf", "bottom": "#6cc264", "ink": "#14301b", "soft": "#2c5a38"},
    "melli": {"top": "#1d5fa8", "bottom": "#2f7cc4", "ink": "#ffffff", "soft": "#cfe4f7"},
    "blu": {"top": "#2e78e0", "bottom": "#1b57b4", "ink": "#ffffff", "soft": "#d3e5ff"},
    "generic": {"top": "#34414b", "bottom": "#18242c", "ink": "#ffffff", "soft": "#c9d6de"},
}

# The fields a share window offers, in the order they are printed on the card.
COPY_FIELDS = ["card_number", "iban", "account_number", "card_holder", "bank_name", "balance_rial"]


def normalize_name(value: Any) -> str:
    """Two spellings of the same bank should match.

    Persian آ/ا, ی/ي, ک/ك and the zero-width non-joiner all differ between
    keyboards and SMS senders, so they are folded before comparing.
    """
    text = str(value or "")
    text = re.sub("[\u200c\u200d\u200e\u200f]", "", text)
    text = re.sub("[آإأ]", "ا", text)
    # Arabic yeh (U+064A) and alef maksura (U+0649) both stand in for Persian
    # yeh on a phone keyboard or in a pasted SMS; fold all of them, or the same
    # bank typed two ways would not match.
    text = re.sub("[ىيئ]", "ی", text)
    text = text.replace("ك", "ک")
    text = re.sub(r"[\s\u00a0]+", " ", text).strip().lower()
    return text


def find_bank(value: Any) -> Optional[Dict[str, Any]]:
    """The catalogue entry for a typed bank name, or None."""
    wanted = normalize_name(value)
    if not wanted:
        return None
    for bank in BANKS:
        if any(normalize_name(alias) == wanted for alias in bank["alias"]):
            return bank
    # "بانک ملی ایران شعبه ونک" should still find Melli: longest alias contained.
    best = None
    best_length = 0
    for bank in BANKS:
        for alias in bank["alias"]:
            needle = normalize_name(alias)
            if len(needle) > best_length and needle in wanted:
                best = bank
                best_length = len(needle)
    return best


def group_digits(value: Any, size: int = 4) -> str:
    """6037991461584087 -> 6037 9914 6158 4087, the way cards are printed."""
    digits = re.sub(r"\D", "", str(value or ""))
    if not digits:
        return ""
    return " ".join(digits[i:i + size] for i in range(0, len(digits), size))


def face_number(card: Dict[str, Any]) -> str:
    """A card may be saved with only a Sheba or an account number."""
    card = card or {}
    if card.get("card_number"):
        return group_digits(card["card_number"])
    if card.get("iban"):
        return str(card["iban"]).upper()
    if card.get("account_number"):
        return group_digits(card["account_number"])
    return ""


def face_number_kind(card: Dict[str, Any]) -> str:
    card = card or {}
    if card.get("card_number"):
        return "card_number"
    if card.get("iban"):
        return "iban"
    if card.get("account_number"):
        return "account_number"
    return ""


def pad_groups(text: Any, groups: int = 4, size: int = 4) -> str:
    """Blanks for the digits a card does not have, so the face keeps its shape."""
    parts = [p for p in str(text or "").split(" ") if p]
    while len(parts) < groups:
        parts.append("\u2022" * size)
    return " ".join(parts[:groups])


def initials(name: Any) -> str:
    text = str(name or "").strip()
    if not text:
        return "؟"
    stripped = re.sub(r"^بانک\s*", "", text).strip()
    return (stripped or text)[0]


def resolve_face(card: Optional[Dict[str, Any]]) -> Dict[str, Any]:
    """Everything a card face needs, resolved from a saved card item.

    bank_name wins over the card's own name for detection, because the SMS
    importer fills bank_name from the message.
    """
    card = card or {}
    bank = find_bank(card.get("bank_name")) or find_bank(card.get("name_fa")) or find_bank(card.get("name_en"))
    style = bank["style"] if bank else GENERIC_STYLE
    number = face_number(card)
    kind = face_number_kind(card)
    colors = FACE_COLORS.get(style, FACE_COLORS[GENERIC_STYLE])
    return {
        "bank": bank,
        "bankId": bank["id"] if bank else "",
        "bankName": bank["name_fa"] if bank else str(card.get("bank_name") or "").strip(),
        "bankNameEn": bank["name_en"] if bank else str(card.get("bank_name") or "").strip(),
        "style": style,
        "logo": bank["logo"] if bank else "",
        "initial": initials(card.get("bank_name") or card.get("name_fa")),
        "number": number,
        "numberKind": kind,
        "numberGroups": 1 if kind == "iban" else 4,
        "digits": re.sub(r"\D", "", str(card.get("card_number") or "")),
        "holder": str(card.get("card_holder") or "").strip(),
        "label": str(card.get("name_fa") or card.get("name_en") or "").strip(),
        "balanceRial": float(card.get("balance_rial") or 0),
        "colors": colors,
        # The real expiry never enters storage, so the face prints the masked
        # shape the reference artwork uses.
        # Persian digits, as printed on an Iranian card, with the year hidden the
        # way the reference artwork hides it.
        "dateLabel": "**/" + "۰۰",
    }


def copyable_fields(card: Optional[Dict[str, Any]], lang: str = "fa") -> List[Dict[str, str]]:
    """Only the fields the card actually has, in the order they are printed."""
    card = card or {}
    fields: List[Dict[str, str]] = []
    for key in COPY_FIELDS:
        if key == "balance_rial":
            # No balance saved means there is nothing to copy, not a zero.
            value = float(card.get("balance_rial") or 0)
            if value > 0:
                fields.append({"key": key, "kind": "amount", "labelKey": "card_balance", "value": str(int(value))})
            continue
        raw = str(card.get(key) or "").strip()
        if not raw:
            continue
        if key in ("card_number", "account_number"):
            # Digits are copied without the decorative spaces so they paste into
            # a bank form as a number.
            fields.append({"key": key, "kind": "digits", "labelKey": key, "value": re.sub(r"\D", "", raw)})
        elif key == "iban":
            fields.append({"key": key, "kind": "iban", "labelKey": key, "value": raw.upper()})
        else:
            fields.append({"key": key, "kind": "text", "labelKey": key, "value": raw})
    return fields
