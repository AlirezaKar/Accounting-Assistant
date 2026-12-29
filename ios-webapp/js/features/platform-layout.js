"use strict";

(window.AccountingFeatures ??= {}).platformLayout = function () {

  const keyboardField = 'textarea:not([readonly], [disabled]), input:not([readonly], [disabled], [type="checkbox"], [type="radio"], [type="range"], [type="color"], [type="file"], [type="button"], [type="submit"], [type="reset"], [type="hidden"], [type="image"]), [contenteditable]:not([contenteditable="false"])';
  const isZoomed = () => Math.abs((window.visualViewport?.scale || 1) - 1) > 0.01;

  // --- Keyboard-aware layout ----------------------------------------------
  // On a phone the on-screen keyboard does not resize the layout viewport: it
  // shrinks the *visual* viewport (and, on iOS, pans it). The shell is pinned to
  // the layout viewport, so before this ran, a focused field kept its position
  // underneath the keyboard and the sticky Save bar sat below it, out of reach -
  // you could not see what you were typing.
  //
  // So the shell (and an open sheet) are bound to the visual viewport while a
  // keyboard is up, and the dock steps aside to give the form the room. The
  // numbers come from visualViewport, which every browser the app targets
  // exposes; without it nothing changes and the old fixed layout stands.
  function initKeyboardViewport() {
    const vv = window.visualViewport;
    const root = document.documentElement;
    if (!vv || !root) return null;
    let frame = 0;
    let wasOpen = false;

    const measure = () => {
      frame = 0;
      const layoutHeight = window.innerHeight || root.clientHeight || 0;
      const visible = Math.round(vv.height || layoutHeight);
      const top = Math.max(0, Math.round(vv.offsetTop || 0));
      const keyboard = Math.max(0, Math.round(layoutHeight - visible - top));
      // 90px is the line between "the browser's own chrome moved" and "a
      // keyboard is covering the screen" - every phone keyboard is far taller.
      const open = !isZoomed() && keyboard > 90 && (wasOpen || Boolean(document.activeElement?.matches(keyboardField)));
      root.style.setProperty("--vv-height", `${visible}px`);
      root.style.setProperty("--vv-top", `${top}px`);
      root.style.setProperty("--kb-height", open ? `${keyboard}px` : "0px");
      document.body.classList.toggle("kb-open", open);
      if (open && !wasOpen) {
        // The field that opened the keyboard must be brought into the smaller
        // viewport by the scroller it lives in, not by the browser.
        keepFocusedFieldVisible();
      }
      wasOpen = open;
    };

    const schedule = () => {
      if (frame) return;
      frame = window.requestAnimationFrame ? window.requestAnimationFrame(measure) : setTimeout(measure, 16);
    };

    measure();
    vv.addEventListener("resize", schedule, { passive: true });
    vv.addEventListener("scroll", schedule, { passive: true });
    window.addEventListener("orientationchange", () => { wasOpen = false; setTimeout(measure, 250); }, { passive: true });
    return { measure, schedule };
  }

  // Scrolls the focused control into the middle of whatever scrolls it (the
  // sheet or the page), so the caret is never just under the keyboard edge.
  function keepFocusedFieldVisible() {
    const active = document.activeElement;
    if (isZoomed() || !document.body.classList.contains("kb-open") || !active?.matches(keyboardField)) return;
    const scroller = active.closest(".ios-sheet") || active.closest(".ios-content");
    if (!scroller) return;
    const viewport = window.visualViewport;
    const box = active.getBoundingClientRect();
    const top = viewport ? viewport.offsetTop : 0;
    const height = viewport ? viewport.height : window.innerHeight;
    const bounds = scroller.getBoundingClientRect();
    const margin = 12;
    const above = Math.max(top, bounds.top) + margin;
    const below = Math.min(top + height, bounds.bottom) - margin;
    if (below <= above) return;
    // Only move as much as needed; never recenter a field that is visible.
    if (box.top < above) scroller.scrollTop += box.top - above;
    else if (box.bottom > below) scroller.scrollTop += Math.min(box.bottom - below, box.top - above);
  }

  // While a field has focus, everything that can move it (the keyboard sliding
  // in, the user scrolling, the form re-rendering) goes through this one check.
  function installKeyboardFieldTracking() {
    let timer = 0;
    const refocus = () => {
      clearTimeout(timer);
      timer = setTimeout(keepFocusedFieldVisible, 120);
    };
    document.addEventListener("focusin", (event) => {
      if (event.target?.matches(keyboardField)) refocus();
    });
    document.addEventListener("focusout", () => clearTimeout(timer), { passive: true });
    const vv = window.visualViewport;
    if (vv) vv.addEventListener("resize", refocus, { passive: true });
  }

  // The phone layout scrolls inside the content pane. Reset the document if
  // Safari pans it after the keyboard has already closed.
  function lockDocumentScroll() {
    const desktop = window.matchMedia?.("(min-width: 600px)");
    const reset = () => {
      if (desktop?.matches || isZoomed()) return;
      // With a keyboard up the visual viewport is panned on purpose; snapping it
      // back would drag the focused field out of sight.
      if (document.body.classList.contains("kb-open")) return;
      const scrolled = window.scrollY || window.pageYOffset || 0;
      const docEl = document.documentElement;
      if (scrolled || (docEl && docEl.scrollTop) || (document.body && document.body.scrollTop)) {
        window.scrollTo(0, 0);
        if (docEl) docEl.scrollTop = 0;
        if (document.body) document.body.scrollTop = 0;
      }
    };
    reset();
    window.addEventListener("scroll", reset, { passive: true });
    document.addEventListener("focusout", () => setTimeout(reset, 60), { passive: true });
    document.addEventListener("orientationchange", () => setTimeout(reset, 200), { passive: true });
    if (window.visualViewport) {
      window.visualViewport.addEventListener("scroll", reset, { passive: true });
    }
  }

  return {
    initKeyboardViewport, installKeyboardFieldTracking, lockDocumentScroll,
  };
};
