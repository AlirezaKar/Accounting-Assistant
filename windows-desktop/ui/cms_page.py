"""
CMS (Content Management System) Page for the PySide6 Windows Desktop App.
Allows users to add, edit, and delete custom Expense Categories, Income Categories,
Bank Cards/Accounts, Priority/Necessity Levels, Saved Merchants, Saved Tags,
and Quick Transaction Titles — with an optional Icon & Color selector.
"""

from typing import Any, Callable, Dict, List, Optional

from PySide6.QtCore import Qt
from PySide6.QtGui import QColor, QIcon, QPainter, QPixmap
from PySide6.QtWidgets import (
    QColorDialog,
    QComboBox,
    QFormLayout,
    QFrame,
    QGridLayout,
    QHBoxLayout,
    QHeaderView,
    QLabel,
    QLineEdit,
    QMessageBox,
    QPushButton,
    QTabBar,
    QTableWidget,
    QTableWidgetItem,
    QVBoxLayout,
    QWidget,
)

from core.cms_visuals import (
    apply_visuals,
    color_choices,
    group_has_visuals,
    normalize_hex_color,
    normalize_icon,
    resolve_color,
)
from core.i18n import (
    CMS_ICON_CHOICES,
    get_cms_group_label,
    tr,
)
from core.theme import get_palette
from ui.form_helpers import enable_clear_buttons

CMS_GROUPS = [
    "expense_category",
    "income_category",
    "micro_category",
    "account",
    "necessity",
    "merchant",
    "tag",
    "quick_title",
]


