"""
Settings, Appearance, Persian Font Selector (Vazir / B Nazanin)
& Cross-Device Backup/Restore Page for the PySide6 Windows Desktop App.
"""

from typing import Callable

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

from core.i18n import tr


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
        parent=None,
    ):
        super().__init__(parent)
        self.on_toggle_lang = on_toggle_lang
        self.on_toggle_theme = on_toggle_theme
        self.on_change_font = on_change_font
        self.on_export_json = on_export_json
        self.on_import_json = on_import_json
        self.on_export_csv = on_export_csv
        self.on_reset_demo = on_reset_demo
        self.on_clear_all = on_clear_all
        self._updating = False
        self._build_ui()

    def _build_ui(self) -> None:
        root = QVBoxLayout(self)
        root.setContentsMargins(24, 20, 24, 24)
        root.setSpacing(18)

        self.lbl_title = QLabel()
        self.lbl_title.setObjectName("PageTitle")
        root.addWidget(self.lbl_title)

        # Appearance & Persian Font Card
        app_card = QFrame()
        app_card.setObjectName("Card")
        app_lay = QVBoxLayout(app_card)
        app_lay.setContentsMargins(20, 18, 20, 18)
        app_lay.setSpacing(14)

        self.lbl_appearance = QLabel()
        self.lbl_appearance.setObjectName("SectionHeader")
        app_lay.addWidget(self.lbl_appearance)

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
        root.addWidget(app_card)

        # Backup & Cross-Device Sync Card (Windows <-> iPhone iOS Web App)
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

        # Database Maintenance Card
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

    def refresh_labels(self, lang: str, theme: str, font_choice: str = "vazir_nazanin") -> None:
        self._updating = True
        self.lbl_title.setText(tr("settings_title", lang))
        self.lbl_appearance.setText(tr("settings_appearance", lang))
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

        self.lbl_sync_title.setText(tr("settings_data_sync", lang))
        self.lbl_sync_desc.setText(tr("settings_data_desc", lang))
        self.btn_export_json.setText(f"💾  {tr('btn_export_json', lang)}")
        self.btn_import_json.setText(f"📂  {tr('btn_import_json', lang)}")
        self.btn_export_csv.setText(f"📊  {tr('btn_export_csv', lang)}")
        self.btn_reset_demo.setText(f"🔄  {tr('settings_reset_demo', lang)}")
        self.btn_clear_all.setText(f"🗑️  {tr('settings_clear_all', lang)}")
        self._updating = False
