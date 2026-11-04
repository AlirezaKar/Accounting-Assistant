"""
Shared building blocks for the dialog forms of the Windows desktop app.

Two things live here so every form behaves the same way:

* ``AmountEntry`` — the Toman amount box with its live words preview, the
  additive shortcuts (``+ هزار`` / ``+ میلیون`` / ``+100k`` / ``+500k`` / ``+1M``)
  and the zero multipliers (``× ۱٬۰۰۰`` / ``× ۱٬۰۰۰٬۰۰۰``). Transactions, goals
  and goal entries all use this widget, so their quick amounts can never drift
  apart again.
* ``enable_clear_buttons`` — turns on the one-tap clear (×) of every text field
  in a dialog. Qt draws that button on the *trailing* edge of the field, which
  follows the widget's layout direction, so it sits on the right in English
  (LTR) and on the left in Persian (RTL) without any extra code.
"""

from typing import Iterable, List, Optional, Tuple

from PySide6.QtCore import Qt, Signal
from PySide6.QtGui import QFontMetrics, QPainter
from PySide6.QtWidgets import (
    QComboBox,
    QHBoxLayout,
    QLabel,
    QLineEdit,
    QPushButton,
    QStyle,
    QStyleOptionComboBox,
    QVBoxLayout,
    QWidget,
)

from core.i18n import tr
from core.jalali import to_english_digits, toman_to_words

# (step, translation key or literal label)
AddStep = Tuple[int, str]

STANDARD_ADD_STEPS: Tuple[AddStep, ...] = (
    (1_000, "mul_thousand"),
    (1_000_000, "mul_million"),
    (100_000, "+100k"),
    (500_000, "+500k"),
    (1_000_000, "+1M"),
)
MICRO_ADD_STEPS: Tuple[AddStep, ...] = (
    (5_000, "mul_five_k"),
    (20_000, "mul_twenty_k"),
)
MULTIPLY_STEPS: Tuple[Tuple[int, str], ...] = (
    (1_000, "amount_x1000"),
    (1_000_000, "amount_x1000000"),
)


def _step_label(label: str, lang: str) -> str:
    """A step label is an i18n key when it looks like one, otherwise literal."""
    if label.startswith("+"):
        return label
    return tr(label, lang)


