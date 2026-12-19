"use strict";

(window.AccountingFeatures ??= {}).weeklyReview = function ({
  bindGoTabs, bindTxItemButtons, buildTxCardHtml, drawDonut, escapeHtml, getLang, money,
  openTransactionModal, pad2, pageHeadHtml, navigateToTab, todayIso, tutorialIconSvg,
}) {

  const Store = window.AppStore;
  const {
    formatDateDisplay, formatNumber, getCategoryMeta, tr,
  } = window.AppI18n;

  // --- Weekly overview page (opened from Home) -----------------------------
  // One page for a single week: every transaction of that week, the money moved
  // into goals, income vs. expense charts, a tutorial-style review, a plain
  // rule-based plan for next week, and an evaluation of the week before. No
  // AI is involved - every sentence is derived from the numbers on the page.
  const WEEK_DAYS = {
    fa: ["شنبه", "یکشنبه", "دوشنبه", "سه‌شنبه", "چهارشنبه", "پنجشنبه", "جمعه"],
    en: ["Sat", "Sun", "Mon", "Tue", "Wed", "Thu", "Fri"]
  };
  // Column labels under the daily bars (one letter/three letters per day).
  const WEEK_DAY_SHORT = {
    fa: ["ش", "ی", "د", "س", "چ", "پ", "ج"],
    en: ["Sat", "Sun", "Mon", "Tue", "Wed", "Thu", "Fri"]
  };
  let weekOffset = 0;

  function isoAddDays(iso, days) {
    const [y, m, d] = String(iso || "").split("-").map(Number);
    if (!y || !m || !d) return iso;
    const date = new Date(y, m - 1, d);
    date.setDate(date.getDate() + Number(days || 0));
    return `${date.getFullYear()}-${pad2(date.getMonth() + 1)}-${pad2(date.getDate())}`;
  }

  // Weeks run Saturday → Friday. Offsets are relative to the current week:
  // 0 = this week, -1 = last week.
  function weekRange(offset = 0) {
    const today = todayIso();
    const [y, m, d] = today.split("-").map(Number);
    const sinceSaturday = (new Date(y, m - 1, d).getDay() + 1) % 7;
    const start = isoAddDays(today, -sinceSaturday + Number(offset || 0) * 7);
    return { start, end: isoAddDays(start, 6) };
  }

  function weekDayIndex(iso) {
    const [y, m, d] = String(iso || "").split("-").map(Number);
    if (!y || !m || !d) return 0;
    return (new Date(y, m - 1, d).getDay() + 1) % 7;
  }

  function weekCatLabel(catId, lang) {
    const meta = getCategoryMeta(catId);
    return meta[lang] || meta.fa;
  }

  function getWeekStats(offset = 0) {
    const { start, end } = weekRange(offset);
    const inRange = (iso) => Boolean(iso) && iso >= start && iso <= end;
    const txs = Store.listTransactions().filter((tx) => inRange(tx.iso_date));
    const byCategory = {};
    const byIncomeCategory = {};
    const byNecessity = {};
    const days = WEEK_DAYS.fa.map(() => ({ income: 0, expense: 0, count: 0 }));
    let income = 0;
    let expense = 0;
    let microCount = 0;
    let biggest = null;

    for (const tx of txs) {
      const amount = Number(tx.amount_toman) || 0;
      const dayIndex = weekDayIndex(tx.iso_date);
      days[dayIndex].count += 1;
      if (tx.tx_type === "income") {
        income += amount;
        days[dayIndex].income += amount;
        const cat = tx.category || "uncategorized";
        byIncomeCategory[cat] = (byIncomeCategory[cat] || 0) + amount;
      } else {
        expense += amount;
        days[dayIndex].expense += amount;
        if (tx.tx_type === "micro") microCount += 1;
        const cat = tx.category || "uncategorized";
        byCategory[cat] = (byCategory[cat] || 0) + amount;
        const nec = tx.necessity || "unset";
        byNecessity[nec] = (byNecessity[nec] || 0) + amount;
        if (!biggest || amount > biggest.amount) biggest = { amount, title: tx.title };
      }
    }

    // Money moved into goals during this week (goal entries carry their own date).
    const goalRows = [];
    let goalTotal = 0;
    for (const goal of Store.listGoals()) {
      const allEntries = Array.isArray(goal.entries) ? goal.entries : [];
      const entries = allEntries.filter((entry) => inRange(entry.iso_date));
      if (!entries.length) continue;
      const amount = entries.reduce((acc, entry) => acc + (Number(entry.amount_toman) || 0), 0);
      const saved = allEntries.reduce((acc, entry) => acc + (Number(entry.amount_toman) || 0), 0);
      goalTotal += amount;
      goalRows.push({
        id: goal.id,
        title: goal.title,
        icon: goal.icon || "◎",
        color: goal.color || "#27765b",
        amount,
        count: entries.length,
        saved,
        target: Number(goal.target_toman) || 0
      });
    }
    goalRows.sort((a, b) => b.amount - a.amount);

    const sortedCats = Object.entries(byCategory).sort((a, b) => b[1] - a[1]);
    const busiestDay = days.reduce((best, day, index) => (day.expense > days[best].expense ? index : best), 0);
    const inflowDays = days.filter((day) => day.count > 0).length;
    return {
      offset,
      start,
      end,
      txs,
      count: txs.length,
      income,
      expense,
      net: income - expense,
      savingsRate: income > 0 ? ((income - expense) / income) * 100 : 0,
      byCategory,
      byIncomeCategory,
      byNecessity,
      sortedCats,
      days,
      microCount,
      biggest,
      goalRows,
      goalTotal,
      totalFlow: income + expense,
      busiestDay,
      calmDays: days.filter((day) => day.expense === 0).length,
      activeDays: inflowDays
    };
  }

  function weekRangeLabel(stats, lang) {
    if (lang === "fa") return `${formatDateDisplay(stats.start, "", "fa")} تا ${formatDateDisplay(stats.end, "", "fa")}`;
    return `${stats.start} – ${stats.end}`;
  }

  // Placeholder-aware translator for the sentences below.
  function weekFill(key, vars, lang) {
    let out = tr(key, lang);
    Object.keys(vars || {}).forEach((name) => {
      out = out.split(`{${name}}`).join(vars[name]);
    });
    return out;
  }

  // The review reads like the onboarding walkthrough: an icon badge, a short
  // title and a plain sentence about what the numbers say.
  function weekReviewSteps(stats, lang) {
    const steps = [];
    if (!stats.count) return steps;
    steps.push({
      icon: "list",
      title: tr("week_step_summary_title", lang),
      body: weekFill("week_step_summary_body", {
        n: formatNumber(stats.count, lang),
        income: money(stats.income, lang),
        expense: money(stats.expense, lang),
        net: money(stats.net, lang)
      }, lang)
    });
    if (stats.sortedCats.length) {
      const [catId, amount] = stats.sortedCats[0];
      const share = stats.expense > 0 ? (amount / stats.expense) * 100 : 0;
      steps.push({
        icon: "grid",
        title: tr("week_step_spend_title", lang),
        body: weekFill("week_step_spend_body", {
          cat: escapeHtml(weekCatLabel(catId, lang)),
          amount: money(amount, lang),
          pct: `${formatNumber(share.toFixed(0), lang)}%`,
          biggest: escapeHtml(stats.biggest ? stats.biggest.title || tr("tx_untitled", lang) : "—")
        }, lang)
      });
    }
    steps.push({
      icon: "welcome",
      title: tr("week_step_habits_title", lang),
      body: weekFill("week_step_habits_body", {
        day: WEEK_DAYS[lang][stats.busiestDay],
        amount: money(stats.days[stats.busiestDay].expense, lang),
        calm: formatNumber(stats.calmDays, lang),
        micro: formatNumber(stats.microCount, lang),
        n: formatNumber(stats.count, lang)
      }, lang)
    });
    steps.push({
      icon: "target",
      title: tr("week_step_goals_title", lang),
      body: stats.goalTotal > 0
        ? weekFill("week_step_goals_body", { amount: money(stats.goalTotal, lang), count: formatNumber(stats.goalRows.reduce((acc, row) => acc + row.count, 0), lang) }, lang)
        : tr("week_step_goals_none", lang)
    });
    return steps;
  }

  // Plain rules, no model: each recommendation is a sentence the numbers justify.
  function weekRecommendations(stats, lang) {
    const out = [];
    if (!stats.count) {
      out.push(tr("week_rec_start", lang));
      return out;
    }
    // A cap that actually constrains: 85% of income, but never far above what
    // this week really cost, so the advice stays concrete.
    const plannedSpend = stats.income > 0
      ? Math.min(Math.round(stats.income * 0.85), Math.round(stats.expense * 1.1) || Math.round(stats.income * 0.85))
      : Math.round(stats.expense * 0.9);
    if (stats.income === 0) {
      out.push(weekFill("week_rec_no_income", { cap: money(Math.round(stats.expense * 0.9), lang) }, lang));
    } else if (stats.expense > stats.income) {
      out.push(weekFill("week_rec_overspend", { over: money(stats.expense - stats.income, lang), cap: money(plannedSpend, lang) }, lang));
    } else if (stats.savingsRate >= 15) {
      out.push(weekFill("week_rec_good", { amount: money(Math.round(stats.income * 0.1), lang) }, lang));
    } else {
      out.push(weekFill("week_rec_trim", { amount: money(Math.round(stats.expense * 0.9), lang) }, lang));
    }
    if (stats.sortedCats.length && stats.expense > 0) {
      const [catId, amount] = stats.sortedCats[0];
      const share = (amount / stats.expense) * 100;
      if (share >= 25) {
        out.push(weekFill("week_rec_cut_top", {
          cat: escapeHtml(weekCatLabel(catId, lang)),
          cap: money(Math.round(amount * 0.85), lang),
          pct: `${formatNumber(share.toFixed(0), lang)}%`
        }, lang));
      }
    }
    if (stats.goalTotal === 0 && stats.income > 0) {
      out.push(weekFill("week_rec_goal", { amount: money(Math.round(stats.income * 0.1), lang) }, lang));
    }
    if (stats.microCount >= 4) {
      out.push(weekFill("week_rec_micro", {
        n: formatNumber(stats.microCount, lang),
        amount: money(Math.round((stats.expense / Math.max(stats.count, 1)) * 2), lang)
      }, lang));
    }
    out.push(weekFill("week_rec_daily_cap", { amount: money(Math.round(plannedSpend / 7), lang), total: money(plannedSpend, lang) }, lang));
    return out.slice(0, 4);
  }

  function weekPrevInsight(stats, prev, lang) {
    if (!prev || (prev.count === 0 && prev.goalTotal === 0)) return null;
    let body = "";
    let pct = 0;
    if (prev.expense > 0 && stats.expense > 0) {
      const diff = ((stats.expense - prev.expense) / prev.expense) * 100;
      pct = Math.abs(diff);
      const pctText = `${formatNumber(pct.toFixed(0), lang)}%`;
      if (diff > 5) body = weekFill("week_prev_more", { expense: money(prev.expense, lang), pct: pctText }, lang);
      else if (diff < -5) body = weekFill("week_prev_less", { expense: money(prev.expense, lang), pct: pctText }, lang);
      else body = weekFill("week_prev_same", { expense: money(prev.expense, lang) }, lang);
    } else if (stats.expense > 0) {
      body = weekFill("week_prev_no_spend", { expense: money(stats.expense, lang) }, lang);
    } else {
      body = weekFill("week_prev_same", { expense: money(prev.expense, lang) }, lang);
    }
    const verdictKey = stats.savingsRate >= 15 ? "week_prev_verdict_good" : stats.savingsRate >= 0 ? "week_prev_verdict_ok" : "week_prev_verdict_attention";
    return { body, verdict: tr(verdictKey, lang), tone: stats.savingsRate >= 15 ? "good" : stats.savingsRate >= 0 ? "ok" : "attention", prev };
  }

  function renderWeeklyOverview(container) {
    const lang = getLang();
    const stats = getWeekStats(weekOffset);
    const prev = getWeekStats(weekOffset - 1);
    const prevInsight = weekPrevInsight(stats, prev, lang);
    const days = WEEK_DAYS[lang];
    const rangeLabel = weekRangeLabel(stats, lang);
    const isCurrentWeek = weekOffset === 0;
    const weekTitle = isCurrentWeek ? tr("week_current_label", lang) : weekRangeLabel(stats, lang);

    const maxDay = Math.max(1, ...stats.days.map((day) => Math.max(day.income, day.expense)));
    const barHeight = (value) => (value <= 0 ? 0 : Math.max((value / maxDay) * 100, 4));
    const shareOf = (value, total) => (total > 0 ? (value / total) * 100 : 0);

    const dayBars = stats.days
      .map((day, index) => `
        <div class="week-bar-col" title="${escapeHtml(weekFill("week_chart_day_tip", { day: days[index], expense: money(day.expense, lang), income: money(day.income, lang) }, lang))}">
          <div class="week-bar-pair">
            <span class="week-bar inc" style="height:${barHeight(day.income)}%"></span>
            <span class="week-bar exp" style="height:${barHeight(day.expense)}%"></span>
          </div>
          <span class="week-bar-day">${WEEK_DAY_SHORT[lang][index]}</span>
        </div>`)
      .join("");

    const catEntries = stats.sortedCats.map(([catId, value]) => {
      const meta = getCategoryMeta(catId);
      return { id: catId, value, color: meta.color, icon: meta.icon, label: meta[lang] || meta.fa };
    });
    const catLegend = catEntries
      .map((entry) => `
        <div class="week-cat-row">
          <span class="week-cat-name"><span class="legend-dot" style="background:${entry.color}"></span>${escapeHtml(entry.icon || "")} ${escapeHtml(entry.label)}</span>
          <span class="week-cat-amount nazanin-num">${money(entry.value, lang)}<small>${formatNumber(shareOf(entry.value, stats.expense), lang, 0)}%</small></span>
        </div>`)
      .join("");

    // Bar chart of the spending categories: same numbers as the ring, read as
    // lengths instead of angles.
    const catBars = catEntries
      .map((entry) => `
        <div class="week-cat-row week-cat-row-bar">
          <span class="week-cat-name"><span class="legend-dot" style="background:${entry.color}"></span>${escapeHtml(entry.icon || "")} ${escapeHtml(entry.label)}</span>
          <span class="week-cat-bar" aria-hidden="true"><small style="width:${Math.max(shareOf(entry.value, stats.expense), 2)}%;background:${entry.color}"></small></span>
          <span class="week-cat-amount nazanin-num">${money(entry.value, lang)}</span>
        </div>`)
      .join("");

    // Daily balance, drawn as bars around a zero line: up for a surplus, down
    // for a deficit.
    const maxNet = Math.max(1, ...stats.days.map((day) => Math.abs(day.income - day.expense)));
    const netBars = stats.days
      .map((day, index) => {
        const net = day.income - day.expense;
        const size = net === 0 ? 0 : Math.max((Math.abs(net) / maxNet) * 50, 3);
        return `
          <div class="week-bar-col" title="${escapeHtml(days[index])} · ${money(net, lang)}">
            <div class="week-net-track">
              ${net === 0 ? "" : `<span class="week-net-bar ${net > 0 ? "pos" : "neg"}" style="height:${size}%"></span>`}
            </div>
            <span class="week-bar-day">${WEEK_DAY_SHORT[lang][index]}</span>
          </div>`;
      })
      .join("");

    const incomeRows = Object.entries(stats.byIncomeCategory)
      .sort((a, b) => b[1] - a[1])
      .map(([catId, value]) => {
        const meta = getCategoryMeta(catId);
        return `
          <div class="week-cat-row">
            <span class="week-cat-name">${escapeHtml(meta[lang] || meta.fa)}</span>
            <span class="week-cat-bar" aria-hidden="true"><small style="width:${Math.max(shareOf(value, stats.income), 2)}%"></small></span>
            <span class="week-cat-amount nazanin-num">${money(value, lang)}</span>
          </div>`;
      })
      .join("");

    const goalRows = stats.goalRows
      .map((row) => {
        const pct = row.target > 0 ? Math.min(Math.round((row.saved / row.target) * 100), 100) : 0;
        return `
          <div class="week-goal-row">
            <div class="week-goal-top">
              <span class="week-goal-name"><span class="week-goal-icon" style="background:${row.color}22;color:${row.color}">${escapeHtml(row.icon)}</span>${escapeHtml(row.title)}</span>
              <strong class="nazanin-num" style="color:var(--income)">+${money(row.amount, lang)}</strong>
            </div>
            <div class="progress-track"><div class="progress-fill" style="width:${pct}%"></div></div>
            <span class="week-goal-meta nazanin-num">${weekFill("week_goals_row_meta", { saved: money(row.saved, lang), target: money(row.target, lang), pct: `${formatNumber(pct, lang)}%` }, lang)}</span>
          </div>`;
      })
      .join("");

    // Every transaction of the week, grouped by day, same cards as the list page.
    const grouped = new Map();
    stats.txs.forEach((tx) => {
      const key = tx.iso_date || "";
      if (!grouped.has(key)) grouped.set(key, []);
      grouped.get(key).push(tx);
    });
    const txGroups = [...grouped.entries()]
      .sort((a, b) => (a[0] < b[0] ? 1 : -1))
      .map(([iso, items]) => `
        <div class="day-label"><span>${formatDateDisplay(iso, "", lang)}</span><span class="nazanin-num">${formatNumber(items.length, lang)}</span></div>
        <div class="ios-card tx-group-card"><div class="tx-list">${items.map((tx) => buildTxCardHtml(tx, lang, true)).join("")}</div></div>`)
      .join("");

    const reviewSteps = weekReviewSteps(stats, lang);
    const recommendations = weekRecommendations(stats, lang);

    const reviewHtml = reviewSteps.length
      ? `<div class="week-review-list">${reviewSteps
          .map((step) => `
            <div class="week-step">
              <span class="week-step-badge">${tutorialIconSvg(step.icon)}</span>
              <div class="week-step-text"><strong>${escapeHtml(step.title)}</strong><p>${step.body}</p></div>
            </div>`)
          .join("")}</div>`
      : `<p class="week-muted">${tr("week_review_empty", lang)}</p>`;

    container.innerHTML = `
      ${pageHeadHtml({ title: tr("week_page_title", lang), sub: rangeLabel, backTo: "dashboard", lang })}

      <div class="week-nav" role="group" aria-label="${tr("week_page_title", lang)}">
        <button type="button" class="week-nav-btn" data-week-nav="-1" aria-label="${tr("week_nav_prev", lang)}">${window.AppIcons.svg("back")} ${tr("week_nav_prev", lang)}</button>
        <span class="week-nav-label nazanin-num">${weekTitle}</span>
        <button type="button" class="week-nav-btn" data-week-nav="1" aria-label="${tr("week_nav_next", lang)}" ${isCurrentWeek ? "disabled" : ""}>${tr("week_nav_next", lang)} ${lang === "fa" ? "‹" : "›"}</button>
      </div>

      ${
        stats.count === 0
          ? `<div class="ios-card empty-state">
              <div class="empty-icon" aria-hidden="true">${window.AppIcons.svg("receipt")}</div>
              <h3>${tr("week_empty_title", lang)}</h3>
              <p>${tr("week_empty_body", lang)}</p>
              <div class="empty-actions"><button type="button" class="btn-primary btn-compact" id="btnWeekAddTx">${tr("week_empty_btn", lang)}</button></div>
            </div>`
          : `
      <div class="ios-card week-hero">
        <div class="week-hero-top">
          <div>
            <span class="week-hero-label">${tr("week_net", lang)}</span>
            <strong class="week-hero-net nazanin-num" style="color:${stats.net >= 0 ? "var(--income)" : "var(--expense)"}">${money(stats.net, lang)}</strong>
          </div>
          <span class="card-sub-pill nazanin-num">${formatNumber(stats.count, lang)} ${tr("donut_tx_unit", lang)}</span>
        </div>
        <div class="week-flow-bar" aria-hidden="true">
          <span class="week-flow-inc" style="width:${Math.max(shareOf(stats.income, stats.totalFlow), stats.income > 0 ? 2 : 0)}%"></span>
          <span class="week-flow-exp" style="width:${Math.max(shareOf(stats.expense, stats.totalFlow), stats.expense > 0 ? 2 : 0)}%"></span>
        </div>
        <div class="week-kpi-grid">
          <div class="week-kpi"><span>${tr("kpi_income", lang)}</span><strong class="nazanin-num" style="color:var(--income)">${money(stats.income, lang)}</strong></div>
          <div class="week-kpi"><span>${tr("kpi_expense", lang)}</span><strong class="nazanin-num" style="color:var(--expense)">${money(stats.expense, lang)}</strong></div>
          <div class="week-kpi"><span>${tr("week_goals_total", lang)}</span><strong class="nazanin-num" style="color:var(--accent)">${money(stats.goalTotal, lang)}</strong></div>
          <div class="week-kpi"><span>${tr("kpi_savings_rate", lang)}</span><strong class="nazanin-num">${formatNumber(stats.savingsRate.toFixed(1), lang, 1)}%</strong></div>
        </div>
      </div>

      <div class="ios-card">
        <div class="card-header">
          <h3 class="card-title">${tr("week_chart_title", lang)}</h3>
          <span class="week-legend-inline"><span class="legend-dot" style="background:var(--income)"></span>${tr("week_legend_income", lang)}<span class="legend-dot" style="background:var(--expense)"></span>${tr("week_legend_expense", lang)}</span>
        </div>
        <div class="week-bars" role="img" aria-label="${tr("week_chart_title", lang)}">${dayBars}</div>
      </div>

      <div class="ios-card">
        <div class="card-header">
          <h3 class="card-title">${tr("week_net_chart_title", lang)}</h3>
          <span class="week-legend-inline"><span class="legend-dot" style="background:var(--income)"></span>${tr("week_net_pos", lang)}<span class="legend-dot" style="background:var(--expense)"></span>${tr("week_net_neg", lang)}</span>
        </div>
        <div class="week-bars week-bars-net" role="img" aria-label="${tr("week_net_chart_title", lang)}">${netBars}</div>
      </div>

      <div class="ios-card">
        <div class="card-header">
          <h3 class="card-title">${tr("week_expense_split", lang)}</h3>
          <span class="card-sub-pill nazanin-num">${money(stats.expense, lang)}</span>
        </div>
        ${
          catEntries.length
            ? `<div class="week-donut-row">
                <div class="week-donut-col">
                  <div class="week-donut">
                    <svg viewBox="0 0 240 240" role="img" aria-label="${tr("week_expense_split", lang)}">${drawDonut(catEntries, { center: 120, radius: 92, thickness: 30, sliceClass: "donut-slice" })}</svg>
                  </div>
                  <p class="week-donut-caption">
                    <small>${tr("week_biggest_slice", lang)}</small>
                    <strong class="nazanin-num">${formatNumber(shareOf(catEntries[0].value, stats.expense), lang, 0)}%</strong>
                    <span>${escapeHtml(catEntries[0].icon || "")} ${escapeHtml(catEntries[0].label)}</span>
                  </p>
                </div>
                <div class="week-cat-legend">${catLegend}</div>
              </div>`
            : `<p class="week-muted">${tr("week_no_expense", lang)}</p>`
        }
      </div>

      <div class="ios-card">
        <div class="card-header">
          <h3 class="card-title">${tr("week_cat_chart_title", lang)}</h3>
          <span class="card-sub-pill nazanin-num">${money(stats.expense, lang)}</span>
        </div>
        ${catBars ? `<div class="week-cat-legend week-cat-bars">${catBars}</div>` : `<p class="week-muted">${tr("week_no_expense", lang)}</p>`}
      </div>

      <div class="ios-card">
        <div class="card-header">
          <h3 class="card-title">${tr("week_income_split", lang)}</h3>
          <span class="card-sub-pill nazanin-num">${money(stats.income, lang)}</span>
        </div>
        ${incomeRows ? `<div class="week-cat-legend">${incomeRows}</div>` : `<p class="week-muted">${tr("week_no_income", lang)}</p>`}
      </div>

      <div class="ios-card">
        <div class="card-header">
          <h3 class="card-title">${tr("week_goals_title", lang)}</h3>
          <span class="card-sub-pill nazanin-num">${money(stats.goalTotal, lang)}</span>
        </div>
        ${
          goalRows
            ? `<div class="week-goal-list">${goalRows}</div>`
            : `<p class="week-muted">${tr("week_goals_none", lang)}<br />${tr("week_goals_none_hint", lang)}</p>`
        }
      </div>

      <div class="card-header week-section-head">
        <h3 class="card-title">${tr("week_tx_title", lang)}</h3>
        <span class="card-sub-pill nazanin-num">${formatNumber(stats.count, lang)}</span>
      </div>
      ${txGroups}`
      }

      ${
        prevInsight
          ? `<div class="ios-card week-prev-card">
              <div class="card-header"><h3 class="card-title">${tr("week_prev_title", lang)}</h3><span class="week-verdict week-verdict-${prevInsight.tone}">${escapeHtml(prevInsight.verdict)}</span></div>
              <div class="week-kpi-grid">
                <div class="week-kpi"><span>${tr("kpi_income", lang)}</span><strong class="nazanin-num" style="color:var(--income)">${money(prev.income, lang)}</strong></div>
                <div class="week-kpi"><span>${tr("kpi_expense", lang)}</span><strong class="nazanin-num" style="color:var(--expense)">${money(prev.expense, lang)}</strong></div>
                <div class="week-kpi"><span>${tr("week_net", lang)}</span><strong class="nazanin-num">${money(prev.net, lang)}</strong></div>
              </div>
              <p class="week-prev-body">${prevInsight.body}</p>
            </div>`
          : `<div class="ios-card week-prev-card"><div class="card-header"><h3 class="card-title">${tr("week_prev_title", lang)}</h3></div><p class="week-muted">${tr("week_prev_empty", lang)}</p></div>`
      }

      <div class="ios-card week-review-card">
        <div class="card-header">
          <h3 class="card-title">${tr("week_review_title", lang)}</h3>
          <span class="week-review-hint">${tr("week_review_sub", lang)}</span>
        </div>
        ${reviewHtml}
      </div>

      <div class="ios-card week-rec-card">
        <div class="card-header">
          <h3 class="card-title">${tr("week_rec_title", lang)}</h3>
          <span class="week-review-hint">${tr("week_rec_sub", lang)}</span>
        </div>
        <ul class="week-rec-list">
          ${recommendations.map((item) => `<li>${item}</li>`).join("")}
        </ul>
      </div>
    `;

    bindGoTabs(container);
    bindTxItemButtons(container, lang);

    container.querySelectorAll("[data-week-nav]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const step = Number(btn.getAttribute("data-week-nav")) || 0;
        weekOffset = Math.min(0, weekOffset + step);
        renderWeeklyOverview(container);
        container.scrollTop = 0;
      });
    });
    const btnWeekAddTx = document.getElementById("btnWeekAddTx");
    if (btnWeekAddTx) btnWeekAddTx.addEventListener("click", () => openTransactionModal("expense"));
  }

  function openWeeklyOverview() {
    weekOffset = 0;
    navigateToTab("week");
  }

  return {
    getWeekStats, openWeeklyOverview, renderWeeklyOverview, weekRangeLabel,
  };
};
