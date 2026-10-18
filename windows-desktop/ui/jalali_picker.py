"""Jalali popup calendar with day, month, and six-year grid layers."""
from datetime import date
from PySide6.QtCore import Qt, QPoint
from PySide6.QtWidgets import QFrame, QGridLayout, QHBoxLayout, QLineEdit, QPushButton, QLabel, QVBoxLayout
from core.jalali import (today_jalali_str, jalali_or_iso_to_iso, jalali_to_gregorian,
                        JALALI_MONTHS_FA, JALALI_MONTHS_EN, to_persian_digits, jalali_days_in_month)
from core.i18n import tr



class JalaliDateInput(QLineEdit):
    def __init__(self, value=None, lang='fa', parent=None):
        super().__init__(parent)
        self.lang = lang
        self.setReadOnly(True)
        self.setCursor(Qt.PointingHandCursor)
        self.setText(value or today_jalali_str())
        self.popup = None

    def setText(self, value):
        canonical = jalali_or_iso_to_iso(value or today_jalali_str())[1]
        super().setText(canonical)

    def mousePressEvent(self, event):
        super().mousePressEvent(event)
        self.open_calendar()

    def keyPressEvent(self, event):
        if event.key() in (Qt.Key_Space, Qt.Key_Return, Qt.Key_Enter, Qt.Key_Down):
            self.open_calendar()
        else:
            super().keyPressEvent(event)

    def open_calendar(self):
        if self.popup:
            self.popup.close()
            self.popup.deleteLater()
        self.popup = JalaliCalendar(self, self.lang)
        point = self.mapToGlobal(QPoint(0, self.height()))
        screen = self.screen().availableGeometry()
        self.popup.adjustSize()
        point.setX(max(screen.left(), min(point.x(), screen.right() - self.popup.width())))
        if point.y() + self.popup.height() > screen.bottom():
            point.setY(self.mapToGlobal(QPoint(0, 0)).y() - self.popup.height())
        self.popup.move(point)
        self.popup.show()


class JalaliCalendar(QFrame):
    def __init__(self, field, lang):
        super().__init__(field, Qt.Popup)
        self.field, self.lang = field, lang
        self.selected = tuple(map(int, field.text().split('/')))
        self.year, self.month, _ = self.selected
        self.layer = 'days'
        self.setObjectName('Card')
        self.setMinimumWidth(330)
        self.setLayoutDirection(Qt.RightToLeft if lang == 'fa' else Qt.LeftToRight)
        root = QVBoxLayout(self)
        nav = QHBoxLayout()
        self.previous = QPushButton('→' if lang == 'fa' else '←')
        self.previous.setAccessibleName(tr('date_previous', lang))
        self.heading = QPushButton()
        self.next = QPushButton('←' if lang == 'fa' else '→')
        self.next.setAccessibleName(tr('date_next', lang))
        self.previous.clicked.connect(lambda: self.navigate(-1))
        self.next.clicked.connect(lambda: self.navigate(1))
        self.heading.clicked.connect(self.up)
        nav.addWidget(self.previous)
        nav.addWidget(self.heading, 1)
        nav.addWidget(self.next)
        root.addLayout(nav)
        self.grid = QGridLayout()
        root.addLayout(self.grid)
        today = QPushButton(tr('btn_today', lang))
        today.clicked.connect(lambda: self.choose_date(today_jalali_str()))
        root.addWidget(today)
        self.render()

    def display(self, value):
        return to_persian_digits(value) if self.lang == 'fa' else str(value)

    def up(self):
        self.layer = 'months' if self.layer == 'days' else 'years'
        self.render()

    def navigate(self, delta):
        if self.layer == 'days':
            self.month += delta
            if self.month < 1:
                self.month, self.year = 12, self.year - 1
            elif self.month > 12:
                self.month, self.year = 1, self.year + 1
        else:
            self.year += delta * (6 if self.layer == 'years' else 1)
        self.year = max(1, min(2999, self.year))
        self.render()

    def choose_date(self, value):
        self.field.setText(value)
        self.close()
        self.field.setFocus()

    def select(self, value):
        if self.layer == 'days':
            self.choose_date(f'{self.year:04}/{self.month:02}/{value:02}')
            return
        if self.layer == 'months':
            self.month, self.layer = value, 'days'
        else:
            self.year, self.layer = value, 'months'
        self.render()

    def render(self):
        while self.grid.count():
            widget = self.grid.takeAt(0).widget()
            if widget:
                widget.deleteLater()
        months = JALALI_MONTHS_FA if self.lang == 'fa' else JALALI_MONTHS_EN
        start = max(1, self.year - self.year % 6)
        if self.layer == 'days':
            self.heading.setText(f'{months[self.month]} {self.display(self.year)}')
            weekdays = ['ش', 'ی', 'د', 'س', 'چ', 'پ', 'ج'] if self.lang == 'fa' else ['Sa', 'Su', 'Mo', 'Tu', 'We', 'Th', 'Fr']
            for index, label in enumerate(weekdays):
                self.grid.addWidget(QLabel(label), 0, index, Qt.AlignCenter)
            offset = (date(*jalali_to_gregorian(self.year, self.month, 1)).weekday() + 2) % 7
            values = [(day, self.display(day), 1 + (offset + day - 1) // 7, (offset + day - 1) % 7)
                      for day in range(1, jalali_days_in_month(self.year, self.month) + 1)]
        elif self.layer == 'months':
            self.heading.setText(self.display(self.year))
            values = [(m, months[m], (m-1)//3, (m-1)%3) for m in range(1, 13)]
        else:
            self.heading.setText(f'{self.display(start)} – {self.display(start + 5)}')
            values = [(y, self.display(y), (y-start)//3, (y-start)%3) for y in range(start, start+6)]
        for value, label, row, column in values:
            button = QPushButton(label)
            button.setMinimumHeight(36)
            selected = ((self.year, self.month, value) == self.selected if self.layer == 'days'
                        else value == (self.month if self.layer == 'months' else self.year))
            if selected:
                button.setObjectName('PrimaryButton')
            button.clicked.connect(lambda _=False, item=value: self.select(item))
            self.grid.addWidget(button, row, column)
