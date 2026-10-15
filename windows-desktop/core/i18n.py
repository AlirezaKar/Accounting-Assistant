"""
Bilingual (Persian 'fa' & English 'en') translations, categories,
accounts, necessity levels, custom CMS data, and currency definitions
for the Windows Desktop App.
"""

import copy
from typing import Any, Dict, List

DEFAULT_CATEGORIES: List[Dict[str, Any]] = [
    # Expense / Purchase Categories
    {"id": "groceries", "type": "expense", "icon": "🛒", "color": "#10B981", "fa": "خوراک و سوپرمارکت", "en": "Groceries & Supermarket"},
    {"id": "restaurant", "type": "expense", "icon": "🍔", "color": "#F59E0B", "fa": "رستوران و کافه", "en": "Restaurant & Cafe"},
    {"id": "transport", "type": "expense", "icon": "🚕", "color": "#3B82F6", "fa": "حمل‌ونقل و اسنپ", "en": "Transport & Taxi/Fuel"},
    {"id": "housing_bills", "type": "expense", "icon": "🏠", "color": "#6366F1", "fa": "قبوض، شارژ و اجاره", "en": "Rent, Bills & Utilities"},
    {"id": "shopping", "type": "expense", "icon": "🛍️", "color": "#EC4899", "fa": "خرید پوشاک و لوازم", "en": "Shopping & Electronics"},
    {"id": "health", "type": "expense", "icon": "💊", "color": "#EF4444", "fa": "سلامت، دارو و درمان", "en": "Health & Medical"},
    {"id": "entertainment", "type": "expense", "icon": "🎬", "color": "#8B5CF6", "fa": "تفریح، اینترنت و اشتراک", "en": "Entertainment & Subscriptions"},
    {"id": "installments", "type": "expense", "icon": "🏦", "color": "#F97316", "fa": "اقساط، وام و بدهی", "en": "Loans & Installments"},
    {"id": "education", "type": "expense", "icon": "📚", "color": "#14B8A6", "fa": "آموزش، کتاب و دوره", "en": "Education & Books"},
    {"id": "other_expense", "type": "expense", "icon": "📦", "color": "#64748B", "fa": "سایر هزینه‌ها", "en": "Other Expenses"},
    # Income Categories
    {"id": "salary", "type": "income", "icon": "💼", "color": "#10B981", "fa": "حقوق و دستمزد", "en": "Salary & Wages"},
    {"id": "freelance", "type": "income", "icon": "💻", "color": "#3B82F6", "fa": "فریلنسری و پروژه", "en": "Freelance & Projects"},
    {"id": "investment", "type": "income", "icon": "📈", "color": "#8B5CF6", "fa": "سود سرمایه‌گذاری و بانکی", "en": "Investment & Interest"},
    {"id": "sales", "type": "income", "icon": "🏷️", "color": "#F59E0B", "fa": "فروش کالا یا خدمات", "en": "Sales & Business"},
    {"id": "gift", "type": "income", "icon": "🎁", "color": "#EC4899", "fa": "هدیه و پاداش", "en": "Gifts & Bonuses"},
    {"id": "other_income", "type": "income", "icon": "✨", "color": "#14B8A6", "fa": "سایر درآمدها", "en": "Other Income"},
]

DEFAULT_ACCOUNTS: List[Dict[str, str]] = [
    {"id": "main_card", "icon": "💳", "color": "#6366F1", "fa": "کارت بانکی اصلی", "en": "Main Bank Card"},
    {"id": "savings_card", "icon": "🏦", "color": "#10B981", "fa": "کارت پس‌انداز", "en": "Savings Account"},
    {"id": "cash_wallet", "icon": "💵", "color": "#F59E0B", "fa": "کیف پول / نقدی", "en": "Cash Wallet"},
    {"id": "secondary_card", "icon": "💳", "color": "#3B82F6", "fa": "کارت بانکی دوم", "en": "Secondary Card"},
    {"id": "crypto_forex", "icon": "🌍", "color": "#8B5CF6", "fa": "حساب ارزی / طلا", "en": "FX / Gold Wallet"},
]

DEFAULT_NECESSITY_LEVELS: List[Dict[str, str]] = [
    {"id": "essential", "icon": "✅", "color": "#10B981", "fa": "ضروری (نیاز اصلی)", "en": "Essential (Need)"},
    {"id": "optional", "icon": "🎯", "color": "#F59E0B", "fa": "غیرضروری (خواسته/تفریحی)", "en": "Optional (Want)"},
    {"id": "savings", "icon": "💎", "color": "#6366F1", "fa": "پس‌انداز / سرمایه‌گذاری", "en": "Savings / Investment"},
]

DEFAULT_MERCHANTS: List[Dict[str, str]] = [
    {"id": "digikala", "icon": "🛍️", "color": "#EF4444", "fa": "دیجی‌کالا", "en": "Digikala"},
    {"id": "hyperstar", "icon": "🛒", "color": "#10B981", "fa": "هایپراستار / سوپرمارکت", "en": "Hyperstar / Supermarket"},
    {"id": "snapp", "icon": "🚕", "color": "#3B82F6", "fa": "اسنپ / تپسی", "en": "Snapp / Ride"},
    {"id": "cafe_rest", "icon": "☕", "color": "#F59E0B", "fa": "کافه و رستوران", "en": "Cafe & Restaurant"},
    {"id": "employer", "icon": "🏢", "color": "#6366F1", "fa": "کارفرما / شرکت", "en": "Employer / Client"},
]

