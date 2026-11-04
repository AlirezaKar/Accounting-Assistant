"""
The plastic itself: a saved bank card drawn as the card, not as a table row.

Ported from the iOS v1.34 card face. The layout is the same one every Iranian
bank prints - the bank's mark and the card's label along the top, the chip, the
number in four groups, the holder and the masked expiry along the bottom - so a
card can be recognised at a glance instead of read.

Only non-secret fields are drawn (see core.card_faces): CVV2 and the expiry are
never stored by this app, so the face shows the masked **/۰۰ the reference art
uses rather than inventing a date.
"""

import os
import sys
from typing import Any, Dict, Optional

from PySide6.QtCore import QRectF, Qt
from PySide6.QtGui import QColor, QFont, QLinearGradient, QPainter, QPainterPath, QPen, QPixmap
from PySide6.QtWidgets import QFrame, QHBoxLayout, QLabel, QPushButton, QSizePolicy, QVBoxLayout, QWidget

from core.card_faces import FACE_COLORS, resolve_face
from core.i18n import tr


def assets_dir() -> str:
    """Where the bank marks live, both in the source tree and in a bundle."""
    here = os.path.dirname(os.path.abspath(__file__))
    candidates = [
        os.path.join(here, "..", "assets"),  # running from the source tree
        os.path.join(here, "assets"),
    ]
    # PyInstaller onefile unpacks the datas into a temporary folder and records
    # it in sys._MEIPASS; it is not next to this module, so it has to be asked
    # for by name or the bundle comes up with no bank marks.
    meipass = getattr(sys, "_MEIPASS", "")
    if meipass:
        candidates.insert(0, os.path.join(meipass, "assets"))
    for path in candidates:
        if os.path.isdir(path):
            return os.path.abspath(path)
    return ""


