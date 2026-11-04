"""
Visual identity for CMS items (ported from the iOS v1.31 quick-create window).

A category, account or merchant carries a small icon and a colour. Both used to
be pickable only from fixed lists, which meant a shop whose sign is a green
teacup could only be "coffee" in orange. Now the user types any character and
any colour, and this module decides whether what they typed is real.

Nothing here touches Qt, so the rules are testable on their own.
"""

from __future__ import annotations

import re
from typing import Any, Dict, Iterable, Optional

try:  # pragma: no cover - import shim, both packages are in the same tree
    from core.jalali import to_english_digits
    from core.i18n import CMS_COLOR_CHOICES
except ImportError:  # pragma: no cover
    from jalali import to_english_digits  # type: ignore
    from i18n import CMS_COLOR_CHOICES  # type: ignore


# A group either shows an icon and a colour, or it does not: tags and quick
# titles are plain words, and giving them a colour would mean the table heads,
# remittance rows and the transaction list all have to draw it.
GROUP_SHAPES: Dict[str, Dict[str, bool]] = {
    "tag": {"english_title": False, "visuals": False},
    "quick_title": {"english_title": False, "visuals": False},
}


def group_has_visuals(group_type: str) -> bool:
    """True when this kind of CMS item is worth drawing with an icon and colour."""
    return GROUP_SHAPES.get(group_type, {}).get("visuals", True)


def group_has_english_title(group_type: str) -> bool:
    """Tags and quick titles are typed once, in the language being used."""
    return GROUP_SHAPES.get(group_type, {}).get("english_title", True)


_HEX_RE = re.compile(r"^#?([0-9a-fA-F]{3}|[0-9a-fA-F]{6})$")


def normalize_hex_color(value: Any) -> str:
    """
    Turn what a person typed into the one form the database keeps, or "".

    Accepts ``#rgb``, ``#rrggbb`` and the same without the hash, in Persian
    digits too. Returning "" (rather than falling back to a preset) is what lets
    the form say "that is not a colour" instead of silently saving one the user
    never asked for.
    """
    raw = to_english_digits(str(value or "")).strip()
    raw = re.sub(r"\s+", "", raw)
    if not _HEX_RE.match(raw):
        return ""
    raw = raw if raw.startswith("#") else f"#{raw}"
    raw = raw.lower()
    # #abc expands to #aabbcc so two spellings of one colour compare equal.
    if len(raw) == 4:
        raw = "#" + "".join(ch * 2 for ch in raw[1:])
    return raw


def normalize_icon(value: Any, limit: int = 4) -> str:
    """
    Keep an icon to a couple of characters.

    A pasted sentence must not become a category's icon: every row, chart legend
    and tile that prints it would grow to the width of the sentence. Presets are
    a single character, so the limit never truncates one of them.
    """
    text = str(value or "").strip()
    if not text:
        return ""
    return "".join(list(text)[:limit])


def color_choices(lang: str = "fa") -> list[Dict[str, str]]:
    """The preset colours, labelled in the active language."""
    out: list[Dict[str, str]] = []
    for item in CMS_COLOR_CHOICES:
        out.append({"hex": normalize_hex_color(item["hex"]), "label": item.get(lang) or item["hex"]})
    return out


def resolve_color(value: Any, default: str = "#8B5CF6") -> str:
    """A saved colour, or the fallback when the stored one is unreadable."""
    return normalize_hex_color(value) or normalize_hex_color(default) or "#8B5CF6"


def suggest_icon_from_name(name: Any) -> str:
    """
    First character of the name, for items saved before icons were required.

    Mirrors the neutral face on a card: something legible beats a blank tile.
    """
    text = str(name or "").strip()
    if not text:
        return ""
    return list(text)[0]


def apply_visuals(payload: Dict[str, Any], group_type: str) -> Dict[str, Any]:
    """
    Normalise the icon/colour of a CMS payload in place and return it.

    Called by the page on save so the same rules apply whoever calls it, and a
    group without visuals is stored with an empty icon and no colour of its own.
    """
    if not group_has_visuals(group_type):
        # No icon: a tag is printed in lists where an icon would be noise. Any
        # colour already on the payload is passed through untouched rather than
        # blanked, so editing a tag does not rewrite a colour it still has.
        payload["icon"] = ""
        return payload
    payload["icon"] = normalize_icon(payload.get("icon"))
    payload["color"] = resolve_color(payload.get("color"))
    if not group_has_english_title(group_type):
        # One title is enough; the page hides the English field.
        payload["name_en"] = payload.get("name_en") or payload.get("name_fa") or ""
    return payload
