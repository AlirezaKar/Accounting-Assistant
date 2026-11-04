"""Close behaviour of the inline notices (Qt, runs offscreen)."""
import sys, unittest
from pathlib import Path
BASE_DIR = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(BASE_DIR))

try:
    from PySide6.QtWidgets import QApplication
except ImportError:  # Qt is optional for core-only test runs
    QApplication = None


@unittest.skipIf(QApplication is None, "PySide6 is not installed")
class TestClosableNotice(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.app = QApplication.instance() or QApplication([])

    def test_closing_hides_it_and_it_stays_hidden(self):
        from ui.notice import ClosableNotice

        notice = ClosableNotice("A hint", lang="en")
        notice.show()
        self.assertTrue(notice.isVisible())
        notice.btn_close.click()
        self.assertFalse(notice.isVisible())
        # A page re-render must not bring back a message already dealt with.
        notice.setText("A hint")
        self.assertFalse(notice.isVisible())

    def test_reset_brings_it_back(self):
        from ui.notice import ClosableNotice

        notice = ClosableNotice("A hint", lang="en")
        notice.show()
        notice.dismiss()
        notice.reset()
        self.assertTrue(notice.isVisible())

    def test_empty_text_hides_it(self):
        from ui.notice import ClosableNotice

        notice = ClosableNotice("", lang="en")
        self.assertFalse(notice.isVisible())
        notice.setText("Something to say")
        self.assertTrue(notice.isVisible())


if __name__ == "__main__":
    unittest.main()


@unittest.skipIf(QApplication is None, "PySide6 is not installed")
class TestCmsTableDoesNotLeakRows(unittest.TestCase):
    """A refreshed table must not keep painting the rows it replaced.

    setRowCount() shrinks the model but leaves the old rows' cell widgets alive
    inside the viewport, so every refresh used to add another set of edit/delete
    buttons floating across whatever was on screen.
    """

    @classmethod
    def setUpClass(cls):
        cls.app = QApplication.instance() or QApplication([])

    def _page(self):
        from ui.cms_page import CMSPage

        return CMSPage(
            on_save_item=lambda data: None,
            on_delete_item=lambda item_id: None,
            on_reset_defaults=lambda: None,
        )

    def _items(self):
        return [
            {
                "id": f"expense_category:item{index}",
                "group_type": "expense_category",
                "name_fa": f"مورد {index}",
                "name_en": f"Item {index}",
                "icon": "🛒",
                "color": "#10B981",
            }
            for index in range(6)
        ]

    def test_repeated_refreshes_keep_one_set_of_action_buttons(self):
        from PySide6.QtWidgets import QPushButton

        page = self._page()
        page.refresh_cms(self._items(), "en", "dark")
        self.assertEqual(page.table.rowCount(), 6)
        first = len(page.table.viewport().findChildren(QPushButton))

        for _ in range(3):
            page.refresh_cms(self._items(), "en", "dark")
        self.assertEqual(len(page.table.viewport().findChildren(QPushButton)), first)

    def test_filtering_the_table_removes_its_rows_buttons(self):
        from PySide6.QtWidgets import QPushButton

        page = self._page()
        page.refresh_cms(self._items(), "en", "dark")
        page.search_input.setText("nothing matches this")
        page._populate_table()
        self.assertEqual(page.table.rowCount(), 0)
        self.assertEqual(len(page.table.viewport().findChildren(QPushButton)), 0)


@unittest.skipIf(QApplication is None, "PySide6 is not installed")
class TestTransactionsTableActions(unittest.TestCase):
    """Every row needs its edit/delete buttons, exactly once."""

    @classmethod
    def setUpClass(cls):
        cls.app = QApplication.instance() or QApplication([])

    def _window(self):
        import tempfile

        from core.database import AccountingDatabase
        from ui.main_window import MainWindow

        db = AccountingDatabase(tempfile.mkdtemp() + "/w.db")
        window = MainWindow(db=db)
        window.resize(1280, 800)
        window.show()
        window._switch_page(1)
        self.app.processEvents()
        return window

    def test_the_actions_column_holds_a_widget_on_every_row(self):
        from PySide6.QtWidgets import QPushButton

        window = self._window()
        table = window.page_transactions.table
        self.assertGreater(table.rowCount(), 0)
        for row in range(table.rowCount()):
            cell = table.cellWidget(row, 5)
            self.assertIsNotNone(cell, f"row {row} has no action buttons")
            self.assertEqual(len(cell.findChildren(QPushButton)), 2)

    def test_refreshing_does_not_pile_up_action_buttons(self):
        from PySide6.QtWidgets import QPushButton

        window = self._window()
        table = window.page_transactions.table
        first = len(table.viewport().findChildren(QPushButton))
        self.assertGreater(first, 0)
        for _ in range(3):
            window.refresh_all()
            self.app.processEvents()
        self.assertEqual(len(table.viewport().findChildren(QPushButton)), first)


@unittest.skipIf(QApplication is None, "PySide6 is not installed")
class TestNavLabelsAreDrawnWhole(unittest.TestCase):
    """Every sidebar label must fit its column and show its own text."""

    @classmethod
    def setUpClass(cls):
        cls.app = QApplication.instance() or QApplication([])

    def _window(self, english: bool):
        import tempfile

        from core.database import AccountingDatabase
        from ui.main_window import MainWindow

        db = AccountingDatabase(tempfile.mkdtemp() + "/w.db")
        window = MainWindow(db=db)
        window.resize(1280, 800)
        window.show()
        if english:
            window.toggle_language()
        self.app.processEvents()
        self.app.processEvents()
        return window

    def test_labels_fit_the_sidebar_in_both_languages(self):
        for english in (False, True):
            window = self._window(english)
            for key, button in window.nav_buttons:
                drawn = button.text().replace("&&", "&")
                needed = button.fontMetrics().horizontalAdvance(drawn)
                self.assertLessEqual(
                    needed + 24, button.width(), f"{key} is clipped in {'en' if english else 'fa'}"
                )
            window.close()

    def test_an_ampersand_is_escaped_so_qt_does_not_eat_it(self):
        # A lone & is a mnemonic marker: Qt drops it and underlines the next
        # letter, so "Goals & Reports" used to draw as "Goals _Reports".
        window = self._window(english=True)
        for key, button in window.nav_buttons:
            text = button.text()
            if "&" in text:
                self.assertIn("&&", text, f"{key} has an unescaped &")