class CardFace(QFrame):
    """One card, painted as the plastic. Aspect ratio 1.62:1 like the real thing."""

    def __init__(self, card: Dict[str, Any], lang: str = "fa", parent: Optional[QWidget] = None):
        super().__init__(parent)
        self.lang = lang
        self.card = card or {}
        self.face = resolve_face(self.card)
        self.setObjectName("CardFace")
        self.setAttribute(Qt.WA_StyledBackground, True)
        # 1.62:1 is the plastic's real ratio, so the face never looks stretched.
        self.setFixedSize(336, 207)
        self.setSizePolicy(QSizePolicy.Fixed, QSizePolicy.Fixed)

        colors = self.face["colors"]
        self._logo = None
        logo_name = self.face.get("logo")
        if logo_name:
            path = os.path.join(assets_dir(), logo_name)
            if os.path.isfile(path):
                pix = QPixmap(path)
                if not pix.isNull():
                    self._logo = pix

        # Everything textual is a label so it inherits the app font (Vazir for
        # Persian); the gradients and the chip are painted under it.
        root = QVBoxLayout(self)
        root.setContentsMargins(18, 14, 18, 14)
        root.setSpacing(6)

        top = QHBoxLayout()
        top.setSpacing(8)
        # One line of text on the top row, not two: the card's own label ("کارت
        # اصلی") would otherwise sit right where the bank mark is painted, and no
        # amount of reserving space survives a crest as wide as Melli's.
        spacer = QLabel()
        spacer.setFixedWidth(66)
        self.lbl_bank = QLabel(self.face["bankName"] or self.face["label"])
        self.lbl_bank.setObjectName("CardFaceBank")
        self.lbl_label = QLabel(self.face["label"])
        self.lbl_label.setObjectName("CardFaceLabel")
        if lang == "fa":
            top.addWidget(spacer)
            top.addWidget(self.lbl_bank)
            top.addStretch()
        else:
            top.addWidget(self.lbl_bank)
            top.addStretch()
            top.addWidget(spacer)
        root.addLayout(top)
        root.addStretch()

        self.lbl_number = QLabel(self.face["number"] or "")
        self.lbl_number.setObjectName("CardFaceNumber")
        self.lbl_number.setLayoutDirection(Qt.LeftToRight)
        self.lbl_number.setAlignment(Qt.AlignLeft)
        root.addWidget(self.lbl_number)

        bottom = QHBoxLayout()
        bottom.setSpacing(8)
        if self.face["label"]:
            self.lbl_label.setStyleSheet(f"color: {colors['soft']}; background: transparent;")
            bottom.addWidget(self.lbl_label, 0, Qt.AlignLeft if lang == "fa" else Qt.AlignRight)
            bottom.addStretch()
        holder_col = QVBoxLayout()
        holder_col.setSpacing(1)
        holder_col.setContentsMargins(0, 0, 0, 0)
        self.lbl_holder_caption = QLabel(tr("card_holder", lang))
        self.lbl_holder_caption.setObjectName("CardFaceCaption")
        self.lbl_holder = QLabel(self.face["holder"] or "—")
        self.lbl_holder.setObjectName("CardFaceHolder")
        holder_col.addWidget(self.lbl_holder_caption)
        holder_col.addWidget(self.lbl_holder)
        # On the plastic the caption sits above the name; both hug the leading
        # edge (right in Persian, left in English), never centred.
        leading = Qt.AlignRight if lang == "fa" else Qt.AlignLeft
        for label in (self.lbl_holder_caption, self.lbl_holder):
            label.setAlignment(leading | Qt.AlignVCenter)
        bottom.addLayout(holder_col)
        bottom.setAlignment(holder_col, Qt.AlignLeft if lang == "fa" else Qt.AlignRight)
        bottom.addStretch()
        self.lbl_date = QLabel(self.face["dateLabel"])
        self.lbl_date.setObjectName("CardFaceDate")
        bottom.addWidget(self.lbl_date, 0, Qt.AlignBottom)
        root.addLayout(bottom)

        ink = colors["ink"]
        soft = colors["soft"]
        for lbl in (self.lbl_bank, self.lbl_label, self.lbl_holder):
            lbl.setStyleSheet(f"color: {ink}; background: transparent;")
        self.lbl_number.setStyleSheet(f"color: {ink}; background: transparent; letter-spacing: 2px;")
        self.lbl_holder_caption.setStyleSheet(f"color: {soft}; background: transparent;")
        self.lbl_date.setStyleSheet(f"color: {soft}; background: transparent;")
        self.lbl_bank.setStyleSheet(f"color: {ink}; background: transparent; font-weight: 700;")

    def paintEvent(self, event) -> None:  # noqa: N802 (Qt naming)
        colors = FACE_COLORS.get(self.face["style"], FACE_COLORS["generic"])
        painter = QPainter(self)
        painter.setRenderHint(QPainter.Antialiasing, True)
        rect = QRectF(self.rect()).adjusted(0.5, 0.5, -0.5, -0.5)
        path = QPainterPath()
        path.addRoundedRect(rect, 14, 14)
        painter.setClipPath(path)

        # The plastic: a diagonal gradient, plus a soft sheen in the top corner
        # the way the reference art does it.
        gradient = QLinearGradient(rect.topLeft(), rect.bottomRight())
        gradient.setColorAt(0.0, QColor(colors["top"]))
        gradient.setColorAt(1.0, QColor(colors["bottom"]))
        painter.fillPath(path, gradient)

        sheen = QColor(255, 255, 255, 46)
        painter.setBrush(sheen)
        painter.setPen(Qt.NoPen)
        painter.drawEllipse(QRectF(rect.right() - rect.width() * 0.55, rect.top() - rect.height() * 0.5,
                                  rect.width() * 0.95, rect.height() * 1.1))

        # The chip
        chip_w, chip_h = 34, 26
        chip = QRectF(18, self.height() * 0.44, chip_w, chip_h)
        painter.setBrush(QColor(226, 199, 106))
        painter.drawRoundedRect(chip, 4, 4)
        painter.setPen(QPen(QColor(170, 145, 60), 1))
        painter.drawLine(int(chip.left()), int(chip.center().y()), int(chip.right()), int(chip.center().y()))
        painter.drawLine(int(chip.center().x()), int(chip.top()), int(chip.center().x()), int(chip.bottom()))

        # The bank mark, or its initial when the bank is not in the catalogue
        # The mark goes on the side the labels leave free: the right in English,
        # the left in Persian, where the bank name itself is the leading element.
        if self._logo is not None:
            # Fit inside a fixed box whose width matches the spacer in the label
            # row, and clip to it: Melli's crest is tall and narrow, Karafarin's is
            # wide, and neither may reach the text.
            # The spacer in the label row reserves exactly this much width, so the
            # mark can never reach the bank name however wide the artwork is.
            box_w, box_h = 64, 34
            box_x = int(rect.left() + 14) if self.lang == "fa" else int(rect.right() - box_w - 14)
            box = QRectF(box_x, 10, box_w, box_h)
            scaled = self._logo.scaled(int(box_w) - 8, int(box_h) - 4, Qt.KeepAspectRatio, Qt.SmoothTransformation)
            painter.save()
            painter.setClipRect(box)
            painter.drawPixmap(
                int(box.center().x() - scaled.width() / 2),
                int(box.center().y() - scaled.height() / 2),
                scaled,
            )
            painter.restore()
        else:
            font = QFont(self.font())
            font.setPointSizeF(font.pointSizeF() * 2.2)
            font.setBold(True)
            painter.setFont(font)
            painter.setPen(QColor(colors["ink"]))
            box = QRectF(rect.right() - 60, 8, 46, 40) if self.lang != "fa" else QRectF(rect.left() + 14, 8, 46, 40)
            painter.drawText(box, Qt.AlignCenter, self.face["initial"])

        # A hairline inside the edge, like the printed border on the plastic
        painter.setClipping(False)
        painter.setBrush(Qt.NoBrush)
        painter.setPen(QPen(QColor(255, 255, 255, 60), 1))
        painter.drawRoundedRect(rect, 14, 14)
        painter.end()