DEFAULT_TAGS: List[Dict[str, str]] = [
    {"id": "tag_monthly", "icon": "📅", "color": "#6366F1", "fa": "ماهانه", "en": "monthly"},
    {"id": "tag_home", "icon": "🏠", "color": "#10B981", "fa": "خانه", "en": "home"},
    {"id": "tag_work", "icon": "💼", "color": "#3B82F6", "fa": "کاری", "en": "work"},
    {"id": "tag_installment", "icon": "🏦", "color": "#F97316", "fa": "قسط", "en": "installment"},
    {"id": "tag_urgent", "icon": "⚡", "color": "#EF4444", "fa": "فوری", "en": "urgent"},
]

DEFAULT_QUICK_TITLES: List[Dict[str, str]] = [
    {"id": "title_groceries", "icon": "🛒", "color": "#10B981", "fa": "خرید هفتگی سوپرمارکت", "en": "Weekly Groceries"},
    {"id": "title_rent", "icon": "🏠", "color": "#6366F1", "fa": "اجاره خانه و شارژ ساختمان", "en": "Monthly Rent & Bills"},
    {"id": "title_taxi", "icon": "🚕", "color": "#3B82F6", "fa": "هزینه تردد و بنزین", "en": "Transport & Fuel"},
    {"id": "title_salary", "icon": "💼", "color": "#10B981", "fa": "حقوق و دستمزد ماهانه", "en": "Monthly Salary"},
]

# Active runtime lists (mutated in-place by sync_cms_lists so all UI modules stay synced)
CATEGORIES: List[Dict[str, Any]] = copy.deepcopy(DEFAULT_CATEGORIES)
ACCOUNTS: List[Dict[str, str]] = copy.deepcopy(DEFAULT_ACCOUNTS)
NECESSITY_LEVELS: List[Dict[str, str]] = copy.deepcopy(DEFAULT_NECESSITY_LEVELS)
CUSTOM_MERCHANTS: List[Dict[str, str]] = copy.deepcopy(DEFAULT_MERCHANTS)
CUSTOM_TAGS: List[Dict[str, str]] = copy.deepcopy(DEFAULT_TAGS)
CUSTOM_TITLES: List[Dict[str, str]] = copy.deepcopy(DEFAULT_QUICK_TITLES)

CMS_ICON_CHOICES: List[str] = [
    "",
    "🛒", "🍔", "☕", "🚕", "🚗", "⛽", "🏠", "🛍️", "💊", "🏥",
    "🎬", "🎮", "🏦", "📚", "🎓", "📦", "💼", "💻", "📈", "🏷️",
    "🎁", "✨", "💳", "💵", "🌍", "🪙", "🎯", "✈️", "💍", "🛡️",
    "📱", "🔧", "🐾", "🏋️", "🎨", "⚡", "🧾", "🏢", "✅", "📌",
]

CMS_COLOR_CHOICES: List[Dict[str, str]] = [
    {"hex": "#10B981", "fa": "سبز زمردی (#10B981)", "en": "Emerald (#10B981)"},
    {"hex": "#6366F1", "fa": "نیلی / بنفش (#6366F1)", "en": "Indigo (#6366F1)"},
    {"hex": "#3B82F6", "fa": "آبی (#3B82F6)", "en": "Blue (#3B82F6)"},
    {"hex": "#F59E0B", "fa": "نارنجی طلایی (#F59E0B)", "en": "Amber (#F59E0B)"},
    {"hex": "#EF4444", "fa": "قرمز (#EF4444)", "en": "Red (#EF4444)"},
    {"hex": "#EC4899", "fa": "صورتی (#EC4899)", "en": "Pink (#EC4899)"},
    {"hex": "#8B5CF6", "fa": "بنفش (#8B5CF6)", "en": "Purple (#8B5CF6)"},
    {"hex": "#14B8A6", "fa": "فیروزه‌ای (#14B8A6)", "en": "Teal (#14B8A6)"},
    {"hex": "#F97316", "fa": "نارنجی تند (#F97316)", "en": "Orange (#F97316)"},
    {"hex": "#64748B", "fa": "خاکستری (#64748B)", "en": "Slate (#64748B)"},
]

