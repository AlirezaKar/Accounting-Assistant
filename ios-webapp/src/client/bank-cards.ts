/**
 * Iranian bank card catalogue and artwork formatting for a saved account.
 * Pure functions only: no DOM or storage, and no CVV2/expiry data in the face.
 * This classic-script module preserves `window.AppBankCards` and CommonJS.
 */
interface BankDefinition {
  id: string;
  name_fa: string;
  name_en: string;
  style: string;
  logo: string;
  logo_ratio: string;
  alias: string[];
}

type BankCardInput = Partial<AccountCardRecord>;

interface ResolvedBankCardFace {
  bank: BankDefinition | null;
  bankId: string;
  bankName: string;
  bankNameEn: string;
  style: string;
  logo: string;
  logoRatios: string;
  initial: string;
  number: string;
  numberKind: "card_number" | "iban" | "account_number" | "";
  numberGroups: number;
  dateLabel: string;
  digits: string;
  holder: string;
  label: string;
  balanceRial: number;
}

type CopyableFieldKey = "card_number" | "iban" | "account_number" | "card_holder" | "bank_name" | "balance_rial";
interface CopyableField {
  key: CopyableFieldKey;
  kind: "amount" | "digits" | "iban" | "text";
  labelKey: CopyableFieldKey | "card_balance";
  value: string;
}

interface BankCardsApi {
  readonly BANKS: readonly BankDefinition[];
  readonly STYLE_IDS: readonly string[];
  readonly GENERIC_STYLE: string;
  normalizeName(value: unknown): string;
  findBank(value: unknown): BankDefinition | null;
  groupDigits(value: unknown, size?: number): string;
  padGroups(text: unknown, groups?: number, size?: number): string;
  faceNumber(card?: BankCardInput | null): string;
  faceNumberKind(card?: BankCardInput | null): ResolvedBankCardFace["numberKind"];
  initials(name: unknown): string;
  resolveFace(card?: BankCardInput): ResolvedBankCardFace;
  readonly COPY_FIELDS: readonly CopyableFieldKey[];
  copyableFields(card: BankCardInput, lang?: string): CopyableField[];
}

interface Window {
  AppBankCards: BankCardsApi;
}

