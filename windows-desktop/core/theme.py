"""
Dark & Light Mode Qt Style Sheets (QSS) and Color Palettes for the PySide6 Windows Desktop App.
Uses Vazir and B Nazanin for Persian typography.
"""

from typing import Dict

PALETTES: Dict[str, Dict[str, str]] = {
    "dark": {
        "bg_main": "#0B1120",
        "bg_sidebar": "#0F172A",
        "bg_card": "#1E293B",
        "bg_card_hover": "#263449",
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
        "bg_input": "#F8FAFC",
        "border": "#E2E8F0",
        "text_primary": "#0F172A",
        "text_secondary": "#475569",
        "text_muted": "#94A3B8",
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
    QMainWindow, QDialog, QScrollArea {{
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
    }}

    QLabel#AppLogoSubtitle {{
        font-size: 11.5px;
        color: {p['text_secondary']};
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

    /* Cards */
    QFrame#Card {{
        background-color: {p['bg_card']};
        border: 1px solid {p['border']};
        border-radius: 14px;
    }}

    QLabel#CardTitle {{
        font-size: 13px;
        font-weight: 600;
        color: {p['text_secondary']};
    }}

    QLabel#KpiValue {{
        font-family: "B Nazanin", "Vazir", "Vazirmatn", sans-serif;
        font-size: 23px;
        font-weight: bold;
        color: {p['text_primary']};
    }}

    QLabel#KpiValueIncome {{
        font-family: "B Nazanin", "Vazir", "Vazirmatn", sans-serif;
        font-size: 23px;
        font-weight: bold;
        color: {p['income']};
    }}

    QLabel#KpiValueExpense {{
        font-family: "B Nazanin", "Vazir", "Vazirmatn", sans-serif;
        font-size: 23px;
        font-weight: bold;
        color: {p['expense']};
    }}

    QLabel#SectionHeader {{
        font-size: 16px;
        font-weight: bold;
        color: {p['text_primary']};
    }}

    QLabel#PageTitle {{
        font-size: 22px;
        font-weight: bold;
        color: {p['text_primary']};
    }}

    QLabel#PageSubtitle {{
        font-size: 13px;
        color: {p['text_secondary']};
    }}

    QLabel#WordsPreview {{
        font-size: 13px;
        font-weight: 600;
        color: {p['income']};
        padding: 4px 2px;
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
        padding: 5px 10px;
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
    """
