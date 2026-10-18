"""
Goals, Budget Projects & Analytics Page for the PySide6 Windows Desktop App.
Allows creating new budget goals/projects, adding data/entries to each goal,
tracking progress bars, and viewing Category, Priority, and Account analytics.
"""

from typing import Any, Callable, Dict, List, Optional

from PySide6.QtCore import Qt
from PySide6.QtGui import QColor
from PySide6.QtWidgets import (
    QComboBox,
    QDialog,
    QFormLayout,
    QFrame,
    QGridLayout,
    QHBoxLayout,
    QHeaderView,
    QLabel,
    QLineEdit,
    QMessageBox,
    QProgressBar,
    QPushButton,
    QTableWidget,
    QTableWidgetItem,
    QVBoxLayout,
    QWidget,
)

from ui.jalali_picker import JalaliDateInput

from core.i18n import (
    get_account_label,
    get_category_label,
    get_necessity_label,
    tr,
)
from core.jalali import format_number, format_toman, today_jalali_str, to_english_digits, toman_to_words
from core.theme import get_palette


class GoalDialog(QDialog):
    """Modal dialog to create or edit a Budget Goal / Project."""

    def __init__(self, lang: str = "fa", existing: Optional[Dict[str, Any]] = None, parent=None):
        super().__init__(parent)
        self.lang = lang
        self.existing = existing
        self.result_data: Optional[Dict[str, Any]] = None
        self.setWindowTitle(tr("btn_new_goal", lang))
        self.setMinimumWidth(460)
        self.setLayoutDirection(Qt.RightToLeft if lang == "fa" else Qt.LeftToRight)
        self._build_ui()

    def _build_ui(self) -> None:
        root = QVBoxLayout(self)
        root.setContentsMargins(22, 20, 22, 20)
        root.setSpacing(12)

        form = QFormLayout()
        form.setSpacing(10)

        self.title_input = QLineEdit(self.existing.get("title", "") if self.existing else "")
        form.addRow(tr("goal_lbl_title", self.lang), self.title_input)

        amt_box = QVBoxLayout()
        amt_row = QHBoxLayout()
        init_target = (
            f"{int(round(self.existing['target_toman'])):,}"
            if self.existing and self.existing.get("target_toman")
            else ""
        )
        self.target_input = QLineEdit(init_target)
        self.target_input.textChanged.connect(self._on_amt_changed)
        amt_row.addWidget(self.target_input, stretch=1)

        btn_m = QPushButton(tr("mul_million", self.lang))
        btn_m.setCursor(Qt.PointingHandCursor)
        btn_m.clicked.connect(self._add_million)
        amt_row.addWidget(btn_m)
        amt_box.addLayout(amt_row)

        self.lbl_words = QLabel()
        self.lbl_words.setObjectName("WordsPreview")
        self.lbl_words.setWordWrap(True)
        amt_box.addWidget(self.lbl_words)
        form.addRow(tr("goal_lbl_target", self.lang), amt_box)

        self.icon_combo = QComboBox()
        for ic in ["🎯", "💻", "✈️", "🏠", "🚗", "🎓", "💍", "🛡️", "🛍️", "📈"]:
            self.icon_combo.addItem(ic, ic)
        if self.existing and self.existing.get("icon"):
            idx = self.icon_combo.findData(self.existing["icon"])
            if idx >= 0:
                self.icon_combo.setCurrentIndex(idx)
        form.addRow(tr("cms_lbl_icon", self.lang), self.icon_combo)

        self.deadline_input = QLineEdit(
            self.existing.get("deadline", "") if self.existing else "1405/12/01"
        )
        form.addRow(tr("goal_lbl_deadline", self.lang), self.deadline_input)

        self.notes_input = QLineEdit(self.existing.get("notes", "") if self.existing else "")
        form.addRow(tr("goal_lbl_notes", self.lang), self.notes_input)

        root.addLayout(form)
        self._on_amt_changed()

        btn_row = QHBoxLayout()
        btn_row.addStretch()
        btn_cancel = QPushButton(tr("btn_cancel", self.lang))
        btn_cancel.clicked.connect(self.reject)
        btn_save = QPushButton(tr("btn_save", self.lang))
        btn_save.setObjectName("PrimaryButton")
        btn_save.clicked.connect(self._on_save)
        btn_row.addWidget(btn_cancel)
        btn_row.addWidget(btn_save)
        root.addLayout(btn_row)

    def _parse_amt(self) -> float:
        raw = to_english_digits(self.target_input.text()).replace(",", "").strip()
        try:
            return max(float(raw), 0.0)
        except ValueError:
            return 0.0

    def _add_million(self) -> None:
        v = self._parse_amt()
        self.target_input.setText(f"{int(round(v + 1_000_000)):,}")

    def _on_amt_changed(self) -> None:
        v = self._parse_amt()
        self.lbl_words.setText(toman_to_words(v, self.lang) if v > 0 else "")

    def _on_save(self) -> None:
        title = self.title_input.text().strip()
        if not title:
            QMessageBox.warning(self, "", tr("msg_invalid_title", self.lang))
            return
        amt = self._parse_amt()
        if amt <= 0:
            QMessageBox.warning(self, "", tr("msg_invalid_amount", self.lang))
            return
        self.result_data = {
            "id": self.existing.get("id") if self.existing else None,
            "title": title,
            "target_toman": amt,
            "icon": self.icon_combo.currentData(),
            "deadline": self.deadline_input.text().strip(),
            "notes": self.notes_input.text().strip(),
        }
        self.accept()


