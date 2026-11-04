"""
Dark & Light Mode Qt Style Sheets (QSS) and Color Palettes for the PySide6 Windows Desktop App.
Uses Vazir and B Nazanin for Persian typography and enforces consistent background colors
across QMainWindow, QScrollArea viewports, QStackedWidget, and page containers.
"""

from typing import Dict

PALETTES: Dict[str, Dict[str, str]] = {
    "dark": {
        "bg_main": "#0B1120",
        "bg_sidebar": "#0F172A",
        "bg_card": "#1E293B",
        "bg_card_hover": "#263449",
        "bg_banner": "#172554",
        "bg_input": "#0F172A",
        "border": "#334155",
        "text_primary": "#F8FAFC",
        "text_secondary": "#94A3B8",
        "text_muted": "#64748B",
        "accent": "#6366F1",
        "accent_hover": "#4F46E5",
        "income": "#10B981",
        "income_bg": "#064E3B",
        "expense": "#F43F5E",
        "expense_bg": "#881337",
        "warning": "#F59E0B",
        "table_alt": "#162032",
    },
    "light": {
        "bg_main": "#F1F5F9",
        "bg_sidebar": "#FFFFFF",
        "bg_card": "#FFFFFF",
        "bg_card_hover": "#F8FAFC",
        "bg_banner": "#EEF2FF",
        "bg_input": "#F8FAFC",
        "border": "#CBD5E1",
        "text_primary": "#0F172A",
        "text_secondary": "#475569",
        "text_muted": "#64748B",
        "accent": "#4F46E5",
        "accent_hover": "#4338CA",
        "income": "#059669",
        "income_bg": "#D1FAE5",
        "expense": "#E11D48",
        "expense_bg": "#FFE4E6",
        "warning": "#D97706",
        "table_alt": "#F8FAFC",
    },
}


def get_palette(theme: str = "dark") -> Dict[str, str]:
    return PALETTES.get(theme, PALETTES["dark"])


def apply_qt_palette(target, theme: str = "dark") -> None:
    """
    Apply a native QPalette matching the active theme ('dark' or 'light')
    so QScrollArea viewports, dialogs, and unstyled child QWidgets never
    fall back to a reversed OS system background color.
    """
    try:
        from PySide6.QtGui import QColor, QPalette

        p = get_palette(theme)
        pal = QPalette()
        bg_main = QColor(p["bg_main"])
        bg_card = QColor(p["bg_card"])
        bg_input = QColor(p["bg_input"])
        txt_pri = QColor(p["text_primary"])
        txt_sec = QColor(p["text_secondary"])
        accent = QColor(p["accent"])
        white = QColor("#FFFFFF")

        pal.setColor(QPalette.Window, bg_main)
        pal.setColor(QPalette.WindowText, txt_pri)
        pal.setColor(QPalette.Base, bg_input)
        pal.setColor(QPalette.AlternateBase, QColor(p["table_alt"]))
        pal.setColor(QPalette.ToolTipBase, bg_card)
        pal.setColor(QPalette.ToolTipText, txt_pri)
        pal.setColor(QPalette.Text, txt_pri)
        pal.setColor(QPalette.Button, bg_card)
        pal.setColor(QPalette.ButtonText, txt_pri)
        pal.setColor(QPalette.BrightText, white)
        pal.setColor(QPalette.Highlight, accent)
        pal.setColor(QPalette.HighlightedText, white)
        if hasattr(QPalette, "PlaceholderText"):
            pal.setColor(QPalette.PlaceholderText, txt_sec)

        target.setPalette(pal)
    except Exception:
        pass


