// Decorative UI icons only; user-selected glyphs are rendered separately.
window.uiIcon = function uiIcon(name) {
  if (typeof name !== "string" || !/^[a-z-]+$/.test(name)) return "";
  return `<svg class="ui-icon" width="24" height="24" aria-hidden="true" focusable="false"><use href="assets/ui-icons.svg?v=1#${name}"/></svg>`;
};
