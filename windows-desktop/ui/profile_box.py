"""
The profile box for the desktop sidebar.

On iOS the switcher sits at the top of More. On a desktop there is no "More" -
the sidebar is always visible - so the same box lives above the navigation and
is reachable from every page, which is what the user asked for.

The box is deliberately small: a colour dot and the profile's name, the count of
transactions it holds, and a caret. Clicking opens the list, which ends with a
new-profile action, exactly as on iOS.
"""

from typing import Any, Dict, List, Optional

from PySide6.QtCore import Qt
from PySide6.QtWidgets import (
    QColorDialog,
    QDialog,
    QDialogButtonBox,
    QFrame,
    QHBoxLayout,
    QLabel,
    QLineEdit,
    QMenu,
    QPushButton,
    QVBoxLayout,
    QWidget,
)

from core.database import AccountingDatabase
from core.i18n import tr

# The palette offered when creating a profile: name and colour dot, no picture
# (the user was explicit that identity is name plus colour).
PROFILE_COLORS = [
    ("classic", "#6366F1"),
    ("emerald", "#10B981"),
    ("amber", "#F59E0B"),
    ("rose", "#F43F5E"),
    ("sky", "#0EA5E9"),
    ("violet", "#8B5CF6"),
]


def color_hex(name: str) -> str:
    for key, value in PROFILE_COLORS:
        if key == name:
            return value
    # A stored hex value wins, so a custom colour survives a restart.
    if isinstance(name, str) and name.startswith("#") and len(name) in (4, 7):
        return name
    return PROFILE_COLORS[0][1]


class NewProfileDialog(QDialog):
    """Name plus colour. No picture, matching the iOS profile box."""

    def __init__(self, lang: str = "fa", parent: Optional[QWidget] = None):
        super().__init__(parent)
        self.lang = lang
        self.result_name = ""
        self.result_color = PROFILE_COLORS[0][0]
        self.setWindowTitle(tr("profile_new_title", lang))
        self.setLayoutDirection(Qt.RightToLeft if lang == "fa" else Qt.LeftToRight)
        self.setMinimumWidth(380)
        # No object name: the `QDialog` rule in the stylesheet themes this window.
        # Naming it would take it out of that selector's reach.
        self.setAttribute(Qt.WA_StyledBackground, True)

        lay = QVBoxLayout(self)
        lay.setContentsMargins(20, 20, 20, 16)
        lay.setSpacing(10)

        lbl_name = QLabel(tr("profile_name_label", lang))
        lay.addWidget(lbl_name)
        self.edit_name = QLineEdit()
        self.edit_name.setPlaceholderText(tr("profile_name_placeholder", lang))
        lay.addWidget(self.edit_name)

        lay.addWidget(QLabel(tr("profile_color_label", lang)))
        colors_row = QHBoxLayout()
        colors_row.setSpacing(8)
        self._color_buttons: List[QPushButton] = []
        for key, value in PROFILE_COLORS:
            btn = QPushButton()
            btn.setCheckable(True)
            btn.setCursor(Qt.PointingHandCursor)
            btn.setFixedSize(30, 30)
            btn.setProperty("profile_color_key", key)
            # The ring is drawn by the border, so it must contrast in both themes.
            btn.setStyleSheet(
                f"QPushButton {{ background: {value}; border: 2px solid transparent;"
                f" border-radius: 15px; padding: 0px; }}"
                f"QPushButton:checked {{ border: 3px solid #FFFFFF; }}"
            )
            btn.clicked.connect(lambda _=False, k=key: self._select_color(k))
            colors_row.addWidget(btn)
            self._color_buttons.append(btn)
        colors_row.addStretch()
        lay.addLayout(colors_row)
        self._select_color(PROFILE_COLORS[0][0])

        buttons = QDialogButtonBox(QDialogButtonBox.Ok | QDialogButtonBox.Cancel, parent=self)
        buttons.button(QDialogButtonBox.Ok).setText(tr("profile_create", lang))
        buttons.button(QDialogButtonBox.Cancel).setText(tr("profile_cancel", lang))
        buttons.accepted.connect(self._accept)
        buttons.rejected.connect(self.reject)
        lay.addWidget(buttons)

    def _select_color(self, key: str) -> None:
        self.result_color = key
        for btn in self._color_buttons:
            btn.setChecked(btn.property("profile_color_key") == key)

    def _accept(self) -> None:
        name = self.edit_name.text().strip()
        if not name:
            self.edit_name.setFocus()
            return
        self.result_name = name
        self.accept()


