"""
Settings, Appearance, Persian Font Selector (Vazir / B Nazanin),
Dynamic Data & Date Updater, and Cross-Device Backup/Restore Page
for the PySide6 Windows Desktop App.
"""

from typing import Callable, Optional

from PySide6.QtCore import Qt
from PySide6.QtWidgets import (
    QComboBox,
    QFrame,
    QHBoxLayout,
    QLabel,
    QPushButton,
    QVBoxLayout,
    QWidget,
)

from ui.bank_cards import BankCardsWidget
from core.i18n import tr
from core.jalali import get_dynamic_today_banner


class SettingsPage(QWidget):
    def __init__(
        self,
        on_toggle_lang: Callable[[], None],
        on_toggle_theme: Callable[[], None],
        on_change_font: Callable[[str], None],
        on_export_json: Callable[[], None],
        on_import_json: Callable[[], None],
        on_export_csv: Callable[[], None],
        on_reset_demo: Callable[[], None],
        on_clear_all: Callable[[], None],
        on_update_data: Optional[Callable[[], None]] = None,
        on_open_cms: Optional[Callable[[], None]] = None,
        parent=None,
        on_save_card=None,
        on_delete_card=None,
        on_customize_dashboard=None,
    ):
        super().__init__(parent)
        self.setObjectName("PageContainer")
        self.setAttribute(Qt.WA_StyledBackground, True)

        self.on_toggle_lang = on_toggle_lang
        self.on_toggle_theme = on_toggle_theme
        self.on_change_font = on_change_font
        self.on_export_json = on_export_json
        self.on_import_json = on_import_json
        self.on_export_csv = on_export_csv
        self.on_reset_demo = on_reset_demo
        self.on_clear_all = on_clear_all
        self.on_update_data = on_update_data
        self._motivation_answers = {}
        self.on_save_motivation = None
        self.on_open_cms = on_open_cms
        self.on_customize_dashboard = on_customize_dashboard
        self.on_save_card = on_save_card
        self.on_delete_card = on_delete_card
        self._updating = False
        self._build_ui()

    def _build_ui(self) -> None:
        root = QVBoxLayout(self)
        root.setContentsMargins(24, 20, 24, 24)
        root.setSpacing(18)

        self.lbl_title = QLabel()
        self.lbl_title.setObjectName("PageTitle")
        root.addWidget(self.lbl_title)

        # 1. Appearance & Persian Font Card
        app_card = QFrame()
        app_card.setObjectName("Card")
        app_lay = QVBoxLayout(app_card)
        app_lay.setContentsMargins(20, 18, 20, 18)
        app_lay.setSpacing(14)

        header_row = QHBoxLayout()
        self.lbl_appearance = QLabel()
        self.lbl_appearance.setObjectName("SectionHeader")
        header_row.addWidget(self.lbl_appearance)
        header_row.addStretch()

        self.lbl_current_theme = QLabel()
        self.lbl_current_theme.setObjectName("WordsPreview")
        header_row.addWidget(self.lbl_current_theme)
        app_lay.addLayout(header_row)

        btn_row = QHBoxLayout()
        self.btn_lang = QPushButton()
        self.btn_lang.setObjectName("PrimaryButton")
        self.btn_lang.setCursor(Qt.PointingHandCursor)
        self.btn_lang.clicked.connect(self.on_toggle_lang)
        btn_row.addWidget(self.btn_lang)

        self.btn_theme = QPushButton()
        self.btn_theme.setCursor(Qt.PointingHandCursor)
        self.btn_theme.clicked.connect(self.on_toggle_theme)
        btn_row.addWidget(self.btn_theme)

        self.font_combo = QComboBox()
        self.font_combo.currentIndexChanged.connect(self._on_font_combo_changed)
        btn_row.addWidget(self.font_combo)
        btn_row.addStretch()

        app_lay.addLayout(btn_row)
        self.btn_customize_dashboard = QPushButton()
        if self.on_customize_dashboard:
            self.btn_customize_dashboard.clicked.connect(self.on_customize_dashboard)
        app_lay.addWidget(self.btn_customize_dashboard)

        # Personalisation sits with the dashboard controls: it changes what the
        # dashboard shows, and on iOS it lives in the same part of Settings.
        self.btn_personalisation = QPushButton()
        self.btn_personalisation.setCursor(Qt.PointingHandCursor)
        self.btn_personalisation.clicked.connect(self.open_personalisation)
        app_lay.addWidget(self.btn_personalisation)
        self.lbl_personalisation_status = QLabel()
        self.lbl_personalisation_status.setObjectName("WordsPreview")
        self.lbl_personalisation_status.setWordWrap(True)
        app_lay.addWidget(self.lbl_personalisation_status)
        root.addWidget(app_card)

        self.bank_cards = BankCardsWidget(self.on_save_card, self.on_delete_card)
        root.addWidget(self.bank_cards)

        # 2. Dynamic Data & Date Update Card
        update_card = QFrame()
        update_card.setObjectName("Card")
        update_lay = QVBoxLayout(update_card)
        update_lay.setContentsMargins(20, 18, 20, 18)
        update_lay.setSpacing(12)

        self.lbl_update_title = QLabel()
        self.lbl_update_title.setObjectName("SectionHeader")
        update_lay.addWidget(self.lbl_update_title)

        self.lbl_update_desc = QLabel()
        self.lbl_update_desc.setObjectName("PageSubtitle")
        self.lbl_update_desc.setWordWrap(True)
        update_lay.addWidget(self.lbl_update_desc)

        self.lbl_dynamic_date_status = QLabel()
        self.lbl_dynamic_date_status.setObjectName("WordsPreview")
        self.lbl_dynamic_date_status.setWordWrap(True)
        update_lay.addWidget(self.lbl_dynamic_date_status)

        update_btns = QHBoxLayout()
        self.btn_update_data = QPushButton()
        self.btn_update_data.setObjectName("IncomeButton")
        self.btn_update_data.setCursor(Qt.PointingHandCursor)
        if self.on_update_data:
            self.btn_update_data.clicked.connect(self.on_update_data)
        update_btns.addWidget(self.btn_update_data)

        if self.on_open_cms is not None:
            self.btn_open_cms = QPushButton()
            self.btn_open_cms.setCursor(Qt.PointingHandCursor)
            self.btn_open_cms.clicked.connect(self.on_open_cms)
            update_btns.addWidget(self.btn_open_cms)
        else:
            self.btn_open_cms = None

        update_btns.addStretch()
        update_lay.addLayout(update_btns)
        root.addWidget(update_card)

        # 3. Backup & Cross-Device Sync Card (Windows <-> iPhone iOS Web App)
        sync_card = QFrame()
        sync_card.setObjectName("Card")
        sync_lay = QVBoxLayout(sync_card)
        sync_lay.setContentsMargins(20, 18, 20, 18)
        sync_lay.setSpacing(14)

        self.lbl_sync_title = QLabel()
        self.lbl_sync_title.setObjectName("SectionHeader")
        sync_lay.addWidget(self.lbl_sync_title)

        self.lbl_sync_desc = QLabel()
        self.lbl_sync_desc.setObjectName("PageSubtitle")
        self.lbl_sync_desc.setWordWrap(True)
        sync_lay.addWidget(self.lbl_sync_desc)

        sync_btns = QHBoxLayout()
        self.btn_export_json = QPushButton()
        self.btn_export_json.setObjectName("PrimaryButton")
        self.btn_export_json.setCursor(Qt.PointingHandCursor)
        self.btn_export_json.clicked.connect(self.on_export_json)
        sync_btns.addWidget(self.btn_export_json)

        self.btn_import_json = QPushButton()
        self.btn_import_json.setCursor(Qt.PointingHandCursor)
        self.btn_import_json.clicked.connect(self.on_import_json)
        sync_btns.addWidget(self.btn_import_json)

        self.btn_export_csv = QPushButton()
        self.btn_export_csv.setCursor(Qt.PointingHandCursor)
        self.btn_export_csv.clicked.connect(self.on_export_csv)
        sync_btns.addWidget(self.btn_export_csv)
        sync_btns.addStretch()

        sync_lay.addLayout(sync_btns)
        root.addWidget(sync_card)

        # 4. Database Maintenance Card
        maint_card = QFrame()
        maint_card.setObjectName("Card")
        maint_lay = QHBoxLayout(maint_card)
        maint_lay.setContentsMargins(20, 18, 20, 18)
        maint_lay.setSpacing(14)

        self.btn_reset_demo = QPushButton()
        self.btn_reset_demo.setCursor(Qt.PointingHandCursor)
        self.btn_reset_demo.clicked.connect(self.on_reset_demo)
        maint_lay.addWidget(self.btn_reset_demo)

        self.btn_clear_all = QPushButton()
        self.btn_clear_all.setObjectName("DangerButton")
        self.btn_clear_all.setCursor(Qt.PointingHandCursor)
        self.btn_clear_all.clicked.connect(self.on_clear_all)
        maint_lay.addWidget(self.btn_clear_all)
        maint_lay.addStretch()

        root.addWidget(maint_card)
        root.addStretch()

    def _on_font_combo_changed(self) -> None:
        if not self._updating:
            val = self.font_combo.currentData()
            if val:
                self.on_change_font(val)

    def open_personalisation(self) -> None:
        from ui.personalisation import PersonalisationDialog

        dlg = PersonalisationDialog(
            self._motivation_answers, lang=self.lang, theme=self.theme, parent=self
        )
        if dlg.exec() != PersonalisationDialog.Accepted:
            return
        if self.on_save_motivation:
            # An empty result means the reader chose Reset: the whole feature goes
            # away while the ledger is left alone.
            self.on_save_motivation(dlg.result_answers or {}, bool(dlg.result_reset))

    def set_motivation(self, answers, lang: str) -> None:
        """The window owns the answers; this page only shows and edits them."""
        self._motivation_answers = dict(answers or {})
        style = self._motivation_answers.get("style")
        if style:
            self.lbl_personalisation_status.setText(
                tr("motivation_now_on", lang).format(style=tr("motivation_style_" + style, lang))
            )
        else:
            self.lbl_personalisation_status.setText(tr("motivation_now_off", lang))

    def refresh_labels(
        self,
        lang: str,
        theme: str,
        font_choice: str = "vazir_nazanin",
        last_update: str = "",
        cards=None,
    ) -> None:
        self._updating = True
        self.lang = lang
        self.theme = theme
        self.bank_cards.refresh(cards or [], lang)
        self.lbl_title.setText(tr("settings_title", lang))
        self.btn_customize_dashboard.setText(tr("dash_customize_btn", lang))
        self.btn_personalisation.setText(tr("motivation_open", lang))
        self.set_motivation(self._motivation_answers, lang)
        self.lbl_appearance.setText(tr("settings_appearance", lang))
        self.lbl_current_theme.setText(
            tr("lbl_current_theme_dark", lang)
            if theme == "dark"
            else tr("lbl_current_theme_light", lang)
        )
        self.btn_lang.setText(tr("btn_lang", lang))
        self.btn_theme.setText(
            tr("btn_theme_light", lang) if theme == "dark" else tr("btn_theme_dark", lang)
        )

        self.font_combo.clear()
        self.font_combo.addItem(f"🔤 {tr('font_vazir_nazanin', lang)}", "vazir_nazanin")
        self.font_combo.addItem(f"🔤 {tr('font_b_nazanin', lang)}", "b_nazanin")
        self.font_combo.addItem(f"🔤 {tr('font_vazir', lang)}", "vazir")
        idx = self.font_combo.findData(font_choice)
        if idx >= 0:
            self.font_combo.setCurrentIndex(idx)

        self.lbl_update_title.setText(tr("settings_update_card_title", lang))
        self.lbl_update_desc.setText(tr("settings_update_card_desc", lang))
        today_banner = get_dynamic_today_banner(lang, include_time=True)
        if last_update:
            self.lbl_dynamic_date_status.setText(
                f"{today_banner}   |   {tr('lbl_last_updated', lang)} {last_update}"
            )
        else:
            self.lbl_dynamic_date_status.setText(today_banner)

        self.btn_update_data.setText(tr("btn_update_data", lang))
        if self.btn_open_cms is not None:
            self.btn_open_cms.setText(tr("nav_cms", lang))

        self.lbl_sync_title.setText(tr("settings_data_sync", lang))
        self.lbl_sync_desc.setText(tr("settings_data_desc", lang))
        self.btn_export_json.setText(f"💾  {tr('btn_export_json', lang)}")
        self.btn_import_json.setText(f"📂  {tr('btn_import_json', lang)}")
        self.btn_export_csv.setText(f"📊  {tr('btn_export_csv', lang)}")
        self.btn_reset_demo.setText(f"🔄  {tr('settings_reset_demo', lang)}")
        self.btn_clear_all.setText(f"🗑️  {tr('settings_clear_all', lang)}")
        self._updating = False
