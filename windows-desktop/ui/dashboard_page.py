"""
Dashboard Overview Page for the PySide6 Windows Desktop App.
Features:
- Dynamic live Jalali (Shamsi) & Gregorian date banner with automatic QTimer updates & 1-click refresh
- Customizable Overview layout (assign a specific Budget Goal to be shown, toggle sections, set recent tx limit)
- KPI cards, Assigned Budget Goal progress card, custom QPainter Donut & Cashflow charts, and Recent Transactions list.
"""

from typing import Any, Callable, Dict, List, Optional

from PySide6.QtCore import QRectF, Qt, QTimer
from PySide6.QtGui import QColor, QFont, QPainter
from PySide6.QtWidgets import (
    QCheckBox,
    QComboBox,
    QDialog,
    QFormLayout,
    QFrame,
    QGridLayout,
    QHBoxLayout,
    QHeaderView,
    QLabel,
    QProgressBar,
    QPushButton,
    QTableWidget,
    QTableWidgetItem,
    QVBoxLayout,
    QWidget,
)

from core.i18n import get_account_label, get_category_label, get_category_meta, tr
from core.jalali import (
    format_date_display,
    format_number,
    format_toman,
    get_dynamic_today_banner,
    toman_to_words,
)
from core import motivation as motivation_model
from core.theme import get_palette
from ui.motivation_card import MotivationCard
from ui.form_helpers import enable_clear_buttons


class DashboardCustomizeDialog(QDialog):
    """Modal dialog to customize the Overview (Dashboard) page & assign a specific budget goal."""

    def __init__(
        self,
        config: Dict[str, Any],
        goals: List[Dict[str, Any]],
        lang: str = "fa",
        parent=None,
    ):
        super().__init__(parent)
        self.config = dict(config)
        self.goals = goals
        self.lang = lang
        self.result_config: Optional[Dict[str, Any]] = None

        self.setWindowTitle(tr("dash_customize_title", lang))
        self.setMinimumWidth(480)
        self.setLayoutDirection(Qt.RightToLeft if lang == "fa" else Qt.LeftToRight)
        self._build_ui()
        enable_clear_buttons(self)

    def _build_ui(self) -> None:
        root = QVBoxLayout(self)
        root.setContentsMargins(24, 20, 24, 20)
        root.setSpacing(14)

        header = QLabel(tr("dash_customize_title", self.lang))
        header.setObjectName("SectionHeader")
        root.addWidget(header)

        card = QFrame()
        card.setObjectName("Card")
        form = QFormLayout(card)
        form.setContentsMargins(18, 16, 18, 16)
        form.setSpacing(12)

        # 1. Assign specific Budget Goal
        self.goal_combo = QComboBox()
        self.goal_combo.addItem(tr("dash_all_goals_opt", self.lang), "all")
        for g in self.goals:
            ic = (g.get("icon") or "🎯").strip()
            self.goal_combo.addItem(f"{ic}  {g.get('title', '')}", g["id"])
        cur_gid = self.config.get("dashboard_goal_id", "all")
        g_idx = self.goal_combo.findData(cur_gid)
        if g_idx >= 0:
            self.goal_combo.setCurrentIndex(g_idx)
        form.addRow(tr("dash_select_goal_lbl", self.lang), self.goal_combo)

        # 2. Recent transactions count
        self.limit_combo = QComboBox()
        for cnt in (5, 8, 12, 15, 20):
            self.limit_combo.addItem(str(cnt), cnt)
        l_idx = self.limit_combo.findData(int(self.config.get("recent_limit", 8)))
        if l_idx >= 0:
            self.limit_combo.setCurrentIndex(l_idx)
        form.addRow(tr("dash_recent_limit", self.lang), self.limit_combo)

        root.addWidget(card)

        # Section visibility checkboxes
        sec_card = QFrame()
        sec_card.setObjectName("Card")
        sec_lay = QVBoxLayout(sec_card)
        sec_lay.setContentsMargins(18, 16, 18, 16)
        sec_lay.setSpacing(10)

        self.chk_kpis = QCheckBox(tr("dash_show_kpis", self.lang))
        self.chk_kpis.setChecked(bool(self.config.get("show_kpis", True)))
        sec_lay.addWidget(self.chk_kpis)

        self.chk_budget = QCheckBox(tr("dash_show_budget", self.lang))
        self.chk_budget.setChecked(bool(self.config.get("show_budget", True)))
        sec_lay.addWidget(self.chk_budget)

        self.chk_charts = QCheckBox(tr("dash_show_charts", self.lang))
        self.chk_charts.setChecked(bool(self.config.get("show_charts", True)))
        sec_lay.addWidget(self.chk_charts)

        self.chk_recent = QCheckBox(tr("dash_show_recent", self.lang))
        self.chk_recent.setChecked(bool(self.config.get("show_recent", True)))
        sec_lay.addWidget(self.chk_recent)

        root.addWidget(sec_card)

        btn_row = QHBoxLayout()
        btn_row.addStretch()
        btn_cancel = QPushButton(tr("btn_cancel", self.lang))
        btn_cancel.setCursor(Qt.PointingHandCursor)
        btn_cancel.clicked.connect(self.reject)
        btn_save = QPushButton(tr("btn_save", self.lang))
        btn_save.setObjectName("PrimaryButton")
        btn_save.setCursor(Qt.PointingHandCursor)
        btn_save.clicked.connect(self._on_save)
        btn_row.addWidget(btn_cancel)
        btn_row.addWidget(btn_save)
        root.addLayout(btn_row)

    def _on_save(self) -> None:
        self.result_config = {
            "dashboard_goal_id": self.goal_combo.currentData() or "all",
            "recent_limit": int(self.limit_combo.currentData() or 8),
            "show_kpis": self.chk_kpis.isChecked(),
            "show_budget": self.chk_budget.isChecked(),
            "show_charts": self.chk_charts.isChecked(),
            "show_recent": self.chk_recent.isChecked(),
        }
        self.accept()


