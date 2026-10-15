"""
Modal Dialog for Adding or Editing a Transaction (Purchase/Expense or Income)
with live Toman-to-Words (حروفی) preview and quick multiplier buttons.
"""

from typing import Any, Dict, Optional

from PySide6.QtCore import Qt
from PySide6.QtWidgets import (
    QComboBox,
    QDialog,
    QFormLayout,
    QHBoxLayout,
    QLabel,
    QLineEdit,
    QMessageBox,
    QPushButton,
    QTextEdit,
    QVBoxLayout,
)

from core.i18n import ACCOUNTS, CATEGORIES, NECESSITY_LEVELS, tr
from core.jalali import today_jalali_str, to_english_digits, toman_to_words


class TransactionDialog(QDialog):
    def __init__(
        self,
        parent=None,
        lang: str = "fa",
        default_type: str = "expense",
        tx_data: Optional[Dict[str, Any]] = None,
        prefill_amount: Optional[float] = None,
        prefill_notes: str = "",
    ):
        super().__init__(parent)
        self.lang = lang
        self.tx_data = tx_data
        self.default_type = tx_data.get("tx_type", default_type) if tx_data else default_type
        self.prefill_amount = prefill_amount
        self.prefill_notes = prefill_notes
        self.result_data: Optional[Dict[str, Any]] = None

        self.setWindowTitle(tr("dlg_edit_title" if tx_data else "dlg_add_title", self.lang))
        self.setMinimumWidth(520)
        self.setLayoutDirection(Qt.RightToLeft if self.lang == "fa" else Qt.LeftToRight)
        self._build_ui()
        if tx_data:
            self._populate_existing(tx_data)
        elif prefill_amount is not None:
            self.amount_input.setText(str(int(round(prefill_amount))))
            if prefill_notes:
                self.notes_input.setPlainText(prefill_notes)

    def _build_ui(self) -> None:
        root = QVBoxLayout(self)
        root.setContentsMargins(24, 22, 24, 22)
        root.setSpacing(14)

        header = QLabel(tr("dlg_edit_title" if self.tx_data else "dlg_add_title", self.lang))
        header.setObjectName("SectionHeader")
        root.addWidget(header)

        form = QFormLayout()
        form.setSpacing(11)
        form.setLabelAlignment(Qt.AlignRight if self.lang == "fa" else Qt.AlignLeft)

        # 1. Type selector
        self.type_combo = QComboBox()
        self.type_combo.addItem(f"➖  {tr('type_expense', self.lang)}", "expense")
        self.type_combo.addItem(f"➕  {tr('type_income', self.lang)}", "income")
        idx = 0 if self.default_type == "expense" else 1
        self.type_combo.setCurrentIndex(idx)
        self.type_combo.currentIndexChanged.connect(self._on_type_changed)
        form.addRow(tr("lbl_type", self.lang), self.type_combo)

        # 2. Title
        self.title_input = QLineEdit()
        self.title_input.setPlaceholderText(tr("ph_title", self.lang))
        form.addRow(tr("lbl_title", self.lang), self.title_input)

        # 3. Amount in Toman + Quick Multipliers + Live Word Preview
        amount_box = QVBoxLayout()
        amount_box.setSpacing(6)

        amount_row = QHBoxLayout()
        self.amount_input = QLineEdit()
        self.amount_input.setPlaceholderText(tr("ph_amount", self.lang))
        self.amount_input.textChanged.connect(self._on_amount_changed)
        amount_row.addWidget(self.amount_input, stretch=1)

        btn_k = QPushButton(tr("mul_thousand", self.lang))
        btn_k.setCursor(Qt.PointingHandCursor)
        btn_k.clicked.connect(lambda: self._multiply_amount(1000))
        amount_row.addWidget(btn_k)

        btn_m = QPushButton(tr("mul_million", self.lang))
        btn_m.setCursor(Qt.PointingHandCursor)
        btn_m.clicked.connect(lambda: self._multiply_amount(1000000))
        amount_row.addWidget(btn_m)

        amount_box.addLayout(amount_row)

        self.words_label = QLabel("")
        self.words_label.setObjectName("WordsPreview")
        self.words_label.setWordWrap(True)
        amount_box.addWidget(self.words_label)

        form.addRow(tr("lbl_amount", self.lang), amount_box)

        # 4. Category
        self.category_combo = QComboBox()
        self._populate_categories(self.default_type)
        form.addRow(tr("lbl_category", self.lang), self.category_combo)

        # 5. Account / Card
        self.account_combo = QComboBox()
        for acc in ACCOUNTS:
            self.account_combo.addItem(f"{acc['icon']}  {acc[self.lang]}", acc["id"])
        form.addRow(tr("lbl_account", self.lang), self.account_combo)

        # 6. Merchant / Payee
        self.merchant_input = QLineEdit()
        self.merchant_input.setPlaceholderText(tr("ph_merchant", self.lang))
        form.addRow(tr("lbl_merchant", self.lang), self.merchant_input)

        # 7. Date (Jalali or Gregorian) + Today button
        date_row = QHBoxLayout()
        self.date_input = QLineEdit(today_jalali_str())
        date_row.addWidget(self.date_input, stretch=1)
        btn_today = QPushButton(tr("btn_today", self.lang))
        btn_today.setCursor(Qt.PointingHandCursor)
        btn_today.clicked.connect(lambda: self.date_input.setText(today_jalali_str()))
        date_row.addWidget(btn_today)
        form.addRow(tr("lbl_date", self.lang), date_row)

        # 8. Necessity / Priority
        self.necessity_combo = QComboBox()
        for nec in NECESSITY_LEVELS:
            self.necessity_combo.addItem(nec[self.lang], nec["id"])
        form.addRow(tr("lbl_necessity", self.lang), self.necessity_combo)

        # 9. Tags
        self.tags_input = QLineEdit()
        self.tags_input.setPlaceholderText(tr("ph_tags", self.lang))
        form.addRow(tr("lbl_tags", self.lang), self.tags_input)

        # 10. Notes / Description
        self.notes_input = QTextEdit()
        self.notes_input.setPlaceholderText(tr("ph_notes", self.lang))
        self.notes_input.setMaximumHeight(78)
        form.addRow(tr("lbl_notes", self.lang), self.notes_input)

        root.addLayout(form)

        # Action Buttons
        btn_row = QHBoxLayout()
        btn_row.addStretch()

        btn_cancel = QPushButton(tr("btn_cancel", self.lang))
        btn_cancel.setCursor(Qt.PointingHandCursor)
        btn_cancel.clicked.connect(self.reject)
        btn_row.addWidget(btn_cancel)

        btn_save = QPushButton(tr("btn_save", self.lang))
        btn_save.setObjectName("PrimaryButton")
        btn_save.setCursor(Qt.PointingHandCursor)
        btn_save.clicked.connect(self._on_save)
        btn_row.addWidget(btn_save)

        root.addLayout(btn_row)

    def _populate_categories(self, tx_type: str) -> None:
        self.category_combo.clear()
        for cat in CATEGORIES:
            if cat["type"] == tx_type:
                self.category_combo.addItem(f"{cat['icon']}  {cat[self.lang]}", cat["id"])

    def _on_type_changed(self) -> None:
        tx_type = self.type_combo.currentData()
        self._populate_categories(tx_type)

    def _parse_raw_amount(self) -> float:
        raw = to_english_digits(self.amount_input.text()).replace(",", "").replace(" ", "").strip()
        if not raw:
            return 0.0
        try:
            return float(raw)
        except ValueError:
            return 0.0

    def _multiply_amount(self, factor: int) -> None:
        val = self._parse_raw_amount()
        if val <= 0:
            val = 1.0
        new_val = int(round(val * factor))
        self.amount_input.setText(f"{new_val:,}")

    def _on_amount_changed(self) -> None:
        val = self._parse_raw_amount()
        if val > 0:
            self.words_label.setText(toman_to_words(val, self.lang))
        else:
            self.words_label.setText("")

    def _populate_existing(self, data: Dict[str, Any]) -> None:
        tx_type = data.get("tx_type", "expense")
        self.type_combo.setCurrentIndex(0 if tx_type == "expense" else 1)
        self._populate_categories(tx_type)

        self.title_input.setText(data.get("title", ""))
        amt = int(round(float(data.get("amount_toman", 0))))
        self.amount_input.setText(f"{amt:,}")

        cat_idx = self.category_combo.findData(data.get("category", ""))
        if cat_idx >= 0:
            self.category_combo.setCurrentIndex(cat_idx)

        acc_idx = self.account_combo.findData(data.get("account", "main_card"))
        if acc_idx >= 0:
            self.account_combo.setCurrentIndex(acc_idx)

        self.merchant_input.setText(data.get("merchant", ""))
        self.date_input.setText(data.get("jalali_date") or data.get("iso_date") or today_jalali_str())

        nec_idx = self.necessity_combo.findData(data.get("necessity", "essential"))
        if nec_idx >= 0:
            self.necessity_combo.setCurrentIndex(nec_idx)

        self.tags_input.setText(data.get("tags", ""))
        self.notes_input.setPlainText(data.get("notes", ""))

    def _on_save(self) -> None:
        title = self.title_input.text().strip()
        if not title:
            QMessageBox.warning(self, "", tr("msg_invalid_title", self.lang))
            return

        amount = self._parse_raw_amount()
        if amount <= 0:
            QMessageBox.warning(self, "", tr("msg_invalid_amount", self.lang))
            return

        self.result_data = {
            "tx_type": self.type_combo.currentData(),
            "title": title,
            "amount_toman": amount,
            "category": self.category_combo.currentData(),
            "account": self.account_combo.currentData(),
            "merchant": self.merchant_input.text().strip(),
            "date": self.date_input.text().strip(),
            "necessity": self.necessity_combo.currentData(),
            "tags": self.tags_input.text().strip(),
            "notes": self.notes_input.toPlainText().strip(),
        }
        self.accept()