class AmountEntry(QWidget):
    """Amount field + word preview + one-tap additive and zero shortcuts."""

    changed = Signal(float)

    def __init__(self, lang: str = "fa", placeholder: str = "", parent=None):
        super().__init__(parent)
        self.lang = lang
        self._mode = "standard"

        root = QVBoxLayout(self)
        root.setContentsMargins(0, 0, 0, 0)
        root.setSpacing(6)

        self.input = QLineEdit()
        self.input.setPlaceholderText(placeholder or tr("ph_amount", lang))
        # The trailing clear (×) that empties the field in one tap.
        self.input.setClearButtonEnabled(True)
        self.input.textChanged.connect(self._on_text_changed)
        root.addWidget(self.input)

        self.words = QLabel("")
        self.words.setObjectName("WordsPreview")
        self.words.setWordWrap(True)
        root.addWidget(self.words)

        self.add_steps: List[Tuple[int, QPushButton]] = []
        self._add_row = QHBoxLayout()
        self._add_row.setSpacing(6)
        root.addLayout(self._add_row)

        self._multiply_row = QHBoxLayout()
        self._multiply_row.setSpacing(6)
        for factor, key in MULTIPLY_STEPS:
            btn = QPushButton(tr(key, lang))
            btn.setObjectName("AmountShortcut")
            btn.setCursor(Qt.PointingHandCursor)
            btn.clicked.connect(lambda _=False, f=factor: self.multiply(f))
            self._multiply_row.addWidget(btn)
        root.addLayout(self._multiply_row)

        self.set_mode(self._mode)

    # ---- shortcuts -----------------------------------------------------
    def set_mode(self, mode: str) -> None:
        """Switch between the everyday and the micro-transaction shortcuts."""
        self._mode = "micro" if mode == "micro" else "standard"
        while self._add_row.count():
            item = self._add_row.takeAt(0)
            widget = item.widget()
            if widget is not None:
                widget.deleteLater()
        self.add_steps = []
        for step, key in (MICRO_ADD_STEPS if self._mode == "micro" else STANDARD_ADD_STEPS):
            btn = QPushButton(_step_label(key, self.lang))
            btn.setObjectName("AmountShortcut")
            btn.setCursor(Qt.PointingHandCursor)
            btn.clicked.connect(lambda _=False, s=step: self.add(s))
            self._add_row.addWidget(btn)
            self.add_steps.append((step, btn))

    def add(self, step: int) -> None:
        self.set_amount(self.amount() + step)

    def multiply(self, factor: int) -> None:
        self.set_amount(self.amount() * factor)
        self.input.setFocus()

    # ---- value ---------------------------------------------------------
    def amount(self) -> float:
        raw = to_english_digits(self.input.text()).replace(",", "").replace(" ", "").strip()
        if not raw:
            return 0.0
        try:
            return max(float(raw), 0.0)
        except ValueError:
            return 0.0

    def set_amount(self, value: float) -> None:
        amount = int(round(max(float(value), 0.0)))
        self.input.setText(f"{amount:,}" if amount else "")
        self._refresh_words()

    def _on_text_changed(self) -> None:
        self._refresh_words()
        self.changed.emit(self.amount())

    def _refresh_words(self) -> None:
        value = self.amount()
        self.words.setText(toman_to_words(value, self.lang) if value > 0 else "")


def enable_clear_buttons(root: Optional[QWidget], extra: Iterable[QWidget] = ()) -> None:
    """Put a clear (×) button on every text field of a dialog or page.

    Read-only fields (date pickers, computed values) and password/PIN fields are
    left alone: there is nothing to clear in the first case and a visible × would
    leak the length of a passcode in the second.
    """
    if root is None:
        return
    fields = list(root.findChildren(QLineEdit)) + [w for w in extra if isinstance(w, QLineEdit)]
    for field in fields:
        if field.isReadOnly() or not field.isEnabled():
            continue
        if field.echoMode() == QLineEdit.EchoMode.Password:
            continue
        field.setClearButtonEnabled(True)


class ElidingComboBox(QComboBox):
    """A combo box that ellipsises its current text instead of cutting it off.

    A combo has to fit whatever column it lives in, and its entries are much
    longer than that. Qt draws the text straight across and clips it mid-word -
    "All Types (Income, Expense & Micro)" showed as "All Types (Income," with no
    sign that anything was missing. The popup still shows every entry in full.
    """

    def paintEvent(self, event) -> None:
        metrics = QFontMetrics(self.font())
        painter = QPainter(self)
        option = QStyleOptionComboBox()
        self.initStyleOption(option)
        # Draw the frame and arrow ourselves, then the text elided to fit.
        full = option.currentText
        option.currentText = ""
        style = self.style()
        style.drawComplexControl(QStyle.CC_ComboBox, option, painter, self)
        style.drawControl(QStyle.CE_ComboBoxLabel, option, painter, self)

        # The arrow sits on the trailing side, which flips in Persian, so the
        # text gets the rest of the width on whichever side it starts from.
        rtl = self.layoutDirection() == Qt.RightToLeft
        arrow = 28
        room = self.width() - 20 - arrow
        text = metrics.elidedText(full, Qt.ElideRight, max(room, 20))
        rect = self.rect().adjusted(arrow if rtl else 8, 0, -8 if rtl else -arrow, 0)
        align = (Qt.AlignVCenter | (Qt.AlignRight if rtl else Qt.AlignLeft))
        painter.setPen(self.palette().color(self.foregroundRole()))
        painter.drawText(rect, align, text)
        painter.end()
