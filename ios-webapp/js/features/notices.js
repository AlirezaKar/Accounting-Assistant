"use strict";

(window.AccountingFeatures ??= {}).notices = function ({ escapeHtml, getLang, renderCurrentTab }) {
  const Store = window.AppStore;
  const { tr } = window.AppI18n;
  let pendingUndoDelete = null;
  let undoDeleteTimer = null;
  let undoExitTimer = null;

  function clearGlyph() {
    return '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="10.5"/><path d="M8.2 8.2l7.6 7.6M15.8 8.2l-7.6 7.6"/></svg>';
  }

  function noticeCloseHtml(label) {
    return `<button type="button" class="notice-close" aria-label="${escapeHtml(label)}" title="${escapeHtml(label)}">${clearGlyph()}</button>`;
  }

  function closeNotice(node) {
    if (!node) return;
    node.classList.add("is-closing");
    // Hide immediately for the reader; the fade is only cosmetic, and a re-render
    // later will not resurrect it because the notice stays hidden.
    const finish = () => {
      node.hidden = true;
      node.classList.remove("is-closing");
    };
    const reduced = typeof window.matchMedia === "function" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (reduced) finish();
    else setTimeout(finish, 140);
  }

  function bindNoticeCloses(root) {
    const scope = root && root.querySelectorAll ? root : document;
    scope.querySelectorAll("[data-notice]").forEach((node) => {
      if (node.dataset.noticeReady === "1") return;
      node.dataset.noticeReady = "1";
      // A notice that has text to show gets its own ✕ button when it was not
      // built with one (the markup of older renderers).
      if (!node.querySelector(".notice-close") && node.classList.contains("notice-inline")) {
        node.insertAdjacentHTML("beforeend", noticeCloseHtml(tr("btn_close", getLang())));
      }
      node.addEventListener("click", (event) => {
        const close = event.target && event.target.closest ? event.target.closest(".notice-close") : null;
        if (!close) return;
        event.preventDefault();
        event.stopPropagation();
        closeNotice(node);
      });
      node.addEventListener("keydown", (event) => {
        if (event.key === "Escape") {
          event.preventDefault();
          closeNotice(node);
        }
      });
    });
  }

  function showToast(msg) {
    const el = document.getElementById("iosToast");
    if (!el) return;
    const text = document.getElementById("iosToastText");
    if (text) text.textContent = msg;
    else el.textContent = msg;
    el.classList.add("show");
    clearTimeout(el._timer);
    el._timer = setTimeout(() => el.classList.remove("show"), 4200);
  }

  function hideToast() {
    const el = document.getElementById("iosToast");
    if (!el) return;
    clearTimeout(el._timer);
    el.classList.remove("show");
  }

  function hideUndoDelete() {
    if (undoDeleteTimer) clearTimeout(undoDeleteTimer);
    undoDeleteTimer = null;
    pendingUndoDelete = null;
    const banner = document.getElementById("undoBanner");
    const undoBtn = document.getElementById("btnUndoDelete");
    if (undoBtn) undoBtn.onclick = null;
    if (!banner || banner.hidden) return;
    const reduced = typeof window.matchMedia === "function" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (reduced) {
      banner.classList.remove("show", "leaving");
      banner.hidden = true;
      return;
    }
    // Glide up and out of the phone, then take it out of the layout.
    banner.classList.remove("show");
    banner.classList.add("leaving");
    clearTimeout(undoExitTimer);
    undoExitTimer = setTimeout(() => {
      banner.classList.remove("leaving");
      banner.hidden = true;
    }, 520);
  }

  function showUndoDelete(restore, lang) {
    const banner = document.getElementById("undoBanner");
    const text = document.getElementById("undoBannerText");
    const undoBtn = document.getElementById("btnUndoDelete");
    const closeBtn = document.getElementById("btnDismissUndo");
    const bar = document.getElementById("undoProgressBar");
    if (!banner || !text || !undoBtn || !closeBtn || !bar) {
      showToast(tr("toast_deleted", lang));
      return;
    }
    if (undoDeleteTimer) clearTimeout(undoDeleteTimer);
    pendingUndoDelete = restore;
    text.textContent = tr("toast_deleted", lang);
    undoBtn.textContent = tr("btn_undo", lang);
    closeBtn.setAttribute("aria-label", tr("btn_close", lang));
    clearTimeout(undoExitTimer);
    banner.hidden = false;
    banner.classList.remove("show", "leaving");
    bar.style.transition = "none";
    bar.style.width = "100%";
    void banner.offsetWidth;
    banner.classList.add("show");
    bar.style.transition = "width 3000ms linear";
    bar.style.width = "0%";
    undoBtn.onclick = async () => {
      const pending = pendingUndoDelete;
      hideUndoDelete();
      if (!pending) return;
      pending();
      try { await Store.flush(); } catch (_) {}
      showToast(tr("toast_restored", lang));
      renderCurrentTab();
    };
    closeBtn.onclick = hideUndoDelete;
    undoDeleteTimer = setTimeout(hideUndoDelete, 3000);
  }

  function bindToastClose() {
    const toastClose = document.getElementById("btnDismissToast");
    if (toastClose) {
      toastClose.addEventListener("click", (event) => {
        event.preventDefault();
        event.stopPropagation();
        hideToast();
      });
      const paintToastClose = () => {
        toastClose.setAttribute("aria-label", tr("btn_close", getLang()));
        toastClose.title = tr("btn_close", getLang());
        toastClose.innerHTML = clearGlyph();
      };
      paintToastClose();
      // The language button re-renders the page; re-letter the × with it.
      document.getElementById("btnLangToggle").addEventListener("click", () => setTimeout(paintToastClose, 0));
    }
  }

  return { bindNoticeCloses, bindToastClose, clearGlyph, showToast, showUndoDelete };
};