DEFAULT_CURRENCIES: List[Dict[str, Any]] = [
    {"code": "USD", "symbol": "$", "flag": "🇺🇸", "fa": "دلار آمریکا (بازار آزاد)", "en": "US Dollar (Open Market)", "rate_toman": 92500.0},
    {"code": "EUR", "symbol": "€", "flag": "🇪🇺", "fa": "یورو اروپا", "en": "Euro", "rate_toman": 100400.0},
    {"code": "GBP", "symbol": "£", "flag": "🇬🇧", "fa": "پوند انگلیس", "en": "British Pound", "rate_toman": 119800.0},
    {"code": "TRY", "symbol": "₺", "flag": "🇹🇷", "fa": "لیر ترکیه", "en": "Turkish Lira", "rate_toman": 2680.0},
    {"code": "AED", "symbol": "د.إ", "flag": "🇦🇪", "fa": "درهم امارات", "en": "UAE Dirham", "rate_toman": 25200.0},
    {"code": "CAD", "symbol": "C$", "flag": "🇨🇦", "fa": "دلار کانادا", "en": "Canadian Dollar", "rate_toman": 66200.0},
    {"code": "JPY", "symbol": "¥", "flag": "🇯🇵", "fa": "ین ژاپن (هر ۱ ین)", "en": "Japanese Yen (1 JPY)", "rate_toman": 615.0},
    {"code": "CNY", "symbol": "¥", "flag": "🇨🇳", "fa": "یوان چین", "en": "Chinese Yuan", "rate_toman": 12850.0},
    {"code": "GOLD18", "symbol": "g", "flag": "🪙", "fa": "گرم طلای ۱۸ عیار", "en": "18K Gold (1 Gram)", "rate_toman": 6450000.0},
]

