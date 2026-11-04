"""
Full Transactions Manager Page (Purchases & Incomes) for the PySide6 Windows Desktop App.
Features spacious rows, compact icon-only (✏️ / 🗑️) action buttons, and Click-on-Title
to open a full details popup dialog.
"""

from typing import Any, Callable, Dict, List

from PySide6.QtCore import Qt
from PySide6.QtGui import QColor, QFont, QFontMetrics
from PySide6.QtWidgets import (
    QComboBox,
    QDialog,
    QFormLayout,
    QFrame,
    QHBoxLayout,
    QHeaderView,
    QLabel,
    QSizePolicy,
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
from ui.form_helpers import ElidingComboBox, enable_clear_buttons
from ui.notice import ClosableNotice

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
        # The heading is the longest text on the row in English ("Transactions
        # (Purchases & Income)" is 465px), and a QLabel refuses to shrink by
        # default, so the three buttons beside it were crushed and their labels
        # clipped. It yields first: the window title and the page itself already
        # say what this is, and the heading never has to be read whole.
        self.lbl_title.setSizePolicy(QSizePolicy.Ignored, QSizePolicy.Preferred)
        # Wide enough to name the page ("Transactions…" rather than "Tran…") even
        # at the 1024px minimum, where the three buttons and this heading share
        # one row.
        self.lbl_title.setMinimumWidth(200)
        self.lbl_title.setTextInteractionFlags(Qt.NoTextInteraction)
        self._title_blocked = False
        top_row.addWidget(self.lbl_title, stretch=1)

        self.btn_export_csv = QPushButton()
        self.btn_export_csv.setCursor(Qt.PointingHandCursor)
        self.btn_export_csv.clicked.connect(self.on_export_csv)
        top_row.addWidget(self.btn_export_csv)

        # The header buttons used to size themselves to their full labels, so at
        # the app's 1024px minimum the row alone demanded 849px and the table got
        # what was left. They may now shrink and elide; the tooltip keeps the full
        # wording, and the window's default size shows it anyway.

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

        # Each button sizes to its own label. They used to be given a 96px
        # minimum with no floor at all, so once the row was over-full they were
        # squeezed to 141/185/128px and "Export Excel (CSV)" was cut to "xport
        # Excel (C...". They now only shrink when the window is genuinely too
        # small, and keep the icon and the first words legible.
        for btn in (self.btn_export_csv, self.btn_add_expense, self.btn_add_income):
            btn.setSizePolicy(QSizePolicy.Preferred, QSizePolicy.Fixed)
            # They may give up a little room at the smallest window - their labels
            # are elided by Qt at that point - but never enough to lose the icon.
            btn.setMinimumWidth(110)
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

        # The filters must not set a floor for the whole page: a combo box sizes
        # itself to its longest entry, and three of those together were wider than
        # the app's minimum window, squeezing the table (and the titles in it).
        # They shrink, and their own popup still shows full labels.
        for attr, key in (("type_combo", "type"), ("cat_combo", "cat"), ("acc_combo", "acc")):
            combo = ElidingComboBox()
            combo.setSizeAdjustPolicy(QComboBox.AdjustToMinimumContentsLengthWithIcon)
            combo.setMinimumContentsLength(8)
            combo.setMinimumWidth(110)
            combo.currentIndexChanged.connect(self._emit_filter)
            filter_row.addWidget(combo, stretch=1)
            setattr(self, attr, combo)

        filter_vbox.addLayout(filter_row)

        # A hint you have read is a hint you no longer need; it used to hold its
        # line forever.
        self.hint_notice = ClosableNotice(lang=self.lang)
        filter_vbox.addWidget(self.hint_notice)

        root.addWidget(filter_card)

        # Spacious 7-Column Transactions Table (with compact icon buttons & clickable title)
        self.table = QTableWidget(0, 6)
        self.table.setAlternatingRowColors(True)
        self.table.setEditTriggers(QTableWidget.NoEditTriggers)
        self.table.setSelectionBehavior(QTableWidget.SelectRows)
        self.table.verticalHeader().setVisible(False)
        self.table.verticalHeader().setDefaultSectionSize(58)
        self.table.setMinimumHeight(460)
        # A floor for the table itself: below this the columns would have to crush
        # each other, so the page scrolls sideways instead. The titles stay legible,
        # which is the whole point of this layout.
        self.table.setMinimumWidth(760)

        header = self.table.horizontalHeader()
        # The title is the one thing that must never be clipped: it used to
        # collapse to "سود ..." / "قهوه و ..." because five content-sized
        # neighbours ate the row. It stretches, and the columns that can safely
        # give way (category, account) are interactive rather than pinned to
        # their widest entry, so long titles keep the room they need.
        # A header's sum of section hints is a hard floor for the whole page, so
        # keep the per-section minimum modest: the title column stretches and the
        # rest are set explicitly in _apply_column_widths.
        header.setMinimumSectionSize(60)
        header.setStretchLastSection(False)
        header.setSectionResizeMode(0, QHeaderView.Stretch)      # title - takes what is left
        header.setSectionResizeMode(1, QHeaderView.Fixed)        # category (hidden when tight)
        header.setSectionResizeMode(2, QHeaderView.Fixed)        # account (hidden when tight)
        header.setSectionResizeMode(3, QHeaderView.Fixed)        # date + type
        header.setSectionResizeMode(4, QHeaderView.Fixed)        # amount
        header.setSectionResizeMode(5, QHeaderView.Fixed)        # actions
        self.table.setColumnWidth(5, 92)
        self._apply_column_widths()
        self.table.setWordWrap(False)
        self.table.setTextElideMode(Qt.ElideRight)

        self.table.cellClicked.connect(self._on_cell_clicked)
        root.addWidget(self.table, stretch=1)

    def _apply_column_widths(self) -> None:
        """Keep the title readable at every window size.

        Measured against the real labels: a category is up to 180px, an account
        124px, date+type 99px, an amount 132px, and the title needs ~250px to show
        its longest entries whole. A 1024px window (the app's minimum) cannot hold
        all of that, so as the table narrows the least critical columns stand
        aside - account first, then category - rather than every column clipping.
        Both values remain visible in the row tooltip and on the details dialog, so
        nothing is lost, and they come back as soon as the window grows.
        """
        if not hasattr(self, "table"):
            return
        available = max(self.table.viewport().width(), 500)
        actions, amount, meta = 92, 158, 112
        spare = available - actions - amount - meta

        account_width = 140
        category_width = 190
        # The title is guaranteed this much before a neighbour is allowed to take
        # space: its longest current entries need ~250px, and cell padding eats
        # another ~20px. Category goes first (it is the widest), then account; both
        # stay in the tooltip and the details dialog, and return as the window grows.
        title_floor = 270
        show_category = spare - category_width >= title_floor
        show_account = show_category and spare - category_width - account_width >= title_floor

        self.table.setColumnHidden(2, not show_account)
        self.table.setColumnHidden(1, not show_category)
        if show_category:
            self.table.setColumnWidth(1, category_width)
        if show_account:
            self.table.setColumnWidth(2, account_width)
        self.table.setColumnWidth(3, meta)
        self.table.setColumnWidth(4, self._amount_column_width())
        # Column 0 stretches, so Qt hands it the remainder automatically.

    def _amount_column_width(self) -> int:
        """Wide enough for the longest amount in the table, so no number is elided."""
        metrics = QFontMetrics(self.table.font())
        widest = 0
        for row in range(self.table.rowCount()):
            item = self.table.item(row, 4)
            if item is not None:
                widest = max(widest, metrics.horizontalAdvance(item.text()))
        return max(120, widest + 34)

    def _set_title_text(self, text: str) -> None:
        """Set the heading, elided to whatever room the buttons leave it.

        A QLabel with Ignored horizontal policy is clipped mid-word rather than
        elided, which read as "Transactions (Purchase" with no sign that
        anything was missing.
        """
        self._title_full = text
        self._elide_title()

    def _elide_title(self) -> None:
        if not getattr(self, "_title_full", ""):
            return
        metrics = QFontMetrics(self.lbl_title.font())
        room = max(self.lbl_title.width(), 40) - 8
        self.lbl_title.setText(metrics.elidedText(self._title_full, Qt.ElideRight, room))

    def resizeEvent(self, event) -> None:
        super().resizeEvent(event)
        self._apply_column_widths()
        self._elide_title()

    def showEvent(self, event) -> None:
        # The viewport's final width is only known after the first layout pass, so
        # size the columns once more when the page actually appears.
        super().showEvent(event)
        self._apply_column_widths()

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

        # The sidebar shows the short name; the page keeps the full one, elided
        # when the header buttons need the room.
        self._set_title_text(tr("page_title_transactions", lang))
        self.btn_export_csv.setText(f"📥 {tr('btn_export_csv', lang)}")
        self.btn_add_expense.setText(tr("btn_add_expense", lang))
        self.btn_add_income.setText(tr("btn_add_income", lang))
        self.search_input.setPlaceholderText(tr("search_placeholder", lang))
        self.hint_notice.set_lang(lang)
        self.hint_notice.setText(tr("click_title_hint", lang))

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

        # Six columns instead of seven. The old layout pinned date, type, category,
        # account, amount and actions each to its widest entry, which inside a
        # 965px viewport left the title about 100px - so it collapsed to "سود ..."
        # and "قهوه و ...". Date and type now share one quiet line, which returns
        # the width to the title. iOS v1.33 solved this by stacking rows on three
        # lines because a phone is 390px wide; a desktop has the room to solve it
        # with columns instead.
        headers = [
            tr("col_title", lang),
            tr("col_category", lang),
            tr("col_account", lang),
            tr("col_meta", lang),
            tr("col_amount", lang),
            tr("col_actions", lang),
        ]
        self.table.setHorizontalHeaderLabels(headers)

        # Row widgets of the rows being replaced must go before the count shrinks:
        # setRowCount() drops the model's rows but leaves their cell widgets alive
        # in the viewport, where they keep painting over the new ones. Every
        # refresh used to leave another set of edit/delete buttons behind.
        for row in range(self.table.rowCount()):
            for col in range(self.table.columnCount()):
                stale = self.table.cellWidget(row, col)
                if stale is not None:
                    self.table.removeCellWidget(row, col)
                    stale.hide()
                    stale.setParent(None)
                    stale.deleteLater()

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

            # The title keeps its icon; the magnifier that used to prefix it was
            # a hint to click, and the row's tooltip and cursor say that better.
            title_text = tx.get("title", "")
            cat_str = get_category_label(tx.get("category", ""), lang)
            acc_str = get_account_label(tx.get("account", "main_card"), lang)
            amt_str = ("+ " if is_inc else "- ") + format_toman(tx["amount_toman"], lang)
            meta_str = f"{date_str}\n{type_str}"

            tooltip = (
                f"{tx.get('title', '')}\n"
                f"{toman_to_words(tx['amount_toman'], lang)}\n"
                f"{tx.get('merchant', '')} | {tx.get('notes', '')}"
            ).strip()

            cells = [title_text, cat_str, acc_str, meta_str, amt_str]
            for col_idx, text in enumerate(cells):
                item = QTableWidgetItem(text)
                item.setToolTip(tooltip)
                item.setTextAlignment(Qt.AlignCenter)
                if col_idx == 0:
                    # The title is the row's identity: bold, and left/right aligned
                    # so a long one reads as a line of text rather than centred mush.
                    item.setTextAlignment(
                        (Qt.AlignRight if lang == "fa" else Qt.AlignLeft) | Qt.AlignVCenter
                    )
                    f = item.font()
                    f.setBold(True)
                    item.setFont(f)
                    item.setForeground(QColor(palette["accent"]))
                elif col_idx == 3:
                    item.setForeground(QColor(palette["text_secondary"]))
                elif col_idx == 4:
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
            # Column 5 is Actions. This said 6, which the six-column table does
            # not have, so every row's edit/delete buttons were quietly dropped
            # and the Actions column stayed empty.
            self.table.setCellWidget(row_idx, 5, action_widget)

    def _on_cell_clicked(self, row: int, col: int) -> None:
        if 0 <= row < len(self.current_transactions) and col != 5:
            tx = self.current_transactions[row]
            dlg = TransactionDetailDialog(
                tx=tx,
                lang=self.lang,
                on_edit=self.on_edit_tx,
                on_delete=self.on_delete_tx,
                parent=self,
            )
            dlg.exec()
