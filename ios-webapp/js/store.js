/**
 * Offline Data Store, Goals/Projects Manager, Live Exchange Rate Fetcher & Analytics Engine
 * for the iOS / iPhone Web App.
 */

window.AppStore = (() => {
  const STORAGE_KEY = "accounting_assistant_ios_v1";

  // Global cross-rate ratios relative to 1 USD (updated automatically by free live API)
  let globalUsdRatios = {
    EUR: 0.92,     // 1 USD = 0.92 EUR -> 1 EUR = USD_TOMAN / 0.92
    GBP: 0.77,     // 1 USD = 0.77 GBP
    TRY: 34.5,     // 1 USD = 34.5 TRY
    AED: 3.6725,   // 1 USD = 3.6725 AED
    CAD: 1.39,     // 1 USD = 1.39 CAD
    JPY: 152.0,    // 1 USD = 152 JPY
    CNY: 7.20,     // 1 USD = 7.20 CNY
    XAU: 0.00036   // 1 USD in Troy Ounces of Gold (~$2780/oz)
  };

  function generateId(prefix = "id") {
    if (window.crypto && crypto.randomUUID) return crypto.randomUUID();
    return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 9)}`;
  }

  function makeRelativeDates(daysAgo) {
    const d = new Date();
    d.setDate(d.getDate() - daysAgo);
    const iso = d.toISOString().split("T")[0];
    return window.AppI18n.parseDateInput(iso);
  }

  // Sample transactions: only used by the opt-in "load sample data" action.
  function getDemoTransactions() {
    const samples = [
      // --- Income ---
      { tx_type: "income", title: "حقوق و دستمزد ماهانه", amount_toman: 38000000, category: "salary", account: "main_card", merchant: "شرکت فناوری پارس", days_ago: 15, necessity: "essential", tags: "حقوق, ماهانه", notes: "واریز حقوق پایه و مزایای ماه جاری" },
      { tx_type: "income", title: "پروژه طراحی رابط کاربری و توسعه وب", amount_toman: 14500000, category: "freelance", account: "savings_card", merchant: "کارفرمای خصوصی", days_ago: 10, necessity: "savings", tags: "فریلنسری, پروژه", notes: "تسویه مرحله دوم پروژه نرم‌افزاری" },
      { tx_type: "income", title: "سود ماهانه صندوق درآمد ثابت", amount_toman: 2150000, category: "investment", account: "savings_card", merchant: "کارگزاری مفید", days_ago: 5, necessity: "savings", tags: "سود, بورس", notes: "واریز سود ماهانه صندوق سرمایه‌گذاری" },
      { tx_type: "income", title: "فروش산Pour لپ‌تاپ قدیمی", amount_toman: 12000000, category: "sales", account: "secondary_card", merchant: "خریدار شخصی", days_ago: 20, necessity: "optional", tags: "فروش, دوم‌دست", notes: "فروش لپ‌تاپ قبلی برای ارتقای سیستم" },
      { tx_type: "income", title: "هدیه عید семейانه", amount_toman: 5000000, category: "gift", account: "cash_wallet", merchant: "خانواده", days_ago: 18, necessity: "optional", tags: "هدیه, عید", notes: "پداش عید فطر از والدین" },
      { tx_type: "income", title: "دریافت وجه از一来ی مشتری", amount_toman: 8750000, category: "other_income", account: "main_card", merchant: "مشتری dauer", days_ago: 14, necessity: "essential", tags: "دیگذار, مشتری", notes: "تسویه فاکتور 프로젝ت قبلی" },

      // --- Expense: groceries ---
      { tx_type: "expense", title: "خرید هفتگی سوپرمارکت و پروتئین", amount_toman: 2850000, category: "groceries", account: "main_card", merchant: "هایپراستار / کوروش", days_ago: 6, necessity: "essential", tags: "خوراک, خانه", notes: "لبنیات، مرغ، میوه، برنج و اقلام مصرفی منزل" },
      { tx_type: "expense", title: "خرید میوه و سبزیجات تازه", amount_toman: 680000, category: "groceries", account: "cash_wallet", merchant: "بازار منطقه‌ای", days_ago: 2, necessity: "essential", tags: "میوه, سبزی", notes: "میوه‌های فصلی و سبزیجات تازه" },

      // --- Expense: restaurant ---
      { tx_type: "expense", title: "کافه و شام با دوستان", amount_toman: 980000, category: "restaurant", account: "main_card", merchant: "کافه رستوران لمیز", days_ago: 4, necessity: "optional", tags: "کافه, دورهمی", notes: "پیتزا، قهوه و دسر" },
      { tx_type: "expense", title: "نهار کار با همکاران", amount_toman: 420000, category: "restaurant", account: "cash_wallet", merchant: "رستورانFast Food", days_ago: 1, necessity: "optional", tags: "نهار, کار", notes: "نهار گروهی در روز کار" },

      // --- Expense: transport ---
      { tx_type: "expense", title: "سفرهای درون‌شهری اسنپ و بنزین", amount_toman: 720000, category: "transport", account: "cash_wallet", merchant: "اسنپ / پمپ بنزین", days_ago: 2, necessity: "essential", tags: "رفت‌وآمد, خودرو", notes: "هزینه تردد هفتگی و سوخت" },
      { tx_type: "expense", title: "بلیت}carter قطار به شمال", amount_toman: 1550000, category: "transport", account: "secondary_card", merchant: "رجایی راه آهن", days_ago: 11, necessity: "optional", tags: "سفر, قطار", notes: "بلیت RowTrip برای تعطیلات" },

      // --- Expense: housing_bills ---
      { tx_type: "expense", title: "اجاره خانه و شارژ ساختمان", amount_toman: 9500000, category: "housing_bills", account: "main_card", merchant: "صاحب‌خانه و مدیریت ساختمان", days_ago: 10, necessity: "essential", tags: "اجاره, قبوض", notes: "پرداخت اجاره ماهانه + شارژ و قبض برق و گاز" },
      { tx_type: "expense", title: " Шарژ و invoice تلفن همراه", amount_toman: 350000, category: "housing_bills", account: "main_card", merchant: "همراه‌اول / ایرانسل", days_ago: 3, necessity: "essential", tags: "تلفن, شارژ", notes: "شарژ ماهانه خط همراه" },

      // --- Expense: shopping ---
      { tx_type: "expense", title: "خرید هدفون بی‌سیم و جانبی موبایل", amount_toman: 3400000, category: "shopping", account: "main_card", merchant: "دیجی‌کالا", days_ago: 3, necessity: "optional", tags: "گجت, دیجیتال", notes: "همراه با گارانتی ۱۸ ماهه شرکتی" },
      { tx_type: "expense", title: "پوشاک فصل بهار", amount_toman: 2200000, category: "shopping", account: "savings_card", merchant: "فروشگاه پوشاک", days_ago: 9, necessity: "optional", tags: "پوشاک, فصل", notes: "بدن‌ 충분 و جین pant" },

      // --- Expense: health ---
      { tx_type: "expense", title: "ب visite دکتر و داروها", amount_toman: 850000, category: "health", account: "cash_wallet", merchant: "defense کلینیک", days_ago: 8, necessity: "essential", tags: "پزشک, دارو", notes: "معاینه تخصصی و نسخه دارویی" },
      { tx_type: "expense", title: "آرایشگاه و مراقبت پوست", amount_toman: 600000, category: "health", account: "main_card", merchant: "آرایشگاه زیبا", days_ago: 13, necessity: "optional", tags: "آرایش, زیبایی", notes: "مراقبت從ی پوست و مو" },

      // --- Expense: entertainment ---
      { tx_type: "expense", title: "تمدید اینترنت فیبر نوری و اشتراک‌ها", amount_toman: 640000, category: "entertainment", account: "main_card", merchant: "مخابرات / فیلیمو", days_ago: 1, necessity: "essential", tags: "اینترنت, اشتراک", notes: "بسته سه ماهه اینترنت پرسرعت" },
      { tx_type: "expense", title: "بلیت سینما و تفریحات", amount_toman: 450000, category: "entertainment", account: "cash_wallet", merchant: "سینمات city", days_ago: 7, necessity: "optional", tags: "سینما, تفریح", notes: "بلیت دو نفره برای فیلم جدید" },

      // --- Expense: installments ---
      { tx_type: "expense", title: "قسط ماشین و اموال", amount_toman: 4500000, category: "installments", account: "main_card", merchant: "بانک و엑주차", days_ago: 5, necessity: "essential", tags: "قسط, اموال", notes: "قسط ماهانه خودرو و املاك" },
      { tx_type: "expense", title: "بدهی کارت اعتباری", amount_toman: 3200000, category: "installments", account: "secondary_card", merchant: "بانک قرضالحسنه", days_ago: 16, necessity: "essential", tags: "بدهی, کارت", notes: "پرداخت缺西亚 فatur krt ehtebar" },

      // --- Expense: education ---
      { tx_type: "expense", title: "دوره آموزش برنامه‌نویسی", amount_toman: 5500000, category: "education", account: "savings_card", merchant: "آموزشگاه کوشیار", days_ago: 14, necessity: "optional", tags: "آموزش, کدنویسی", notes: "دوره پیشرفته React و جاوااسکریپت" },
      { tx_type: "expense", title: "خرید کتاب و کتابچه", amount_toman: 320000, category: "education", account: "cash_wallet", merchant: "فروشگاه کتاب", days_ago: 11, necessity: "optional", tags: "کتاب, مطالع", notes: "کتاب‌های تخصصی کاربری" },

      // --- Expense: other_expense ---
      { tx_type: "expense", title: "سایر هزینه‌های المنزل", amount_toman: 950000, category: "other_expense", account: "main_card", merchant: "فروشگاه لوازم خانگی", days_ago: 4, necessity: "optional", tags: "منزل, گونها", notes: "خرید لوازم nieu 가정" },

      // --- Micro: micro_commute ---
      { tx_type: "micro", title: "رفت‌وآمد روزانه (مترو و اتوبوس)", amount_toman: 18000, category: "micro_commute", account: "cash_wallet", merchant: "مترو و اتوبوسرانی", days_ago: 1, necessity: "essential", tags: "رفت‌وآمد, روزانه", notes: "کرایه رفت و برگشت محل کار" },
      { tx_type: "micro", title: "آژانس Snapp دو طرفه", amount_toman: 85000, category: "micro_commute", account: "cash_wallet", merchant: "اسنپ", days_ago: 0, necessity: "essential", tags: "آژانس, تردد", notes: "روانلی Snapp به محل کار و بازگشت" },

      // --- Micro: micro_coffee ---
      { tx_type: "micro", title: "قهوه و میان‌وعده روزانه", amount_toman: 45000, category: "micro_coffee", account: "cash_wallet", merchant: "کافه محل", days_ago: 0, necessity: "optional", tags: "قهوه, روزانه", notes: "قهوه صبحگاهی و میان‌وعده" },
      { tx_type: "micro", title: "چای و Ngô 바질 در کافه", amount_toman: 35000, category: "micro_coffee", account: "cash_wallet", merchant: "کافه tradicional", days_ago: 2, necessity: "optional", tags: "چای, منتصف", notes: "چای Послеобеден در کافه محل" },

      // --- Micro: micro_transit ---
      { tx_type: "micro", title: "بلیت مترو و اتوبوس", amount_toman: 12000, category: "micro_transit", account: "cash_wallet", merchant: "تمپلیس حمل‌ونقل", days_ago: 1, necessity: "essential", tags: "بلیت, کرایه", notes: "کارت بلیت شهر" },
      { tx_type: "micro", title: "پارکینگ مرکز تجاری", amount_toman: 25000, category: "micro_parking", account: "cash_wallet", merchant: "پارکینگ음악", days_ago: 3, necessity: "optional", tags: "پارکینگ, عوارض", notes: "پار克留 ۲ ساعته در مرکز" },

      // --- Micro: micro_daily ---
      { tx_type: "micro", title: "خریدهای خرد روزانه", amount_toman: 65000, category: "micro_daily", account: "cash_wallet", merchant: "مغازه محل", days_ago: 0, necessity: "optional", tags: "خرید, خرد", notes: "نöse و اقتام مصرفی روزانه" },
      { tx_type: "micro", title: "ناشتہ و snacks صبح", amount_toman: 28000, category: "micro_daily", account: "cash_wallet", merchant: "بف.scroll", days_ago: 1, necessity: "optional", tags: "ناشتہ, سنک", notes: "غذای صبحگاهی سریع" },

      // --- Micro: other_micro ---
      { tx_type: "micro", title: "سایر هزینه‌های خرد", amount_toman: 42000, category: "other_micro", account: "cash_wallet", merchant: "فروشگاه راحت", days_ago: 2, necessity: "optional", tags: "خرد, sundry", notes: "هزینه‌های经济 sundry" }
    ];

    return samples.map((s) => {
      const dates = makeRelativeDates(s.days_ago);
      const now = new Date().toISOString();
      return {
        id: generateId("tx"),
        tx_type: s.tx_type,
        title: s.title,
        amount_toman: s.amount_toman,
        category: s.category,
        account: s.account,
        merchant: s.merchant,
        // transaction_date / transaction_jalali_date = the actual payment date
        // the user sets (used for display & sorting in the transaction page)
        transaction_date: dates.iso_date,
        transaction_jalali_date: dates.jalali_date,
        // iso_date / jalali_date kept for backward compatibility
        iso_date: dates.iso_date,
        jalali_date: dates.jalali_date,
        necessity: s.necessity,
        tags: s.tags,
        notes: s.notes,
        created_at: now,
        updated_at: now
      };
    });
  }

  function getDemoGoals() {
    const d1 = makeRelativeDates(10);
    const d2 = makeRelativeDates(3);
    return [
      {
        id: generateId("goal"),
        title: "پروژه خرید لپ‌تاپ / ارتقای سیستم",
        icon: "💻",
        color: "#6366F1",
        target_toman: 65000000,
        deadline: "1405/10/01",
        notes: "پس‌انداز هدفمند برای خرید لپ‌تاپ جدید کاری",
        entries: [
          {
            id: generateId("ge"),
            title: "پس‌انداز مرحله اول از حقوق",
            amount_toman: 18000000,
            jalali_date: d1.jalali_date,
            notes: "انتقال به کارت پس‌انداز"
          },
          {
            id: generateId("ge"),
            title: "درآمد پروژه فریلنسری",
            amount_toman: 14500000,
            jalali_date: d2.jalali_date,
            notes: "اختصاص کل دریافتی پروژه به هدف لپ‌تاپ"
          }
        ]
      },
      {
        id: generateId("goal"),
        title: "بودجه سفر و تعطیلات",
        icon: "✈️",
        color: "#10B981",
        target_toman: 25000000,
        deadline: "1405/09/15",
        notes: "هزینه بلیط، اقامت و گشت‌وگذار",
        entries: [
          {
            id: generateId("ge"),
            title: "واریز اولیه صندوق سفر",
            amount_toman: 9500000,
            jalali_date: d2.jalali_date,
            notes: ""
          }
        ]
      }
    ];
  }

  function getDefaultCmsItems() {
    const I = window.AppI18n;
    const list = [];
    for (const c of I.DEFAULT_CATEGORIES) {
      const gtype = I.categoryGroupForType(c.type);
      list.push({
        id: `${gtype}:${c.id}`,
        group_type: gtype,
        code: c.id,
        name_fa: c.fa,
        name_en: c.en,
        icon: c.icon || "",
        color: c.color || "#6366F1"
      });
    }
    for (const a of I.DEFAULT_ACCOUNTS) {
      list.push({
        id: `account:${a.id}`,
        group_type: "account",
        code: a.id,
        name_fa: a.fa,
        name_en: a.en,
        icon: a.icon || "",
        color: a.color || "#6366F1"
      });
    }
    for (const n of I.DEFAULT_NECESSITY_LEVELS) {
      list.push({
        id: `necessity:${n.id}`,
        group_type: "necessity",
        code: n.id,
        name_fa: n.fa,
        name_en: n.en,
        icon: n.icon || "",
        color: n.color || "#10B981"
      });
    }
    for (const m of I.DEFAULT_MERCHANTS) {
      list.push({
        id: `merchant:${m.id}`,
        group_type: "merchant",
        code: m.id,
        name_fa: m.fa,
        name_en: m.en,
        icon: m.icon || "",
        color: m.color || "#3B82F6"
      });
    }
    for (const t of I.DEFAULT_TAGS) {
      list.push({
        id: `tag:${t.id}`,
        group_type: "tag",
        code: t.id,
        name_fa: t.fa,
        name_en: t.en,
        icon: t.icon || "",
        color: t.color || "#8B5CF6"
      });
    }
    for (const qt of I.DEFAULT_QUICK_TITLES) {
      list.push({
        id: `quick_title:${qt.id}`,
        group_type: "quick_title",
        code: qt.id,
        name_fa: qt.fa,
        name_en: qt.en,
        icon: qt.icon || "",
        color: qt.color || "#10B981"
      });
    }
    return list;
  }

  // --- Profiles -------------------------------------------------------------
  // A profile is a whole separate set of books on the same device: its own
  // transactions, goals, accounts/categories/custom data, currencies and its own
  // settings (appearance included). Nothing is shared between two profiles except
  // the encryption key and the things that belong to the install rather than to
  // the books (device identity, biometric lock, the feedback admin session).
  //
  // Stored shape: { profiles: [{id, settings, cms_items, currencies,
  // transactions, goals}], active_profile_id }. An installation written before
  // this existed is migrated on load: its single set of books becomes the first
  // profile, untouched.
  const PROFILE_SETTINGS = [
    "language", "theme", "font_choice", "monthly_budget_toman", "dashboard_goal_id",
    "dash_show_kpis", "dash_show_budget", "dash_show_charts", "dash_show_recent",
    "dash_show_quick", "dash_show_sms", "dash_show_week", "dash_show_motivation",
    "iphone_frame", "mask_amounts", "draft_ttl_minutes",
    "ui_palette", "ui_accent_color", "ui_background", "ui_background_color",
    "micro_presets", "onboarding_done",
    "motivation", "motivation_last_notice", "favorite_card_id",
    "api_rates_verified", "last_rate_update"
  ];
  // Belong to the install, never to one profile: a lock or a device identity that
  // changed when you switched profile would be a security bug, not a feature.
  const ACCOUNT_SETTINGS = [
    "app_biometric", "app_pin", "app_recovery_code", "app_recovery_created_at",
    "app_recovery_used_at", "device_identity", "feedback_admin_session",
    "feedback_tickets", "notifications_permission"
  ];
  const PROFILE_COLORS = ["classic", "ocean", "violet", "sunset", "amber", "rose", "slate"];

  // Account settings describe the install (the lock, the device identity, the
  // feedback session). They are stored once at the document root and are never
  // copied into a profile, so switching profile cannot change who can open the
  // app or which device the server sees.
  function splitAccountSettings(settingsBag) {
    const profileSettings = Object.assign({}, settingsBag);
    const account = {};
    for (const key of ACCOUNT_SETTINGS) {
      if (Object.prototype.hasOwnProperty.call(profileSettings, key)) {
        account[key] = profileSettings[key];
        delete profileSettings[key];
      }
    }
    return { profileSettings, account };
  }

  function newProfileId() {
    return `pf-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
  }

  // Migrate only the old built-in glyph for each starter item. A user-chosen icon
  // (including an old symbol glyph) remains untouched unless it exactly matches
  // that item's previous built-in value.
  const LEGACY_DEFAULT_ICONS = {
    "expense_category:groceries": "▤", "expense_category:restaurant": "◍", "expense_category:transport": "⇄",
    "expense_category:housing_bills": "⌂", "expense_category:shopping": "◈", "expense_category:health": "✚",
    "expense_category:entertainment": "▷", "expense_category:installments": "◆", "expense_category:education": "▥",
    "expense_category:other_expense": "○", "income_category:salary": "▣", "income_category:freelance": "▭",
    "income_category:investment": "▲", "income_category:sales": "★", "income_category:gift": "◇",
    "income_category:other_income": "●", "micro_category:micro_commute": "⇢", "micro_category:micro_transit": "⇠",
    "micro_category:micro_parking": "◐", "micro_category:micro_daily": "▤", "micro_category:other_micro": "◍",
    "account:main_card": "⇄", "account:savings_card": "⌂", "account:cash_wallet": "◈",
    "account:secondary_card": "✚", "account:crypto_forex": "▷", "necessity:essential": "◆",
    "necessity:optional": "▥", "necessity:savings": "○", "merchant:digikala": "▣",
    "merchant:hyperstar": "▭", "merchant:snapp": "▲", "merchant:cafe_rest": "★",
    "merchant:employer": "◇", "tag:tag_monthly": "●", "tag:tag_home": "⇢",
    "tag:tag_installment": "⇠", "tag:tag_urgent": "◐", "quick_title:title_groceries": "▤",
    "quick_title:title_rent": "◍", "quick_title:title_taxi": "⇄", "quick_title:title_salary": "⌂"
  };

  function normalizeCmsIcons(items) {
    if (!Array.isArray(items)) return items;
    const defaults = new Map(getDefaultCmsItems().map((item) => [item.id, item.icon]));
    return items.map((item) => {
      const oldIcon = LEGACY_DEFAULT_ICONS[item && item.id];
      if (oldIcon && item.icon === oldIcon && defaults.has(item.id)) {
        return Object.assign({}, item, { icon: defaults.get(item.id) });
      }
      return item;
    });
  }

  function normalizeProfileIcon(value) {
    const text = String(value || "").trim();
    if (!text) return "👤";
    const segments = typeof Intl !== "undefined" && Intl.Segmenter
      ? Array.from(new Intl.Segmenter(undefined, { granularity: "grapheme" }).segment(text), (part) => part.segment)
      : Array.from(text);
    return segments.slice(0, 4).join("");
  }

  function newProfile(name, options = {}) {
    const settings = splitAccountSettings(
      Object.assign({}, createInitialState().settings, options.settings || {})
    ).profileSettings;
    const color = options.color && PROFILE_COLORS.includes(options.color) ? options.color : "classic";
    return {
      id: options.id || newProfileId(),
      name: String(name || "").trim().slice(0, 40),
      color,
      icon: normalizeProfileIcon(options.icon || "👤"),
      // Per-profile appearance: a work profile can be dark ocean while personal
      // stays light classic, which is the point of independent settings.
      settings: Object.assign(settings, {
        theme: options.theme || settings.theme,
        ui_palette: options.palette || color,
        ui_accent_color: options.accent || "",
        ui_background: options.background || "auto",
        ui_background_color: options.backgroundColor || ""
      }),
      // Every profile starts with the starter categories/accounts, so a fresh
      // profile is usable immediately without borrowing another's books.
      cms_items: JSON.parse(JSON.stringify(getDefaultCmsItems())),
      currencies: JSON.parse(JSON.stringify(window.AppI18n.DEFAULT_CURRENCIES)),
      transactions: [],
      goals: []
    };
  }

  function createInitialState() {
    return {
      settings: {
        language: "fa",
        theme: "light",
        font_choice: "vazir_nazanin",
        monthly_budget_toman: 25000000,
        dashboard_goal_id: "all",
        dash_show_kpis: true,
        dash_show_budget: true,
        dash_show_charts: true,
        dash_show_recent: true,
        dash_show_quick: true,
        dash_show_sms: true,
        dash_show_week: true,
        dash_show_motivation: true,
        iphone_frame: true,
        mask_amounts: false,
        draft_ttl_minutes: 5,
        ui_palette: "classic",
        ui_accent_color: "",
        ui_background: "auto",
        ui_background_color: "",
        app_biometric: null,
        app_recovery_code: "",
        app_recovery_created_at: "",
        app_recovery_used_at: "",
        // Saved micro-transaction presets: [{ id, label, amount_toman, category }]
        micro_presets: [],
        last_rate_update: "",
        onboarding_done: false,
        // Personalization answers from More -> Personalization ({ style, progress,
        // cadence, accountability, completedAt }). Empty means "not asked yet".
        motivation: { style: "", progress: "", cadence: "", accountability: "", completedAt: "" },
        // Last time the in-app reminder was shown (ISO date) so cadence is honoured.
        motivation_last_notice: "",
        // The card the user starred on the Bank cards page. One id, or empty.
        favorite_card_id: "",
        // The 12-hour admin session from the Feedback page ({ token, expires_at }),
        // or null. The page password is never stored: only this signed session.
        feedback_admin_session: null
      },
      cms_items: getDefaultCmsItems(),
      currencies: JSON.parse(JSON.stringify(window.AppI18n.DEFAULT_CURRENCIES)),
      // New devices start with an empty ledger. Only the starter CMS data
      // (categories, accounts, necessities, merchants, tags, quick titles)
      // is seeded so the app is usable without any setup. Sample data is
      // available on demand from More -> Data management.
      transactions: [],
      goals: []
    };
  }

  // The live document: profiles plus which one is open. `state` is a view of the
  // active profile (getter below), so every accessor - and everything already
  // written against `state` - keeps working unchanged, one profile at a time.
  let store = null;
  let pendingSave = Promise.resolve();
  let storageError = null;

  function activeProfile() {
    if (!store) return null;
    return store.profiles.find((profile) => profile.id === store.active_profile_id) || store.profiles[0] || null;
  }

  // Everything that used to be `state.settings` and friends now resolves through
  // the open profile. Written as an object literal so reads stay cheap.
  const state = new Proxy({}, {
    get(_target, key) {
      const profile = activeProfile();
      if (!profile) return undefined;
      // A merged view: per-profile settings on top of the account-level ones, so
      // `getSettings().language` and `getSettings().app_biometric` both answer
      // correctly without every caller knowing which bucket a key lives in.
      if (key === "settings") return mergedSettings(profile);
      return profile[key];
    },
    set(_target, key, value) {
      const profile = activeProfile();
      if (profile) profile[key] = value;
      return true;
    },
    has(_target, key) {
      const profile = activeProfile();
      return Boolean(profile) && key in profile;
    },
    ownKeys() {
      const profile = activeProfile();
      return profile ? Reflect.ownKeys(profile) : [];
    },
    getOwnPropertyDescriptor(_target, key) {
      const profile = activeProfile();
      if (!profile || !(key in profile)) return undefined;
      return { enumerable: true, configurable: true, value: profile[key] };
    }
  });

  const ready = (async () => {
    const raw = localStorage.getItem(STORAGE_KEY);
    const parsed = raw ? await window.SecureStorage.decryptState(raw) : null;
    if (parsed && !Array.isArray(parsed.transactions) && !Array.isArray(parsed.profiles)) {
      throw new Error("Invalid stored data; nothing was overwritten.");
    }
    store = loadStore(parsed);
    ensureDefaultCmsItems();
    window.AppI18n.syncCmsLists(activeProfile().cms_items);
    saveState();
    await flush(); // Also migrates legacy plaintext before exposing the UI.
  })();

  // Reads either shape: the profiles document, or the single-books document every
  // earlier version wrote. The older one is upgraded in place - its transactions,
  // goals, custom data and settings become the first profile, so an existing
  // installation opens exactly as it was.
  function loadStore(parsed) {
    if (parsed && Array.isArray(parsed.profiles) && parsed.profiles.length > 0) {
      const profiles = parsed.profiles.map((profile) => normalizeProfile(profile));
      const activeId = profiles.some((profile) => profile.id === parsed.active_profile_id)
        ? parsed.active_profile_id
        : profiles[0].id;
      const account = splitAccountSettings(Object.assign({}, parsed.account_settings || {})).account;
      return { profiles, active_profile_id: activeId, account_settings: Object.assign(defaultAccountSettings(), account) };
    }
    const single = loadState(parsed);
    // The one document becomes profile one, and whatever was account-level in it
    // (the lock, the device identity, the admin session) is lifted to the root.
    const lifted = splitAccountSettings(single.settings);
    single.settings = lifted.profileSettings;
    const first = normalizeProfile({
      id: newProfileId(),
      name: "",
      color: single.settings.ui_palette || "classic",
      settings: single.settings,
      cms_items: single.cms_items,
      currencies: single.currencies,
      transactions: single.transactions,
      goals: single.goals
    });
    return {
      profiles: [first],
      active_profile_id: first.id,
      account_settings: Object.assign(defaultAccountSettings(), lifted.account)
    };
  }

  // Per-profile settings with the install-level ones laid on top: for an account
  // key the root value is the truth, whatever a stored profile happens to carry.
  function mergedSettings(profile) {
    return Object.assign({}, withoutAccountKeys(profile.settings), store.account_settings);
  }

  function withoutAccountKeys(settingsBag) {
    const copy = Object.assign({}, settingsBag);
    for (const key of ACCOUNT_SETTINGS) delete copy[key];
    return copy;
  }

  function defaultAccountSettings() {
    return {
      app_biometric: null,
      app_pin: "",
      app_recovery_code: "",
      app_recovery_created_at: "",
      app_recovery_used_at: "",
      device_identity: null,
      feedback_admin_session: null,
      feedback_tickets: [],
      notifications_permission: ""
    };
  }

  function normalizeProfile(profile) {
    const defaults = createInitialState();
    const base = {
      id: profile && profile.id ? String(profile.id) : newProfileId(),
      name: String((profile && profile.name) || "").slice(0, 40),
      color: profile && PROFILE_COLORS.includes(profile.color) ? profile.color : "classic",
      icon: normalizeProfileIcon(profile && profile.icon),
      settings: withoutAccountKeys(Object.assign(defaults.settings, (profile && profile.settings) || {})),
      cms_items: normalizeCmsIcons(
        profile && Array.isArray(profile.cms_items) && profile.cms_items.length > 0
          ? profile.cms_items
          : defaults.cms_items
      ),
      currencies:
        profile && Array.isArray(profile.currencies) && profile.currencies.length > 0
          ? profile.currencies
          : defaults.currencies,
      transactions: profile && Array.isArray(profile.transactions) ? profile.transactions : [],
      goals: profile && Array.isArray(profile.goals) ? profile.goals : []
    };
    return base;
  }

  async function flush() {
    await pendingSave;
    if (storageError) throw storageError;
  }

  // Request persistent on-device storage so mobile browsers never auto-clear user data
  if (typeof navigator !== "undefined" && navigator.storage && navigator.storage.persist) {
    navigator.storage.persist().catch(() => {});
  }

  function loadState(parsed) {
    try {
      if (parsed) {
        if (parsed && Array.isArray(parsed.transactions)) {
          return {
            settings: Object.assign(
              {
                language: "fa",
                theme: "light",
                font_choice: "vazir_nazanin",
                monthly_budget_toman: 25000000,
                dashboard_goal_id: "all",
                dash_show_kpis: true,
                dash_show_budget: true,
                dash_show_charts: true,
                dash_show_recent: true,
                dash_show_quick: true,
                dash_show_sms: true,
                dash_show_week: true,
                dash_show_motivation: true,
                iphone_frame: true,
                mask_amounts: false,
                draft_ttl_minutes: 5,
                ui_palette: "classic",
                ui_accent_color: "",
                ui_background: "auto",
                ui_background_color: "",
                app_biometric: null,
                app_recovery_code: "",
                app_recovery_created_at: "",
                app_recovery_used_at: "",
                micro_presets: [],
                last_rate_update: "",
                onboarding_done: false,
                motivation: { style: "", progress: "", cadence: "", accountability: "", completedAt: "" },
                motivation_last_notice: "",
                favorite_card_id: "",
                feedback_admin_session: null
              },
              parsed.settings || {}
            ),
            cms_items:
              Array.isArray(parsed.cms_items) && parsed.cms_items.length > 0
                ? parsed.cms_items
                : getDefaultCmsItems(),
            currencies:
              Array.isArray(parsed.currencies) && parsed.currencies.length > 0
                ? parsed.currencies
                : JSON.parse(JSON.stringify(window.AppI18n.DEFAULT_CURRENCIES)),
            transactions: parsed.transactions,
            goals: Array.isArray(parsed.goals) ? parsed.goals : []
          };
        }
      }
    } catch (e) {
      console.warn("Could not read localStorage state:", e);
    }
    const initial = createInitialState();
    return initial;
  }

  // Seeds any default CMS item (e.g. the new micro-transaction categories) that an
  // existing installation is missing, without touching the user's own edits.
  function ensureDefaultCmsItems() {
    if (!Array.isArray(state.cms_items)) state.cms_items = [];
    const defaults = getDefaultCmsItems();
    const known = new Set(state.cms_items.map((item) => item.id));
    let added = false;
    for (const item of defaults) {
      if (!known.has(item.id)) {
        state.cms_items.push(item);
        added = true;
      }
    }
    if (added) window.AppI18n.syncCmsLists(state.cms_items);
    return added;
  }

  // The document is written in two layers on purpose:
  //
  //   profiles/active_profile_id  the complete multi-profile store
  //   transactions/goals/cms_items/...  a mirror of the OPEN profile
  //
  // The mirror is not redundancy for its own sake. A service worker can serve an
  // older bundle for a while after an update, and that build reads
  // `parsed.transactions` directly: without the mirror it would find nothing,
  // fall back to a blank state and destroy the ledger. With it, an older bundle
  // keeps working on the profile that happens to be open.
  function saveState() {
    const profile = activeProfile();
    const snapshot = JSON.stringify(
      Object.assign({}, store, {
        settings: mergedSettings(profile),
        cms_items: profile.cms_items,
        currencies: profile.currencies,
        transactions: profile.transactions,
        goals: profile.goals
      })
    );
    pendingSave = pendingSave.then(async () => {
      const encrypted = await window.SecureStorage.encryptState(snapshot);
      localStorage.setItem(STORAGE_KEY, encrypted);
      storageError = null;
    }).catch((error) => {
      storageError = error;
      console.error("Encrypted save failed:", error);
      window.dispatchEvent?.(new CustomEvent("storage-error"));
    });
  }

  // The merged settings view (account-level underneath, the open profile on top).
  function getSettings() {
    return mergedSettings(activeProfile());
  }

  // Account-level keys are written once for the install; everything else belongs
  // to the open profile. Callers never have to know which bucket a key is in.
  function setSetting(key, value) {
    if (ACCOUNT_SETTINGS.includes(key)) store.account_settings[key] = value;
    else activeProfile().settings[key] = value;
  }

  function updateSetting(key, value) {
    setSetting(key, value);
    saveState();
  }

  // --- Profile API ----------------------------------------------------------
  function listProfiles() {
    return store.profiles.map((profile) => ({
      id: profile.id,
      name: profile.name,
      color: profile.color,
      icon: profile.icon || "👤",
      active: profile.id === store.active_profile_id,
      transactions: profile.transactions.length,
      goals: profile.goals.length
    }));
  }

  function getActiveProfile() {
    const profile = activeProfile();
    return { id: profile.id, name: profile.name, color: profile.color, icon: profile.icon || "👤" };
  }

  function getActiveProfileId() {
    return store.active_profile_id;
  }

  function setActiveProfile(id) {
    if (!store.profiles.some((profile) => profile.id === id)) return false;
    if (store.active_profile_id === id) return true;
    store.active_profile_id = id;
    // Custom data drives the category/account vocabularies the whole UI reads from
    // AppI18n, so the switch has to re-publish the new profile's lists.
    window.AppI18n.syncCmsLists(activeProfile().cms_items);
    saveState();
    return true;
  }

  function createProfile(name, options = {}) {
    const profile = newProfile(name || `Profile ${store.profiles.length + 1}`, options);
    if (options.id && store.profiles.some((existing) => existing.id === options.id)) return null;
    store.profiles.push(profile);
    if (options.activate !== false) {
      store.active_profile_id = profile.id;
      window.AppI18n.syncCmsLists(profile.cms_items);
    }
    saveState();
    return { id: profile.id, name: profile.name, color: profile.color, icon: profile.icon || "👤" };
  }

  function renameProfile(id, name) {
    const profile = store.profiles.find((item) => item.id === id);
    if (!profile) return false;
    profile.name = String(name || "").trim().slice(0, 40);
    saveState();
    return true;
  }

  // Colour doubles as the profile's palette, so a profile is recognisable at a
  // glance in the switcher and inside the app.
  function updateProfileAppearance(id, patch = {}) {
    const profile = store.profiles.find((item) => item.id === id);
    if (!profile) return false;
    if (patch.color && PROFILE_COLORS.includes(patch.color)) profile.color = patch.color;
    if (patch.icon !== undefined) profile.icon = normalizeProfileIcon(patch.icon);
    if (patch.name !== undefined) profile.name = String(patch.name || "").trim().slice(0, 40);
    saveState();
    return true;
  }

  function duplicateProfile(id, name) {
    const source = store.profiles.find((item) => item.id === id);
    if (!source) return null;
    const copy = JSON.parse(JSON.stringify(source));
    copy.id = newProfileId();
    copy.name = String(name || `${source.name || "Profile"} ·`.trim()).slice(0, 40);
    store.profiles.push(copy);
    saveState();
    return { id: copy.id, name: copy.name, color: copy.color };
  }

  // The last profile is never deleted: the app must always have books open.
  function deleteProfile(id) {
    if (store.profiles.length <= 1) return { ok: false, reason: "last_profile" };
    const index = store.profiles.findIndex((item) => item.id === id);
    if (index < 0) return { ok: false, reason: "missing" };
    const wasActive = store.active_profile_id === id;
    store.profiles.splice(index, 1);
    if (wasActive) {
      store.active_profile_id = store.profiles[Math.min(index, store.profiles.length - 1)].id;
      window.AppI18n.syncCmsLists(activeProfile().cms_items);
    }
    saveState();
    return { ok: true, active: store.active_profile_id };
  }

  function getCurrencies() {
    return state.currencies;
  }

  function updateCurrencyRates(rateMap) {
    state.currencies = state.currencies.map((c) => {
      if (rateMap[c.code] && Number(rateMap[c.code]) > 0) {
        return Object.assign({}, c, { rate_toman: Math.round(Number(rateMap[c.code])) });
      }
      return c;
    });
    saveState();
  }

  function recalculateFromUsdBase(usdToman) {
    const base = Number(usdToman) || 92500;
    const rateMap = {
      USD: Math.round(base),
      EUR: Math.round(base / (globalUsdRatios.EUR || 0.92)),
      GBP: Math.round(base / (globalUsdRatios.GBP || 0.77)),
      TRY: Math.round(base / (globalUsdRatios.TRY || 34.5)),
      AED: Math.round(base / (globalUsdRatios.AED || 3.6725)),
      CAD: Math.round(base / (globalUsdRatios.CAD || 1.39)),
      JPY: Math.round(base / (globalUsdRatios.JPY || 152.0)),
      CNY: Math.round(base / (globalUsdRatios.CNY || 7.20))
    };
    // 18K Gold 1 Gram in Toman: (USD per Troy Oz / 31.1035) * 0.75 * USD_Toman
    if (globalUsdRatios.XAU && globalUsdRatios.XAU > 0) {
      const usdPerOz = 1 / globalUsdRatios.XAU;
      const gram18kUsd = (usdPerOz / 31.1034768) * 0.75;
      rateMap.GOLD18 = Math.round(gram18kUsd * base);
    }
    updateCurrencyRates(rateMap);
    return rateMap;
  }

  async function fetchLiveExchangeRates() {
    let usdToman = 0;
    globalUsdRatios = {};
    let fetchedIranMarket = false;

    // 1. Try public Iranian USDT/Toman market APIs (Nobitex / TetherLand)
    try {
      const res = await fetch("https://api.nobitex.ir/market/stats?srcCurrency=usdt&dstCurrency=rls", {
        cache: "no-store"
      });
      if (res.ok) {
        const data = await res.json();
        const latestRls =
          data &&
          data.stats &&
          data.stats["usdt-rls"] &&
          Number(data.stats["usdt-rls"].latest);
        if (latestRls && latestRls > 100000) {
          usdToman = Math.round(latestRls / 10);
          fetchedIranMarket = true;
        }
      }
    } catch (_) {
      // Ignore if blocked by CORS or network
    }

    if (!fetchedIranMarket) {
      try {
        const res2 = await fetch("https://api.tetherland.com/currencies", { cache: "no-store" });
        if (res2.ok) {
          const data2 = await res2.json();
          const price =
            data2 &&
            data2.data &&
            data2.data.currencies &&
            data2.data.currencies.USDT &&
            Number(data2.data.currencies.USDT.price);
          if (price && price > 10000) {
            usdToman = Math.round(price);
            fetchedIranMarket = true;
          }
        }
      } catch (_) {}
    }

    // 2. Fetch Free Global FX + Gold API (jsDelivr currency-api or open.er-api.com)
    let fetchedGlobalFx = false;
    try {
      const fxRes = await fetch(
        "https://cdn.jsdelivr.net/npm/@fawazahmed0/currency-api@latest/v1/currencies/usd.json",
        { cache: "no-store" }
      );
      if (fxRes.ok) {
        const fxData = await fxRes.json();
        const u = fxData && fxData.usd;
        if (u && ["eur", "gbp", "try", "aed", "cad", "jpy", "cny"].every((key) => Number.isFinite(Number(u[key])) && Number(u[key]) > 0)) {
          if (u.eur) globalUsdRatios.EUR = Number(u.eur);
          if (u.gbp) globalUsdRatios.GBP = Number(u.gbp);
          if (u.try) globalUsdRatios.TRY = Number(u.try);
          if (u.aed) globalUsdRatios.AED = Number(u.aed);
          if (u.cad) globalUsdRatios.CAD = Number(u.cad);
          if (u.jpy) globalUsdRatios.JPY = Number(u.jpy);
          if (u.cny) globalUsdRatios.CNY = Number(u.cny);
          if (u.xau) globalUsdRatios.XAU = Number(u.xau);
          fetchedGlobalFx = true;
        }
      }
    } catch (_) {}

    if (!fetchedGlobalFx) {
      try {
        const erRes = await fetch("https://open.er-api.com/v6/latest/USD", { cache: "no-store" });
        if (erRes.ok) {
          const erData = await erRes.json();
          const r = erData && erData.rates;
          if (r && ["EUR", "GBP", "TRY", "AED", "CAD", "JPY", "CNY"].every((key) => Number.isFinite(Number(r[key])) && Number(r[key]) > 0)) {
            if (r.EUR) globalUsdRatios.EUR = Number(r.EUR);
            if (r.GBP) globalUsdRatios.GBP = Number(r.GBP);
            if (r.TRY) globalUsdRatios.TRY = Number(r.TRY);
            if (r.AED) globalUsdRatios.AED = Number(r.AED);
            if (r.CAD) globalUsdRatios.CAD = Number(r.CAD);
            if (r.JPY) globalUsdRatios.JPY = Number(r.JPY);
            if (r.CNY) globalUsdRatios.CNY = Number(r.CNY);
            fetchedGlobalFx = true;
          }
        }
      } catch (_) {}
    }

    if (!fetchedIranMarket || !fetchedGlobalFx) {
      return { ok: false, fetchedIranMarket, fetchedGlobalFx };
    }
    recalculateFromUsdBase(usdToman);
    if (!globalUsdRatios.XAU) {
      state.currencies = state.currencies.map((c) => c.code === "GOLD18" ? { ...c, rate_toman: 0 } : c);
    }
    setSetting("api_rates_verified", true);
    const nowStr = new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
    setSetting("last_rate_update", `${window.AppI18n.todayJalaliStr()} - ${nowStr}`);
    saveState();

    return {
      ok: fetchedIranMarket && fetchedGlobalFx,
      fetchedIranMarket,
      fetchedGlobalFx,
      usdToman
    };
  }

  function resetCurrencies() {
    state.currencies = JSON.parse(JSON.stringify(window.AppI18n.DEFAULT_CURRENCIES));
    saveState();
  }

  // --- CMS Items CRUD ---
  function listCmsItems(groupType = "all") {
    if (!Array.isArray(state.cms_items)) state.cms_items = getDefaultCmsItems();
    if (!groupType || groupType === "all") return state.cms_items;
    return state.cms_items.filter((it) => it.group_type === groupType);
  }

  function saveCmsItem(data) {
    if (!Array.isArray(state.cms_items)) state.cms_items = getDefaultCmsItems();
    const gtype = String(data.group_type || "expense_category").trim();
    const fa = String(data.name_fa || data.fa || "").trim();
    const en = String(data.name_en || data.en || "").trim() || fa;
    const icon = String(data.icon !== undefined ? data.icon : "").trim();
    const color = String(data.color || "#6366F1").trim();
    let code = String(data.code || "").trim();
    if (!code) {
      code = en.toLowerCase().replace(/[^a-z0-9_]+/g, "_").replace(/^_+|_+$/g, "");
      if (!code || code.length < 2) code = generateId("cms");
    }
    const id = data.id || `${gtype}:${code}`;
    const item = { id, group_type: gtype, code, name_fa: fa || en, name_en: en, icon, color };

    const idx = state.cms_items.findIndex((x) => x.id === id);
    const previous = idx >= 0 ? state.cms_items[idx] : {};
    if (gtype === "account") {
      for (const key of ["card_number", "iban", "account_number", "card_holder", "bank_name"]) {
        item[key] = String(data[key] !== undefined ? data[key] : previous[key] || "").trim();
      }
      item.balance_rial = data.balance_rial !== undefined ? Number(data.balance_rial) : Number(previous.balance_rial || 0);
    }
    if (idx >= 0) {
      state.cms_items[idx] = item;
    } else {
      state.cms_items.push(item);
    }
    window.AppI18n.syncCmsLists(state.cms_items);
    saveState();
    return item;
  }

  function saveBankCard(data) {
    const normalized = { ...data };
    for (const key of ["card_number", "iban", "account_number"]) {
      normalized[key] = window.AppI18n.toEnglishDigits(String(data[key] || "")).replace(/[\s-]/g, "").toUpperCase();
    }
    if ((normalized.card_number && !/^\d{16}$/.test(normalized.card_number)) ||
        (normalized.iban && !/^IR\d{24}$/.test(normalized.iban)) ||
        (normalized.account_number && !/^\d{1,34}$/.test(normalized.account_number))) {
      throw new Error("card_invalid");
    }
    if (data.balance_rial !== undefined) {
      const balanceRial = Number(window.AppI18n.toEnglishDigits(String(data.balance_rial)).replace(/,/g, ""));
      if (!Number.isFinite(balanceRial) || balanceRial < 0) throw new Error("card_balance_invalid");
      normalized.balance_rial = Math.round(balanceRial);
    }
    if (!String(data.name_fa || "").trim()) throw new Error("err_title");
    return saveCmsItem({ ...normalized, group_type: "account", icon: "💳",
      code: data.code || generateId("card"), color: data.color || "#6366F1" });
  }

  function deleteCmsItem(itemId) {
    if (!Array.isArray(state.cms_items)) return;
    const item = state.cms_items.find((x) => x.id === itemId);
    if (item && item.group_type === "account") {
      // Preserve transactions when their custom card/account is removed; the former
      // account is shown as unknown instead of blocking deletion or losing history.
      state.transactions.forEach((tx) => {
        if (tx.account === item.code) tx.account = "unknown_card";
      });
    }
    if (item && item.group_type && item.group_type.endsWith("_category")) {
      // When a category is deleted, reassign its transactions to "unknown" instead
      // of cascade-deleting them. The unknown category renders with a question-mark
      // icon so the history is preserved but clearly flagged.
      state.transactions.forEach((tx) => {
        if (tx.category === item.code) tx.category = "unknown";
      });
    }
    state.cms_items = state.cms_items.filter((x) => x.id !== itemId);
    window.AppI18n.syncCmsLists(state.cms_items);
    saveState();
  }

  function restoreCmsItem(snapshot, index = -1, transactionAccounts = []) {
    if (!snapshot || !snapshot.id || !Array.isArray(state.cms_items)) return null;
    if (state.cms_items.some((item) => item.id === snapshot.id)) return null;
    const item = JSON.parse(JSON.stringify(snapshot));
    const at = Number.isInteger(index) && index >= 0 ? Math.min(index, state.cms_items.length) : state.cms_items.length;
    state.cms_items.splice(at, 0, item);
    if (Array.isArray(transactionAccounts) && transactionAccounts.length) {
      const accountsByTxId = new Map(transactionAccounts.map((entry) => [entry.id, entry.account]));
      state.transactions.forEach((tx) => {
        if (accountsByTxId.has(tx.id)) tx.account = accountsByTxId.get(tx.id);
      });
    }
    window.AppI18n.syncCmsLists(state.cms_items);
    saveState();
    return item;
  }

  function resetDefaultCmsItems() {
    const accounts = state.cms_items.filter((item) => item.group_type === "account");
    const defaults = getDefaultCmsItems();
    state.cms_items = defaults.filter((item) => !accounts.some((account) => account.id === item.id)).concat(accounts);
    window.AppI18n.syncCmsLists(state.cms_items);
    saveState();
  }

  function updateAndSyncAllData() {
    const todayIso = new Date().toISOString().split("T")[0];
    let maxIso = "";
    for (const t of state.transactions) {
      if (t.iso_date && t.iso_date > maxIso) maxIso = t.iso_date;
    }
    if (maxIso && maxIso < todayIso) {
      const diffMs = new Date(todayIso).getTime() - new Date(maxIso).getTime();
      const diffDays = Math.round(diffMs / 86400000);
      if (diffDays > 0) {
        state.transactions = state.transactions.map((t) => {
          const d = new Date(t.iso_date || todayIso);
          d.setDate(d.getDate() + diffDays);
          const nextIso = d.toISOString().split("T")[0];
          const parsed = window.AppI18n.parseDateInput(nextIso);
          return Object.assign({}, t, {
            iso_date: parsed.iso_date,
            jalali_date: parsed.jalali_date
          });
        });
      }
    }
    window.AppI18n.syncCmsLists(state.cms_items || []);
    const nowStr = new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
    setSetting("last_rate_update", `${window.AppI18n.todayJalaliStr()} - ${nowStr}`);
    saveState();
    return true;
  }

  // --- Goals & Projects CRUD ---
  function listGoals() {
    if (!Array.isArray(state.goals)) state.goals = [];
    return state.goals;
  }

  function getGoal(goalId) {
    return listGoals().find((g) => g.id === goalId) || null;
  }

  function saveGoal(goalData) {
    if (!Array.isArray(state.goals)) state.goals = [];
    const existing = goalData.id ? getGoal(goalData.id) : null;
    const goal = {
      id: goalData.id || generateId("goal"),
      title: String(goalData.title || "").trim(),
      icon: goalData.icon || "🎯",
      color: goalData.color || "#6366F1",
      target_toman: Math.round(Number(goalData.target_toman) || 0),
      deadline: String(goalData.deadline || "").trim(),
      notes: String(goalData.notes || "").trim(),
      entries: existing ? existing.entries || [] : Array.isArray(goalData.entries) ? goalData.entries : []
    };

    const idx = state.goals.findIndex((g) => g.id === goal.id);
    if (idx >= 0) {
      state.goals[idx] = goal;
    } else {
      state.goals.unshift(goal);
    }
    saveState();
    return goal;
  }

  function deleteGoal(goalId) {
    state.goals = listGoals().filter((g) => g.id !== goalId);
    saveState();
  }

  function addGoalEntry(goalId, entryData) {
    const goal = getGoal(goalId);
    if (!goal) return null;
    if (!Array.isArray(goal.entries)) goal.entries = [];
    const dates = window.AppI18n.parseDateInput(entryData.date || entryData.jalali_date || "");
    const entry = {
      id: generateId("ge"),
      title: String(entryData.title || "").trim(),
      amount_toman: Math.round(Number(entryData.amount_toman) || 0),
      jalali_date: dates.jalali_date,
      iso_date: dates.iso_date,
      notes: String(entryData.notes || "").trim()
    };
    goal.entries.unshift(entry);
    saveState();
    return entry;
  }

  function deleteGoalEntry(goalId, entryId) {
    const goal = getGoal(goalId);
    if (!goal || !Array.isArray(goal.entries)) return;
    goal.entries = goal.entries.filter((e) => e.id !== entryId);
    saveState();
  }

  function restoreGoal(snapshot, index = -1) {
    if (!snapshot || !snapshot.id || getGoal(snapshot.id)) return null;
    const goal = JSON.parse(JSON.stringify(snapshot));
    if (!Array.isArray(goal.entries)) goal.entries = [];
    const at = Number.isInteger(index) && index >= 0 ? Math.min(index, state.goals.length) : 0;
    state.goals.splice(at, 0, goal);
    saveState();
    return goal;
  }

  function restoreGoalEntry(goalId, snapshot, index = -1) {
    const goal = getGoal(goalId);
    if (!goal || !snapshot || !snapshot.id) return null;
    if (!Array.isArray(goal.entries)) goal.entries = [];
    if (goal.entries.some((entry) => entry.id === snapshot.id)) return null;
    const entry = JSON.parse(JSON.stringify(snapshot));
    const at = Number.isInteger(index) && index >= 0 ? Math.min(index, goal.entries.length) : 0;
    goal.entries.splice(at, 0, entry);
    saveState();
    return entry;
  }

  // --- Transactions CRUD ---
  // The day a transaction belongs to, as a sortable ISO string. The stored ISO
  // date wins; a record that only carries a Jalali date (restored from an old
  // backup, say) is converted instead of being compared as an empty string -
  // which used to float those rows to the top of the list whatever their date.
  function transactionDayKey(tx) {
    // transaction_date / transaction_jalali_date = the actual payment date
    // the user sets (used for display & sorting in the transaction page)
    const iso = String((tx && tx.transaction_date) || "").trim();
    if (/^\d{4}-\d{2}-\d{2}$/.test(iso)) return iso;
    const jalali = String((tx && tx.transaction_jalali_date) || "").trim();
    if (/^\d{4}\/\d{1,2}\/\d{1,2}$/.test(jalali)) {
      const parsed = window.AppI18n.parseDateInput(jalali, "");
      if (/^\d{4}-\d{2}-\d{2}$/.test(parsed.iso_date)) return parsed.iso_date;
    }
    // Fall back to iso_date / jalali_date for older records
    const isoFallback = String((tx && tx.iso_date) || "").trim();
    if (/^\d{4}-\d{2}-\d{2}$/.test(isoFallback)) return isoFallback;
    const jalaliFallback = String((tx && tx.jalali_date) || "").trim();
    if (/^\d{4}\/\d{1,2}\/\d{1,2}$/.test(jalaliFallback)) {
      const parsed = window.AppI18n.parseDateInput(jalaliFallback, "");
      if (/^\d{4}-\d{2}-\d{2}$/.test(parsed.iso_date)) return parsed.iso_date;
    }
    const created = String((tx && tx.created_at) || "").trim().slice(0, 10);
    if (/^\d{4}-\d{2}-\d{2}$/.test(created)) return created;
    return "0000-00-00";
  }

  // Newest day first; inside a day the newest record first. Plain string
  // comparisons are used on purpose - localeCompare can order the separators in
  // a date differently depending on the device locale.
  function compareTransactions(a, b) {
    const dayA = transactionDayKey(a);
    const dayB = transactionDayKey(b);
    if (dayA !== dayB) return dayA < dayB ? 1 : -1;
    const createdA = String((a && a.created_at) || "");
    const createdB = String((b && b.created_at) || "");
    if (createdA !== createdB) return createdA < createdB ? 1 : -1;
    return 0;
  }

  function listTransactions(filters = {}) {
    const { tx_type = "all", category = "all", account = "all", search = "" } = filters;
    const q = String(search || "").trim().toLowerCase();

    // "expense" also returns micro-transactions (they are small routine expenses),
    // while "micro" isolates them. "all" returns everything.
    const wantedTypes =
      tx_type === "all" ? null : tx_type === "expense" ? ["expense", "micro"] : [tx_type];

    return state.transactions
      .filter((t) => {
        if (wantedTypes && wantedTypes.indexOf(t.tx_type) < 0) return false;
        if (category !== "all" && t.category !== category) return false;
        if (account !== "all" && t.account !== account) return false;
        if (q) {
          const hay = `${t.title || ""} ${t.merchant || ""} ${t.notes || ""} ${t.tags || ""}`.toLowerCase();
          if (!hay.includes(q)) return false;
        }
        return true;
      })
      .sort(compareTransactions);
  }

  function getTransaction(id) {
    return state.transactions.find((t) => t.id === id) || null;
  }

  function saveTransaction(data) {
    // Editing keeps the date it already had unless the caller passes a new one:
    // a missing/blank date must never silently move an old transaction to today.
    const previous = data.id ? state.transactions.find((item) => item.id === data.id) : null;
    const incomingDate =
      data.transaction_date ||
      data.date ||
      data.jalali_date ||
      data.iso_date ||
      "";
    const previousDate = previous ? previous.jalali_date || previous.iso_date : "";
    const parsedDates = window.AppI18n.parseDateInput(incomingDate, previousDate);
    const txType = window.AppI18n.normalizeTxType(data.tx_type);
    // A caller that explicitly passes "" means "leave this blank" (an SMS
    // import that only knows the amount, account and date, for example);
    // omitting the key still gets the usual default.
    const provided = (key) => Object.prototype.hasOwnProperty.call(data, key) && data[key] !== undefined && data[key] !== null;
    const now = new Date().toISOString();
    const tx = {
      id: data.id || generateId("tx"),
      tx_type: txType,
      title: String(data.title || "").trim(),
      amount_toman: Math.round(Number(data.amount_toman) || 0),
      category: provided("category") ? String(data.category || "") : txType === "micro" ? "other_micro" : "other_expense",
      account: data.account || "main_card",
      merchant: String(data.merchant || "").trim(),
      // transaction_date / transaction_jalali_date = the actual payment date
      // the user sets (used for display & sorting in the transaction page)
      transaction_date: parsedDates.iso_date,
      transaction_jalali_date: parsedDates.jalali_date,
      // iso_date / jalali_date kept for backward compatibility
      iso_date: parsedDates.iso_date,
      jalali_date: parsedDates.jalali_date,
      necessity: provided("necessity") ? String(data.necessity || "") : "essential",
      tags: String(data.tags || "").trim(),
      notes: String(data.notes || "").trim(),
      created_at: data.created_at || now,
      updated_at: now
    };

    const idx = state.transactions.findIndex((item) => item.id === tx.id);
    if (idx >= 0) {
      state.transactions[idx] = tx;
    } else {
      state.transactions.unshift(tx);
    }
    saveState();
    return tx;
  }

  function deleteTransaction(id) {
    state.transactions = state.transactions.filter((t) => t.id !== id);
    saveState();
  }

  // Opt-in sample data (More -> Data management). New installs no longer get
  // demo transactions or goals automatically.
  function loadSampleData() {
    state.transactions = getDemoTransactions();
    state.goals = getDemoGoals();
    saveState();
  }

  function clearAllData() {
    state.transactions = [];
    state.goals = [];
    saveState();
  }

  // Delete all transactions whose transaction_date falls within the given
  // range. Range can be "week", "month" or "year". Only transaction instances
  // are removed — goals, categories, accounts and other data stay untouched.
  function deleteTransactionsInRange(range) {
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    let start;
    if (range === "week") {
      start = new Date(today);
      start.setDate(today.getDate() - 6); // 7 days including today
    } else if (range === "month") {
      start = new Date(today.getFullYear(), today.getMonth(), 1);
    } else if (range === "year") {
      start = new Date(today.getFullYear(), 0, 1);
    } else {
      return 0;
    }
    const startISO = start.toISOString().split("T")[0];
    const endISO = today.toISOString().split("T")[0];
    const before = state.transactions.length;
    state.transactions = state.transactions.filter((t) => {
      const d = t.transaction_date || t.iso_date || "";
      return !(d >= startISO && d <= endISO);
    });
    if (state.transactions.length !== before) saveState();
    return before - state.transactions.length;
  }

  // Get available time periods (weeks/months/years) that have transactions,
  // so the user can choose which specific period to reset.
  function getAvailablePeriods(type) {
    const periods = new Map();
    const now = new Date();
    const lang = state.settings?.language || "fa";

    for (const t of state.transactions) {
      const d = t.transaction_date || t.iso_date || "";
      if (!d) continue;
      const date = new Date(d + "T00:00:00");
      if (isNaN(date.getTime())) continue;

      let key, label;
      if (type === "week") {
        const year = date.getFullYear();
        const weekNum = Math.ceil((((date - new Date(year, 0, 1)) / 86400000) + new Date(year, 0, 1).getDay() + 1) / 7);
        key = `w_${year}_${weekNum}`;
        const faWeek = lang === "fa" ? `هفته ${weekNum} سال ${year}` : `Week ${weekNum}, ${year}`;
        label = faWeek;
      } else if (type === "month") {
        const year = date.getFullYear();
        const month = date.getMonth();
        key = `m_${year}_${month}`;
        const monthNames = lang === "fa"
          ? ["فروردین", "اردیبهشت", "خرداد", "تیر", "مرداد", "شهریور", "مهر", "آبان", "آذر", "دی", "بهمن", "اسفند"]
          : ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
        label = lang === "fa" ? `${monthNames[month]} ${year}` : `${monthNames[month]} ${year}`;
      } else if (type === "year") {
        const year = date.getFullYear();
        key = `y_${year}`;
        label = lang === "fa" ? `سال ${year}` : `${year}`;
      } else {
        continue;
      }

      if (!periods.has(key)) {
        periods.set(key, { value: key, label });
      }
    }

    // Sort newest first
    return [...periods.values()].sort((a, b) => b.label.localeCompare(a.label));
  }

  // Delete all transactions whose transaction_date falls within a specific
  // period identified by the period key (e.g. "m_1403_5" for month, "w_1403_20" for week, "y_1403" for year).
  function deleteTransactionsInPeriod(type, periodKey) {
    const now = new Date();
    let startISO, endISO;

    if (type === "week") {
      const parts = periodKey.split("_");
      const year = parseInt(parts[1], 10);
      const weekNum = parseInt(parts[2], 10);
      const jan1 = new Date(year, 0, 1);
      const dayOffset = (jan1.getDay() + 6) % 7; // days from Jan 1 to first Monday (ISO)
      const weekStart = new Date(jan1);
      weekStart.setDate(jan1.getDate() - dayOffset + (weekNum - 1) * 7);
      weekStart.setHours(0, 0, 0, 0);
      const weekEnd = new Date(weekStart);
      weekEnd.setDate(weekStart.getDate() + 6);
      startISO = weekStart.toISOString().split("T")[0];
      endISO = weekEnd.toISOString().split("T")[0];
    } else if (type === "month") {
      const parts = periodKey.split("_");
      const year = parseInt(parts[1], 10);
      const month = parseInt(parts[2], 10);
      const first = new Date(year, month, 1);
      const last = new Date(year, month + 1, 0);
      first.setHours(0, 0, 0, 0);
      last.setHours(23, 59, 59, 999);
      startISO = first.toISOString().split("T")[0];
      endISO = last.toISOString().split("T")[0];
    } else if (type === "year") {
      const year = parseInt(periodKey.split("_")[1], 10);
      const first = new Date(year, 0, 1);
      const last = new Date(year, 11, 31);
      first.setHours(0, 0, 0, 0);
      last.setHours(23, 59, 59, 999);
      startISO = first.toISOString().split("T")[0];
      endISO = last.toISOString().split("T")[0];
    } else {
      return 0;
    }

    const before = state.transactions.length;
    state.transactions = state.transactions.filter((t) => {
      const d = t.transaction_date || t.iso_date || "";
      return !(d >= startISO && d <= endISO);
    });
    if (state.transactions.length !== before) saveState();
    return before - state.transactions.length;
  }

  // Last-resort wipe: deletes the encrypted vault from this device. Used from
  // the lock screen when both the passcode and the recovery code are lost.
  function eraseEverything() {
    try {
      window.localStorage.removeItem(STORAGE_KEY);
    } catch (_) {}
  }

  function getSummary() {
    const txs = state.transactions;
    let total_income = 0;
    let total_expense = 0;
    const by_category = {};
    const by_necessity = { essential: 0, optional: 0, savings: 0 };
    const by_account = {};

    for (const t of txs) {
      const amt = Number(t.amount_toman) || 0;
      const acc = t.account || "main_card";
      if (!by_account[acc]) {
        by_account[acc] = { income: 0, expense: 0, balance: 0 };
      }
      if (t.tx_type === "income") {
        total_income += amt;
        by_account[acc].income += amt;
        by_account[acc].balance += amt;
      } else {
        total_expense += amt;
        by_account[acc].expense += amt;
        by_account[acc].balance -= amt;
        // A transaction saved without a category/priority (an SMS import the
        // user has not completed yet) keeps its own bucket instead of being
        // counted under a category it never had.
        const cat = t.category || "uncategorized";
        by_category[cat] = (by_category[cat] || 0) + amt;
        const nec = t.necessity || "unset";
        by_necessity[nec] = (by_necessity[nec] || 0) + amt;
      }
    }

    const net_balance = total_income - total_expense;
    const savings_rate = total_income > 0 ? ((total_income - total_expense) / total_income) * 100 : 0;

    // Goals summary
    const goals = listGoals();
    let goals_total_target = 0;
    let goals_total_saved = 0;
    for (const g of goals) {
      goals_total_target += Number(g.target_toman) || 0;
      const gSaved = (g.entries || []).reduce((acc, e) => acc + (Number(e.amount_toman) || 0), 0);
      goals_total_saved += gSaved;
    }

    const dashGoalId = state.settings.dashboard_goal_id || "all";
    const selected_goal = goals.find((g) => g.id === dashGoalId) || null;
    const active_goal_saved = selected_goal
      ? (selected_goal.entries || []).reduce((acc, e) => acc + (Number(e.amount_toman) || 0), 0)
      : goals_total_saved;
    const active_goal_target = selected_goal
      ? Math.max(Number(selected_goal.target_toman) || 1, 1)
      : Math.max(goals_total_target, 1);

    return {
      total_income,
      total_expense,
      net_balance,
      savings_rate,
      tx_count: txs.length,
      goals_total_target,
      goals_total_saved,
      active_goal_saved,
      active_goal_target,
      dashboard_goal_id: selected_goal ? selected_goal.id : "all",
      selected_goal,
      goals,
      by_category,
      by_necessity,
      by_account
    };
  }

  function exportJsonBackup() {
    return JSON.stringify(
      {
        app: "Accounting-Assistant",
        version: "1.2",
        exported_at: new Date().toISOString(),
        currency: "TOMAN",
        settings: {
          language: state.settings.language,
          theme: state.settings.theme,
          font_choice: state.settings.font_choice,
          monthly_budget_toman: state.settings.monthly_budget_toman,
          dashboard_goal_id: state.settings.dashboard_goal_id || "all",
          dash_show_kpis: state.settings.dash_show_kpis !== false,
          dash_show_budget: state.settings.dash_show_budget !== false,
          dash_show_charts: state.settings.dash_show_charts !== false,
          dash_show_recent: state.settings.dash_show_recent !== false,
          dash_show_quick: state.settings.dash_show_quick !== false,
          dash_show_sms: state.settings.dash_show_sms !== false,
          dash_show_week: state.settings.dash_show_week !== false,
          dash_show_motivation: state.settings.dash_show_motivation !== false,
          // Which card is starred. Card ids survive the round-trip, so this
          // restores the same main card on the new device.
          favorite_card_id: state.settings.favorite_card_id || ""
        },
        cms_items: listCmsItems(),
        currencies: state.currencies,
        goals: listGoals(),
        transactions: state.transactions,
        // The file above is the open profile (so a backup still opens on an older
        // build, and every existing importer keeps working). Everything needed to
        // restore the other profiles travels alongside it, per-profile and complete.
        profiles: store.profiles.map((profile) => ({
          id: profile.id,
          name: profile.name,
          color: profile.color,
          settings: Object.assign({}, profile.settings),
          cms_items: profile.cms_items,
          currencies: profile.currencies,
          goals: profile.goals,
          transactions: profile.transactions
        })),
        active_profile_id: store.active_profile_id
      },
      null,
      2
    );
  }

  function importJsonBackup(jsonStr) {
    const payload = JSON.parse(jsonStr);
    // A backup written by a profile-aware build carries every profile. Restoring it
    // must not quietly keep only the one that happened to be open, so the document
    // is rebuilt from the file and the caller re-renders.
    if (Array.isArray(payload.profiles) && payload.profiles.length > 0) {
      const restored = payload.profiles.map((profile) =>
        normalizeProfile({
          id: profile.id,
          name: profile.name,
          color: profile.color,
          // Nothing from the file may take over the install-level lock, and the
          // keys must be removed rather than set to undefined - an undefined value
          // would shadow the account-level setting in the merged view.
          settings: withoutAccountKeys(profile.settings || {}),
          cms_items: profile.cms_items,
          currencies: profile.currencies,
          transactions: profile.transactions,
          goals: profile.goals
        })
      );
      const active = restored.some((profile) => profile.id === payload.active_profile_id)
        ? payload.active_profile_id
        : restored[0].id;
      store.profiles = restored;
      store.active_profile_id = active;
      window.AppI18n.syncCmsLists(activeProfile().cms_items);
      saveState();
      return restored.reduce((total, profile) => total + profile.transactions.length, 0);
    }
    if (Array.isArray(payload.cms_items) && payload.cms_items.length > 0) {
      for (const item of payload.cms_items) {
        if (item && (item.name_fa || item.fa)) {
          saveCmsItem(item);
        }
      }
    }
    if (Array.isArray(payload.currencies) && payload.currencies.length > 0) {
      const rateMap = {};
      for (const c of payload.currencies) {
        if (c.code && c.rate_toman) rateMap[c.code] = Number(c.rate_toman);
      }
      updateCurrencyRates(rateMap);
    }
    if (Array.isArray(payload.goals)) {
      state.goals = payload.goals;
    }
    let count = 0;
    if (Array.isArray(payload.transactions)) {
      for (const tx of payload.transactions) {
        if (tx && tx.title && tx.amount_toman !== undefined) {
          saveTransaction(tx);
          count++;
        }
      }
    }
    saveState();
    return count;
  }

  function exportCsv() {
    const headers = [
      "id",
      "jalali_date",
      "iso_date",
      "tx_type",
      "title",
      "amount_toman",
      "category",
      "account",
      "merchant",
      "necessity",
      "tags",
      "notes"
    ];
    const rows = [headers.join(",")];
    for (const t of listTransactions()) {
      const row = headers.map((h) => {
        const val = String(t[h] !== undefined && t[h] !== null ? t[h] : "").replace(/"/g, '""');
        return `"${val}"`;
      });
      rows.push(row.join(","));
    }
    return "\uFEFF" + rows.join("\r\n");
  }

  return {
    ready,
    flush,
    getSettings,
    updateSetting,
    // Profiles: separate books on one device.
    listProfiles,
    getActiveProfile,
    getActiveProfileId,
    setActiveProfile,
    createProfile,
    renameProfile,
    updateProfileAppearance,
    duplicateProfile,
    deleteProfile,
    PROFILE_COLORS,
    getCurrencies,
    updateCurrencyRates,
    recalculateFromUsdBase,
    fetchLiveExchangeRates,
    resetCurrencies,
    listCmsItems,
    saveCmsItem,
    saveBankCard,
    deleteCmsItem,
    restoreCmsItem,
    resetDefaultCmsItems,
    updateAndSyncAllData,
    listGoals,
    getGoal,
    saveGoal,
    deleteGoal,
    addGoalEntry,
    deleteGoalEntry,
    restoreGoal,
    restoreGoalEntry,
    listTransactions,
    transactionDayKey,
    compareTransactions,
    getTransaction,
    saveTransaction,
    deleteTransaction,
    loadSampleData,
    resetDemoData: loadSampleData,
    clearAllData,
    deleteTransactionsInRange,
    getAvailablePeriods,
    deleteTransactionsInPeriod,
    eraseEverything,
    getSummary,
    exportJsonBackup,
    importJsonBackup,
    exportCsv
  };
})();