TRANSLATIONS: Dict[str, Dict[str, str]] = {
    "fa": {
        "app_title": "دستیار حسابداری شخصی",
        "app_subtitle": "مدیریت هوشمند خریدها، درآمدها، اهداف بودجه و تبدیل ارز (تومان)",
        "nav_dashboard": "📊  داشبورد خلاصه",
        "nav_transactions": "🧾  تراکنش‌ها (خرید و درآمد)",
        "nav_converter": "💱  مبدل ارز و طلا",
        "nav_analytics": "🎯  اهداف، بودجه و گزارش‌ها",
        "nav_cms": "🗂️  مدیریت دسته‌بندی و داده‌ها (CMS)",
        "nav_settings": "⚙️  تنظیمات و پشتیبان‌گیری",
        "btn_add_expense": "➖ ثبت خرید / هزینه",
        "btn_add_income": "➕ ثبت درآمد جدید",
        "btn_theme_dark": "🌙 تغییر به حالت تیره (Dark)",
        "btn_theme_light": "☀️ تغییر به حالت روشن (Light)",
        "lbl_current_theme_dark": "تم فعلی: حالت تیره 🌙",
        "lbl_current_theme_light": "تم فعلی: حالت روشن ☀️",
        "btn_lang": "🌐 English",
        "kpi_balance": "موجودی خالص کل",
        "kpi_income": "کل درآمدها",
        "kpi_expense": "کل خریدها و هزینه‌ها",
        "kpi_savings_rate": "نرخ پس‌انداز",
        "kpi_tx_count": "تعداد تراکنش‌ها",
        "budget_title": "وضعیت کلی پروژه‌ها و اهداف مالی",
        "budget_spent": "جمع مبالغ اختصاص‌یافته:",
        "budget_limit": "مبلغ هدف:",
        "budget_remaining": "باقی‌مانده تا تکمیل هدف:",
        "budget_over": "هدف تکمیل شد! 🎉",
        "dash_customize_btn": "⚙️ سفارشی‌سازی داشبورد",
        "dash_customize_title": "⚙️ سفارشی‌سازی صفحه داشبورد (Overview)",
        "dash_select_goal_lbl": "هدف بودجه نمایشی در داشبورد:",
        "dash_all_goals_opt": "🎯 همه اهداف مالی (مجموع کل پروژه‌ها)",
        "dash_show_kpis": "نمایش کارت‌های شاخص کلیدی (موجودی، درآمد، هزینه، نرخ پس‌انداز)",
        "dash_show_budget": "نمایش کارت پیشرفت هدف بودجه انتخابی",
        "dash_show_charts": "نمایش نمودارهای دایره‌ای دسته‌بندی و جریان نقدی",
        "dash_show_recent": "نمایش جدول آخرین تراکنش‌ها",
        "dash_recent_limit": "تعداد آخرین تراکنش‌های نمایشی:",
        "dash_btn_add_goal_entry": "➕ افزودن مبلغ به هدف",
        "btn_update_data": "🔄 بروزرسانی داده‌ها و تاریخ روز",
        "btn_quick_refresh": "🔄 بروزرسانی تاریخ و آمار",
        "settings_update_card_title": "بروزرسانی پویا (Dynamic) داده‌ها، آمار داشبورد و تاریخ روز",
        "settings_update_card_desc": "با زدن دکمه زیر، تاریخ روز (شمسی و میلادی)، آمار داشبورد، دسته‌بندی‌ها و داده‌های تراکنش‌ها به صورت آنی همگام‌سازی و بروزرسانی می‌شوند.",
        "msg_data_updated": "تمام داده‌ها، آمار صفحه داشبورد و تاریخ روز با موفقیت بروزرسانی شدند!",
        "lbl_last_updated": "آخرین بروزرسانی:",
        "chart_category_title": "سهم دسته‌بندی‌های هزینه",
        "chart_cashflow_title": "مقایسه درآمد و هزینه",
        "recent_transactions": "آخرین تراکنش‌ها (برای مشاهده جزئیات روی عنوان کلیک کنید)",
        "view_all": "مشاهده همه تراکنش‌ها",
        "col_date": "تاریخ",
        "col_type": "نوع",
        "col_title": "عنوان (کلیک برای جزئیات 🔍)",
        "col_category": "دسته‌بندی",
        "col_account": "حساب / کارت",
        "col_merchant": "فروشنده / طرف حساب",
        "col_necessity": "اولویت",
        "col_amount": "مبلغ (تومان)",
        "col_actions": "عملیات",
        "type_expense": "خرید / هزینه",
        "type_income": "درآمد",
        "filter_all_types": "همه انواع (خرید و درآمد)",
        "filter_all_categories": "همه دسته‌بندی‌ها",
        "filter_all_accounts": "همه کارت‌ها و حساب‌ها",
        "search_placeholder": "جستجو در عنوان، فروشنده، یادداشت یا برچسب...",
        "click_title_hint": "💡 نکته: برای مشاهده جزئیات کامل هر تراکنش (فروشنده، برچسب‌ها، یادداشت و مبلغ به حروف)، روی «عنوان» آن کلیک کنید.",
        "tx_detail_dialog_title": "🔍 جزئیات کامل تراکنش",
        "btn_edit": "ویرایش",
        "btn_delete": "حذف",
        "btn_export_csv": "خروجی اکسل (CSV)",
        "btn_export_json": "پشتیبان‌گیری (JSON)",
        "btn_import_json": "بازیابی فایل پشتیبان",
        "dlg_add_title": "ثبت تراکنش جدید",
        "dlg_edit_title": "ویرایش تراکنش",
        "lbl_type": "نوع تراکنش:",
        "lbl_title": "عنوان خرید یا درآمد:",
        "ph_title": "مثلاً: خرید هفتگی سوپرمارکت، پروژه طراحی، کافه...",
        "lbl_quick_title_pick": "انتخاب از عنوان‌های آماده:",
        "lbl_amount": "مبلغ به تومان:",
        "ph_amount": "مثلاً: 250000",
        "lbl_category": "دسته‌بندی:",
        "btn_quick_add_cat": "➕ دسته جدید",
        "lbl_account": "کارت / روش پرداخت:",
        "lbl_merchant": "فروشنده / محل خرید / واریزکننده:",
        "ph_merchant": "انتخاب از لیست یا تایپ نام فروشنده (دیجی‌کالا، اسنپ...)",
        "lbl_date": "تاریخ (شمسی یا میلادی):",
        "btn_today": "امروز",
        "lbl_necessity": "نوع نیاز / اولویت:",
        "lbl_tags": "برچسب‌ها (با کاما جدا کنید):",
        "ph_tags": "مثلاً: ماهانه, خانه, قسط",
        "lbl_quick_tag_pick": "افزودن برچسب آماده:",
        "lbl_notes": "توضیحات و جزئیات تکمیلی:",
        "ph_notes": "شماره فاکتور، جزئیات اقلام خریداری شده، گارانتی و...",
        "btn_save": "ذخیره",
        "btn_cancel": "انصراف",
        "mul_thousand": "× هزار (+۰۰۰)",
        "mul_million": "× میلیون (+۰۰۰,۰۰۰)",
        "conv_title": "مبدل هوشمند تومان و ارزهای جهانی",
        "conv_subtitle": "تبدیل آنی تومان به دلار، یورو، لیر، ین، درهم، پوند و طلا با دریافت آنلاین نرخ روز",
        "conv_live_btn": "🌐 دریافت آنلاین آخرین نرخ روز بازار (API رایگان)",
        "conv_usd_base_lbl": "نرخ پایه دلار بازار آزاد (تومان):",
        "conv_btn_auto_calc": "⚡ محاسبه خودکار سایر ارزها از روی دلار",
        "conv_live_success": "نرخ‌های روز با موفقیت از وب‌سرویس دریافت و بروزرسانی شدند!",
        "conv_toman_to_fx": "تبدیل تومان به سایر ارزها",
        "conv_fx_to_toman": "تبدیل ارز خارجی به تومان",
        "conv_enter_toman": "مبلغ به تومان:",
        "conv_enter_fx": "مبلغ ارز خارجی:",
        "conv_select_currency": "انتخاب ارز:",
        "conv_result_toman": "معادل به تومان:",
        "conv_result_rial": "معادل به ریال:",
        "conv_rates_table": "جدول نرخ ارزها (قابل ویرایش بر اساس نرخ روز بازار)",
        "conv_col_currency": "ارز",
        "conv_col_rate": "نرخ هر واحد (تومان)",
        "conv_col_equivalent": "معادل مبلغ وارد شده",
        "conv_col_action": "عملیات",
        "conv_btn_update_rate": "ذخیره نرخ‌ها",
        "conv_btn_reset_rates": "بازنشانی نرخ‌های پیش‌فرض",
        "conv_btn_record_tx": "ثبت این مبلغ به عنوان تراکنش",
        "goals_title": "🎯 پروژه‌ها، اهداف مالی و بودجه‌بندی هدفمند",
        "goals_subtitle": "برای هر هدف یا پروژه (خرید لپ‌تاپ، سفر، پس‌انداز و...) یک هدف بسازید و مبالغ اختصاص‌یافته به آن را ثبت کنید.",
        "btn_new_goal": "➕ ایجاد پروژه / هدف جدید",
        "btn_add_goal_entry": "➕ افزودن مبلغ / داده",
        "goal_lbl_title": "عنوان پروژه یا هدف:",
        "goal_lbl_target": "مبلغ هدف کل (تومان):",
        "goal_lbl_deadline": "مهلت / تاریخ هدف:",
        "goal_lbl_notes": "توضیحات:",
        "goal_entries_header": "لیست مبالغ ثبت‌شده برای این هدف:",
        "analytics_title": "📊 تحلیل دقیق هزینه‌ها، اولویت‌ها و حساب‌ها",
        "analytics_by_cat": "تفکیک هزینه‌ها بر اساس دسته‌بندی",
        "analytics_by_necessity": "تفکیک هزینه‌ها بر اساس ضرورت (نیاز اصلی در برابر خواسته‌ها)",
        "analytics_by_account": "گردش حساب‌ها و کارت‌های بانکی",
        # CMS Page Translations
        "cms_title": "🗂️ مدیریت دسته‌بندی‌ها و داده‌های سفارشی (CMS)",
        "cms_subtitle": "افزودن، ویرایش و مدیریت دسته‌بندی‌ها (خرید و درآمد)، کارت‌های بانکی، اولویت‌ها، فروشندگان، برچسب‌ها و عنوان‌های آماده برای صفحه ثبت تراکنش",
        "cms_add_header": "➕ افزودن دسته‌بندی یا داده سفارشی جدید",
        "cms_edit_header": "✏️ ویرایش آیتم انتخاب‌شده",
        "cms_lbl_group": "بخش / نوع داده:",
        "cms_lbl_name_fa": "عنوان (فارسی / اصلی):",
        "cms_ph_name_fa": "مثلاً: کافی‌شاپ، تعمیرات خودرو، بانک سامان، قسط وام...",
        "cms_lbl_name_en": "عنوان انگلیسی (اختیاری):",
        "cms_ph_name_en": "اختیاری (در صورت خالی بودن از همان عنوان اصلی استفاده می‌شود)",
        "cms_lbl_icon": "آیکون / نماد (اختیاری):",
        "cms_icon_optional_none": "بدون آیکون (اختیاری)",
        "cms_lbl_color": "رنگ نمایشی:",
        "cms_btn_add": "➕ افزودن به لیست",
        "cms_btn_update": "💾 ذخیره ویرایش",
        "cms_btn_cancel_edit": "لغو ویرایش",
        "cms_btn_reset_defaults": "🔄 بازگردانی مقادیر پیش‌فرض",
        "cms_filter_all": "همه بخش‌ها و داده‌ها",
        "cms_group_expense_cat": "➖ دسته‌بندی خرید / هزینه",
        "cms_group_income_cat": "➕ دسته‌بندی درآمد",
        "cms_group_account": "💳 کارت بانکی / روش پرداخت",
        "cms_group_necessity": "⚖️ نوع نیاز / اولویت",
        "cms_group_merchant": "🏪 فروشنده / طرف حساب",
        "cms_group_tag": "🏷️ برچسب آماده (Tag)",
        "cms_group_quick_title": "📝 عنوان آماده تراکنش",
        "cms_col_group": "نوع داده / بخش",
        "cms_col_icon": "آیکون",
        "cms_col_name_fa": "عنوان فارسی",
        "cms_col_name_en": "عنوان انگلیسی",
        "cms_col_color": "رنگ",
        "cms_col_actions": "عملیات",
        "settings_title": "تنظیمات برنامه، فونت و همگام‌سازی داده (ویندوز و آیفون)",
        "settings_appearance": "ظاهر، زبان و فونت فارسی (Vazir / B Nazanin)",
        "font_vazir_nazanin": "فونت ترکیبی (Vazir + B Nazanin)",
        "font_b_nazanin": "فونت بی نازنین (B Nazanin)",
        "font_vazir": "فونت وزیر (Vazir)",
        "settings_data_sync": "پشتیبان‌گیری و انتقال داده بین نسخه ویندوز و وب‌اپ آیفون (iOS)",
        "settings_data_desc": "فایل پشتیبان JSON شامل تراکنش‌ها، دسته‌بندی‌های سفارشی (CMS)، اهداف بودجه و نرخ ارزها کاملاً بین ویندوز و آیفون سازگار است.",
        "settings_reset_demo": "بارگذاری مجدد داده‌های نمونه آزمایشی",
        "settings_clear_all": "پاک کردن تمام اطلاعات",
        "msg_saved": "با موفقیت ذخیره شد.",
        "msg_deleted": "حذف شد.",
        "msg_confirm_delete": "آیا از حذف این مورد اطمینان دارید؟",
        "msg_invalid_amount": "لطفاً مبلغ معتبری بزرگتر از صفر وارد کنید.",
        "msg_invalid_title": "لطفاً عنوان را وارد کنید.",
        "empty_tx": "هیچ موردی یافت نشد.",
    },
    "en": {
        "app_title": "Personal Accounting Assistant",
        "app_subtitle": "Smart Personal Finance, Purchases, Incomes, Budget Goals & Toman Converter",
        "nav_dashboard": "📊  Dashboard Overview",
        "nav_transactions": "🧾  Transactions (Purchases & Income)",
        "nav_converter": "💱  Toman Currency Converter",
        "nav_analytics": "🎯  Goals, Budget & Analytics",
        "nav_cms": "🗂️  Categories & Custom Data (CMS)",
        "nav_settings": "⚙️  Settings & Backup",
        "btn_add_expense": "➖ Add Purchase / Expense",
        "btn_add_income": "➕ Add New Income",
        "btn_theme_dark": "🌙 Switch to Dark Mode",
        "btn_theme_light": "☀️ Switch to Light Mode",
        "lbl_current_theme_dark": "Current Theme: Dark Mode 🌙",
        "lbl_current_theme_light": "Current Theme: Light Mode ☀️",
        "btn_lang": "🌐 فارسی",
        "kpi_balance": "Net Balance",
        "kpi_income": "Total Income",
        "kpi_expense": "Total Purchases / Expenses",
        "kpi_savings_rate": "Savings Rate",
        "kpi_tx_count": "Total Transactions",
        "budget_title": "Budget Projects & Goals Progress",
        "budget_spent": "Saved / Allocated:",
        "budget_limit": "Target Amount:",
        "budget_remaining": "Remaining to Target:",
        "budget_over": "Goal Reached! 🎉",
        "dash_customize_btn": "⚙️ Customize Overview",
        "dash_customize_title": "⚙️ Customize Overview Page",
        "dash_select_goal_lbl": "Assigned Budget Goal on Overview:",
        "dash_all_goals_opt": "🎯 All Budget Goals (Overall Combined Progress)",
        "dash_show_kpis": "Show Key KPI Summary Cards (Balance, Income, Expense, Savings Rate)",
        "dash_show_budget": "Show Assigned Budget Goal Progress Card",
        "dash_show_charts": "Show Category Donut & Cashflow Comparison Charts",
        "dash_show_recent": "Show Recent Transactions Table",
        "dash_recent_limit": "Number of Recent Transactions to Display:",
        "dash_btn_add_goal_entry": "➕ Add Amount to Goal",
        "btn_update_data": "🔄 Update Data & Dynamic Date",
        "btn_quick_refresh": "🔄 Refresh Date & Data",
        "settings_update_card_title": "Dynamic Data, Overview Stats & Date Synchronization",
        "settings_update_card_desc": "Click below to dynamically refresh today's Shamsi/Gregorian date, recalculate all overview KPIs and goal progress, and sync custom CMS data.",
        "msg_data_updated": "All overview data, statistics, and dynamic dates have been updated!",
        "lbl_last_updated": "Last Updated:",
        "chart_category_title": "Expense Breakdown by Category",
        "chart_cashflow_title": "Income vs. Expenses",
        "recent_transactions": "Recent Transactions (Click title for full details)",
        "view_all": "View All Transactions",
        "col_date": "Date",
        "col_type": "Type",
        "col_title": "Title (Click for Details 🔍)",
        "col_category": "Category",
        "col_account": "Account / Card",
        "col_merchant": "Merchant / Payee",
        "col_necessity": "Priority",
        "col_amount": "Amount (Toman)",
        "col_actions": "Actions",
        "type_expense": "Purchase / Expense",
        "type_income": "Income",
        "filter_all_types": "All Types (Income & Expense)",
        "filter_all_categories": "All Categories",
        "filter_all_accounts": "All Cards & Accounts",
        "search_placeholder": "Search title, merchant, notes, or tags...",
        "click_title_hint": "💡 Tip: Click on any transaction's Title cell to view all details (merchant, tags, full notes, and Toman in words).",
        "tx_detail_dialog_title": "🔍 Full Transaction Details",
        "btn_edit": "Edit",
        "btn_delete": "Delete",
        "btn_export_csv": "Export Excel (CSV)",
        "btn_export_json": "Backup Data (JSON)",
        "btn_import_json": "Import JSON Backup",
        "dlg_add_title": "Add New Transaction",
        "dlg_edit_title": "Edit Transaction",
        "lbl_type": "Transaction Type:",
        "lbl_title": "Item / Transaction Title:",
        "ph_title": "e.g., Weekly Groceries, UI Design Project, Coffee...",
        "lbl_quick_title_pick": "Pick from saved titles:",
        "lbl_amount": "Amount in Toman:",
        "ph_amount": "e.g., 250000",
        "lbl_category": "Category:",
        "btn_quick_add_cat": "➕ New Category",
        "lbl_account": "Payment Method / Account:",
        "lbl_merchant": "Merchant / Store / Payer:",
        "ph_merchant": "Select from list or type merchant (Digikala, Snapp...)",
        "lbl_date": "Date (Shamsi or Gregorian):",
        "btn_today": "Today",
        "lbl_necessity": "Necessity / Priority:",
        "lbl_tags": "Tags (comma-separated):",
        "ph_tags": "e.g., monthly, home, subscription",
        "lbl_quick_tag_pick": "Add saved tag:",
        "lbl_notes": "Details & Notes:",
        "ph_notes": "Receipt number, item breakdown, warranty info...",
        "btn_save": "Save",
        "btn_cancel": "Cancel",
        "mul_thousand": "× 1,000 (+000)",
        "mul_million": "× 1,000,000 (+000,000)",
        "conv_title": "Toman ↔ World Currency & Gold Converter",
        "conv_subtitle": "Instant conversion between Iranian Toman and USD, EUR, TRY, JPY, AED, GBP, CAD, CNY & Gold",
        "conv_live_btn": "🌐 Fetch Latest Live Market Rates (Free API)",
        "conv_usd_base_lbl": "Base Open-Market USD Rate (Toman):",
        "conv_btn_auto_calc": "⚡ Auto-Calculate All from USD",
        "conv_live_success": "Latest exchange rates fetched and updated from live API!",
        "conv_toman_to_fx": "Toman → Foreign Currencies",
        "conv_fx_to_toman": "Foreign Currency → Toman",
        "conv_enter_toman": "Amount in Toman:",
        "conv_enter_fx": "Foreign Currency Amount:",
        "conv_select_currency": "Select Currency:",
        "conv_result_toman": "Equivalent in Toman:",
        "conv_result_rial": "Equivalent in Rial:",
        "conv_rates_table": "Exchange Rates Table (Editable to match daily market rates)",
        "conv_col_currency": "Currency",
        "conv_col_rate": "Rate per 1 Unit (Toman)",
        "conv_col_equivalent": "Converted Equivalent",
        "conv_col_action": "Action",
        "conv_btn_update_rate": "Save Custom Rates",
        "conv_btn_reset_rates": "Reset Default Rates",
        "conv_btn_record_tx": "Record as Transaction",
        "goals_title": "🎯 Budget Projects & Financial Goals",
        "goals_subtitle": "Create custom budget projects or goals and add entries/amounts to track progress toward each target.",
        "btn_new_goal": "➕ Create New Project / Goal",
        "btn_add_goal_entry": "➕ Add Data / Amount",
        "goal_lbl_title": "Project / Goal Title:",
        "goal_lbl_target": "Target Amount (Toman):",
        "goal_lbl_deadline": "Target Date / Deadline:",
        "goal_lbl_notes": "Notes:",
        "goal_entries_header": "Recorded Entries for this Goal:",
        "analytics_title": "📊 Detailed Spending, Priority & Account Analytics",
        "analytics_by_cat": "Spending Breakdown by Category",
        "analytics_by_necessity": "Essential Needs vs. Optional Wants Breakdown",
        "analytics_by_account": "Activity & Balance by Bank Card / Wallet",
        # CMS Page Translations
        "cms_title": "🗂️ Categories & Custom Data Manager (CMS)",
        "cms_subtitle": "Add, edit, and manage Expense/Income Categories, Bank Cards, Priority Levels, Merchants, Tags & Quick Titles for the Transaction Page",
        "cms_add_header": "➕ Add New Category or Custom Data Item",
        "cms_edit_header": "✏️ Edit Selected Item",
        "cms_lbl_group": "Data Group / Type:",
        "cms_lbl_name_fa": "Title (Persian / Primary):",
        "cms_ph_name_fa": "e.g., Coffee Shop, Car Maintenance, Saman Bank, Loan...",
        "cms_lbl_name_en": "English Title (Optional):",
        "cms_ph_name_en": "Optional (defaults to primary title if left blank)",
        "cms_lbl_icon": "Icon / Emoji (Optional):",
        "cms_icon_optional_none": "No Icon (Optional)",
        "cms_lbl_color": "Badge / Chart Color:",
        "cms_btn_add": "➕ Add Item",
        "cms_btn_update": "💾 Save Changes",
        "cms_btn_cancel_edit": "Cancel Edit",
        "cms_btn_reset_defaults": "🔄 Restore Built-in Defaults",
        "cms_filter_all": "All Data Groups",
        "cms_group_expense_cat": "➖ Expense / Purchase Category",
        "cms_group_income_cat": "➕ Income Category",
        "cms_group_account": "💳 Bank Card / Payment Account",
        "cms_group_necessity": "⚖️ Priority / Necessity Level",
        "cms_group_merchant": "🏪 Merchant / Payee",
        "cms_group_tag": "🏷️ Saved Tag",
        "cms_group_quick_title": "📝 Quick Transaction Title",
        "cms_col_group": "Data Group",
        "cms_col_icon": "Icon",
        "cms_col_name_fa": "Persian Title",
        "cms_col_name_en": "English Title",
        "cms_col_color": "Color",
        "cms_col_actions": "Actions",
        "settings_title": "App Preferences, Typography & Cross-Device Backup",
        "settings_appearance": "Appearance, Language & Persian Font (Vazir / B Nazanin)",
        "font_vazir_nazanin": "Combined (Vazir + B Nazanin)",
        "font_b_nazanin": "B Nazanin Font",
        "font_vazir": "Vazir Font",
        "settings_data_sync": "Backup & Data Transfer between Windows Desktop & iOS Web App",
        "settings_data_desc": "JSON backup files (transactions, custom CMS categories/data, budget goals & currency rates) are 100% compatible between Windows and iPhone.",
        "settings_reset_demo": "Restore Sample Demo Data",
        "settings_clear_all": "Clear All Data",
        "msg_saved": "Saved successfully.",
        "msg_deleted": "Deleted.",
        "msg_confirm_delete": "Are you sure you want to delete this item?",
        "msg_invalid_amount": "Please enter a valid amount greater than zero.",
        "msg_invalid_title": "Please enter a title.",
        "empty_tx": "No items found.",
    },
}


