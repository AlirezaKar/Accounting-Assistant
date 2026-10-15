"""
Main Application Window for the PySide6 Windows Desktop Accounting Assistant.
Wraps every page in a smooth QScrollArea so content is spacious and never cramped,
and coordinates RTL/LTR layout switching, Vazir / B Nazanin Persian fonts,
Dark/Light themes, and all 5 views.
"""

from typing import Any, Dict, Optional

from PySide6.QtCore import Qt
from PySide6.QtWidgets import (
    QApplication,
    QFileDialog,
    QFrame,
    QHBoxLayout,
    QLabel,
    QMainWindow,
    QMessageBox,
    QPushButton,
    QScrollArea,
    QStackedWidget,
    QVBoxLayout,
    QWidget,
)

from core.database import AccountingDatabase
from core.i18n import tr
from core.theme import get_stylesheet
from ui.analytics_page import AnalyticsPage
from ui.converter_page import ConverterPage
from ui.dashboard_page import DashboardPage
from ui.settings_page import SettingsPage
from ui.transaction_dialog import TransactionDialog
from ui.transactions_page import TransactionsPage


class MainWindow(QMainWindow):
    def __init__(self, db: Optional[AccountingDatabase] = None):
        super().__init__()
        self.db = db or AccountingDatabase()
        self.lang = self.db.get_setting("language", "fa")
        self.theme = self.db.get_setting("theme", "dark")
        self.font_choice = self.db.get_setting("font_choice", "vazir_nazanin")

        self.setMinimumSize(1024, 680)
        self.resize(1280, 840)

        self._build_ui()
        self._apply_theme_and_language()
        self._switch_page(0)

    def _wrap_in_scroll_area(self, page_widget: QWidget) -> QScrollArea:
        scroll = QScrollArea()
        scroll.setWidgetResizable(True)
        scroll.setFrameShape(QFrame.NoFrame)
        scroll.setHorizontalScrollBarPolicy(Qt.ScrollBarAsNeeded)
        scroll.setVerticalScrollBarPolicy(Qt.ScrollBarAsNeeded)
        scroll.setWidget(page_widget)
        return scroll

    def _build_ui(self) -> None:
        central = QWidget()
        self.setCentralWidget(central)
        self.main_layout = QHBoxLayout(central)
        self.main_layout.setContentsMargins(0, 0, 0, 0)
        self.main_layout.setSpacing(0)

        # Sidebar
        self.sidebar = QFrame()
        self.sidebar.setObjectName("Sidebar")
        self.sidebar.setFixedWidth(260)
        side_lay = QVBoxLayout(self.sidebar)
        side_lay.setContentsMargins(16, 22, 16, 18)
        side_lay.setSpacing(8)

        # Brand Header
        self.lbl_logo_title = QLabel()
        self.lbl_logo_title.setObjectName("AppLogoTitle")
        self.lbl_logo_sub = QLabel()
        self.lbl_logo_sub.setObjectName("AppLogoSubtitle")
        self.lbl_logo_sub.setWordWrap(True)
        side_lay.addWidget(self.lbl_logo_title)
        side_lay.addWidget(self.lbl_logo_sub)
        side_lay.addSpacing(14)

        # Navigation Buttons
        self.nav_buttons = []
        nav_keys = [
            "nav_dashboard",
            "nav_transactions",
            "nav_converter",
            "nav_analytics",
            "nav_settings",
        ]
        for idx, key in enumerate(nav_keys):
            btn = QPushButton()
            btn.setObjectName("NavButton")
            btn.setCursor(Qt.PointingHandCursor)
            btn.clicked.connect(lambda _=False, i=idx: self._switch_page(i))
            side_lay.addWidget(btn)
            self.nav_buttons.append((key, btn))

        side_lay.addStretch()

        # Quick Theme & Language Toggles in Sidebar Footer
        self.btn_side_theme = QPushButton()
        self.btn_side_theme.setCursor(Qt.PointingHandCursor)
        self.btn_side_theme.clicked.connect(self.toggle_theme)
        side_lay.addWidget(self.btn_side_theme)

        self.btn_side_lang = QPushButton()
        self.btn_side_lang.setCursor(Qt.PointingHandCursor)
        self.btn_side_lang.clicked.connect(self.toggle_language)
        side_lay.addWidget(self.btn_side_lang)

        self.main_layout.addWidget(self.sidebar)

        # Stacked Pages — Each wrapped in a smooth QScrollArea
        self.stack = QStackedWidget()
        self.page_dashboard = DashboardPage(
            on_add_tx=self.open_add_transaction_dialog,
            on_view_all_tx=lambda: self._switch_page(1),
        )
        self.page_transactions = TransactionsPage(
            on_add_tx=self.open_add_transaction_dialog,
            on_edit_tx=self.open_edit_transaction_dialog,
            on_delete_tx=self.delete_transaction,
            on_filter_changed=self._refresh_transactions_table,
            on_export_csv=self.export_csv_dialog,
        )
        self.page_converter = ConverterPage(
            on_save_rates=self.save_currency_rates,
            on_reset_rates=self.reset_currency_rates,
            on_record_converted_tx=self.open_prefilled_transaction_dialog,
        )
        self.page_analytics = AnalyticsPage(
            on_save_goal=self.save_goal,
            on_delete_goal=self.delete_goal,
            on_add_goal_entry=self.add_goal_entry,
            on_delete_goal_entry=self.delete_goal_entry,
        )
        self.page_settings = SettingsPage(
            on_toggle_lang=self.toggle_language,
            on_toggle_theme=self.toggle_theme,
            on_change_font=self.change_font,
            on_export_json=self.export_json_dialog,
            on_import_json=self.import_json_dialog,
            on_export_csv=self.export_csv_dialog,
            on_reset_demo=self.reset_demo_data,
            on_clear_all=self.clear_all_data,
        )

        self.stack.addWidget(self._wrap_in_scroll_area(self.page_dashboard))
        self.stack.addWidget(self._wrap_in_scroll_area(self.page_transactions))
        self.stack.addWidget(self._wrap_in_scroll_area(self.page_converter))
        self.stack.addWidget(self._wrap_in_scroll_area(self.page_analytics))
        self.stack.addWidget(self._wrap_in_scroll_area(self.page_settings))

        self.main_layout.addWidget(self.stack, stretch=1)

    def _switch_page(self, index: int) -> None:
        self.stack.setCurrentIndex(index)
        for i, (_, btn) in enumerate(self.nav_buttons):
            btn.setProperty("active", "true" if i == index else "false")
            btn.style().unpolish(btn)
            btn.style().polish(btn)
        self.refresh_all()

    def _apply_theme_and_language(self) -> None:
        direction = Qt.RightToLeft if self.lang == "fa" else Qt.LeftToRight
        self.setLayoutDirection(direction)
        qss = get_stylesheet(self.theme, self.font_choice)
        app = QApplication.instance()
        if app:
            app.setLayoutDirection(direction)
            app.setStyleSheet(qss)
        else:
            self.setStyleSheet(qss)

        self.setWindowTitle(f"💎 {tr('app_title', self.lang)}")
        self.lbl_logo_title.setText(f"💎 {tr('app_title', self.lang)}")
        self.lbl_logo_sub.setText(tr("app_subtitle", self.lang))

        for key, btn in self.nav_buttons:
            btn.setText(tr(key, self.lang))

        self.btn_side_theme.setText(
            tr("btn_theme_light", self.lang) if self.theme == "dark" else tr("btn_theme_dark", self.lang)
        )
        self.btn_side_lang.setText(tr("btn_lang", self.lang))

        self.page_transactions.rebuild_filter_labels(self.lang)
        self.refresh_all()

    def refresh_all(self) -> None:
        summary = self.db.get_summary()
        recent_txs = self.db.list_transactions(limit=8)
        goals = self.db.list_goals()
        self.page_dashboard.refresh_data(summary, recent_txs, self.lang, self.theme)
        self._refresh_transactions_table()
        self.page_converter.load_currencies(self.db.get_currencies(), self.lang, self.theme)
        self.page_analytics.refresh_analytics(summary, goals, self.lang, self.theme)
        self.page_settings.refresh_labels(self.lang, self.theme, self.font_choice)

    def _refresh_transactions_table(self) -> None:
        filters = self.page_transactions.get_current_filters()
        txs = self.db.list_transactions(
            tx_type=filters.get("tx_type"),
            category=filters.get("category"),
            account=filters.get("account"),
            search=filters.get("search", ""),
        )
        self.page_transactions.populate_table(txs, self.lang, self.theme)

    # --- Actions ---
    def toggle_language(self) -> None:
        self.lang = "en" if self.lang == "fa" else "fa"
        self.db.set_setting("language", self.lang)
        self._apply_theme_and_language()

    def toggle_theme(self) -> None:
        self.theme = "light" if self.theme == "dark" else "dark"
        self.db.set_setting("theme", self.theme)
        self._apply_theme_and_language()

    def change_font(self, font_choice: str) -> None:
        self.font_choice = font_choice
        self.db.set_setting("font_choice", font_choice)
        self._apply_theme_and_language()

    def open_add_transaction_dialog(self, default_type: str = "expense") -> None:
        dlg = TransactionDialog(self, lang=self.lang, default_type=default_type)
        if dlg.exec() == TransactionDialog.Accepted and dlg.result_data:
            self.db.add_transaction(dlg.result_data)
            self.refresh_all()

    def open_prefilled_transaction_dialog(self, amount_toman: float, notes: str) -> None:
        dlg = TransactionDialog(
            self,
            lang=self.lang,
            default_type="expense",
            prefill_amount=amount_toman,
            prefill_notes=notes,
        )
        if dlg.exec() == TransactionDialog.Accepted and dlg.result_data:
            self.db.add_transaction(dlg.result_data)
            self.refresh_all()

    def open_edit_transaction_dialog(self, tx_id: str) -> None:
        existing = self.db.get_transaction(tx_id)
        if not existing:
            return
        dlg = TransactionDialog(self, lang=self.lang, tx_data=existing)
        if dlg.exec() == TransactionDialog.Accepted and dlg.result_data:
            self.db.update_transaction(tx_id, dlg.result_data)
            self.refresh_all()

    def delete_transaction(self, tx_id: str) -> None:
        ans = QMessageBox.question(
            self,
            "",
            tr("msg_confirm_delete", self.lang),
            QMessageBox.Yes | QMessageBox.No,
        )
        if ans == QMessageBox.Yes:
            self.db.delete_transaction(tx_id)
            self.refresh_all()

    def save_goal(self, data: Dict[str, Any]) -> None:
        self.db.save_goal(data)
        self.refresh_all()

    def delete_goal(self, goal_id: str) -> None:
        ans = QMessageBox.question(
            self,
            "",
            tr("msg_confirm_delete", self.lang),
            QMessageBox.Yes | QMessageBox.No,
        )
        if ans == QMessageBox.Yes:
            self.db.delete_goal(goal_id)
            self.refresh_all()

    def add_goal_entry(self, goal_id: str, data: Dict[str, Any]) -> None:
        self.db.add_goal_entry(goal_id, data)
        self.refresh_all()

    def delete_goal_entry(self, entry_id: str) -> None:
        self.db.delete_goal_entry(entry_id)
        self.refresh_all()

    def save_currency_rates(self, rates: Dict[str, float]) -> None:
        for code, rate in rates.items():
            self.db.update_currency_rate(code, rate)
        self.refresh_all()

    def reset_currency_rates(self) -> None:
        self.db.reset_default_currencies()
        self.refresh_all()

    def export_json_dialog(self) -> None:
        path, _ = QFileDialog.getSaveFileName(
            self,
            tr("btn_export_json", self.lang),
            "accounting_backup.json",
            "JSON Backup (*.json)",
        )
        if path:
            self.db.export_to_json_file(path)
            QMessageBox.information(self, "", tr("msg_saved", self.lang))

    def import_json_dialog(self) -> None:
        path, _ = QFileDialog.getOpenFileName(
            self,
            tr("btn_import_json", self.lang),
            "",
            "JSON Backup (*.json)",
        )
        if path:
            try:
                self.db.import_from_json_file(path, merge=True)
                self.refresh_all()
                QMessageBox.information(self, "", tr("msg_saved", self.lang))
            except Exception as exc:
                QMessageBox.critical(self, "Error", str(exc))

    def export_csv_dialog(self) -> None:
        path, _ = QFileDialog.getSaveFileName(
            self,
            tr("btn_export_csv", self.lang),
            "transactions_toman.csv",
            "CSV Files (*.csv)",
        )
        if path:
            self.db.export_to_csv_file(path)
            QMessageBox.information(self, "", tr("msg_saved", self.lang))

    def reset_demo_data(self) -> None:
        self.db.reset_demo_transactions()
        self.refresh_all()

    def clear_all_data(self) -> None:
        ans = QMessageBox.question(
            self,
            "",
            tr("msg_confirm_delete", self.lang),
            QMessageBox.Yes | QMessageBox.No,
        )
        if ans == QMessageBox.Yes:
            self.db.clear_all_transactions()
            self.refresh_all()
