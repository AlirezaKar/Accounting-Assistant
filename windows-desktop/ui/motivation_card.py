"""
The motivation card on the desktop dashboard, ported from iOS v1.32-1.33.

The style chosen in Settings decides what the card leads with: a goal milestone
rail, a quick-entry count, an active-days score, or the badges earned so far.
core/motivation.py decides all of that; this widget only paints it.

The card is deliberately small and quiet - it sits under the balance card and
quick-entry buttons, and is only shown once the user has answered the questions.
"""

from typing import Any, Dict, Optional

from PySide6.QtCore import Qt
from PySide6.QtGui import QColor
from PySide6.QtWidgets import (
    QFrame,
    QHBoxLayout,
    QLabel,
    QProgressBar,
    QPushButton,
    QSizePolicy,
    QVBoxLayout,
    QWidget,
)

from core import motivation as motivation_model
from core.i18n import tr
from core.theme import get_palette


class MilestoneRail(QWidget):
    """A thin rail with a marker at each saving milestone and a fill to the ratio."""

    def __init__(self, palette: Dict[str, str], parent: Optional[QWidget] = None):
        super().__init__(parent)
        self.palette = palette
        self.ratio = 0.0
        self.milestones = list(motivation_model.SAVING_MILESTONES)
        self.setFixedHeight(14)
        self.setMinimumWidth(180)

    def set_values(self, ratio: float, milestones) -> None:
        self.ratio = max(0.0, min(1.0, float(ratio or 0)))
        if milestones:
            self.milestones = list(milestones)
        self.update()

    def paintEvent(self, event) -> None:  # noqa: N802 (Qt naming)
        from PySide6.QtGui import QPainter, QPen

        painter = QPainter(self)
        painter.setRenderHint(QPainter.Antialiasing, True)
        width = self.width()
        height = self.height()
        mid = height // 2

        # The rail
        painter.setPen(Qt.NoPen)
        painter.setBrush(QColor(self.palette["border"]))
        painter.drawRoundedRect(0, mid - 2, width, 4, 2, 2)

        # The fill
        fill = int(width * self.ratio)
        if fill > 0:
            painter.setBrush(QColor(self.palette["accent"]))
            painter.drawRoundedRect(0, mid - 2, fill, 4, 2, 2)

        # A tick per milestone: passed ones are solid, the next one is hollow
        next_milestone = motivation_model.next_milestone(self.ratio)
        for milestone in self.milestones:
            x = int(width * milestone)
            passed = milestone <= self.ratio
            painter.setBrush(QColor(self.palette["accent"] if passed else self.palette["bg_card"]))
            painter.setPen(QPen(QColor(self.palette["accent"]), 1))
            radius = 3 if milestone != next_milestone else 4
            painter.drawEllipse(x - radius, mid - radius, radius * 2, radius * 2)
        painter.end()


