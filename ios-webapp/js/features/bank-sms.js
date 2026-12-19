"use strict";

(window.AccountingFeatures ??= {}).bankSms = function () {

  const {
    gregorianToJalali, jalaliToGregorian, toEnglishDigits,
  } = window.AppI18n;

  // --- Bank SMS templates ---------------------------------------------------
  // Every bank phrases its messages differently, so parsing is a list of
  // templates. Each one recognises a shape and pulls the same handful of facts
  // out of it: direction, amount, account, balance and date/time. A new bank is
  // one more entry in SMS_TEMPLATES - no other code has to change.
  const SMS_MONEY = "([0-9][0-9,]*)";
  const SMS_TYPE_RE = /(برداشت|واریز|وایز)/;

  function pad2(value) {
    return String(Math.max(0, Number(value) || 0)).padStart(2, "0");
  }

  function smsNumber(value) {
    return Number(String(value || "").replace(/[,\s]/g, "")) || 0;
  }

  // Unifies the letters and separators banks mix up (Arabic yeh/kaf, Persian
  // digits, Arabic thousands separators, ZWNJ).
  function normalizeSmsText(raw) {
    return toEnglishDigits(String(raw || ""))
      .replace(/[٬،]/g, ",")
      .replace(/[يى]/g, "ی")
      .replace(/ك/g, "ک")
      .replace(/[ۀة]/g, "ه")
      .replace(/[\u200c\u200e\u200f\u200b]/g, " ")
      .replace(/\r/g, "")
      .replace(/[ \t]+/g, " ")
      .trim();
  }

  function jalaliIso(jy, jm, jd) {
    if (!(jy >= 1300 && jy <= 1550 && jm >= 1 && jm <= 12 && jd >= 1 && jd <= 31)) return "";
    const [gy, gm, gd] = jalaliToGregorian(jy, jm, jd);
    return `${gy}-${pad2(gm)}-${pad2(gd)}`;
  }

  function gregorianIso(gy, gm, gd) {
    if (!(gy >= 1900 && gy <= 2200 && gm >= 1 && gm <= 12 && gd >= 1 && gd <= 31)) return "";
    return `${gy}-${pad2(gm)}-${pad2(gd)}`;
  }

  function todayIso() {
    const now = new Date();
    return `${now.getFullYear()}-${pad2(now.getMonth() + 1)}-${pad2(now.getDate())}`;
  }

  function currentJalaliYear() {
    const now = new Date();
    const [jy] = gregorianToJalali(now.getFullYear(), now.getMonth() + 1, now.getDate());
    return jy;
  }

  // Bank dates are ambiguous (05/07/22 could be Jalali year-first, Jalali
  // year-last, or Gregorian), so every reading becomes a candidate and the
  // latest one that is not in the future wins - that is what a pasted message
  // almost always means.
  function pickSmsIso(candidates) {
    const today = todayIso();
    const valid = [...new Set(candidates.filter(Boolean))].sort();
    if (!valid.length) return "";
    const past = valid.filter((iso) => iso <= today);
    return past.length ? past[past.length - 1] : valid[valid.length - 1];
  }

  // Pulls a date and a time out of the message, whatever shape the bank uses.
  function parseSmsDate(text) {
    const timeMatch = text.match(/(?:^|[^0-9])([0-9]{1,2}):([0-9]{2})(?:[^0-9]|$)/);
    const time = timeMatch ? `${pad2(timeMatch[1])}:${timeMatch[2]}` : "";
    const found = { iso_date: "", time };

    // Full date with a four-digit year: 1405.07.25, 1405/07/25 or 2026-10-17.
    const full = text.match(/([0-9]{4})[./-]([0-9]{1,2})[./-]([0-9]{1,2})/);
    if (full) {
      const year = Number(full[1]);
      const iso =
        year >= 1300 && year <= 1550
          ? jalaliIso(year, Number(full[2]), Number(full[3]))
          : gregorianIso(year, Number(full[2]), Number(full[3]));
      if (iso) return { iso_date: iso, time };
    }

    // Three short numbers: 05/07/22 - try both orientations in both calendars.
    const short = text.match(/(?:^|[^0-9])([0-9]{1,2})[./-]([0-9]{1,2})[./-]([0-9]{2})(?![0-9])/);
    if (short) {
      const [a, b, c] = [Number(short[1]), Number(short[2]), Number(short[3])];
      const iso = pickSmsIso([
        jalaliIso(1400 + a, b, c),
        jalaliIso(1400 + c, b, a),
        gregorianIso(2000 + a, b, c),
        gregorianIso(2000 + c, b, a)
      ]);
      if (iso) return { iso_date: iso, time };
    }

    // Compact month/day with no year: 1104-14:40.
    const compact = text.match(/(?:^|[^0-9])([0-9]{2})([0-9]{2})[-\s]+[0-9]{1,2}:[0-9]{2}(?![0-9])/);
    if (compact) {
      const [a, b] = [Number(compact[1]), Number(compact[2])];
      const year = currentJalaliYear();
      const iso = pickSmsIso([
        jalaliIso(year, a, b),
        jalaliIso(year - 1, a, b),
        jalaliIso(year, b, a),
        jalaliIso(year - 1, b, a)
      ]);
      if (iso) return { iso_date: iso, time };
    }

    return found;
  }

  // Direction of the money movement for the templates that spell it out.
  function smsKind(text) {
    if (/(برداشت|پرید|کسر شد|بدهکار)/.test(text)) return "expense";
    if (/(واریز|افزایش|بستانکار)/.test(text)) return "income";
    return "";
  }

  // Amount of the transaction (never the balance line).
  function smsFirstMoney(text, lines) {
    const usable = lines.filter((line) => !/(موجودی|مانده)/.test(line));
    // 1. It normally follows the direction word: "برداشت:1,460,000-".
    for (const line of usable) {
      const match = line.match(/(?:برداشت|واریز|وایز)[：:\s.]*([0-9][0-9,]*)/);
      if (match) return smsNumber(match[1]);
    }
    // 2. Otherwise the first amount that names a currency.
    for (const line of usable) {
      const match = line.match(SMS_MONEY);
      if (match && /ریال|تومان|﷼/.test(line)) return smsNumber(match[1]);
    }
    // 3. Otherwise the first number that is not the account row.
    for (const line of usable) {
      if (/^حساب/.test(line)) continue;
      const match = line.match(SMS_MONEY);
      if (match) return smsNumber(match[1]);
    }
    return 0;
  }

  function smsBalance(text, lines) {
    const line = lines.find((item) => /(موجودی|مانده)/.test(item));
    const match = line ? line.match(SMS_MONEY) : null;
    return match ? smsNumber(match[1]) : 0;
  }

  // Amount that follows a keyword such as "برداشت" or "حساب" on the same line.
  function smsValueAfter(text, keywords, pattern = SMS_MONEY) {
    const line = String(text || "")
      .split("\n")
      .map((item) => item.trim())
      .find((item) => keywords.test(item));
    if (!line) return "";
    const match = line.match(new RegExp(`(?:${keywords.source})[：:\\s.]*${pattern}`));
    return match ? match[match.length - 1] : "";
  }

  const SMS_TEMPLATES = [
    {
      // "بلو" (Bloom): a greeting line names the account holder, the amount sits
      // inside a sentence and the balance is a separate line.
      id: "bloom",
      labelFa: "بلو",
      detect: (text) => /(^|\n)\s*بلو\s*($|\n)/.test(text) || /از حساب شما/.test(text),
      parse: (text, lines) => {
        // "علی عزیز، ...": the word before عزیز on the same line is the account
        // holder - unless the bank used a generic salutation.
        const holderLine = lines.find((line) => /عزیز/.test(line)) || "";
        const holder = holderLine.match(/([\u0600-\u06FF][\u0600-\u06FF\s]{0,30}?)\s*عزیز/);
        const generic = /^(مشتری|کاربر|همکار|کاربر گرامی|مشتری گرامی)$/;
        const holderName = holder ? holder[1].trim() : "";
        return {
          kind: smsKind(text),
          amount_rial: smsFirstMoney(text, lines),
          balance_rial: smsBalance(text, lines),
          account_number: "",
          account_name: generic.test(holderName) ? "" : holderName,
          bank_name: "بلو"
        };
      }
    },
    {
      // "بانک ملی ایران": amount carries a trailing minus, dates arrive as
      // month+day with the time (1104-14:40).
      id: "melli",
      labelFa: "بانک ملی ایران",
      detect: (text) => /بانک ملی/.test(text),
      parse: (text, lines) => ({
        kind: smsKind(text),
        amount_rial: smsFirstMoney(text, lines),
        balance_rial: smsBalance(text, lines),
        account_number: String(smsValueAfter(text, /حساب/, "([0-9]{4,})")).trim(),
        account_name: "",
        bank_name: "بانک ملی ایران"
      })
    },
    {
      // Account number only - no bank name, no holder. The card keeps a blank
      // bank so the user can fill in the real bank later.
      id: "numbered",
      labelFa: "",
      detect: (text, lines) =>
        lines.some((line) => /^حساب[：:\s]*[0-9]{4,}/.test(line)) &&
        lines.some((line) => /^(برداشت|واریز)[：:\s]*[0-9]/.test(line)) &&
        /(مانده|موجودی)/.test(text),
      parse: (text, lines) => ({
        kind: smsKind(text),
        amount_rial: smsFirstMoney(text, lines),
        balance_rial: smsBalance(text, lines),
        account_number: String(smsValueAfter(text, /حساب/, "([0-9]{4,})")).trim(),
        account_name: "",
        bank_name: ""
      })
    },
    {
      // The original five-line shape kept as the fallback for other banks.
      id: "generic",
      labelFa: "",
      detect: () => true,
      parse: (text, lines) => {
        if (lines.length < 4) return null;
        const first = lines[1] || "";
        const money = first.match(/(واریز\s*به|وایز\s*به|واریز|برداشت\s*از|برداشت)[：:\s]*([0-9,]+)/i);
        const account = first.match(/(?:واریز\s*به|وایز\s*به|واریز|برداشت\s*از|برداشت)[：:\s]*([0-9]+)/i);
        const amountLine = lines.find((line) => /مبلغ/.test(line));
        const amountMatch = (amountLine || lines[2] || "").match(SMS_MONEY);
        const balanceMatch = (lines.find((line) => /(موجودی|مانده)/.test(line)) || lines[4] || "").match(SMS_MONEY);
        if (!money || !account || !amountMatch || !balanceMatch) return null;
        return {
          kind: /واریز|وایز/i.test(money[1]) ? "income" : "expense",
          amount_rial: smsNumber(amountMatch[1]),
          balance_rial: smsNumber(balanceMatch[1]),
          account_number: account[1],
          account_name: "",
          bank_name: ""
        };
      }
    }
  ];

  function parseBankSms(raw) {
    const text = normalizeSmsText(raw);
    const lines = text.split("\n").map((line) => line.trim()).filter(Boolean);
    if (lines.length < 2) throw new Error("sms_invalid");
    const template = SMS_TEMPLATES.find((item) => item.detect(text, lines));
    const parts = template ? template.parse(text, lines) : null;
    if (!parts) throw new Error("sms_invalid");
    const date = parseSmsDate(text);
    const amount = Number(parts.amount_rial) || 0;
    const kind = parts.kind || smsKind(text);
    if (!amount || !date.iso_date || !kind) throw new Error("sms_invalid");
    return {
      template: template.id,
      kind: kind === "income" ? "income" : "expense",
      account_number: String(parts.account_number || "").trim(),
      account_name: String(parts.account_name || "").trim(),
      bank_name: String(parts.bank_name || "").trim(),
      amount_rial: amount,
      amount_toman: Math.round(amount / 10),
      iso_date: date.iso_date,
      time: date.time || "",
      balance_rial: Number(parts.balance_rial) || 0
    };
  }

  return {
    pad2, parseBankSms, todayIso,
  };
};
