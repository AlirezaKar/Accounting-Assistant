"use strict";

(window.AccountingFeatures ??= {}).settings = function ({
  APP_BUILD, CUSTOM_PALETTE_ID, DRAFT_TTL_OPTIONS, UI_BACKGROUND_IDS, UI_PALETTE_OPTIONS,
  applyAppearance, backgroundSwatchColors, bindGoTabs, bindMotivationSettings, checkForAppUpdate,
  clearTxDraft, colorStudioHtml, getAppliedAccentColor, getCustomAccentColor,
  getCustomBackgroundColor, getDraftTtlMinutes, getLang, getMasked, getPaletteById,
  getResolvedTheme, getThemeMode, getUiBackgroundId, getUiPaletteId, hexToHsl, hslToHex,
  isCustomPalette, isLightHex, moreRowHtml, motivationSettingsSectionHtml, normalizeHexColor,
  openDashboardCustomizeModal, pageHeadHtml, parseColorCode, registerAccentStudio, resolveUiBackground,
  scheduleColorWheel, setButtonLoading, showToast, syncAppearanceControls,
}) {

  const Store = window.AppStore;
  const {
    formatNumber, tr,
  } = window.AppI18n;

  function renderSettings(container) {
    const scrollTop = container.scrollTop;
    const lang = getLang();
    const settings = Store.getSettings();
    const currentFont = settings.font_choice || "vazir_nazanin";
    const themeMode = getThemeMode();
    const resolvedTheme = getResolvedTheme();
    const paletteId = getUiPaletteId();
    const palette = getPaletteById(paletteId);
    const customAccent = getCustomAccentColor();
    const currentAccent = getAppliedAccentColor();
    const backgroundId = getUiBackgroundId();
    const customBackground = getCustomBackgroundColor();
    const currentBackground = resolveUiBackground(palette, resolvedTheme);
    const settingsSurfaceTheme = isLightHex(currentBackground) ? "light" : "dark";
    const paletteOptionsHtml = UI_PALETTE_OPTIONS.map((id) => {
      const isCustomTile = id === CUSTOM_PALETTE_ID;
      const swatch = isCustomTile
        ? { accent: customAccent || currentAccent, bg: currentBackground }
        : getPaletteById(id)[settingsSurfaceTheme];
      const dotClass = isCustomTile ? "theme-swatch-dot theme-swatch-dot-custom" : "theme-swatch-dot";
      return `<button type="button" class="theme-swatch${isCustomTile ? " theme-swatch-custom" : ""}" data-ui-palette="${id}" aria-pressed="${id === paletteId}" style="--swatch-accent:${swatch.accent};--swatch-bg:${swatch.bg}"><span class="${dotClass}" aria-hidden="true"></span><span>${tr(`palette_${id}`, lang)}</span></button>`;
    }).join("");
    const backgroundOptionsHtml = UI_BACKGROUND_IDS.map((id) => {
      const tone = backgroundSwatchColors(id, resolvedTheme, palette);
      const hex = id === "custom" ? tr("bg_custom_swatch_hex", lang) : tone.bg;
      return `<button type="button" class="theme-swatch theme-swatch-background" data-ui-background="${id}" aria-pressed="${id === backgroundId}" style="--swatch-accent:${tone.line};--swatch-bg:${tone.bg};--swatch-card:${tone.card}"><span class="theme-swatch-preview" aria-hidden="true"></span><span class="theme-swatch-label"><span>${tr(`bg_${id}`, lang)}</span><small class="theme-swatch-hex" dir="ltr">${hex}</small></span></button>`;
    }).join("");
    const masked = settings.mask_amounts === true;
    const draftTtl = getDraftTtlMinutes();

    container.innerHTML = `
      ${pageHeadHtml({ title: tr("page_settings_title", lang), sub: tr("page_settings_sub", lang), backTo: "more", lang })}

      <section class="ios-card settings-card" aria-label="${tr("appearance_title", lang)}">
        <div class="section-label">${tr("appearance_title", lang)}</div>

        <div class="setting-block">
          <div class="setting-block-head"><strong>${tr("theme_mode_title", lang)}</strong><small>${tr("dark_theme_sub", lang)}</small></div>
          <div class="segmented" role="group" aria-label="${tr("theme_mode_title", lang)}">
            <button type="button" class="segmented-btn ${themeMode === "light" ? "active" : ""}" data-theme-mode="light" aria-pressed="${themeMode === "light"}">${tr("theme_light", lang)}</button>
            <button type="button" class="segmented-btn ${themeMode === "dark" ? "active" : ""}" data-theme-mode="dark" aria-pressed="${themeMode === "dark"}">${tr("theme_dark", lang)}</button>
            <button type="button" class="segmented-btn ${themeMode === "system" ? "active" : ""}" data-theme-mode="system" aria-pressed="${themeMode === "system"}">${tr("theme_system", lang)}</button>
          </div>
        </div>

        <div class="setting-block">
          <div class="setting-block-head"><strong>${tr("theme_accent_section_title", lang)}</strong><small>${tr("theme_accent_section_sub", lang)}</small></div>
          <div class="theme-swatch-grid">${paletteOptionsHtml}</div>
          ${colorStudioHtml("accent", lang, {
            color: customAccent || currentAccent,
            hasCustom: Boolean(customAccent),
            resetLabel: tr("theme_accent_reset", lang),
            nativeId: "customAccentColor",
            resetId: "btnResetAccent"
          })}
          <p class="color-studio-hint" id="customPaletteHint">${tr(paletteId === CUSTOM_PALETTE_ID ? "theme_custom_palette_active" : "theme_custom_palette_hint", lang)}</p>
        </div>

        <div class="setting-block">
          <div class="setting-block-head"><strong>${tr("theme_background_title", lang)}</strong><small>${tr("theme_background_section_sub", lang)}</small></div>
          <div class="theme-swatch-grid">${backgroundOptionsHtml}</div>
          <div class="color-code-row">
            <label class="color-hex-label" for="customBackgroundHex">${tr("theme_color_code", lang)}</label>
            <span class="color-hex-line">
              <input class="ios-input color-hex-input" id="customBackgroundHex" type="text" dir="ltr" inputmode="text" spellcheck="false" autocomplete="off" maxlength="19" value="${customBackground || currentBackground}" aria-label="${tr("theme_color_code", lang)}" />
              <input class="color-input color-input-round" type="color" id="customBackgroundColor" value="${customBackground || currentBackground}" aria-label="${tr("theme_background_custom", lang)}" />
            </span>
            <button type="button" class="btn-ghost btn-compact" id="btnResetBackground" ${backgroundId === "auto" && !customBackground ? "disabled" : ""}>${tr("theme_background_reset", lang)}</button>
          </div>
        </div>

        <div class="theme-preview" aria-label="${tr("theme_preview_title", lang)}">
          <strong>${tr("theme_preview_title", lang)}</strong>
          <small>${tr("theme_preview_muted", lang)}</small>
          <div class="theme-preview-actions"><span class="btn-primary">${tr("theme_preview_primary", lang)}</span><span class="btn-secondary">${tr("theme_preview_secondary", lang)}</span></div>
        </div>
        <button type="button" class="btn-ghost theme-reset-btn" id="btnResetAppearance">${tr("theme_reset_appearance", lang)}</button>
      </section>

      <section class="ios-card settings-card" aria-label="${tr("settings_group_typography", lang)}">
        <div class="section-label">${tr("settings_group_typography", lang)}</div>
        <div class="option-list" role="radiogroup" aria-label="${tr("font_selector_title", lang)}">
          ${[["vazir_nazanin", "font_vazir_nazanin"], ["b_nazanin", "font_b_nazanin"], ["vazir", "font_vazir"]]
            .map(([id, key]) => `<button type="button" class="option-row ${currentFont === id ? "active" : ""}" data-font-choice="${id}" role="radio" aria-checked="${currentFont === id}"><span>${tr(key, lang)}</span><span class="option-check" aria-hidden="true">✓</span></button>`)
            .join("")}
        </div>
      </section>

      <section class="ios-card settings-card" aria-label="${tr("dash_customize_title", lang)}">
        <div class="section-label">${tr("dash_customize_title", lang)}</div>
        <button type="button" class="btn-secondary" id="btnCustomizeDash">${tr("dash_customize_btn", lang)}</button>
      </section>

      ${motivationSettingsSectionHtml(lang)}

      <section class="ios-card settings-card" aria-label="${tr("settings_group_behavior", lang)}">
        <div class="section-label">${tr("settings_group_behavior", lang)}</div>
        <div class="setting-row">
          <span class="setting-icon" aria-hidden="true">${window.AppIcons.svg("eye")}</span>
          <span class="setting-info"><strong>${tr("mask_amounts", lang)}</strong><small>${tr("mask_amounts_sub", lang)}</small></span>
          <button type="button" class="switch ${masked ? "on" : ""}" id="switchMask" role="switch" aria-checked="${masked}" aria-label="${tr("mask_amounts", lang)}"></button>
        </div>
        <div class="setting-block">
          <div class="setting-block-head"><strong>${tr("draft_section_title", lang)}</strong><small>${tr("draft_ttl_label", lang)}</small></div>
          <select class="ios-select" id="draftTtlSelect" aria-label="${tr("draft_ttl_label", lang)}">
            ${DRAFT_TTL_OPTIONS.map((minutes) => `<option value="${minutes}" ${minutes === draftTtl ? "selected" : ""}>${minutes === 0 ? tr("draft_ttl_off", lang) : `${formatNumber(minutes, lang)} ${tr("draft_minute_unit", lang)}`}</option>`).join("")}
          </select>
          <p class="color-studio-hint">${tr("draft_ttl_sub", lang)}</p>
        </div>
      </section>

      <section class="ios-card settings-card" aria-label="${tr("security_title", lang)}">
        <div class="section-label">${tr("security_title", lang)}</div>
        <p class="card-desc">${tr("security_desc", lang)}</p>
        ${moreRowHtml("security", "security", tr("page_security_title", lang), tr("page_security_sub", lang), lang)}
      </section>

      <section class="ios-card settings-card" aria-label="${tr("settings_group_about", lang)}">
        <div class="section-label">${tr("settings_group_about", lang)}</div>
        <div class="setting-row build-row">
          <span class="setting-icon" aria-hidden="true">${window.AppIcons.svg("shield")}</span>
          <span class="setting-info">
            <strong id="appBuildLabel">${tr("build_version_label", lang)}: ${APP_BUILD.label}</strong>
            <small>${tr("build_released", lang)} ${APP_BUILD.date}</small>
          </span>
          <button type="button" class="btn-ghost btn-compact" id="btnCheckUpdate">${tr("update_check_btn", lang)}</button>
        </div>
        <details class="patch-notes-card"><summary>${lang === "fa" ? "یادداشت‌های انتشار" : "Patch notes"}</summary><div class="patch-version"><strong>v1.44</strong><ul><li>${lang === "fa" ? "دریافت نرخ ارز، جابه‌جایی تراکنش‌ها و نمادهای رابط کاربری بهبود یافت." : "Fixed live rates and transaction reordering, and refreshed the interface icons."}</li></ul></div><div class="patch-version"><strong>v1.43</strong><ul><li>${lang === "fa" ? "نمای دسکتاپ، پیمایش و تقویم تراکنش‌ها بهبود یافته است." : "Added a desktop workspace and redesigned the transaction calendar."}</li></ul></div><div class="patch-version"><strong>v1.42</strong><ul><li>${lang === "fa" ? "ناوبری و کار با صفحه‌کلید در فرم‌ها بهبود یافته است." : "Improved navigation and keyboard access in forms."}</li></ul></div><div class="patch-version"><strong>v1.41</strong><ul><li>${lang === "fa" ? "«دکمه پیش‌نمایش آیفون حذف شد؛ دسکتاپ حالا با عرض خوانا و نوار ناوبری جمع‌وجور نمایش داده می‌شود و گوشی همچنان چیدمان مخصوص خودش را دارد.»" : "Removed the phone-preview switch; desktop now uses a comfortable content width and compact navigation while phones keep their dedicated layout."}</li></ul></div><div class="patch-version"><strong>v1.40</strong><ul><li>${lang === "fa" ? "«نمای دسکتاپ حالا به‌طور خودکار از عرض کامل صفحه استفاده می‌کند؛ پیش‌نمایش قاب آیفون فقط با دکمه بالای صفحه فعال می‌شود.»" : "Desktop now uses a responsive full-width layout by default; the iPhone frame is available as an optional preview from the toolbar."}</li></ul></div><div class="patch-version"><strong>v1.39</strong><ul><li>${lang === "fa" ? "«رنگ‌های انتخاب پروفایل حالا در برگه ساخت هم دیده می‌شوند؛ برای هر پروفایل می‌توان ایموجی انتخاب یا وارد کرد و نمادهای دسته‌بندی و بخش‌های برنامه هم ایموجی شدند.»" : "Profile colours are visible in the create sheet; every profile can have its own emoji, and category plus navigation icons now use emoji with custom emoji input supported."}</li></ul></div><div class="patch-version"><strong>v1.38</strong><ul><li>${lang === "fa" ? "«پروفایل: بالای صفحه «بیشتر» یک کادر پروفایل آمد؛ با زدنش فهرست پروفایل‌ها باز می‌شود و آخر فهرست دکمه «پروفایل تازه» است. هر پروفایل دفتر جداگانه خودش را دارد: تراکنش‌ها، اهداف، دسته‌بندی‌ها، حساب‌ها، ارز و تنظیماتش مستقل است، پس کار و دانشگاه و شخصی با هم قاطی نمی‌شوند.»" : "Profiles: a profile box now sits at the top of More \u2014 tapping it opens the list of profiles, with New profile at the end. Each profile keeps its own books: transactions, goals, categories, accounts, currency and settings are separate, so work, college and personal never mix."}</li><li>${lang === "fa" ? "«هر پروفایل صفحه تنظیمات خودش را دارد: نام، رنگ (که پالت همان پروفایل هم می‌شود)، حالت نمایش، بودجه ماهانه و ارز پیش‌فرض — به‌علاوه ساختن نسخه و حذف. قفل برنامه و شناسه دستگاه بین پروفایل‌ها مشترک می‌مانند تا عوض‌کردن پروفایل هیچ‌وقت قفل را تغییر ندهد.»" : "Every profile has its own settings page: name, colour (which also becomes that profile\u2019s palette), theme, monthly budget and default currency \u2014 plus copy and delete. The app lock and the device identity stay shared, so switching profile can never change who can open the app."}</li></ul></div><div class="patch-version"><strong>v1.37</strong><ul><li>${lang === "fa" ? "«ارسال بازخورد دیگر به‌خاطر عقب‌بودن جدول‌های سرور شکست نمی‌خورد: پیام حتی وقتی سرور به یک مهاجرت نیاز دارد ذخیره می‌شود. اگر واقعاً ارسال ممکن نباشد، به‌جای «دوباره تلاش کن» می‌گوید سرور باید به‌روزرسانی شود.»" : "Sending feedback no longer fails because the server\u2019s tables are behind: the message is stored even when the deployment still needs a migration, and if sending truly cannot work the app says the server needs updating instead of telling you to retry."}</li></ul></div><div class="patch-version"><strong>v1.36</strong><ul><li>${lang === "fa" ? "«دکمه «ورود مدیر» از صفحه بازخورد برداشته شد؛ ورود فقط با همان پنج ضربه روی عنوان صفحه است، پس هیچ دکمه‌ای نگاه کنجکاو را به پنل مدیریت نمی‌برد.»" : "The Admin sign-in button is gone from the Feedback page \u2014 signing in is the five taps on the page title again, so nothing on the page points a curious eye at the admin panel."}</li><li>${lang === "fa" ? "«امکان تازه‌ای برای تلگرام: اسکریپت وب‌هوک حالا می‌تواند بدون هیچ رمزی وضعیت را بررسی کند (--check) و فقط منوی فرمان‌ها را دوباره ثبت کند (--commands)؛ فهرست فرمان‌ها برای گفت‌وگوی خصوصی هم به فارسی ثبت می‌شود.»" : "New Telegram controls: the webhook script can now report what Telegram actually has without any secret (--check) and re-register just the command menu (--commands), and the menu is registered in Persian for the private chat."}</li></ul></div><div class="patch-version"><strong>v1.35</strong><ul><li>${lang === "fa" ? "«ورود مدیر در صفحه بازخورد حالا حتی وقتی جدول‌های سرور به‌روز نشده‌اند کار می‌کند: رمز مدیریت همان چیزی است که ورود را باز می‌کند و کم‌بودن جدول‌ها فقط فهرست پیام‌ها را خالی می‌گذارد، نه ورود را.»" : "Admin sign-in works even when the server\u2019s tables are behind: the page password alone opens the panel, and a missing table only leaves the inbox empty instead of refusing the password."}</li><li>${lang === "fa" ? "«یک دکمه «ورود مدیر» زیر پیام حفظ حریم خصوصی آمد؛ پنج ضربه روی عنوان صفحه هم مثل قبل کار می‌کند. نشست ۱۲ ساعته بعد از بستن و باز کردن برنامه هم می‌ماند.»" : "An Admin sign-in button now sits under the privacy note (five taps on the page title still work), and the 12-hour session survives closing and reopening the app."}</li><li>${lang === "fa" ? "«مدیریت بازخورد در تلگرام کامل شد: پاسخ با ریپلای روی هر خطی که شماره پیام را دارد، و فرمان‌های /list و /show و /delete و /stats کنار /pending و /reply — و منوی فرمان‌ها هم در خود تلگرام ثبت می‌شود.»" : "Feedback management in Telegram is complete: reply to any line that carries a ticket id, plus /list, /show, /delete and /stats next to /pending and /reply \u2014 and the command menu is registered with the bot."}</li></ul></div><div class="patch-version"><strong>v1.34</strong><ul><li>${lang === "fa" ? "«کارت‌های بانکی دیگر یک ردیف متنی با دکمه «بیشتر» نیستند: هر کارت به شکل واقعی خودش کشیده می‌شود — نشان بانک، تراشه، شماره کارت در چهار گروه چهارتایی، موجودی، نام صاحب کارت و برچسب **/۰۰.»" : "Bank cards are no longer a text row with a More button: each card is drawn as the plastic itself \u2014 the bank mark, the chip, the number in four groups of four, the balance, the holder name and the **/00 label."}</li><li>${lang === "fa" ? "«هر بانک ظاهر خودش را دارد و لوگو از روی نام بانکی که انتخاب می‌کنی می‌آید: کارآفرین، ملی و بلو. بانک دیگری هم باشد کارت با ظاهر خنثی و حرف اول نامش ساخته می‌شود، و بانک تازه فقط یک ورودی در فهرست است.»" : "Each bank gets its own artwork, and the logo follows the bank you pick: Karafarin, Melli and Blu. Any other bank still gets a neutral card with its first letter, and adding a bank is a single catalogue entry."}</li><li>${lang === "fa" ? "«دکمه اشتراک‌گذاری یک پنجره باز می‌کند که فیلدهای همان کارت را نشان می‌دهد؛ هر کدام را که لازم داری تیک بزن و کپی کن — یا برای کپی سریع، روی خود مقدار بزن. شماره و شبا بدون فاصله کپی می‌شوند.»" : "Share opens a window listing that card\u2019s fields: tick the ones you need and copy them, or tap a value to copy just that one. Numbers and the Sheba are copied without spaces."}</li><li>${lang === "fa" ? "«با ستاره، یک کارت «کارت اصلی» می‌شود: بالای فهرست می‌آید و ستاره‌اش روشن می‌ماند؛ زدن دوباره ستاره آن را برمی‌دارد.»" : "Starring a card makes it your main card: it moves to the top of the list and its star stays lit; tap the star again to clear it."}</li></ul></div><div class="patch-version"><strong>v1.33</strong><ul><li>${lang === "fa" ? "«هر ردیف تراکنش حالا سه خط است: نماد و عنوان کامل در خط اول، مبلغ و دسته‌بندی در خط دوم، و تاریخ با دکمه‌های ویرایش و حذف در خط سوم. پیش‌تر عنوان با مبلغ و دو دکمه در یک خط شریک بود و روی گوشی فقط چند حرف از آن دیده می‌شد.»" : "Every transaction row is now three lines: icon and the full title on the first, amount and category on the second, and the date with the edit/delete buttons on the third. Before, the title shared one line with the amount and the two buttons, so only a few characters survived on a phone."}</li><li>${lang === "fa" ? "«در صفحه اصلی، دو دکمه ثبت سریع مستقیم زیر کارت موجودی می‌آیند و کارت انگیزه پایین‌تر می‌نشیند. هر بخش تازه‌ی خانه (دکمه‌های ثبت سریع، پیامک، مرور هفته و کارت انگیزه) هم به «سفارشی‌سازی خانه» اضافه شد.»" : "On Home the two quick-entry buttons now sit directly under the balance card, and the motivation card follows them. Every new Home block (quick buttons, SMS import, weekly review and the motivation card) is also in Customize Home."}</li><li>${lang === "fa" ? "«در تنظیمات ← شخصی‌سازی یک دکمه «بازنشانی انگیزه» هست که کل این ویژگی را خاموش می‌کند: پاسخ‌ها و یادآوری‌ها پاک و کارت خانه برداشته می‌شود، اما تراکنش‌ها و بقیه تنظیمات دست‌نخورده می‌مانند.»" : "Settings \u2192 Personalization now has a Reset motivation button that turns the whole feature off: the answers and reminders are cleared and the Home card disappears, while transactions and every other setting stay."}</li><li>${lang === "fa" ? "«کاشی‌های پس‌زمینه دیگر شبیه هم نیستند: هر کاشی یک صفحه کوچک را نشان می‌دهد (رنگ صفحه، سطح کارت رویش و نوار رنگ اصلی) و کد رنگ خودش را هم می‌نویسد.»" : "Background tiles no longer look alike: each one previews a small page (its page colour, the card surface on it and the accent bar) and prints its own colour code."}</li><li>${lang === "fa" ? "«دکمه بازگشت همه صفحه‌ها بررسی و درست شد؛ صفحه بازخورد دکمه بازگشتش کار نمی‌کرد و حالا حتی بعد از فرستادن پیام هم کار می‌کند.»" : "The back button on every page was checked and fixed; the Feedback page one did nothing, and now it works even after sending a message."}</li></ul></div><div class="patch-version"><strong>v1.32</strong><ul><li>${lang === "fa" ? "«تنظیمات ← شخصی‌سازی» حالا چهار پرسش کوتاه می‌پرسد: چه چیزی به تو انگیزه می‌دهد، پیشرفت را چطور ببینی، هر چند وقت یادآوری بگیری و چه چیزی پای کار نگهت می‌دارد. هر پرسش یک پاسخ دارد و یک گزینه خاکستری «به‌زودی» هم کنارش هست. آخرش خلاصه همه انتخاب‌ها را می‌بینی؛ هر مورد را جدا می‌توانی عوض کنی و با «نهایی کردن» ذخیره شود." : "Settings → Personalization now asks four short questions: what motivates you, how progress should look, how often to nudge you, and what keeps you on track. One answer per question, each with a greyed \u201ccoming soon\u201d option. It ends on a summary of every answer; any row can be changed on its own, and Finish saves it."}</li><li>${lang === "fa" ? "انتخاب‌های تو واقعاً برنامه را عوض می‌کنند: داشبورد یک کارت انگیزه با همان سبک نشان می‌دهد (مسیر نشانه‌ها، ثبت سریع، امتیاز روزهای فعال یا نشان‌ها) و یادآوری‌ها با همان لحن و همان فاصله‌ای می‌آیند که انتخاب کردی. اگر مرورگر اجازه پیام سیستمی ندهد، یادآوری به‌جای گم‌شدن، داخل برنامه به‌صورت نواری نشان داده می‌شود." : "The answers actually change the app: the dashboard shows a motivation card in that style (milestone rail, quick add, active-days score or badges), and reminders arrive in the tone and at the interval you chose. If the browser refuses system notifications, the reminder appears in the app as a banner instead of being dropped."}</li></ul></div><div class="patch-version"><strong>v1.31</strong><ul><li>${lang === "fa" ? "کیبورد دیگر چیزی را قایم نمی‌کند: وقتی تایپ می‌کنی، صفحه روی ناحیه‌ای که کیبورد باقی می‌گذارد تنظیم می‌شود، کادری که در آن می‌نویسی به وسط می‌آید و دکمه‌های ثبت/انصراف و انتهای صفحه بیرون از کیبورد می‌مانند (پیش‌تر تیتر فرم زیر کیبورد می‌رفت و ته صفحه هم دیگر اسکرول نمی‌شد)." : "The keyboard no longer hides anything: while typing, the page fits the area the keyboard leaves, the field you are in is scrolled into the middle of it, and Save/Cancel plus the end of the page stay above the keyboard (before, the form's fields sat underneath it and the bottom of the page could not be reached)."}</li><li>${lang === "fa" ? "نماد و رنگ در ساخت مورد تازه دیگر محدود به چند گزینه نیست: هر ایموجی را می‌توانی در کادر نماد بنویسی و رنگ دلخواهت را از چرخ رنگ یا با کد رنگ (#27765B) بگذاری." : "Icon and colour are no longer limited to a few presets: type any emoji in the icon box and pick any colour from the wheel or by hex code (#27765B)."}</li><li>${lang === "fa" ? 'هر پیام و هشدار حالا دکمه بستن (×) دارد: نوار پیام پایین صفحه و خطاهای داخل فرم با یک ضربه کنار می\u200cروند و روی محتوایی که می\u200cخواهی بخوانی نمی\u200cمانند.' : 'Every message and warning now has a close (×): the toast at the bottom and the inline form errors go away with one tap instead of sitting over the thing you are trying to read.'}</li></ul></div><div class="patch-version"><strong>v1.30</strong><ul><li>${lang === "fa" ? "مبدل ارز حالا دوطرفه است: یک ارز در برابر ارز دیگر (دلار به تومان، ین به یورو، هر جفت دیگری) با دو کادر مبلغ و انتخاب ارز، دکمه «جابه‌جایی ارزها» که مبلغ را هم با خودش می‌برد، و زیرش همان مبلغ در همه ارزهای دیگر که با یک ضربه مقصد می‌شود؛ تومان هم یک ارز معمولی در فهرست است." : "The converter is now two-way: any currency against any other (dollar to Toman, yen to euro, any pair), with an amount box and a picker on each side, a Swap button that carries the amount with it, and the same amount in every other currency underneath - tap a row to make it the target. Toman is just another currency in the list."}</li></ul></div><div class="patch-version"><strong>v1.29</strong><ul><li>${lang === "fa" ? "در صفحه بازخورد، رمز مدیر از کد ماشین جدا شد: رمزی که در برنامه وارد می‌کنی فقط یک نشست ۱۲ ساعته می‌سازد و کد ماشین دیگر در هیچ مرورگری وارد نمی‌شود. هر دستگاه هم هویت خودش را دارد؛ مثل یک حساب، سرور می‌داند پیام از کدام دستگاه است و همان دستگاه می‌تواند همه پیام‌هایش را ببیند — بدون ثبت‌نام. به پیام‌های بازخورد می‌توانی مستقیم در تلگرام جواب بدهی: روی همان پیام اعلان Reply کن یا بنویس «/reply FB-XXXXXX متن» و «/pending» فهرست منتظرها را می‌آورد. دیگر تیک «فرستادن نسخه و زبان» نیست؛ نسخه و زبان همیشه با پیام می‌روند. داده‌های موجود روی دستگاه دست‌نخورده می‌مانند." : "The admin password is now separate from the machine code: what you type in the app only buys a 12-hour session, and the machine code never enters a browser. Each device also carries its own identity, so - like an account, but without signing up - the server knows which device sent a message and that device can read all of its own messages. You can answer tickets straight from Telegram: reply to the notification, or send “/reply FB-XXXXXX your answer”; “/pending” lists what is waiting. The “send version and language” switch is gone - they always travel with the message. Existing data on the device is untouched."}</li></ul></div><div class="patch-version"><strong>v1.28</strong><ul><li>${lang === "fa" ? "در صفحه بازخورد، اگر کد مدیر را روی دستگاهت وارد کرده باشی یک دکمه «مدیریت» می‌بینی: همه پیام‌های رسیده، فیلتر در انتظار/پاسخ داده و پاسخ دادن همان‌جا، بدون باز کردن سایت جدا." : "The Feedback page now grows a Manage button on a device that holds the admin token: every ticket, pending/answered filters and replying right there, no separate site."}</li><li>${lang === "fa" ? "کسی که کد مدیر را ندارد نه دکمه‌ای می‌بیند و نه درخواستی می‌فرستد؛ خودِ کد از پنج ضربه پشت‌سرهم روی عنوان صفحه باز می‌شود و فقط در حافظه رمزنگاری‌شده همین دستگاه می‌ماند." : "Anyone without the token sees no button and triggers no request: the sign-in opens from five taps on the page title, and the token is kept only in this device\u2019s encrypted store."}</li></ul></div><div class="patch-version"><strong>v1.27</strong><ul><li>${lang === "fa" ? "صفحه «بازخورد» به انتهای «بیشتر» اضافه شد: ایده، انتقاد یا مشکل را می‌نویسی و می‌فرستی؛ پاسخ من زیر همان پیام، در همان صفحه می‌آید و برچسب «پاسخ داده شد» می‌خورد." : "A Feedback page now sits at the end of More: write an idea, a critic or a problem and send it; my reply appears under that same message on that page, marked as answered."}</li><li>${lang === "fa" ? "داده‌های مالی همچنان روی دستگاه می‌مانند: فقط همان متنی که می‌نویسی فرستاده می‌شود (به‌همراه نسخه و زبان برنامه، اگر تیکش را برداری نه) و هر پیام فقط از همین دستگاه خوانده می‌شود." : "Your ledger still never leaves the device: only the text you type is sent (plus the app version and language unless you untick that), and each message can only be read from the device that sent it."}</li><li>${lang === "fa" ? "هر پیام شماره خودش را دارد (مثل FB-7K3QX9) و با «حذف» از سرور هم پاک می‌شود." : "Every message gets its own number (like FB-7K3QX9) and Delete removes it from the server as well."}</li></ul></div><div class="patch-version"><strong>v1.26</strong><ul><li>${lang === "fa" ? "هر کادر متنی یک دکمه کوچک × دارد که همان کادر را پاک می‌کند؛ جای دکمه با راست‌به‌چپ یا چپ‌به‌راست بودن هر کادر تعیین می‌شود (در فارسی سمت چپ، در انگلیسی سمت راست) و برای مقادیری که همیشه انگلیسی‌اند مثل شماره کارت، شبا و کد رنگ هم سمت راست می‌نشیند." : "Every text box has a small × button that empties just that box. It follows each box\u2019s own direction (left in Persian, right in English) and sits on the right for values that are always LTR, such as the card number, Sheba and colour codes."}</li><li>${lang === "fa" ? "فرم اهداف و فرم افزودن مبلغ به هدف حالا همان میان‌بُرهای فرم تراکنش را دارند: + هزار، + میلیون، +100k، +500k، +1M و ضریب‌های × ۱٬۰۰۰ و × ۱٬۰۰۰٬۰۰۰؛ همه فرم‌ها از یک قطعه مشترک ساخته می‌شوند تا دیگر از هم عقب نمانند." : "The goal form and the add-to-goal form now use the transaction form\u2019s shortcuts: +1,000, +1M, +100k, +500k, +1M and the × 1,000 / × 1,000,000 multipliers. All three forms share one component, so they cannot drift apart again."}</li><li>${lang === "fa" ? "برنامه خودش را بروز می‌کند: با بازگشت به برنامه و هرچند دقیقه یک‌بار نسخه تازه بررسی می‌شود و بعد از گرفتن آن، برنامه یک‌بار خودش را دوباره باز می‌کند؛ از تنظیمات ← درباره برنامه هم دکمه «بررسی بروزرسانی» و نسخه در حال اجرا را می‌بینی." : "The app updates itself: it checks for a new build when you come back to it and every few minutes, and reopens once with the new version. Settings → About shows the running version and a \u201cCheck for updates\u201d button."}</li></ul></div><div class="patch-version"><strong>v1.25</strong><ul><li>${lang === "fa" ? "برچسبی که در فرم تراکنش تایپ می‌کنی همان لحظه به‌صورت چیپ نشان داده و هایلایت می‌شود (با خط‌چین، چون هنوز ذخیره نشده)؛ با ثبت تراکنش به فهرست برچسب‌ها می‌رود." : "A label typed in the transaction form now appears as a highlighted chip right away (dashed, because it is not saved yet), and joins the saved labels when the transaction is created."}</li><li>${lang === "fa" ? "پیام «پیش‌نویس بازیابی شد» فقط یک‌بار هنگام باز شدن فرم با پیش‌نویس می‌آید؛ با اولین لمس هر فیلد یا تغییر نوع تراکنش محو می‌شود و تا باز شدن بعدی برنمی‌گردد." : "The \u201cdraft restored\u201d notice appears once when the sheet opens with a draft, fades as soon as you touch a field or switch the transaction type, and stays away until the next open."}</li><li>${lang === "fa" ? "صفحه پشتیبان‌گیری دو تب شد: «انتقال داده» (خروجی و ورودی JSON/CSV) و «نگهداری» (بروزرسانی داده‌ها، بازنشانی و پاک‌سازی) تا اسکرول بلندش کوتاه شود." : "The Backup page now has two tabs \u2014 Transfer (JSON/CSV export and import) and Maintenance (refresh, reset, erase) \u2014 so its long scroll is gone."}</li></ul></div><div class="patch-version"><strong>v1.24</strong><ul><li>${lang === "fa" ? "فیلدها دیگر خودشان صفحه را جابه‌جا نمی‌کنند؛ با زدن روی هر کادر فقط همان کادر فعال می‌شود و دکمه‌های ثبت و انصراف همان‌جای همیشگی پایین می‌مانند." : "Focusing a field no longer moves the page: the field just takes the focus, and Save/Cancel stay pinned at the bottom."}</li><li>${lang === "fa" ? "زیر فیلد برچسب یک راهنمای کوتاه آمد: «برچسب‌ها را با ویرگول جدا کن»." : "A short line under the labels field: \u201cSeparate labels with commas\u201d."}</li><li>${lang === "fa" ? "متن‌های راهنمای برنامه کوتاه شدند؛ همه در یک جمله." : "In-app hints and descriptions are now one short sentence each."}</li><li>${lang === "fa" ? "در مرور هفته، عددهای نمودار دایره‌ای از داخل دایره بیرون آمدند و زیرش نشستند." : "In the weekly review the ring chart's numbers moved out of the circle and sit below it."}</li><li>${lang === "fa" ? "دو نمودار تازه به مرور هفته اضافه شد: میله‌ای روزانه (بالای خط مثبت، پایین منفی) و میله‌ای دسته‌های هزینه." : "The weekly review gained two charts: a daily bar chart (up above the line, down below) and category bars."}</li></ul></div><div class="patch-version"><strong>v1.23</strong><ul><li>${lang === "fa" ? "عنوان و مبلغ تراکنش دوباره اجباری شدند: اگر یکی‌شان خالی باشد تراکنش ثبت نمی‌شود، همان فیلد قرمز می‌شود و نشانگر داخلش می‌رود. مبلغ هم بالاتر از عنوان و بالای برچسب‌ها نشسته است." : "Title and amount are required again: with either one empty the transaction is not saved, the field is marked and the cursor lands in it. The amount field now also sits above the title, above the labels field."}</li><li>${lang === "fa" ? "برچسب تازه فقط وقتی ساخته می‌شود که تراکنشش ثبت شود؛ تایپ کردن در فیلد برچسب (یا بستن فرم) دیگر خودبه‌خود برچسب جدید نمی‌سازد." : "A new label is only created once its transaction is saved: typing in the label field (or closing the sheet) no longer registers labels on its own."}</li><li>${lang === "fa" ? "فهرست تراکنش‌ها دقیق‌تر مرتب می‌شود: روز هر تراکنش از تاریخ خودش خوانده می‌شود (با پشتیبان تاریخ شمسی برای رکوردهای قدیمی) و تاریخ‌هایی که روز‌اول یا با نقطه نوشته می‌شوند دیگر به‌جای امروز خوانده نمی‌شوند." : "The transaction list is ordered more reliably: each row's day comes from its own date (with a Jalali fallback for older records), and day-first or dotted dates are now read instead of silently becoming today."}</li><li>${lang === "fa" ? "وقتی داخل یک فیلد تایپ می‌کنی، صفحه خودش را جابه‌جا می‌کند تا فیلد وسط بخش دیده‌شده بالای کیبورد بیفتد و همان لحظه چیزی را که می‌نویسی ببینی." : "While you type, the page scrolls so the focused field sits in the middle of the area left above the keyboard, so what you type stays visible."}</li><li>${lang === "fa" ? "رمز عبور برنامه حداکثر ۶ رقم است: هم در فیلد و هم در ذخیره‌سازی محدود شده و پیام خطا هم ۴ تا ۶ رقم را می‌گوید." : "The app passcode is at most six digits now, enforced in the field and on save, and the error message asks for 4 to 6 digits."}</li></ul></div><div class="patch-version"><strong>v1.22</strong><ul><li>${lang === "fa" ? "دکمه دوم پنجره پیامک («ثبت و ویرایش جزئیات») تراکنش را فقط با همان چیزهایی که پیامک دارد می‌سازد و بلافاصله فرم ویرایش همان تراکنش را باز می‌کند؛ نشانگر داخل فیلد عنوان است تا بقیه را خودت پر کنی. با دکمه اول («تحلیل و ثبت تراکنش») مثل قبل همه‌چیز با مقدارهای پیش‌فرض ثبت می‌شود." : "The SMS sheet's second button (\u201cSave & edit details\u201d) creates the transaction with only what the message carries, then opens that transaction's edit form straight away with the cursor in the title field so the rest can be typed in. The first button (\u201cParse and save transaction\u201d) still saves with the usual defaults."}</li></ul></div><div class="patch-version"><strong>v1.21</strong><ul><li>${lang === "fa" ? "نام صفحه‌ها روشن‌تر شد: صفحه پشتیبان‌گیری حالا «پشتیبان‌گیری» نام دارد و «مدیریت داده» عنوان صفحه دسته‌بندی‌ها، برچسب‌ها و حساب‌ها شد." : "Clearer page names: the backup page is now called \u201cBackup\u201d, and \u201cData Management\u201d became the title of the categories, labels and accounts page."}</li><li>${lang === "fa" ? "در صفحه پشتیبان‌گیری، خروجی و ورودی فایل (JSON و CSV) داخل یک کارت جداگانه قرار گرفت؛ بروزرسانی داده‌ها و پاک‌سازی هم کارت‌های خودشان را دارند." : "On the backup page, file export and import (JSON and CSV) now sit in their own card, while \u201crefresh data\u201d and the reset actions keep cards of their own."}</li><li>${lang === "fa" ? "برچسب‌هایی که در فرم تراکنش انتخاب می‌شوند هایلایت می‌مانند؛ با زدن دوباره همان برچسب از تراکنش حذف می‌شود." : "Labels selected in the transaction form stay highlighted, and tapping a highlighted label again takes it off the transaction."}</li><li>${lang === "fa" ? "پیام «پیش‌نویس قبلی بازیابی شد» دیگر وسط پر کردن فرم ظاهر نمی‌شود؛ پیش‌نویس فقط وقتی ذخیره می‌شود که فرم را ببندی و پیام هم فقط هنگام باز شدن دوباره فرم نمایش داده می‌شود." : "The \u201cprevious draft restored\u201d notice no longer pops up while you are filling the form: the draft is stored when you close the sheet, and the notice appears only when you open it again."}</li></ul></div><div class="patch-version"><strong>v1.20</strong><ul><li>${lang === "fa" ? "از صفحه اصلی، دکمه «مرور هفته» یک صفحه کامل باز می‌کند: همه تراکنش‌های همان هفته گروه‌بندی‌شده، پولی که به اهداف رفته، نمودار درآمد و هزینه روزبه‌روز، حلقه دسته‌بندی هزینه‌ها و منبع درآمد. با «هفته قبل» می‌توانی هفته‌های گذشته را هم مرور کنی." : "A \u201cWeekly review\u201d button on Home opens a full page: every transaction of that week grouped by day, the money moved into goals, a day-by-day income vs. expense chart, and rings for spending categories and income sources. \u201cPrevious week\u201d walks back through older weeks."}</li><li>${lang === "fa" ? "انتهای صفحه یک مرور قدم‌به‌قدم (با همان ظاهر راهنمای اولیه) دارد و بعدش پیشنهادهایی برای هفته بعد؛ این پیشنهادها فقط از روی همین اعداد ساخته می‌شوند (بدون هوش مصنوعی): سقف هزینه، محدود کردن بزرگ‌ترین دسته، واریز به اهداف و صرفه‌جویی روی تراکنش‌های خرد." : "The page ends with a step-by-step review in the same style as the first-run walkthrough, then a plan for next week. The plan is pure arithmetic, no AI: a spending cap, a cap on your biggest category, a goal deposit and savings on micro transactions."}</li><li>${lang === "fa" ? "بخش «نگاهی به هفته قبل» دو هفته را مقایسه می‌کند و با یک برچسب ارزیابی (خوب / قابل قبول / نیازمند توجه) می‌گوید خرجت بهتر شده یا نه." : "A \u201cA look at last week\u201d card compares the two weeks and gives a verdict badge (good / fair / needs attention) on whether your spending improved."}</li></ul></div><div class="patch-version"><strong>v1.19</strong><ul><li>${lang === "fa" ? "در فرم تراکنش، اگر عنوان خالی بماند «بی نام» و اگر مبلغ خالی بماند «۰» ثبت می‌شود؛ دیگر پیام خطا جلوی ذخیره را نمی‌گیرد." : "Leaving the title blank now saves the transaction as \u201cUntitled\u201d, and leaving the amount blank saves 0 \u2014 the form no longer blocks the save with an error."}</li><li>${lang === "fa" ? "تشخیص تکراری: اگر تراکنشی با همان عنوان و همان مبلغ قبلاً ثبت شده باشد، پیش از ذخیره یک هشدار نشان داده می‌شود و فقط با تأیید «باز هم ثبت کن» تراکنش دوم ساخته می‌شود. عنوان‌ها با اغماض (فاصله، ا/آ، ی/ي، ک/ك و رقم فارسی) مقایسه می‌شوند." : "Duplicate detection: if a transaction with the same title and the same amount already exists, a warning appears before saving and the second one is only created after \u201cSave anyway\u201d. Titles are compared leniently (spacing, ا/آ, ی/ي, ک/ك and Persian digits)."}</li></ul></div><div class="patch-version"><strong>v1.18</strong><ul><li>${lang === "fa" ? "در پنجره ثبت از پیامک یک دکمه دوم اضافه شد: «ثبت و ویرایش جزئیات». با آن فقط همان چیزی که پیامک دارد (نوع، مبلغ، حساب و تاریخ) ثبت می‌شود و فرم ویرایش همان تراکنش باز می‌شود تا عنوان و بقیه را خودت پر کنی." : "The SMS sheet has a second button, \u201cSave & edit details\u201d: it stores only what the message actually contains (type, amount, account, date) and opens that transaction\u2019s edit form so you can fill in the title and the rest."}</li><li>${lang === "fa" ? "در این مسیر هیچ فیلدی خودکار پر نمی‌شود: عنوان، دسته‌بندی، اولویت، طرف حساب، برچسب‌ها و یادداشت خالی می‌مانند و در فهرست دسته‌بندی/اولویت گزینه «— بدون دسته‌بندی —» و «— تعیین‌نشده —» انتخاب‌شده است؛ اگر همان‌طور ذخیره کنی، خالی می‌مانند." : "Nothing is auto-filled on that path: title, category, priority, merchant, tags and notes stay blank, and the dropdowns start on \u201c\u2014 No category \u2014\u201d / \u201c\u2014 Not set \u2014\u201d; saving them untouched keeps them empty."}</li><li>${lang === "fa" ? "تراکنش‌های بدون دسته‌بندی یا اولویت در گزارش‌ها و نمودار زیر «بدون دسته‌بندی» و «تعیین‌نشده» شمرده می‌شوند، نه زیر یک دسته‌بندی حدسی." : "Transactions without a category or priority are grouped under \u201cUncategorized\u201d and \u201cNot set\u201d in reports and the chart instead of being counted under a guessed category."}</li></ul></div><div class="patch-version"><strong>v1.17</strong><ul><li>${lang === "fa" ? "ثبت از پیامک حالا چند قالب بانکی را می‌شناسد: «بلو» (نام حساب در جمله و تاریخ کامل شمسی)، پیامک‌های فقط-شماره-حساب (حساب/برداشت/مانده) و «بانک ملی ایران» (مبلغ با علامت منفی و تاریخ ماه‌روز با ساعت). الگوی قبلی هم به‌عنوان قالب عمومی می‌ماند." : "SMS import now understands several bank shapes: Bloom (holder name in the sentence, full Jalali date), account-number-only messages (account / withdrawal / balance) and Bank Melli (amount with a trailing minus, month+day date with the time). The old five-line shape stays as the generic template."}</li><li>${lang === "fa" ? "پنجره ثبت از پیامک بخش «قالب‌های پشتیبانی‌شده» را نشان می‌دهد و پیش‌نمایش قبل از ثبت، بانک، نام حساب، شماره حساب، مانده و تاریخ/ساعت را می‌نویسد تا مطمئن شوی قالب درست تشخیص داده شده." : "The import sheet lists the supported formats and its preview shows the bank, account name, account number, balance and date/time before saving, so you can see the right template was picked."}</li><li>${lang === "fa" ? "حساب تراکنش از روی شماره حساب، نام صاحب حساب یا نام بانک پیدا یا ساخته می‌شود و اطلاعاتی که کارت از قبل دارد (شماره کارت، شبا، موجودی) دست‌نخورده می‌ماند؛ در قالب‌هایی که نام بانک ندارند، نام بانک خالی می‌ماند." : "The account is matched by account number, holder name or bank name (or created), and details the card already has are kept; formats without a bank name leave the bank blank."}</li></ul></div><div class="patch-version"><strong>v1.16</strong><ul><li>${lang === "fa" ? "کارت نمودار دایره‌ای صفحه اصلی حالا باز می‌شود: با زدن آن صفحه «جزئیات دسته‌بندی‌ها» باز می‌شود که نمودار بزرگ، سهم هر دسته، مبلغ، تعداد تراکنش و میانگین همان دسته را نشان می‌دهد." : "The home donut chart now opens a Category breakdown page: a larger ring plus each category\u2019s share, amount, transaction count and average."}</li><li>${lang === "fa" ? "در آن صفحه بین «هزینه‌ها» و «درآمدها» جابه‌جا می‌شوی، جزئیات کلی (بازه تاریخ، میانگین ماهانه، فعال‌ترین حساب، بیشترین طرف حساب، بزرگ‌ترین تراکنش، پرتراکنش‌ترین دسته و تفکیک ضروری/غیرضروری) را می‌بینی و با دکمه هر دسته، فهرست تراکنش‌های همان دسته را باز می‌کنی." : "Switch between expenses and income there, see the general numbers (date range, monthly average, most active account, top merchant, largest transaction, busiest category, essential vs optional split), and jump from any category row to its filtered transaction list."}</li></ul></div><div class="patch-version"><strong>v1.15</strong><ul><li>${lang === "fa" ? "پیش‌فرض‌های تراکنش خرد حالا در صفحه «مدیریت داده‌ها» هم هستند: تب «پیش‌فرض‌های خرد» فهرست آن‌ها را نشان می‌دهد و با یک دکمه می‌سازی یا ویرایششان می‌کنی؛ فقط نام و مبلغ لازم است." : "Micro-transaction presets now live in Categories & Custom Data too: a \u201cMicro presets\u201d tab lists them, and one button creates or edits them (only a name and an amount are required)."}</li><li>${lang === "fa" ? "دکمه «مدیریت» کادر پیش‌فرض‌ها به «ویرایش» تبدیل شد: در این حالت با زدن هر پیش‌فرض، همان در فرم ویرایش باز می‌شود (نه اینکه مبلغ را پر کند) و می‌توانی مبلغ و فیلدهایش را عوض کنی یا حذفش کنی." : "The preset box\u2019s Manage button is now Edit: while it is on, tapping a preset opens it for editing instead of filling the form, so you can change or delete it."}</li><li>${lang === "fa" ? "برچسب‌ها دیگر تکراری ساخته نمی‌شوند: هنگام تایپ، املای نزدیک (آ/ا، ی/ي، ک/ك، نیم‌فاصله و فاصله) با برچسب‌های ذخیره‌شده مقایسه می‌شود و همان برچسب قبلی استفاده می‌شود؛ دکمه «افزودن برچسب» هم حذف شد." : "Tags no longer duplicate themselves: typed words are matched against saved labels ignoring آ/ا, ی/ي, ک/ك, ZWNJ and spacing, so the existing label is reused \u2014 and the manual \u201cadd tag\u201d button is gone."}</li></ul></div><div class="patch-version"><strong>v1.14</strong><ul><li>${lang === "fa" ? "پنجره ساخت مورد تازه حالا فیلدهای همان مدل را نشان می‌دهد: حساب علاوه بر نام، بانک، صاحب حساب، شماره کارت، شبا، شماره حساب و موجودی را هم می‌پرسد و ورودی‌ها را بررسی می‌کند." : "The create window now shows the fields of the model it creates: an account also asks for bank, holder, card number, Sheba, account number and balance, and validates them before saving."}</li><li>${lang === "fa" ? "در صفحه مدیریت داده‌ها به‌جای فرم همیشه‌باز، یک دکمه «مورد تازه» بالای فهرست موارد ساخته‌شده است و همان پنجره کامل را باز می‌کند؛ ویرایش هم از همان پنجره انجام می‌شود." : "The Categories & Custom Data page now keeps one \u201cNew item\u201d button above the list of saved items instead of a permanently open form, and edit re-opens the same full window."}</li><li>${lang === "fa" ? "بخش قفل، Face ID و کد بازیابی از پایین تنظیمات جدا شد و صفحه اختصاصی «تنظیمات ← امنیت» را دارد؛ همچنین «مدیریت داده‌ها» به گروه داده و تنظیمات صفحه «بیشتر» منتقل شد." : "The lock, Face ID and recovery code moved off the bottom of Settings onto their own Settings \u2192 Security page, and Categories & Custom Data now sits in the Data & settings group of More."}</li></ul></div><div class="patch-version"><strong>v1.13</strong><ul><li>${lang === "fa" ? "ویرایش یک تراکنش دیگر تاریخش را به امروز تغییر نمی‌دهد؛ تاریخ قبلی حفظ می‌شود." : "Editing a transaction no longer moves it to today \u2014 its own date is kept."}</li><li>${lang === "fa" ? "در فهرست دسته‌بندی و حساب، آخرین گزینه «افزودن جدید» است و پنجره‌ای برای ساختن همان‌جا باز می‌کند؛ فهرست خالی هم پیام «چیزی نیست» می‌دهد." : "The category and account lists end with an \u201cadd new\u201d row that opens a create window; empty lists say so instead of showing nothing."}</li><li>${lang === "fa" ? "برچسب‌هایی که در فرم می‌نویسی خودکار ذخیره می‌شوند و دفعه بعد به‌صورت چیپ می‌بینی؛ دکمه «افزودن برچسب» هم پنجره خودش را دارد." : "Tags typed in the form are saved automatically and show up as chips next time; the \u201cadd tag\u201d chip has its own window."}</li></ul></div><div class="patch-version"><strong>v1.12</strong><ul><li>${lang === "fa" ? "رفع آفست لمس روی گوشی: حالا هر جا را که می‌زنی همان‌جا کار می‌کند (بدون نیاز به چند میلی‌متر پایین‌تر). پیش‌فرض‌های خرد هم فشرده‌تر شدند و می‌توانند همه فیلدهای تراکنش را نگه دارند؛ فقط عنوان و مبلغ لازم است." : "Fixed the on-phone touch offset - taps now register exactly where you press. Micro presets are more compact and can store every transaction field; only title and amount are required."}</li></ul></div><div class="patch-version"><strong>v1.11</strong><ul><li>${lang === "fa" ? "در فرم ثبت تراکنش، نوع «خرد» حالا پیش‌فرض‌های خودش را دارد: یک‌بار نام و مبلغ را بساز (مثلاً قهوه ۲۵٬۰۰۰) و بعد با یک ضربه مبلغ و عنوان را پر کن. پیش‌فرض‌ها فقط برای تراکنش خرد نمایش داده می‌شوند و از همان بخش قابل حذف‌اند." : "The micro transaction form now has its own presets: save a name and amount once (e.g. Coffee 25,000) and fill both with a single tap. They only appear for micro transactions and can be removed from the same panel."}</li></ul></div><div class="patch-version"><strong>v1.10</strong><ul><li>${lang === "fa" ? "کد بازیابی فقط همان یک بار تو را وارد برنامه می‌کند و چیزی را پاک نمی‌کند: رمز عبور، Face ID و خود کد بازیابی سر جایشان می‌مانند. اگر کد استفاده شود، تنظیمات → امنیت یادآوری می‌کند که کد تازه‌ای بسازی." : "A recovery code now only signs you in that once \u2014 it no longer clears anything, so the passcode, biometrics and the code itself all stay. When a code has been used, Settings \u2192 Security reminds you to create a fresh one."}</li></ul></div><div class="patch-version"><strong>v1.9</strong><ul><li>${lang === "fa" ? "پنجره «بازیابی دسترسی» حالا یک پنجره مستقل با فهرست روش‌هاست (کد بازیابی، پاک‌کردن داده‌ها) و روش‌های تازه را می‌توان به همین فهرست اضافه کرد. غیرفعال‌کردن قفل برنامه هم پیش از انجام، رمز عبور فعلی را می‌خواهد." : "Recovery now opens its own window listing the available methods (recovery code, erase data), so more can be added to the same list. Turning the app lock off now asks for the current passcode first."}</li></ul></div><div class="patch-version"><strong>v1.8</strong><ul><li>${lang === "fa" ? "کد بازیابی: از تنظیمات → امنیت یک کد بازیابی بساز؛ اگر رمز عبور را فراموش کردی، از صفحه قفل با «رمز عبورم را فراموش کرده‌ام» می‌توانی با همان کد وارد شوی یا در آخرین حالت همه داده‌ها را پاک کنی." : "Recovery code: create one in Settings → Security. If you forget your passcode, the lock screen\u2019s \u201cI forgot my passcode\u201d flow lets you get back in with it \u2014 or, as a last resort, erase the data."}</li></ul></div><div class="patch-version"><strong>v1.7</strong><ul><li>${lang === "fa" ? "در فرم ثبت تراکنش، دکمه‌های ثبت و انصراف به پایین صفحه چسبیدند و هنگام اسکرول همیشه در دسترس می‌مانند و در پایان فرم سر جای خودشان می‌ایستند؛ فاصله بین فیلدها هم بیشتر شد تا همه بخش‌ها راحت دیده و لمس شوند." : "The new-transaction form keeps Save and Cancel pinned to the bottom while you scroll; they settle into place at the end of the form, and fields are roomier so everything stays visible and tappable."}</li></ul></div><div class="patch-version"><strong>v1.6</strong><ul><li>${lang === "fa" ? "نوار «واگرد» هنگام حذف تراکنش حالا یک نوار زمان سه‌ثانیه‌ای دارد که خالی می‌شود و بعد کادر با یک حرکت نرم به بالا از صفحه خارج می‌شود." : "The delete undo banner now shows a three-second countdown bar that drains, after which it glides up and out of the screen."}</li></ul></div><div class="patch-version"><strong>v1.5</strong><ul><li>${lang === "fa" ? "نصب تازه دیگر داده نمونه ندارد: فقط دسته‌بندی‌ها و حساب‌های لازم ساخته می‌شوند. آموزش گام‌به‌گام در اولین اجرا (قابل رد کردن) و قابل اجرای دوباره از «بیشتر» → «راهنمای شروع»." : "Fresh installs no longer ship demo data — only the starter categories and accounts. A skippable first-run walkthrough, replayable from More → Getting started."}</li></ul></div><div class="patch-version"><strong>v1.4</strong><ul><li>${lang === "fa" ? "مرتب‌سازی صفحه «بیشتر» در سه گروه ابزارها، داده و تنظیمات، درباره؛ و بازچینش تنظیمات در کارت‌های موضوعی با کنترل‌های جمع‌وجور." : "More hub grouped into Tools, Data & settings and About; Settings sorted into themed cards with tidier controls."}</li></ul></div><div class="patch-version"><strong>v1.3</strong><ul><li>${lang === "fa" ? "پالت سفارشی: گزینه «سفارشی» با دایره انتخاب رنگ، اسلایدر روشنایی و ورود کد رنگ (HEX/RGB)." : "Custom palette: a “Custom” option with a circular color wheel, lightness slider and HEX/RGB color-code entry."}</li></ul></div><div class="patch-version"><strong>v1.2</strong><ul><li>${lang === "fa" ? "بازطراحی ظاهری نسخه آیفون: داک پنج‌گزینه‌ای (خانه، تراکنش‌ها، ثبت جدید، اهداف، بیشتر) و صفحه «بیشتر» برای ابزارها و تنظیمات." : "Redesigned iPhone UI: a five-item dock (Home, Transactions, Add, Goals, More) with tools and settings grouped under More."}</li><li>${lang === "fa" ? "پنهان‌سازی مبالغ با دکمه چشم در بالای صفحه؛ گروه‌بندی روزانه تراکنش‌ها و نمایش مجموع مبالغ فیلترشده." : "Hide amounts with the eye button in the top bar; transactions are grouped by day with filtered totals."}</li></ul></div><div class="patch-version"><strong>v1.1</strong><ul><li>${lang === "fa" ? "افزودن ثبت خودکار تراکنش و به‌روزرسانی مانده کارت از پیامک بانکی." : "Added automatic transaction import and card-balance updates from bank SMS."}</li><li>${lang === "fa" ? "الهام‌گرفته از آقای علی نظرزاده." : "Inspired by Mr. Ali Nazarzadeh."}</li></ul></div></details>
      </section>
    `;

    bindGoTabs(container);
    document.getElementById("btnCustomizeDash").addEventListener("click", openDashboardCustomizeModal);
    bindMotivationSettings(container);
    const checkUpdateBtn = document.getElementById("btnCheckUpdate");
    if (checkUpdateBtn) {
      checkUpdateBtn.addEventListener("click", async () => {
        setButtonLoading(checkUpdateBtn, true);
        try { await checkForAppUpdate(true); } finally { setButtonLoading(checkUpdateBtn, false); }
      });
    }
    const refreshAppearance = () => {
      applyAppearance();
      syncAppearanceControls(container);
    };

    container.querySelectorAll("[data-theme-mode]").forEach((btn) => {
      btn.addEventListener("click", () => {
        Store.updateSetting("theme", btn.getAttribute("data-theme-mode"));
        refreshAppearance();
      });
    });

    container.querySelectorAll("[data-ui-palette]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const nextPalette = btn.getAttribute("data-ui-palette");
        Store.updateSetting("ui_palette", nextPalette);
        if (nextPalette === CUSTOM_PALETTE_ID) {
          // Seed the custom palette with the color currently on screen so the
          // wheel opens on a sensible starting point instead of resetting.
          if (!getCustomAccentColor()) Store.updateSetting("ui_accent_color", getAppliedAccentColor());
        } else {
          Store.updateSetting("ui_accent_color", "");
        }
        refreshAppearance();
        syncCustomPaletteHint();
      });
    });

    const syncCustomPaletteHint = () => {
      const hint = container.querySelector("#customPaletteHint");
      if (!hint) return;
      hint.textContent = tr(isCustomPalette() ? "theme_custom_palette_active" : "theme_custom_palette_hint", lang);
    };

    // --- Circular color picker (hue/saturation wheel + lightness + color code) ---
    const setupColorStudio = (key, applyColor) => {
      const wheel = container.querySelector(`#${key}Wheel`);
      const knob = container.querySelector(`#${key}WheelKnob`);
      const core = container.querySelector(`#${key}WheelCore`);
      const lightness = container.querySelector(`#${key}Lightness`);
      const hexInput = container.querySelector(`#${key}Hex`);
      const hexError = container.querySelector(`#${key}HexError`);
      if (!wheel || !knob) return;

      const currentHsl = () => hexToHsl(getCustomAccentColor() || getAppliedAccentColor());
      const placeKnob = () => {
        const hsl = currentHsl();
        const angle = (hsl.h * Math.PI) / 180;
        const radius = hsl.s * 50;
        knob.style.left = `${50 + Math.cos(angle) * radius}%`;
        knob.style.top = `${50 + Math.sin(angle) * radius}%`;
        knob.style.setProperty("--knob-color", hslToHex(hsl.h, hsl.s, hsl.l));
        if (core) core.style.background = hslToHex(hsl.h, hsl.s, hsl.l);
        if (lightness) lightness.value = String(Math.round(hsl.l * 100));
        scheduleColorWheel(wheel, hsl.l);
      };

      const colorFromPoint = (clientX, clientY) => {
        const rect = wheel.getBoundingClientRect();
        const radius = rect.width / 2;
        if (!radius) return "";
        const dx = clientX - (rect.left + radius);
        const dy = clientY - (rect.top + radius);
        const distance = Math.min(radius, Math.hypot(dx, dy));
        let hue = (Math.atan2(dy, dx) * 180) / Math.PI;
        if (hue < 0) hue += 360;
        const light = lightness ? Number(lightness.value) / 100 : 0.5;
        return hslToHex(hue, distance / radius, light);
      };

      const pick = (clientX, clientY) => {
        const hex = colorFromPoint(clientX, clientY);
        if (!hex) return;
        applyColor(hex);
      };

      let dragging = false;
      wheel.addEventListener("pointerdown", (event) => {
        dragging = true;
        try { wheel.setPointerCapture(event.pointerId); } catch (_) {}
        event.preventDefault();
        pick(event.clientX, event.clientY);
      });
      wheel.addEventListener("pointermove", (event) => {
        if (!dragging) return;
        event.preventDefault();
        pick(event.clientX, event.clientY);
      });
      const stopDrag = () => { dragging = false; };
      wheel.addEventListener("pointerup", stopDrag);
      wheel.addEventListener("pointercancel", stopDrag);
      wheel.addEventListener("pointerleave", (event) => {
        if (dragging && event.buttons === 0) dragging = false;
      });

      if (lightness) {
        lightness.addEventListener("input", () => {
          const hsl = hexToHsl(getCustomAccentColor() || getAppliedAccentColor());
          applyColor(hslToHex(hsl.h, hsl.s, Number(lightness.value) / 100));
        });
      }

      if (hexInput) {
        const commit = () => {
          const hex = parseColorCode(hexInput.value);
          const valid = Boolean(hex);
          hexInput.classList.toggle("invalid", !valid);
          hexInput.setAttribute("aria-invalid", String(!valid));
          if (hexError) hexError.hidden = valid;
          if (valid) applyColor(hex);
          return valid;
        };
        hexInput.addEventListener("input", () => {
          const hex = parseColorCode(hexInput.value);
          const valid = Boolean(hex);
          hexInput.classList.toggle("invalid", !valid && hexInput.value.trim().length > 0);
          hexInput.setAttribute("aria-invalid", String(!valid && hexInput.value.trim().length > 0));
          if (hexError) hexError.hidden = valid || !hexInput.value.trim();
          if (valid) applyColor(hex);
        });
        hexInput.addEventListener("change", () => {
          if (!commit()) return;
          showToast(tr("toast_saved", lang));
        });
        hexInput.addEventListener("blur", () => {
          // Normalize to the canonical #rrggbb form, or restore the live color
          // when the typed code was not valid.
          hexInput.value = parseColorCode(hexInput.value) || getCustomAccentColor() || getAppliedAccentColor();
          hexInput.classList.remove("invalid");
          hexInput.setAttribute("aria-invalid", "false");
          if (hexError) hexError.hidden = true;
        });
      }

      container.querySelectorAll(`[data-color-studio="${key}"] [data-color-preset]`).forEach((btn) => {
        btn.addEventListener("click", () => {
          const hex = normalizeHexColor(btn.getAttribute("data-color-preset"), "");
          if (!hex) return;
          applyColor(hex);
          syncAppearanceControls(container);
          showToast(tr("toast_saved", lang));
        });
      });

      const refresh = () => {
        if (!container.contains(wheel)) return;
        const hex = getCustomAccentColor() || getAppliedAccentColor();
        if (hexInput && document.activeElement !== hexInput) hexInput.value = hex;
        const studio = container.querySelector(`[data-color-studio="${key}"]`);
        if (studio && key === "accent") studio.setAttribute("data-active", String(isCustomPalette()));
        placeKnob();
      };

      placeKnob();
      if (key === "accent") registerAccentStudio(refresh);
      return { placeKnob, refresh };
    };

    const applyAccentColor = (hex) => {
      Store.updateSetting("ui_accent_color", hex);
      applyAppearance();
      syncAppearanceControls(container);
      syncCustomPaletteHint();
    };

    setupColorStudio("accent", applyAccentColor);

    container.querySelectorAll("[data-ui-background]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const nextBackground = btn.getAttribute("data-ui-background");
        if (nextBackground === "custom" && !getCustomBackgroundColor()) Store.updateSetting("ui_background_color", currentBackground);
        Store.updateSetting("ui_background", nextBackground);
        refreshAppearance();
      });
    });

    const customAccentInput = document.getElementById("customAccentColor");
    if (customAccentInput) {
      customAccentInput.addEventListener("input", () => {
        Store.updateSetting("ui_accent_color", customAccentInput.value);
        refreshAppearance();
      });
      customAccentInput.addEventListener("change", () => {
        showToast(tr("toast_saved", lang));
      });
    }

    const btnResetAccent = document.getElementById("btnResetAccent");
    if (btnResetAccent) {
      btnResetAccent.addEventListener("click", () => {
        Store.updateSetting("ui_accent_color", "");
        if (isCustomPalette()) Store.updateSetting("ui_palette", "classic");
        refreshAppearance();
        syncCustomPaletteHint();
      });
    }

    const customBackgroundInput = document.getElementById("customBackgroundColor");
    if (customBackgroundInput) {
      customBackgroundInput.addEventListener("input", () => {
        Store.updateSetting("ui_background_color", customBackgroundInput.value);
        Store.updateSetting("ui_background", "custom");
        refreshAppearance();
      });
      customBackgroundInput.addEventListener("change", () => {
        showToast(tr("toast_saved", lang));
      });
    }

    const customBackgroundHex = document.getElementById("customBackgroundHex");
    if (customBackgroundHex) {
      const applyBackgroundHex = () => {
        const hex = parseColorCode(customBackgroundHex.value);
        const typed = customBackgroundHex.value.trim().length > 0;
        customBackgroundHex.classList.toggle("invalid", typed && !hex);
        customBackgroundHex.setAttribute("aria-invalid", String(typed && !hex));
        if (!hex) return false;
        Store.updateSetting("ui_background_color", hex);
        Store.updateSetting("ui_background", "custom");
        applyAppearance();
        syncAppearanceControls(container);
        return true;
      };
      customBackgroundHex.addEventListener("input", applyBackgroundHex);
      customBackgroundHex.addEventListener("change", () => {
        if (applyBackgroundHex()) showToast(tr("toast_saved", lang));
      });
      customBackgroundHex.addEventListener("blur", () => {
        if (parseColorCode(customBackgroundHex.value)) return;
        customBackgroundHex.value = getCustomBackgroundColor() || resolveUiBackground(getPaletteById(getUiPaletteId()), getResolvedTheme());
        customBackgroundHex.classList.remove("invalid");
        customBackgroundHex.setAttribute("aria-invalid", "false");
      });
    }

    const btnResetBackground = document.getElementById("btnResetBackground");
    if (btnResetBackground) {
      btnResetBackground.addEventListener("click", () => {
        Store.updateSetting("ui_background", "auto");
        Store.updateSetting("ui_background_color", "");
        refreshAppearance();
      });
    }

    const btnResetAppearance = document.getElementById("btnResetAppearance");
    if (btnResetAppearance) {
      btnResetAppearance.addEventListener("click", () => {
        Store.updateSetting("ui_palette", "classic");
        Store.updateSetting("ui_accent_color", "");
        Store.updateSetting("ui_background", "auto");
        Store.updateSetting("ui_background_color", "");
        refreshAppearance();
        showToast(tr("toast_saved", lang));
      });
    }

    document.getElementById("switchMask").addEventListener("click", () => {
      Store.updateSetting("mask_amounts", !getMasked());
      applyAppearance();
      renderSettings(container);
    });

    container.querySelectorAll("[data-font-choice]").forEach((btn) => {
      btn.addEventListener("click", () => {
        Store.updateSetting("font_choice", btn.getAttribute("data-font-choice"));
        applyAppearance();
        renderSettings(container);
      });
    });

    const draftTtlSelect = document.getElementById("draftTtlSelect");
    if (draftTtlSelect) {
      draftTtlSelect.addEventListener("change", () => {
        const minutes = Number(draftTtlSelect.value);
        Store.updateSetting("draft_ttl_minutes", minutes);
        if (minutes === 0) clearTxDraft();
        showToast(tr("toast_saved", lang));
      });
    }

    container.scrollTop = scrollTop;
  }

  return {
    renderSettings,
  };
};