class GoalEntryDialog(QDialog):
    """Modal dialog to add an entry/amount to a specific Goal."""

    def __init__(self, goal_title: str, lang: str = "fa", parent=None):
        super().__init__(parent)
        self.lang = lang
        self.result_data: Optional[Dict[str, Any]] = None
        self.setWindowTitle(f"{tr('btn_add_goal_entry', lang)} — {goal_title}")
        self.setMinimumWidth(440)
        self.setLayoutDirection(Qt.RightToLeft if lang == "fa" else Qt.LeftToRight)
        self._build_ui()

    def _build_ui(self) -> None:
        root = QVBoxLayout(self)
        root.setContentsMargins(22, 20, 22, 20)
        root.setSpacing(12)

        form = QFormLayout()
        self.title_input = QLineEdit()
        form.addRow(tr("lbl_title", self.lang), self.title_input)

        amt_box = QVBoxLayout()
        amt_row = QHBoxLayout()
        self.amount_input = QLineEdit()
        self.amount_input.textChanged.connect(self._on_amt_changed)
        amt_row.addWidget(self.amount_input, stretch=1)
        btn_m = QPushButton(tr("mul_million", self.lang))
        btn_m.clicked.connect(self._add_million)
        amt_row.addWidget(btn_m)
        amt_box.addLayout(amt_row)

        self.lbl_words = QLabel()
        self.lbl_words.setObjectName("WordsPreview")
        self.lbl_words.setWordWrap(True)
        amt_box.addWidget(self.lbl_words)
        form.addRow(tr("lbl_amount", self.lang), amt_box)

        self.date_input = JalaliDateInput(today_jalali_str(), self.lang)
        form.addRow(tr("lbl_date", self.lang), self.date_input)

        self.notes_input = QLineEdit()
        form.addRow(tr("lbl_notes", self.lang), self.notes_input)

        root.addLayout(form)

        btn_row = QHBoxLayout()
        btn_row.addStretch()
        btn_cancel = QPushButton(tr("btn_cancel", self.lang))
        btn_cancel.clicked.connect(self.reject)
        btn_save = QPushButton(tr("btn_save", self.lang))
        btn_save.setObjectName("PrimaryButton")
        btn_save.clicked.connect(self._on_save)
        btn_row.addWidget(btn_cancel)
        btn_row.addWidget(btn_save)
        root.addLayout(btn_row)

    def _parse_amt(self) -> float:
        raw = to_english_digits(self.amount_input.text()).replace(",", "").strip()
        try:
            return max(float(raw), 0.0)
        except ValueError:
            return 0.0

    def _add_million(self) -> None:
        v = self._parse_amt()
        self.amount_input.setText(f"{int(round(v + 1_000_000)):,}")

    def _on_amt_changed(self) -> None:
        v = self._parse_amt()
        self.lbl_words.setText(toman_to_words(v, self.lang) if v > 0 else "")

    def _on_save(self) -> None:
        title = self.title_input.text().strip()
        if not title:
            QMessageBox.warning(self, "", tr("msg_invalid_title", self.lang))
            return
        amt = self._parse_amt()
        if amt <= 0:
            QMessageBox.warning(self, "", tr("msg_invalid_amount", self.lang))
            return
        self.result_data = {
            "title": title,
            "amount_toman": amt,
            "date": self.date_input.text().strip(),
            "notes": self.notes_input.text().strip(),
        }
        self.accept()


