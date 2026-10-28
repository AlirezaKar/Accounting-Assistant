"""
Full Transactions Manager Page (Purchases & Incomes) for the PySide6 Windows Desktop App.
Features spacious rows, compact icon-only (✏️ / 🗑️) action buttons, and Click-on-Title
to open a full details popup dialog.
"""

from typing import Any, Callable, Dict, List

from PySide6.QtCore import Qt
from PySide6.QtGui import QColor, QFont
from PySide6.QtWidgets import (
    QComboBox,
    QDialog,
    QFormLayout,
    QFrame,
    QHBoxLayout,
    QHeaderView,
    QLabel,
    QLineEdit,
    QPushButton,
    QTableWidget,
    QTableWidgetItem,
    QVBoxLayout,
    QWidget,
)

from core.i18n import (
    ACCOUNTS,
    CATEGORIES,
    format_with_optional_icon,
    get_account_label,
    get_category_label,
    get_necessity_label,
    tr,
)
from core.jalali import format_date_display, format_toman, toman_to_words
from core.theme import get_palette
from ui.form_helpers import enable_clear_buttons

class TransactionDetailDialog(QDialog):
    """Popup dialog showing complete details of a transaction when its Title is clicked."""

    def __init__(
        self,
        tx: Dict[str, Any],
        lang: str,
        on_edit: Callable[[str], None],
        on_delete: Callable[[str], None],
        parent=None,
    ):
        super().__init__(parent)
        self.tx = tx
        self.lang = lang
        self.on_edit = on_edit
        self.on_delete = on_delete
        self.setWindowTitle(tr("tx_detail_dialog_title", lang))
        self.setMinimumWidth(480)
        self.setLayoutDirection(Qt.RightToLeft if lang == "fa" else Qt.LeftToRight)
        self._build_ui()

    def _build_ui(self) -> None:
        root = QVBoxLayout(self)
        root.setContentsMargins(24, 22, 24, 22)
        root.setSpacing(14)

        is_inc = self.tx.get("tx_type") == "income"
        is_micro = self.tx.get("tx_type") == "micro"
        header = QLabel(f"🔍  {self.tx.get('title', '')}")
        header.setObjectName("PageTitle")
        header.setWordWrap(True)
        root.addWidget(header)

        amt_lbl = QLabel(
            ("+ " if is_inc else "- ") + format_toman(self.tx.get("amount_toman", 0), self.lang)
        )
        amt_lbl.setObjectName(
            "KpiValueIncome" if is_inc else "KpiValueMicro" if is_micro else "KpiValueExpense"
        )
        root.addWidget(amt_lbl)

        words_lbl = QLabel(f"💬  {toman_to_words(self.tx.get('amount_toman', 0), self.lang)}")
        words_lbl.setObjectName("WordsPreview")
        words_lbl.setWordWrap(True)
        root.addWidget(words_lbl)

        card = QFrame()
        card.setObjectName("Card")
        form = QFormLayout(card)
        form.setContentsMargins(18, 16, 18, 16)
        form.setSpacing(10)

        if is_inc:
            type_str = f"➕ {tr('type_income', self.lang)}"
        elif is_micro:
            type_str = f"⚡ {tr('type_micro', self.lang)}"
        else:
            type_str = f"➖ {tr('type_expense', self.lang)}"
        form.addRow(tr("lbl_type", self.lang), QLabel(type_str))
        form.addRow(
            tr("lbl_category", self.lang),
            QLabel(get_category_label(self.tx.get("category", ""), self.lang)),
        )
        form.addRow(
            tr("lbl_account", self.lang),
            QLabel(get_account_label(self.tx.get("account", "main_card"), self.lang)),
        )
        form.addRow(
            tr("lbl_merchant", self.lang),
            QLabel(self.tx.get("merchant") or "—"),
        )
        form.addRow(
            tr("lbl_necessity", self.lang),
            QLabel(get_necessity_label(self.tx.get("necessity", "essential"), self.lang)),
        )
        form.addRow(
            tr("lbl_date", self.lang),
            QLabel(f"{self.tx.get('jalali_date', '')}  ({self.tx.get('iso_date', '')})"),
        )
        form.addRow(
            tr("lbl_tags", self.lang),
            QLabel(self.tx.get("tags") or "—"),
        )

        notes_lbl = QLabel(self.tx.get("notes") or "—")
        notes_lbl.setWordWrap(True)
        form.addRow(tr("lbl_notes", self.lang), notes_lbl)

        root.addWidget(card)

        btn_row = QHBoxLayout()
        btn_edit = QPushButton(f"✏️  {tr('btn_edit', self.lang)}")
        btn_edit.setCursor(Qt.PointingHandCursor)
        btn_edit.clicked.connect(self._handle_edit)
        btn_row.addWidget(btn_edit)

        btn_del = QPushButton(f"🗑️  {tr('btn_delete', self.lang)}")
        btn_del.setObjectName("DangerButton")
        btn_del.setCursor(Qt.PointingHandCursor)
        btn_del.clicked.connect(self._handle_delete)
        btn_row.addWidget(btn_del)

        btn_row.addStretch()
        btn_close = QPushButton(tr("btn_cancel", self.lang))
        btn_close.setCursor(Qt.PointingHandCursor)
        btn_close.clicked.connect(self.accept)
        btn_row.addWidget(btn_close)

        root.addLayout(btn_row)

    def _handle_edit(self) -> None:
        self.accept()
        self.on_edit(self.tx["id"])

    def _handle_delete(self) -> None:
        self.accept()
        self.on_delete(self.tx["id"])


