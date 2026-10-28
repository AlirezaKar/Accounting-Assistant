"""Local, non-secret bank-card manager used by Settings."""
from PySide6.QtCore import Qt
from PySide6.QtWidgets import (
    QDialog, QFormLayout, QFrame, QHBoxLayout, QLabel, QLineEdit,
    QMessageBox, QPushButton, QTableWidget, QTableWidgetItem, QHeaderView,
    QVBoxLayout, QWidget,
)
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
        self.table = QTableWidget(0, 3)
        self.table.setEditTriggers(QTableWidget.NoEditTriggers)
        self.table.verticalHeader().hide()
        self.table.horizontalHeader().setSectionResizeMode(QHeaderView.Stretch)
        layout.addWidget(self.table)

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
        self.table.setVisible(bool(self.cards))
        self.table.setHorizontalHeaderLabels([tr('card_name', lang), tr('card_number', lang), tr('cms_col_actions', lang)])
        self.table.setRowCount(len(self.cards))
        self.table.setMinimumHeight(160)
        for row, card in enumerate(self.cards):
            label = card.get('name_fa' if lang == 'fa' else 'name_en') or card['name_fa']
            name = QTableWidgetItem(label)
            self.table.setItem(row, 0, name)
            number = QTableWidgetItem('•••• ' + card['card_number'][-4:] if card.get('card_number') else '—')
            self.table.setItem(row, 1, number)
            actions = QWidget()
            buttons = QHBoxLayout(actions)
            edit = QPushButton(tr('btn_edit', lang))
            edit.clicked.connect(lambda _=False, item=card: self._edit(item))
            delete = QPushButton(tr('btn_delete', lang))
            delete.clicked.connect(lambda _=False, item=card: self._delete(item))
            buttons.addWidget(edit)
            buttons.addWidget(delete)
            self.table.setCellWidget(row, 2, actions)
            self.table.setRowHeight(row, 52)

    def _edit(self, card=None):
        dialog = BankCardDialog(self.lang, card, self)
        if dialog.exec() == QDialog.Accepted:
            self.on_save(dialog.result_data)

    def _delete(self, card):
        self.on_delete(card['id'])
