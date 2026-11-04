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
