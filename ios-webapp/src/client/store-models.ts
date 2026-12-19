/** Pure compatibility helpers used at the store's persisted-state boundary. */
interface StoreSettingsSplit {
  profileSettings: Record<string, unknown>;
  account: Record<string, unknown>;
}

interface StoreModelsApi {
  splitAccountSettings(settingsBag: Record<string, unknown>, accountKeys: readonly string[]): StoreSettingsSplit;
  normalizeProfileIcon(value: unknown): string;
  normalizeCmsIcons(items: CmsItemRecord[], defaults: readonly CmsItemRecord[]): CmsItemRecord[];
}

interface Window {
  AppStoreModels: StoreModelsApi;
}

window.AppStoreModels = (() => {
  // Only the exact old built-in glyphs are upgraded. A user-picked icon remains
  // untouched, including old symbols on custom rows.
  const LEGACY_DEFAULT_ICONS: Record<string, string> = {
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

  function splitAccountSettings(settingsBag: Record<string, unknown>, accountKeys: readonly string[]): StoreSettingsSplit {
    const profileSettings = Object.assign({}, settingsBag);
    const account: Record<string, unknown> = {};
    for (const key of accountKeys) {
      if (Object.prototype.hasOwnProperty.call(profileSettings, key)) {
        account[key] = profileSettings[key];
        delete profileSettings[key];
      }
    }
    return { profileSettings, account };
  }

  function normalizeProfileIcon(value: unknown): string {
    const text = String(value || "").trim();
    if (!text) return "👤";
    const segments = typeof Intl !== "undefined" && Intl.Segmenter
      ? Array.from(new Intl.Segmenter(undefined, { granularity: "grapheme" }).segment(text), (part) => part.segment)
      : Array.from(text);
    return segments.slice(0, 4).join("");
  }

  function normalizeCmsIcons(items: CmsItemRecord[], defaults: readonly CmsItemRecord[]): CmsItemRecord[] {
    const defaultIcons = new Map(defaults.map((item) => [item.id, item.icon]));
    return items.map((item) => {
      const oldIcon = item && item.id ? LEGACY_DEFAULT_ICONS[item.id] : undefined;
      if (oldIcon && item.icon === oldIcon && defaultIcons.has(item.id || "")) {
        return Object.assign({}, item, { icon: defaultIcons.get(item.id || "") });
      }
      return item;
    });
  }

  const api: StoreModelsApi = { splitAccountSettings, normalizeProfileIcon, normalizeCmsIcons };
  return api;
})();
