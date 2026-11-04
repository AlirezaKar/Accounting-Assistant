"""
Settings -> Personalisation for the desktop build.

Four short questions, ported from iOS v1.32-1.33: what motivates you, how progress
should look, how often to be nudged, and what keeps you on track. One answer per
question, saved per profile so two profiles can be set up differently.

The iOS version ends on a summary screen with a Finish button; on a desktop the
questions fit in one scrolled page, so saving is immediate and the summary rows
sit underneath as a way to change a single answer.
"""

from typing import Any, Dict, Optional

from PySide6.QtCore import Qt
from PySide6.QtWidgets import (
    QButtonGroup,
    QScrollArea,
    QDialog,
    QFrame,
    QHBoxLayout,
    QLabel,
    QPushButton,
    QRadioButton,
    QVBoxLayout,
    QWidget,
)

from core import motivation as motivation_model
from core.i18n import tr
from core.theme import get_palette


class PersonalisationDialog(QDialog):
    """The four questions, one card each, with Save and Reset."""

    def __init__(self, answers: Dict[str, Any], lang: str = "fa", theme: str = "dark", parent: Optional[QWidget] = None):
        super().__init__(parent)
        self.lang = lang
        self.theme = theme
        self.result_answers: Optional[Dict[str, Any]] = None
        self.result_reset = False
        self._groups: Dict[str, QButtonGroup] = {}

        self.setWindowTitle(tr("motivation_title", lang))
        self.setLayoutDirection(Qt.RightToLeft if lang == "fa" else Qt.LeftToRight)
        self.setMinimumWidth(560)
        self.setAttribute(Qt.WA_StyledBackground, True)

        palette = get_palette(theme)
        root = QVBoxLayout(self)
        root.setContentsMargins(20, 18, 20, 16)
        root.setSpacing(12)

        intro = QLabel(tr("motivation_intro", lang))
        intro.setObjectName("PageSubtitle")
        intro.setWordWrap(True)
        root.addWidget(intro)

        # Four questions with descriptions run past a laptop screen, so they
        # scroll while Save and Reset stay pinned at the bottom.
        scroll = QScrollArea()
        scroll.setWidgetResizable(True)
        scroll.setFrameShape(QFrame.NoFrame)
        scroll.setMaximumHeight(560)
        scroll.setHorizontalScrollBarPolicy(Qt.ScrollBarAlwaysOff)
        questions_host = QWidget()
        questions_host.setAttribute(Qt.WA_StyledBackground, True)
        questions_lay = QVBoxLayout(questions_host)
        questions_lay.setContentsMargins(0, 0, 6, 0)
        questions_lay.setSpacing(10)
        scroll.setWidget(questions_host)
        root.addWidget(scroll, 1)

        clean = motivation_model.normalize_answers(answers)
        for question in motivation_model.QUESTIONS:
            qid = question["id"]
            card = QFrame()
            card.setObjectName("Card")
            card_lay = QVBoxLayout(card)
            card_lay.setContentsMargins(16, 12, 16, 12)
            card_lay.setSpacing(8)

            title = QLabel(f"{tr('motivation_q_' + qid, lang)}")
            title.setObjectName("CardTitle")
            title.setWordWrap(True)
            card_lay.addWidget(title)

            body = QLabel(tr(f"motivation_q_{qid}_body", lang))
            body.setObjectName("WordsPreview")
            body.setWordWrap(True)
            card_lay.addWidget(body)

            group = QButtonGroup(card)
            group.setExclusive(True)
            for option in question["options"]:
                row = QHBoxLayout()
                row.setSpacing(8)
                radio = QRadioButton()
                radio.setProperty("option_id", option)
                label = QLabel(tr(f"motivation_{qid}_{option}", lang))
                label.setObjectName("CardTitle")
                desc = QLabel(tr(f"motivation_{qid}_{option}_desc", lang))
                desc.setObjectName("WordsPreview")
                desc.setWordWrap(True)
                if clean.get(qid) == option:
                    radio.setChecked(True)
                group.addButton(radio)
                row.addWidget(radio, 0, Qt.AlignTop)
                text_col = QVBoxLayout()
                text_col.setSpacing(0)
                text_col.addWidget(label)
                text_col.addWidget(desc)
                row.addLayout(text_col, 1)
                # Clicking anywhere on the row picks the option, which is easier
                # than hitting the small radio circle.
                label.mousePressEvent = lambda _e, r=radio: r.setChecked(True)
                desc.mousePressEvent = lambda _e, r=radio: r.setChecked(True)
                card_lay.addLayout(row)
            self._groups[qid] = group
            questions_lay.addWidget(card)

        questions_lay.addStretch()
        buttons = QHBoxLayout()
        self.btn_reset = QPushButton(tr("motivation_reset", lang))
        self.btn_reset.setCursor(Qt.PointingHandCursor)
        self.btn_reset.clicked.connect(self._reset)
        buttons.addWidget(self.btn_reset)
        buttons.addStretch()

        self.btn_cancel = QPushButton(tr("profile_cancel", lang))
        self.btn_cancel.setCursor(Qt.PointingHandCursor)
        self.btn_cancel.clicked.connect(self.reject)
        buttons.addWidget(self.btn_cancel)

        self.btn_save = QPushButton(tr("motivation_save", lang))
        self.btn_save.setObjectName("PrimaryButton")
        self.btn_save.setCursor(Qt.PointingHandCursor)
        self.btn_save.clicked.connect(self._save)
        buttons.addWidget(self.btn_save)
        root.addLayout(buttons)

    def _chosen(self) -> Dict[str, Any]:
        answers: Dict[str, Any] = {}
        for qid, group in self._groups.items():
            checked = group.checkedButton()
            if checked is not None:
                answers[qid] = checked.property("option_id")
        return answers

    def _save(self) -> None:
        self.result_answers = self._chosen()
        self.accept()

    def _reset(self) -> None:
        self.result_reset = True
        self.result_answers = {}
        self.accept()