def tr(key: str, lang: str = "fa") -> str:
    """Translate a UI key into the requested language ('fa' or 'en')."""
    lang_dict = TRANSLATIONS.get(lang, TRANSLATIONS["fa"])
    return lang_dict.get(key, TRANSLATIONS["en"].get(key, key))


def sync_cms_lists(cms_items: List[Dict[str, Any]]) -> None:
    """
    Synchronize active runtime lists (CATEGORIES, ACCOUNTS, NECESSITY_LEVELS,
    CUSTOM_MERCHANTS, CUSTOM_TAGS, CUSTOM_TITLES) in-place from database CMS items.
    """
    cats: List[Dict[str, Any]] = []
    accs: List[Dict[str, str]] = []
    necs: List[Dict[str, str]] = []
    merchants: List[Dict[str, str]] = []
    tags: List[Dict[str, str]] = []
    titles: List[Dict[str, str]] = []

    for item in cms_items:
        gtype = item.get("group_type", "")
        code = item.get("code") or item.get("id") or ""
        fa = item.get("name_fa") or item.get("fa") or code
        en = item.get("name_en") or item.get("en") or fa
        icon = item.get("icon", "")
        color = item.get("color") or "#6366F1"

        entry = {
            "id": code,
            "cms_id": item.get("id", code),
            "icon": icon,
            "color": color,
            "fa": fa,
            "en": en,
        }
        if gtype == "expense_category":
            entry["type"] = "expense"
            cats.append(entry)
        elif gtype == "income_category":
            entry["type"] = "income"
            cats.append(entry)
        elif gtype == "account":
            accs.append(entry)
        elif gtype == "necessity":
            necs.append(entry)
        elif gtype == "merchant":
            merchants.append(entry)
        elif gtype == "tag":
            tags.append(entry)
        elif gtype == "quick_title":
            titles.append(entry)

    if cats:
        CATEGORIES[:] = cats
    if accs:
        ACCOUNTS[:] = accs
    if necs:
        NECESSITY_LEVELS[:] = necs
    CUSTOM_MERCHANTS[:] = merchants
    CUSTOM_TAGS[:] = tags
    CUSTOM_TITLES[:] = titles


