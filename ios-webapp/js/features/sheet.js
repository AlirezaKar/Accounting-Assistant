"use strict";

(window.AccountingFeatures ??= {}).sheet = function () {
  const backdrop = document.getElementById("txModalBackdrop");
  const sheet = document.getElementById("txModalSheet");
  const shell = document.querySelector(".app-shell");
  const focusable = 'button:not(:disabled), input:not(:disabled):not([type="hidden"]), select:not(:disabled), textarea:not(:disabled), a[href], summary, [tabindex="0"]';
  let dismiss;
  let returnFocus;

  function openSheet({ className, onDismiss = closeSheet } = {}) {
    if (!dismiss) returnFocus = document.activeElement;
    dismiss = onDismiss;
    backdrop.classList.add("open");
    if (className) backdrop.classList.add(className);
    shell.inert = true;
    queueMicrotask(() => {
      if (!dismiss) return;
      const title = sheet.querySelector("h2, h3");
      if (title) {
        title.id ||= "activeSheetTitle";
        sheet.setAttribute("aria-labelledby", title.id);
      }
      if (!sheet.contains(document.activeElement)) sheet.focus({ preventScroll: true });
    });
  }

  function closeSheet() {
    dismiss = null;
    window.JalaliPicker.close();
    backdrop.classList.remove("open", "sms-dialog-open");
    sheet.classList.remove("has-sticky-actions", "is-stuck");
    sheet.removeAttribute("aria-labelledby");
    shell.inert = false;
    returnFocus?.focus({ preventScroll: true });
    returnFocus = null;
  }

  function bindSheet() {
    backdrop.addEventListener("click", (event) => {
      if (event.target === backdrop) dismiss?.();
    });
    sheet.addEventListener("keydown", (event) => {
      if (event.defaultPrevented || !dismiss) return;
      if (event.key === "Escape") {
        event.preventDefault();
        dismiss();
      } else if (event.key === "Tab") {
        const controls = [...sheet.querySelectorAll(focusable)].filter((element) => element.getClientRects().length);
        const first = controls[0];
        const last = controls.at(-1);
        const active = document.activeElement;
        if (!first || (event.shiftKey ? active === first || active === sheet : active === last)) {
          event.preventDefault();
          (event.shiftKey ? last || sheet : first || sheet).focus();
        }
      }
    });
  }

  return { bindSheet, closeSheet, openSheet };
};
