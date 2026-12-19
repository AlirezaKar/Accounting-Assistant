"use strict";

(window.AccountingFeatures ??= {}).categoryReport = function ({
  bindGoTabs, drawDonut, escapeHtml, formatIsoShort, getLang, getMasked, money, pageHeadHtml,
  showFilteredTransactions, navigateToTab,
}) {

  const Store = window.AppStore;
  const {
    formatNumber, getAccountMeta, getCategoryMeta, getNecessityMeta, tr,
  } = window.AppI18n;

  // --- Category breakdown page (opened from the home donut) ----------------
  // The home card stays a glanceable ring; this page expands it into every
  // category with its share, amount, transaction count and per-category
  // averages, plus the general numbers for the same scope.
  const CHART_SCOPES = {
    expense: ["expense", "micro"],
    income: ["income"]
  };
  let chartScope = "expense";

  function getCategoryBreakdown(scope) {
    const types = CHART_SCOPES[scope] || CHART_SCOPES.expense;
    const rows = new Map();
    const byNecessity = {};
    const byAccount = {};
    const byMerchant = {};
    const months = new Set();
    let total = 0;
    let count = 0;
    let biggest = null;
    let minIso = "";
    let maxIso = "";

    for (const tx of Store.listTransactions()) {
      if (types.indexOf(tx.tx_type) < 0) continue;
      const amount = Number(tx.amount_toman) || 0;
      const catId = tx.category || "uncategorized";
      const row = rows.get(catId) || { id: catId, total: 0, count: 0, biggest: null };
      row.total += amount;
      row.count += 1;
      if (!row.biggest || amount > Number(row.biggest.amount_toman || 0)) row.biggest = tx;
      rows.set(catId, row);

      total += amount;
      count += 1;
      if (!biggest || amount > Number(biggest.amount_toman || 0)) biggest = tx;

      const nec = tx.necessity || "unset";
      byNecessity[nec] = (byNecessity[nec] || 0) + amount;
      const account = tx.account || "main_card";
      byAccount[account] = (byAccount[account] || 0) + amount;
      const merchant = String(tx.merchant || "").trim();
      if (merchant) byMerchant[merchant] = (byMerchant[merchant] || 0) + amount;

      const iso = tx.iso_date || "";
      if (iso) {
        if (!minIso || iso < minIso) minIso = iso;
        if (!maxIso || iso > maxIso) maxIso = iso;
        months.add(iso.slice(0, 7));
      }
    }

    const list = [...rows.values()].sort((a, b) => b.total - a.total);
    const topEntry = (map, formatter) => {
      const best = Object.entries(map).sort((a, b) => b[1] - a[1])[0];
      return best ? { value: best[0], amount: best[1], label: formatter ? formatter(best[0]) : best[0] } : null;
    };

    return {
      scope,
      list,
      total,
      count,
      avg: count ? total / count : 0,
      biggest,
      minIso,
      maxIso,
      monthCount: months.size,
      byNecessity,
      topAccount: topEntry(byAccount, (id) => getAccountMeta(id)),
      topMerchant: topEntry(byMerchant),
      busiest: [...list].sort((a, b) => b.count - a.count || b.total - a.total)[0] || null
    };
  }

  function renderCategoryChart(container) {
    const lang = getLang();
    const data = getCategoryBreakdown(chartScope);
    const isIncome = chartScope === "income";
    const entries = data.list.map((row) => {
      const meta = getCategoryMeta(row.id);
      return { id: row.id, value: row.total, color: meta.color, icon: meta.icon, label: meta[lang] || meta.fa };
    });

    const share = (value) => (data.total > 0 ? (value / data.total) * 100 : 0);
    const pctText = (value) => `${formatNumber(share(value).toFixed(1), lang, 1)}%`;
    const topCat = data.list[0];
    const topCatMeta = topCat ? getCategoryMeta(topCat.id) : null;

    const statTile = (key, value, sub, accent) => `
      <div class="chart-stat">
        <span class="chart-stat-label">${key}</span>
        <strong class="chart-stat-value nazanin-num"${accent ? ` style="color:${accent}"` : ""}>${value}</strong>
        ${sub ? `<span class="chart-stat-sub">${sub}</span>` : ""}
      </div>`;

    const catRows = data.list
      .map((row, index) => {
        const meta = getCategoryMeta(row.id);
        const rowAvg = row.count ? row.total / row.count : 0;
        const biggestTitle = row.biggest ? row.biggest.title : "";
        return `
          <div class="chart-cat-row" data-chart-row="${index}" style="--cat-color:${meta.color}">
            <div class="chart-cat-top">
              <span class="chart-cat-icon" aria-hidden="true">${meta.icon ? escapeHtml(meta.icon) : window.AppIcons.svg("pack")}</span>
              <span class="chart-cat-name">${escapeHtml(meta[lang] || meta.fa)}</span>
              <span class="chart-cat-count nazanin-num">${formatNumber(row.count, lang)} ${tr("donut_tx_unit", lang)}</span>
              <span class="chart-cat-share nazanin-num">${pctText(row.total)}</span>
            </div>
            <div class="chart-cat-bar" aria-hidden="true"><span style="width:${Math.max(share(row.total), 1.5)}%"></span></div>
            <div class="chart-cat-meta">
              <span><small>${tr("chart_col_amount", lang)}</small><strong class="nazanin-num">${money(row.total, lang)}</strong></span>
              <span><small>${tr("chart_col_avg", lang)}</small><strong class="nazanin-num">${money(rowAvg, lang)}</strong></span>
              <span class="chart-cat-biggest"><small>${tr("chart_col_biggest", lang)}</small><strong>${escapeHtml(biggestTitle || "—")}</strong><small class="nazanin-num">${row.biggest ? money(row.biggest.amount_toman, lang) : ""}</small></span>
            </div>
            <button type="button" class="chart-cat-open" data-chart-open="${escapeHtml(row.id)}">${tr("chart_view_txs", lang)}<span aria-hidden="true">${lang === "fa" ? " ‹" : " ›"}</span></button>
          </div>`;
      })
      .join("");

    // Any bucket that actually has money is listed, including "not set".
    const necessityRows = [...new Set(["essential", "optional", "savings", ...Object.keys(data.byNecessity)])]
      .filter((id) => (data.byNecessity[id] || 0) > 0 || id !== "savings")
      .map((id) => {
        const meta = getNecessityMeta(id);
        const amount = data.byNecessity[id] || 0;
        return `
          <div class="chart-detail-row">
            <span class="chart-detail-label"><span class="legend-dot" style="background:${meta.color}"></span>${escapeHtml(meta[lang] || meta.fa)}</span>
            <span class="chart-detail-value nazanin-num">${money(amount, lang)} <small>${pctText(amount)}</small></span>
          </div>`;
      })
      .join("");

    const generalRows = [
      data.count ? [tr("chart_range", lang), `${formatIsoShort(data.minIso, lang)} — ${formatIsoShort(data.maxIso, lang)}`] : null,
      data.monthCount ? [tr("chart_months", lang), `${formatNumber(data.monthCount, lang)} ${tr("chart_month_unit", lang)}`] : null,
      data.monthCount ? [tr("chart_monthly_avg", lang), money(data.total / data.monthCount, lang)] : null,
      data.topAccount ? [tr("chart_top_account", lang), `${escapeHtml(getAccountMeta(data.topAccount.value).icon || "")} ${escapeHtml(getAccountMeta(data.topAccount.value)[lang] || getAccountMeta(data.topAccount.value).fa || data.topAccount.value)}`] : null,
      data.topMerchant ? [tr("chart_top_merchant", lang), escapeHtml(data.topMerchant.value)] : null,
      data.biggest ? [tr("chart_biggest_tx", lang), `${escapeHtml(data.biggest.title)} · ${money(data.biggest.amount_toman, lang)}`] : null,
      data.busiest ? [tr("chart_busiest", lang), `${getCategoryMeta(data.busiest.id)[lang] || getCategoryMeta(data.busiest.id).fa} · ${formatNumber(data.busiest.count, lang)} ${tr("donut_tx_unit", lang)}`] : null
    ].filter(Boolean);

    const scopeButtons = ["expense", "income"]
      .map(
        (id) => `<button type="button" class="segmented-btn ${chartScope === id ? "active" : ""}" data-chart-scope="${id}" aria-pressed="${chartScope === id}">${tr(id === "income" ? "chart_scope_income" : "chart_scope_expense", lang)}</button>`
      )
      .join("");

    container.innerHTML = `
      ${pageHeadHtml({ title: tr("chart_page_title", lang), sub: tr("chart_page_sub", lang), backTo: "dashboard", lang })}

      <div class="segmented chart-scope-switch" role="group" aria-label="${tr("chart_page_title", lang)}">${scopeButtons}</div>

      ${
        data.count === 0
          ? `<div class="ios-card empty-state"><div class="empty-icon" aria-hidden="true">${window.AppIcons.svg("chart")}</div><h3>${tr("chart_empty_title", lang)}</h3><p>${tr("chart_empty_body", lang)}</p></div>`
          : `
      <div class="ios-card chart-ring-card">
        <div class="chart-ring-head">
          <div>
            <span class="chart-ring-label">${tr(isIncome ? "chart_total_income" : "chart_total_expense", lang)}</span>
            <strong class="chart-ring-total nazanin-num">${money(data.total, lang)}</strong>
          </div>
          <span class="chart-ring-count nazanin-num">${formatNumber(data.count, lang)} ${tr("donut_tx_unit", lang)}</span>
        </div>
        <div class="chart-ring-wrap">
          <svg viewBox="0 0 240 240" class="chart-ring" role="img" aria-label="${tr("chart_page_title", lang)}">
            ${drawDonut(entries, { center: 120, radius: 92, thickness: 30, sliceClass: "donut-slice" })}
          </svg>
          <div class="chart-ring-center">
            <small>${tr("chart_ring_center_label", lang)}</small>
            <strong class="nazanin-num">${topCat ? pctText(topCat.total) : "—"}</strong>
            <span>${topCatMeta ? `${escapeHtml(topCatMeta.icon || "")} ${escapeHtml(topCatMeta[lang] || topCatMeta.fa)}` : tr("empty_tx", lang)}</span>
          </div>
        </div>
        <p class="chart-ring-hint">${tr("chart_ring_hint", lang)}</p>
        <div class="chart-stat-grid">
          ${statTile(tr("chart_kpi_txs", lang), formatNumber(data.count, lang), tr("chart_kpi_txs_sub", lang))}
          ${statTile(tr("chart_kpi_categories", lang), formatNumber(data.list.length, lang), tr("chart_kpi_categories_sub", lang))}
          ${statTile(tr("chart_kpi_avg", lang), money(data.avg, lang), tr("chart_kpi_avg_sub", lang))}
          ${statTile(tr("chart_kpi_biggest", lang), topCatMeta ? escapeHtml(topCatMeta[lang] || topCatMeta.fa) : "—", topCat ? `${money(topCat.total, lang)} · ${pctText(topCat.total)}` : "", topCatMeta ? topCatMeta.color : "")}
        </div>
      </div>

      <div class="ios-card">
        <div class="card-header"><h3 class="card-title">${tr("chart_cat_list_title", lang)}</h3><span class="card-sub-pill nazanin-num">${formatNumber(data.list.length, lang)}</span></div>
        <div class="chart-cat-list">${catRows}</div>
      </div>

      <div class="ios-card">
        <div class="card-header"><h3 class="card-title">${tr("chart_general_title", lang)}</h3></div>
        <div class="chart-detail-list">${generalRows.map(([key, value]) => `<div class="chart-detail-row"><span class="chart-detail-label">${key}</span><span class="chart-detail-value nazanin-num">${value}</span></div>`).join("")}</div>
      </div>

      <div class="ios-card">
        <div class="card-header"><h3 class="card-title">${tr("analytics_by_nec", lang)}</h3></div>
        <div class="chart-detail-list">${necessityRows}</div>
      </div>`
      }
    `;

    bindGoTabs(container);

    container.querySelectorAll("[data-chart-scope]").forEach((btn) => {
      btn.addEventListener("click", () => {
        chartScope = btn.getAttribute("data-chart-scope");
        renderCategoryChart(container);
        container.scrollTop = 0;
      });
    });

    // Hovering/tapping a slice or a row lights both up, so the ring stays usable
    // even when the slices are thin.
    const slices = [...container.querySelectorAll(".donut-slice")];
    const rows = [...container.querySelectorAll("[data-chart-row]")];
    const highlight = (index) => {
      slices.forEach((slice, i) => slice.classList.toggle("is-active", i === index));
      rows.forEach((row, i) => row.classList.toggle("is-active", i === index));
    };
    slices.forEach((slice, index) => {
      slice.addEventListener("mouseenter", () => highlight(index));
      slice.addEventListener("click", () => highlight(index));
      slice.addEventListener("mouseleave", () => highlight(-1));
    });
    rows.forEach((row, index) => {
      row.addEventListener("mouseenter", () => highlight(index));
      row.addEventListener("mouseleave", () => highlight(-1));
      row.addEventListener("click", () => highlight(index));
    });

    // Each row can jump straight to that category's transactions.
    container.querySelectorAll("[data-chart-open]").forEach((btn) => {
      btn.addEventListener("click", (event) => {
        event.stopPropagation();
        showFilteredTransactions({
          tx_type: chartScope === "income" ? "income" : "expense",
          category: btn.getAttribute("data-chart-open"),
          account: "all",
          search: ""
        });
      });
    });
  }

  // Opens the breakdown page (pushed on top of Home so back returns there).
  function openCategoryChart() {
    navigateToTab("chart");
  }

  function renderReports(container) {
    const lang = getLang();
    const summary = Store.getSummary();
    const masked = getMasked();
    const totalExp = Math.max(summary.total_expense, 1);

    const catRows = Object.entries(summary.by_category)
      .sort((a, b) => b[1] - a[1])
      .map(([catId, amt]) => {
        const meta = getCategoryMeta(catId);
        const pct = Math.round((amt / totalExp) * 100);
        return `
          <div style="margin-bottom:13px;">
            <div style="display:flex;justify-content:space-between;gap:10px;font-size:12px;margin-bottom:7px;">
              <span>${escapeHtml(meta.icon)} <strong>${escapeHtml(meta[lang])}</strong></span>
              <span class="nazanin-num" style="font-weight:650;">${money(amt, lang)} (${formatNumber(pct, lang)}%)</span>
            </div>
            <div class="progress-track" style="margin:0;">
              <div style="height:100%;width:${pct}%;background:${meta.color};border-radius:999px;"></div>
            </div>
          </div>
        `;
      })
      .join("");

    const necRows = Object.entries(summary.by_necessity)
      .map(([necId, amt]) => {
        const meta = getNecessityMeta(necId);
        const pct = summary.total_expense > 0 ? Math.round((amt / totalExp) * 100) : 0;
        return `
          <div class="fx-row-card">
            <span><strong style="color:${meta.color}">${meta[lang]}</strong></span>
            <span class="nazanin-num"><strong>${money(amt, lang)}</strong> (${formatNumber(pct, lang)}%)</span>
          </div>
        `;
      })
      .join("");

    const accRows = Object.entries(summary.by_account)
      .map(([accId, st]) => {
        const meta = getAccountMeta(accId);
        return `
          <div class="fx-row-card">
            <div>
              <div class="fx-name">${escapeHtml(meta.icon)} ${escapeHtml(meta[lang])}</div>
              <div class="fx-rate-sub nazanin-num">
                ${masked ? "••••••" : `+${formatNumber(st.income, lang)} | -${formatNumber(st.expense, lang)}`}
              </div>
            </div>
            <div class="fx-equiv-val" style="color:${st.balance >= 0 ? "var(--income)" : "var(--expense)"}">
              ${money(st.balance, lang)}
            </div>
          </div>
        `;
      })
      .join("");

    container.innerHTML = `
      ${pageHeadHtml({ title: tr("reports_title", lang), sub: tr("reports_subtitle", lang), backTo: "more", lang })}

      <div class="ios-card">
        <div class="card-header">
          <h3 class="card-title">${tr("analytics_by_cat", lang)}</h3>
        </div>
        ${catRows || `<div style="color:var(--text-secondary)">${tr("empty_tx", lang)}</div>`}
      </div>

      <div class="ios-card">
        <div class="card-header">
          <h3 class="card-title">${tr("analytics_by_nec", lang)}</h3>
        </div>
        ${necRows}
      </div>

      <div class="ios-card">
        <div class="card-header">
          <h3 class="card-title">${tr("analytics_by_acc", lang)}</h3>
        </div>
        ${accRows}
      </div>
    `;

    bindGoTabs(container);
  }

  return {
    openCategoryChart, renderCategoryChart, renderReports,
  };
};
