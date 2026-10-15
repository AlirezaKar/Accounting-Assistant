"""
Toman <-> World Currencies & Gold Converter Page for the PySide6 Windows Desktop App.
Includes Free Live API Exchange Rate Fetcher, USD Base Rate Auto-Calculator,
editable daily market rates, and 1-click transaction recording.
"""

from typing import Any, Callable, Dict, List

from PySide6.QtCore import Qt
from PySide6.QtGui import QColor
from PySide6.QtWidgets import (
    QComboBox,
    QFrame,
    QGridLayout,
    QHBoxLayout,
    QHeaderView,
    QLabel,
    QLineEdit,
    QMessageBox,
    QPushButton,
    QTableWidget,
    QTableWidgetItem,
    QVBoxLayout,
    QWidget,
)

from core.i18n import tr
from core.jalali import format_number, format_toman, to_english_digits, toman_to_words
from core.live_rates import fetch_live_market_rates, recalculate_from_usd_base
from core.theme import get_palette


class ConverterPage(QWidget):
    def __init__(
        self,
        on_save_rates: Callable[[Dict[str, float]], None],
        on_reset_rates: Callable[[], None],
        on_record_converted_tx: Callable[[float, str], None],
        parent=None,
    ):
        super().__init__(parent)
        self.setObjectName("PageContainer")
        self.setAttribute(Qt.WA_StyledBackground, True)
        self.on_save_rates = on_save_rates
        self.on_reset_rates = on_reset_rates
        self.on_record_converted_tx = on_record_converted_tx
        self.currencies: List[Dict[str, Any]] = []
        self.lang = "fa"
        self.theme = "dark"
        self._build_ui()

    def _build_ui(self) -> None:
        root = QVBoxLayout(self)
        root.setContentsMargins(24, 20, 24, 24)
        root.setSpacing(18)

        # Page Header + Live API Sync Bar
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

        self.btn_fetch_live = QPushButton()
        self.btn_fetch_live.setObjectName("IncomeButton")
        self.btn_fetch_live.setCursor(Qt.PointingHandCursor)
        self.btn_fetch_live.clicked.connect(self._handle_fetch_live_api)
        top_row.addWidget(self.btn_fetch_live)
        root.addLayout(top_row)

        # Base USD Rate Auto-Calculator Card
        usd_card = QFrame()
        usd_card.setObjectName("Card")
        usd_row = QHBoxLayout(usd_card)
        usd_row.setContentsMargins(18, 14, 18, 14)
        usd_row.setSpacing(12)

        self.lbl_usd_base = QLabel()
        self.lbl_usd_base.setObjectName("SectionHeader")
        usd_row.addWidget(self.lbl_usd_base)

        self.usd_base_input = QLineEdit("92,500")
        self.usd_base_input.setMaximumWidth(200)
        usd_row.addWidget(self.usd_base_input)

        self.btn_auto_calc = QPushButton()
        self.btn_auto_calc.setObjectName("PrimaryButton")
        self.btn_auto_calc.setCursor(Qt.PointingHandCursor)
        self.btn_auto_calc.clicked.connect(self._handle_auto_calc_from_usd)
        usd_row.addWidget(self.btn_auto_calc)
        usd_row.addStretch()

        root.addWidget(usd_card)

        # Top Two Cards: (1) Toman -> Currencies, (2) Foreign Currency -> Toman
        cards_grid = QGridLayout()
        cards_grid.setSpacing(16)

        card_t2f = QFrame()
        card_t2f.setObjectName("Card")
        lay_t2f = QVBoxLayout(card_t2f)
        lay_t2f.setContentsMargins(18, 16, 18, 16)
        lay_t2f.setSpacing(10)

        self.lbl_t2f_header = QLabel()
        self.lbl_t2f_header.setObjectName("SectionHeader")
        lay_t2f.addWidget(self.lbl_t2f_header)

        self.lbl_enter_toman = QLabel()
        self.lbl_enter_toman.setObjectName("CardTitle")
        lay_t2f.addWidget(self.lbl_enter_toman)

        toman_input_row = QHBoxLayout()
        self.toman_input = QLineEdit("10,000,000")
        self.toman_input.textChanged.connect(self._recalculate_all)
        toman_input_row.addWidget(self.toman_input, stretch=1)

        self.btn_mul_k = QPushButton()
        self.btn_mul_k.setCursor(Qt.PointingHandCursor)
        self.btn_mul_k.clicked.connect(lambda: self._multiply_toman(1000))
        toman_input_row.addWidget(self.btn_mul_k)

        self.btn_mul_m = QPushButton()
        self.btn_mul_m.setCursor(Qt.PointingHandCursor)
        self.btn_mul_m.clicked.connect(lambda: self._multiply_toman(1000000))
        toman_input_row.addWidget(self.btn_mul_m)
        lay_t2f.addLayout(toman_input_row)

        self.lbl_toman_words = QLabel()
        self.lbl_toman_words.setObjectName("WordsPreview")
        self.lbl_toman_words.setWordWrap(True)
        lay_t2f.addWidget(self.lbl_toman_words)
        lay_t2f.addStretch()

        cards_grid.addWidget(card_t2f, 0, 0)

        card_f2t = QFrame()
        card_f2t.setObjectName("Card")
        lay_f2t = QVBoxLayout(card_f2t)
        lay_f2t.setContentsMargins(18, 16, 18, 16)
        lay_f2t.setSpacing(10)

        self.lbl_f2t_header = QLabel()
        self.lbl_f2t_header.setObjectName("SectionHeader")
        lay_f2t.addWidget(self.lbl_f2t_header)

        fx_row = QHBoxLayout()
        self.fx_amount_input = QLineEdit("100")
        self.fx_amount_input.textChanged.connect(self._recalculate_fx_to_toman)
        fx_row.addWidget(self.fx_amount_input, stretch=1)

        self.fx_currency_combo = QComboBox()
        self.fx_currency_combo.currentIndexChanged.connect(self._recalculate_fx_to_toman)
        fx_row.addWidget(self.fx_currency_combo, stretch=1)
        lay_f2t.addLayout(fx_row)

        self.lbl_fx_result_toman = QLabel()
        self.lbl_fx_result_toman.setObjectName("KpiValueIncome")
        lay_f2t.addWidget(self.lbl_fx_result_toman)

        self.lbl_fx_result_words = QLabel()
        self.lbl_fx_result_words.setObjectName("WordsPreview")
        self.lbl_fx_result_words.setWordWrap(True)
        lay_f2t.addWidget(self.lbl_fx_result_words)

        self.btn_record_fx = QPushButton()
        self.btn_record_fx.setObjectName("PrimaryButton")
        self.btn_record_fx.setCursor(Qt.PointingHandCursor)
        self.btn_record_fx.clicked.connect(self._handle_record_fx_tx)
        lay_f2t.addWidget(self.btn_record_fx)

        cards_grid.addWidget(card_f2t, 0, 1)
        root.addLayout(cards_grid)

        # Bottom Card: Editable Exchange Rates & Live Conversion Table
        table_card = QFrame()
        table_card.setObjectName("Card")
        table_lay = QVBoxLayout(table_card)
        table_lay.setContentsMargins(18, 16, 18, 16)
        table_lay.setSpacing(12)

        table_top = QHBoxLayout()
        self.lbl_table_title = QLabel()
        self.lbl_table_title.setObjectName("SectionHeader")
        table_top.addWidget(self.lbl_table_title)
        table_top.addStretch()

        self.btn_reset_rates = QPushButton()
        self.btn_reset_rates.setCursor(Qt.PointingHandCursor)
        self.btn_reset_rates.clicked.connect(self.on_reset_rates)
        table_top.addWidget(self.btn_reset_rates)

        self.btn_save_rates = QPushButton()
        self.btn_save_rates.setObjectName("PrimaryButton")
        self.btn_save_rates.setCursor(Qt.PointingHandCursor)
        self.btn_save_rates.clicked.connect(self._handle_save_rates)
        table_top.addWidget(self.btn_save_rates)

        table_lay.addLayout(table_top)

        self.table = QTableWidget(0, 4)
        self.table.setAlternatingRowColors(True)
        self.table.verticalHeader().setVisible(False)
        self.table.verticalHeader().setDefaultSectionSize(48)
        self.table.horizontalHeader().setSectionResizeMode(QHeaderView.Stretch)
        self.table.setMinimumHeight(450)
        table_lay.addWidget(self.table, stretch=1)

        root.addWidget(table_card, stretch=1)

    def _parse_toman_input(self) -> float:
        raw = to_english_digits(self.toman_input.text()).replace(",", "").replace(" ", "").strip()
        try:
            return max(float(raw), 0.0)
        except ValueError:
            return 0.0

    def _parse_fx_input(self) -> float:
        raw = to_english_digits(self.fx_amount_input.text()).replace(",", "").replace(" ", "").strip()
        try:
            return max(float(raw), 0.0)
        except ValueError:
            return 0.0

    def _multiply_toman(self, factor: int) -> None:
        val = self._parse_toman_input()
        if val <= 0:
            val = 1.0
        self.toman_input.setText(f"{int(round(val * factor)):,}")

    def load_currencies(self, currencies: List[Dict[str, Any]], lang: str, theme: str) -> None:
        self.currencies = currencies
        self.lang = lang
        self.theme = theme

        self.lbl_title.setText(tr("conv_title", lang))
        self.lbl_subtitle.setText(tr("conv_subtitle", lang))
        self.btn_fetch_live.setText(tr("conv_live_btn", lang))
        self.lbl_usd_base.setText(tr("conv_usd_base_lbl", lang))
        self.btn_auto_calc.setText(tr("conv_btn_auto_calc", lang))

        self.lbl_t2f_header.setText(f"🇮🇷  {tr('conv_toman_to_fx', lang)}")
        self.lbl_enter_toman.setText(tr("conv_enter_toman", lang))
        self.btn_mul_k.setText(tr("mul_thousand", lang))
        self.btn_mul_m.setText(tr("mul_million", lang))

        self.lbl_f2t_header.setText(f"🌍  {tr('conv_fx_to_toman', lang)}")
        self.btn_record_fx.setText(f"➕  {tr('conv_btn_record_tx', lang)}")

        self.lbl_table_title.setText(tr("conv_rates_table", lang))
        self.btn_save_rates.setText(f"💾  {tr('conv_btn_update_rate', lang)}")
        self.btn_reset_rates.setText(f"🔄  {tr('conv_btn_reset_rates', lang)}")

        usd_c = next((c for c in currencies if c["code"] == "USD"), None)
        if usd_c:
            self.usd_base_input.setText(f"{int(round(usd_c['rate_toman'])):,}")

        cur_code = self.fx_currency_combo.currentData()
        self.fx_currency_combo.blockSignals(True)
        self.fx_currency_combo.clear()
        for c in currencies:
            name = c["name_fa"] if lang == "fa" else c["name_en"]
            self.fx_currency_combo.addItem(f"{c['flag']}  {name} ({c['code']})", c["code"])
        idx = self.fx_currency_combo.findData(cur_code)
        if idx >= 0:
            self.fx_currency_combo.setCurrentIndex(idx)
        self.fx_currency_combo.blockSignals(False)

        self._populate_rates_table()
        self._recalculate_all()

    def _populate_rates_table(self) -> None:
        lang = self.lang
        headers = [
            tr("conv_col_currency", lang),
            tr("conv_col_rate", lang),
            tr("conv_col_equivalent", lang),
            "100 Units → Toman" if lang == "en" else "معادل ۱۰۰ واحد به تومان",
        ]
        self.table.setHorizontalHeaderLabels(headers)
        self.table.setRowCount(len(self.currencies))

        for row_idx, c in enumerate(self.currencies):
            name = c["name_fa"] if lang == "fa" else c["name_en"]
            col0 = QTableWidgetItem(f"{c['flag']}  {name} ({c['code']} {c['symbol']})")
            col0.setFlags(col0.flags() & ~Qt.ItemIsEditable)
            col0.setData(Qt.UserRole, c["code"])
            col0.setTextAlignment(Qt.AlignCenter)
            self.table.setItem(row_idx, 0, col0)

            rate_edit = QLineEdit(f"{int(round(c['rate_toman'])):,}")
            rate_edit.setAlignment(Qt.AlignCenter)
            rate_edit.textChanged.connect(self._recalculate_all)
            self.table.setCellWidget(row_idx, 1, rate_edit)

            col2 = QTableWidgetItem("")
            col2.setFlags(col2.flags() & ~Qt.ItemIsEditable)
            col2.setTextAlignment(Qt.AlignCenter)
            self.table.setItem(row_idx, 2, col2)

            col3 = QTableWidgetItem("")
            col3.setFlags(col3.flags() & ~Qt.ItemIsEditable)
            col3.setTextAlignment(Qt.AlignCenter)
            self.table.setItem(row_idx, 3, col3)

    def _get_live_rate(self, code: str) -> float:
        for row_idx in range(self.table.rowCount()):
            item = self.table.item(row_idx, 0)
            if item and item.data(Qt.UserRole) == code:
                w = self.table.cellWidget(row_idx, 1)
                if isinstance(w, QLineEdit):
                    raw = to_english_digits(w.text()).replace(",", "").strip()
                    try:
                        return max(float(raw), 0.0001)
                    except ValueError:
                        pass
        for c in self.currencies:
            if c["code"] == code:
                return float(c["rate_toman"])
        return 1.0

    def _recalculate_all(self) -> None:
        toman_val = self._parse_toman_input()
        self.lbl_toman_words.setText(toman_to_words(toman_val, self.lang) if toman_val > 0 else "")
        palette = get_palette(self.theme)

        for row_idx, c in enumerate(self.currencies):
            code = c["code"]
            rate = self._get_live_rate(code)
            equiv = toman_val / rate if rate > 0 else 0.0
            equiv_str = f"{format_number(equiv, self.lang, decimals=2)} {c['symbol']} ({code})"

            item_eq = self.table.item(row_idx, 2)
            if item_eq:
                item_eq.setText(equiv_str)
                item_eq.setForeground(QColor(palette["income"]))

            hundred_toman = rate * 100.0
            item_100 = self.table.item(row_idx, 3)
            if item_100:
                item_100.setText(format_toman(hundred_toman, self.lang))

        self._recalculate_fx_to_toman()

    def _recalculate_fx_to_toman(self) -> None:
        fx_amt = self._parse_fx_input()
        code = self.fx_currency_combo.currentData() or "USD"
        rate = self._get_live_rate(code)
        toman_total = fx_amt * rate
        self.lbl_fx_result_toman.setText(format_toman(toman_total, self.lang))
        self.lbl_fx_result_words.setText(toman_to_words(toman_total, self.lang))

    def _handle_fetch_live_api(self) -> None:
        raw_usd = to_english_digits(self.usd_base_input.text()).replace(",", "").strip()
        try:
            fallback_usd = float(raw_usd)
        except ValueError:
            fallback_usd = 92500.0

        rates, _ = fetch_live_market_rates(fallback_usd_toman=fallback_usd)
        self.on_save_rates(rates)
        QMessageBox.information(self, "", tr("conv_live_success", self.lang))

    def _handle_auto_calc_from_usd(self) -> None:
        raw_usd = to_english_digits(self.usd_base_input.text()).replace(",", "").strip()
        try:
            usd_val = float(raw_usd)
        except ValueError:
            usd_val = 0.0
        if usd_val <= 0:
            QMessageBox.warning(self, "", tr("msg_invalid_amount", self.lang))
            return
        rates = recalculate_from_usd_base(usd_val)
        self.on_save_rates(rates)
        QMessageBox.information(self, "", tr("msg_saved", self.lang))

    def _handle_save_rates(self) -> None:
        updated: Dict[str, float] = {}
        for row_idx in range(self.table.rowCount()):
            item = self.table.item(row_idx, 0)
            if item:
                code = item.data(Qt.UserRole)
                rate = self._get_live_rate(code)
                if rate > 0:
                    updated[code] = rate
        self.on_save_rates(updated)
        QMessageBox.information(self, "", tr("msg_saved", self.lang))

    def _handle_record_fx_tx(self) -> None:
        fx_amt = self._parse_fx_input()
        code = self.fx_currency_combo.currentData() or "USD"
        rate = self._get_live_rate(code)
        toman_total = fx_amt * rate
        if toman_total <= 0:
            QMessageBox.warning(self, "", tr("msg_invalid_amount", self.lang))
            return
        note = f"Converted from {fx_amt:,.2f} {code} @ {rate:,.0f} Toman/{code}"
        if self.lang == "fa":
            note = f"معادل {fx_amt:,.2f} {code} با نرخ هر واحد {rate:,.0f} تومان"
        self.on_record_converted_tx(toman_total, note)
