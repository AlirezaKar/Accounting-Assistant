/** Layered Jalali calendar: day → 12 months → six-year pages. */
interface JalaliPickerApi {
  attach(input: HTMLInputElement, lang?: string): void;
  daysInMonth(year: number, month: number): number;
  close(): void;
}

interface Window {
  JalaliPicker: JalaliPickerApi;
}

(function () {
  "use strict";

  const I = window.AppI18n;
  const monthsFa = ["فروردین", "اردیبهشت", "خرداد", "تیر", "مرداد", "شهریور", "مهر", "آبان", "آذر", "دی", "بهمن", "اسفند"];
  const monthsEn = ["Farvardin", "Ordibehesht", "Khordad", "Tir", "Mordad", "Shahrivar", "Mehr", "Aban", "Azar", "Dey", "Bahman", "Esfand"];
  let dismiss: (() => void) | null = null;

  const canonical = (year: number, month: number, day: number): string =>
    `${year}/${String(month).padStart(2, "0")}/${String(day).padStart(2, "0")}`;

  function daysInMonth(year: number, month: number): number {
    if (month <= 6) return 31;
    if (month <= 11) return 30;
    const start = I.jalaliToGregorian(year, 1, 1);
    const next = I.jalaliToGregorian(year + 1, 1, 1);
    return (Date.UTC(next[0], next[1] - 1, next[2]) - Date.UTC(start[0], start[1] - 1, start[2])) / 86400000 - 336;
  }

  function attach(input: HTMLInputElement, lang = "fa"): void {
    input.readOnly = true;
    input.setAttribute("aria-haspopup", "dialog");
    input.setAttribute("aria-label", I.tr("lbl_date", lang));
    input.classList.add("jalali-date-input");

    function open(): void {
      if (dismiss) dismiss();
      const original = I.parseDateInput(input.value).jalali_date.split("/").map(Number);
      let [year, month] = original;
      let layer = "days";
      const picker = document.createElement("div");
      picker.className = "jalali-calendar";
      picker.setAttribute("role", "dialog");
      picker.setAttribute("aria-label", I.tr("lbl_date", lang));
      picker.dir = lang === "fa" ? "rtl" : "ltr";
      document.body.appendChild(picker);
      input.setAttribute("aria-expanded", "true");

      const close = (): void => {
        picker.remove();
        input.setAttribute("aria-expanded", "false");
        document.removeEventListener("pointerdown", outside);
        document.removeEventListener("keydown", escape);
        dismiss = null;
      };
      const outside = (event: PointerEvent): void => {
        if (!picker.contains(event.target as Node) && event.target !== input) close();
      };
      const escape = (event: KeyboardEvent): void => {
        if (event.key === "Escape") {
          event.stopPropagation();
          close();
          input.focus();
        }
      };
      dismiss = close;
      document.addEventListener("pointerdown", outside);
      document.addEventListener("keydown", escape);

      const display = (value: number): string => lang === "fa" ? I.toPersianDigits(value) : String(value);
      function choose(day: number): void {
        input.value = canonical(year, month, day);
        input.dispatchEvent(new Event("input", { bubbles: true }));
        input.dispatchEvent(new Event("change", { bubbles: true }));
        close();
        input.focus();
      }

      function render(): void {
        const start = Math.max(1, year - year % 6);
        const months = lang === "fa" ? monthsFa : monthsEn;
        const title = layer === "days"
          ? `${months[month - 1]} ${display(year)}`
          : layer === "months"
            ? display(year)
            : `${display(start)} – ${display(start + 5)}`;
        picker.innerHTML = `<div class="jalali-calendar-header"><button type="button" data-nav="-1" aria-label="${I.tr("date_previous", lang)}">${lang === "fa" ? "→" : "←"}</button><button type="button" data-layer>${title}</button><button type="button" data-nav="1" aria-label="${I.tr("date_next", lang)}">${lang === "fa" ? "←" : "→"}</button></div><div class="jalali-calendar-grid ${layer}"></div><button type="button" class="chip-btn" data-today>${I.tr("btn_today", lang)}</button>`;
        const grid = picker.querySelector<HTMLDivElement>(".jalali-calendar-grid")!;

        function add(label: string, value: number, selected = false): void {
          const button = document.createElement("button");
          button.type = "button";
          button.textContent = label;
          button.dataset.value = String(value);
          if (selected) {
            button.className = "selected";
            button.setAttribute("aria-current", "date");
          }
          button.addEventListener("click", () => {
            if (layer === "days") choose(value);
            else if (layer === "months") {
              month = value;
              layer = "days";
              render();
            } else {
              year = value;
              layer = "months";
              render();
            }
          });
          grid.append(button);
        }

        if (layer === "days") {
          const weekdays = lang === "fa" ? ["ش", "ی", "د", "س", "چ", "پ", "ج"] : ["Sa", "Su", "Mo", "Tu", "We", "Th", "Fr"];
          weekdays.forEach((name) => {
            const span = document.createElement("span");
            span.textContent = name;
            grid.append(span);
          });
          const gregorian = I.jalaliToGregorian(year, month, 1);
          const offset = (new Date(Date.UTC(gregorian[0], gregorian[1] - 1, gregorian[2])).getUTCDay() + 1) % 7;
          for (let index = 0; index < offset; index++) grid.append(document.createElement("span"));
          for (let day = 1; day <= daysInMonth(year, month); day++) {
            add(display(day), day, year === original[0] && month === original[1] && day === original[2]);
          }
        } else if (layer === "months") {
          months.forEach((name, index) => add(name, index + 1, month === index + 1));
        } else {
          for (let value = start; value < start + 6; value++) add(display(value), value, value === year);
        }

        picker.querySelector<HTMLButtonElement>("[data-layer]")!.onclick = () => {
          layer = layer === "days" ? "months" : "years";
          render();
        };
        picker.querySelectorAll<HTMLButtonElement>("[data-nav]").forEach((button) => {
          button.onclick = () => {
            const delta = Number(button.dataset.nav);
            if (layer === "days") {
              month += delta;
              if (month < 1) {
                month = 12;
                year--;
              }
              if (month > 12) {
                month = 1;
                year++;
              }
            } else {
              year += delta * (layer === "years" ? 6 : 1);
            }
            year = Math.min(2999, Math.max(1, year));
            render();
          };
        });
        picker.querySelector<HTMLButtonElement>("[data-today]")!.onclick = () => {
          [year, month] = I.todayJalaliStr().split("/").map(Number);
          choose(Number(I.todayJalaliStr().split("/")[2]));
        };
      }

      render();
    }

    input.addEventListener("click", open);
    input.addEventListener("keydown", (event: KeyboardEvent) => {
      if (["Enter", " "].includes(event.key)) {
        event.preventDefault();
        open();
      }
    });
  }

  window.JalaliPicker = { attach, daysInMonth, close: () => { if (dismiss) dismiss(); } };
})();
