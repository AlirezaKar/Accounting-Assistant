"""
Modal Dialog for Adding or Editing a Transaction (Purchase/Expense or Income)
with live Toman-to-Words (حروفی) preview, quick additive buttons,
and full integration with CMS custom categories, accounts, priorities,
merchants, tags, and quick titles (with optional icons).
"""

from typing import Any, Callable, Dict, Optional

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

from ui.jalali_picker import JalaliDateInput

from core.i18n import (
    ACCOUNTS,
    CATEGORIES,
    CMS_ICON_CHOICES,
    CUSTOM_MERCHANTS,
    CUSTOM_TAGS,
    CUSTOM_TITLES,
    NECESSITY_LEVELS,
    category_group_for_type,
    format_with_optional_icon,
    normalize_tx_type,
    tr,
)
from core.jalali import today_jalali_str, to_english_digits, toman_to_words


class QuickCategoryDialog(QDialog):
    """Compact popup to add a new custom Category (with optional icon) on the fly."""

    def __init__(self, tx_type: str = "expense", lang: str = "fa", parent=None):
        super().__init__(parent)
        self.tx_type = tx_type
        self.lang = lang
        self.result_item: Optional[Dict[str, Any]] = None
        self.setWindowTitle(tr("btn_quick_add_cat", lang))
        self.setMinimumWidth(380)
        self.setLayoutDirection(Qt.RightToLeft if lang == "fa" else Qt.LeftToRight)
        self._build_ui()

    def _build_ui(self) -> None:
        root = QVBoxLayout(self)
        root.setContentsMargins(20, 18, 20, 18)
        root.setSpacing(12)

        form = QFormLayout()
        form.setSpacing(10)

        self.name_input = QLineEdit()
        self.name_input.setPlaceholderText(tr("cms_ph_name_fa", self.lang))
        form.addRow(tr("cms_lbl_name_fa", self.lang), self.name_input)

        self.icon_combo = QComboBox()
        self.icon_combo.setEditable(True)
        for ic in CMS_ICON_CHOICES:
            lbl = tr("cms_icon_optional_none", self.lang) if ic == "" else ic
            self.icon_combo.addItem(lbl, ic)
        form.addRow(tr("cms_lbl_icon", self.lang), self.icon_combo)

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

    def _on_save(self) -> None:
        name = self.name_input.text().strip()
        if not name:
            QMessageBox.warning(self, "", tr("msg_invalid_title", self.lang))
            return
        txt = self.icon_combo.currentText().strip()
        none_lbl = tr("cms_icon_optional_none", self.lang)
        icon = "" if txt == none_lbl else txt

        self.result_item = {
            "group_type": category_group_for_type(self.tx_type),
            "name_fa": name,
            "name_en": name,
            "icon": icon,
            "color": "#10B981" if self.tx_type == "income" else "#F59E0B" if self.tx_type == "micro" else "#6366F1",
        }
        self.accept()