class TransactionsPage(QWidget):
    def __init__(
        self,
        on_add_tx: Callable[[str], None],
        on_edit_tx: Callable[[str], None],
        on_delete_tx: Callable[[str], None],
        on_filter_changed: Callable[[], None],
        on_export_csv: Callable[[], None],
        parent=None,
    ):
        super().__init__(parent)
        self.setObjectName("PageContainer")
        self.setAttribute(Qt.WA_StyledBackground, True)
        self.on_add_tx = on_add_tx
        self.on_edit_tx = on_edit_tx
        self.on_delete_tx = on_delete_tx
        self.on_filter_changed = on_filter_changed
        self.on_export_csv = on_export_csv
        self.current_transactions: List[Dict[str, Any]] = []
        self.lang = "fa"
        self.theme = "dark"
        self._updating_filters = False
        self._build_ui()
        enable_clear_buttons(self)

    def _build_ui(self) -> None:
        root = QVBoxLayout(self)
        root.setContentsMargins(24, 20, 24, 24)
        root.setSpacing(16)

        # Header Row
        top_row = QHBoxLayout()
        self.lbl_title = QLabel()
        self.lbl_title.setObjectName("PageTitle")
        top_row.addWidget(self.lbl_title)
        top_row.addStretch()

        self.btn_export_csv = QPushButton()
        self.btn_export_csv.setCursor(Qt.PointingHandCursor)
        self.btn_export_csv.clicked.connect(self.on_export_csv)
        top_row.addWidget(self.btn_export_csv)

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

        root.addLayout(top_row)

        # Filter Bar Card
        filter_card = QFrame()
        filter_card.setObjectName("Card")
        filter_vbox = QVBoxLayout(filter_card)
        filter_vbox.setContentsMargins(16, 14, 16, 14)
        filter_vbox.setSpacing(10)

        filter_row = QHBoxLayout()
        filter_row.setSpacing(10)

        self.search_input = QLineEdit()
        self.search_input.textChanged.connect(self._emit_filter)
        filter_row.addWidget(self.search_input, stretch=2)

        self.type_combo = QComboBox()
        self.type_combo.currentIndexChanged.connect(self._emit_filter)
        filter_row.addWidget(self.type_combo, stretch=1)

        self.cat_combo = QComboBox()
        self.cat_combo.currentIndexChanged.connect(self._emit_filter)
        filter_row.addWidget(self.cat_combo, stretch=1)

        self.acc_combo = QComboBox()
        self.acc_combo.currentIndexChanged.connect(self._emit_filter)
        filter_row.addWidget(self.acc_combo, stretch=1)

        filter_vbox.addLayout(filter_row)

        self.lbl_click_hint = QLabel()
        self.lbl_click_hint.setObjectName("WordsPreview")
        self.lbl_click_hint.setWordWrap(True)
        filter_vbox.addWidget(self.lbl_click_hint)

        root.addWidget(filter_card)

        # Spacious 7-Column Transactions Table (with compact icon buttons & clickable title)
        self.table = QTableWidget(0, 7)
        self.table.setAlternatingRowColors(True)
        self.table.setEditTriggers(QTableWidget.NoEditTriggers)
        self.table.setSelectionBehavior(QTableWidget.SelectRows)
        self.table.verticalHeader().setVisible(False)
        self.table.verticalHeader().setDefaultSectionSize(52)
        self.table.setMinimumHeight(460)

        header = self.table.horizontalHeader()
        header.setSectionResizeMode(0, QHeaderView.ResizeToContents)
        header.setSectionResizeMode(1, QHeaderView.ResizeToContents)
        header.setSectionResizeMode(2, QHeaderView.Stretch)
        header.setSectionResizeMode(3, QHeaderView.ResizeToContents)
        header.setSectionResizeMode(4, QHeaderView.ResizeToContents)
        header.setSectionResizeMode(5, QHeaderView.ResizeToContents)
        header.setSectionResizeMode(6, QHeaderView.Fixed)
        self.table.setColumnWidth(6, 92)

        self.table.cellClicked.connect(self._on_cell_clicked)
        root.addWidget(self.table, stretch=1)

    def _emit_filter(self) -> None:
        if not self._updating_filters:
            self.on_filter_changed()

    def get_current_filters(self) -> Dict[str, Any]:
        return {
            "tx_type": self.type_combo.currentData(),
            "category": self.cat_combo.currentData(),
            "account": self.acc_combo.currentData(),
            "search": self.search_input.text().strip(),
        }

    def rebuild_filter_labels(self, lang: str) -> None:
        self._updating_filters = True
        self.lang = lang

        cur_type = self.type_combo.currentData()
        cur_cat = self.cat_combo.currentData()
        cur_acc = self.acc_combo.currentData()

        self.lbl_title.setText(tr("nav_transactions", lang))
        self.btn_export_csv.setText(f"📥 {tr('btn_export_csv', lang)}")
        self.btn_add_expense.setText(tr("btn_add_expense", lang))
        self.btn_add_income.setText(tr("btn_add_income", lang))
        self.search_input.setPlaceholderText(tr("search_placeholder", lang))
        self.lbl_click_hint.setText(tr("click_title_hint", lang))

        self.type_combo.clear()
        self.type_combo.addItem(tr("filter_all_types", lang), "all")
        self.type_combo.addItem(f"➖ {tr('type_expense', lang)}", "expense")
        self.type_combo.addItem(f"➕ {tr('type_income', lang)}", "income")
        self.type_combo.addItem(f"⚡ {tr('filter_micro', lang)}", "micro")
        t_idx = self.type_combo.findData(cur_type)
        if t_idx >= 0:
            self.type_combo.setCurrentIndex(t_idx)

        self.cat_combo.clear()
        self.cat_combo.addItem(tr("filter_all_categories", lang), "all")
        for c in CATEGORIES:
            lbl = format_with_optional_icon(c.get("icon", ""), c.get(lang) or c.get("fa", c["id"]))
            self.cat_combo.addItem(lbl, c["id"])
        c_idx = self.cat_combo.findData(cur_cat)
        if c_idx >= 0:
            self.cat_combo.setCurrentIndex(c_idx)

        self.acc_combo.clear()
        self.acc_combo.addItem(tr("filter_all_accounts", lang), "all")
        for a in ACCOUNTS:
            lbl = format_with_optional_icon(a.get("icon", ""), a.get(lang) or a.get("fa", a["id"]))
            self.acc_combo.addItem(lbl, a["id"])
        a_idx = self.acc_combo.findData(cur_acc)
        if a_idx >= 0:
            self.acc_combo.setCurrentIndex(a_idx)

        self._updating_filters = False

    def populate_table(self, transactions: List[Dict[str, Any]], lang: str, theme: str) -> None:
        self.current_transactions = transactions
        self.lang = lang
        self.theme = theme
        palette = get_palette(theme)

        headers = [
            tr("col_date", lang),
            tr("col_type", lang),
            tr("col_title", lang),
            tr("col_category", lang),
            tr("col_account", lang),
            tr("col_amount", lang),
            tr("col_actions", lang),
        ]
        self.table.setHorizontalHeaderLabels(headers)
        self.table.setRowCount(len(transactions))

        for row_idx, tx in enumerate(transactions):
            tx_id = tx["id"]
            is_inc = tx["tx_type"] == "income"
            is_micro = tx["tx_type"] == "micro"
            date_str = format_date_display(tx.get("iso_date", ""), tx.get("jalali_date", ""), lang)
            if is_inc:
                type_str = f"➕ {tr('type_income', lang)}"
            elif is_micro:
                type_str = f"⚡ {tr('type_micro', lang)}"
            else:
                type_str = f"➖ {tr('type_expense', lang)}"

            title_text = f"🔍  {tx.get('title', '')}"
            cat_str = get_category_label(tx.get("category", ""), lang)
            acc_str = get_account_label(tx.get("account", "main_card"), lang)
            amt_str = ("+ " if is_inc else "- ") + format_toman(tx["amount_toman"], lang)

            tooltip = (
                f"{tx.get('title', '')}\n"
                f"{toman_to_words(tx['amount_toman'], lang)}\n"
                f"{tx.get('merchant', '')} | {tx.get('notes', '')}"
            ).strip()

            cells = [date_str, type_str, title_text, cat_str, acc_str, amt_str]
            for col_idx, text in enumerate(cells):
                item = QTableWidgetItem(f"  {text}  ")
                item.setToolTip(tooltip)
                item.setTextAlignment(Qt.AlignCenter)
                if col_idx == 2:
                    f = item.font()
                    f.setBold(True)
                    item.setFont(f)
                    item.setForeground(QColor(palette["accent"]))
                elif col_idx == 5:
                    f = item.font()
                    f.setBold(True)
                    item.setFont(f)
                    amount_color = (
                        palette["income"] if is_inc else palette["warning"] if is_micro else palette["expense"]
                    )
                    item.setForeground(QColor(amount_color))
                self.table.setItem(row_idx, col_idx, item)

            # Compact Icon-Only Edit & Delete Buttons
            action_widget = QWidget()
            action_widget.setObjectName("TransparentContainer")
            action_layout = QHBoxLayout(action_widget)
            action_layout.setContentsMargins(4, 4, 4, 4)
            action_layout.setSpacing(6)
            action_layout.setAlignment(Qt.AlignCenter)

            btn_edit = QPushButton("✏️")
            btn_edit.setObjectName("IconActionButton")
            btn_edit.setToolTip(tr("btn_edit", lang))
            btn_edit.setCursor(Qt.PointingHandCursor)
            btn_edit.clicked.connect(lambda _=False, tid=tx_id: self.on_edit_tx(tid))

            btn_del = QPushButton("🗑️")
            btn_del.setObjectName("IconDangerButton")
            btn_del.setToolTip(tr("btn_delete", lang))
            btn_del.setCursor(Qt.PointingHandCursor)
            btn_del.clicked.connect(lambda _=False, tid=tx_id: self.on_delete_tx(tid))

            action_layout.addWidget(btn_edit)
            action_layout.addWidget(btn_del)
            self.table.setCellWidget(row_idx, 6, action_widget)

    def _on_cell_clicked(self, row: int, col: int) -> None:
        if 0 <= row < len(self.current_transactions) and col != 6:
            tx = self.current_transactions[row]
            dlg = TransactionDetailDialog(
                tx=tx,
                lang=self.lang,
                on_edit=self.on_edit_tx,
                on_delete=self.on_delete_tx,
                parent=self,
            )
            dlg.exec()
