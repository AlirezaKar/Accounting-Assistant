/**
 * Bilingual (Persian 'fa' & English 'en') Translations, Categories, Accounts,
 * Jalali (Shamsi) Calendar Converter & Toman Number-to-Words (حروفی) Engine
 * for the iOS / iPhone Web App.
 */

window.AppI18n = (() => {
  const DEFAULT_CATEGORIES = [
    // Expense / Purchase Categories
    { id: "groceries", type: "expense", icon: "▤", color: "#10B981", fa: "خوراک و سوپرمارکت", en: "Groceries & Supermarket" },
    { id: "restaurant", type: "expense", icon: "◍", color: "#F59E0B", fa: "رستوران و کافه", en: "Restaurant & Cafe" },
    { id: "transport", type: "expense", icon: "⇄", color: "#3B82F6", fa: "حمل‌ونقل و اسنپ", en: "Transport & Taxi/Fuel" },
    { id: "housing_bills", type: "expense", icon: "⌂", color: "#6366F1", fa: "قبوض، شارژ و اجاره", en: "Rent, Bills & Utilities" },
    { id: "shopping", type: "expense", icon: "◈", color: "#EC4899", fa: "خرید پوشاک و لوازم", en: "Shopping & Electronics" },
    { id: "health", type: "expense", icon: "✚", color: "#EF4444", fa: "سلامت، دارو و درمان", en: "Health & Medical" },
    { id: "entertainment", type: "expense", icon: "▷", color: "#8B5CF6", fa: "تفریح، اینترنت و اشتراک", en: "Entertainment & Subscriptions" },
    { id: "installments", type: "expense", icon: "◆", color: "#F97316", fa: "اقساط، وام و بدهی", en: "Loans & Installments" },
    { id: "education", type: "expense", icon: "▥", color: "#14B8A6", fa: "آموزش، کتاب و دوره", en: "Education & Books" },
    { id: "other_expense", type: "expense", icon: "○", color: "#64748B", fa: "سایر هزینه‌ها", en: "Other Expenses" },
    // Income Categories
    { id: "salary", type: "income", icon: "▣", color: "#10B981", fa: "حقوق و دستمزد", en: "Salary & Wages" },
    { id: "freelance", type: "income", icon: "▭", color: "#3B82F6", fa: "فریلنسری و پروژه", en: "Freelance & Projects" },
    { id: "investment", type: "income", icon: "▲", color: "#8B5CF6", fa: "سود سرمایه‌گذاری و بانکی", en: "Investment & Interest" },
    { id: "sales", type: "income", icon: "★", color: "#F59E0B", fa: "فروش کالا یا خدمات", en: "Sales & Business" },
    { id: "gift", type: "income", icon: "◇", color: "#EC4899", fa: "هدیه و پاداش", en: "Gifts & Bonuses" },
    { id: "other_income", type: "income", icon: "●", color: "#14B8A6", fa: "سایر درآمدها", en: "Other Income" },
    // Micro-transaction Categories (small, routine & repeatable daily costs)
    { id: "micro_commute", type: "micro", icon: "⇢", color: "#0EA5E9", fa: "رفت‌وآمد روزانه", en: "Daily Commute" },
    { id: "micro_coffee", type: "micro", icon: "☕", color: "#F59E0B", fa: "قهوه و میان‌وعده", en: "Coffee & Snacks" },
    { id: "micro_transit", type: "micro", icon: "⇠", color: "#8B5CF6", fa: "بلیط و کرایه", en: "Tickets & Fares" },
    { id: "micro_parking", type: "micro", icon: "◐", color: "#14B8A6", fa: "پارکینگ و عوارض", en: "Parking & Tolls" },
    { id: "micro_daily", type: "micro", icon: "▤", color: "#EC4899", fa: "خریدهای خرد روزانه", en: "Small Daily Purchases" },
    { id: "other_micro", type: "micro", icon: "◍", color: "#64748B", fa: "سایر هزینه‌های خرد", en: "Other Micro" }
  ];

  // Supported transaction types: expense (خرید), income (درآمد) and micro (میکروتراکنش).
  // A micro-transaction is a small, routine & repeatable expense (daily commute, coffee, fares...),
  // so it is counted as an expense in every total, budget and chart.
  const TX_TYPES = ["expense", "income", "micro"];
  const EXPENSE_LIKE_TYPES = ["expense", "micro"];

  function normalizeTxType(value, fallback = "expense") {
    const raw = String(value || "").trim().toLowerCase();
    if (TX_TYPES.indexOf(raw) >= 0) return raw;
    return TX_TYPES.indexOf(fallback) >= 0 ? fallback : "expense";
  }

  // Maps a transaction type to its CMS category group.
  function categoryGroupForType(txType) {
    if (txType === "income") return "income_category";
    if (txType === "micro") return "micro_category";
    return "expense_category";
  }

  const DEFAULT_ACCOUNTS = [
    { id: "main_card", icon: "⇄", color: "#6366F1", fa: "کارت بانکی اصلی", en: "Main Bank Card" },
    { id: "savings_card", icon: "⌂", color: "#10B981", fa: "کارت پس‌انداز", en: "Savings Account" },
    { id: "cash_wallet", icon: "◈", color: "#F59E0B", fa: "کیف پول / نقدی", en: "Cash Wallet" },
    { id: "secondary_card", icon: "✚", color: "#3B82F6", fa: "کارت بانکی دوم", en: "Secondary Card" },
    { id: "crypto_forex", icon: "▷", color: "#8B5CF6", fa: "حساب ارزی / طلا", en: "FX / Gold Wallet" }
  ];

  const DEFAULT_NECESSITY_LEVELS = [
    { id: "essential", icon: "◆", color: "#10B981", fa: "ضروری (نیاز اصلی)", en: "Essential (Need)" },
    { id: "optional", icon: "▥", color: "#F59E0B", fa: "غیرضروری (خواسته/تفریحی)", en: "Optional (Want)" },
    { id: "savings", icon: "○", color: "#6366F1", fa: "پس‌انداز / سرمایه‌گذاری", en: "Savings / Investment" }
  ];

  const DEFAULT_MERCHANTS = [
    { id: "digikala", icon: "▣", color: "#EF4444", fa: "دیجی‌کالا", en: "Digikala" },
    { id: "hyperstar", icon: "▭", color: "#10B981", fa: "هایپراستار / سوپرمارکت", en: "Hyperstar / Supermarket" },
    { id: "snapp", icon: "▲", color: "#3B82F6", fa: "اسنپ / تپسی", en: "Snapp / Ride" },
    { id: "cafe_rest", icon: "★", color: "#F59E0B", fa: "کافه و رستوران", en: "Cafe & Restaurant" },
    { id: "employer", icon: "◇", color: "#6366F1", fa: "کارفرما / شرکت", en: "Employer / Client" }
  ];

  const DEFAULT_TAGS = [
    { id: "tag_monthly", icon: "●", color: "#6366F1", fa: "ماهانه", en: "monthly" },
    { id: "tag_home", icon: "⇢", color: "#10B981", fa: "خانه", en: "home" },
    { id: "tag_work", icon: "☕", color: "#3B82F6", fa: "کاری", en: "work" },
    { id: "tag_installment", icon: "⇠", color: "#F97316", fa: "قسط", en: "installment" },
    { id: "tag_urgent", icon: "◐", color: "#EF4444", fa: "فوری", en: "urgent" }
  ];

  const DEFAULT_QUICK_TITLES = [
    { id: "title_groceries", icon: "▤", color: "#10B981", fa: "خرید هفتگی سوپرمارکت", en: "Weekly Groceries" },
    { id: "title_rent", icon: "◍", color: "#6366F1", fa: "اجاره خانه و شارژ ساختمان", en: "Monthly Rent & Bills" },
    { id: "title_taxi", icon: "⇄", color: "#3B82F6", fa: "هزینه تردد و بنزین", en: "Transport & Fuel" },
    { id: "title_salary", icon: "⌂", color: "#10B981", fa: "حقوق و دستمزد ماهانه", en: "Monthly Salary" }
  ];

  const CATEGORIES = JSON.parse(JSON.stringify(DEFAULT_CATEGORIES));
  const ACCOUNTS = JSON.parse(JSON.stringify(DEFAULT_ACCOUNTS));
  const NECESSITY_LEVELS = JSON.parse(JSON.stringify(DEFAULT_NECESSITY_LEVELS));
  const CUSTOM_MERCHANTS = JSON.parse(JSON.stringify(DEFAULT_MERCHANTS));
  const CUSTOM_TAGS = JSON.parse(JSON.stringify(DEFAULT_TAGS));
  const CUSTOM_TITLES = JSON.parse(JSON.stringify(DEFAULT_QUICK_TITLES));

  const CMS_ICON_CHOICES = [
    "",
    "🛒", "🍔", "☕", "🚕", "🚗", "⛽", "🏠", "🛍️", "💊", "🏥",
    "🎬", "🎮", "🏦", "📚", "🎓", "📦", "💼", "💻", "📈", "🏷️",
    "🎁", "✨", "💳", "💵", "🌍", "🪙", "🎯", "✈️", "💍", "🛡️",
    "📱", "🔧", "🐾", "🏋️", "🎨", "⚡", "🧾", "🏢", "✅", "📌"
  ];

  const CMS_COLOR_CHOICES = [
    { hex: "#10B981", fa: "سبز زمردی (#10B981)", en: "Emerald (#10B981)" },
    { hex: "#6366F1", fa: "نیلی / بنفش (#6366F1)", en: "Indigo (#6366F1)" },
    { hex: "#3B82F6", fa: "آبی (#3B82F6)", en: "Blue (#3B82F6)" },
    { hex: "#F59E0B", fa: "نارنجی طلایی (#F59E0B)", en: "Amber (#F59E0B)" },
    { hex: "#EF4444", fa: "قرمز (#EF4444)", en: "Red (#EF4444)" },
    { hex: "#EC4899", fa: "صورتی (#EC4899)", en: "Pink (#EC4899)" },
    { hex: "#8B5CF6", fa: "بنفش (#8B5CF6)", en: "Purple (#8B5CF6)" },
    { hex: "#14B8A6", fa: "فیروزه‌ای (#14B8A6)", en: "Teal (#14B8A6)" },
    { hex: "#F97316", fa: "نارنجی تند (#F97316)", en: "Orange (#F97316)" },
    { hex: "#64748B", fa: "خاکستری (#64748B)", en: "Slate (#64748B)" }
  ];

  const DEFAULT_CURRENCIES = [
    { code: "USD", symbol: "$", flag: "🇺🇸", name_fa: "دلار آمریکا (بازار آزاد)", name_en: "US Dollar (Open Market)", rate_toman: 92500 },
    { code: "EUR", symbol: "€", flag: "🇪🇺", name_fa: "یورو اروپا", name_en: "Euro", rate_toman: 100400 },
    { code: "GBP", symbol: "£", flag: "🇬🇧", name_fa: "پوند انگلیس", name_en: "British Pound", rate_toman: 119800 },
    { code: "TRY", symbol: "₺", flag: "🇹🇷", name_fa: "لیر ترکیه", name_en: "Turkish Lira", rate_toman: 2680 },
    { code: "AED", symbol: "د.إ", flag: "🇦🇪", name_fa: "درهم امارات", name_en: "UAE Dirham", rate_toman: 25200 },
    { code: "CAD", symbol: "C$", flag: "🇨🇦", name_fa: "دلار کانادا", name_en: "Canadian Dollar", rate_toman: 66200 },
    { code: "JPY", symbol: "¥", flag: "🇯🇵", name_fa: "ین ژاپن (هر ۱ ین)", name_en: "Japanese Yen (1 JPY)", rate_toman: 615 },
    { code: "CNY", symbol: "¥", flag: "🇨🇳", name_fa: "یوان چین", name_en: "Chinese Yuan", rate_toman: 12850 },
    { code: "GOLD18", symbol: "g", flag: "🪙", name_fa: "گرم طلای ۱۸ عیار", name_en: "18K Gold (1 Gram)", rate_toman: 6450000 }
  ];

  const JALALI_MONTHS_FA = [
    "", "فروردین", "اردیبهشت", "خرداد", "تیر", "مرداد", "شهریور",
    "مهر", "آبان", "آذر", "دی", "بهمن", "اسفند"
  ];

  const DICT = {
    fa: {
        storage_error: "ذخیره رمزنگاری‌شده انجام نشد. صفحه را نبندید؛ فضا و مجوز ذخیره‌سازی مرورگر را بررسی کنید.",
        csv_warning: "فایل CSV رمزنگاری نمی‌شود و شامل اطلاعات تراکنش‌هاست. ادامه می‌دهید؟",
        backup_mismatch: "عبارت‌ها یکسان نیستند یا کمتر از ۸ نویسه‌اند.",
        backup_password_hint: "حداقل ۸ نویسه؛ این عبارت را نگه دارید. بدون آن بازیابی ممکن نیست.",
        backup_confirm: "تکرار عبارت عبور",
        backup_password: "عبارت عبور پشتیبان",
        date_next: "بعدی",
        date_previous: "قبلی",
      bank_cards: "کارت‌های بانکی",
      card_name: "نام کارت",
      card_number: "شماره کارت",
      iban: "شبا",
      account_number: "شماره حساب",
      card_holder: "صاحب حساب",
      bank_name: "بانک",
      cards_privacy: "اطلاعات روی دستگاه رمزنگاری می‌شود. رمز، CVV2 و تاریخ انقضا را وارد نکنید. از پشتیبان رمزدار استفاده کنید.",
      card_invalid: "شماره کارت باید ۱۶ رقم، شبا IR و ۲۴ رقم، و شماره حساب فقط رقم باشد.",
      card_in_use: "این حساب در تراکنش‌ها استفاده شده و قابل حذف نیست.",
      cards_empty: "هنوز کارتی ثبت نشده است.",
      card_add: "افزودن کارت",
      card_balance: "موجودی کارت (ریال)",
      sms_not_recognized: "قالب پیامک شناسایی نشد؛ متن کامل پیامک را بررسی کنید.",
      sms_invalid_alert: "قالب پیامک معتبر نیست.",
      sms_account_name: "نام حساب",
      sms_rial_unit: "ریال",
      sms_templates_title: "قالب‌های پیامک پشتیبانی‌شده",
      sms_save_and_edit: "ثبت و ویرایش جزئیات",
      sms_save_and_edit_hint: "با این دکمه فقط مبلغ، حساب و تاریخ از پیامک ثبت می‌شود و فرم ویرایش باز می‌شود؛ بقیه فیلدها خالی می‌مانند تا خودت پر کنی.",
      sms_created_now_edit: "ثبت شد؛ حالا جزئیات را کامل کن.",
      tx_untitled: "بی نام",
      dup_warning_title: "تراکنش تکراری",
      dup_warning: "تراکنشی با همین عنوان و همین مبلغ قبلاً ثبت شده است:",
      dup_save_anyway: "باز هم ثبت کن",
      dup_dismiss: "انصراف",
      week_page_title: "مرور هفته",
      week_cta: "مرور هفته",
      week_current_label: "هفته جاری",
      week_nav_prev: "هفته قبل",
      week_nav_next: "هفته بعد",
      week_net: "تراز هفته",
      week_goals_total: "برای اهداف",
      week_chart_title: "درآمد و هزینه، روز به روز",
      week_chart_day_tip: "{day}: {expense} هزینه، {income} درآمد",
      week_legend_income: "درآمد",
      week_legend_expense: "هزینه",
      week_expense_split: "پول‌ها کجا رفت",
      week_income_split: "درآمد از کجا آمد",
      week_biggest_slice: "بزرگ‌ترین سهم",
      week_no_expense: "این هفته هزینه‌ای ثبت نشد.",
      week_no_income: "این هفته درآمدی ثبت نشد.",
      week_goals_title: "پولی که به اهداف رفتی",
      week_goals_row_meta: "{saved} از {target} · {pct}",
      week_goals_none: "این هفته چیزی به اهداف اضافه نکردی.",
      week_goals_none_hint: "با یک مبلغ کوچک شروع کن؛ پیشرفت اهداف همین‌جا دیده می‌شود.",
      week_tx_title: "همه تراکنش‌های این هفته",
      week_empty_title: "این هفته تراکنشی ثبت نشده",
      week_empty_body: "اول تراکنش‌های این هفته را ثبت کن؛ بعد نمودارها، مرور و پیشنهاد هفته بعد همین‌جا ساخته می‌شوند.",
      week_empty_btn: "ثبت تراکنش",
      week_review_title: "مرور این هفته",
      week_review_sub: "قدم‌به‌قدم، مثل یک راهنمای کوتاه",
      week_review_empty: "برای مرور، اول چند تراکنش ثبت کن.",
      week_step_summary_title: "دفتر این هفته",
      week_step_summary_body: "{n} تراکنش ثبت کردی: {income} درآمد و {expense} هزینه؛ تراز هفته {net} شد.",
      week_step_spend_title: "پول‌ها کجا رفت",
      week_step_spend_body: "«{cat}» با {amount} ({pct} از هزینه‌ها) بیشترین سهم را داشت و بزرگ‌ترین خریدت «{biggest}» بود.",
      week_step_habits_title: "ریتم خرج کردن",
      week_step_habits_body: "سنگین‌ترین روزت {day} بود ({amount}) و {calm} روز بدون هزینه گذشت؛ {micro} تراکنش از {n} تراکنش خرد بود.",
      week_step_goals_title: "اهداف",
      week_step_goals_body: "{amount} به اهداف اضافه شد ({count} واریز).",
      week_step_goals_none: "این هفته اهداف سهمی از پولت نداشتند.",
      week_rec_title: "پیشنهاد برای هفته بعد",
      week_rec_sub: "فقط بر اساس همین اعداد، بدون هوش مصنوعی",
      week_rec_start: "از همین هفته ثبت تراکنش‌ها را شروع کن؛ بعد از یک هفته، تحلیل دقیق‌تری از خرج و درآمدت می‌بینی.",
      week_rec_no_income: "این هفته درآمدی ثبت نکردی؛ برای هفته بعد سقف هزینه را {cap} بگذار.",
      week_rec_overspend: "این هفته {over} بیشتر از درآمدت خرج کردی؛ برای هفته بعد سقف {cap} را امتحان کن.",
      week_rec_good: "نسبت پس‌اندازت خوب بود؛ هفته بعد {amount} از درآمد را همان اول هفته به اهداف بریز.",
      week_rec_trim: "ترازت مثبت ماند اما کم؛ هفته بعد هزینه‌ها را حدود {amount} نگه دار تا فضای بیشتری بماند.",
      week_rec_cut_top: "«{cat}» {pct} از هزینه‌ها را گرفت؛ سقفش برای هفته بعد {cap} باشد.",
      week_rec_goal: "این هفته اهداف چیزی نبردند؛ هفته بعد {amount} (حدود ۱۰٪ درآمد) را به اهداف اضافه کن.",
      week_rec_micro: "{n} تراکنش خرد داشتی؛ اگر هفته بعد روزی یکی از آن‌ها را حذف کنی، حدود {amount} صرفه‌جویی می‌شود.",
      week_rec_daily_cap: "برای هفته بعد روزی حدود {amount} خرج کن تا در کل {total} شود.",
      week_prev_title: "نگاهی به هفته قبل",
      week_prev_empty: "هفته قبل داده‌ای ثبت نشده بود؛ بعد از یک هفته استفاده، این بخش دو هفته را مقایسه می‌کند.",
      week_prev_more: "هفته قبل {expense} خرج کردی؛ این هفته {pct} بیشتر شد.",
      week_prev_less: "هفته قبل {expense} خرج کردی؛ این هفته {pct} کمتر شد.",
      week_prev_same: "خرج این هفته تقریباً برابر هفته قبل بود ({expense}).",
      week_prev_no_spend: "هفته قبل هزینه‌ای ثبت نشده بود؛ این هفته {expense} خرج شد.",
      week_prev_verdict_good: "خوب",
      week_prev_verdict_ok: "قابل قبول",
      week_prev_verdict_attention: "نیازمند توجه",
      sel_no_category: "— بدون دسته‌بندی —",
      sel_no_necessity: "— تعیین‌نشده —",
      sms_template_bloom_name: "بلو:",
      sms_template_bloom: "خط موجودی جدا، تاریخ کامل شمسی (۱۴۰۵.۰۷.۲۵) و نام حساب در جمله.",
      sms_template_melli_name: "بانک ملی ایران:",
      sms_template_melli: "برداشت با علامت منفی در آخر و تاریخ ماه/روز با ساعت (1104-14:40).",
      sms_template_numbered_name: "فقط شماره حساب:",
      sms_template_numbered: "حساب… / برداشت… / مانده… / 05/07/22-13:51 — نام بانک خالی می‌ماند تا خودت پر کنی.",
      sms_template_generic_name: "سایر بانک‌ها:",
      sms_template_generic: "الگوی پنج‌خطی برداشت/واریز همراه با تاریخ و موجودی یا مانده.",
      card_generic_name: "کارت",
      card_balance_hint: "موجودی فعلی را همان‌طور که بانک نشان می‌دهد وارد کنید؛ بعداً از بخش ویرایش کارت قابل به‌روزرسانی است.",
      card_balance_required: "برای افزودن کارت جدید، وارد کردن موجودی الزامی است.",
      card_balance_invalid: "موجودی کارت باید عددی معتبر و صفر یا بیشتر باشد.",

      app_title: "مدیریت مالی شخصی",
      app_subtitle: "مدیریت مالی شخصی • واحد پول: تومان",
      tab_dashboard: "خانه",
      tab_transactions: "تراکنش‌ها",
      tab_add: "ثبت جدید",
      tab_cms: "مدیریت داده",
      tab_converter: "مبدل ارز",
      tab_goals: "اهداف",
      tab_more: "بیشتر",
      page_settings_title: "تنظیمات",
      page_settings_sub: "ظاهر، حریم خصوصی و سفارشی‌سازی",
      btn_back: "بازگشت",
      home_greeting: "سلام، خوش آمدی",
      quick_income: "ثبت درآمد",
      quick_income_sub: "ثبت دریافت جدید",
      quick_expense: "ثبت هزینه",
      quick_expense_sub: "ثبت پرداخت جدید",
      more_title: "بیشتر",
      more_subtitle: "ابزارها، داده‌ها و تنظیمات",
      more_cms_sub: "دسته‌بندی‌ها، حساب‌ها و داده‌های سفارشی",
      more_converter_sub: "تبدیل ارز به تومان با نرخ روز",
      more_cards_sub: "کارت‌های بانکی و شماره حساب‌ها",
      more_reports_sub: "تفکیک هزینه‌ها و موجودی کارت‌ها",
      more_backup_sub: "پشتیبان‌گیری، بازیابی و انتقال داده",
      more_settings_sub: "ظاهر، فونت، قفل و سفارشی‌سازی خانه",
      reports_title: "تحلیل هزینه‌ها",
      reports_subtitle: "تفکیک دسته‌بندی، اولویت و کارت‌ها",
      backup_title: "پشتیبان‌گیری",
      backup_subtitle: "پشتیبان‌گیری و بازیابی اطلاعات",
      backup_refresh_title: "بروزرسانی داده‌ها",
      backup_refresh_desc: "تاریخ روز، آمار داشبورد و داده‌های ذخیره‌شده را دوباره محاسبه می‌کند.",
      data_danger_title: "داده نمونه و پاک‌سازی",
      cards_page_sub: "موجودی‌ها و روش‌های پرداخت",
      goals_page_sub: "برای چیزهایی که برات مهم‌اند",
      tx_page_sub: "همه دریافت‌ها و پرداخت‌ها",
      shown_income: "مجموع درآمد نمایش‌داده‌شده",
      shown_expense: "مجموع هزینه نمایش‌داده‌شده",
      mask_amounts: "پنهان‌سازی مبالغ",
      mask_amounts_sub: "مبالغ را در همه صفحه‌ها پنهان کن",
      draft_section_title: "پیش‌نویس تراکنش",
      draft_ttl_label: "مدت نگهداری پیش‌نویس فرم تراکنش",
      draft_ttl_sub: "اگر فرم تراکنش جدید را ببندید و به صفحه‌های دیگر بروید، تا این مدت می‌توانید برگردید و ادامه دهید.",
      draft_ttl_off: "خاموش",
      draft_minute_unit: "دقیقه",
      draft_restored: "پیش‌نویس قبلی بازیابی شد",
      draft_expires_in: "انقضا در",
      draft_discard: "حذف پیش‌نویس",
      draft_discarded: "پیش‌نویس حذف شد",
      appearance_title: "ظاهر و نمایش",
      dark_theme: "پوسته تیره",
      dark_theme_sub: "برای استفاده در نور کم",
      theme_mode_title: "حالت روشنایی",
      theme_light: "روشن",
      theme_dark: "تیره",
      theme_system: "سیستم",
      theme_palette_title: "پالت رنگ",
      theme_palette_sub: "یک رنگ اصلی برای دکمه‌ها، انتخاب‌ها و تأکیدها.",
      palette_classic: "سبز کلاسیک",
      palette_ocean: "آبی اقیانوسی",
      palette_violet: "بنفش",
      palette_sunset: "غروب",
      palette_amber: "کهربایی",
      palette_rose: "رز",
      palette_slate: "خاکستری",
      palette_custom: "سفارشی",
      theme_accent_custom: "رنگ اصلی سفارشی",
      theme_accent_custom_sub: "به‌جای رنگ اصلی پالت استفاده می‌شود.",
      theme_accent_reset: "استفاده از رنگ پالت",
      theme_custom_picker_title: "دایره انتخاب رنگ",
      theme_custom_picker_sub: "روی دایره بکشید یا کد رنگ را وارد کنید تا پالت سفارشی خودت ساخته شود.",
      theme_color_code: "کد رنگ",
      theme_color_code_placeholder: "#27765b",
      theme_color_invalid: "کد رنگ معتبر نیست. نمونه: #27765b یا 27f",
      theme_lightness: "روشنایی",
      theme_color_presets: "رنگ‌های آماده",
      theme_color_preset_label: "انتخاب رنگ",
      theme_custom_palette_active: "پالت سفارشی فعال است؛ رنگ‌های مشتق‌شده (دکمه، تاکید و سرکارت) از همین رنگ ساخته می‌شوند.",
      theme_custom_palette_hint: "برای فعال‌کردن پالت سفارشی، گزینه «سفارشی (کد رنگ)» را انتخاب کن.",
      theme_background_title: "پس‌زمینه",
      theme_background_sub: "سطح‌ها و متن‌ها برای حفظ خوانایی با پس‌زمینه هماهنگ می‌شوند.",
      bg_auto: "خودکار",
      bg_paper: "کاغذی",
      bg_mist: "مه‌آلود",
      bg_sand: "شنی",
      bg_graphite: "گرافیتی",
      bg_custom: "سفارشی",
      theme_background_custom: "رنگ پس‌زمینه سفارشی",
      theme_background_reset: "پس‌زمینه خودکار",
      theme_preview_title: "پیش‌نمایش زنده",
      theme_preview_muted: "متن فرعی، دکمه اصلی و دکمه فرعی",
      theme_preview_primary: "اصلی",
      theme_preview_secondary: "فرعی",
      theme_reset_appearance: "بازنشانی پالت و پس‌زمینه",
      privacy_local_title: "اطلاعات مالی تو روی دستگاهت می‌ماند",
      privacy_local_desc: "داده‌ها با رمزنگاری روی همین دستگاه ذخیره می‌شوند و پشتیبان JSON با گذرواژه محافظت می‌شود. از بخش مدیریت داده مرتب پشتیبان بگیر.",
      terms_title: "شرایط خدمات و حریم خصوصی",
      terms_subtitle: "داده‌ها، امنیت، پشتیبان‌گیری و سرویس‌های بیرونی",
      more_terms_sub: "نحوه ذخیره‌سازی، امنیت و پشتیبان‌گیری داده‌ها",
      more_group_tools: "ابزارها",
      more_group_data: "داده و تنظیمات",
      more_group_about: "درباره",
      more_guide_sub: "آموزش گام‌به‌گام استفاده از برنامه",
      guide_title: "راهنمای شروع",
      guide_sub: "در چند گام کوتاه با برنامه آشنا شو",
      guide_intro: "این راهنما همان آموزشی است که در اولین اجرا می‌بینی. هر زمان خواستی می‌توانی از اینجا دوباره اجرایش کنی.",
      guide_start: "شروع آموزش",
      guide_replay: "پخش دوباره آموزش",
      guide_topics_title: "سرفصل‌ها",
      guide_sample_title: "داده نمونه",
      guide_sample_desc: "اگر می‌خواهی برنامه را با چند تراکنش و هدف نمونه ببینی، از «مدیریت داده» داده نمونه را بارگذاری کن. داده‌های واقعی تو هیچ‌وقت خودکار ساخته نمی‌شوند.",
      guide_sample_btn: "رفتن به مدیریت داده",
      tutorial_step: "گام",
      tutorial_of: "از",
      tutorial_skip: "رد کردن",
      tutorial_back: "قبلی",
      tutorial_next: "بعدی",
      tutorial_done: "شروع کن!",
      tutorial_close: "بستن",
      tutorial_progress: "پیشرفت آموزش",
      tut_welcome_title: "خوش آمدی",
      tut_welcome_body: "این برنامهٔ حسابداری شخصی، همهٔ داده‌ها را رمزنگاری‌شده روی همین دستگاه نگه می‌دارد. دسته‌بندی‌ها و حساب‌های ضروری از قبل آماده‌اند تا بدون هیچ تنظیمی شروع کنی؛ در چند قدم کوتاه می‌بینی چطور اولین تراکنش را ثبت کنی.",
      tut_add_title: "ثبت اولین تراکنش",
      tut_add_body: "دکمهٔ وسطِ نوار پایین («ثبت جدید») را بزن. مبلغ را با صفحه‌کلید خود گوشی وارد کن، دسته، حساب و تاریخ شمسی را انتخاب کن و ذخیره کن. دکمه‌های میان‌بر «هزار» و «میلیون» کار را سریع‌تر می‌کنند.",
      tut_tx_title: "دیدار تراکنش‌ها",
      tut_tx_body: "در تب «تراکنش‌ها» همهٔ ثبت‌ها روز‌به‌روز فهرست می‌شوند. با فیلترها بر اساس نوع، دسته و حساب جست‌وجو کن؛ با آیکن مداد ویرایش و با سطل زباله حذف کن (حذف تا چند ثانیه قابل بازگشت است).",
      tut_goals_title: "هدف و بودجه",
      tut_goals_body: "در تب «اهداف» هدف بساز (مثلاً خرید لپ‌تاپ) و واریزی‌ها را به آن وصل کن. کارت بودجهٔ صفحهٔ خانه پیشرفت هدف انتخاب‌شده را نشان می‌دهد.",
      tut_more_title: "ابزارها در «بیشتر»",
      tut_more_body: "دسته‌بندی‌ها، مبدل ارز، کارت‌های بانکی، تحلیل هزینه‌ها و پشتیبان‌گیری همه زیر تب «بیشتر» هستند. از همان‌جا هم می‌توانی پشتیبان JSON بگیری یا بازگردانی کنی.",
      tut_theme_title: "ظاهر و امنیت",
      tut_theme_body: "در «تنظیمات» حالت روشن/تیره، پالت رنگ (حتی رنگ سفارشی با کد رنگ) و فونت را عوض کن. برای امنیت بیشتر یک PIN بگذار و در صورت پشتیبانی، قفل با Face ID یا اثر انگشت را فعال کن.",
      tut_end_title: "همیشه در دسترس",
      tut_end_body: "آموزش تمام شد! هر وقت خواستی دوباره ببینی، از «بیشتر» → «راهنمای شروع» بازش کن. حالا اولین تراکنش را ثبت کن.",
      tut_goto_guide: "باز کردن راهنما در «بیشتر»",
      empty_first_tx_title: "هنوز تراکنشی ثبت نشده",
      empty_first_tx_body: "دفتر تازه و خالی است. اولین درآمد یا هزینه را ثبت کن تا گزارش‌ها و نمودارها ساخته شوند.",
      empty_first_tx_btn: "ثبت اولین تراکنش",
      empty_first_tx_guide: "آموزش سریع",
      empty_goals_title: "هنوز هدفی نساخته‌ای",
      empty_goals_body: "یک هدف بساز تا پیشرفت پس‌اندازت را ببینی.",
      settings_group_typography: "تایپوگرافی",
      settings_group_behavior: "رفتار برنامه",
      settings_group_about: "درباره برنامه",
      theme_accent_section_title: "رنگ اصلی",
      theme_accent_section_sub: "پالت آماده یا رنگ سفارشی خودت را انتخاب کن.",
      theme_custom_color_title: "رنگ سفارشی",
      theme_custom_color_sub: "روی دایره بکش یا کد رنگ را وارد کن.",
      theme_background_section_sub: "سطح‌ها و متن‌ها با پس‌زمینه هماهنگ می‌شوند.",
      theme_color_apply: "اعمال رنگ سفارشی",
      terms_updated: "آخرین به‌روزرسانی: اکتبر ۲۰۲۶",
      dash_customize_btn: "سفارشی‌سازی خانه",
      dash_customize_title: "سفارشی‌سازی صفحه خانه",
      dash_select_goal_lbl: "هدف بودجه",
      dash_all_goals_opt: "همه اهداف مالی (مجموع کل)",
      dash_show_kpis: "نمایش کارت موجودی، درآمد و هزینه",
      dash_show_budget: "نمایش کارت هدف بودجه انتخابی",
      dash_show_charts: "نمایش نمودار دایره‌ای دسته‌بندی‌ها",
      dash_show_recent: "نمایش لیست آخرین تراکنش‌ها",
      btn_update_data: "بروزرسانی داده‌ها و تاریخ روز",
      toast_data_updated: "داده‌ها، آمار داشبورد و تاریخ روز با موفقیت بروزرسانی شدند ✓",
      cms_title: "مدیریت داده",
      cms_subtitle: "افزودن، ویرایش و حذف دسته‌بندی‌ها، کارت‌ها، اولویت‌ها، فروشندگان و برچسب‌های صفحه تراکنش (انتخاب آیکون اختیاری است)",
      cms_lbl_group: "نوع",
      cms_lbl_name_fa: "عنوان فارسی",
      cms_ph_name_fa: "عنوان",
      cms_lbl_name_en: "عنوان انگلیسی",
      cms_lbl_icon: "نماد",
      cms_icon_optional_none: "بدون آیکون (اختیاری)",
      cms_lbl_color: "رنگ",
      cms_btn_add: "افزودن به لیست",
      cms_btn_update: "ذخیره ویرایش",
      cms_btn_reset_defaults: "بازگردانی مقادیر پیش‌فرض",
      cms_btn_new_item: "مورد تازه",
      cms_empty_group: "هنوز چیزی در این فهرست نیست؛ با دکمه بالا یکی بساز.",
      cms_form_add_title: "افزودن تازه",
      cms_form_edit_title: "ویرایش",
      cms_form_edit_hint: "تغییرها روی همین مورد ذخیره می‌شود.",
      cms_form_add_hint: "فیلدهای این نوع را پر کن؛ بعد از ذخیره در فهرست پایین دیده می‌شود.",
      cms_group_expense_cat: "هزینه‌ها",
      cms_group_income_cat: "درآمدها",
      cms_group_account: "حساب‌ها",
      cms_group_necessity: "اولویت‌ها",
      cms_group_merchant: "طرف حساب‌ها",
      cms_group_tag: "برچسب‌ها",
      cms_group_quick_title: "عنوان‌ها",
      lbl_quick_title_pick: "عنوان آماده",
      lbl_quick_tag_pick: "برچسب آماده",
      btn_quick_add_cat: "دسته جدید",
      frame_toggle_iphone: "نمای موبایل",
      frame_toggle_full: "تمام‌صفحه",
      hero_balance_label: "موجودی خالص کل",
      kpi_income: "کل درآمدها",
      kpi_expense: "کل خریدها و هزینه‌ها",
      kpi_savings_rate: "نرخ پس‌انداز",
      kpi_tx_count: "تراکنش ثبت‌شده",
      btn_quick_expense: "ثبت خرید / هزینه",
      btn_quick_income: "ثبت درآمد جدید",
      budget_title: "وضعیت کلی اهداف و پروژه‌های بودجه",
      budget_spent: "جمع مبالغ اختصاص‌یافته:",
      budget_limit: "جمع کل اهداف:",
      budget_remaining: "باقی‌مانده تا تکمیل اهداف:",
      budget_over: "تکمیل شده!",
      chart_cat_title: "سهم دسته‌بندی‌های هزینه",
      chart_open_cta: "جزئیات کامل",
      chart_page_title: "جزئیات دسته‌بندی‌ها",
      chart_page_sub: "همه دسته‌بندی‌ها با سهم، مبلغ و تعداد تراکنش",
      chart_scope_expense: "هزینه‌ها",
      chart_scope_income: "درآمدها",
      chart_total_expense: "مجموع هزینه‌ها",
      chart_total_income: "مجموع درآمدها",
      chart_kpi_txs: "تعداد تراکنش",
      chart_kpi_txs_sub: "در این بازه",
      chart_kpi_categories: "دسته‌بندی فعال",
      chart_kpi_categories_sub: "دسته‌بندی‌ای که تراکنش دارد",
      chart_kpi_avg: "میانگین هر تراکنش",
      chart_kpi_avg_sub: "در همه دسته‌ها",
      chart_kpi_biggest: "بیشترین هزینه",
      chart_cat_list_title: "همه دسته‌بندی‌ها",
      chart_col_amount: "مبلغ",
      chart_col_avg: "میانگین",
      chart_col_biggest: "بزرگ‌ترین تراکنش",
      chart_view_txs: "دیدن تراکنش‌های این دسته",
      chart_general_title: "جزئیات کلی",
      chart_range: "بازه تاریخ",
      chart_months: "ماه‌های پوشش‌داده‌شده",
      chart_month_unit: "ماه",
      chart_monthly_avg: "میانگین ماهانه",
      chart_top_account: "فعال‌ترین حساب",
      chart_top_merchant: "بیشترین طرف حساب",
      chart_biggest_tx: "بزرگ‌ترین تراکنش",
      chart_busiest: "پرتراکنش‌ترین دسته",
      chart_ring_center_label: "بزرگ‌ترین سهم",
      chart_ring_hint: "روی هر برش یا ردیف بایست تا همان دسته برجسته شود.",
      chart_empty_title: "هنوز داده‌ای برای این بخش نیست",
      chart_empty_body: "اولین تراکنش را ثبت کن؛ بعد اینجا سهم دسته‌بندی‌ها با جزئیات کامل نمایش داده می‌شود.",
      donut_tx_unit: "تراکنش",
      chart_more_cats: "و {n} دسته دیگر — برای جزئیات ضربه بزن",
      recent_tx_title: "آخرین تراکنش‌ها (روی عنوان کلیک کنید)",
      view_all: "مشاهده همه",
      search_placeholder: "جستجو",
      filter_all: "همه",
      filter_expense: "خرید و هزینه",
      filter_income: "درآمدها",
      filter_micro: "خرد (میکرو)",
      filter_all_cats: "همه دسته‌ها",
      filter_all_accs: "همه کارت‌ها",
      empty_tx: "هیچ تراکنشی با این فیلترها یافت نشد.",
      click_title_hint: "برای مشاهده جزئیات کامل روی عنوان هر ردیف کلیک کنید",
      modal_add_title: "ثبت تراکنش جدید",
      modal_edit_title: "ویرایش تراکنش",
      type_expense: "خرید / هزینه",
      type_income: "درآمد",
      type_micro: "میکروتراکنش",
      micro_hint: "هزینه‌های خرد و تکرارپذیر روزانه (رفت‌وآمد، قهوه، بلیط و کرایه...)",
      micro_presets_title: "پیش‌فرض‌های خرد",
      micro_presets_hint: "یک‌بار بساز، بعد با یک ضربه ثبت کن.",
      micro_presets_empty: "هنوز پیش‌فرضی نساخته‌ای. «+ جدید» را بزن تا برای قهوه، تاکسی و بقیه مبالغ ثابت بسازی.",
      micro_preset_add: "جدید",
      micro_preset_manage: "ویرایش",
      micro_preset_done: "پایان ویرایش",
      micro_preset_label_ph: "نام (مثلاً قهوه)",
      micro_preset_amount_ph: "مبلغ (تومان)",
      micro_preset_save: "ذخیره پیش‌فرض",
      micro_preset_use_current: "استفاده از مبلغ و عنوان فعلی",
      micro_preset_more_fields: "فیلدهای بیشتر (اختیاری)",
      micro_preset_field_any: "خالی (از فرم فعلی)",
      micro_preset_delete: "حذف",
      micro_preset_save_changes: "ذخیره تغییرات",
      micro_preset_cancel_edit: "انصراف از ویرایش",
      micro_preset_editing: "در حال ویرایش:",
      micro_preset_updated_toast: "پیش‌فرض ویرایش شد.",
      micro_preset_saved_toast: "پیش‌فرض ساخته شد.",
      micro_preset_removed_toast: "پیش‌فرض حذف شد.",
      micro_preset_applied_toast: "پیش‌فرض اعمال شد.",
      err_preset_label: "یک نام برای پیش‌فرض بنویس.",
      err_preset_amount: "مبلغ پیش‌فرض باید بزرگ‌تر از صفر باشد.",
      micro_add_5k: "+ ۵ هزار",
      micro_add_10k: "+ ۱۰ هزار",
      micro_add_20k: "+ ۲۰ هزار",
      micro_add_50k: "+ ۵۰ هزار",
      cms_group_micro_cat: "دسته‌های خرد",
      cms_group_micro_preset: "پیش‌فرض‌های خرد",
      cms_presets_sub: "پیش‌فرض‌های یک‌ضربه‌ای تراکنش خرد: فقط نام و مبلغ لازم است و بقیه فیلدها اختیاری‌اند.",
      cms_field_any: "بدون انتخاب",
      lbl_title: "عنوان",
      ph_title: "عنوان",
      lbl_amount: "مبلغ (تومان)",
      ph_amount: "مبلغ",
      add_k: "+ هزار",
      add_m: "+ میلیون",
      amount_x1000: "× ۱٬۰۰۰ (۳ صفر)",
      amount_x1000000: "× ۱٬۰۰۰٬۰۰۰ (۶ صفر)",
      lbl_category: "دسته‌بندی",
      lbl_account: "حساب",
      lbl_merchant: "طرف حساب",
      ph_merchant: "نام",
      lbl_date: "تاریخ",
      btn_today: "امروز",
      lbl_necessity: "اولویت",
      lbl_tags: "برچسب‌ها",
      sel_add_category: "＋ افزودن دسته‌بندی جدید",
      sel_add_account: "＋ افزودن حساب جدید",
      sel_empty_category: "دسته‌بندی‌ای وجود ندارد",
      sel_empty_account: "حسابی وجود ندارد",
      quick_create_category: "دسته‌بندی جدید",
      quick_create_account: "حساب جدید",
      quick_create_tag: "برچسب جدید",
      quick_create_name: "نام",
      quick_create_name_ph: "مثلاً قهوه صبح",
      quick_create_icon: "نماد",
      quick_create_color: "رنگ",
      quick_create_hint: "بعد از ذخیره، همین حالا در فرم انتخاب می‌شود.",
      quick_create_saved: "ساخته شد و انتخاب شد.",
      err_quick_name: "یک نام وارد کن.",
      tag_saved_toast: "برچسب به فهرست اضافه شد.",
      ph_tags: "برچسب‌ها",
      lbl_notes: "یادداشت",
      ph_notes: "یادداشت",
      btn_save: "ذخیره",
      btn_cancel: "انصراف",
      btn_edit: "ویرایش",
      btn_delete: "حذف",
      conv_title: "مبدل هوشمند تومان و ارزهای جهانی",
      conv_subtitle: "تبدیل آنی تومان به دلار، یورو، لیر، ین، درهم، پوند و طلا",
      conv_live_btn: "بروزرسانی داده‌ها",
      conv_live_fetching: "در حال دریافت آخرین نرخ‌ها از وب‌سرویس...",
      conv_live_success: "نرخ‌های روز با موفقیت از API بروزرسانی شدند.",
      conv_live_err: "بروزرسانی انجام نشد؛ داده‌های قبلی حفظ شد.",
      conv_last_update: "آخرین بروزرسانی نرخ‌ها:",
      conv_usd_base_lbl: "نرخ دلار (تومان)",
      conv_usd_base_hint: "با تغییر نرخ دلار، قیمت یورو، پوند، لیر، درهم، ین و طلا به صورت خودکار بر اساس نسبت جهانی محاسبه می‌شود.",
      conv_mode_t2f: "🇮🇷 تومان به ارزهای خارجی",
      conv_mode_f2t: "🌍 ارز خارجی به تومان",
      conv_lbl_toman: "مبلغ (تومان)",
      conv_lbl_fx_amount: "مبلغ ارز",
      conv_lbl_fx_select: "ارز",
      conv_btn_record_tx: "➕ ثبت این مبلغ به عنوان تراکنش",
      conv_rates_header: "ارزش هر واحد به تومان",
      conv_btn_save_rates: "💾 ذخیره نرخ‌ها",
      conv_btn_reset_rates: "🔄 بازنشانی",
      goals_header: "پروژه‌ها، اهداف مالی و بودجه‌بندی",
      goals_subtitle: "برای هر هدف یا پروژه (خرید، سفر، پس‌انداز یا بودجه ماهانه) یک کارت بسازید و مبالغ آن را مرحله‌به‌مرحله وارد کنید.",
      btn_new_goal: "ایجاد پروژه / هدف جدید",
      goal_modal_title: "تعریف پروژه / هدف مالی جدید",
      goal_lbl_title: "عنوان",
      goal_ph_title: "عنوان",
      goal_lbl_target: "هدف (تومان)",
      goal_lbl_deadline: "مهلت",
      goal_lbl_icon: "نماد",
      goal_lbl_notes: "یادداشت",
      goal_add_entry_btn: "افزودن مبلغ / داده",
      goal_entries_title: "لیست مبالغ و داده‌های ثبت‌شده در این هدف:",
      goal_entry_modal_title: "افزودن مبلغ / داده به هدف",
      goal_entry_lbl_title: "عنوان",
      goal_entry_ph_title: "عنوان",
      goal_entry_lbl_amount: "مبلغ (تومان)",
      goal_progress_of: "از",
      goal_remaining_lbl: "باقی‌مانده:",
      goal_completed_lbl: "هدف تکمیل شد!",
      goal_no_entries: "هنوز داده‌ای برای این هدف ثبت نشده است.",
      analytics_header: "گزارش تفکیکی هزینه‌ها و کارت‌ها",
      analytics_by_cat: "تفکیک هزینه‌ها بر اساس دسته‌بندی",
      analytics_by_nec: "نیازهای ضروری در برابر خواسته‌های غیرضروری",
      analytics_by_acc: "موجودی و گردش کارت‌ها و کیف پول",
      font_selector_title: "انتخاب فونت فارسی",
      font_vazir_nazanin: "ترکیبی (وزیر + بی نازنین)",
      font_b_nazanin: "فونت بی نازنین (B Nazanin)",
      font_vazir: "فونت وزیر (Vazir)",
      settings_sync_title: "پشتیبان‌گیری و انتقال داده (آیفون ↔ ویندوز)",
      settings_sync_desc: "فایل پشتیبان JSON شامل تراکنش‌ها، اهداف بودجه و نرخ ارزها کاملاً با نسخه دسکتاپ ویندوز سازگار است.",
      btn_export_json: "دانلود پشتیبان (JSON)",
      btn_import_json: "بازیابی فایل پشتیبان (JSON)",
      btn_export_csv: "خروجی اکسل (CSV)",
      btn_reset_demo: "بارگذاری داده نمونه (اختیاری)",
      btn_clear_all: "پاک کردن همه داده‌ها",
      confirm_sample_data: "داده‌های نمونه جای تراکنش‌ها و هدف‌های فعلی را می‌گیرد. ادامه می‌دهی؟",
      ios_install_tip_title: "📲 نصب روی صفحه اصلی آیفون (iOS):",
      ios_install_tip_desc: "در مرورگر Safari آیفون، دکمه Share را بزنید و گزینه Add to Home Screen را انتخاب کنید.",
      toast_saved: "با موفقیت ذخیره شد ✓",
      toast_deleted: "حذف شد",
      toast_restored: "بازگردانده شد",
      btn_undo: "بازگردانی",
      btn_close: "بستن",
      confirm_delete: "آیا از حذف این مورد اطمینان دارید؟",
      err_title: "لطفاً عنوان را وارد کنید.",
      err_amount: "لطفاً مبلغ معتبری بزرگتر از صفر وارد کنید.",
      security_title: "قفل برنامه (PIN و زیست‌سنجی)",
      security_desc: "یک PIN برای قفل نمایشی برنامه تعیین کنید؛ سپس در دستگاه‌های پشتیبانی‌شده می‌توانید Face ID یا اثر انگشت را هم فعال کنید. PIN همچنان روش جایگزین است.",
      page_security_title: "امنیت و قفل",
      page_security_sub: "رمز عبور، Face ID و کد بازیابی",
      biometric_setting_desc: "Face ID در آیفون یا اثر انگشت در اندروید، در صورت پشتیبانی مرورگر و دستگاه. این قابلیت فقط قفل نمایشی را باز می‌کند و رمزنگاری داده‌ها را تغییر نمی‌دهد.",
      biometric_requires_pin: "برای فعال‌کردن Face ID یا اثر انگشت، ابتدا PIN برنامه را تعیین کنید.",
      biometric_enable: "فعال‌سازی Face ID / اثر انگشت",
      biometric_disable: "غیرفعال‌سازی ورود زیستی",
      biometric_unlock: "بازکردن با Face ID / اثر انگشت",
      biometric_enabled_toast: "بازکردن زیستی فعال شد؛ PIN همچنان قابل استفاده است.",
      biometric_disabled_toast: "بازکردن زیستی غیرفعال شد.",
      biometric_unsupported: "این مرورگر یا دستگاه، احراز هویت زیستیِ سازگار را در دسترس نمی‌گذارد. PIN همچنان کار می‌کند.",
      biometric_setup_cancelled: "راه‌اندازی ورود زیستی لغو شد؛ PIN شما همچنان قابل استفاده است.",
      biometric_setup_failed: "ورود زیستی راه‌اندازی نشد؛ PIN شما همچنان قابل استفاده است.",
      biometric_unlock_failed: "تأیید زیستی انجام نشد. دوباره تلاش کنید یا PIN را وارد کنید.",
      pin_placeholder: "رمز",
      btn_set_pin: "فعال‌سازی / تغییر رمز",
      btn_remove_pin: "غیرفعال کردن قفل",
      lock_screen_title: "برنامه قفل است",
      lock_screen_sub: "لطفاً رمز عبور خود را وارد کنید",
      lock_screen_biometric_sub: "PIN را وارد کنید یا از Face ID / اثر انگشت استفاده کنید",
      btn_unlock: "باز کردن قفل",
      err_pin_invalid: "رمز عبور باید بین ۴ تا ۶ رقم باشد.",
      err_pin_wrong: "رمز وارد شده اشتباه است!",
      security_recovery_title: "کد بازیابی",
      security_recovery_desc: "اگر رمز عبور را فراموش کردی، با این کد می‌توانی قفل برنامه را باز کنی. کد را در جایی امن و خارج از گوشی نگه دار.",
      security_recovery_unset: "هنوز کد بازیابی نساخته‌ای.",
      security_recovery_set: "کد بازیابی فعال است.",
      security_recovery_used_hint: "این کد دست‌کم یک بار برای ورود استفاده شده؛ بهتر است کد تازه‌ای بسازی.",
      security_recovery_requires_pin: "برای ساختن کد بازیابی، ابتدا یک رمز عبور تعیین کن.",
      btn_create_recovery: "ساختن کد بازیابی",
      btn_regenerate_recovery: "ساختن کد جدید",
      btn_remove_recovery: "حذف کد بازیابی",
      recovery_toast_created: "کد بازیابی ساخته شد؛ آن را جای امنی نگه دار.",
      recovery_toast_removed: "کد بازیابی حذف شد.",
      recovery_modal_title: "کد بازیابی تو",
      recovery_modal_body: "این کد را روی کاغذ بنویس یا در جای امنی ذخیره کن. دیگر نمایش داده نمی‌شود، پس جای امنی برایش انتخاب کن.",
      recovery_copy: "کپی کد",
      recovery_copied: "کد کپی شد",
      recovery_copy_failed: "کپی نشد؛ کد را دستی بنویس.",
      recovery_done: "ذخیره کردم",
      lock_forgot_pin: "رمز عبورم را فراموش کرده‌ام",
      recovery_options_title: "بازیابی دسترسی",
      recovery_options_hint: "یکی از روش‌های زیر را برای بازکردن قفل انتخاب کن.",
      pin_confirm_title: "تأیید رمز عبور",
      pin_confirm_body: "برای ادامه، رمز عبور فعلی را وارد کن.",
      pin_confirm_cta: "تأیید",
      pin_confirm_wrong: "رمز عبور درست نیست.",
      pin_confirm_disable_title: "غیرفعال کردن قفل",
      pin_confirm_disable_body: "برای خاموش‌کردن قفل برنامه، رمز عبور فعلی را وارد کن.",
      pin_confirm_disable_cta: "غیرفعال کن",
      pin_disabled_toast: "قفل برنامه غیرفعال شد.",
      recovery_option_code: "ورود با کد بازیابی",
      recovery_option_code_hint: "کدی که هنگام فعال‌سازی ذخیره کرده‌ای را وارد کن.",
      recovery_option_erase: "پاک‌کردن همه داده‌ها و شروع دوباره",
      recovery_option_erase_hint: "اگر کد بازیابی نداری، تنها راه بازکردن برنامه پاک‌کردن داده‌های رمزنگاری‌شده روی این دستگاه است. این کار برگشت‌پذیر نیست.",
      recovery_code_placeholder: "کد بازیابی (مثلاً ABCD-EFGH-JKLM-NPQR)",
      btn_recovery_unlock: "باز کردن با کد بازیابی",
      recovery_code_wrong: "کد بازیابی درست نیست.",
      recovery_success_toast: "با کد بازیابی وارد شدی. رمز عبور و کد بازیابی تغییری نکردند؛ اگر خواستی از تنظیمات کد تازه‌ای بساز.",
      recovery_erase_confirm: "همه تراکنش‌ها، اهداف و تنظیمات روی این دستگاه برای همیشه پاک می‌شوند. مطمئنی؟",
      recovery_erase_second_confirm: "آخرین هشدار: داده‌ها قابل بازگشت نیستند. ادامه بدهم؟",
      recovery_erase_toast: "همه داده‌ها پاک شد.",
      recovery_not_set_title: "کد بازیابی نساخته‌ای",
      recovery_not_set_hint: "برای بازکردن قفل با کد بازیابی، ابتدا باید از تنظیمات → امنیت یک کد بسازی. در غیر این صورت فقط می‌توانی همه داده‌ها را پاک کنی."
    },
    en: {
        storage_error: "Encrypted save failed. Keep this page open and check browser storage space and permissions.",
        csv_warning: "CSV files are not encrypted and contain transaction data. Continue?",
        backup_mismatch: "Passphrases must match and contain at least 8 characters.",
        backup_password_hint: "At least 8 characters. Keep this passphrase: it is required to restore your backup.",
        backup_confirm: "Confirm passphrase",
        backup_password: "Backup passphrase",
        date_next: "Next",
        date_previous: "Previous",
      bank_cards: "Bank cards",
      card_name: "Card name",
      card_number: "Card number",
      iban: "Sheba / IBAN",
      account_number: "Account number",
      card_holder: "Account holder",
      bank_name: "Bank",
      cards_privacy: "Data is encrypted on this device. Do not enter PINs, CVV2, or expiry dates. Keep a password-protected backup.",
      card_invalid: "Use 16 digits for a card, IR plus 24 digits for Sheba, and digits only for an account number.",
      card_in_use: "This account is used by transactions and cannot be deleted.",
      cards_empty: "No cards saved yet.",
      card_add: "Add card",
      card_balance: "Card balance (Rial)",
      sms_not_recognized: "SMS format not recognized. Check the complete message.",
      sms_invalid_alert: "Invalid SMS format.",
      sms_account_name: "Account name",
      sms_rial_unit: "Rial",
      sms_templates_title: "Supported SMS formats",
      sms_save_and_edit: "Save & edit details",
      sms_save_and_edit_hint: "This stores only the amount, account and date from the message and opens the edit form; every other field stays blank for you to fill in.",
      sms_created_now_edit: "Saved \u2014 now complete the details.",
      tx_untitled: "Untitled",
      dup_warning_title: "Duplicate transaction",
      dup_warning: "A transaction with the same title and the same amount already exists:",
      dup_save_anyway: "Save anyway",
      dup_dismiss: "Cancel",
      week_page_title: "Weekly review",
      week_cta: "Weekly review",
      week_current_label: "This week",
      week_nav_prev: "Previous week",
      week_nav_next: "Next week",
      week_net: "Week balance",
      week_goals_total: "To goals",
      week_chart_title: "Income and expenses, day by day",
      week_chart_day_tip: "{day}: {expense} spent, {income} received",
      week_legend_income: "Received",
      week_legend_expense: "Spent",
      week_expense_split: "Where the money went",
      week_income_split: "Where the income came from",
      week_biggest_slice: "Biggest slice",
      week_no_expense: "No spending recorded this week.",
      week_no_income: "No income recorded this week.",
      week_goals_title: "Money moved into goals",
      week_goals_row_meta: "{saved} of {target} · {pct}",
      week_goals_none: "Nothing went into your goals this week.",
      week_goals_none_hint: "Start with a small amount; goal progress shows up right here.",
      week_tx_title: "Every transaction this week",
      week_empty_title: "No transactions this week",
      week_empty_body: "Record this week's transactions first - the charts, the review and next week's plan are built from them.",
      week_empty_btn: "Add a transaction",
      week_review_title: "This week in review",
      week_review_sub: "Step by step, like a short walkthrough",
      week_review_empty: "Record a few transactions first, then this review fills in.",
      week_step_summary_title: "The week's ledger",
      week_step_summary_body: "You recorded {n} transactions: {income} in income and {expense} in expenses, so the week ended at {net}.",
      week_step_spend_title: "Where the money went",
      week_step_spend_body: "\u201c{cat}\u201d took the biggest share with {amount} ({pct} of your spending), and your largest single purchase was \u201c{biggest}\u201d.",
      week_step_habits_title: "Your spending rhythm",
      week_step_habits_body: "Your heaviest day was {day} ({amount}); {calm} days had no spending at all, and {micro} of {n} transactions were micro.",
      week_step_goals_title: "Goals",
      week_step_goals_body: "{amount} went into your goals ({count} deposits).",
      week_step_goals_none: "Your goals got no money this week.",
      week_rec_title: "A plan for next week",
      week_rec_sub: "Derived from these numbers only - no AI involved",
      week_rec_start: "Start recording transactions this week; after a week of use you get a real analysis of what comes in and goes out.",
      week_rec_no_income: "No income was recorded this week; aim for a spending cap of {cap} next week.",
      week_rec_overspend: "You spent {over} more than you earned this week; try a cap of {cap} next week.",
      week_rec_good: "Your saving rate was healthy; next week move {amount} of your income into goals right at the start.",
      week_rec_trim: "You stayed above zero but not by much; keep next week's spending near {amount} to build a cushion.",
      week_rec_cut_top: "\u201c{cat}\u201d took {pct} of your spending; cap it at {cap} next week.",
      week_rec_goal: "Your goals got nothing this week; add {amount} (about 10% of income) next week.",
      week_rec_micro: "You made {n} micro transactions; skipping one a day next week saves about {amount}.",
      week_rec_daily_cap: "Spend about {amount} a day next week, which keeps the week at {total}.",
      week_prev_title: "A look at last week",
      week_prev_empty: "Nothing was recorded last week; once you have a week of history this section compares the two.",
      week_prev_more: "You spent {expense} last week; this week is {pct} more.",
      week_prev_less: "You spent {expense} last week; this week is {pct} less.",
      week_prev_same: "Spending this week is about the same as last week ({expense}).",
      week_prev_no_spend: "Last week had no spending recorded; this week came to {expense}.",
      week_prev_verdict_good: "Good",
      week_prev_verdict_ok: "Fair",
      week_prev_verdict_attention: "Needs attention",
      sel_no_category: "\u2014 No category \u2014",
      sel_no_necessity: "\u2014 Not set \u2014",
      sms_template_bloom_name: "Bloom:",
      sms_template_bloom: "separate balance line, full Jalali date (1405.07.25) and the holder's name in the sentence.",
      sms_template_melli_name: "Bank Melli:",
      sms_template_melli: "withdrawal with a trailing minus and a month/day date with the time (1104-14:40).",
      sms_template_numbered_name: "Account number only:",
      sms_template_numbered: "account / withdrawal / balance / 05/07/22-13:51 \u2014 the bank name stays blank for you to fill in.",
      sms_template_generic_name: "Other banks:",
      sms_template_generic: "the five-line withdrawal/deposit shape with a date and a balance.",
      card_generic_name: "Card",
      card_balance_hint: "Enter the current balance exactly as your bank shows it; you can update it later from Edit Card.",
      card_balance_required: "A balance is required when adding a new card.",
      card_balance_invalid: "Card balance must be a valid number greater than or equal to zero.",

      app_title: "Accounting Assistant",
      app_subtitle: "Personal Finance • Main Currency: Toman",
      tab_dashboard: "Home",
      tab_transactions: "Transactions",
      tab_add: "Quick Add",
      tab_cms: "CMS Data",
      tab_converter: "Converter",
      tab_goals: "Goals",
      tab_more: "More",
      page_settings_title: "Settings",
      page_settings_sub: "Appearance, privacy & customization",
      btn_back: "Back",
      home_greeting: "Hello, welcome",
      quick_income: "Add Income",
      quick_income_sub: "Record money received",
      quick_expense: "Add Expense",
      quick_expense_sub: "Record a new payment",
      more_title: "More",
      more_subtitle: "Tools, data & settings",
      more_cms_sub: "Categories, accounts & custom data",
      more_converter_sub: "Convert currencies to Toman",
      more_cards_sub: "Bank cards & account numbers",
      more_reports_sub: "Spending breakdown & card balances",
      more_backup_sub: "Backup, restore & data transfer",
      more_settings_sub: "Appearance, font, lock & Home layout",
      reports_title: "Spending Insights",
      reports_subtitle: "By category, priority & card",
      backup_title: "Backup",
      backup_subtitle: "Backup & restore your data",
      backup_refresh_title: "Refresh data",
      backup_refresh_desc: "Recomputes today's date, dashboard totals and the data already stored.",
      data_danger_title: "Sample data & reset",
      cards_page_sub: "Balances & payment methods",
      goals_page_sub: "For the things that matter to you",
      tx_page_sub: "All income & payments",
      shown_income: "Shown income total",
      shown_expense: "Shown expense total",
      mask_amounts: "Hide Amounts",
      mask_amounts_sub: "Hide amounts on every page",
      draft_section_title: "Transaction Draft",
      draft_ttl_label: "Keep an unfinished transaction form for",
      draft_ttl_sub: "If you close a new-transaction form and visit other pages, you can return and continue it for this long.",
      draft_ttl_off: "Off",
      draft_minute_unit: "min",
      draft_restored: "Draft restored",
      draft_expires_in: "Expires in",
      draft_discard: "Discard draft",
      draft_discarded: "Draft discarded",
      appearance_title: "Appearance",
      dark_theme: "Dark Theme",
      dark_theme_sub: "For low-light use",
      theme_mode_title: "Appearance Mode",
      theme_light: "Light",
      theme_dark: "Dark",
      theme_system: "System",
      theme_palette_title: "Color Palette",
      theme_palette_sub: "One primary accent for buttons, selections and highlights.",
      palette_classic: "Classic Green",
      palette_ocean: "Ocean",
      palette_violet: "Violet",
      palette_sunset: "Sunset",
      palette_amber: "Amber",
      palette_rose: "Rose",
      palette_slate: "Slate",
      palette_custom: "Custom",
      theme_accent_custom: "Custom accent color",
      theme_accent_custom_sub: "Used instead of the palette accent.",
      theme_accent_reset: "Use palette accent",
      theme_custom_picker_title: "Color picker wheel",
      theme_custom_picker_sub: "Drag on the wheel or type a color code to build your own palette.",
      theme_color_code: "Color code",
      theme_color_code_placeholder: "#27765b",
      theme_color_invalid: "Invalid color code. Example: #27765b or 27f",
      theme_lightness: "Lightness",
      theme_color_presets: "Quick colors",
      theme_color_preset_label: "Pick color",
      theme_custom_palette_active: "Custom palette is active; buttons, highlights and the hero card derive from this color.",
      theme_custom_palette_hint: "Select “Custom (color code)” to activate your own palette.",
      theme_background_title: "Background",
      theme_background_sub: "Surfaces and text adjust with the background to preserve readability.",
      bg_auto: "Auto",
      bg_paper: "Paper",
      bg_mist: "Mist",
      bg_sand: "Sand",
      bg_graphite: "Graphite",
      bg_custom: "Custom",
      theme_background_custom: "Custom background color",
      theme_background_reset: "Auto background",
      theme_preview_title: "Live preview",
      theme_preview_muted: "Secondary text, primary and secondary buttons",
      theme_preview_primary: "Primary",
      theme_preview_secondary: "Secondary",
      theme_reset_appearance: "Reset palette & background",
      privacy_local_title: "Your finances stay on this device",
      privacy_local_desc: "Data is stored encrypted on this device and JSON backups are passphrase-protected. Back up regularly from Data Management.",
      terms_title: "Terms of Service & Privacy",
      terms_subtitle: "Your data, security, backups and external services",
      more_terms_sub: "How data is stored, secured and backed up",
      more_group_tools: "Tools",
      more_group_data: "Data & settings",
      more_group_about: "About",
      more_guide_sub: "Step-by-step walkthrough of the app",
      guide_title: "Getting started",
      guide_sub: "Learn the app in a few short steps",
      guide_intro: "This is the same walkthrough you see on first launch. You can replay it any time from here.",
      guide_start: "Start the walkthrough",
      guide_replay: "Replay walkthrough",
      guide_topics_title: "Topics",
      guide_sample_title: "Sample data",
      guide_sample_desc: "To explore the app with a few example transactions and goals, load sample data from Data management. Your real data is never generated automatically.",
      guide_sample_btn: "Go to Data management",
      tutorial_step: "Step",
      tutorial_of: "of",
      tutorial_skip: "Skip",
      tutorial_back: "Back",
      tutorial_next: "Next",
      tutorial_done: "Get started",
      tutorial_close: "Close",
      tutorial_progress: "Walkthrough progress",
      tut_welcome_title: "Welcome",
      tut_welcome_body: "This personal accounting app keeps everything encrypted on this device. Your essential categories and accounts are already set up, so you can start straight away — in a few quick steps you will see how to record your first transaction.",
      tut_add_title: "Add your first transaction",
      tut_add_body: "Tap the middle button in the dock (+ Add). Type the amount with your phone keyboard, pick a category, account and Jalali date, then save. The thousand/million shortcuts speed it up.",
      tut_tx_title: "Browse transactions",
      tut_tx_body: "The Transactions tab groups everything by day. Filter by type, category or account, edit with the pencil and delete with the bin (deletes can be undone for a few seconds).",
      tut_goals_title: "Goals & budget",
      tut_goals_body: "Create a goal in the Goals tab (for example a new laptop) and attach deposits to it. The budget card on Home tracks the selected goal.",
      tut_more_title: "Tools under More",
      tut_more_body: "Categories, currency converter, bank cards, spending insights and backups all live under the More tab — including JSON backup and restore.",
      tut_theme_title: "Look & security",
      tut_theme_body: "In Settings change light/dark mode, the color palette (even a custom one with a color code) and the font. For extra safety set a PIN and enable Face ID / fingerprint when available.",
      tut_end_title: "Always available",
      tut_end_body: "That's the tour! To watch it again later, open More → Getting started. Now add your first transaction.",
      tut_goto_guide: "Open the guide in More",
      empty_first_tx_title: "No transactions yet",
      empty_first_tx_body: "Your ledger is empty. Add your first income or expense so reports and charts come to life.",
      empty_first_tx_btn: "Add first transaction",
      empty_first_tx_guide: "Quick tour",
      empty_goals_title: "No goals yet",
      empty_goals_body: "Create a goal to track your saving progress.",
      settings_group_typography: "Typography",
      settings_group_behavior: "App behavior",
      settings_group_about: "About this app",
      theme_accent_section_title: "Accent color",
      theme_accent_section_sub: "Pick a ready-made palette or your own custom color.",
      theme_custom_color_title: "Custom color",
      theme_custom_color_sub: "Drag on the wheel or type a color code.",
      theme_background_section_sub: "Surfaces and text adapt to the background.",
      theme_color_apply: "Apply custom color",
      terms_updated: "Last updated: October 2026",
      dash_customize_btn: "Customize Home",
      dash_customize_title: "Customize Home Page",
      dash_select_goal_lbl: "Budget goal",
      dash_all_goals_opt: "All Budget Goals (Combined Progress)",
      dash_show_kpis: "Show Hero Balance, Income & Expense Card",
      dash_show_budget: "Show Assigned Budget Goal Progress Card",
      dash_show_charts: "Show Expense Category Donut Chart",
      dash_show_recent: "Show Recent Transactions List",
      btn_update_data: "Update Data & Dynamic Date",
      toast_data_updated: "Overview data, statistics, and dynamic date updated ✓",
      cms_title: "Data Management",
      cms_subtitle: "Add, edit, and delete Categories, Bank Cards, Priorities, Merchants, Tags & Quick Titles for the Transaction Page (Icon is optional)",
      cms_lbl_group: "Type",
      cms_lbl_name_fa: "Persian title",
      cms_ph_name_fa: "Title",
      cms_lbl_name_en: "English title",
      cms_lbl_icon: "Icon",
      cms_icon_optional_none: "No Icon (Optional)",
      cms_lbl_color: "Color",
      cms_btn_add: "Add Item",
      cms_btn_update: "Save Changes",
      cms_btn_reset_defaults: "Restore Defaults",
      cms_btn_new_item: "New item",
      cms_empty_group: "Nothing here yet — use the button above to create one.",
      cms_form_add_title: "Add new",
      cms_form_edit_title: "Edit",
      cms_form_edit_hint: "Your changes are saved to this item.",
      cms_form_add_hint: "Fill in the fields for this type; it shows up in the list below once saved.",
      cms_group_expense_cat: "Expenses",
      cms_group_income_cat: "Income",
      cms_group_account: "Accounts",
      cms_group_necessity: "Priorities",
      cms_group_merchant: "Merchants",
      cms_group_tag: "Tags",
      cms_group_quick_title: "Titles",
      lbl_quick_title_pick: "Saved title",
      lbl_quick_tag_pick: "Saved tag",
      btn_quick_add_cat: "New Category",
      frame_toggle_iphone: "Mobile Frame",
      frame_toggle_full: "Full Width",
      hero_balance_label: "Total Net Balance",
      kpi_income: "Total Income",
      kpi_expense: "Total Purchases",
      kpi_savings_rate: "Savings Rate",
      kpi_tx_count: "Transactions",
      btn_quick_expense: "Add Purchase / Expense",
      btn_quick_income: "Add Income",
      budget_title: "Goals & Projects Overall Progress",
      budget_spent: "Total Saved/Allocated:",
      budget_limit: "Total Goals Target:",
      budget_remaining: "Remaining to Goals:",
      budget_over: "Targets Reached!",
      chart_cat_title: "Expenses by Category",
      chart_open_cta: "Full breakdown",
      chart_page_title: "Category breakdown",
      chart_page_sub: "Every category with its share, amount and transaction count",
      chart_scope_expense: "Expenses",
      chart_scope_income: "Income",
      chart_total_expense: "Total spending",
      chart_total_income: "Total income",
      chart_kpi_txs: "Transactions",
      chart_kpi_txs_sub: "In this range",
      chart_kpi_categories: "Active categories",
      chart_kpi_categories_sub: "Categories with transactions",
      chart_kpi_avg: "Average per transaction",
      chart_kpi_avg_sub: "Across all categories",
      chart_kpi_biggest: "Biggest category",
      chart_cat_list_title: "All categories",
      chart_col_amount: "Amount",
      chart_col_avg: "Average",
      chart_col_biggest: "Largest transaction",
      chart_view_txs: "View this category's transactions",
      chart_general_title: "General details",
      chart_range: "Date range",
      chart_months: "Months covered",
      chart_month_unit: "months",
      chart_monthly_avg: "Monthly average",
      chart_top_account: "Most active account",
      chart_top_merchant: "Top merchant",
      chart_biggest_tx: "Largest transaction",
      chart_busiest: "Most active category",
      chart_ring_center_label: "Biggest share",
      chart_ring_hint: "Hover a slice or a row to highlight that category.",
      chart_empty_title: "Nothing to chart yet",
      chart_empty_body: "Add your first transaction; the category breakdown with full details will appear here.",
      donut_tx_unit: "tx",
      chart_more_cats: "+{n} more categories \u2014 tap for details",
      recent_tx_title: "Recent Transactions (Click title for details)",
      view_all: "View All",
      search_placeholder: "Search",
      filter_all: "All",
      filter_expense: "Purchases",
      filter_income: "Income",
      filter_micro: "Micro",
      filter_all_cats: "All Categories",
      filter_all_accs: "All Accounts",
      empty_tx: "No transactions match your filters.",
      click_title_hint: "Click on any transaction title to expand full details",
      modal_add_title: "New Transaction",
      modal_edit_title: "Edit Transaction",
      type_expense: "Purchase / Expense",
      type_income: "Income",
      type_micro: "Micro-transaction",
      micro_hint: "Small repeatable daily costs (commute, coffee, fares...)",
      micro_presets_title: "Micro presets",
      micro_presets_hint: "Set them up once, then add in one tap.",
      micro_presets_empty: "No presets yet. Tap “+ New” to create one for coffee, taxi rides and other fixed amounts.",
      micro_preset_add: "New",
      micro_preset_manage: "Edit",
      micro_preset_done: "Done editing",
      micro_preset_label_ph: "Name (e.g. Coffee)",
      micro_preset_amount_ph: "Amount (Toman)",
      micro_preset_save: "Save preset",
      micro_preset_use_current: "Use the current amount and title",
      micro_preset_more_fields: "More fields (optional)",
      micro_preset_field_any: "Blank (use the form)",
      micro_preset_delete: "Delete",
      micro_preset_save_changes: "Save changes",
      micro_preset_cancel_edit: "Cancel edit",
      micro_preset_editing: "Editing:",
      micro_preset_updated_toast: "Preset updated.",
      micro_preset_saved_toast: "Preset created.",
      micro_preset_removed_toast: "Preset deleted.",
      micro_preset_applied_toast: "Preset applied.",
      err_preset_label: "Give the preset a name.",
      err_preset_amount: "The preset amount must be greater than zero.",
      micro_add_5k: "+ 5,000",
      micro_add_10k: "+ 10,000",
      micro_add_20k: "+ 20,000",
      micro_add_50k: "+ 50,000",
      cms_group_micro_cat: "Micro Categories",
      cms_group_micro_preset: "Micro presets",
      cms_presets_sub: "One-tap micro-transaction presets: only a name and an amount are required, every other field is optional.",
      cms_field_any: "No value",
      lbl_title: "Title",
      ph_title: "Title",
      lbl_amount: "Amount (Toman)",
      ph_amount: "Amount",
      add_k: "+ 1,000",
      add_m: "+ 1,000,000",
      amount_x1000: "× 1,000 (3 zeros)",
      amount_x1000000: "× 1,000,000 (6 zeros)",
      lbl_category: "Category",
      lbl_account: "Account",
      lbl_merchant: "Merchant",
      ph_merchant: "Name",
      lbl_date: "Date",
      btn_today: "Today",
      lbl_necessity: "Priority",
      lbl_tags: "Tags",
      sel_add_category: "＋ Add a new category",
      sel_add_account: "＋ Add a new account",
      sel_empty_category: "No categories yet",
      sel_empty_account: "No accounts yet",
      quick_create_category: "New category",
      quick_create_account: "New account",
      quick_create_tag: "New tag",
      quick_create_name: "Name",
      quick_create_name_ph: "e.g. Morning coffee",
      quick_create_icon: "Icon",
      quick_create_color: "Color",
      quick_create_hint: "It will be selected in the form as soon as you save.",
      quick_create_saved: "Created and selected.",
      err_quick_name: "Please enter a name.",
      tag_saved_toast: "Tag added to the list.",
      ph_tags: "Tags",
      lbl_notes: "Notes",
      ph_notes: "Notes",
      btn_save: "Save",
      btn_cancel: "Cancel",
      btn_edit: "Edit",
      btn_delete: "Delete",
      conv_title: "Toman ↔ World Currency Converter",
      conv_subtitle: "Instant conversion between Toman and USD, EUR, TRY, JPY, AED, GBP, CAD, CNY & Gold",
      conv_live_btn: "Refresh data",
      conv_live_fetching: "Fetching latest exchange rates from live API...",
      conv_live_success: "Latest exchange rates updated from live API.",
      conv_live_err: "Refresh failed; previous data kept.",
      conv_last_update: "Last Rate Update:",
      conv_usd_base_lbl: "USD rate (Toman)",
      conv_usd_base_hint: "Changing the USD rate automatically recalculates EUR, GBP, TRY, AED, JPY, CAD, CNY & Gold using live global ratios.",
      conv_mode_t2f: "🇮🇷 Toman → Foreign Currencies",
      conv_mode_f2t: "🌍 Foreign Currency → Toman",
      conv_lbl_toman: "Amount (Toman)",
      conv_lbl_fx_amount: "FX amount",
      conv_lbl_fx_select: "Currency",
      conv_btn_record_tx: "➕ Record as Transaction",
      conv_rates_header: "Unit rates in Toman",
      conv_btn_save_rates: "💾 Save Rates",
      conv_btn_reset_rates: "🔄 Reset Defaults",
      goals_header: "Budget Projects & Financial Goals",
      goals_subtitle: "Create specific projects or goals (laptop purchase, trip, emergency fund, monthly budget) and add entries/contributions to track them.",
      btn_new_goal: "Create New Project / Goal",
      goal_modal_title: "Create New Budget Goal / Project",
      goal_lbl_title: "Title",
      goal_ph_title: "Title",
      goal_lbl_target: "Target (Toman)",
      goal_lbl_deadline: "Deadline",
      goal_lbl_icon: "Icon",
      goal_lbl_notes: "Notes",
      goal_add_entry_btn: "Add Data / Amount",
      goal_entries_title: "Recorded Entries & Contributions for this Goal:",
      goal_entry_modal_title: "Add Amount / Data to Goal",
      goal_entry_lbl_title: "Title",
      goal_entry_ph_title: "Title",
      goal_entry_lbl_amount: "Amount (Toman)",
      goal_progress_of: "of",
      goal_remaining_lbl: "Remaining:",
      goal_completed_lbl: "Goal Completed!",
      goal_no_entries: "No entries added to this goal yet.",
      analytics_header: "Spending & Account Analytics",
      analytics_by_cat: "Spending Breakdown by Category",
      analytics_by_nec: "Essential Needs vs. Optional Wants",
      analytics_by_acc: "Account & Bank Card Balances",
      font_selector_title: "Persian Typography",
      font_vazir_nazanin: "Combined (Vazir + B Nazanin)",
      font_b_nazanin: "B Nazanin Font",
      font_vazir: "Vazir Font",
      settings_sync_title: "Backup & Data Sync (iPhone ↔ Windows Desktop)",
      settings_sync_desc: "JSON backups (transactions, budget goals & currency rates) are 100% compatible with the Windows Desktop app.",
      btn_export_json: "Export Backup (JSON)",
      btn_import_json: "Import Backup (JSON)",
      btn_export_csv: "Export Excel (CSV)",
      btn_reset_demo: "Load sample data (optional)",
      btn_clear_all: "Clear All Data",
      confirm_sample_data: "Sample data replaces your current transactions and goals. Continue?",
      ios_install_tip_title: "📲 Install on iPhone Home Screen (iOS):",
      ios_install_tip_desc: "In iPhone Safari, tap Share and select 'Add to Home Screen' for a full-screen offline experience.",
      toast_saved: "Saved successfully ✓",
      toast_deleted: "Deleted",
      toast_restored: "Restored",
      btn_undo: "Undo",
      btn_close: "Close",
      confirm_delete: "Are you sure you want to delete this item?",
      err_title: "Please enter a title.",
      err_amount: "Please enter a valid amount greater than zero.",
      security_title: "App Lock (PIN and biometrics)",
      security_desc: "Set a PIN for the app's on-screen lock. On supported devices, you can also enable Face ID or fingerprint; the PIN remains available as a fallback.",
      page_security_title: "Security & lock",
      page_security_sub: "Passcode, Face ID and recovery code",
      biometric_setting_desc: "Face ID on iPhone or fingerprint on Android, when supported by the browser and device. This only unlocks the interface lock; it does not change data encryption.",
      biometric_requires_pin: "Set an app PIN first to enable Face ID or fingerprint unlock.",
      biometric_enable: "Enable Face ID / fingerprint",
      biometric_disable: "Disable biometric unlock",
      biometric_unlock: "Unlock with Face ID / fingerprint",
      biometric_enabled_toast: "Biometric unlock enabled; your PIN remains available.",
      biometric_disabled_toast: "Biometric unlock disabled.",
      biometric_unsupported: "This browser or device does not offer a compatible biometric authenticator. Your PIN still works.",
      biometric_setup_cancelled: "Biometric setup was cancelled; your PIN still works.",
      biometric_setup_failed: "Biometric unlock could not be set up; your PIN still works.",
      biometric_unlock_failed: "Biometric verification did not complete. Try again or enter your PIN.",
      pin_placeholder: "PIN",
      btn_set_pin: "Enable / Update PIN",
      btn_remove_pin: "Disable Lock",
      lock_screen_title: "App Locked",
      lock_screen_sub: "Enter your PIN passcode to continue",
      lock_screen_biometric_sub: "Enter your PIN or use Face ID / fingerprint",
      btn_unlock: "Unlock App",
      err_pin_invalid: "The passcode must be 4 to 6 digits.",
      err_pin_wrong: "Incorrect PIN passcode!",
      security_recovery_title: "Recovery code",
      security_recovery_desc: "If you forget your passcode, this code unlocks the app. Keep it somewhere safe, outside the phone.",
      security_recovery_unset: "No recovery code yet.",
      security_recovery_set: "A recovery code is active.",
      security_recovery_used_hint: "This code has been used to sign in at least once; consider creating a new one.",
      security_recovery_requires_pin: "Set a passcode first to create a recovery code.",
      btn_create_recovery: "Create recovery code",
      btn_regenerate_recovery: "Create a new code",
      btn_remove_recovery: "Remove recovery code",
      recovery_toast_created: "Recovery code created; keep it somewhere safe.",
      recovery_toast_removed: "Recovery code removed.",
      recovery_modal_title: "Your recovery code",
      recovery_modal_body: "Write this code down or store it somewhere safe. It will not be shown again, so keep it somewhere you trust.",
      recovery_copy: "Copy code",
      recovery_copied: "Code copied",
      recovery_copy_failed: "Could not copy; write the code down manually.",
      recovery_done: "I saved it",
      lock_forgot_pin: "I forgot my passcode",
      recovery_options_title: "Recover access",
      recovery_options_hint: "Pick a way to get back into the app.",
      pin_confirm_title: "Confirm passcode",
      pin_confirm_body: "Enter your current passcode to continue.",
      pin_confirm_cta: "Confirm",
      pin_confirm_wrong: "That passcode is not correct.",
      pin_confirm_disable_title: "Turn the lock off",
      pin_confirm_disable_body: "Enter your current passcode to switch the app lock off.",
      pin_confirm_disable_cta: "Turn off",
      pin_disabled_toast: "App lock turned off.",
      recovery_option_code: "Unlock with a recovery code",
      recovery_option_code_hint: "Enter the code you saved when you set it up.",
      recovery_option_erase: "Erase everything and start over",
      recovery_option_erase_hint: "Without a recovery code, the only way back in is to erase the encrypted data on this device. This cannot be undone.",
      recovery_code_placeholder: "Recovery code (e.g. ABCD-EFGH-JKLM-NPQR)",
      btn_recovery_unlock: "Unlock with recovery code",
      recovery_code_wrong: "That recovery code is not correct.",
      recovery_success_toast: "Signed in with your recovery code. Your passcode and code are unchanged; create a fresh code in Settings whenever you like.",
      recovery_erase_confirm: "Every transaction, goal and setting on this device will be deleted for good. Are you sure?",
      recovery_erase_second_confirm: "Last warning: this data cannot be recovered. Continue?",
      recovery_erase_toast: "All data erased.",
      recovery_not_set_title: "No recovery code set",
      recovery_not_set_hint: "To unlock with a recovery code you first need to create one in Settings → Security. Otherwise you can only erase the data."
    }
  };

  const PERSIAN_DIGITS = ["۰", "۱", "۲", "۳", "۴", "۵", "۶", "۷", "۸", "۹"];

  function toPersianDigits(str) {
    return String(str).replace(/\d/g, (d) => PERSIAN_DIGITS[Number(d)]);
  }

  function toEnglishDigits(str) {
    return String(str)
      .replace(/[۰-۹]/g, (d) => String("۰۱۲۳۴۵۶۷۸۹".indexOf(d)))
      .replace(/[٠-٩]/g, (d) => String("٠١٢٣٤٥٦٧٨٩".indexOf(d)));
  }

  function gregorianToJalali(gy, gm, gd) {
    const g_d_m = [0, 31, 59, 90, 120, 151, 181, 212, 243, 273, 304, 334];
    let jy = gy > 1600 ? 979 : 0;
    gy -= gy > 1600 ? 1600 : 621;
    const gy2 = gm > 2 ? gy + 1 : gy;
    let days =
      365 * gy +
      Math.floor((gy2 + 3) / 4) -
      Math.floor((gy2 + 99) / 100) +
      Math.floor((gy2 + 399) / 400) -
      80 +
      gd +
      g_d_m[gm - 1];
    jy += 33 * Math.floor(days / 12053);
    days %= 12053;
    jy += 4 * Math.floor(days / 1461);
    days %= 1461;
    if (days > 365) {
      jy += Math.floor((days - 1) / 365);
      days = (days - 1) % 365;
    }
    const jm = days < 186 ? 1 + Math.floor(days / 31) : 7 + Math.floor((days - 186) / 30);
    const jd = 1 + (days < 186 ? days % 31 : (days - 186) % 30);
    return [jy, jm, jd];
  }

  function jalaliToGregorian(jy, jm, jd) {
    jy += 1595;
    let days =
      -355668 +
      365 * jy +
      Math.floor(jy / 33) * 8 +
      Math.floor(((jy % 33) + 3) / 4) +
      jd +
      (jm < 7 ? (jm - 1) * 31 : (jm - 7) * 30 + 186);
    let gy = 400 * Math.floor(days / 146097);
    days %= 146097;
    if (days > 36524) {
      days--;
      gy += 100 * Math.floor(days / 36524);
      days %= 36524;
      if (days >= 365) days++;
    }
    gy += 4 * Math.floor(days / 1461);
    days %= 1461;
    if (days > 365) {
      gy += Math.floor((days - 1) / 365);
      days = (days - 1) % 365;
    }
    let gd = days + 1;
    const isLeap = (gy % 4 === 0 && gy % 100 !== 0) || gy % 400 === 0;
    const sal_a = [0, 31, isLeap ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
    let gm = 0;
    while (gm < 13 && gd > sal_a[gm]) {
      gd -= sal_a[gm];
      gm++;
    }
    return [gy, gm, gd];
  }

  function pad2(n) {
    return String(n).padStart(2, "0");
  }

  function todayJalaliStr() {
    const now = new Date();
    const [jy, jm, jd] = gregorianToJalali(now.getFullYear(), now.getMonth() + 1, now.getDate());
    return `${jy}/${pad2(jm)}/${pad2(jd)}`;
  }

  // Parses Jalali or Gregorian input. When the value cannot be read, the
  // optional fallback (e.g. the date a transaction already had) wins; only a
  // brand new record with no date at all falls back to today.
  function parseDateInput(dateStr, fallbackStr = "") {
    // Dots are used as separators too ("۱۴۰۵.۰۷.۲۵" in bank messages).
    const clean = toEnglishDigits(String(dateStr || "").trim()).replace(/[-.]/g, "/");
    let parts = clean.split("/").map((p) => parseInt(p, 10)).filter((n) => !isNaN(n));
    // Day-first input ("25/07/1405"): the year is at the end, so read it from
    // there instead of silently ending up on today's date.
    if (parts.length === 3) {
      const [a, b, c] = parts;
      const yearLast = c >= 1300 && c <= 1550 || c >= 1900 && c <= 2200;
      const yearFirst = a >= 1300 && a <= 1550 || a >= 1900 && a <= 2200;
      if (!yearFirst && yearLast) parts = [c, b, a];
    }
    if (parts.length === 3) {
      const [y, m, d] = parts;
      if (y >= 1300 && y <= 1550) {
        const [gy, gm, gd] = jalaliToGregorian(y, m, d);
        return {
          iso_date: `${gy}-${pad2(gm)}-${pad2(gd)}`,
          jalali_date: `${y}/${pad2(m)}/${pad2(d)}`
        };
      } else if (y >= 1900 && y <= 2200) {
        const [jy, jm, jd] = gregorianToJalali(y, m, d);
        return {
          iso_date: `${y}-${pad2(m)}-${pad2(d)}`,
          jalali_date: `${jy}/${pad2(jm)}/${pad2(jd)}`
        };
      }
    }
    // Nothing usable in the primary value: try the record's previous date
    // before resorting to today (an update must never move a transaction).
    const fallback = toEnglishDigits(String(fallbackStr || "").trim()).replace(/-/g, "/");
    if (fallback && fallback !== clean && /\d/.test(fallback)) {
      return parseDateInput(fallback, "");
    }
    const now = new Date();
    const [jy, jm, jd] = gregorianToJalali(now.getFullYear(), now.getMonth() + 1, now.getDate());
    return {
      iso_date: `${now.getFullYear()}-${pad2(now.getMonth() + 1)}-${pad2(now.getDate())}`,
      jalali_date: `${jy}/${pad2(jm)}/${pad2(jd)}`
    };
  }

  function formatDateDisplay(isoDate, jalaliDate, lang = "fa") {
    const jStr = jalaliDate || parseDateInput(isoDate).jalali_date;
    if (lang === "fa") {
      const parts = toEnglishDigits(jStr).split("/").map((x) => parseInt(x, 10));
      if (parts.length === 3 && parts[1] >= 1 && parts[1] <= 12) {
        return toPersianDigits(`${parts[2]} ${JALALI_MONTHS_FA[parts[1]]} ${parts[0]}`);
      }
      return toPersianDigits(jStr);
    }
    return `${isoDate || ""} (${jStr})`;
  }

  function formatNumber(amount, lang = "fa", decimals = 0) {
    const num = Number(amount) || 0;
    const formatted = num.toLocaleString("en-US", {
      minimumFractionDigits: 0,
      maximumFractionDigits: decimals
    });
    return lang === "fa" ? toPersianDigits(formatted) : formatted;
  }

  function formatToman(amount, lang = "fa", withUnit = true) {
    const s = formatNumber(Math.round(Number(amount) || 0), lang, 0);
    if (!withUnit) return s;
    return lang === "fa" ? `${s} تومان` : `${s} Toman`;
  }

  const FA_ONES = ["", "یک", "دو", "سه", "چهار", "پنج", "شش", "هفت", "هشت", "نه"];
  const FA_TEENS = ["ده", "یازده", "دوازده", "سیزده", "چهارده", "پانزده", "شانزده", "هفده", "هجده", "نوزده"];
  const FA_TENS = ["", "ده", "بیست", "سی", "چهل", "پنجاه", "شصت", "هفتاد", "هشتاد", "نود"];
  const FA_HUNDREDS = ["", "صد", "دویست", "سیصد", "چهارصد", "پانصد", "ششصد", "هفتصد", "هشتصد", "نهصد"];
  const FA_SCALES = ["", "هزار", "میلیون", "میلیارد", "تریلیون"];

  function threeDigitsToFa(n) {
    if (n === 0) return "";
    const parts = [];
    const h = Math.floor(n / 100);
    const rem = n % 100;
    if (h > 0) parts.push(FA_HUNDREDS[h]);
    if (rem >= 10 && rem <= 19) {
      parts.push(FA_TEENS[rem - 10]);
    } else {
      const t = Math.floor(rem / 10);
      const o = rem % 10;
      if (t > 0) parts.push(FA_TENS[t]);
      if (o > 0) parts.push(FA_ONES[o]);
    }
    return parts.join(" و ");
  }

  function tomanToWords(amount, lang = "fa") {
    const n = Math.round(Math.abs(Number(amount) || 0));
    if (n === 0) return "";
    if (lang === "fa") {
      const chunks = [];
      let temp = n;
      let scaleIdx = 0;
      while (temp > 0 && scaleIdx < FA_SCALES.length) {
        const chunk = temp % 1000;
        if (chunk > 0) {
          const w = threeDigitsToFa(chunk);
          const sc = FA_SCALES[scaleIdx];
          chunks.unshift(`${w} ${sc}`.trim());
        }
        temp = Math.floor(temp / 1000);
        scaleIdx++;
      }
      return `${chunks.join(" و ")} تومان`;
    } else {
      const scales = [
        [1e12, "Trillion"],
        [1e9, "Billion"],
        [1e6, "Million"],
        [1e3, "Thousand"],
        [1, ""]
      ];
      const parts = [];
      let rem = n;
      for (const [val, label] of scales) {
        if (rem >= val) {
          const cnt = Math.floor(rem / val);
          rem %= val;
          parts.push(`${cnt.toLocaleString("en-US")} ${label}`.trim());
        }
      }
      return `${parts.join(", ")} Toman`;
    }
  }

  function tr(key, lang = "fa") {
    const d = DICT[lang] || DICT.fa;
    return d[key] || DICT.en[key] || key;
  }

  function getDynamicTodayBanner(lang = "fa") {
    const now = new Date();
    const [jy, jm, jd] = gregorianToJalali(now.getFullYear(), now.getMonth() + 1, now.getDate());
    const jalNum = `${jy}/${pad2(jm)}/${pad2(jd)}`;
    const isoNum = `${now.getFullYear()}-${pad2(now.getMonth() + 1)}-${pad2(now.getDate())}`;
    const timeStr = `${pad2(now.getHours())}:${pad2(now.getMinutes())}`;
    const weekdaysFa = ["یک‌شنبه", "دوشنبه", "سه‌شنبه", "چهارشنبه", "پنج‌شنبه", "جمعه", "شنبه"];
    const weekdaysEn = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
    if (lang === "fa") {
      const wd = weekdaysFa[now.getDay()];
      const mName = JALALI_MONTHS_FA[jm] || String(jm);
      return toPersianDigits(`${timeStr}\n${wd} ${jd} ${mName} ${jy} (${jalNum})\n${isoNum}`);
    }
    return `${timeStr}\n${weekdaysEn[now.getDay()]}, ${jalNum}\n${isoNum}`;
  }

  function syncCmsLists(cmsItems) {
    if (!Array.isArray(cmsItems) || cmsItems.length === 0) return;
    const cats = [];
    const accs = [];
    const necs = [];
    const merchants = [];
    const tags = [];
    const titles = [];

    for (const item of cmsItems) {
      const gtype = item.group_type || "";
      const code = item.code || item.id || "";
      const fa = item.name_fa || item.fa || code;
      const en = item.name_en || item.en || fa;
      const icon = item.icon !== undefined ? item.icon : "";
      const color = item.color || "#6366F1";
      const entry = { id: code, cms_id: item.id || code, icon, color, fa, en };

      if (gtype === "expense_category") {
        entry.type = "expense";
        cats.push(entry);
      } else if (gtype === "income_category") {
        entry.type = "income";
        cats.push(entry);
      } else if (gtype === "micro_category") {
        entry.type = "micro";
        cats.push(entry);
      } else if (gtype === "account") {
        const suffix = item.card_number ? ` • ${item.card_number.slice(-4)}` : "";
        entry.fa += suffix;
        entry.en += suffix;
        accs.push(entry);
      } else if (gtype === "necessity") {
        necs.push(entry);
      } else if (gtype === "merchant") {
        merchants.push(entry);
      } else if (gtype === "tag") {
        tags.push(entry);
      } else if (gtype === "quick_title") {
        titles.push(entry);
      }
    }

    if (cats.length > 0) {
      CATEGORIES.length = 0;
      CATEGORIES.push(...cats);
    }
    if (accs.length > 0) {
      ACCOUNTS.length = 0;
      ACCOUNTS.push(...accs);
    }
    if (necs.length > 0) {
      NECESSITY_LEVELS.length = 0;
      NECESSITY_LEVELS.push(...necs);
    }
    CUSTOM_MERCHANTS.length = 0;
    CUSTOM_MERCHANTS.push(...merchants);
    CUSTOM_TAGS.length = 0;
    CUSTOM_TAGS.push(...tags);
    CUSTOM_TITLES.length = 0;
    CUSTOM_TITLES.push(...titles);
  }

  const UNCATEGORIZED_META = { id: "uncategorized", type: "expense", icon: "▫", color: "#94A3B8", fa: "بدون دسته‌بندی", en: "Uncategorized" };
  const UNSET_NECESSITY_META = { id: "unset", icon: "", color: "#94A3B8", fa: "تعیین‌نشده", en: "Not set" };

  function getCategoryMeta(catId) {
    // An SMS import can save a transaction before a category is chosen.
    if (!catId || catId === "uncategorized") return UNCATEGORIZED_META;
    return (
      CATEGORIES.find((c) => c.id === catId) || {
        id: catId,
        type: "expense",
        icon: "",
        color: "#64748B",
        fa: catId,
        en: catId
      }
    );
  }

  function getAccountMeta(accId) {
    if (accId === "unknown_card") {
      return { id: accId, icon: "❔", color: "#94A3B8", fa: "کارت ناشناس", en: "Unknown card" };
    }
    return (
      ACCOUNTS.find((a) => a.id === accId) || {
        id: accId,
        icon: "",
        fa: accId,
        en: accId
      }
    );
  }

  function getNecessityMeta(necId) {
    if (!necId || necId === "unset") return UNSET_NECESSITY_META;
    return NECESSITY_LEVELS.find((n) => n.id === necId) || NECESSITY_LEVELS[0];
  }

  return {
    DEFAULT_CATEGORIES,
    DEFAULT_ACCOUNTS,
    DEFAULT_NECESSITY_LEVELS,
    DEFAULT_MERCHANTS,
    DEFAULT_TAGS,
    DEFAULT_QUICK_TITLES,
    CATEGORIES,
    ACCOUNTS,
    NECESSITY_LEVELS,
    CUSTOM_MERCHANTS,
    CUSTOM_TAGS,
    CUSTOM_TITLES,
    CMS_ICON_CHOICES,
    CMS_COLOR_CHOICES,
    DEFAULT_CURRENCIES,
    TX_TYPES,
    EXPENSE_LIKE_TYPES,
    normalizeTxType,
    categoryGroupForType,
    tr,
    toPersianDigits,
    toEnglishDigits,
    todayJalaliStr,
    getDynamicTodayBanner,
    syncCmsLists,
    parseDateInput,
    jalaliToGregorian,
    gregorianToJalali,
    formatDateDisplay,
    formatNumber,
    formatToman,
    tomanToWords,
    getCategoryMeta,
    getAccountMeta,
    getNecessityMeta
  };
})();
