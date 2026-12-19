/**
 * Compatibility-oriented contracts for data already persisted by the iOS PWA.
 *
 * These describe known fields while keeping extension keys and historically
 * optional fields open: old installs are normalized on load, not rejected just
 * because they predate a newer property.
 */
/** Minimal CommonJS shape used by the classic-script test loaders. */
declare const module: { exports: unknown };

type TransactionKind = "expense" | "income" | "micro";
type AppLanguage = "fa" | "en";
type AppTheme = "light" | "dark";

interface CurrencyRecord {
  code: string;
  symbol?: string;
  flag?: string;
  name_fa?: string;
  name_en?: string;
  rate_toman?: number | string;
  [extension: string]: unknown;
}

interface TransactionRecord {
  id?: string;
  tx_type?: TransactionKind | string;
  title?: string;
  amount_toman?: number | string;
  category?: string;
  account?: string;
  merchant?: string;
  transaction_date?: string;
  transaction_jalali_date?: string;
  iso_date?: string;
  jalali_date?: string;
  date?: string;
  necessity?: string;
  tags?: string;
  notes?: string;
  created_at?: string;
  updated_at?: string;
  [extension: string]: unknown;
}

interface GoalEntryRecord {
  id?: string;
  title?: string;
  amount_toman?: number | string;
  jalali_date?: string;
  iso_date?: string;
  notes?: string;
  [extension: string]: unknown;
}

interface GoalRecord {
  id?: string;
  title?: string;
  icon?: string;
  color?: string;
  target_toman?: number | string;
  saved_toman?: number | string;
  deadline?: string;
  notes?: string;
  entries?: GoalEntryRecord[];
  [extension: string]: unknown;
}

interface CmsItemRecord {
  id?: string;
  code?: string;
  group_type?: string;
  name_fa?: string;
  name_en?: string;
  icon?: string;
  color?: string;
  [extension: string]: unknown;
}

interface MotivationSettings {
  style?: string;
  progress?: string;
  cadence?: string;
  accountability?: string;
  completedAt?: string;
  [extension: string]: unknown;
}

interface AppSettings {
  language?: AppLanguage | string;
  theme?: AppTheme | string;
  font_choice?: string;
  monthly_budget_toman?: number | string;
  dashboard_goal_id?: string;
  dash_show_kpis?: boolean;
  dash_show_budget?: boolean;
  dash_show_charts?: boolean;
  dash_show_recent?: boolean;
  dash_show_quick?: boolean;
  dash_show_sms?: boolean;
  dash_show_week?: boolean;
  dash_show_motivation?: boolean;
  ui_palette?: string;
  ui_accent_color?: string;
  ui_background?: string;
  ui_background_color?: string;
  onboarding_done?: boolean;
  micro_presets?: Array<Record<string, unknown>>;
  motivation?: MotivationSettings;
  motivation_last_notice?: string;
  favorite_card_id?: string;
  app_biometric?: unknown;
  app_pin?: string;
  app_recovery_code?: string;
  app_recovery_created_at?: string;
  app_recovery_used_at?: string;
  device_identity?: unknown;
  feedback_admin_session?: unknown;
  feedback_tickets?: unknown[];
  notifications_permission?: string;
  [extension: string]: unknown;
}

interface ProfileRecord {
  id: string;
  name?: string;
  color?: string;
  icon?: string;
  settings?: AppSettings;
  cms_items?: CmsItemRecord[];
  currencies?: CurrencyRecord[];
  transactions?: TransactionRecord[];
  goals?: GoalRecord[];
  [extension: string]: unknown;
}

/** Pre-profile state document retained for existing browser installations. */
interface LegacySingleBookDocument {
  settings?: AppSettings;
  cms_items?: CmsItemRecord[];
  currencies?: CurrencyRecord[];
  transactions: TransactionRecord[];
  goals?: GoalRecord[];
  [extension: string]: unknown;
}

/** Current encrypted-at-rest cleartext state document. */
interface ProfileStoreDocument {
  profiles: ProfileRecord[];
  active_profile_id: string;
  account_settings?: AppSettings;
  [extension: string]: unknown;
}

type PersistedStoreDocument = LegacySingleBookDocument | ProfileStoreDocument;

/** JSON backup shape: the flat ledger remains for older importers. */
interface JsonBackupDocument extends LegacySingleBookDocument {
  app?: string;
  version?: string;
  exported_at?: string;
  currency?: string;
  profiles?: ProfileRecord[];
  active_profile_id?: string;
}

interface EncryptedStateEnvelope {
  format: "AA-state-v1";
  nonce: string;
  ciphertext: string;
}

interface EncryptedBackupEnvelope {
  format: "Accounting-Assistant-Encrypted";
  version: 1;
  kdf: "PBKDF2-SHA256";
  iterations: number;
  salt: string;
  nonce: string;
  ciphertext: string;
}