def get_stylesheet(theme: str = "dark", font_choice: str = "vazir_nazanin") -> str:
    p = get_palette(theme)
    if font_choice == "b_nazanin":
        font_family = '"B Nazanin", "Vazir", "Vazirmatn", "Tahoma", sans-serif'
        base_size = "15px"
    elif font_choice == "vazir":
        font_family = '"Vazir", "Vazirmatn", "B Nazanin", "Tahoma", sans-serif'
        base_size = "13.5px"
    else:
        font_family = '"Vazir", "Vazirmatn", "B Nazanin", "Tahoma", sans-serif'
        base_size = "14px"

    return f"""
    QMainWindow,
    QDialog,
    QMessageBox,
    QStackedWidget,
    QScrollArea,
    QScrollArea > QWidget,
    QScrollArea > QWidget > QWidget,
    QWidget#CentralWidget,
    QWidget#ScrollViewport,
    QWidget#PageContainer {{
        background-color: {p['bg_main']};
        color: {p['text_primary']};
        font-family: {font_family};
        font-size: {base_size};
        border: none;
    }}

    QWidget {{
        color: {p['text_primary']};
        font-family: {font_family};
        font-size: {base_size};
    }}

    QWidget#TransparentContainer,
    QLabel,
    QCheckBox {{
        background-color: transparent;
    }}

    /* Sidebar */
    QFrame#Sidebar {{
        background-color: {p['bg_sidebar']};
        border-left: 1px solid {p['border']};
        border-right: 1px solid {p['border']};
    }}

    QLabel#AppLogoTitle {{
        font-size: 18px;
        font-weight: bold;
        color: {p['text_primary']};
        background-color: transparent;
    }}

    QLabel#AppLogoSubtitle {{
        font-size: 11.5px;
        color: {p['text_secondary']};
        background-color: transparent;
    }}

    /* Profile switcher in the sidebar */
    QFrame#ProfileBox {{
        background-color: {p['bg_card']};
        border: 1px solid {p['border']};
        border-radius: 12px;
    }}

    QPushButton#ProfileBox:hover {{
        background-color: {p['bg_card_hover']};
    }}

    QLabel#ProfileName {{
        color: {p['text_primary']};
        font-size: 13px;
        font-weight: 700;
        background-color: transparent;
    }}

    QLabel#ProfileMeta {{
        color: {p['text_muted']};
        font-size: 11px;
        background-color: transparent;
    }}

    /* Motivation card badge chips */
    QLabel#BadgeChip {{
        background-color: {p['bg_card_hover']};
        color: {p['text_primary']};
        border: 1px solid {p['border']};
        border-radius: 11px;
        padding: 4px 10px;
        font-size: 12px;
        font-weight: 600;
    }}

    /* Closable notice: the ✕ must not inherit the 14px button padding. */
    QPushButton#NoticeCloseButton {{
        background-color: transparent;
        color: {p['text_muted']};
        border: none;
        padding: 0px;
        font-size: 13px;
        font-weight: 700;
    }}

    QPushButton#NoticeCloseButton:hover {{
        color: {p['text_primary']};
        background-color: {p['bg_card_hover']};
        border-radius: 10px;
    }}

    QPushButton#ProfileSwitchButton {{
        background-color: transparent;
        color: {p['text_secondary']};
        border: 1px solid {p['border']};
        border-radius: 12px;
        /* the generic button padding (14px a side) would clip this 24px button */
        padding: 0px;
        font-size: 12px;
    }}

    QPushButton#ProfileSwitchButton:hover {{
        background-color: {p['bg_card_hover']};
        color: {p['text_primary']};
    }}

    QPushButton#NavButton {{
        background-color: transparent;
        color: {p['text_secondary']};
        border: none;
        border-radius: 10px;
        padding: 11px 16px;
        text-align: left;
        font-size: 14px;
        font-weight: 600;
    }}

    QPushButton#NavButton:hover {{
        background-color: {p['bg_card_hover']};
        color: {p['text_primary']};
    }}

    QPushButton#NavButton[active="true"] {{
        background-color: {p['accent']};
        color: #FFFFFF;
    }}

    /* Cards & Banners */
    QFrame#Card {{
        background-color: {p['bg_card']};
        border: 1px solid {p['border']};
        border-radius: 14px;
    }}

    QFrame#BannerCard {{
        background-color: {p['bg_banner']};
        border: 1px solid {p['accent']};
        border-radius: 12px;
    }}

    QLabel#DynamicDateLabel {{
        font-family: "B Nazanin", "Vazir", "Vazirmatn", sans-serif;
        font-size: 14.5px;
        font-weight: bold;
        color: {p['text_primary']};
        background-color: transparent;
    }}

    QLabel#CardTitle {{
        font-size: 13px;
        font-weight: 600;
        color: {p['text_secondary']};
        background-color: transparent;
    }}

    QLabel#KpiValue {{
        font-family: "B Nazanin", "Vazir", "Vazirmatn", sans-serif;
        font-size: 23px;
        font-weight: bold;
        color: {p['text_primary']};
        background-color: transparent;
    }}

    QLabel#KpiValueIncome {{
        font-family: "B Nazanin", "Vazir", "Vazirmatn", sans-serif;
        font-size: 23px;
        font-weight: bold;
        color: {p['income']};
        background-color: transparent;
    }}

    QLabel#KpiValueExpense {{
        font-family: "B Nazanin", "Vazir", "Vazirmatn", sans-serif;
        font-size: 23px;
        font-weight: bold;
        color: {p['expense']};
        background-color: transparent;
    }}

    QLabel#KpiValueMicro {{
        font-family: "B Nazanin", "Vazir", "Vazirmatn", sans-serif;
        font-size: 23px;
        font-weight: bold;
        color: {p['warning']};
        background-color: transparent;
    }}

    QLabel#SectionHeader {{
        font-size: 16px;
        font-weight: bold;
        color: {p['text_primary']};
        background-color: transparent;
    }}

    QLabel#PageTitle {{
        font-size: 22px;
        font-weight: bold;
        color: {p['text_primary']};
        background-color: transparent;
    }}

    QLabel#PageSubtitle {{
        font-size: 13px;
        color: {p['text_secondary']};
        background-color: transparent;
    }}

    QLabel#WordsPreview {{
        font-size: 13px;
        font-weight: 600;
        color: {p['income']};
        padding: 4px 2px;
        background-color: transparent;
    }}

    /* Buttons */
    QPushButton {{
        background-color: {p['bg_card']};
        color: {p['text_primary']};
        border: 1px solid {p['border']};
        border-radius: 9px;
        padding: 8px 14px;
        font-weight: 600;
    }}

    QPushButton:hover {{
        background-color: {p['bg_card_hover']};
        border-color: {p['accent']};
    }}

    QPushButton#PrimaryButton {{
        background-color: {p['accent']};
        color: #FFFFFF;
        border: none;
        padding: 9px 18px;
    }}

    QPushButton#PrimaryButton:hover {{
        background-color: {p['accent_hover']};
    }}

    QPushButton#IncomeButton {{
        background-color: {p['income']};
        color: #FFFFFF;
        border: none;
        padding: 9px 16px;
    }}

    QPushButton#ExpenseButton {{
        background-color: {p['expense']};
        color: #FFFFFF;
        border: none;
        padding: 9px 16px;
    }}

    QPushButton#DangerButton {{
        background-color: transparent;
        color: {p['expense']};
        border: 1px solid {p['expense']};
        padding: 8px 14px;
    }}

    QPushButton#DangerButton:hover {{
        background-color: {p['expense']};
        color: #FFFFFF;
    }}

    /* Compact Icon-Only Action Buttons for Table Rows */
    QPushButton#IconActionButton {{
        background-color: {p['bg_input']};
        border: 1px solid {p['border']};
        border-radius: 8px;
        padding: 2px;
        min-width: 30px;
        max-width: 30px;
        min-height: 30px;
        max-height: 30px;
        font-size: 13px;
    }}

    QPushButton#IconActionButton:hover {{
        border-color: {p['accent']};
    }}

    QPushButton#IconDangerButton {{
        background-color: {p['bg_input']};
        border: 1px solid {p['border']};
        border-radius: 8px;
        padding: 2px;
        min-width: 30px;
        max-width: 30px;
        min-height: 30px;
        max-height: 30px;
        font-size: 13px;
    }}

    QPushButton#IconDangerButton:hover {{
        border-color: {p['expense']};
        background-color: {p['expense']};
        color: #FFFFFF;
    }}

    /* Inputs */
    QLineEdit, QComboBox, QTextEdit, QDoubleSpinBox {{
        background-color: {p['bg_input']};
        color: {p['text_primary']};
        border: 1px solid {p['border']};
        border-radius: 9px;
        padding: 8px 12px;
        selection-background-color: {p['accent']};
    }}

    QLineEdit:focus, QComboBox:focus, QTextEdit:focus {{
        border: 1.5px solid {p['accent']};
    }}

    QComboBox::drop-down {{
        border: none;
        width: 24px;
    }}

    QComboBox QAbstractItemView {{
        background-color: {p['bg_card']};
        color: {p['text_primary']};
        border: 1px solid {p['border']};
        selection-background-color: {p['accent']};
        selection-color: #FFFFFF;
    }}

    QCheckBox {{
        spacing: 8px;
        color: {p['text_primary']};
        font-weight: 600;
    }}

    QCheckBox::indicator {{
        width: 18px;
        height: 18px;
        border-radius: 5px;
        border: 1px solid {p['border']};
        background-color: {p['bg_input']};
    }}

    QCheckBox::indicator:checked {{
        background-color: {p['accent']};
        border-color: {p['accent']};
    }}

    /* Tables */
    QTableWidget {{
        background-color: {p['bg_card']};
        alternate-background-color: {p['table_alt']};
        color: {p['text_primary']};
        border: 1px solid {p['border']};
        border-radius: 12px;
        gridline-color: {p['border']};
        selection-background-color: {p['accent']};
        selection-color: #FFFFFF;
        font-family: "B Nazanin", "Vazir", "Vazirmatn", sans-serif;
        font-size: 14.5px;
    }}

    QHeaderView::section {{
        background-color: {p['bg_sidebar']};
        color: {p['text_secondary']};
        font-weight: bold;
        padding: 11px 8px;
        border: none;
        border-bottom: 1px solid {p['border']};
    }}

    /* Progress Bar */
    QProgressBar {{
        background-color: {p['bg_input']};
        border: 1px solid {p['border']};
        border-radius: 8px;
        height: 18px;
        text-align: center;
        color: {p['text_primary']};
        font-weight: bold;
    }}

    QProgressBar::chunk {{
        background-color: {p['accent']};
        border-radius: 7px;
    }}

    QScrollBar:vertical {{
        background: {p['bg_main']};
        width: 10px;
        margin: 0px;
        border-radius: 5px;
    }}

    QScrollBar::handle:vertical {{
        background: {p['border']};
        min-height: 24px;
        border-radius: 5px;
    }}

    /* CMS: any icon, any colour. The presets are a palette to reach for, not a
       menu that has to be opened, so they read as swatches rather than buttons. */
    QPushButton#IconChoiceButton {{
        background-color: {p['bg_input']};
        border: 1px solid {p['border']};
        border-radius: 7px;
        font-size: 15px;
        padding: 0px;
    }}

    QPushButton#IconChoiceButton:hover {{
        border-color: {p['accent']};
    }}

    QPushButton#IconChoiceButton:checked {{
        border: 2px solid {p['accent']};
        background-color: {p['bg_card']};
    }}

    QPushButton#ColorChoiceButton {{
        border: 2px solid transparent;
        border-radius: 14px;
    }}

    QPushButton#ColorChoiceButton:checked {{
        border: 2px solid {p['text_primary']};
    }}

    QPushButton#CmsColorSwatch {{
        border: 1px solid {p['border']};
        border-radius: 8px;
    }}

    QLabel#CmsIconPreview {{
        background-color: {p['bg_input']};
        border: 1px solid {p['border']};
        border-radius: 8px;
        font-size: 20px;
        color: {p['text_primary']};
    }}

    QLabel#FieldCaption {{
        color: {p['text_secondary']};
        font-size: 11px;
        padding: 0px;
    }}

    QLabel#FieldError {{
        color: {p['expense']};
        font-size: 11px;
    }}

    QLabel#AppVersion {{
        color: {p['text_muted']};
        font-size: 11px;
        padding-top: 6px;
    }}

    QPushButton#GhostButton {{
        background-color: transparent;
        border: 1px solid {p['border']};
        border-radius: 8px;
        color: {p['text_secondary']};
        padding: 6px 12px;
    }}

    QPushButton#GhostButton:hover {{
        border-color: {p['accent']};
        color: {p['text_primary']};
    }}
    """