class CMSPage(QWidget):
    def __init__(
        self,
        on_save_item: Callable[[Dict[str, Any]], None],
        on_delete_item: Callable[[str], None],
        on_reset_defaults: Callable[[], None],
        parent=None,
    ):
        super().__init__(parent)
        self.setObjectName("PageContainer")
        self.setAttribute(Qt.WA_StyledBackground, True)

        self.on_save_item = on_save_item
        self.on_delete_item = on_delete_item
        self.on_reset_defaults = on_reset_defaults

        self.items: List[Dict[str, Any]] = []
        self.editing_item: Optional[Dict[str, Any]] = None
        self.lang = "fa"
        self.theme = "dark"
        self._updating_ui = False
        self._color = resolve_color("")

        self._build_ui()
        enable_clear_buttons(self)

    def _build_ui(self) -> None:
        root = QVBoxLayout(self)
        root.setContentsMargins(24, 20, 24, 24)
        root.setSpacing(16)

        # Page Header
        top_row = QHBoxLayout()
        title_box = QVBoxLayout()
        self.lbl_title = QLabel()
        self.lbl_title.setObjectName("PageTitle")
        self.lbl_subtitle = QLabel()
        self.lbl_subtitle.setObjectName("PageSubtitle")
        self.lbl_subtitle.setWordWrap(True)
        title_box.addWidget(self.lbl_title)
        title_box.addWidget(self.lbl_subtitle)
        top_row.addLayout(title_box, stretch=1)

        self.btn_reset_defaults = QPushButton()
        self.btn_reset_defaults.setCursor(Qt.PointingHandCursor)
        self.btn_reset_defaults.clicked.connect(self.on_reset_defaults)
        top_row.addWidget(self.btn_reset_defaults)
        root.addLayout(top_row)

        self.subpages = QTabBar()
        self.subpages.setExpanding(False)
        self.subpages.setUsesScrollButtons(True)
        for group in CMS_GROUPS:
            self.subpages.addTab(get_cms_group_label(group, self.lang))
        self.subpages.currentChanged.connect(self._change_subpage)
        root.addWidget(self.subpages)

        # Add / Edit Form Card
        form_card = QFrame()
        form_card.setObjectName("Card")
        form_lay = QVBoxLayout(form_card)
        form_lay.setContentsMargins(20, 16, 20, 16)
        form_lay.setSpacing(12)

        self.lbl_form_header = QLabel()
        self.lbl_form_header.setObjectName("SectionHeader")
        form_lay.addWidget(self.lbl_form_header)

        grid_form = QFormLayout()
        grid_form.setSpacing(10)

        # 1. Group Type
        self.group_combo = QComboBox()
        grid_form.addRow(self._make_form_label("lbl_group"), self.group_combo)

        # 2. Primary / Persian Name
        self.name_fa_input = QLineEdit()
        grid_form.addRow(self._make_form_label("lbl_name_fa"), self.name_fa_input)

        # 3. English Name (Optional)
        self.name_en_input = QLineEdit()
        grid_form.addRow(self._make_form_label("lbl_name_en"), self.name_en_input)

        # 4. Icon - any emoji or character, with the presets one click away.
        icon_row = QHBoxLayout()
        icon_row.setSpacing(8)

        self.icon_input = QLineEdit()
        self.icon_input.setMaxLength(8)
        self.icon_input.setMinimumWidth(220)
        icon_row.addWidget(self.icon_input, stretch=1)

        self.btn_icon_clear = QPushButton()
        self.btn_icon_clear.setObjectName("GhostButton")
        self.btn_icon_clear.setCursor(Qt.PointingHandCursor)
        self.btn_icon_clear.clicked.connect(lambda: self.icon_input.clear())
        icon_row.addWidget(self.btn_icon_clear)

        self.icon_preview = QLabel()
        self.icon_preview.setObjectName("CmsIconPreview")
        self.icon_preview.setMinimumWidth(42)
        self.icon_preview.setFixedHeight(42)
        self.icon_preview.setAlignment(Qt.AlignCenter)
        icon_row.addWidget(self.icon_preview)
        self.icon_input.textChanged.connect(self._refresh_icon_preview)

        grid_form.addRow(self._make_form_label("lbl_icon"), icon_row)

        # The presets stay visible: typing is for the odd shop that has its own
        # symbol, not a replacement for browsing.
        self.preset_caption = QLabel()
        self.preset_caption.setObjectName("FieldCaption")
        grid_form.addRow("", self.preset_caption)

        # A grid, not one long row: forty glyphs in a line would force the whole
        # page to 1700px wide, which a laptop cannot show.
        self.preset_widget = QWidget()
        self.preset_widget.setObjectName("TransparentContainer")
        self.preset_row = QGridLayout(self.preset_widget)
        self.preset_row.setSpacing(6)
        self.preset_row.setContentsMargins(0, 0, 0, 0)
        self.icon_buttons: List[QPushButton] = []
        per_row = 13
        for index, glyph in enumerate(CMS_ICON_CHOICES[1:]):  # the first entry is "no icon"
            btn = QPushButton(glyph)
            btn.setObjectName("IconChoiceButton")
            btn.setCheckable(True)
            btn.setFixedSize(34, 34)
            btn.setCursor(Qt.PointingHandCursor)
            btn.setToolTip(glyph)
            btn.clicked.connect(lambda _=False, g=glyph: self._choose_icon(g))
            self.preset_row.addWidget(btn, index // per_row, index % per_row)
            self.icon_buttons.append(btn)
        for col in range(per_row):
            self.preset_row.setColumnStretch(col, 0)
        self.preset_row.setColumnStretch(per_row, 1)
        grid_form.addRow("", self.preset_widget)

        # 5. Colour - any colour, from the platform wheel or typed as a code.
        color_row = QHBoxLayout()
        color_row.setSpacing(8)

        self.color_swatch = QPushButton()
        self.color_swatch.setObjectName("CmsColorSwatch")
        self.color_swatch.setFixedSize(42, 42)
        self.color_swatch.setCursor(Qt.PointingHandCursor)
        self.color_swatch.clicked.connect(self._pick_color)
        color_row.addWidget(self.color_swatch)

        self.color_input = QLineEdit()
        # Wide enough for "#27765b" plus the clear (×) that every text field on
        # this page carries; narrower and the code sits under the button.
        self.color_input.setMinimumWidth(190)
        self.color_input.setMaximumWidth(220)
        self.color_input.textEdited.connect(self._clear_color_error)
        self.color_input.editingFinished.connect(self._commit_typed_color)
        color_row.addWidget(self.color_input)

        self.color_error = QLabel()
        self.color_error.setObjectName("FieldError")
        self.color_error.setWordWrap(True)
        self.color_error.hide()
        color_row.addWidget(self.color_error, stretch=1)
        color_row.addStretch()

        grid_form.addRow(self._make_form_label("lbl_color"), color_row)

        self.color_row_widget = QWidget()
        self.color_row_widget.setObjectName("TransparentContainer")
        self.color_choices_lay = QHBoxLayout(self.color_row_widget)
        self.color_choices_lay.setSpacing(6)
        self.color_choices_lay.setContentsMargins(0, 0, 0, 0)
        grid_form.addRow("", self.color_row_widget)

        self.no_visuals_hint = QLabel()
        self.no_visuals_hint.setObjectName("FieldCaption")
        self.no_visuals_hint.setWordWrap(True)
        grid_form.addRow("", self.no_visuals_hint)

        form_lay.addLayout(grid_form)

        # Action Buttons Row
        btn_row = QHBoxLayout()
        btn_row.addStretch()

        self.btn_cancel_edit = QPushButton()
        self.btn_cancel_edit.setCursor(Qt.PointingHandCursor)
        self.btn_cancel_edit.clicked.connect(self._cancel_edit)
        self.btn_cancel_edit.setVisible(False)
        btn_row.addWidget(self.btn_cancel_edit)

        self.btn_submit = QPushButton()
        self.btn_submit.setObjectName("PrimaryButton")
        self.btn_submit.setCursor(Qt.PointingHandCursor)
        self.btn_submit.clicked.connect(self._handle_submit)
        btn_row.addWidget(self.btn_submit)

        form_lay.addLayout(btn_row)
        root.addWidget(form_card)

        # Filter & Items Table Card
        table_card = QFrame()
        table_card.setObjectName("Card")
        table_lay = QVBoxLayout(table_card)
        table_lay.setContentsMargins(18, 16, 18, 16)
        table_lay.setSpacing(12)

        filter_row = QHBoxLayout()
        filter_row.setSpacing(10)

        self.search_input = QLineEdit()
        self.search_input.textChanged.connect(self._populate_table)
        filter_row.addWidget(self.search_input, stretch=2)

        self.filter_group_combo = QComboBox()
        self.filter_group_combo.currentIndexChanged.connect(self._populate_table)
        filter_row.addWidget(self.filter_group_combo, stretch=1)

        table_lay.addLayout(filter_row)

        self.table = QTableWidget(0, 6)
        self.table.setAlternatingRowColors(True)
        self.table.setEditTriggers(QTableWidget.NoEditTriggers)
        self.table.setSelectionBehavior(QTableWidget.SelectRows)
        self.table.verticalHeader().setVisible(False)
        self.table.verticalHeader().setDefaultSectionSize(48)
        self.table.setMinimumHeight(400)

        header = self.table.horizontalHeader()
        header.setSectionResizeMode(0, QHeaderView.ResizeToContents)
        header.setSectionResizeMode(1, QHeaderView.ResizeToContents)
        header.setSectionResizeMode(2, QHeaderView.Stretch)
        header.setSectionResizeMode(3, QHeaderView.Stretch)
        header.setSectionResizeMode(4, QHeaderView.ResizeToContents)
        header.setSectionResizeMode(5, QHeaderView.Fixed)
        self.table.setColumnWidth(5, 96)

        table_lay.addWidget(self.table, stretch=1)
        root.addWidget(table_card, stretch=1)

    def _make_form_label(self, attr_name: str) -> QLabel:
        lbl = QLabel()
        setattr(self, attr_name, lbl)
        return lbl

    def refresh_cms(self, items: List[Dict[str, Any]], lang: str, theme: str) -> None:
        self._updating_ui = True
        self.items = items
        self.lang = lang
        self.theme = theme

        self.lbl_title.setText(tr("cms_title", lang))
        self.lbl_subtitle.setText(tr("cms_subtitle", lang))
        self.btn_reset_defaults.setText(tr("cms_btn_reset_defaults", lang))

        self.lbl_form_header.setText(
            tr("cms_edit_header", lang) if self.editing_item else tr("cms_add_header", lang)
        )
        self.lbl_group.setText(tr("cms_lbl_group", lang))
        self.lbl_name_fa.setText(tr("cms_lbl_name_fa", lang))
        self.name_fa_input.setPlaceholderText(tr("cms_ph_name_fa", lang))
        self.lbl_name_en.setText(tr("cms_lbl_name_en", lang))
        self.name_en_input.setPlaceholderText(tr("cms_ph_name_en", lang))
        self.lbl_icon.setText(tr("cms_lbl_icon", lang))
        self.lbl_color.setText(tr("cms_lbl_color", lang))

        self.btn_submit.setText(
            tr("cms_btn_update", lang) if self.editing_item else tr("cms_btn_add", lang)
        )
        self.btn_cancel_edit.setText(tr("cms_btn_cancel_edit", lang))
        self.search_input.setPlaceholderText(tr("search_placeholder", lang))

        cur_group = self.group_combo.currentData() or "expense_category"
        self.group_combo.clear()
        for g in CMS_GROUPS:
            self.group_combo.addItem(get_cms_group_label(g, lang), g)
        g_idx = self.group_combo.findData(cur_group)
        if g_idx >= 0:
            self.group_combo.setCurrentIndex(g_idx)

        self.icon_input.setPlaceholderText(tr("cms_icon_custom_ph", lang))
        self.btn_icon_clear.setText(tr("cms_icon_clear", lang))
        self.preset_caption.setText(tr("cms_icon_presets", lang))
        self.color_input.setPlaceholderText(tr("cms_color_hex_ph", lang))
        self.color_swatch.setToolTip(tr("cms_color_pick", lang))
        self.no_visuals_hint.setText(tr("cms_no_visuals_hint", lang))
        self.color_error.setText(tr("cms_color_invalid", lang))

        # The preset colour row is rebuilt per language, keeping the current one.
        cur_color = self.current_color()
        while self.color_choices_lay.count():
            it = self.color_choices_lay.takeAt(0)
            w = it.widget()
            if w is not None:
                w.hide()
                w.setParent(None)
                w.deleteLater()
        for choice in color_choices(lang):
            btn = QPushButton()
            btn.setObjectName("ColorChoiceButton")
            btn.setCheckable(True)
            btn.setFixedSize(28, 28)
            btn.setCursor(Qt.PointingHandCursor)
            btn.setToolTip(f"{choice['label']} {choice['hex']}")
            btn.setStyleSheet(f"background-color: {choice['hex']};")
            btn.clicked.connect(lambda _=False, h=choice["hex"]: self._choose_color(h))
            btn.setProperty("hex", choice["hex"])
            self.color_choices_lay.addWidget(btn)
        self.color_choices_lay.addStretch()
        self._sync_color_widgets()

        cur_filter = self.filter_group_combo.currentData() or "all"
        self.filter_group_combo.clear()
        self.filter_group_combo.addItem(tr("cms_filter_all", lang), "all")
        for g in CMS_GROUPS:
            self.filter_group_combo.addItem(get_cms_group_label(g, lang), g)
        f_idx = self.filter_group_combo.findData(cur_filter)
        if f_idx >= 0:
            self.filter_group_combo.setCurrentIndex(f_idx)

        for index, group in enumerate(CMS_GROUPS):
            self.subpages.setTabText(index, get_cms_group_label(group, lang))
        selected = CMS_GROUPS[self.subpages.currentIndex()]
        self.group_combo.setCurrentIndex(self.group_combo.findData(selected))
        self.filter_group_combo.setCurrentIndex(self.filter_group_combo.findData(selected))
        self.group_combo.hide()
        self.lbl_group.hide()
        self.filter_group_combo.hide()
        self._updating_ui = False
        self.group_combo.currentIndexChanged.connect(self._sync_icon_row_visibility)
        self._refresh_icon_preview()
        self._sync_color_widgets()
        self._sync_icon_row_visibility()
        self._populate_table()

    def _change_subpage(self, index: int) -> None:
        if self._updating_ui or index < 0:
            return
        self._cancel_edit()
        self.search_input.clear()
        group = CMS_GROUPS[index]
        self.group_combo.setCurrentIndex(self.group_combo.findData(group))
        self.filter_group_combo.setCurrentIndex(self.filter_group_combo.findData(group))
        self._sync_icon_row_visibility()
        self._populate_table()

    # --- Icon & colour ---------------------------------------------------
    def _choose_icon(self, glyph: str) -> None:
        """A preset replaces whatever is typed, and stays highlighted."""
        self.icon_input.setText(glyph)
        self._refresh_icon_preview()

    def _refresh_icon_preview(self) -> None:
        icon = normalize_icon(self.icon_input.text())
        for btn in self.icon_buttons:
            btn.setChecked(btn.text() == icon and icon != "")
        if icon:
            self.icon_preview.setText(icon)
            self.icon_preview.show()
        else:
            self.icon_preview.setText("—")
        self._sync_icon_row_visibility()

    def current_icon(self) -> str:
        return normalize_icon(self.icon_input.text())

    def current_color(self) -> str:
        return self._color

    def _choose_color(self, hex_code: str, commit: bool = True) -> None:
        value = normalize_hex_color(hex_code)
        if not value:
            return
        self._color = value
        self.color_error.hide()
        self._sync_color_widgets()
        if commit and not self.color_input.hasFocus():
            self.color_input.setText(value)

    def _commit_typed_color(self) -> None:
        """
        A typed code is checked when the field is left, not per keystroke: "#2"
        is not yet wrong, it is unfinished.
        """
        typed = self.color_input.text().strip()
        if not typed:
            self.color_input.setText(self._color)
            self.color_error.hide()
            return
        value = normalize_hex_color(typed)
        if not value:
            self.color_error.setText(tr("cms_color_invalid", self.lang))
            self.color_error.show()
            return
        self._color = value
        self.color_error.hide()
        self.color_input.setText(value)
        self._sync_color_widgets()

    def _clear_color_error(self) -> None:
        if self.color_error.isVisible():
            self.color_error.hide()

    def _pick_color(self) -> None:
        chosen = QColorDialog.getColor(
            QColor(self._color), self, tr("cms_color_pick", self.lang)
        )
        if chosen.isValid():
            self._choose_color(chosen.name())

    def _sync_color_widgets(self) -> None:
        self.color_swatch.setStyleSheet(
            f"background-color: {self._color}; border-radius: 8px; border: 1px solid rgba(255,255,255,0.25);"
        )
        if not self.color_input.hasFocus():
            self.color_input.setText(self._color)
        layout = self.color_choices_lay
        for i in range(layout.count()):
            w = layout.itemAt(i).widget()
            if w is not None:
                w.setChecked(w.property("hex") == self._color)

    def _sync_icon_row_visibility(self) -> None:
        visuals = group_has_visuals(self.group_combo.currentData() or "expense_category")
        for w in (
            self.icon_input, self.btn_icon_clear, self.icon_preview,
            self.preset_caption, self.preset_widget,
            self.color_swatch, self.color_input, self.color_row_widget,
            self.lbl_icon, self.lbl_color,
        ):
            w.setVisible(visuals)
        self.no_visuals_hint.setVisible(not visuals)
        if not visuals:
            self.color_error.hide()

    def _handle_submit(self) -> None:
        name_fa = self.name_fa_input.text().strip()
        name_en = self.name_en_input.text().strip()
        if not name_fa and not name_en:
            QMessageBox.warning(self, "", tr("msg_invalid_title", self.lang))
            return
        if not name_fa:
            name_fa = name_en
        if not name_en:
            name_en = name_fa

        group_type = self.group_combo.currentData() or "expense_category"

        # A typed colour is validated before saving: falling back to a preset
        # would file the item under a colour the user never asked for.
        visuals = group_has_visuals(group_type)
        typed_color = self.color_input.text().strip()
        if visuals and typed_color and not normalize_hex_color(typed_color):
            self.color_error.setText(tr("cms_color_invalid", self.lang))
            self.color_error.show()
            self.color_input.setFocus()
            return

        payload: Dict[str, Any] = {
            "group_type": group_type,
            "name_fa": name_fa,
            "name_en": name_en,
            "icon": self.current_icon() if visuals else "",
        }
        if visuals:
            payload["color"] = self._color
        elif self.editing_item and self.editing_item.get("color"):
            payload["color"] = self.editing_item["color"]
        apply_visuals(payload, group_type)
        if self.editing_item:
            payload["id"] = self.editing_item["id"]
            payload["code"] = self.editing_item.get("code", "")

        self.editing_item = None
        self.btn_cancel_edit.setVisible(False)
        self.name_fa_input.clear()
        self.name_en_input.clear()
        self.icon_input.clear()
        self._color = resolve_color("")
        self._sync_color_widgets()
        self.color_error.hide()
        self.on_save_item(payload)

    def _start_edit(self, item: Dict[str, Any]) -> None:
        self.editing_item = item
        self.lbl_form_header.setText(tr("cms_edit_header", self.lang))
        self.btn_submit.setText(tr("cms_btn_update", self.lang))
        self.btn_cancel_edit.setVisible(True)

        g_idx = self.group_combo.findData(item.get("group_type", "expense_category"))
        if g_idx >= 0:
            self.group_combo.setCurrentIndex(g_idx)

        self.name_fa_input.setText(item.get("name_fa", ""))
        self.name_en_input.setText(item.get("name_en", ""))

        self.icon_input.setText(normalize_icon(item.get("icon")))
        self._refresh_icon_preview()
        self._color = resolve_color(item.get("color"))
        self.color_error.hide()
        self._sync_color_widgets()
        self._sync_icon_row_visibility()

        self.name_fa_input.setFocus()

    def _cancel_edit(self) -> None:
        self.editing_item = None
        self.lbl_form_header.setText(tr("cms_add_header", self.lang))
        self.btn_submit.setText(tr("cms_btn_add", self.lang))
        self.btn_cancel_edit.setVisible(False)
        self.name_fa_input.clear()
        self.name_en_input.clear()
        self.icon_input.clear()
        self._color = resolve_color("")
        self.color_error.hide()
        self._sync_color_widgets()
        self._sync_icon_row_visibility()

    def _populate_table(self) -> None:
        if self._updating_ui:
            return
        lang = self.lang
        palette = get_palette(self.theme)
        group_filter = self.filter_group_combo.currentData() or "all"
        q = self.search_input.text().strip().lower()

        filtered = []
        for it in self.items:
            if group_filter != "all" and it.get("group_type") != group_filter:
                continue
            if q:
                hay = f"{it.get('name_fa', '')} {it.get('name_en', '')} {it.get('code', '')}".lower()
                if q not in hay:
                    continue
            filtered.append(it)

        headers = [
            tr("cms_col_group", lang),
            tr("cms_col_icon", lang),
            tr("cms_col_name_fa", lang),
            tr("cms_col_name_en", lang),
            tr("cms_col_color", lang),
            tr("cms_col_actions", lang),
        ]
        self.table.setHorizontalHeaderLabels(headers)

        # setRowCount() shrinks the model but leaves the previous row's cell
        # widgets alive inside the viewport, where they keep painting on top of
        # whatever is shown: every refresh left another set of edit/delete
        # buttons floating across the table. Take them out first.
        for row in range(self.table.rowCount()):
            for col in range(self.table.columnCount()):
                stale = self.table.cellWidget(row, col)
                if stale is not None:
                    self.table.removeCellWidget(row, col)
                    stale.hide()
                    stale.setParent(None)
                    stale.deleteLater()

        self.table.setRowCount(len(filtered))

        for row_idx, item in enumerate(filtered):
            item_id = item["id"]
            g_label = get_cms_group_label(item.get("group_type", ""), lang)
            icon_str = (item.get("icon") or "").strip() or "—"
            fa_str = item.get("name_fa", "")
            en_str = item.get("name_en", "")
            color_hex = item.get("color") or "#6366F1"

            cells = [g_label, icon_str, fa_str, en_str, color_hex]
            for col_idx, txt in enumerate(cells):
                cell = QTableWidgetItem(f"  {txt}  ")
                cell.setTextAlignment(Qt.AlignCenter)
                if col_idx == 2:
                    f = cell.font()
                    f.setBold(True)
                    cell.setFont(f)
                elif col_idx == 4:
                    cell.setForeground(QColor(color_hex))
                    f = cell.font()
                    f.setBold(True)
                    cell.setFont(f)
                self.table.setItem(row_idx, col_idx, cell)

            action_widget = QWidget()
            action_widget.setObjectName("TransparentContainer")
            action_lay = QHBoxLayout(action_widget)
            action_lay.setContentsMargins(4, 4, 4, 4)
            action_lay.setSpacing(6)
            action_lay.setAlignment(Qt.AlignCenter)

            btn_edit = QPushButton("✏️")
            btn_edit.setObjectName("IconActionButton")
            btn_edit.setToolTip(tr("btn_edit", lang))
            btn_edit.setCursor(Qt.PointingHandCursor)
            btn_edit.clicked.connect(lambda _=False, obj=item: self._start_edit(obj))

            btn_del = QPushButton("🗑️")
            btn_del.setObjectName("IconDangerButton")
            btn_del.setToolTip(tr("btn_delete", lang))
            btn_del.setCursor(Qt.PointingHandCursor)
            btn_del.clicked.connect(lambda _=False, iid=item_id: self.on_delete_item(iid))

            action_lay.addWidget(btn_edit)
            action_lay.addWidget(btn_del)
            self.table.setCellWidget(row_idx, 5, action_widget)
