"""
Main Application Window for the PySide6 Windows Desktop Accounting Assistant.
Wraps every page in a smooth QScrollArea so content is spacious and never cramped,
and coordinates RTL/LTR layout switching, Vazir / B Nazanin Persian fonts,
Dark/Light themes (with full QPalette + WA_StyledBackground enforcement),
Overview customization, Dynamic Date updates, and the CMS Page.
"""

import json

from typing import Any, Dict, Optional

from PySide6.QtCore import Qt
from PySide6.QtWidgets import (
    QApplication,
    QFileDialog,
    QFrame,
    QInputDialog,
    QLineEdit,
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
from core.i18n import APP_VERSION, tr
from core.theme import apply_qt_palette, get_stylesheet
from ui.analytics_page import AnalyticsPage, GoalEntryDialog
from ui.cms_page import CMSPage
from ui.converter_page import ConverterPage
from ui.dashboard_page import DashboardPage
from ui.form_helpers import enable_clear_buttons
from ui.profile_box import ProfileBox
from ui.settings_page import SettingsPage
from ui.transaction_dialog import TransactionDialog
from ui.transactions_page import TransactionsPage


class MainWindow(QMainWindow):
    def __init__(self, db: Optional[AccountingDatabase] = None):
        super().__init__()
        self.db = db or AccountingDatabase()
        # Ensure dynamic dates and CMS lists are synchronized on startup
        self.db.update_and_sync_all_data(shift_dates_to_today=True)

        self.lang = self.db.get_setting("language", "fa")
        self.theme = self.db.get_setting("theme", "dark")
        self.font_choice = self.db.get_setting("font_choice", "vazir_nazanin")

        self.setMinimumSize(1024, 680)
        self.resize(1280, 840)
        self.setAttribute(Qt.WA_StyledBackground, True)

        self._build_ui()
        # Every text field in the window (search boxes, converter, settings)
        # gets its one-tap clear (×); dialogs do the same for their own fields.
        enable_clear_buttons(self)
        self._apply_theme_and_language()
        self._switch_page(0)

    def _wrap_in_scroll_area(self, page_widget: QWidget) -> QScrollArea:
        page_widget.setObjectName("PageContainer")
        page_widget.setAttribute(Qt.WA_StyledBackground, True)
        page_widget.setAutoFillBackground(True)

        scroll = QScrollArea()
        scroll.setWidgetResizable(True)
        scroll.setFrameShape(QFrame.NoFrame)
        scroll.setAttribute(Qt.WA_StyledBackground, True)
        scroll.setAutoFillBackground(True)
        scroll.setHorizontalScrollBarPolicy(Qt.ScrollBarAsNeeded)
        scroll.setVerticalScrollBarPolicy(Qt.ScrollBarAsNeeded)

        vp = scroll.viewport()
        if vp:
            vp.setObjectName("ScrollViewport")
            vp.setAttribute(Qt.WA_StyledBackground, True)
            vp.setAutoFillBackground(True)

        scroll.setWidget(page_widget)
        return scroll

    def _build_ui(self) -> None:
        central = QWidget()
        central.setObjectName("CentralWidget")
        central.setAttribute(Qt.WA_StyledBackground, True)
        central.setAutoFillBackground(True)
        self.setCentralWidget(central)

        self.main_layout = QHBoxLayout(central)
        self.main_layout.setContentsMargins(0, 0, 0, 0)
        self.main_layout.setSpacing(0)

        # Sidebar
        self.sidebar = QFrame()
        self.sidebar.setObjectName("Sidebar")
        self.sidebar.setAttribute(Qt.WA_StyledBackground, True)
        self.sidebar.setFixedWidth(265)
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

        # Profile switcher: always visible, on every page. Each profile keeps its
        # own books, so this box is the one thing that decides whose ledger the
        # rest of the window shows.
        self.profile_box = ProfileBox(
            self.db,
            lang=self.lang,
            on_switched=self._on_profile_switched,
            parent=self.sidebar,
        )
        side_lay.addWidget(self.profile_box)
        side_lay.addSpacing(10)

        # Navigation Buttons (6 views including CMS)
        self.nav_buttons = []
        nav_keys = [
            "nav_dashboard",
            "nav_transactions",
            "nav_converter",
            "nav_analytics",
            "nav_cms",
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

        # Which build this is, in one line, without opening anything: the
        # desktop number tracks the iOS release it was brought up to.
        self.lbl_version = QLabel(f"v{APP_VERSION}")
        self.lbl_version.setObjectName("AppVersion")
        self.lbl_version.setAlignment(Qt.AlignCenter)
        side_lay.addWidget(self.lbl_version)

        self.main_layout.addWidget(self.sidebar)

        # Stacked Pages — Each wrapped in a smooth QScrollArea
        self.stack = QStackedWidget()
        self.stack.setAttribute(Qt.WA_StyledBackground, True)
        self.stack.setAutoFillBackground(True)

        self.page_dashboard = DashboardPage(
            on_add_tx=self.open_add_transaction_dialog,
            on_view_all_tx=lambda: self._switch_page(1),
            on_select_goal=self.select_dashboard_goal,
            on_save_config=self.save_dashboard_config,
            on_update_data=self.update_app_data,
            on_add_goal_entry=self.open_goal_entry_from_dashboard,
            on_open_goals=lambda: self._switch_page(3),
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
        self.page_cms = CMSPage(
            on_save_item=self.save_cms_item,
            on_delete_item=self.delete_cms_item,
            on_reset_defaults=self.reset_cms_defaults,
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
            on_update_data=self.update_app_data_with_message,
            on_open_cms=lambda: self._switch_page(4),
            on_save_card=self.save_bank_card,
            on_delete_card=self.delete_cms_item,
            on_customize_dashboard=self.page_dashboard._open_customize_dialog,
        )
        self.page_settings.on_save_motivation = self._save_motivation_answers

        self.stack.addWidget(self._wrap_in_scroll_area(self.page_dashboard))
        self.stack.addWidget(self._wrap_in_scroll_area(self.page_transactions))
        self.stack.addWidget(self._wrap_in_scroll_area(self.page_converter))
        self.stack.addWidget(self._wrap_in_scroll_area(self.page_analytics))
        self.stack.addWidget(self._wrap_in_scroll_area(self.page_cms))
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

        apply_qt_palette(self, self.theme)
        qss = get_stylesheet(self.theme, self.font_choice)
        app = QApplication.instance()
        if app:
            app.setLayoutDirection(direction)
            apply_qt_palette(app, self.theme)
            app.setStyleSheet(qss)
        else:
            self.setStyleSheet(qss)

        self.setWindowTitle(f"💎 {tr('app_title', self.lang)}")
        self.lbl_logo_title.setText(f"💎 {tr('app_title', self.lang)}")
        self.lbl_logo_sub.setText(tr("app_subtitle", self.lang))

        for key, btn in self.nav_buttons:
            btn.setText(tr(key, self.lang))

        self.btn_side_theme.setText(
            tr("btn_theme_light", self.lang)
            if self.theme == "dark"
            else tr("btn_theme_dark", self.lang)
        )
        self.btn_side_lang.setText(tr("btn_lang", self.lang))
        self.profile_box.retranslate(self.lang)

        self.refresh_all()

    def _save_motivation_answers(self, answers: Dict[str, Any], reset: bool = False) -> None:
        if reset:
            self.db.reset_motivation()
        else:
            self.db.set_motivation_answers(answers)
        self.refresh_all()

    def _on_profile_switched(self) -> None:
        """Whose books are open just changed, so every page starts over."""
        self.refresh_all()

    def refresh_all(self) -> None:
        self.db.sync_cms_to_i18n()
        dash_config = self.db.get_dashboard_config()
        recent_limit = int(dash_config.get("recent_limit", 8))

        summary = self.db.get_summary()
        recent_txs = self.db.list_transactions(limit=recent_limit)
        goals = summary.get("goals", [])
        cms_items = self.db.list_cms_items()

        self.page_transactions.rebuild_filter_labels(self.lang)
        # The answers and the full ledger go in before the dashboard renders, so
        # the motivation card is built from this profile's numbers on the first pass.
        self.page_dashboard.set_motivation_answers(
            self.db.get_motivation_answers(), self.db.list_transactions()
        )
        self.page_dashboard.refresh_data(
            summary=summary,
            recent_txs=recent_txs,
            lang=self.lang,
            theme=self.theme,
            dash_config=dash_config,
        )
        self._refresh_transactions_table()
        self.page_converter.load_currencies(
            self.db.get_currencies(), self.lang, self.theme,
            json.loads(self.db.get_setting("api_exchange_rates", "{}")),
        )
        self.page_analytics.refresh_analytics(summary, goals, self.lang, self.theme)
        self.page_cms.refresh_cms(cms_items, self.lang, self.theme)
        self.profile_box.refresh()
        self.page_settings.set_motivation(self.db.get_motivation_answers(), self.lang)
        self.page_settings.refresh_labels(
            lang=self.lang,
            theme=self.theme,
            font_choice=self.font_choice,
            last_update=summary.get("last_data_update", ""),
            cards=cms_items,
        )

    def _refresh_transactions_table(self) -> None:
        filters = self.page_transactions.get_current_filters()
        txs = self.db.list_transactions(
            tx_type=filters.get("tx_type"),
            category=filters.get("category"),
            account=filters.get("account"),
            search=filters.get("search", ""),
        )
        self.page_transactions.populate_table(txs, self.lang, self.theme)

    # --- Overview Customization & Dynamic Date Update Actions ---
    def select_dashboard_goal(self, goal_id: str) -> None:
        self.db.set_setting("dashboard_goal_id", goal_id or "all")
        self.refresh_all()

    def save_dashboard_config(self, config: Dict[str, Any]) -> None:
        self.db.set_dashboard_config(config)
        self.refresh_all()

    def open_goal_entry_from_dashboard(self, goal: Dict[str, Any]) -> None:
        dlg = GoalEntryDialog(goal_title=goal.get("title", ""), lang=self.lang, parent=self)
        if dlg.exec() == GoalEntryDialog.Accepted and dlg.result_data:
            self.db.add_goal_entry(goal["id"], dlg.result_data)
            self.refresh_all()

    def update_app_data(self) -> None:
        self.db.update_and_sync_all_data(shift_dates_to_today=True)
        self.refresh_all()

    def update_app_data_with_message(self) -> None:
        self.db.update_and_sync_all_data(shift_dates_to_today=True)
        self.refresh_all()
        QMessageBox.information(self, "", tr("msg_data_updated", self.lang))

    # --- CMS Actions ---
    def save_cms_item(self, data: Dict[str, Any]) -> str:
        item_id = self.db.save_cms_item(data)
        self.refresh_all()
        return item_id

    def delete_cms_item(self, item_id: str) -> None:
        ans = QMessageBox.question(
            self,
            "",
            tr("msg_confirm_delete", self.lang),
            QMessageBox.Yes | QMessageBox.No,
        )
        if ans == QMessageBox.Yes:
            try:
                self.db.delete_cms_item(item_id)
            except ValueError as error:
                QMessageBox.warning(self, "", tr(str(error), self.lang))
                return
            self.refresh_all()

    def reset_cms_defaults(self) -> None:
        self.db.reset_default_cms_items()
        self.refresh_all()
        QMessageBox.information(self, "", tr("msg_saved", self.lang))

    # --- Appearance & Transaction Actions ---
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
        dlg = TransactionDialog(
            self,
            lang=self.lang,
            default_type=default_type,
            on_quick_add_cms=self.db.save_cms_item,
        )
        if dlg.exec() == TransactionDialog.Accepted and dlg.result_data:
            self.db.add_transaction(dlg.result_data)
            self.refresh_all()
        else:
            self.refresh_all()

    def open_prefilled_transaction_dialog(self, amount_toman: float, notes: str) -> None:
        dlg = TransactionDialog(
            self,
            lang=self.lang,
            default_type="expense",
            prefill_amount=amount_toman,
            prefill_notes=notes,
            on_quick_add_cms=self.db.save_cms_item,
        )
        if dlg.exec() == TransactionDialog.Accepted and dlg.result_data:
            self.db.add_transaction(dlg.result_data)
            self.refresh_all()
        else:
            self.refresh_all()

    def open_edit_transaction_dialog(self, tx_id: str) -> None:
        existing = self.db.get_transaction(tx_id)
        if not existing:
            return
        dlg = TransactionDialog(
            self,
            lang=self.lang,
            tx_data=existing,
            on_quick_add_cms=self.db.save_cms_item,
        )
        if dlg.exec() == TransactionDialog.Accepted and dlg.result_data:
            self.db.update_transaction(tx_id, dlg.result_data)
            self.refresh_all()
        else:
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

    def save_bank_card(self, data: Dict[str, Any]) -> None:
        try:
            self.db.save_bank_card(data)
        except ValueError as error:
            QMessageBox.warning(self, "", tr(str(error), self.lang))
            return
        self.refresh_all()

    def save_currency_rates(self, rates: Dict[str, float]) -> None:
        self.db.set_setting("api_exchange_rates", json.dumps(rates))
        for code, rate in rates.items():
            self.db.update_currency_rate(code, rate)
        self.refresh_all()

    def reset_currency_rates(self) -> None:
        self.db.reset_default_currencies()
        self.refresh_all()

    def _backup_password(self, confirm=False):
        password, accepted = QInputDialog.getText(self, tr("backup_password", self.lang),
            tr("backup_password_hint", self.lang), QLineEdit.Password)
        if not accepted:
            return None
        if confirm:
            repeated, accepted = QInputDialog.getText(self, tr("backup_confirm", self.lang),
                tr("backup_confirm", self.lang), QLineEdit.Password)
            if not accepted:
                return None
            if len(password) < 8 or password != repeated:
                QMessageBox.warning(self, "", tr("backup_mismatch", self.lang))
                return None
        return password

    def export_json_dialog(self) -> None:
        password = self._backup_password(confirm=True)
        if password is None:
            return
        path, _ = QFileDialog.getSaveFileName(self, tr("btn_export_json", self.lang),
            "accounting_backup.json", "Encrypted Backup (*.json)")
        if path:
            try:
                self.db.export_to_json_file(path, password=password)
                QMessageBox.information(self, "", tr("msg_saved", self.lang))
            except Exception as error:
                QMessageBox.critical(self, "Error", str(error))

    def import_json_dialog(self) -> None:
        path, _ = QFileDialog.getOpenFileName(self, tr("btn_import_json", self.lang), "", "JSON Backup (*.json)")
        if path:
            try:
                with open(path, encoding="utf-8") as stream:
                    encrypted = json.load(stream).get("format") == "Accounting-Assistant-Encrypted"
                password = self._backup_password() if encrypted else None
                if encrypted and password is None:
                    return
                self.db.import_from_json_file(path, merge=True, password=password)
                self.refresh_all()
                QMessageBox.information(self, "", tr("msg_saved", self.lang))
            except Exception as error:
                QMessageBox.critical(self, "Error", str(error))

    def export_csv_dialog(self) -> None:
        if QMessageBox.question(self, "", tr("csv_warning", self.lang),
                QMessageBox.Yes | QMessageBox.No) != QMessageBox.Yes:
            return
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
