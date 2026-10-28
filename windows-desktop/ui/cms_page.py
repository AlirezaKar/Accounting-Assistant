"""
CMS (Content Management System) Page for the PySide6 Windows Desktop App.
Allows users to add, edit, and delete custom Expense Categories, Income Categories,
Bank Cards/Accounts, Priority/Necessity Levels, Saved Merchants, Saved Tags,
and Quick Transaction Titles — with an optional Icon & Color selector.
"""

from typing import Any, Callable, Dict, List, Optional

from PySide6.QtCore import Qt
from PySide6.QtGui import QColor
from PySide6.QtWidgets import (
    QComboBox,
    QFormLayout,
    QFrame,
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

from core.i18n import (
    CMS_COLOR_CHOICES,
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

        # 4. Icon (Optional) + Color
        icon_color_row = QHBoxLayout()
        icon_color_row.setSpacing(12)

        self.icon_combo = QComboBox()
        self.icon_combo.setEditable(True)
        self.icon_combo.setMinimumWidth(200)
        icon_color_row.addWidget(self.icon_combo, stretch=1)

        self.lbl_color = QLabel()
        icon_color_row.addWidget(self.lbl_color)

        self.color_combo = QComboBox()
        self.color_combo.setMinimumWidth(190)
        icon_color_row.addWidget(self.color_combo, stretch=1)

        grid_form.addRow(self._make_form_label("lbl_icon"), icon_color_row)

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

        cur_icon = self.icon_combo.currentData()
        if cur_icon is None:
            cur_icon = ""
        self.icon_combo.clear()
        for ic in CMS_ICON_CHOICES:
            display = tr("cms_icon_optional_none", lang) if ic == "" else f"{ic}"
            self.icon_combo.addItem(display, ic)
        ic_idx = self.icon_combo.findData(cur_icon)
        if ic_idx >= 0:
            self.icon_combo.setCurrentIndex(ic_idx)

        cur_color = self.color_combo.currentData() or "#10B981"
        self.color_combo.clear()
        for c_item in CMS_COLOR_CHOICES:
            self.color_combo.addItem(c_item[lang], c_item["hex"])
        col_idx = self.color_combo.findData(cur_color)
        if col_idx >= 0:
            self.color_combo.setCurrentIndex(col_idx)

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
        self._populate_table()

    def _change_subpage(self, index: int) -> None:
        if self._updating_ui or index < 0:
            return
        self._cancel_edit()
        self.search_input.clear()
        group = CMS_GROUPS[index]
        self.group_combo.setCurrentIndex(self.group_combo.findData(group))
        self.filter_group_combo.setCurrentIndex(self.filter_group_combo.findData(group))
        self._populate_table()

    def _get_selected_icon(self) -> str:
        idx = self.icon_combo.currentIndex()
        txt = self.icon_combo.currentText().strip()
        none_lbl = tr("cms_icon_optional_none", self.lang)
        if txt == none_lbl or (idx == 0 and txt == none_lbl):
            return ""
        data_val = self.icon_combo.currentData()
        if data_val is not None and txt == str(data_val):
            return str(data_val).strip()
        return txt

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
        icon = self._get_selected_icon()
        color = self.color_combo.currentData() or "#6366F1"

        payload: Dict[str, Any] = {
            "group_type": group_type,
            "name_fa": name_fa,
            "name_en": name_en,
            "icon": icon,
            "color": color,
        }
        if self.editing_item:
            payload["id"] = self.editing_item["id"]
            payload["code"] = self.editing_item.get("code", "")

        self.editing_item = None
        self.btn_cancel_edit.setVisible(False)
        self.name_fa_input.clear()
        self.name_en_input.clear()
        self.icon_combo.setCurrentIndex(0)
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

        ic = (item.get("icon") or "").strip()
        ic_idx = self.icon_combo.findData(ic)
        if ic_idx >= 0:
            self.icon_combo.setCurrentIndex(ic_idx)
        else:
            self.icon_combo.setEditText(ic)

        col_idx = self.color_combo.findData(item.get("color", "#6366F1"))
        if col_idx >= 0:
            self.color_combo.setCurrentIndex(col_idx)

        self.name_fa_input.setFocus()

    def _cancel_edit(self) -> None:
        self.editing_item = None
        self.lbl_form_header.setText(tr("cms_add_header", self.lang))
        self.btn_submit.setText(tr("cms_btn_add", self.lang))
        self.btn_cancel_edit.setVisible(False)
        self.name_fa_input.clear()
        self.name_en_input.clear()
        self.icon_combo.setCurrentIndex(0)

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
