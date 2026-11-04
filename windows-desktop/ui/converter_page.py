"""Single selected-currency → Toman converter using API-only rates."""
import math
from PySide6.QtCore import QObject, QRunnable, QThreadPool, Qt, Signal
from PySide6.QtWidgets import QComboBox, QFrame, QHBoxLayout, QLabel, QLineEdit, QMessageBox, QPushButton, QVBoxLayout, QWidget
from core.i18n import tr
from core.jalali import format_toman, to_english_digits, toman_to_words
from core.live_rates import fetch_live_market_rates
from ui.form_helpers import enable_clear_buttons


class _RateSignals(QObject):
    completed = Signal(dict, bool)


class _RateRequest(QRunnable):
    def __init__(self):
        super().__init__()
        self.signals = _RateSignals()

    def run(self):
        try:
            rates, success = fetch_live_market_rates()
        except Exception:
            rates, success = {}, False
        self.signals.completed.emit(rates, success)


class ConverterPage(QWidget):
    def __init__(self, on_save_rates, on_reset_rates=None, on_record_converted_tx=None, parent=None):
        super().__init__(parent)
        self.setObjectName('PageContainer')
        self.setAttribute(Qt.WA_StyledBackground, True)
        self.on_save_rates = on_save_rates
        self.lang = 'fa'
        self.api_rates = {}
        root = QVBoxLayout(self)
        root.setContentsMargins(24, 20, 24, 24)
        root.setSpacing(14)

        # A page heading like every other page has. The converter used to open on
        # a bare card, so the window announced nothing about where you were.
        self.lbl_page_title = QLabel()
        self.lbl_page_title.setObjectName("PageTitle")
        self.lbl_page_subtitle = QLabel()
        self.lbl_page_subtitle.setObjectName("PageSubtitle")
        self.lbl_page_subtitle.setWordWrap(True)
        root.addWidget(self.lbl_page_title)
        root.addWidget(self.lbl_page_subtitle)

        card = QFrame()
        card.setObjectName('Card')
        layout = QVBoxLayout(card)
        layout.setContentsMargins(20, 18, 20, 18)
        header = QHBoxLayout()
        self.title = QLabel()
        self.title.setObjectName('SectionHeader')
        self.btn_fetch_live = QPushButton()
        self.btn_fetch_live.clicked.connect(self._handle_fetch_live_api)
        header.addWidget(self.title, 1)
        header.addWidget(self.btn_fetch_live)
        layout.addLayout(header)
        self.lbl_currency = QLabel()
        self.lbl_currency.hide()  # the card header carries this label already
        layout.addWidget(self.lbl_currency)
        self.fx_currency_combo = QComboBox()
        self.fx_currency_combo.currentIndexChanged.connect(self._recalculate_fx_to_toman)
        layout.addWidget(self.fx_currency_combo)
        self.lbl_unit = QLabel()
        layout.addWidget(self.lbl_unit)
        self.lbl_amount = QLabel()
        layout.addWidget(self.lbl_amount)
        self.fx_amount_input = QLineEdit('1')
        self.fx_amount_input.textChanged.connect(self._recalculate_fx_to_toman)
        layout.addWidget(self.fx_amount_input)
        self.lbl_fx_result_toman = QLabel()
        self.lbl_fx_result_toman.setObjectName('KpiValueIncome')
        layout.addWidget(self.lbl_fx_result_toman)
        self.lbl_fx_result_words = QLabel()
        self.lbl_fx_result_words.setWordWrap(True)
        layout.addWidget(self.lbl_fx_result_words)
        root.addWidget(card)
        root.addStretch()
        enable_clear_buttons(self)

    def load_currencies(self, currencies, lang, theme, api_rates=None):
        self.lang = lang
        if api_rates is not None:
            self.api_rates = api_rates
        self.lbl_page_title.setText(tr('conv_title', lang))
        self.lbl_page_subtitle.setText(tr('conv_subtitle', lang))
        # The card carries the conversion itself; the page heading above already
        # says what the page is, so the card header is just its label.
        self.title.setText(tr('conv_select_currency', lang))
        self.title.setObjectName('CardTitle')
        self.lbl_currency.setText(tr('conv_select_currency', lang))
        self.lbl_amount.setText(tr('conv_enter_fx', lang))
        self.btn_fetch_live.setText(tr('conv_live_btn', lang))
        code = self.fx_currency_combo.currentData() or 'USD'
        self.fx_currency_combo.blockSignals(True)
        self.fx_currency_combo.clear()
        for currency in currencies:
            name = currency['name_fa'] if lang == 'fa' else currency['name_en']
            self.fx_currency_combo.addItem(f"{currency['flag']} {name} ({currency['code']})", currency['code'])
        self.fx_currency_combo.setCurrentIndex(max(0, self.fx_currency_combo.findData(code)))
        self.fx_currency_combo.blockSignals(False)
        self._recalculate_fx_to_toman()

    def _recalculate_fx_to_toman(self):
        code = self.fx_currency_combo.currentData() or 'USD'
        rate = self.api_rates.get(code, 0)
        try:
            amount = float(to_english_digits(self.fx_amount_input.text()).replace(',', ''))
            total = max(0, amount) * rate
            if not math.isfinite(total):
                total = 0
        except ValueError:
            total = 0
        self.lbl_unit.setText(f'1 {code} = {format_toman(rate, self.lang)}' if rate > 0 else '')
        self.lbl_fx_result_toman.setText(format_toman(total, self.lang) if rate > 0 else '')
        # An empty result says why, instead of showing a dash and leaving the
        # person to guess whether the conversion worked.
        self.lbl_fx_result_words.setText(
            toman_to_words(total, self.lang) if rate > 0 else tr('conv_no_rate', self.lang)
        )

    def _handle_fetch_live_api(self):
        self.btn_fetch_live.setEnabled(False)
        self._request = _RateRequest()
        self._request.signals.completed.connect(self._finish_rate_refresh)
        QThreadPool.globalInstance().start(self._request)

    def _finish_rate_refresh(self, rates, success):
        self.btn_fetch_live.setEnabled(True)
        if not success:
            QMessageBox.warning(self, '', tr('conv_live_err', self.lang))
            return
        self.api_rates = rates
        self.on_save_rates(rates)
        self._recalculate_fx_to_toman()