class TransactionDialog(QDialog):
    def __init__(
        self,
        parent=None,
        lang: str = "fa",
        default_type: str = "expense",
        tx_data: Optional[Dict[str, Any]] = None,
        prefill_amount: Optional[float] = None,
        prefill_notes: str = "",
        on_quick_add_cms: Optional[Callable[[Dict[str, Any]], str]] = None,
    ):
        super().__init__(parent)
        self.lang = lang
        self.tx_data = tx_data
        self.default_type = normalize_tx_type(
            tx_data.get("tx_type", default_type) if tx_data else default_type
        )
        self.prefill_amount = prefill_amount
        self.prefill_notes = prefill_notes
        self.on_quick_add_cms = on_quick_add_cms
        self.result_data: Optional[Dict[str, Any]] = None

        self.setWindowTitle(tr("dlg_edit_title" if tx_data else "dlg_add_title", self.lang))
        self.setMinimumWidth(560)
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

        # 1. Type selector (خرید / درآمد / میکروتراکنش)
        self.type_combo = QComboBox()
        self.type_combo.addItem(f"➖  {tr('type_expense', self.lang)}", "expense")
        self.type_combo.addItem(f"➕  {tr('type_income', self.lang)}", "income")
        self.type_combo.addItem(f"⚡  {tr('type_micro', self.lang)}", "micro")
        idx = self.type_combo.findData(self.default_type)
        self.type_combo.setCurrentIndex(idx if idx >= 0 else 0)
        self.type_combo.currentIndexChanged.connect(self._on_type_changed)
        form.addRow(tr("lbl_type", self.lang), self.type_combo)

        self.lbl_micro_hint = QLabel(f"💡 {tr('micro_hint', self.lang)}")
        self.lbl_micro_hint.setObjectName("WordsPreview")
        self.lbl_micro_hint.setWordWrap(True)
        self.lbl_micro_hint.setVisible(self.type_combo.currentData() == "micro")
        form.addRow("", self.lbl_micro_hint)

        # 2. Title + Quick CMS Titles selector
        title_box = QVBoxLayout()
        title_box.setSpacing(6)
        title_row = QHBoxLayout()
        self.title_input = QLineEdit()
        self.title_input.setPlaceholderText(tr("ph_title", self.lang))
        title_row.addWidget(self.title_input, stretch=2)

        if CUSTOM_TITLES:
            self.quick_title_combo = QComboBox()
            self.quick_title_combo.addItem(f"📝 {tr('lbl_quick_title_pick', self.lang)}", "")
            for qt in CUSTOM_TITLES:
                lbl = format_with_optional_icon(qt.get("icon", ""), qt.get(self.lang) or qt.get("fa", ""))
                self.quick_title_combo.addItem(lbl, qt.get(self.lang) or qt.get("fa", ""))
            self.quick_title_combo.currentIndexChanged.connect(self._on_quick_title_picked)
            title_row.addWidget(self.quick_title_combo, stretch=1)

        title_box.addLayout(title_row)
        form.addRow(tr("lbl_title", self.lang), title_box)

        # 3. Amount in Toman + Quick Multipliers + Live Word Preview
        amount_box = QVBoxLayout()
        amount_box.setSpacing(6)

        amount_row = QHBoxLayout()
        self.amount_input = QLineEdit()
        self.amount_input.setPlaceholderText(tr("ph_amount", self.lang))
        self.amount_input.textChanged.connect(self._on_amount_changed)
        amount_row.addWidget(self.amount_input, stretch=1)

        # Quick additive buttons: micro-transactions get small everyday amounts.
        self.btn_quick_add_1 = QPushButton(tr("mul_thousand", self.lang))
        self.btn_quick_add_1.setCursor(Qt.PointingHandCursor)
        self.btn_quick_add_1.clicked.connect(lambda: self._add_amount(self._quick_factor_1()))
        amount_row.addWidget(self.btn_quick_add_1)

        self.btn_quick_add_2 = QPushButton(tr("mul_million", self.lang))
        self.btn_quick_add_2.setCursor(Qt.PointingHandCursor)
        self.btn_quick_add_2.clicked.connect(lambda: self._add_amount(self._quick_factor_2()))
        amount_row.addWidget(self.btn_quick_add_2)

        amount_box.addLayout(amount_row)

        self.words_label = QLabel("")
        self.words_label.setObjectName("WordsPreview")
        self.words_label.setWordWrap(True)
        amount_box.addWidget(self.words_label)

        form.addRow(tr("lbl_amount", self.lang), amount_box)

        # 4. Category (from CMS) + Quick Add Category button
        cat_row = QHBoxLayout()
        self.category_combo = QComboBox()
        self._populate_categories(self.default_type)
        cat_row.addWidget(self.category_combo, stretch=1)

        if self.on_quick_add_cms is not None:
            btn_add_cat = QPushButton(tr("btn_quick_add_cat", self.lang))
            btn_add_cat.setCursor(Qt.PointingHandCursor)
            btn_add_cat.clicked.connect(self._handle_quick_add_category)
            cat_row.addWidget(btn_add_cat)

        form.addRow(tr("lbl_category", self.lang), cat_row)

        # 5. Account / Card (from CMS)
        self.account_combo = QComboBox()
        for acc in ACCOUNTS:
            lbl = format_with_optional_icon(acc.get("icon", ""), acc.get(self.lang) or acc.get("fa", ""))
            self.account_combo.addItem(lbl, acc["id"])
        saved_card = next((acc for acc in ACCOUNTS if str(acc["id"]).startswith("card") or " • " in acc.get("fa", "")), None)
        if saved_card:
            self.account_combo.setCurrentIndex(self.account_combo.findData(saved_card["id"]))
        form.addRow(tr("lbl_account", self.lang), self.account_combo)

        # 6. Merchant / Payee (Editable ComboBox populated from CMS CUSTOM_MERCHANTS)
        self.merchant_combo = QComboBox()
        self.merchant_combo.setEditable(True)
        self.merchant_combo.addItem("", "")
        for m in CUSTOM_MERCHANTS:
            m_name = m.get(self.lang) or m.get("fa", "")
            lbl = format_with_optional_icon(m.get("icon", ""), m_name)
            self.merchant_combo.addItem(lbl, m_name)
        self.merchant_combo.setCurrentIndex(0)
        if self.merchant_combo.lineEdit():
            self.merchant_combo.lineEdit().setPlaceholderText(tr("ph_merchant", self.lang))
        self.merchant_combo.currentIndexChanged.connect(self._on_merchant_combo_selected)
        form.addRow(tr("lbl_merchant", self.lang), self.merchant_combo)

        # 7. Date (Jalali or Gregorian) + Today button
        date_row = QHBoxLayout()
        self.date_input = JalaliDateInput(today_jalali_str(), self.lang)
        date_row.addWidget(self.date_input, stretch=1)
        btn_today = QPushButton(tr("btn_today", self.lang))
        btn_today.setCursor(Qt.PointingHandCursor)
        btn_today.clicked.connect(lambda: self.date_input.setText(today_jalali_str()))
        date_row.addWidget(btn_today)
        form.addRow(tr("lbl_date", self.lang), date_row)

        # 8. Necessity / Priority (from CMS)
        self.necessity_combo = QComboBox()
        for nec in NECESSITY_LEVELS:
            lbl = format_with_optional_icon(nec.get("icon", ""), nec.get(self.lang) or nec.get("fa", ""))
            self.necessity_combo.addItem(lbl, nec["id"])
        form.addRow(tr("lbl_necessity", self.lang), self.necessity_combo)

        # 9. Tags + Quick CMS Tag picker
        tags_row = QHBoxLayout()
        self.tags_input = QLineEdit()
        self.tags_input.setPlaceholderText(tr("ph_tags", self.lang))
        tags_row.addWidget(self.tags_input, stretch=2)

        if CUSTOM_TAGS:
            self.quick_tag_combo = QComboBox()
            self.quick_tag_combo.addItem(f"🏷️ {tr('lbl_quick_tag_pick', self.lang)}", "")
            for tg in CUSTOM_TAGS:
                t_name = tg.get(self.lang) or tg.get("fa", "")
                lbl = format_with_optional_icon(tg.get("icon", ""), t_name)
                self.quick_tag_combo.addItem(lbl, t_name)
            self.quick_tag_combo.currentIndexChanged.connect(self._on_quick_tag_picked)
            tags_row.addWidget(self.quick_tag_combo, stretch=1)

        form.addRow(tr("lbl_tags", self.lang), tags_row)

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

        # Sync once for the initial type (the signal is connected after the index is set).
        self._apply_type_ui()

    def _is_micro(self) -> bool:
        return self.type_combo.currentData() == "micro"

    def _quick_factor_1(self) -> int:
        return 5000 if self._is_micro() else 1000

    def _quick_factor_2(self) -> int:
        return 20000 if self._is_micro() else 1000000

    def _populate_categories(self, tx_type: str) -> None:
        self.category_combo.clear()
        for cat in CATEGORIES:
            if cat.get("type") == tx_type:
                lbl = format_with_optional_icon(
                    cat.get("icon", ""),
                    cat.get(self.lang) or cat.get("fa", cat["id"]),
                )
                self.category_combo.addItem(lbl, cat["id"])

    def _apply_type_ui(self) -> None:
        """Keep the hint and quick-add amounts in sync with the selected type."""
        is_micro = self.type_combo.currentData() == "micro"
        self.lbl_micro_hint.setVisible(is_micro)
        self.btn_quick_add_1.setText(tr("mul_five_k" if is_micro else "mul_thousand", self.lang))
        self.btn_quick_add_2.setText(tr("mul_twenty_k" if is_micro else "mul_million", self.lang))

    def _on_type_changed(self) -> None:
        tx_type = self.type_combo.currentData()
        self._populate_categories(tx_type)
        self._apply_type_ui()

    def _on_quick_title_picked(self) -> None:
        val = self.quick_title_combo.currentData()
        if val:
            self.title_input.setText(str(val))
            self.quick_title_combo.setCurrentIndex(0)

    def _on_merchant_combo_selected(self, idx: int) -> None:
        val = self.merchant_combo.itemData(idx)
        if val and self.merchant_combo.lineEdit():
            self.merchant_combo.lineEdit().setText(str(val))

    def _on_quick_tag_picked(self) -> None:
        val = self.quick_tag_combo.currentData()
        if val:
            cur = self.tags_input.text().strip()
            existing_parts = [p.strip() for p in cur.split(",") if p.strip()]
            if str(val) not in existing_parts:
                existing_parts.append(str(val))
            self.tags_input.setText(", ".join(existing_parts))
            self.quick_tag_combo.setCurrentIndex(0)

    def _handle_quick_add_category(self) -> None:
        tx_type = self.type_combo.currentData() or "expense"
        dlg = QuickCategoryDialog(tx_type=tx_type, lang=self.lang, parent=self)
        if dlg.exec() == QuickCategoryDialog.Accepted and dlg.result_item and self.on_quick_add_cms:
            self.on_quick_add_cms(dlg.result_item)
            self._populate_categories(tx_type)
            self.category_combo.setCurrentIndex(max(self.category_combo.count() - 1, 0))

    def _parse_raw_amount(self) -> float:
        raw = to_english_digits(self.amount_input.text()).replace(",", "").replace(" ", "").strip()
        if not raw:
            return 0.0
        try:
            return float(raw)
        except ValueError:
            return 0.0

    def _add_amount(self, factor: int) -> None:
        val = self._parse_raw_amount()
        new_val = int(round(val + factor))
        self.amount_input.setText(f"{new_val:,}")

    def _on_amount_changed(self) -> None:
        val = self._parse_raw_amount()
        if val > 0:
            self.words_label.setText(toman_to_words(val, self.lang))
        else:
            self.words_label.setText("")

    def _populate_existing(self, data: Dict[str, Any]) -> None:
        tx_type = normalize_tx_type(data.get("tx_type"))
        idx = self.type_combo.findData(tx_type)
        self.type_combo.setCurrentIndex(idx if idx >= 0 else 0)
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

        self.merchant_combo.setEditText(data.get("merchant", ""))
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

        merchant_txt = self.merchant_combo.currentText().strip()

        self.result_data = {
            "tx_type": normalize_tx_type(self.type_combo.currentData()),
            "title": title,
            "amount_toman": amount,
            "category": self.category_combo.currentData(),
            "account": self.account_combo.currentData(),
            "merchant": merchant_txt,
            "date": self.date_input.text().strip(),
            "necessity": self.necessity_combo.currentData(),
            "tags": self.tags_input.text().strip(),
            "notes": self.notes_input.toPlainText().strip(),
        }
        self.accept()