class MotivationCard(QFrame):
    """Shows the headline, one metric and a tracker for the chosen style."""

    def __init__(self, lang: str = "fa", theme: str = "dark", on_see_goals=None, parent: Optional[QWidget] = None):
        super().__init__(parent)
        self.lang = lang
        self.theme = theme
        self.on_see_goals = on_see_goals
        self.setObjectName("Card")
        self.setAttribute(Qt.WA_StyledBackground, True)

        palette = get_palette(theme)
        root = QVBoxLayout(self)
        root.setContentsMargins(18, 14, 18, 14)
        root.setSpacing(9)

        top = QHBoxLayout()
        top.setSpacing(8)
        self.lbl_kicker = QLabel()
        self.lbl_kicker.setObjectName("CardTitle")
        top.addWidget(self.lbl_kicker)
        top.addStretch()
        self.lbl_metric = QLabel()
        self.lbl_metric.setObjectName("KpiValue")
        top.addWidget(self.lbl_metric)
        root.addLayout(top)

        self.lbl_headline = QLabel()
        self.lbl_headline.setObjectName("SectionHeader")
        self.lbl_headline.setWordWrap(True)
        root.addWidget(self.lbl_headline)

        self.lbl_detail = QLabel()
        self.lbl_detail.setObjectName("PageSubtitle")
        self.lbl_detail.setWordWrap(True)
        root.addWidget(self.lbl_detail)

        # One widget per tracker kind; only the matching one is shown.
        self.rail = MilestoneRail(palette)
        root.addWidget(self.rail)

        self.progress = QProgressBar()
        self.progress.setRange(0, 100)
        self.progress.setTextVisible(False)
        root.addWidget(self.progress)

        badges_row = QHBoxLayout()
        badges_row.setSpacing(8)
        self.badge_labels = []
        for _ in range(3):
            lbl = QLabel()
            lbl.setObjectName("BadgeChip")
            lbl.setAlignment(Qt.AlignCenter)
            lbl.setSizePolicy(QSizePolicy.Maximum, QSizePolicy.Fixed)
            badges_row.addWidget(lbl)
            self.badge_labels.append(lbl)
        badges_row.addStretch()
        self._badges_row = badges_row
        root.addLayout(badges_row)

        self.lbl_footnote = QLabel()
        self.lbl_footnote.setObjectName("WordsPreview")
        self.lbl_footnote.setWordWrap(True)
        root.addWidget(self.lbl_footnote)

        self.btn_goals = QPushButton()
        self.btn_goals.setObjectName("IncomeButton")
        self.btn_goals.setCursor(Qt.PointingHandCursor)
        if on_see_goals:
            self.btn_goals.clicked.connect(on_see_goals)
        self.btn_goals.hide()
        foot = QHBoxLayout()
        foot.addStretch()
        foot.addWidget(self.btn_goals)
        root.addLayout(foot)

        self.hide()

    # --- rendering -------------------------------------------------------
    def refresh(self, card: Optional[Dict[str, Any]], lang: str, theme: str) -> None:
        self.lang = lang
        self.theme = theme
        if not card:
            # No answers yet: the card is not part of the dashboard at all.
            self.hide()
            return

        self.show()
        self.lbl_kicker.setText(tr("motivation_style_" + card["style"], lang))
        self.lbl_headline.setText(tr(card["headlineKey"], lang))
        self.lbl_detail.setText(tr(card["detailKey"], lang))

        metric_label = tr(card["metricLabelKey"], lang) if card.get("metricLabelKey") else ""
        value = card.get("metricValue", 0)
        if card.get("metricLabelKey") == "motivation_metric_goal_pct":
            metric_text = f"{metric_label}: {round(float(value) * 100)}%"
        else:
            metric_text = f"{metric_label}: {int(value)}" if metric_label else ""
        self.lbl_metric.setText(metric_text)

        tracker = card.get("tracker")
        kind = tracker.get("kind") if tracker else None
        self.rail.setVisible(kind == "progress")
        self.progress.setVisible(kind == "commitment")
        show_badges = kind == "badges"
        for lbl in self.badge_labels:
            lbl.setVisible(show_badges)

        self.lbl_footnote.setText("")
        self.btn_goals.hide()

        if kind == "progress":
            self.rail.set_values(tracker.get("ratio", 0), tracker.get("milestones"))
            nxt = tracker.get("next")
            if nxt is None:
                self.lbl_footnote.setText(tr("motivation_milestone_reached", lang))
            else:
                self.lbl_footnote.setText(
                    tr("motivation_next_milestone", lang).format(pct=round(float(nxt) * 100))
                )
        elif kind == "commitment":
            self.progress.setValue(int(value))
            tier = tracker.get("tier")
            if tier:
                self.lbl_metric.setText(f"{metric_label}: {int(value)}   ·   {tr('motivation_tier_' + tier, lang)}")
            footnote = tr("motivation_active_days", lang).format(
                n=tracker.get("activeDays", 0), total=tracker.get("days", 0)
            )
            quiet = tracker.get("quiet")
            if isinstance(quiet, int) and quiet > 0:
                footnote += "   ·   " + tr("motivation_quiet_days", lang).format(n=quiet)
            self.lbl_footnote.setText(footnote)
        elif kind == "badges":
            unlocked = tracker.get("unlocked") or []
            for lbl, badge in zip(self.badge_labels, unlocked):
                lbl.setText(f"{badge['icon']}  {tr(badge['label'], lang)}")
            missing = 3 - len(unlocked)
            for lbl in self.badge_labels[len(unlocked):]:
                lbl.setText("")
                lbl.setVisible(False)
            if missing and not unlocked:
                self.lbl_footnote.setText(tr("motivation_no_badges_hint", lang))
        elif kind == "quick":
            # The count is already the metric on the right; the footnote says
            # something the number cannot: that a small entry still counts.
            self.lbl_footnote.setText(tr("motivation_simple_footnote", lang))

        # A progress card with no goal has nothing to point at; offer the goals page.
        if card["style"] == "progress" and card.get("goalMissing") and self.on_see_goals:
            self.lbl_footnote.setText(tr("motivation_no_goal_hint", lang))
            self.btn_goals.setText(tr("motivation_see_goals", lang))
            self.btn_goals.show()

    def set_lang(self, lang: str) -> None:
        self.lang = lang
