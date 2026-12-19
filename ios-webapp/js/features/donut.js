"use strict";

(window.AccountingFeatures ??= {}).donut = function ({ escapeHtml, money }) {
  const { formatNumber, getCategoryMeta, tr } = window.AppI18n;

  // --- SVG Donut Helper ---
  // drawDonut() renders one ring; callers decide what the slices mean. Slices
  // carry data-donut-index so the detail page can light them up on hover/tap.
  const DONUT_GEOMETRY = { size: 240, center: 120, radius: 92, thickness: 30 };

  function drawDonut(entries, options = {}) {
    const { center = DONUT_GEOMETRY.center, radius = DONUT_GEOMETRY.radius, thickness = DONUT_GEOMETRY.thickness, sliceClass = "" } = options;
    const circumference = 2 * Math.PI * radius;
    const total = entries.reduce((acc, entry) => acc + (Number(entry.value) || 0), 0);
    if (total <= 0) return "";
    let offset = 0;
    return entries
      .map((entry, index) => {
        const value = Number(entry.value) || 0;
        if (value <= 0) return "";
        const dash = (value / total) * circumference;
        // A hairline gap keeps neighbouring slices readable at small sizes.
        const gap = entries.length > 1 ? Math.min(1.5, dash * 0.08) : 0;
        const circle = `<circle cx="${center}" cy="${center}" r="${radius}" fill="none" stroke="${entry.color}" stroke-width="${thickness}" stroke-dasharray="${Math.max(dash - gap, 0.5)} ${circumference}" stroke-dashoffset="${-offset}" transform="rotate(-90 ${center} ${center})" ${sliceClass ? `class="${sliceClass}"` : ""} data-donut-index="${index}"><title>${escapeHtml(entry.label)}</title></circle>`;
        offset += dash;
        return circle;
      })
      .join("");
  }

  function buildDonutSvg(byCategory, lang, options = {}) {
    const entries = Object.entries(byCategory)
      .map(([catId, value]) => {
        const meta = getCategoryMeta(catId);
        return { id: catId, value: Number(value) || 0, color: meta.color, icon: meta.icon, label: meta[lang] || meta.fa };
      })
      .sort((a, b) => b.value - a.value);
    const total = entries.reduce((acc, entry) => acc + entry.value, 0);
    if (total <= 0) {
      return `<div style="color:var(--text-secondary);font-size:13px;padding:12px 0;">${tr("empty_tx", lang)}</div>`;
    }
    // The compact home card keeps the short legend; the detail page passes
    // `full` to list every category with its share, amount and transaction count.
    const legendCount = options.full ? entries.length : 6;
    const counts = options.counts || {};
    const withCounts = Boolean(options.counts);
    const legendRows = entries
      .slice(0, legendCount)
      .map((entry) => {
        const pct = (entry.value / total) * 100;
        const count = counts[entry.id] || 0;
        return `
          <div class="legend-item">
            <span class="legend-name">
              <span class="legend-dot" style="background:${entry.color}"></span>
              <span>${escapeHtml(entry.icon)} ${escapeHtml(entry.label)}</span>
            </span>
            <strong class="nazanin-num">${formatNumber(pct, lang, 1)}%</strong>
            ${
              withCounts
                ? `<span class="legend-meta nazanin-num">${money(entry.value, lang)} · ${formatNumber(count, lang)} ${tr("donut_tx_unit", lang)}</span>`
                : ""
            }
          </div>
        `;
      })
      .join("");

    return `
      <div class="donut-container">
        <div class="donut-svg-wrap">
          <svg viewBox="0 0 120 120" width="125" height="125" role="img" aria-label="${tr("chart_cat_title", lang)}">
            ${drawDonut(entries, { center: 60, radius: 44, thickness: 18 })}
          </svg>
        </div>
        <div class="donut-legend${withCounts ? " donut-legend-detailed" : ""}">
          ${legendRows}
          ${
            entries.length > legendCount
              ? `<div class="legend-more nazanin-num">${tr("chart_more_cats", lang).replace("{n}", formatNumber(entries.length - legendCount, lang))}</div>`
              : ""
          }
        </div>
      </div>
    `;
  }

  return { buildDonutSvg, drawDonut };
};
