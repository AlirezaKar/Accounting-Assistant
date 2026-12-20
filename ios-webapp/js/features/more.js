"use strict";

(window.AccountingFeatures ??= {}).more = function ({
  bindGoTabs, bindProfileBox, escapeHtml, getLang, lockIconSvg, pageHeadHtml, profileBoxHtml,
}) {
  const Store = window.AppStore;
  const { formatNumber, tr } = window.AppI18n;

  // Emoji-based navigation icons match the custom emoji icon vocabulary.
  const MORE_ICONS = {
    cms: "folder", converter: "swap", cards: "card", reports: "chart", backup: "archive",
    security: "shield", settings: "settings", terms: "file", guide: "help", feedback: "chat", trash: "trash"
  };

  function moreIconSvg(name) {
    return window.uiIcon(MORE_ICONS[name] || "settings");
  }

  function moreRowHtml(tab, icon, title, sub, lang) {
    return `
      <button type="button" class="setting-row" data-go-tab="${tab}" aria-label="${title}">
        <span class="setting-icon" aria-hidden="true">${moreIconSvg(icon)}</span>
        <span class="setting-info"><strong>${title}</strong><small>${sub}</small></span>
        <span class="chev" aria-hidden="true">${lang === "fa" ? "‹" : "›"}</span>
      </button>`;
  }

  function renderMore(container) {
    const lang = getLang();
    const groups = [
      {
        key: "tools",
        label: tr("more_group_tools", lang),
        rows: [
          ["converter", "converter", tr("tab_converter", lang), tr("more_converter_sub", lang)],
          ["cards", "cards", tr("bank_cards", lang), tr("more_cards_sub", lang)],
          ["reports", "reports", tr("reports_title", lang), tr("more_reports_sub", lang)]
        ]
      },
      {
        key: "data",
        label: tr("more_group_data", lang),
        rows: [
          ["cms", "cms", tr("cms_title", lang), tr("more_cms_sub", lang)],
          ["backup", "backup", tr("backup_title", lang), tr("more_backup_sub", lang)],
          ["settings", "settings", tr("page_settings_title", lang), tr("more_settings_sub", lang)]
        ]
      },
      {
        key: "about",
        label: tr("more_group_about", lang),
        rows: [
          ["guide", "guide", tr("guide_title", lang), tr("more_guide_sub", lang)],
          ["terms", "terms", tr("terms_title", lang), tr("more_terms_sub", lang)],
          ["feedback", "feedback", tr("feedback_title", lang), tr("more_feedback_sub", lang)]
        ]
      }
    ];

    const activeProfile = Store.getActiveProfile();
    const profileName = activeProfile.name || tr("profile_default_name", lang);
    const profileList = Store.listProfiles();

    container.innerHTML = `
      ${pageHeadHtml({ title: tr("more_title", lang), sub: tr("more_subtitle", lang), lang })}
      ${profileBoxHtml(activeProfile, profileName, profileList, lang)}
      ${groups
        .map(
          (group) => `
        <section class="ios-card settings-group" aria-label="${group.label}">
          <div class="section-label">${group.label}</div>
          ${group.rows.map(([tab, icon, title, sub]) => moreRowHtml(tab, icon, title, sub, lang)).join("")}
        </section>`
        )
        .join("")}
      <section class="ios-card privacy-note">
        <span class="privacy-note-icon" aria-hidden="true">${lockIconSvg()}</span>
        <div class="privacy-note-body">
          <h3 class="card-title">${tr("privacy_local_title", lang)}</h3>
          <p class="note-text">${tr("privacy_local_desc", lang)}</p>
        </div>
      </section>
    `;

    bindProfileBox(container);
    bindGoTabs(container);
  }

  function renderTerms(container) {
    const lang = getLang();
    const copy = lang === "fa" ? {
      summaryTitle: "خلاصه ساده",
      intro: "این صفحه درباره همین نسخه وب‌آیفون برنامه است و به زبان ساده توضیح می‌دهد چه داده‌ای ذخیره می‌شود، چه چیزی ممکن است از دستگاه خارج شود، هر رمز چه کاری انجام می‌دهد و چه مسئولیت‌هایی بر عهده شماست.",
      summary: [
        "برنامه محلی است: حساب کاربری، ورود، همگام‌سازی ابری یا سرور توسعه‌دهنده برای نگهداری سوابق مالی شما ندارد.",
        "تراکنش‌ها و سایر سوابق داخل همین مرورگر و روی همین دستگاه، به‌صورت رمزنگاری‌شده ذخیره می‌شوند و کد برنامه آن‌ها را برای تبلیغات یا تحلیل رفتار به سرویس‌های ردیابی نمی‌فرستد.",
        "پشتیبان‌گیری بر عهده شماست. اگر داده مرورگر یا کلید رمزنگاری روی دستگاه پاک شود، سوابق فقط از فایل پشتیبانی که قبلاً گرفته‌اید قابل بازگردانی است.",
        "هنگام بارگذاری فونت و فایل‌های برنامه یا وقتی خودتان نرخ ارز را به‌روز می‌کنید، سرویس‌های شبکه اطلاعات فنی معمول درخواست مانند نشانی IP و نوع مرورگر را می‌بینند؛ متن تراکنش‌ها، پیامک‌ها و اطلاعات کارت‌ها در این درخواست‌ها فرستاده نمی‌شود."
      ],
      sections: [
        {
          title: "چه اطلاعاتی در برنامه ذخیره می‌شود؟",
          paragraphs: ["برنامه فقط اطلاعاتی را نگه می‌دارد که برای قابلیت‌هایش وارد یا ایجاد می‌کنید. در نخستین اجرا ممکن است داده نمونه برای آشنایی با برنامه وجود داشته باشد."],
          bullets: [
            "تراکنش‌ها: مبلغ، عنوان، نوع، دسته‌بندی، حساب یا کارت، طرف حساب، تاریخ، اولویت، برچسب و یادداشت.",
            "هدف‌ها و مبالغ ثبت‌شده برای هر هدف، به‌همراه فهرست‌های سفارشی مانند دسته‌بندی‌ها، حساب‌ها، طرف حساب‌ها، برچسب‌ها و عنوان‌های آماده.",
            "مشخصات اختیاری کارت بانکی که خودتان وارد می‌کنید؛ مانند نام کارت، بانک، صاحب حساب، شماره کارت یا حساب، شبا و مانده‌ای که خودتان وارد می‌کنید یا از پیامک واردشده خوانده می‌شود.",
            "تنظیماتی مانند زبان، حالت روشنایی، پالت و پس‌زمینه، فونت، چیدمان خانه، پنهان‌سازی مبالغ، نرخ‌های ارز ذخیره‌شده و PIN اختیاری برنامه.",
            "هرگز رمز اینترنت‌بانک، رمز کارت، CVV2 یا تاریخ انقضای کارت را وارد نکنید؛ برنامه به آن‌ها نیاز ندارد."
          ]
        },
        {
          title: "داده‌ها کجا و چطور ذخیره می‌شوند؟",
          bullets: [
            "داده‌ها در حافظه مرورگر، برای همان نشانی دقیق وب‌سایت و همان نمایه مرورگر ذخیره می‌شوند. عوض‌کردن دستگاه، مرورگر یا نشانی سایت، داده‌ها را خودکار منتقل نمی‌کند.",
            "کل وضعیت برنامه پیش از نوشته‌شدن در localStorage با AES-256-GCM رمزنگاری می‌شود. کلید تصادفی دستگاه در IndexedDB و به‌صورت غیرقابل‌استخراج (non-extractable) نگهداری می‌شود.",
            "وقتی برنامه باز است، داده برای نمایش و ویرایش در حافظه رمزگشایی می‌شود. رمزنگاریِ ذخیره‌سازی، از داده‌ای که روی صفحه باز یا دستگاه آلوده دیده می‌شود محافظت نمی‌کند.",
            "پیش‌نویس ناتمام تراکنش جدید فقط در حافظه جاری برنامه و برای مدت انتخاب‌شده در تنظیمات نگه داشته می‌شود؛ در ذخیره رمزنگاری‌شده یا فایل پشتیبان نوشته نمی‌شود و با انقضا یا بارگذاری دوباره صفحه از بین می‌رود.",
            "برنامه به مرورگر امن (HTTPS یا localhost) و IndexedDB نیاز دارد. اگر کلید دستگاه گم شود یا داده رمزنگاری‌شده آسیب ببیند، برنامه نباید بی‌سروصدا آن را با داده نمونه جایگزین کند؛ برای بازیابی به فایل پشتیبان نیاز دارید."
          ]
        },
        {
          title: "پشتیبان‌گیری و بازیابی",
          bullets: [
            "از مسیر «بیشتر ← مدیریت داده» می‌توانید پشتیبان JSON بگیرید. برنامه برای فایل خروجی گذرواژه‌ای با حداقل ۸ نویسه می‌خواهد و فایل را با کلیدی برگرفته از همان گذرواژه، با PBKDF2-SHA256 و 600,000 تکرار، و با AES-256-GCM رمزنگاری می‌کند.",
            "گذرواژه پشتیبان در برنامه ذخیره نمی‌شود و راهی برای بازنشانی آن وجود ندارد. اگر گذرواژه را فراموش کنید یا فایل آسیب ببیند، آن پشتیبان قابل خواندن نیست. فایل و گذرواژه را جداگانه و امن نگه دارید.",
            "فایل پشتیبان شامل تراکنش‌ها، هدف‌ها، فهرست‌ها و کارت‌های ذخیره‌شده، نرخ‌های ارز و بعضی تنظیمات نمایشی است؛ بنابراین حتی در حالت رمزنگاری‌شده هم آن را فایل حساس بدانید و فقط در جای مورداعتماد نگه دارید.",
            "هنگام بازیابی، اگر فایل رمزنگاری‌شده باشد گذرواژه خواسته می‌شود. فایل‌های JSON قدیمیِ بدون رمز هم پذیرفته می‌شوند؛ با آن‌ها مانند سند مالی خوانا رفتار کنید و نسخه‌های قدیمی بدون رمز را امن نگه دارید یا حذف کنید.",
            "بازیابی در این نسخه «ادغام» است: رکورد هم‌شناسه به‌روز و رکورد تازه اضافه می‌شود و رکورد فعلی‌ای که در فایل نیست معمولاً باقی می‌ماند؛ فهرست هدف‌ها جایگزین می‌شود و تنظیمات، PIN و اطلاعات زیست‌سنجی این نسخه از فایل بازیابی نمی‌شوند. پیش از واردکردن هر فایل، از وضعیت فعلی پشتیبان بگیرید و نتیجه را بررسی کنید.",
            "خروجی CSV برای صفحه‌گسترده است، رمزنگاری نشده و پشتیبان کامل محسوب نمی‌شود. آن را فقط وقتی بسازید و نگه دارید که با خوانا بودن اطلاعات تراکنش‌ها مشکلی ندارید."
          ]
        },
        {
          title: "گذرواژه پشتیبان، PIN برنامه و پنهان‌سازی مبالغ چه فرقی دارند؟",
          bullets: [
            "گذرواژه پشتیبان: فقط فایل JSON صادرشده را رمزنگاری می‌کند تا نسخه‌ای که بیرون از دستگاه نگه می‌دارید بدون گذرواژه خوانده نشود. برنامه را قفل نمی‌کند و کلید ذخیره‌سازی روی دستگاه را تغییر نمی‌دهد.",
            "PIN برنامه: یک قفل نمایشی اختیاری با حداقل ۴ نویسه است که هنگام بازکردن برنامه یا قفل دستی خواسته می‌شود. اگر فعال کنید، Face ID یا اثر انگشت هم فقط همین قفل نمایشی را باز می‌کند؛ کلید خصوصی را احرازگر/سیستم‌عامل مدیریت می‌کند و برنامه فقط کلید عمومی را در تنظیمات رمزنگاری‌شده نگه می‌دارد. PIN و زیست‌سنجی برای ساخت کلید رمزنگاری دستگاه یا پشتیبان استفاده نمی‌شوند؛ پس در برابر دسترسی فنی به دستگاه یا نمایه مرورگر، به‌تنهایی کافی نیستند. در برنامه راه بازنشانی PIN وجود ندارد.",
            "پنهان‌سازی مبالغ: فقط عددها را روی صفحه با نقطه نشان می‌دهد تا دیگران با نگاه‌کردن به صفحه آن‌ها را نبینند. داده را رمزنگاری یا حذف نمی‌کند و عنوان‌ها، تاریخ‌ها یا جزئیات کارت را لزوماً پنهان نمی‌کند؛ مبلغ داخل فرم ویرایش ممکن است دیده شود.",
            "قفل خود گوشی، رمز دستگاه و قابلیت‌های زیست‌سنجی سیستم‌عامل جدا از برنامه‌اند و همچنان مهم‌ترین لایه محافظت از دستگاه گم‌شده یا در دست دیگران هستند."
          ]
        },
        {
          title: "کارت بانکی، پیامک و حافظه موقت (Clipboard)",
          bullets: [
            "برنامه به بانک شما وارد نمی‌شود، موجودی را از بانک نمی‌خواند و پول جابه‌جا نمی‌کند. بخش کارت فقط برای ثبت و نمایش اطلاعاتی است که خودتان وارد می‌کنید.",
            "متن پیامک بانکی روی همین دستگاه و داخل مرورگر تحلیل می‌شود. برنامه فقط وقتی دکمه جای‌گذاری از کلیپ‌بورد را می‌زنید و مرورگر اجازه می‌دهد، متن کلیپ‌بورد را می‌خواند.",
            "وقتی در جزئیات کارت دکمه کپی را می‌زنید، مقدار انتخاب‌شده در کلیپ‌بورد دستگاه قرار می‌گیرد. نحوه دسترسی برنامه‌های دیگر به کلیپ‌بورد، به سیستم‌عامل و تنظیمات شما بستگی دارد.",
            "اگر اطلاعات کارت را لازم ندارید، آن را وارد نکنید. هر داده‌ای که وارد نکنید، در پشتیبان هم نخواهد بود."
          ]
        },
        {
          title: "آیا سرویس‌های شخص ثالث داده جمع می‌کنند؟",
          paragraphs: ["پاسخ کوتاه: کد این برنامه حساب کاربری، تبلیغات، ابزار تحلیل رفتار یا ردیاب داخلی ندارد و تراکنش‌ها، هدف‌ها، کارت‌ها، پیامک‌ها و تنظیمات شما را به سرور توسعه‌دهنده یا سرویس تحلیل ارسال نمی‌کند؛ اما «هیچ داده‌ای هرگز به هیچ سرویس بیرونی نمی‌رسد» دقیق نیست، چون برای بارگذاری برنامه و نرخ ارز، درخواست‌های شبکه عادی انجام می‌شود."],
          bullets: [
            "میزبان وب‌سایت و شبکه تحویل فونت jsDelivr هنگام دریافت فایل‌های برنامه و فونت‌ها می‌توانند نشانی IP، زمان درخواست، نوع مرورگر و دستگاه و فایل درخواستی را ببینند و طبق سیاست خودشان ثبت کنند. این اطلاعات فنی است و شامل متن سوابق مالی شما نمی‌شود.",
            "فقط وقتی در مبدل ارز دکمه به‌روزرسانی نرخ را می‌زنید، برنامه برای نرخ عمومی USDT/ریال به Nobitex و در صورت نیاز Tetherland، و برای نسبت‌های جهانی دلار به currency-api روی jsDelivr و در صورت نیاز open.er-api.com درخواست HTTPS می‌فرستد. مبلغ واردشده در مبدل و هیچ رکورد مالی در این درخواست‌ها قرار نمی‌گیرد؛ بااین‌حال آن سرویس‌ها فراداده معمول شبکه را می‌بینند.",
            "Service Worker فایل‌های خود برنامه را برای استفاده آفلاین روی دستگاه نگه می‌دارد و ابزار جمع‌آوری داده نیست.",
            "اگر فایل پشتیبان یا CSV را در فضای ابری، ایمیل یا پیام‌رسان بفرستید، یا همگام‌سازی و پشتیبان‌گیری مرورگر و سیستم‌عامل را فعال کرده باشید، آن سرویس‌ها طبق تنظیمات و سیاست خودشان ممکن است نسخه‌ای از فایل یا داده مرورگر داشته باشند. این انتخاب‌ها بیرون از کنترل برنامه است."
          ]
        },
        {
          title: "امنیت چه چیزهایی را پوشش نمی‌دهد؟",
          bullets: [
            "هیچ نرم‌افزاری امنیت مطلق تضمین نمی‌کند. بدافزار، افزونه مخرب، مرورگر یا سیستم‌عامل آلوده، دستگاه باز و بدون قفل، یا نسخه جعلی برنامه می‌تواند داده نمایان‌شده را ببیند یا تغییر دهد.",
            "رمزنگاری روی دستگاه در برابر کپی‌شدن صرفِ متن localStorage بدون کلید جداگانه کمک می‌کند؛ اما اگر کسی به همان نمایه مرورگر و کلید روی دستگاه دسترسی اجرایی داشته باشد، مرورگر می‌تواند داده را برای برنامه رمزگشایی کند.",
            "برنامه را فقط از نشانی مورداعتماد باز کنید، دستگاه و مرورگر را به‌روز نگه دارید، قفل دستگاه را فعال کنید و گذرواژه پشتیبان را در اختیار دیگران یا صفحه‌های ناشناس نگذارید.",
            "برنامه حساب کاربری یا احراز هویتِ سروری ندارد. اگر زیست‌سنجی را فعال کنید، مرورگر و احرازگر دستگاه فقط قفل نمایشی را به‌صورت محلی تأیید می‌کنند؛ چون نسخه‌ای از داده‌ها روی سرور نیست، برنامه نمی‌تواند کلید دستگاه، PIN یا گذرواژه پشتیبان فراموش‌شده را بازیابی کند."
          ]
        },
        {
          title: "کنترل، حذف و از دست رفتن داده",
          bullets: [
            "رکوردها را می‌توانید داخل برنامه ویرایش یا حذف کنید. «پاک‌کردن همه داده‌ها» تراکنش‌ها و هدف‌های محلی را حذف می‌کند و «بارگذاری داده نمونه» آن‌ها را جایگزین می‌کند؛ پیش از هر دو، پشتیبان رمزنگاری‌شده بگیرید.",
            "حذف داخل برنامه، فایل‌های JSON و CSV صادرشده، تصویر صفحه، متن کلیپ‌بورد یا نسخه‌هایی را که جای دیگر فرستاده‌اید حذف نمی‌کند؛ آن‌ها را جداگانه پاک کنید.",
            "داده محلی تا وقتی آن را حذف نکنید یا مرورگر حافظه سایت را پاک نکند باقی می‌ماند. پاک‌کردن داده وب‌سایت در تنظیمات مرورگر، حذف نمایه مرورگر یا از دست رفتن کلید IndexedDB می‌تواند دسترسی به سوابق محلی را برای همیشه از بین ببرد.",
            "حذف نماد برنامه از صفحه اصلی لزوماً داده وب‌سایت را در مرورگر پاک نمی‌کند. برای حذف کامل، داده وب‌سایت همین نشانی را از تنظیمات مرورگر پاک کنید و فایل‌های پشتیبان را هم جداگانه مدیریت کنید."
          ]
        },
        {
          title: "شرایط استفاده و مسئولیت‌ها",
          bullets: [
            "این برنامه ابزار ثبت شخصی امور مالی است؛ بانک، سرویس پرداخت، حسابدار یا مشاور مالی، مالیاتی و حقوقی نیست و پول جابه‌جا نمی‌کند.",
            "درستی مبلغ‌ها، تاریخ‌ها، دسته‌بندی‌ها و نتیجه گزارش‌ها به داده‌ای که وارد می‌کنید بستگی دارد. ارقام مهم را با اسناد رسمی و حساب بانکی خودتان تطبیق دهید.",
            "نرخ‌های ارز از سرویس‌های بیرونی می‌آیند و ممکن است با تأخیر، ناقص، نادرست یا در دسترس نباشند. برای تصمیم مالی مهم فقط به نرخ نمایش‌داده‌شده تکیه نکنید.",
            "برنامه «همان‌طور که هست» ارائه می‌شود و تا حد مجاز قانون، تضمینی برای بی‌خطا یا همیشه در دسترس بودن آن وجود ندارد. نگه‌داشتن پشتیبان‌های منظم و امن، مسئولیت شماست.",
            "این شرایط ممکن است در نسخه‌های تازه به‌روز شود. تاریخ بالای همین صفحه را بررسی کنید؛ ادامه استفاده پس از به‌روزرسانی یعنی نسخه تازه برای استفاده بعدی شما اعمال می‌شود."
          ]
        }
      ]
    } : {
      summaryTitle: "The short version",
      intro: "This page applies to this iPhone web app. In plain language, it explains what is stored, what may leave your device, what each password does, and which responsibilities remain yours.",
      summary: [
        "The app is local-first: it has no account, sign-in, cloud sync or developer server holding your financial records.",
        "Your records are stored encrypted in this browser on this device. The app code does not send them to advertisers or analytics services.",
        "Backups are your responsibility. If browser data or the on-device encryption key is lost, records can only be recovered from a backup you exported earlier.",
        "When app files/fonts load, or when you refresh exchange rates, network services see ordinary technical request metadata such as IP address and browser type. Your transaction text, SMS text and card details are not included in those requests."
      ],
      sections: [
        {
          title: "What information is stored?",
          paragraphs: ["The app keeps only the information needed for its features and entered or created by you. Sample data may be present on first use so you can explore the app."],
          bullets: [
            "Transactions: amount, title, type, category, account/card, merchant or payee, date, priority, tags and notes.",
            "Goals and goal entries, plus custom lists such as categories, accounts, merchants, tags and quick titles.",
            "Optional bank-card details you type, such as card name, bank, holder, card/account number, Sheba/IBAN and a balance you enter or one read from an SMS you import.",
            "Preferences such as language, light/dark mode, palette and background, font, Home layout, amount masking, saved exchange rates and your optional app PIN.",
            "Never enter internet-bank passwords, card PINs, CVV2 values or card expiry dates. The app does not need them."
          ]
        },
        {
          title: "Where and how is data stored?",
          bullets: [
            "Data is stored in browser storage for this app's exact website origin and browser profile. Changing device, browser or website address does not copy it automatically.",
            "The full app state is encrypted with AES-256-GCM before it is written to localStorage. A random device key is kept in IndexedDB as a non-extractable Web Crypto key.",
            "While the app is open, data is decrypted in memory so it can be shown and edited. Storage encryption does not hide data that is already open on screen or exposed by a compromised device.",
            "An unfinished new-transaction draft is kept only in the app's current memory for the lifetime chosen in Settings; it is not written to encrypted storage or backups and disappears when it expires or the page reloads.",
            "A secure browser context (HTTPS or localhost) and IndexedDB are required. If the device key is lost or encrypted data is damaged, the app is designed not to silently replace it with sample data; you will need a backup to recover."
          ]
        },
        {
          title: "Backups and restoring",
          bullets: [
            "From More → Data Management you can export a JSON backup. The app asks for a passphrase of at least 8 characters and encrypts the file with a key derived through PBKDF2-SHA256 (600,000 iterations) and AES-256-GCM.",
            "The backup passphrase is not stored by the app and cannot be reset. If you forget it, or the file is damaged, that backup cannot be read. Keep the file and passphrase separately and safely.",
            "A backup includes transactions, goals, saved lists and cards, exchange rates and some display settings. Treat even an encrypted backup as a sensitive file and store it only somewhere you trust.",
            "When restoring, an encrypted file asks for its passphrase. Older plaintext JSON backups are also accepted; treat them as readable financial documents and secure or delete old plaintext copies.",
            "Restore in this version merges data: matching records are updated, new records are added, and existing records absent from the file usually remain. The goals list is replaced, while this app's preferences, PIN and biometric credential are not restored from the file. Export your current data before importing and review the result.",
            "CSV export is for spreadsheets. It is readable plain text, is not encrypted and is not a complete backup. Create or keep it only if you are comfortable with its transaction details being readable."
          ]
        },
        {
          title: "Backup passphrase vs. app PIN vs. hiding amounts",
          bullets: [
            "Backup passphrase: encrypts only the exported JSON file so a copy kept outside the device cannot be read without it. It does not lock the app or change the on-device storage key.",
            "App PIN: an optional interface lock of at least 4 characters shown when the app starts or when you lock it manually. If enabled, Face ID or fingerprint can also unlock only this interface lock; the platform authenticator manages the private key; the app stores only its public key in encrypted settings. Neither PIN nor biometrics derives the device or backup encryption keys, so this lock alone is not enough against technical access to the device or browser profile. There is no PIN reset inside the app.",
            "Hide Amounts: only replaces amounts on screen with bullets to reduce shoulder-surfing. It does not encrypt or delete data, may not hide titles, dates or card details, and an amount may be visible inside its edit form.",
            "Your phone passcode and operating-system protections are separate from the app and remain the most important protection if the device is lost or handled by someone else."
          ]
        },
        {
          title: "Bank cards, SMS and the clipboard",
          bullets: [
            "The app does not sign in to your bank, fetch your bank balance or move money. Card pages only record and display information you enter yourself.",
            "Bank SMS text is parsed locally in the browser on this device. The clipboard is read only after you tap the paste button and the browser grants access.",
            "When you tap copy in card details, the selected value is placed on the device clipboard. How other apps can access the clipboard depends on your operating system and settings.",
            "If you do not need card details in the app, do not enter them. Anything you never enter also will not be in a backup."
          ]
        },
        {
          title: "Do third-party services collect data?",
          paragraphs: ["Short answer: this app contains no account system, advertising, built-in behavioural analytics or trackers, and its code does not upload your transactions, goals, cards, SMS text or settings to a developer server or analytics service. It would not be accurate to say that no outside service ever receives any data, because ordinary network requests are needed to load the app and refresh rates."],
          bullets: [
            "The website host and the jsDelivr font CDN can see and may log your IP address, request time, browser/device information and the files requested when app code and fonts load. That is technical request metadata, not the contents of your financial records.",
            "Only when you tap refresh in the currency converter does the app request a public USDT/Rial rate from Nobitex, or Tetherland if needed, and global USD ratios from currency-api via jsDelivr, or open.er-api.com if needed. The amount typed into the converter and your financial records are not included; those providers still see ordinary network metadata.",
            "The service worker caches the app's own files on the device for offline use. It is not a data-collection tool.",
            "If you store a backup or CSV in cloud storage, email or a messenger, or enable browser/operating-system backup features, those services may hold copies under their own settings and policies. Those choices are outside the app's control."
          ]
        },
        {
          title: "What security cannot protect against",
          bullets: [
            "No software can guarantee absolute security. Malware, a malicious extension, a compromised browser or operating system, an unlocked device, or a fake copy of the app could view or change data shown on the device.",
            "On-device encryption helps if the localStorage text alone is copied without its separate browser key. If an attacker can run code in the same browser profile with access to that key, the browser can decrypt data for the app.",
            "Open the app only from a trusted address, keep the device and browser updated, use a device passcode, and do not enter your backup passphrase into copies or pages you do not trust.",
            "The app has no account or server-side identity check. If you enable biometrics, the browser and device authenticator verify only the local interface lock; because the app holds no server copy, it cannot recover a lost device key, PIN or backup passphrase for you."
          ]
        },
        {
          title: "Your control, deletion and data loss",
          bullets: [
            "You can edit or delete individual records in the app. Clear All removes local transactions and goals, while Restore Demo Data replaces them; export an encrypted backup before using either option.",
            "Deleting inside the app does not delete exported JSON or CSV files, screenshots, clipboard contents or copies you sent elsewhere. Delete those separately.",
            "Local data remains until you delete it or the browser clears website storage. Clearing website data, deleting the browser profile or losing the IndexedDB key can make local records permanently inaccessible.",
            "Removing the app icon from the Home Screen may not erase Safari website data. For complete removal, clear this website's data in the browser settings and manage backup files separately."
          ]
        },
        {
          title: "Terms of use and your responsibilities",
          bullets: [
            "This is a personal record-keeping tool. It is not a bank, payment service, accountant, or financial, tax or legal adviser, and it does not move money.",
            "The accuracy of amounts, dates, categories and reports depends on the data you enter. Check important figures against your official records and bank statements.",
            "Exchange rates come from external services and may be delayed, incomplete, wrong or unavailable. Do not rely only on a displayed rate for an important financial decision.",
            "The app is provided as-is, to the extent permitted by law, without a guarantee that it will be error-free or always available. Keeping regular, secure backups is your responsibility.",
            "These terms may be updated in future versions. Check the date at the top of this page; continuing to use the app after an update means the revised terms apply to your later use."
          ]
        }
      ]
    };

    const renderBullets = (items) => items && items.length
      ? `<ul class="terms-list">${items.map((item) => `<li>${item}</li>`).join("")}</ul>`
      : "";
    const renderParagraphs = (items) => (items || []).map((item) => `<p>${item}</p>`).join("");

    container.innerHTML = `
      ${pageHeadHtml({ title: tr("terms_title", lang), sub: tr("terms_subtitle", lang), backTo: "more", lang })}

      <section class="ios-card more-note-card terms-section" aria-label="${copy.summaryTitle}">
        <h3 class="card-title">${copy.summaryTitle}</h3>
        <p>${copy.intro}</p>
        ${renderBullets(copy.summary)}
        <p class="terms-updated">${tr("terms_updated", lang)}</p>
      </section>

      ${copy.sections.map((section, index) => `
        <section class="ios-card terms-section">
          <h3 class="card-title">${formatNumber(index + 1, lang)}. ${section.title}</h3>
          ${renderParagraphs(section.paragraphs)}
          ${renderBullets(section.bullets)}
        </section>`).join("")}
    `;

    bindGoTabs(container);
  }

  return { moreRowHtml, renderMore, renderTerms };
};
