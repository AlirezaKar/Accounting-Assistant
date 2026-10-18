"""
Entry point for the Windows Desktop Personal Accounting Assistant (PySide6 / Qt6).
Run directly with:
    python main.py
Or build into a standalone Windows .exe with:
    build_exe.bat
"""

import os
import sys
from pathlib import Path

# Ensure imports resolve when running from any working directory or frozen PyInstaller bundle
BASE_DIR = Path(__file__).resolve().parent
if str(BASE_DIR) not in sys.path:
    sys.path.insert(0, str(BASE_DIR))


def get_app_data_db_path() -> str:
    """
    When running as a compiled Windows .exe (frozen), store the SQLite database
    next to the .exe (or in APPDATA if read-only) so data persists cleanly.
    """
    if getattr(sys, "frozen", False):
        exe_dir = Path(sys.executable).resolve().parent
        db_file = exe_dir / "accounting_data.db"
        try:
            with open(exe_dir / ".write_test", "w") as f:
                f.write("ok")
            os.remove(exe_dir / ".write_test")
            return str(db_file)
        except OSError:
            appdata = Path(os.environ.get("APPDATA", str(Path.home()))) / "AccountingAssistant"
            appdata.mkdir(parents=True, exist_ok=True)
            return str(appdata / "accounting_data.db")
    return str(BASE_DIR / "accounting_data.db")


def main() -> int:
    try:
        from PySide6.QtCore import Qt, QLockFile
        from PySide6.QtGui import QFont
        from PySide6.QtWidgets import QApplication, QMessageBox
    except ImportError:
        print(
            "PySide6 is required to run the Windows Desktop GUI.\n"
            "Install it with:\n"
            "    pip install -r requirements.txt\n"
            "Or double-click run_windows.bat on Windows."
        )
        return 1

    from core.database import AccountingDatabase
    from ui.main_window import MainWindow

    QApplication.setHighDpiScaleFactorRoundingPolicy(
        Qt.HighDpiScaleFactorRoundingPolicy.PassThrough
    )
    app = QApplication(sys.argv)
    app.setApplicationName("Accounting Assistant")
    app.setOrganizationName("PersonalAccounting")

    default_font = QFont("Segoe UI", 10)
    app.setFont(default_font)

    db_path = get_app_data_db_path()
    database_lock = QLockFile(db_path + ".lock")
    if not database_lock.tryLock(0):
        QMessageBox.warning(None, "Accounting Assistant", "This database is already open in another app instance.")
        return 1
    try:
        db = AccountingDatabase(db_path=db_path)
    except Exception as error:
        QMessageBox.critical(None, "Encrypted storage", "Could not unlock storage. Your data was not reset.\n" + str(error))
        return 1
    window = MainWindow(db=db)
    window.show()
    return app.exec()


if __name__ == "__main__":
    sys.exit(main())
