/**
 * Compile-time contracts for the ordered classic-script browser boundary.
 * These are descriptions of the current globals, not runtime validators and
 * not a change to their serialization or initialization behavior.
 */
interface ParsedAppDate {
  iso_date: string;
  jalali_date: string;
}

interface I18nEntry {
  id: string;
  type?: string;
  icon?: string;
  color?: string;
  fa?: string;
  en?: string;
  cms_id?: string;
  [extension: string]: unknown;
}

interface I18nMeta extends I18nEntry {
  fa: string;
  en: string;
}

/** Account/CMS rows can carry bank details; secrets such as CVV2 are excluded. */
interface AccountCardRecord extends CmsItemRecord {
  id: string;
  code?: string;
  group_type?: "account" | string;
  card_number?: string;
  iban?: string;
  account_number?: string;
  card_holder?: string;
  bank_name?: string;
  balance_rial?: number | string;
}

interface AppI18nApi {
  readonly DEFAULT_CATEGORIES: readonly I18nEntry[];
  readonly DEFAULT_ACCOUNTS: readonly I18nEntry[];
  readonly DEFAULT_NECESSITY_LEVELS: readonly I18nEntry[];
  readonly DEFAULT_MERCHANTS: readonly I18nEntry[];
  readonly DEFAULT_TAGS: readonly I18nEntry[];
  readonly DEFAULT_QUICK_TITLES: readonly I18nEntry[];
  readonly CATEGORIES: I18nEntry[];
  readonly ACCOUNTS: I18nEntry[];
  readonly NECESSITY_LEVELS: I18nEntry[];
  readonly CUSTOM_MERCHANTS: I18nEntry[];
  readonly CUSTOM_TAGS: I18nEntry[];
  readonly CUSTOM_TITLES: I18nEntry[];
  readonly CMS_ICON_CHOICES: readonly unknown[];
  readonly CMS_COLOR_CHOICES: readonly unknown[];
  readonly DEFAULT_CURRENCIES: readonly CurrencyRecord[];
  readonly TX_TYPES: readonly string[];
  readonly EXPENSE_LIKE_TYPES: readonly string[];
  readonly JALALI_MONTHS_FA: readonly string[];
  normalizeTxType(value: unknown, fallback?: string): string;
  categoryGroupForType(value: unknown): string;
  tr(key: string, lang?: string): string;
  toPersianDigits(value: string | number): string;
  toEnglishDigits(value: string | number): string;
  todayJalaliStr(): string;
  getDynamicTodayBanner(lang?: string): string;
  syncCmsLists(items: readonly CmsItemRecord[]): void;
  parseDateInput(value: unknown, fallback?: unknown): ParsedAppDate;
  jalaliToGregorian(year: number, month: number, day: number): [number, number, number];
  gregorianToJalali(year: number, month: number, day: number): [number, number, number];
  formatDateDisplay(isoDate: string, jalaliDate?: string, lang?: string): string;
  formatNumber(amount: unknown, lang?: string, decimals?: number): string;
  formatToman(amount: unknown, lang?: string, withUnit?: boolean): string;
  tomanToWords(amount: unknown, lang?: string): string;
  getCategoryMeta(id: string): I18nMeta;
  getAccountMeta(id: string): I18nMeta;
  getNecessityMeta(id: string): I18nMeta;
}

interface AppProfileSummary {
  id: string;
  name: string;
  color: string;
  icon: string;
  active?: boolean;
  transactions?: number;
  goals?: number;
}

interface AppProfileAppearance {
  name?: string;
  color?: string;
  icon?: string;
}

interface AppProfileOptions {
  id?: string;
  color?: string;
  icon?: string;
  theme?: string;
  palette?: string;
  accent?: string;
  background?: string;
  backgroundColor?: string;
  settings?: AppSettings;
  activate?: boolean;
}

interface AppGoal extends GoalRecord {
  id: string;
  entries: GoalEntryRecord[];
}

interface AppTransaction extends TransactionRecord {
  id: string;
  title: string;
  amount_toman: number;
  tx_type: string;
}

interface TransactionFilters {
  tx_type?: string;
  category?: string;
  account?: string;
  search?: string;
}

