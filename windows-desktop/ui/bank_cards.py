"""Local, non-secret bank-card manager used by Settings."""
from PySide6.QtCore import Qt
from PySide6.QtWidgets import (
    QDialog, QFormLayout, QFrame, QHBoxLayout, QLabel, QLineEdit,
    QMessageBox, QPushButton, QVBoxLayout, QWidget,
)
from ui.card_face import CardFaceList
from ui.form_helpers import enable_clear_buttons
from core.i18n import tr
from core.bank_cards import normalize_card

FIELDS = [('name_fa', 'card_name'), ('bank_name', 'bank_name'),
          ('card_holder', 'card_holder'), ('card_number', 'card_number'),
          ('iban', 'iban'), ('account_number', 'account_number')]


class BankCardDialog(QDialog):
    def __init__(self, lang, card=None, parent=None):
        super().__init__(parent)
        self.lang = lang
        self.card = card or {}
        self.result_data = None
        self.setWindowTitle(tr('bank_cards', lang))
        self.setMinimumWidth(460)
        self.setLayoutDirection(Qt.RightToLeft if lang == 'fa' else Qt.LeftToRight)
        layout = QVBoxLayout(self)
        warning = QLabel(tr('cards_privacy', lang))
        warning.setWordWrap(True)
        layout.addWidget(warning)
        form = QFormLayout()
        self.inputs = {}
        for key, label in FIELDS:
            field = QLineEdit(self.card.get(key) or '')
            field.setPlaceholderText(tr(label, lang))
            if key in ('card_number', 'iban', 'account_number'):
                field.setLayoutDirection(Qt.LeftToRight)
            form.addRow(tr(label, lang), field)
            self.inputs[key] = field
        layout.addLayout(form)
        buttons = QHBoxLayout()
        cancel = QPushButton(tr('btn_cancel', lang))
        cancel.clicked.connect(self.reject)
        save = QPushButton(tr('btn_save', lang))
        save.setObjectName('PrimaryButton')
        save.clicked.connect(self._save)
        buttons.addWidget(cancel)
        buttons.addWidget(save)
        layout.addLayout(buttons)
        # One-tap clear (×) on every card field; Qt flips it for RTL layouts and
        # keeps the card-number / IBAN / account fields LTR.
        enable_clear_buttons(self)

    def _save(self):
        values = {key: field.text().strip() for key, field in self.inputs.items()}
        values['name_en'] = values['name_fa']
        for key in ('id', 'code', 'color'):
            if self.card.get(key):
                values[key] = self.card[key]
        try:
            self.result_data = normalize_card(values)
        except ValueError as error:
            QMessageBox.warning(self, '', tr(str(error), self.lang))
            return
        self.accept()


class BankCardsWidget(QFrame):
    def __init__(self, on_save, on_delete, parent=None):
        super().__init__(parent)
        self.setObjectName('Card')
        self.on_save = on_save
        self.on_delete = on_delete
        self.lang = 'fa'
        self.cards = []
        layout = QVBoxLayout(self)
        layout.setContentsMargins(20, 18, 20, 18)
        top = QHBoxLayout()
        self.title = QLabel()
        self.title.setObjectName('SectionHeader')
        self.add = QPushButton()
        self.add.clicked.connect(lambda: self._edit())
        top.addWidget(self.title)
        top.addStretch()
        top.addWidget(self.add)
        layout.addLayout(top)
        self.warning = QLabel()
        self.warning.setWordWrap(True)
        layout.addWidget(self.warning)
        self.empty = QLabel()
        layout.addWidget(self.empty)
        # Each card is drawn as the plastic (ui/card_face.py); the table of
        # name / masked number / buttons that used to be here was the thing the
        # v1.34 redesign replaced.
        self.faces = CardFaceList(lang=self.lang, on_edit=self._edit, on_delete=self._delete)
        layout.addWidget(self.faces)

    def refresh(self, items, lang):
        self.lang = lang
        self.cards = [item for item in items if item.get('group_type') == 'account' and
                      (item.get('code', '').startswith('card') or item.get('card_number') or
                       item.get('iban') or item.get('account_number'))]
        self.title.setText('💳 ' + tr('bank_cards', lang))
        self.add.setText(tr('card_add', lang))
        self.warning.setText(tr('cards_privacy', lang))
        self.empty.setText(tr('cards_empty', lang))
        self.empty.setVisible(not self.cards)
        self.faces.setVisible(bool(self.cards))
        self.faces.refresh(self.cards, lang)
        # The faces are built now, after this widget was first laid out inside a
        # scroll area that sized it while the list was empty - which leaves the
        # plastic drawn into an 18px strip. updateGeometry alone is not enough
        # for a hidden scroll host, so ask for a fresh layout on the next turn of
        # the event loop, once Qt is laying things out anyway.
        from PySide6.QtCore import QTimer

        def _remeasure() -> None:
            widget = self
            for _ in range(4):
                if widget.layout() is not None:
                    widget.layout().invalidate()
                widget.adjustSize()
                widget.updateGeometry()
                widget = widget.parentWidget()
                if widget is None:
                    break

        QTimer.singleShot(0, _remeasure)

    def _edit(self, card=None):
        dialog = BankCardDialog(self.lang, card, self)
        if dialog.exec() == QDialog.Accepted:
            self.on_save(dialog.result_data)

    def _delete(self, card):
        self.on_delete(card['id'])
