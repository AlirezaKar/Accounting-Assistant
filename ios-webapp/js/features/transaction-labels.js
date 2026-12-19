"use strict";

(window.AccountingFeatures ??= {}).transactionLabels = function () {

  const Store = window.AppStore;
  const {
    toEnglishDigits,
  } = window.AppI18n;

  // --- Label (tag) matching -------------------------------------------------
  // Saved labels are matched leniently so a typed word never creates a second
  // copy of a label that already exists under a slightly different spelling:
  // آ/ا, ی/ي, ک/ك, ه/ة, Persian digits, ZWNJ, diacritics and spaces are all
  // folded away before comparing.
  function normalizeTagKey(value) {
    return toEnglishDigits(String(value || ""))
      .toLowerCase()
      .replace(/[\u064B-\u0652\u0670\u0640]/g, "")
      .replace(/[\u200c\u200d\u200e\u200f\ufeff]/g, "")
      .replace(/[أإآٱ]/g, "ا")
      .replace(/ي/g, "ی")
      .replace(/ك/g, "ک")
      .replace(/[ۀة]/g, "ه")
      .replace(/ؤ/g, "و")
      .replace(/ئ/g, "ی")
      .replace(/\s+/g, "")
      .replace(/[.,،؛;:!?؟"'«»()\[\]\-–—_]/g, "");
  }

  // Two transactions count as duplicates when *both* the title and the amount
  // match - nothing else is compared. Titles are matched leniently (spelling,
  // spacing, digits) and amounts after rounding.
  function findDuplicateTransaction(title, amountToman, ignoreId) {
    const key = normalizeTagKey(title);
    if (!key) return null;
    const amount = Math.round(Number(amountToman) || 0);
    return (
      Store.listTransactions().find(
        (tx) =>
          tx.id !== ignoreId &&
          Math.round(Number(tx.amount_toman) || 0) === amount &&
          normalizeTagKey(tx.title) === key
      ) || null
    );
  }

  // Display name of a saved tag for the current language.
  function tagLabel(tag, lang) {
    return String((tag && (tag[lang] || tag.name_fa || tag.fa)) || "").trim();
  }

  // Returns the already saved tag that the typed word really means, if any.
  function findSavedTag(value) {
    const key = normalizeTagKey(value);
    if (!key) return null;
    const tags = Store.listCmsItems("tag");
    return (
      tags.find((tag) =>
        [tag.name_fa, tag.name_en].some((name) => normalizeTagKey(name) === key)
      ) || null
    );
  }

  return {
    findDuplicateTransaction, findSavedTag, normalizeTagKey, tagLabel,
  };
};