class CardFaceList(QWidget):
    """The saved cards, each drawn as a card, with edit and delete underneath."""

    def __init__(self, lang: str = "fa", on_edit=None, on_delete=None, parent: Optional[QWidget] = None):
        super().__init__(parent)
        self.lang = lang
        self.on_edit = on_edit
        self.on_delete = on_delete
        self.cards = []
        self.layout = QVBoxLayout(self)
        self.layout.setContentsMargins(0, 0, 0, 0)
        self.layout.setSpacing(12)

    def refresh(self, cards, lang: str) -> None:
        self.lang = lang
        self.cards = list(cards or [])
        while self.layout.count():
            item = self.layout.takeAt(0)
            widget = item.widget()
            if widget is not None:
                # deleteLater alone leaves the old card painted until the event
                # loop runs, which stacked three copies of every card on top of
                # each other. Hide and detach first, then hand it over.
                widget.hide()
                widget.setParent(None)
                widget.deleteLater()
            elif item.layout() is not None:
                self._clear_layout(item.layout())

        for card in self.cards:
            row = QWidget()
            row_lay = QVBoxLayout(row)
            row_lay.setContentsMargins(0, 0, 0, 0)
            row_lay.setSpacing(8)
            face_row = QHBoxLayout()
            face_row.setContentsMargins(0, 0, 0, 0)
            face_row.addWidget(CardFace(card, self.lang), 0)
            face_row.addStretch()
            row_lay.addLayout(face_row)

            actions = QHBoxLayout()
            actions.setSpacing(8)
            edit = QPushButton(tr("btn_edit", self.lang))
            edit.setCursor(Qt.PointingHandCursor)
            edit.clicked.connect(lambda _=False, c=card: self.on_edit and self.on_edit(c))
            delete = QPushButton(tr("btn_delete", self.lang))
            delete.setCursor(Qt.PointingHandCursor)
            delete.clicked.connect(lambda _=False, c=card: self.on_delete and self.on_delete(c))
            actions.addWidget(edit)
            actions.addWidget(delete)
            actions.addStretch()
            row_lay.addLayout(actions)
            self.layout.addWidget(row)

        # The rows are created after this widget was first laid out, so the
        # parents must be told the content changed - otherwise the faces are
        # drawn into a strip that was sized when the list was empty.
        self.layout.invalidate()
        self.updateGeometry()
        self.adjustSize()
        parent = self.parentWidget()
        if parent is not None:
            parent.updateGeometry()

    def _clear_layout(self, layout) -> None:
        while layout.count():
            item = layout.takeAt(0)
            widget = item.widget()
            if widget is not None:
                widget.hide()
                widget.setParent(None)
                widget.deleteLater()
            elif item.layout() is not None:
                self._clear_layout(item.layout())