def format_with_optional_icon(icon: str, label: str, with_icon: bool = True) -> str:
    clean_icon = (icon or "").strip()
    if with_icon and clean_icon:
        return f"{clean_icon}  {label}"
    return label


def get_category_meta(cat_id: str) -> Dict[str, Any]:
    for c in CATEGORIES:
        if c["id"] == cat_id:
            return c
    return {"id": cat_id, "type": "expense", "icon": "", "color": "#64748B", "fa": cat_id, "en": cat_id}


def get_category_label(cat_id: str, lang: str = "fa", with_icon: bool = True) -> str:
    meta = get_category_meta(cat_id)
    label = meta.get(lang) or meta.get("fa") or cat_id
    icon = (meta.get("icon") or "").strip()
    return f"{icon} {label}" if (with_icon and icon) else label


def get_account_meta(acc_id: str) -> Dict[str, str]:
    for a in ACCOUNTS:
        if a["id"].strip() == str(acc_id).strip():
            return a
    return {"id": acc_id, "icon": "", "color": "#6366F1", "fa": acc_id, "en": acc_id}


def get_account_label(acc_id: str, lang: str = "fa", with_icon: bool = True) -> str:
    meta = get_account_meta(acc_id)
    label = meta.get(lang) or meta.get("fa") or acc_id
    icon = (meta.get("icon") or "").strip()
    return f"{icon} {label}" if (with_icon and icon) else label


def get_necessity_meta(nec_id: str) -> Dict[str, str]:
    for n in NECESSITY_LEVELS:
        if n["id"] == nec_id:
            return n
    if NECESSITY_LEVELS:
        return NECESSITY_LEVELS[0]
    return {"id": nec_id, "icon": "", "color": "#10B981", "fa": nec_id, "en": nec_id}


def get_necessity_label(nec_id: str, lang: str = "fa", with_icon: bool = True) -> str:
    meta = get_necessity_meta(nec_id)
    label = meta.get(lang) or meta.get("fa") or nec_id
    icon = (meta.get("icon") or "").strip()
    return f"{icon} {label}" if (with_icon and icon) else label


def get_cms_group_label(group_type: str, lang: str = "fa") -> str:
    mapping = {
        "expense_category": "cms_group_expense_cat",
        "income_category": "cms_group_income_cat",
        "account": "cms_group_account",
        "necessity": "cms_group_necessity",
        "merchant": "cms_group_merchant",
        "tag": "cms_group_tag",
        "quick_title": "cms_group_quick_title",
    }
    key = mapping.get(group_type, group_type)
    return tr(key, lang)