window.AppBankCards = (() => {
  // --- the banks ------------------------------------------------------------
  // `style` picks the artwork in css/styles.css (.bank-card--<style>); `alias`
  // is matched against whatever the user typed in the bank field, ignoring
  // Persian/Arabic spelling differences, "بانک"/"bank" prefixes and spacing.
  const BANKS = [
    {
      id: "karafarin",
      name_fa: "بانک کارآفرین",
      name_en: "Karafarin Bank",
      style: "karafarin",
      logo: "./assets/bank-karafarin-mark.png",
      logo_ratio: "148 / 200",
      alias: ["کارافرین", "کارآفرین", "karafarin", "karafarinn"]
    },
    {
      id: "melli",
      name_fa: "بانک ملی ایران",
      name_en: "Bank Melli Iran",
      style: "melli",
      logo: "./assets/bank-melli.png",
      logo_ratio: "212 / 288",
      alias: ["ملی", "ملی ایران", "بانک ملی", "melli", "bank melli", "melli iran", "bmi"]
    },
    {
      id: "blu",
      name_fa: "بلو",
      name_en: "Blu",
      style: "blu",
      logo: "./assets/bank-blu.png",
      logo_ratio: "1 / 1",
      alias: ["بلو", "blu", "blubank", "blu bank"]
    }
  ];

  // A card whose bank is not in the catalogue still gets a face: a neutral
  // style with the bank's initial where the logo would be.
  const GENERIC_STYLE = "generic";

  // The styles the card editor offers, in the order it offers them.
  const STYLE_IDS = ["karafarin", "melli", "blu", "generic"];

  // --- normalisation --------------------------------------------------------
  // Two spellings of the same bank should match: Persian آ/ا, ی/ي, ک/ك and the
  // ZWNJ all differ between keyboards and SMS senders.
  function normalizeName(value: unknown): string {
    return String(value || "")
      .replace(/[\u200c\u200d\u200e\u200f]/g, "")
      .replace(/[آإأ]/g, "ا")
      .replace(/[ىئ]/g, "ی")
      .replace(/ك/g, "ک")
      .replace(/[\s\u00a0]+/g, " ")
      .trim()
      .toLowerCase();
  }

  function findBank(value: unknown): BankDefinition | null {
    const wanted = normalizeName(value);
    if (!wanted) return null;
    for (const bank of BANKS) {
      for (const alias of bank.alias) {
        if (normalizeName(alias) === wanted) return bank;
      }
    }
    // "بانک ملی ایران شعبه ونک" should still find Melli: fall back to the
    // longest alias the text contains.
    let best: BankDefinition | null = null;
    let bestLength = 0;
    for (const bank of BANKS) {
      for (const alias of bank.alias) {
        const needle = normalizeName(alias);
        if (needle.length > bestLength && wanted.indexOf(needle) >= 0) {
          best = bank;
          bestLength = needle.length;
        }
      }
    }
    return best;
  }

  // --- formatting -----------------------------------------------------------
  // 6037991461584087 -> 6037 9914 6158 4087, in groups of four from the left,
  // the way every Iranian card is printed.
  function groupDigits(value: unknown, size = 4): string {
    const digits = String(value || "").replace(/\D/g, "");
    if (!digits) return "";
    return digits.replace(new RegExp(`(.{${size}})`, "g"), "$1 ").trim();
  }

  // A card may be saved with only a Sheba or only an account number; the face
  // then shows that instead of an empty chip line.
  function faceNumber(card: BankCardInput | null = {}): string {
    if (card && card.card_number) return groupDigits(card.card_number);
    if (card && card.iban) return String(card.iban).toUpperCase();
    if (card && card.account_number) return groupDigits(card.account_number, 4);
    return "";
  }

  // Which line the number came from, so the page can label it.
  function faceNumberKind(card: BankCardInput | null = {}): ResolvedBankCardFace["numberKind"] {
    if (card && card.card_number) return "card_number";
    if (card && card.iban) return "iban";
    if (card && card.account_number) return "account_number";
    return "";
  }

  // Blanks for the digits a card does not have yet, so the face keeps its
  // shape instead of collapsing to one short line.
  function padGroups(text: unknown, groups = 4, size = 4): string {
    const parts = String(text || "").split(" ").filter(Boolean);
    while (parts.length < groups) parts.push("\u2022".repeat(size));
    return parts.slice(0, groups).join(" ");
  }

  function initials(name: unknown): string {
    const text = String(name || "").trim();
    if (!text) return "؟";
    const first = text.replace(/^بانک\s*/u, "").trim()[0] || text[0];
    return first;
  }

  /**
   * Everything the card face needs, resolved from a saved card item.
   * bank_name wins over the card's own name for detection, because the SMS
   * importer fills bank_name from the message.
   */
  function resolveFace(card: BankCardInput = {}): ResolvedBankCardFace {
    const bank = findBank(card.bank_name) || findBank(card.name_fa) || findBank(card.name_en);
    const style = bank ? bank.style : GENERIC_STYLE;
    const number = faceNumber(card);
    const kind = faceNumberKind(card);
    return {
      bank,
      bankId: bank ? bank.id : "",
      bankName: bank ? bank.name_fa : String(card.bank_name || "").trim(),
      bankNameEn: bank ? bank.name_en : String(card.bank_name || "").trim(),
      style,
      logo: bank ? bank.logo : "",
      logoRatios: bank ? bank.logo_ratio : "",
      initial: initials(card.bank_name || card.name_fa),
      number,
      numberKind: kind,
      // A card number is printed in four groups; a Sheba stays one long line.
      numberGroups: kind === "iban" ? 1 : 4,
      // The real expiry never enters storage, so the face prints the same
      // masked shape the reference artwork uses.
      dateLabel: "**/۰۰",
      digits: String(card.card_number || "").replace(/\D/g, ""),
      holder: String(card.card_holder || "").trim(),
      label: String(card.name_fa || card.name_en || "").trim(),
      balanceRial: Number(card.balance_rial) || 0
    };
  }

  // The list a copy window offers: only fields the card actually has, in the
  // order they are printed on the card.
  const COPY_FIELDS = ["card_number", "iban", "account_number", "card_holder", "bank_name", "balance_rial"] as const;

  function copyableFields(card: BankCardInput, lang = "fa"): CopyableField[] {
    const fields: CopyableField[] = [];
    for (const key of COPY_FIELDS) {
      if (key === "balance_rial") {
        // No balance saved means there is nothing to copy, not a zero.
        const value = Number(card.balance_rial) || 0;
        if (value > 0) fields.push({ key, kind: "amount", labelKey: "card_balance", value: String(value) });
        continue;
      }
      const raw = String(card[key] || "").trim();
      if (!raw) continue;
      fields.push({
        key,
        kind: key === "card_number" || key === "account_number" ? "digits" : key === "iban" ? "iban" : "text",
        labelKey: key,
        // Digits are copied without the decorative spaces, so they paste into
        // a bank form as a number.
        value: key === "card_number" || key === "account_number" ? raw.replace(/\D/g, "") : key === "iban" ? raw.toUpperCase() : raw
      });
    }
    return fields;
  }

  return {
    BANKS,
    STYLE_IDS,
    GENERIC_STYLE,
    normalizeName,
    findBank,
    groupDigits,
    padGroups,
    faceNumber,
    faceNumberKind,
    initials,
    resolveFace,
    COPY_FIELDS,
    copyableFields
  };
})();

// CommonJS export so the pure parts can be tested without a browser.
if (typeof module !== "undefined" && module.exports) module.exports = window.AppBankCards;