class AnalyticsPage(QWidget):
    def __init__(
        self,
        on_save_goal: Callable[[Dict[str, Any]], None],
        on_delete_goal: Callable[[str], None],
        on_add_goal_entry: Callable[[str, Dict[str, Any]], None],
        on_delete_goal_entry: Callable[[str], None],
        parent=None,
    ):
        super().__init__(parent)
        self.setObjectName("PageContainer")
        self.setAttribute(Qt.WA_StyledBackground, True)
        self.on_save_goal = on_save_goal
        self.on_delete_goal = on_delete_goal
        self.on_add_goal_entry = on_add_goal_entry
        self.on_delete_goal_entry = on_delete_goal_entry
        self.goals: List[Dict[str, Any]] = []
        self.lang = "fa"
        self.theme = "dark"
        self._build_ui()

    def _build_ui(self) -> None:
        root = QVBoxLayout(self)
        root.setContentsMargins(24, 20, 24, 24)
        root.setSpacing(18)

        # Top Section: Goals & Projects Header + Create New Goal Button
        top_row = QHBoxLayout()
        title_box = QVBoxLayout()
        self.lbl_goals_title = QLabel()
        self.lbl_goals_title.setObjectName("PageTitle")
        self.lbl_goals_sub = QLabel()
        self.lbl_goals_sub.setObjectName("PageSubtitle")
        title_box.addWidget(self.lbl_goals_title)
        title_box.addWidget(self.lbl_goals_sub)
        top_row.addLayout(title_box)
        top_row.addStretch()

        self.btn_new_goal = QPushButton()
        self.btn_new_goal.setObjectName("PrimaryButton")
        self.btn_new_goal.setCursor(Qt.PointingHandCursor)
        self.btn_new_goal.clicked.connect(lambda: self._open_goal_dialog(None))
        top_row.addWidget(self.btn_new_goal)
        root.addLayout(top_row)

        # Dynamic Goals Container
        self.goals_container = QWidget()
        self.goals_container.setObjectName("TransparentContainer")
        self.goals_layout = QVBoxLayout(self.goals_container)
        self.goals_layout.setContentsMargins(0, 0, 0, 0)
        self.goals_layout.setSpacing(14)
        root.addWidget(self.goals_container)

        # Analytics Section Header
        self.lbl_analytics_title = QLabel()
        self.lbl_analytics_title.setObjectName("PageTitle")
        root.addWidget(self.lbl_analytics_title)

        # Grid of Category & Necessity Tables
        grid = QGridLayout()
        grid.setSpacing(16)

        cat_card = QFrame()
        cat_card.setObjectName("Card")
        cat_lay = QVBoxLayout(cat_card)
        cat_lay.setContentsMargins(16, 14, 16, 14)
        self.lbl_by_cat = QLabel()
        self.lbl_by_cat.setObjectName("SectionHeader")
        cat_lay.addWidget(self.lbl_by_cat)
        self.cat_table = self._make_table(3, min_h=260)
        cat_lay.addWidget(self.cat_table)
        grid.addWidget(cat_card, 0, 0)

        nec_card = QFrame()
        nec_card.setObjectName("Card")
        nec_lay = QVBoxLayout(nec_card)
        nec_lay.setContentsMargins(16, 14, 16, 14)
        self.lbl_by_nec = QLabel()
        self.lbl_by_nec.setObjectName("SectionHeader")
        nec_lay.addWidget(self.lbl_by_nec)
        self.nec_table = self._make_table(3, min_h=260)
        nec_lay.addWidget(self.nec_table)
        grid.addWidget(nec_card, 0, 1)

        root.addLayout(grid)

        # Account Balances Card
        acc_card = QFrame()
        acc_card.setObjectName("Card")
        acc_lay = QVBoxLayout(acc_card)
        acc_lay.setContentsMargins(16, 14, 16, 14)
        self.lbl_by_acc = QLabel()
        self.lbl_by_acc.setObjectName("SectionHeader")
        acc_lay.addWidget(self.lbl_by_acc)
        self.acc_table = self._make_table(4, min_h=230)
        acc_lay.addWidget(self.acc_table)
        root.addWidget(acc_card)

    def _make_table(self, cols: int, min_h: int = 240) -> QTableWidget:
        t = QTableWidget(0, cols)
        t.setAlternatingRowColors(True)
        t.setEditTriggers(QTableWidget.NoEditTriggers)
        t.verticalHeader().setVisible(False)
        t.verticalHeader().setDefaultSectionSize(44)
        t.horizontalHeader().setSectionResizeMode(QHeaderView.Stretch)
        t.setMinimumHeight(min_h)
        return t

    def _open_goal_dialog(self, existing: Optional[Dict[str, Any]] = None) -> None:
        dlg = GoalDialog(lang=self.lang, existing=existing, parent=self)
        if dlg.exec() == GoalDialog.Accepted and dlg.result_data:
            self.on_save_goal(dlg.result_data)

    def _open_goal_entry_dialog(self, goal: Dict[str, Any]) -> None:
        dlg = GoalEntryDialog(goal_title=goal.get("title", ""), lang=self.lang, parent=self)
        if dlg.exec() == GoalEntryDialog.Accepted and dlg.result_data:
            self.on_add_goal_entry(goal["id"], dlg.result_data)

    def _rebuild_goals_cards(self, goals: List[Dict[str, Any]], lang: str) -> None:
        while self.goals_layout.count():
            child = self.goals_layout.takeAt(0)
            if child.widget():
                child.widget().deleteLater()

        for g in goals:
            card = QFrame()
            card.setObjectName("Card")
            c_lay = QVBoxLayout(card)
            c_lay.setContentsMargins(18, 16, 18, 16)
            c_lay.setSpacing(10)

            top = QHBoxLayout()
            lbl_t = QLabel(f"{g.get('icon', '🎯')}  {g.get('title', '')}")
            lbl_t.setObjectName("SectionHeader")
            top.addWidget(lbl_t)
            if g.get("deadline"):
                lbl_d = QLabel(f"📅 {g['deadline']}")
                lbl_d.setObjectName("CardTitle")
                top.addWidget(lbl_d)
            top.addStretch()

            btn_add_e = QPushButton(tr("btn_add_goal_entry", lang))
            btn_add_e.setObjectName("IncomeButton")
            btn_add_e.setCursor(Qt.PointingHandCursor)
            btn_add_e.clicked.connect(lambda _=False, goal_obj=g: self._open_goal_entry_dialog(goal_obj))
            top.addWidget(btn_add_e)

            btn_edit = QPushButton("✏️")
            btn_edit.setObjectName("IconActionButton")
            btn_edit.setCursor(Qt.PointingHandCursor)
            btn_edit.clicked.connect(lambda _=False, goal_obj=g: self._open_goal_dialog(goal_obj))
            top.addWidget(btn_edit)

            btn_del = QPushButton("🗑️")
            btn_del.setObjectName("IconDangerButton")
            btn_del.setCursor(Qt.PointingHandCursor)
            btn_del.clicked.connect(lambda _=False, gid=g["id"]: self.on_delete_goal(gid))
            top.addWidget(btn_del)
            c_lay.addLayout(top)

            entries = g.get("entries", [])
            saved = sum(float(e.get("amount_toman", 0)) for e in entries)
            target = max(float(g.get("target_toman", 1)), 1.0)
            pct = int(min(round((saved / target) * 100), 100))
            rem = max(target - saved, 0.0)

            bar = QProgressBar()
            bar.setRange(0, 100)
            bar.setValue(pct)
            c_lay.addWidget(bar)

            status_lbl = QLabel(
                f"{format_toman(saved, lang)} / {format_toman(target, lang)} ({pct}%)  —  "
                f"{tr('budget_remaining', lang)} {format_toman(rem, lang)}"
            )
            status_lbl.setObjectName("CardTitle")
            c_lay.addWidget(status_lbl)

            if entries:
                for e in entries:
                    e_row = QHBoxLayout()
                    e_lbl = QLabel(
                        f"• {e.get('title', '')} ({e.get('jalali_date', '')}):  +{format_toman(e.get('amount_toman', 0), lang)}"
                    )
                    e_row.addWidget(e_lbl)
                    e_row.addStretch()
                    btn_del_e = QPushButton("🗑️")
                    btn_del_e.setObjectName("IconDangerButton")
                    btn_del_e.setCursor(Qt.PointingHandCursor)
                    btn_del_e.clicked.connect(lambda _=False, eid=e["id"]: self.on_delete_goal_entry(eid))
                    e_row.addWidget(btn_del_e)
                    c_lay.addLayout(e_row)

            self.goals_layout.addWidget(card)

    def refresh_analytics(
        self,
        summary: Dict[str, Any],
        goals: List[Dict[str, Any]],
        lang: str,
        theme: str,
    ) -> None:
        self.lang = lang
        self.theme = theme
        self.goals = goals
        palette = get_palette(theme)

        self.lbl_goals_title.setText(tr("goals_title", lang))
        self.lbl_goals_sub.setText(tr("goals_subtitle", lang))
        self.btn_new_goal.setText(tr("btn_new_goal", lang))
        self.lbl_analytics_title.setText(tr("analytics_title", lang))
        self.lbl_by_cat.setText(tr("analytics_by_cat", lang))
        self.lbl_by_nec.setText(tr("analytics_by_necessity", lang))
        self.lbl_by_acc.setText(tr("analytics_by_account", lang))

        self._rebuild_goals_cards(goals, lang)

        total_exp = max(summary["total_expense"], 1.0)

        # Populate Categories
        cat_headers = [
            tr("col_category", lang),
            tr("col_amount", lang),
            "%" if lang == "en" else "درصد سهم",
        ]
        self.cat_table.setHorizontalHeaderLabels(cat_headers)
        sorted_cats = sorted(summary["by_category"].items(), key=lambda x: x[1], reverse=True)
        self.cat_table.setRowCount(len(sorted_cats))
        for r, (cat_id, amt) in enumerate(sorted_cats):
            pct = (amt / total_exp) * 100.0
            vals = [
                get_category_label(cat_id, lang),
                format_toman(amt, lang),
                format_number(round(pct, 1), lang, decimals=1) + "%",
            ]
            for c_idx, txt in enumerate(vals):
                it = QTableWidgetItem(txt)
                it.setTextAlignment(Qt.AlignCenter)
                self.cat_table.setItem(r, c_idx, it)

        # Populate Necessity
        nec_headers = [
            tr("col_necessity", lang),
            tr("col_amount", lang),
            "%" if lang == "en" else "درصد سهم",
        ]
        self.nec_table.setHorizontalHeaderLabels(nec_headers)
        sorted_necs = sorted(summary["by_necessity"].items(), key=lambda x: x[1], reverse=True)
        self.nec_table.setRowCount(len(sorted_necs))
        for r, (nec_id, amt) in enumerate(sorted_necs):
            pct = (amt / total_exp) * 100.0 if summary["total_expense"] > 0 else 0.0
            vals = [
                get_necessity_label(nec_id, lang),
                format_toman(amt, lang),
                format_number(round(pct, 1), lang, decimals=1) + "%",
            ]
            for c_idx, txt in enumerate(vals):
                it = QTableWidgetItem(txt)
                it.setTextAlignment(Qt.AlignCenter)
                self.nec_table.setItem(r, c_idx, it)

        # Populate Accounts
        acc_headers = [
            tr("col_account", lang),
            tr("kpi_income", lang),
            tr("kpi_expense", lang),
            tr("kpi_balance", lang),
        ]
        self.acc_table.setHorizontalHeaderLabels(acc_headers)
        acc_items = list(summary["by_account"].items())
        self.acc_table.setRowCount(len(acc_items))
        for r, (acc_id, stats) in enumerate(acc_items):
            vals = [
                get_account_label(acc_id, lang),
                format_toman(stats["income"], lang),
                format_toman(stats["expense"], lang),
                format_toman(stats["balance"], lang),
            ]
            for c_idx, txt in enumerate(vals):
                it = QTableWidgetItem(txt)
                it.setTextAlignment(Qt.AlignCenter)
                if c_idx == 1:
                    it.setForeground(QColor(palette["income"]))
                elif c_idx == 2:
                    it.setForeground(QColor(palette["expense"]))
                self.acc_table.setItem(r, c_idx, it)
