"""
Closable inline notices for the desktop build.

iOS v1.38 made every inline warning closable, because a notice that only fades
away sits over exactly the row you are trying to read. The desktop equivalent is
the persistent hint line: "click a title for details", the live-rate status, the
backup passphrase note. They are useful once and take up room forever.

`ClosableNotice` wraps that line and gives it the same ✕ the text fields use.
A dismissed notice stays dismissed for the session - reopening the page should
not resurrect a message the reader has already dealt with.
"""

from typing import Optional

from PySide6.QtCore import Qt
from PySide6.QtWidgets import QFrame, QHBoxLayout, QLabel, QPushButton, QSizePolicy, QWidget


class ClosableNotice(QFrame):
    """A one-line message with a close button."""

    def __init__(
        self,
        text: str = "",
        lang: str = "fa",
        object_name: str = "WordsPreview",
        parent: Optional[QWidget] = None,
    ):
        super().__init__(parent)
        self.lang = lang
        self.setObjectName("ClosableNotice")
        self.setAttribute(Qt.WA_StyledBackground, True)
        self.setSizePolicy(QSizePolicy.Expanding, QSizePolicy.Minimum)

        lay = QHBoxLayout(self)
        lay.setContentsMargins(0, 0, 0, 0)
        lay.setSpacing(6)

        self.label = QLabel(text)
        self.label.setObjectName(object_name)
        self.label.setWordWrap(True)
        self.label.setTextInteractionFlags(Qt.TextSelectableByMouse)
        self.label.setSizePolicy(QSizePolicy.Expanding, QSizePolicy.Minimum)

        self.btn_close = QPushButton("✕")
        self.btn_close.setObjectName("NoticeCloseButton")
        self.btn_close.setCursor(Qt.PointingHandCursor)
        self.btn_close.setFixedSize(20, 20)
        self.btn_close.setToolTip(text)
        self.btn_close.clicked.connect(self.dismiss)

        # The ✕ belongs next to the end of the sentence it closes, not stranded on
        # the opposite edge of a wide window: in RTL that is the left side, in LTR
        # the right. Qt mirrors a horizontal layout with the widget direction, so
        # for RTL we add the label first and get [✕][text] on screen.
        self._lay = lay
        lay.addWidget(self.label, 1)
        lay.addWidget(self.btn_close, 0, Qt.AlignTop)

        self._dismissed = False
        if not text:
            self.hide()

    def setText(self, text: str) -> None:
        """Show new text, unless the reader already closed this notice."""
        self.label.setText(text)
        self.btn_close.setToolTip(text)
        if not text or self._dismissed:
            self.setVisible(False)
        else:
            self.setVisible(True)

    def text(self) -> str:
        return self.label.text()

    def dismiss(self) -> None:
        self._dismissed = True
        self.hide()

    def reset(self) -> None:
        """Bring a dismissed notice back - used when the message is newly relevant."""
        self._dismissed = False
        self.setVisible(bool(self.label.text()))

    def set_lang(self, lang: str) -> None:
        self.lang = lang