class ProfileBox(QFrame):
    """The always-visible profile switcher in the sidebar."""

    def __init__(
        self,
        db: AccountingDatabase,
        lang: str = "fa",
        on_switched=None,
        parent: Optional[QWidget] = None,
    ):
        super().__init__(parent)
        self.db = db
        self.lang = lang
        self.on_switched = on_switched
        self.setObjectName("ProfileBox")
        self.setAttribute(Qt.WA_StyledBackground, True)

        lay = QHBoxLayout(self)
        lay.setContentsMargins(12, 9, 12, 9)
        lay.setSpacing(9)

        self.dot = QLabel()
        self.dot.setObjectName("ProfileDot")
        self.dot.setFixedSize(12, 12)
        lay.addWidget(self.dot, 0, Qt.AlignVCenter)

        text_col = QVBoxLayout()
        text_col.setContentsMargins(0, 0, 0, 0)
        text_col.setSpacing(1)
        self.lbl_name = QLabel()
        self.lbl_name.setObjectName("ProfileName")
        self.lbl_meta = QLabel()
        self.lbl_meta.setObjectName("ProfileMeta")
        # Both lines hug the leading edge, so the block reads as one name tag
        # rather than two labels of different lengths.
        leading = Qt.AlignRight if lang == "fa" else Qt.AlignLeft
        self.lbl_name.setAlignment(leading | Qt.AlignVCenter)
        self.lbl_meta.setAlignment(leading | Qt.AlignVCenter)
        text_col.addWidget(self.lbl_name)
        text_col.addWidget(self.lbl_meta)
        lay.addLayout(text_col, 1)

        self.btn_switch = QPushButton("▾")
        self.btn_switch.setObjectName("ProfileSwitchButton")
        self.btn_switch.setCursor(Qt.PointingHandCursor)
        self.btn_switch.setFixedSize(24, 24)
        self.btn_switch.clicked.connect(self.open_menu)
        lay.addWidget(self.btn_switch, 0, Qt.AlignVCenter)

        self.refresh()

    # --- rendering -------------------------------------------------------
    def refresh(self) -> None:
        profile = self.db.get_active_profile()
        name = profile.get("display_name") or profile.get("name") or ""
        self.lbl_name.setText(name)
        count = self.db.get_summary().get("tx_count", 0)
        self.lbl_meta.setText(tr("profile_tx_count", self.lang).format(n=count))
        self.setToolTip(tr("profile_switch", self.lang))
        self.dot.setStyleSheet(
            f"background: {color_hex(profile.get('color', 'classic'))}; border-radius: 6px;"
        )

    def retranslate(self, lang: str) -> None:
        self.lang = lang
        leading = Qt.AlignRight if lang == "fa" else Qt.AlignLeft
        self.lbl_name.setAlignment(leading | Qt.AlignVCenter)
        self.lbl_meta.setAlignment(leading | Qt.AlignVCenter)
        self.refresh()

    # --- switching -------------------------------------------------------
    def open_menu(self) -> None:
        profiles = self.db.list_profiles()
        menu = QMenu(self)
        menu.setLayoutDirection(Qt.RightToLeft if self.lang == "fa" else Qt.LeftToRight)

        for profile in profiles:
            label = profile.get("display_name") or profile.get("name") or ""
            action = menu.addAction(f"{'● ' if profile.get('active') else '   '}{label}")
            action.setCheckable(False)
            action.triggered.connect(lambda _=False, pid=profile["id"]: self._switch(pid))

        menu.addSeparator()
        menu.addAction(tr("profile_new", self.lang), self._create_profile)
        if len(profiles) > 1:
            menu.addAction(tr("profile_rename", self.lang), self._rename_profile)
            menu.addAction(tr("profile_delete", self.lang), self._delete_profile)

        menu.exec(self.btn_switch.mapToGlobal(self.btn_switch.rect().bottomLeft()))

    def _switch(self, profile_id: str) -> None:
        if profile_id == self.db.get_active_profile().get("id"):
            return
        if self.db.set_active_profile(profile_id):
            self._notify()

    def _create_profile(self) -> None:
        dlg = NewProfileDialog(lang=self.lang, parent=self)
        if dlg.exec() == QDialog.Accepted and dlg.result_name:
            self.db.create_profile(dlg.result_name, dlg.result_color, activate=True)
            self._notify()

    def _rename_profile(self) -> None:
        active = self.db.get_active_profile()
        current = active.get("name") or active.get("display_name") or ""
        new_name, ok = self._ask_name(current)
        if ok and new_name.strip():
            self.db.rename_profile(active["id"], new_name)
            self._notify()

    def _ask_name(self, current: str):
        from PySide6.QtWidgets import QInputDialog

        return QInputDialog.getText(
            self,
            tr("profile_rename", self.lang),
            tr("profile_name_label", self.lang),
            QLineEdit.Normal,
            current,
        )

    def _delete_profile(self) -> None:
        active = self.db.get_active_profile()
        from PySide6.QtWidgets import QMessageBox

        ans = QMessageBox.question(
            self,
            tr("profile_delete", self.lang),
            tr("profile_delete_confirm", self.lang),
            QMessageBox.Yes | QMessageBox.No,
        )
        if ans != QMessageBox.Yes:
            return
        result = self.db.delete_profile(active["id"])
        if not result.get("ok"):
            if result.get("reason") == "last_profile":
                QMessageBox.information(self, "", tr("profile_delete_last", self.lang))
            return
        self._notify()

    def _notify(self) -> None:
        self.refresh()
        if self.on_switched:
            self.on_switched()