class CategoryDonutWidget(QWidget):
    """Custom QPainter anti-aliased Donut Chart for Expense Categories."""

    def __init__(self, parent=None):
        super().__init__(parent)
        self.setMinimumHeight(230)
        self.data: Dict[str, float] = {}
        self.lang: str = "fa"
        self.theme: str = "dark"

    def set_chart_data(self, data: Dict[str, float], lang: str, theme: str) -> None:
        self.data = data
        self.lang = lang
        self.theme = theme
        self.update()

    def paintEvent(self, event) -> None:
        painter = QPainter(self)
        painter.setRenderHint(QPainter.Antialiasing)
        palette = get_palette(self.theme)

        total = sum(self.data.values())
        w = self.width()
        h = self.height()

        if total <= 0:
            painter.setPen(QColor(palette["text_secondary"]))
            painter.setFont(QFont("Segoe UI", 11))
            painter.drawText(self.rect(), Qt.AlignCenter, tr("empty_tx", self.lang))
            return

        size = min(w // 2 - 20, h - 30, 175)
        size = max(size, 110)
        donut_x = (w - size - 16) if self.lang == "fa" else 16
        donut_y = (h - size) // 2
        rect = QRectF(donut_x, donut_y, size, size)

        sorted_items = sorted(self.data.items(), key=lambda x: x[1], reverse=True)
        start_angle = 90 * 16

        for cat_id, amount in sorted_items:
            meta = get_category_meta(cat_id)
            span_angle = -int(round((amount / total) * 360 * 16))
            painter.setBrush(QColor(meta["color"]))
            painter.setPen(Qt.NoPen)
            painter.drawPie(rect, start_angle, span_angle)
            start_angle += span_angle

        # Inner hole
        hole_ratio = 0.60
        hole_size = size * hole_ratio
        hole_rect = QRectF(
            donut_x + (size - hole_size) / 2,
            donut_y + (size - hole_size) / 2,
            hole_size,
            hole_size,
        )
        painter.setBrush(QColor(palette["bg_card"]))
        painter.drawEllipse(hole_rect)

        # Legend
        legend_x = 16 if self.lang == "fa" else (donut_x + size + 24)
        legend_w = (donut_x - 28) if self.lang == "fa" else (w - legend_x - 16)
        legend_y = 20

        painter.setFont(QFont("Segoe UI", 9, QFont.Bold))
        for cat_id, amount in sorted_items[:6]:
            meta = get_category_meta(cat_id)
            pct = (amount / total) * 100.0
            pct_str = format_number(round(pct, 1), self.lang, decimals=1) + "%"
            icon_part = f"{meta['icon']} " if meta.get("icon") else ""
            cat_name = meta.get(self.lang) or meta.get("fa") or cat_id
            label = f"{icon_part}{cat_name} ({pct_str})"

            dot_rect = QRectF(legend_x, legend_y + 4, 11, 11)
            painter.setBrush(QColor(meta["color"]))
            painter.setPen(Qt.NoPen)
            painter.drawRoundedRect(dot_rect, 3, 3)

            text_rect = QRectF(legend_x + 18, legend_y, max(legend_w - 20, 80), 22)
            painter.setPen(QColor(palette["text_primary"]))
            painter.drawText(text_rect, Qt.AlignVCenter | Qt.AlignLeft, label)
            legend_y += 30


class CashflowComparisonWidget(QWidget):
    """Custom QPainter bar widget comparing Income vs Expenses."""

    def __init__(self, parent=None):
        super().__init__(parent)
        self.setMinimumHeight(230)
        self.income = 0.0
        self.expense = 0.0
        self.lang = "fa"
        self.theme = "dark"

    def set_values(self, income: float, expense: float, lang: str, theme: str) -> None:
        self.income = income
        self.expense = expense
        self.lang = lang
        self.theme = theme
        self.update()

    def paintEvent(self, event) -> None:
        painter = QPainter(self)
        painter.setRenderHint(QPainter.Antialiasing)
        p = get_palette(self.theme)

        w = self.width()
        max_val = max(self.income, self.expense, 1.0)
        bar_max_w = max(w - 50, 80)

        items = [
            (tr("kpi_income", self.lang), self.income, p["income"]),
            (tr("kpi_expense", self.lang), self.expense, p["expense"]),
            (
                tr("kpi_balance", self.lang),
                max(self.income - self.expense, 0.0),
                p["accent"],
            ),
        ]

        y = 22
        for title, val, color in items:
            painter.setPen(QColor(p["text_secondary"]))
            painter.setFont(QFont("Segoe UI", 10, QFont.Bold))
            painter.drawText(
                QRectF(20, y, bar_max_w, 22),
                Qt.AlignVCenter | Qt.AlignLeft,
                f"{title}:  {format_toman(val, self.lang)}",
            )
            y += 25

            # Background track
            track_rect = QRectF(20, y, bar_max_w, 16)
            painter.setPen(Qt.NoPen)
            painter.setBrush(QColor(p["bg_input"]))
            painter.drawRoundedRect(track_rect, 8, 8)

            # Filled bar
            ratio = min(max(val / max_val, 0.0), 1.0)
            fill_w = max(bar_max_w * ratio, 6.0 if val > 0 else 0.0)
            if fill_w > 0:
                fill_rect = QRectF(20, y, fill_w, 16)
                painter.setBrush(QColor(color))
                painter.drawRoundedRect(fill_rect, 8, 8)
            y += 32


class DashboardPage(QWidget):
    def __init__(
        self,
        on_add_tx: Callable[[str], None],
        on_view_all_tx: Callable[[], None],
        on_select_goal: Optional[Callable[[str], None]] = None,
        on_save_config: Optional[Callable[[Dict[str, Any]], None]] = None,
        on_update_data: Optional[Callable[[], None]] = None,
        on_add_goal_entry: Optional[Callable[[Dict[str, Any]], None]] = None,
        on_open_goals: Optional[Callable[[], None]] = None,
        parent=None,
    ):
        super().__init__(parent)
        self.setObjectName("PageContainer")
        self.setAttribute(Qt.WA_StyledBackground, True)

        self.on_add_tx = on_add_tx
        self.on_view_all_tx = on_view_all_tx
        self.on_select_goal = on_select_goal
        self.on_save_config = on_save_config
        self.on_update_data = on_update_data
        self.on_add_goal_entry = on_add_goal_entry
        self.on_open_goals = on_open_goals
        self.motivation_answers: Dict[str, Any] = {}
        self._all_txs: Optional[List[Dict[str, Any]]] = None

        self.lang = "fa"
        self.theme = "dark"
        self.goals: List[Dict[str, Any]] = []
        self.selected_goal: Optional[Dict[str, Any]] = None
        self.dash_config: Dict[str, Any] = {
            "dashboard_goal_id": "all",
            "show_kpis": True,
            "show_budget": True,
            "show_charts": True,
            "show_recent": True,
            "recent_limit": 8,
        }
        self._updating_goal_combo = False

        self._build_ui()

        # Live QTimer so the dynamic date & clock on the Overview page stay updated automatically
        self._date_timer = QTimer(self)
        self._date_timer.setInterval(20000)
        self._date_timer.timeout.connect(self._refresh_dynamic_date_label)
        self._date_timer.start()

    def _build_ui(self) -> None:
        self.root_layout = QVBoxLayout(self)
        self.root_layout.setContentsMargins(24, 20, 24, 20)
        self.root_layout.setSpacing(16)

        # Header Row + Quick Add Buttons
        top_row = QHBoxLayout()
        title_box = QVBoxLayout()
        self.lbl_title = QLabel()
        self.lbl_title.setObjectName("PageTitle")
        self.lbl_subtitle = QLabel()
        self.lbl_subtitle.setObjectName("PageSubtitle")
        title_box.addWidget(self.lbl_title)
        title_box.addWidget(self.lbl_subtitle)
        top_row.addLayout(title_box)
        top_row.addStretch()

        self.btn_customize = QPushButton()
        self.btn_customize.setCursor(Qt.PointingHandCursor)
        self.btn_customize.clicked.connect(self._open_customize_dialog)
        self.btn_customize.hide()

        self.btn_add_expense = QPushButton()
        self.btn_add_expense.setObjectName("ExpenseButton")
        self.btn_add_expense.setCursor(Qt.PointingHandCursor)
        self.btn_add_expense.clicked.connect(lambda: self.on_add_tx("expense"))
        self.btn_add_expense.hide()

        self.btn_add_income = QPushButton()
        self.btn_add_income.setObjectName("IncomeButton")
        self.btn_add_income.setCursor(Qt.PointingHandCursor)
        self.btn_add_income.clicked.connect(lambda: self.on_add_tx("income"))
        self.btn_add_income.hide()

        self.root_layout.addLayout(top_row)

        # Dynamic Date & Live Sync Banner Card
        self.date_banner = QFrame()
        self.date_banner.setObjectName("BannerCard")
        banner_lay = QHBoxLayout(self.date_banner)
        banner_lay.setContentsMargins(18, 12, 18, 12)
        banner_lay.setSpacing(12)

        self.lbl_dynamic_date = QLabel()
        self.lbl_dynamic_date.setObjectName("DynamicDateLabel")
        self.lbl_dynamic_date.setWordWrap(True)
        banner_lay.addWidget(self.lbl_dynamic_date, stretch=1)

        self.lbl_last_sync = QLabel()
        self.lbl_last_sync.setObjectName("PageSubtitle")
        banner_lay.addWidget(self.lbl_last_sync)

        self.btn_quick_refresh = QPushButton()
        self.btn_quick_refresh.setObjectName("PrimaryButton")
        self.btn_quick_refresh.setCursor(Qt.PointingHandCursor)
        self.btn_quick_refresh.clicked.connect(self._handle_quick_refresh)
        self.btn_quick_refresh.hide()

        self.root_layout.addWidget(self.date_banner)

        # 4 KPI Cards Container
        self.kpi_container = QWidget()
        self.kpi_container.setObjectName("TransparentContainer")
        kpi_grid = QGridLayout(self.kpi_container)
        kpi_grid.setContentsMargins(0, 0, 0, 0)
        kpi_grid.setSpacing(14)

        self.card_balance, self.lbl_kpi_balance_title, self.lbl_kpi_balance_val, self.lbl_kpi_balance_sub = (
            self._create_kpi_card("KpiValue")
        )
        self.card_income, self.lbl_kpi_income_title, self.lbl_kpi_income_val, self.lbl_kpi_income_sub = (
            self._create_kpi_card("KpiValueIncome")
        )
        self.card_expense, self.lbl_kpi_expense_title, self.lbl_kpi_expense_val, self.lbl_kpi_expense_sub = (
            self._create_kpi_card("KpiValueExpense")
        )
        self.card_savings, self.lbl_kpi_savings_title, self.lbl_kpi_savings_val, self.lbl_kpi_savings_sub = (
            self._create_kpi_card("KpiValue")
        )

        kpi_grid.addWidget(self.card_balance, 0, 0)
        kpi_grid.addWidget(self.card_income, 0, 1)
        kpi_grid.addWidget(self.card_expense, 0, 2)
        kpi_grid.addWidget(self.card_savings, 0, 3)
        self.root_layout.addWidget(self.kpi_container)

        # Customizable Budget Goal Bar Card (supports assigning any specific goal or All Goals)
        self.budget_card = QFrame()
        self.budget_card.setObjectName("Card")
        budget_layout = QVBoxLayout(self.budget_card)
        budget_layout.setContentsMargins(18, 14, 18, 14)
        budget_layout.setSpacing(10)

        budget_top = QHBoxLayout()
        budget_top.setSpacing(10)
        self.lbl_budget_title = QLabel()
        self.lbl_budget_title.setObjectName("SectionHeader")
        budget_top.addWidget(self.lbl_budget_title)
        budget_top.addStretch()

        self.lbl_assign_goal = QLabel()
        self.lbl_assign_goal.setObjectName("CardTitle")
        budget_top.addWidget(self.lbl_assign_goal)

        self.goal_selector_combo = QComboBox()
        self.goal_selector_combo.setMinimumWidth(230)
        self.goal_selector_combo.currentIndexChanged.connect(self._on_goal_combo_changed)
        self.goal_selector_combo.hide()

        self.btn_add_to_goal = QPushButton()
        self.btn_add_to_goal.setObjectName("IncomeButton")
        self.btn_add_to_goal.setCursor(Qt.PointingHandCursor)
        self.btn_add_to_goal.clicked.connect(self._handle_add_entry_to_assigned_goal)
        self.btn_add_to_goal.hide()

        budget_layout.addLayout(budget_top)

        self.budget_progress = QProgressBar()
        self.budget_progress.setRange(0, 100)
        budget_layout.addWidget(self.budget_progress)

        budget_bottom = QHBoxLayout()
        self.lbl_budget_status = QLabel()
        self.lbl_budget_status.setObjectName("CardTitle")
        self.lbl_budget_status.setWordWrap(True)
        budget_bottom.addWidget(self.lbl_budget_status, stretch=1)

        self.lbl_budget_deadline = QLabel()
        self.lbl_budget_deadline.setObjectName("PageSubtitle")
        budget_bottom.addWidget(self.lbl_budget_deadline)
        budget_layout.addLayout(budget_bottom)

        self.root_layout.addWidget(self.budget_card)

        # Motivation card: only appears once the matching question has an answer,
        # so an un-personalised dashboard looks exactly as it did before.
        self.motivation_card = MotivationCard(
            lang=self.lang,
            theme=self.theme,
            on_see_goals=self.on_open_goals,
        )
        self.root_layout.addWidget(self.motivation_card)

        # Charts Row Container (Donut + Cashflow)
        self.charts_container = QWidget()
        self.charts_container.setObjectName("TransparentContainer")
        charts_row = QHBoxLayout(self.charts_container)
        charts_row.setContentsMargins(0, 0, 0, 0)
        charts_row.setSpacing(14)

        donut_card = QFrame()
        donut_card.setObjectName("Card")
        donut_layout = QVBoxLayout(donut_card)
        donut_layout.setContentsMargins(18, 14, 18, 14)
        self.lbl_donut_title = QLabel()
        self.lbl_donut_title.setObjectName("SectionHeader")
        donut_layout.addWidget(self.lbl_donut_title)
        self.donut_widget = CategoryDonutWidget()
        donut_layout.addWidget(self.donut_widget)
        charts_row.addWidget(donut_card, stretch=3)

        cash_card = QFrame()
        cash_card.setObjectName("Card")
        cash_layout = QVBoxLayout(cash_card)
        cash_layout.setContentsMargins(18, 14, 18, 14)
        self.lbl_cash_title = QLabel()
        self.lbl_cash_title.setObjectName("SectionHeader")
        cash_layout.addWidget(self.lbl_cash_title)
        self.cash_widget = CashflowComparisonWidget()
        cash_layout.addWidget(self.cash_widget)
        charts_row.addWidget(cash_card, stretch=2)

        self.root_layout.addWidget(self.charts_container)

        # Recent Transactions Section
        self.recent_card = QFrame()
        self.recent_card.setObjectName("Card")
        recent_layout = QVBoxLayout(self.recent_card)
        recent_layout.setContentsMargins(18, 14, 18, 14)
        recent_layout.setSpacing(10)

        recent_header = QHBoxLayout()
        self.lbl_recent_title = QLabel()
        self.lbl_recent_title.setObjectName("SectionHeader")
        recent_header.addWidget(self.lbl_recent_title)
        recent_header.addStretch()
        self.btn_view_all = QPushButton()
        self.btn_view_all.setCursor(Qt.PointingHandCursor)
        self.btn_view_all.clicked.connect(self.on_view_all_tx)
        recent_header.addWidget(self.btn_view_all)
        recent_layout.addLayout(recent_header)

        self.recent_table = QTableWidget(0, 6)
        self.recent_table.setAlternatingRowColors(True)
        self.recent_table.setEditTriggers(QTableWidget.NoEditTriggers)
        self.recent_table.setSelectionBehavior(QTableWidget.SelectRows)
        self.recent_table.verticalHeader().setVisible(False)
        self.recent_table.verticalHeader().setDefaultSectionSize(48)
        self.recent_table.horizontalHeader().setSectionResizeMode(QHeaderView.Stretch)
        self.recent_table.setMinimumHeight(280)
        recent_layout.addWidget(self.recent_table)

        self.root_layout.addWidget(self.recent_card, stretch=1)

    def _create_kpi_card(self, val_obj_name: str):
        card = QFrame()
        card.setObjectName("Card")
        lay = QVBoxLayout(card)
        lay.setContentsMargins(16, 14, 16, 14)
        lay.setSpacing(5)
        lbl_t = QLabel()
        lbl_t.setObjectName("CardTitle")
        lbl_v = QLabel()
        lbl_v.setObjectName(val_obj_name)
        lbl_s = QLabel()
        lbl_s.setObjectName("PageSubtitle")
        lbl_s.setWordWrap(True)
        lay.addWidget(lbl_t)
        lay.addWidget(lbl_v)
        lay.addWidget(lbl_s)
        return card, lbl_t, lbl_v, lbl_s

    def _refresh_dynamic_date_label(self) -> None:
        self.lbl_dynamic_date.setText(get_dynamic_today_banner(self.lang, include_time=True))

    def _handle_quick_refresh(self) -> None:
        self._refresh_dynamic_date_label()
        if self.on_update_data:
            self.on_update_data()

    def _on_goal_combo_changed(self) -> None:
        if self._updating_goal_combo:
            return
        gid = self.goal_selector_combo.currentData() or "all"
        if self.on_select_goal:
            self.on_select_goal(gid)

    def _handle_add_entry_to_assigned_goal(self) -> None:
        target_goal = self.selected_goal or (self.goals[0] if self.goals else None)
        if target_goal and self.on_add_goal_entry:
            self.on_add_goal_entry(target_goal)

    def _open_customize_dialog(self) -> None:
        dlg = DashboardCustomizeDialog(
            config=self.dash_config,
            goals=self.goals,
            lang=self.lang,
            parent=self,
        )
        if dlg.exec() == DashboardCustomizeDialog.Accepted and dlg.result_config:
            self.dash_config = dlg.result_config
            if self.on_save_config:
                self.on_save_config(dlg.result_config)

    def _refresh_motivation(self, summary: Dict[str, Any], txs: List[Dict[str, Any]]) -> None:
        """Build and paint the motivation card for the answers in force.

        The card's numbers come from what the dashboard already computed: the
        transaction list for the window, the selected goal, and the summary's
        savings rate. Nothing extra is stored, so a backup restores it.
        """
        # When the dashboard is set to "all goals" there is no single selected
        # goal, so the card uses the combined totals the budget bar already shows -
        # an all-goals dashboard with a 0% card would contradict itself.
        goal = summary.get("selected_goal") or {}
        goal_input = None
        if goal:
            saved = sum(float(e.get("amount_toman", 0)) for e in goal.get("entries", []))
            goal_input = {"title": goal.get("title", ""), "saved": saved, "target": float(goal.get("target_toman", 0))}
        elif float(summary.get("goals_total_target") or 0) > 0:
            goal_input = {
                "title": "",
                "saved": float(summary.get("goals_total_saved") or 0),
                "target": float(summary.get("goals_total_target") or 0),
            }

        # The window's stats need every transaction in it, not just the recent list.
        window_card = motivation_model.build_motivation(
            self.motivation_answers,
            {
                "txCount": summary.get("tx_count", 0),
                "summary": summary,
                "goal": goal_input,
                "txs": self._all_txs if self._all_txs is not None else txs,
            },
        )
        self.motivation_card.refresh(window_card, self.lang, self.theme)

    def set_motivation_answers(self, answers: Dict[str, Any], all_txs: Optional[List[Dict[str, Any]]] = None) -> None:
        """Called by the window: keep the answers and the full ledger for the window maths."""
        self.motivation_answers = dict(answers or {})
        self._all_txs = all_txs

    def refresh_data(
        self,
        summary: Dict[str, Any],
        recent_txs: List[Dict[str, Any]],
        lang: str,
        theme: str,
        dash_config: Optional[Dict[str, Any]] = None,
    ) -> None:
        self.lang = lang
        self.theme = theme
        if dash_config:
            self.dash_config = dict(dash_config)
        self.goals = summary.get("goals", [])
        self.selected_goal = summary.get("selected_goal")
        palette = get_palette(theme)

        self.lbl_title.setText(tr("app_title", lang))
        self.lbl_subtitle.setText(tr("app_subtitle", lang))
        self.btn_customize.setText(tr("dash_customize_btn", lang))
        self.btn_add_expense.setText(tr("btn_add_expense", lang))
        self.btn_add_income.setText(tr("btn_add_income", lang))

        # Dynamic Date Banner
        self._refresh_dynamic_date_label()
        last_upd = summary.get("last_data_update", "")
        self.lbl_last_sync.setText(f"{tr('lbl_last_updated', lang)} {last_upd}" if last_upd else "")
        self.btn_quick_refresh.setText(tr("btn_quick_refresh", lang))

        # Apply section visibility from customization
        self.kpi_container.setVisible(bool(self.dash_config.get("show_kpis", True)))
        self.budget_card.setVisible(bool(self.dash_config.get("show_budget", True)))
        self.charts_container.setVisible(bool(self.dash_config.get("show_charts", True)))
        self.recent_card.setVisible(bool(self.dash_config.get("show_recent", True)))
        self._refresh_motivation(summary, recent_txs)

        # KPIs
        bal = summary["net_balance"]
        inc = summary["total_income"]
        exp = summary["total_expense"]
        sav = summary["savings_rate"]
        cnt = summary["tx_count"]

        self.lbl_kpi_balance_title.setText(tr("kpi_balance", lang))
        self.lbl_kpi_balance_val.setText(format_toman(bal, lang))
        self.lbl_kpi_balance_sub.setText(toman_to_words(bal, lang))

        self.lbl_kpi_income_title.setText(tr("kpi_income", lang))
        self.lbl_kpi_income_val.setText(format_toman(inc, lang))
        self.lbl_kpi_income_sub.setText(toman_to_words(inc, lang))

        self.lbl_kpi_expense_title.setText(tr("kpi_expense", lang))
        self.lbl_kpi_expense_val.setText(format_toman(exp, lang))
        self.lbl_kpi_expense_sub.setText(toman_to_words(exp, lang))

        self.lbl_kpi_savings_title.setText(tr("kpi_savings_rate", lang))
        pct_str = format_number(round(sav, 1), lang, decimals=1) + "%"
        self.lbl_kpi_savings_val.setText(pct_str)
        self.lbl_kpi_savings_sub.setText(f"{tr('kpi_tx_count', lang)}: {format_number(cnt, lang)}")

        # Populate Budget Goal Selector Combo
        self._updating_goal_combo = True
        self.lbl_assign_goal.setText(tr("dash_select_goal_lbl", lang))
        self.goal_selector_combo.clear()
        self.goal_selector_combo.addItem(tr("dash_all_goals_opt", lang), "all")
        for g in self.goals:
            ic = (g.get("icon") or "🎯").strip()
            self.goal_selector_combo.addItem(f"{ic}  {g.get('title', '')}", g["id"])

        active_gid = summary.get("dashboard_goal_id", "all")
        g_idx = self.goal_selector_combo.findData(active_gid)
        if g_idx >= 0:
            self.goal_selector_combo.setCurrentIndex(g_idx)
        self._updating_goal_combo = False

        self.btn_add_to_goal.setText(tr("dash_btn_add_goal_entry", lang))
        self.btn_add_to_goal.hide()

        # Budget bar for either the assigned specific goal OR overall goals
        m_exp = summary["monthly_expense"]
        b_lim = max(summary["budget_limit"], 1.0)
        pct_budget = int(min(round((m_exp / b_lim) * 100), 100))

        if self.selected_goal:
            ic = (self.selected_goal.get("icon") or "🎯").strip()
            self.lbl_budget_title.setText(f"{ic}  {self.selected_goal.get('title', '')}")
            dl = self.selected_goal.get("deadline", "")
            notes = self.selected_goal.get("notes", "")
            meta_parts = []
            if dl:
                meta_parts.append(f"📅 {dl}")
            if notes:
                meta_parts.append(notes)
            self.lbl_budget_deadline.setText("  •  ".join(meta_parts))
        else:
            self.lbl_budget_title.setText(f"🎯  {tr('budget_title', lang)}")
            self.lbl_budget_deadline.setText("")

        rem = b_lim - m_exp
        if rem > 0:
            status_txt = (
                f"{tr('budget_spent', lang)} {format_toman(m_exp, lang)}  |  "
                f"{tr('budget_limit', lang)} {format_toman(b_lim, lang)}  |  "
                f"{tr('budget_remaining', lang)} {format_toman(rem, lang)}"
            )
        else:
            status_txt = (
                f"{tr('budget_spent', lang)} {format_toman(m_exp, lang)}  |  "
                f"{tr('budget_limit', lang)} {format_toman(b_lim, lang)}  |  "
                f"{tr('budget_over', lang)}"
            )
        self.lbl_budget_status.setText(status_txt)
        self.budget_progress.setValue(pct_budget)

        # Charts
        self.lbl_donut_title.setText(tr("chart_category_title", lang))
        self.donut_widget.set_chart_data(summary["by_category"], lang, theme)

        self.lbl_cash_title.setText(tr("chart_cashflow_title", lang))
        self.cash_widget.set_values(inc, exp, lang, theme)

        # Recent Table
        self.lbl_recent_title.setText(tr("recent_transactions", lang))
        self.btn_view_all.setText(tr("view_all", lang))

        headers = [
            tr("col_date", lang),
            tr("col_type", lang),
            tr("col_title", lang),
            tr("col_category", lang),
            tr("col_account", lang),
            tr("col_amount", lang),
        ]
        self.recent_table.setHorizontalHeaderLabels(headers)
        self.recent_table.setRowCount(len(recent_txs))

        for row_idx, tx in enumerate(recent_txs):
            is_inc = tx["tx_type"] == "income"
            is_micro = tx["tx_type"] == "micro"
            date_str = format_date_display(tx.get("iso_date", ""), tx.get("jalali_date", ""), lang)
            if is_inc:
                type_str = f"➕ {tr('type_income', lang)}"
            elif is_micro:
                type_str = f"⚡ {tr('type_micro', lang)}"
            else:
                type_str = f"➖ {tr('type_expense', lang)}"
            cat_str = get_category_label(tx.get("category", ""), lang)
            acc_str = get_account_label(tx.get("account", "main_card"), lang)
            amt_str = ("+ " if is_inc else "- ") + format_toman(tx["amount_toman"], lang)

            cells = [date_str, type_str, tx.get("title", ""), cat_str, acc_str, amt_str]
            for col_idx, text in enumerate(cells):
                item = QTableWidgetItem(text)
                item.setTextAlignment(Qt.AlignCenter)
                if col_idx == 5:
                    amount_color = (
                        palette["income"] if is_inc else palette["warning"] if is_micro else palette["expense"]
                    )
                    item.setForeground(QColor(amount_color))
                self.recent_table.setItem(row_idx, col_idx, item)
