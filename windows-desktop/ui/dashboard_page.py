"""
Dashboard Overview Page for the PySide6 Windows Desktop App.
Features KPI cards, Monthly Budget bar, custom QPainter Donut & Cashflow charts,
and Recent Transactions list.
"""

from typing import Any, Callable, Dict, List

from PySide6.QtCore import QRectF, Qt
from PySide6.QtGui import QColor, QFont, QPainter, QPen
from PySide6.QtWidgets import (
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
from core.jalali import format_date_display, format_number, format_toman, toman_to_words
from core.theme import get_palette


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
            label = f"{meta['icon']} {meta[self.lang]} ({pct_str})"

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
        h = self.height()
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
            painter.drawText(QRectF(20, y, bar_max_w, 22), Qt.AlignVCenter | Qt.AlignLeft, f"{title}:  {format_toman(val, self.lang)}")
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
        parent=None,
    ):
        super().__init__(parent)
        self.on_add_tx = on_add_tx
        self.on_view_all_tx = on_view_all_tx
        self.lang = "fa"
        self.theme = "dark"
        self._build_ui()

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

        self.btn_add_expense = QPushButton()
        self.btn_add_expense.setObjectName("ExpenseButton")
        self.btn_add_expense.setCursor(Qt.PointingHandCursor)
        self.btn_add_expense.clicked.connect(lambda: self.on_add_tx("expense"))
        top_row.addWidget(self.btn_add_expense)

        self.btn_add_income = QPushButton()
        self.btn_add_income.setObjectName("IncomeButton")
        self.btn_add_income.setCursor(Qt.PointingHandCursor)
        self.btn_add_income.clicked.connect(lambda: self.on_add_tx("income"))
        top_row.addWidget(self.btn_add_income)

        self.root_layout.addLayout(top_row)

        # 4 KPI Cards Row
        kpi_grid = QGridLayout()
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
        self.root_layout.addLayout(kpi_grid)

        # Monthly Budget Bar Card
        budget_card = QFrame()
        budget_card.setObjectName("Card")
        budget_layout = QVBoxLayout(budget_card)
        budget_layout.setContentsMargins(18, 14, 18, 14)
        budget_layout.setSpacing(8)

        budget_top = QHBoxLayout()
        self.lbl_budget_title = QLabel()
        self.lbl_budget_title.setObjectName("SectionHeader")
        self.lbl_budget_status = QLabel()
        self.lbl_budget_status.setObjectName("CardTitle")
        budget_top.addWidget(self.lbl_budget_title)
        budget_top.addStretch()
        budget_top.addWidget(self.lbl_budget_status)
        budget_layout.addLayout(budget_top)

        self.budget_progress = QProgressBar()
        self.budget_progress.setRange(0, 100)
        budget_layout.addWidget(self.budget_progress)
        self.root_layout.addWidget(budget_card)

        # Charts Row (Donut + Cashflow)
        charts_row = QHBoxLayout()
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

        self.root_layout.addLayout(charts_row)

        # Recent Transactions Section
        recent_card = QFrame()
        recent_card.setObjectName("Card")
        recent_layout = QVBoxLayout(recent_card)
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

        self.root_layout.addWidget(recent_card, stretch=1)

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

    def refresh_data(
        self,
        summary: Dict[str, Any],
        recent_txs: List[Dict[str, Any]],
        lang: str,
        theme: str,
    ) -> None:
        self.lang = lang
        self.theme = theme
        palette = get_palette(theme)

        self.lbl_title.setText(tr("app_title", lang))
        self.lbl_subtitle.setText(tr("app_subtitle", lang))
        self.btn_add_expense.setText(tr("btn_add_expense", lang))
        self.btn_add_income.setText(tr("btn_add_income", lang))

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

        # Budget bar
        m_exp = summary["monthly_expense"]
        b_lim = max(summary["budget_limit"], 1.0)
        pct_budget = int(min(round((m_exp / b_lim) * 100), 100))
        self.lbl_budget_title.setText(tr("budget_title", lang))
        rem = b_lim - m_exp
        if rem >= 0:
            status_txt = (
                f"{tr('budget_spent', lang)} {format_toman(m_exp, lang)}  |  "
                f"{tr('budget_limit', lang)} {format_toman(b_lim, lang)}  |  "
                f"{tr('budget_remaining', lang)} {format_toman(rem, lang)}"
            )
        else:
            status_txt = (
                f"{tr('budget_spent', lang)} {format_toman(m_exp, lang)}  |  "
                f"{tr('budget_over', lang)} ({format_toman(abs(rem), lang)})"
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
            date_str = format_date_display(tx.get("iso_date", ""), tx.get("jalali_date", ""), lang)
            type_str = f"➕ {tr('type_income', lang)}" if is_inc else f"➖ {tr('type_expense', lang)}"
            cat_str = get_category_label(tx.get("category", ""), lang)
            acc_str = get_account_label(tx.get("account", "main_card"), lang)
            amt_str = ("+ " if is_inc else "- ") + format_toman(tx["amount_toman"], lang)

            cells = [date_str, type_str, tx.get("title", ""), cat_str, acc_str, amt_str]
            for col_idx, text in enumerate(cells):
                item = QTableWidgetItem(text)
                item.setTextAlignment(Qt.AlignCenter)
                if col_idx == 5:
                    item.setForeground(QColor(palette["income"] if is_inc else palette["expense"]))
                self.recent_table.setItem(row_idx, col_idx, item)
