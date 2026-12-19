"use strict";

(window.AccountingFeatures ??= {}).transactionCalendar = function ({ escapeHtml, money, openTransactionModal }) {
  const Store = window.AppStore;
  const { gregorianToJalali, jalaliToGregorian, formatNumber, getCategoryMeta } = window.AppI18n;
  const ranges = ["month", "week", "year"];
  const copy = {
    fa: { month: "ماه", week: "هفته", year: "سال", today: "امروز", previous: "بازه قبلی", next: "بازه بعدی", empty: "در این روز تراکنشی ثبت نشده است.", count: "تراکنش" },
    en: { month: "Month", week: "Week", year: "Year", today: "Today", previous: "Previous period", next: "Next period", empty: "No transactions on this day.", count: "transactions" }
  };
  let range = "month";
  let selected = new Date();

  function dateKey(date) {
    return [String(date.getFullYear()).padStart(4, "0"), String(date.getMonth() + 1).padStart(2, "0"), String(date.getDate()).padStart(2, "0")].join("-");
  }

  function plusDays(date, days) {
    return new Date(date.getFullYear(), date.getMonth(), date.getDate() + days);
  }

  function dateParts(date, lang) {
    const parts = [date.getFullYear(), date.getMonth() + 1, date.getDate()];
    return lang === "fa" ? gregorianToJalali(...parts) : parts;
  }

  function monthStart(year, month, lang) {
    if (lang === "en") return new Date(year, month - 1, 1);
    const normalizedYear = year + Math.floor((month - 1) / 12);
    const normalizedMonth = ((month - 1) % 12 + 12) % 12 + 1;
    const [gy, gm, gd] = jalaliToGregorian(normalizedYear, normalizedMonth, 1);
    return new Date(gy, gm - 1, gd);
  }

  function mount(panel, items, lang) {
    const labels = copy[lang];
    const weekStart = lang === "fa" ? 6 : 0;
    const locale = lang === "fa" ? "fa-IR" : "en-US";
    const monthFormat = new Intl.DateTimeFormat(locale, { month: "long", year: "numeric" });
    const shortMonthFormat = new Intl.DateTimeFormat(locale, { month: "long" });
    const weekdayFormat = new Intl.DateTimeFormat(locale, { weekday: "short" });
    const weekFormat = new Intl.DateTimeFormat(locale, { month: "short", day: "numeric" });
    const yearFormat = new Intl.NumberFormat(locale, { useGrouping: false });
    const dayFormat = new Intl.DateTimeFormat(locale, { dateStyle: "full" });
    const byDay = new Map();
    const byMonth = new Map();
    for (const tx of items) {
      const key = Store.transactionDayKey(tx);
      if (key === "0000-00-00") continue;
      if (!byDay.has(key)) byDay.set(key, []);
      byDay.get(key).push(tx);
      const [gy, gm, gd] = key.split("-").map(Number);
      const [year, month] = dateParts(new Date(gy, gm - 1, gd), lang);
      const keyMonth = `${year}-${month}`;
      byMonth.set(keyMonth, (byMonth.get(keyMonth) || 0) + 1);
    }

    function startOfWeek(date) {
      return plusDays(date, -((date.getDay() - weekStart + 7) % 7));
    }

    function render(focusSelector) {
      const [year, month] = dateParts(selected, lang);
      const first = monthStart(year, month, lang);
      const next = monthStart(year, month + 1, lang);
      const today = dateKey(new Date());
      const choice = dateKey(selected);
      const start = startOfWeek(range === "week" ? selected : first);
      const weeks = range === "week" ? 1 : Math.round((startOfWeek(plusDays(next, -1)) - start) / 604800000) + 1;
      const title = range === "year"
        ? yearFormat.format(year)
        : range === "week" ? `${weekFormat.format(start)} – ${weekFormat.format(plusDays(start, 6))}` : monthFormat.format(first);
      const agenda = byDay.get(choice) || [];

      panel.innerHTML = `
        <div class="tx-calendar-toolbar">
          <div class="tx-calendar-ranges" role="group" aria-label="${lang === "fa" ? "بازه تقویم" : "Calendar range"}">
            ${ranges.map((key) => `<button type="button" data-cal-range="${key}" aria-pressed="${range === key}">${labels[key]}</button>`).join("")}
          </div>
          <button type="button" class="tx-calendar-today" data-cal-today>${labels.today}</button>
        </div>
        <div class="tx-calendar-heading">
          <h3 id="txCalLabel" aria-live="polite">${title}</h3>
          <div class="tx-calendar-nav">
            <button type="button" data-cal-step="-1" aria-label="${labels.previous}"><span aria-hidden="true">‹</span></button>
            <button type="button" data-cal-step="1" aria-label="${labels.next}"><span aria-hidden="true">›</span></button>
          </div>
        </div>
        ${range === "year" ? `
          <div class="tx-calendar-year">
            ${Array.from({ length: 12 }, (_, i) => {
              const monthNumber = i + 1;
              const count = byMonth.get(`${year}-${monthNumber}`) || 0;
              return `<button type="button" data-cal-month="${monthNumber}" aria-label="${shortMonthFormat.format(monthStart(year, monthNumber, lang))}, ${formatNumber(count, lang)} ${labels.count}">
                <strong>${shortMonthFormat.format(monthStart(year, monthNumber, lang))}</strong><span>${formatNumber(count, lang)}</span>
              </button>`;
            }).join("")}
          </div>` : `
          <div class="tx-calendar-days" aria-labelledby="txCalLabel" role="group">
            ${Array.from({ length: 7 }, (_, i) => `<span class="tx-calendar-weekday" aria-hidden="true">${weekdayFormat.format(plusDays(start, i))}</span>`).join("")}
            ${Array.from({ length: weeks * 7 }, (_, i) => {
              const date = plusDays(start, i);
              const key = dateKey(date);
              const [, dateMonth, day] = dateParts(date, lang);
              const transactions = byDay.get(key) || [];
              const income = transactions.some((tx) => tx.tx_type === "income");
              const expense = transactions.some((tx) => tx.tx_type !== "income");
              return `<button type="button" class="tx-calendar-day${range === "month" && month !== dateMonth ? " is-outside" : ""}"
                data-cal-day="${key}" tabindex="${choice === key ? 0 : -1}" aria-pressed="${choice === key}"
                ${key === today ? 'aria-current="date"' : ""} aria-label="${dayFormat.format(date)}, ${formatNumber(transactions.length, lang)} ${labels.count}">
                <span class="tx-calendar-number">${formatNumber(day, lang)}</span>
                <span class="tx-calendar-markers" aria-hidden="true">${income ? '<i class="income"></i>' : ""}${expense ? '<i class="expense"></i>' : ""}</span>
              </button>`;
            }).join("")}
          </div>`}
        <section class="tx-calendar-agenda" aria-labelledby="txCalendarAgenda">
          <div class="tx-calendar-agenda-title">
            <h4 id="txCalendarAgenda">${dayFormat.format(selected)}</h4><span>${formatNumber(agenda.length, lang)}</span>
          </div>
          ${agenda.length ? `<ul>${agenda.map((tx, i) => {
            const category = getCategoryMeta(tx.category);
            const sign = tx.tx_type === "income" ? "+" : "−";
            return `<li><button type="button" data-cal-edit="${i}">
              <span class="tx-calendar-entry-icon" aria-hidden="true">${escapeHtml(category.icon)}</span>
              <span class="tx-calendar-entry-title"><strong>${escapeHtml(tx.title || category[lang])}</strong><small>${escapeHtml(category[lang])}</small></span>
              <span class="tx-calendar-amount ${tx.tx_type === "income" ? "income" : "expense"}">${sign} ${money(tx.amount_toman, lang)}</span>
            </button></li>`;
          }).join("")}</ul>` : `<p>${labels.empty}</p>`}
        </section>`;
      if (focusSelector) panel.querySelector(focusSelector)?.focus({ preventScroll: true });

      panel.querySelectorAll("[data-cal-range]").forEach((button) => {
        button.onclick = () => {
          range = button.dataset.calRange;
          render(`[data-cal-range="${range}"]`);
        };
      });
      panel.querySelectorAll("[data-cal-step]").forEach((button) => {
        button.onclick = () => {
          const step = Number(button.dataset.calStep);
          selected = range === "week" ? plusDays(selected, step * 7)
            : monthStart(year + (range === "year" ? step : 0), month + (range === "month" ? step : 0), lang);
          render(`[data-cal-step="${step}"]`);
        };
      });
      panel.querySelector("[data-cal-today]").onclick = () => {
        selected = new Date();
        range = "month";
        render("[data-cal-today]");
      };
      panel.querySelectorAll("[data-cal-month]").forEach((button) => {
        button.onclick = () => {
          selected = monthStart(year, Number(button.dataset.calMonth), lang);
          range = "month";
          render('[data-cal-day][aria-pressed="true"]');
        };
      });
      panel.querySelectorAll("[data-cal-day]").forEach((button) => {
        button.onclick = () => {
          const [y, m, d] = button.dataset.calDay.split("-").map(Number);
          selected = new Date(y, m - 1, d);
          render('[data-cal-day][aria-pressed="true"]');
        };
        button.onkeydown = (event) => {
          const direction = lang === "fa" ? -1 : 1;
          const movement = { ArrowRight: direction, ArrowLeft: -direction, ArrowUp: -7, ArrowDown: 7 };
          if (!Object.hasOwn(movement, event.key)) return;
          event.preventDefault();
          selected = plusDays(selected, movement[event.key]);
          render('[data-cal-day][aria-pressed="true"]');
        };
      });
      panel.querySelectorAll("[data-cal-edit]").forEach((button) => {
        button.onclick = () => {
          const tx = agenda[Number(button.dataset.calEdit)];
          openTransactionModal(tx.tx_type, tx.id);
        };
      });
    }

    render();
  }

  return { mount };
};
