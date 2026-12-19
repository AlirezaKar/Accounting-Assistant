"use strict";

window.AppIcons = {
  svg(name) {
    return `<svg class="ui-icon" aria-hidden="true" focusable="false"><use href="/assets/ui-icons.svg?v=1.0#${name}"></use></svg>`;
  }
};