interface AppAvailablePeriod {
  value: string;
  label: string;
}

interface AppSummary {
  total_income: number;
  total_expense: number;
  net_balance: number;
  savings_rate: number;
  tx_count: number;
  goals_total_target: number;
  goals_total_saved: number;
  active_goal_saved: number;
  active_goal_target: number;
  dashboard_goal_id: string;
  selected_goal: AppGoal | null;
  goals: AppGoal[];
  by_category: Record<string, number>;
  by_necessity: Record<string, number>;
  by_account: Record<string, { income: number; expense: number; balance: number }>;
}

interface AppStoreApi {
  readonly ready: Promise<void>;
  readonly PROFILE_COLORS: readonly string[];
  flush(): Promise<void>;
  getSettings(): AppSettings;
  updateSetting(key: string, value: unknown): void;
  listProfiles(): AppProfileSummary[];
  getActiveProfile(): AppProfileSummary;
  getActiveProfileId(): string;
  setActiveProfile(id: string): boolean;
  createProfile(name: string, options?: AppProfileOptions): AppProfileSummary | null;
  renameProfile(id: string, name: string): boolean;
  updateProfileAppearance(id: string, patch?: AppProfileAppearance): boolean;
  duplicateProfile(id: string, name?: string): AppProfileSummary | null;
  deleteProfile(id: string): { ok: true; active: string } | { ok: false; reason: "last_profile" | "missing" };
  getCurrencies(): CurrencyRecord[];
  updateCurrencyRates(rates: Record<string, number | string>): void;
  recalculateFromUsdBase(usdToman: number | string): Record<string, number>;
  fetchLiveExchangeRates(): Promise<{ ok: boolean; fetchedIranMarket: boolean; fetchedGlobalFx: boolean; usdToman: number }>;
  resetCurrencies(): void;
  listCmsItems(groupType?: string): CmsItemRecord[];
  saveCmsItem(data: Partial<CmsItemRecord>): CmsItemRecord;
  saveBankCard(data: Partial<AccountCardRecord>): AccountCardRecord;
  deleteCmsItem(id: string): void;
  restoreCmsItem(snapshot: CmsItemRecord, index?: number, transactionAccounts?: Array<{ id: string; account?: string }>): CmsItemRecord | null;
  resetDefaultCmsItems(): void;
  updateAndSyncAllData(): boolean;
  listGoals(): AppGoal[];
  getGoal(id: string): AppGoal | null;
  saveGoal(data: Partial<GoalRecord>): AppGoal;
  deleteGoal(id: string): void;
  addGoalEntry(id: string, data: Partial<GoalEntryRecord>): GoalEntryRecord | null;
  deleteGoalEntry(goalId: string, entryId: string): void;
  restoreGoal(snapshot: AppGoal, index?: number): AppGoal | null;
  restoreGoalEntry(goalId: string, snapshot: GoalEntryRecord, index?: number): GoalEntryRecord | null;
  listTransactions(filters?: TransactionFilters): AppTransaction[];
  transactionDayKey(transaction: TransactionRecord): string;
  compareTransactions(a: TransactionRecord, b: TransactionRecord): number;
  getTransaction(id: string): AppTransaction | null;
  saveTransaction(data: Partial<TransactionRecord>): AppTransaction;
  deleteTransaction(id: string): void;
  loadSampleData(): void;
  resetDemoData(): void;
  clearAllData(): void;
  deleteTransactionsInRange(range: "week" | "month" | "year"): number;
  getAvailablePeriods(type: "week" | "month" | "year"): AppAvailablePeriod[];
  deleteTransactionsInPeriod(type: "week" | "month" | "year", periodKey: string): number;
  eraseEverything(): void;
  getSummary(): AppSummary;
  exportJsonBackup(): string;
  importJsonBackup(json: string): number;
  exportCsv(): string;
}

interface SecureStorageApi {
  encryptState(payload: string): Promise<string>;
  decryptState(raw: string): Promise<unknown>;
  encryptBackup(payload: string, password: string): Promise<string>;
  decryptBackup(raw: string, password: string): Promise<string>;
}

interface Window {
  AppI18n: AppI18nApi;
  AppStore: AppStoreApi;
  SecureStorage: SecureStorageApi;
}
