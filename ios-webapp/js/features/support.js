"use strict";

(window.AccountingFeatures ??= {}).support = function ({
  APP_BUILD, bindGoTabs, escapeHtml, formatIsoShort, getLang, isCurrentTab, lockIconSvg,
  pageHeadHtml, renderCurrentTab, showToast,
}) {

  const Store = window.AppStore;
  const {
    formatNumber, tr,
  } = window.AppI18n;

  // --- Device identity ------------------------------------------------------
  // Not an account: a random secret created on this device and kept in the
  // encrypted store. It lets the server recognise the same install so it can
  // read back its own tickets, and it is the only thing sent as an identity -
  // never an email, a name or anything from the ledger. Creating it touches no
  // existing data: a device that already has one keeps it forever.
  let deviceRegisterBusy = false;
  let deviceRetryTimer = null;

  function randomHex(bytes) {
    const buffer = new Uint8Array(bytes);
    crypto.getRandomValues(buffer);
    return Array.from(buffer, (byte) => byte.toString(16).padStart(2, "0")).join("");
  }

  function readDeviceIdentity() {
    const stored = Store.getSettings().device_identity;
    return stored && stored.secret ? stored : null;
  }

  function deviceHeaders() {
    const identity = readDeviceIdentity();
    return identity ? { "x-device-id": identity.id || "", "x-device-secret": identity.secret } : {};
  }

  // A failed registration is retried once, quietly, a little later.
  function markDevicePending(identity) {
    const current = readDeviceIdentity() || identity;
    Store.updateSetting("device_identity", { ...current, pending: true });
    if (deviceRetryTimer) return;
    deviceRetryTimer = setTimeout(() => {
      deviceRetryTimer = null;
      ensureDeviceIdentity();
    }, 15000);
    // In a browser this is a number; in a test runner it keeps the process alive.
    if (deviceRetryTimer && typeof deviceRetryTimer.unref === "function") deviceRetryTimer.unref();
  }

  // Called once per visit; registering an already-known secret is a no-op on the
  // server and returns the same device id, so this can run every launch.
  function ensureDeviceIdentity() {
    const existing = readDeviceIdentity();
    const identity = existing || { id: "", secret: randomHex(32), created_at: new Date().toISOString() };
    if (!existing) Store.updateSetting("device_identity", identity);
    const settled = identity.id && !identity.pending;
    if (settled || deviceRegisterBusy) return Promise.resolve(identity);
    // The flag is raised before the body runs, so it is always lowered again -
    // even when the request fails before it is made (offline, old browser).
    deviceRegisterBusy = true;
    return (async () => {
      try {
        const response = await fetch("/api/devices/register", {
          method: "POST",
          headers: { "Content-Type": "application/json", "x-device-secret": identity.secret },
          body: JSON.stringify({ appVersion: APP_BUILD.version, locale: getLang() })
        });
        if (response.ok) {
          const data = await response.json();
          if (data && data.device_id) {
            const current = readDeviceIdentity() || identity;
            Store.updateSetting("device_identity", { ...current, id: data.device_id, pending: false });
          }
        } else if (response.status === 503) {
          // No backend on this deployment: remember to retry later.
          markDevicePending(identity);
        }
      } catch (_) {
        markDevicePending(identity);
      } finally {
        deviceRegisterBusy = false;
      }
      return readDeviceIdentity() || identity;
    })();
  }

  // --- Feedback (More sub-page) ---------------------------------------------
  // The ledger never leaves this device. This page is the one place that talks
  // to a server, and it sends only what is typed into it - plus, while the
  // switch stays on, the app version and language. Each ticket keeps its own
  // token on the device; the token is what lets this device read the reply, so
  // nobody else can, not even with the database in hand.
  const FEEDBACK_API = "/api/feedback";
  const FEEDBACK_KINDS = ["idea", "critic", "problem"];
  const FEEDBACK_MIN = 5;
  const FEEDBACK_MAX = 2000;
  let feedbackKind = "idea";
  let feedbackSending = false;
  let feedbackLastSent = null;
  let feedbackOpenedAt = Date.now();

  // --- Feedback inbox (admin side) ------------------------------------------
  // There is no account system: the admin is whoever holds the ADMIN_TOKEN. It
  // is entered once on this device (five taps on the Feedback title) and kept in
  // the encrypted store like any other setting. While it is absent there is no
  // button, no panel and no request - a normal user only ever sees the form.
  const FEEDBACK_ADMIN_FILTERS = ["", "pending", "answered"];
  let feedbackView = "user";
  let feedbackAdminState = { tickets: [], pending: 0, filter: "", loading: false, error: null };
  let feedbackTitleTaps = 0;
  let feedbackTitleTapTimer = null;

  // The page password (ADMIN_PAGE_KEY on the server) is exchanged for a 12-hour
  // session; only that session is kept on the device. The service credential
  // (ADMIN_TOKEN) is never typed in the app, so leaking a device cannot leak it.
  function feedbackAdminSession() {
    const session = Store.getSettings().feedback_admin_session;
    if (!session || !session.token) return null;
    const expires = Date.parse(session.expires_at || "");
    if (!Number.isFinite(expires) || expires <= Date.now()) return null;
    return session;
  }

  function setFeedbackAdminSession(session) {
    Store.updateSetting("feedback_admin_session", session || null);
  }

  function feedbackAdminSignedIn() {
    return Boolean(feedbackAdminSession());
  }

  function openFeedbackAdminSignIn() {
    const overlay = document.getElementById("feedbackAdminOverlay");
    const input = document.getElementById("feedbackAdminToken");
    const error = document.getElementById("feedbackAdminError");
    if (!overlay || !input) return;
    const lang = getLang();
    input.value = "";
    input.type = "password";
    const title = document.getElementById("feedbackAdminTitle");
    const hint = document.getElementById("feedbackAdminHint");
    const label = document.getElementById("feedbackAdminTokenLabel");
    const signIn = document.getElementById("btnFeedbackAdminSignIn");
    const cancel = document.getElementById("btnFeedbackAdminCancel");
    if (title) title.textContent = tr("feedback_admin_signin_title", lang);
    if (hint) hint.textContent = tr("feedback_admin_signin_hint", lang);
    if (label) label.textContent = tr("feedback_admin_token_label", lang);
    if (signIn) signIn.textContent = tr("feedback_admin_signin", lang);
    if (cancel) cancel.textContent = tr("btn_cancel", lang);
    if (error) {
      error.hidden = true;
      error.textContent = "";
    }
    overlay.hidden = false;
    try {
      input.focus({ preventScroll: true });
    } catch (_) {}
  }

  function closeFeedbackAdminSignIn() {
    const overlay = document.getElementById("feedbackAdminOverlay");
    const input = document.getElementById("feedbackAdminToken");
    if (input) input.value = "";
    if (overlay) overlay.hidden = true;
  }

  function showFeedbackAdminError(key) {
    const error = document.getElementById("feedbackAdminError");
    if (!error) return;
    error.textContent = tr(key, getLang());
    error.hidden = false;
  }

  async function submitFeedbackAdminSignIn() {
    const input = document.getElementById("feedbackAdminToken");
    const button = document.getElementById("btnFeedbackAdminSignIn");
    const key = input ? input.value.trim() : "";
    const lang = getLang();
    if (!key) {
      openFeedbackAdminSignIn();
      return;
    }
    if (button) button.disabled = true;
    try {
      const response = await fetch("/api/admin/session", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ key })
      });
      if (response.status === 401) {
        showFeedbackAdminError("feedback_admin_bad_key");
        return;
      }
      if (response.status === 429) {
        showFeedbackAdminError("feedback_admin_locked");
        return;
      }
      if (response.status === 503) {
        showFeedbackAdminError("feedback_admin_unavailable");
        return;
      }
      if (!response.ok) {
        showFeedbackAdminError("feedback_offline");
        return;
      }
      const data = await response.json().catch(() => ({}));
      if (!data.token) {
        showFeedbackAdminError("feedback_offline");
        return;
      }
      setFeedbackAdminSession({ token: data.token, expires_at: data.expires_at });
      if (input) input.value = "";
      closeFeedbackAdminSignIn();
      feedbackView = "admin";
      feedbackAdminState = { tickets: [], pending: 0, filter: "", loading: true, error: null };
      renderCurrentTab();
      showToast(tr("feedback_admin_signed_in", lang));
    } catch (_) {
      showFeedbackAdminError("feedback_offline");
    } finally {
      if (button) button.disabled = false;
    }
  }

  function signOutFeedbackAdmin() {
    setFeedbackAdminSession(null);
    feedbackView = "user";
    feedbackAdminState = { tickets: [], pending: 0, filter: "", loading: false, error: null };
    closeFeedbackAdminSignIn();
    renderCurrentTab();
    showToast(tr("feedback_admin_signed_out", getLang()));
  }

  async function fetchAdminTickets(status = "") {
    const session = feedbackAdminSession();
    if (!session) throw Object.assign(new Error("no session"), { kind: "auth" });
    const query = status ? `?status=${encodeURIComponent(status)}` : "";
    let response;
    try {
      response = await fetch(`/api/admin/tickets${query}`, {
        headers: { Authorization: `Bearer ${session.token}` }
      });
    } catch (_) {
      throw Object.assign(new Error("offline"), { kind: "offline" });
    }
    if (response.status === 401) throw Object.assign(new Error("unauthorized"), { kind: "auth" });
    if (response.status === 503) throw Object.assign(new Error("not configured"), { kind: "config" });
    if (!response.ok) throw Object.assign(new Error(`HTTP ${response.status}`), { kind: "offline" });
    const data = await response.json().catch(() => ({}));
    return { tickets: Array.isArray(data.tickets) ? data.tickets : [], pending: Number(data.pending) || 0 };
  }

  async function loadFeedbackAdminTickets(container) {
    const lang = getLang();
    feedbackAdminState.loading = true;
    feedbackAdminState.error = null;
    const holder = container ? container.querySelector("#adminTicketList") : document.getElementById("adminTicketList");
    if (holder) holder.innerHTML = `<p class="note-text feedback-empty">${escapeHtml(tr("feedback_admin_loading", lang))}</p>`;
    try {
      const { tickets, pending } = await fetchAdminTickets(feedbackAdminState.filter);
      feedbackAdminState.tickets = tickets;
      feedbackAdminState.pending = pending;
    } catch (error) {
      feedbackAdminState.error = (error && error.kind) || "offline";
      feedbackAdminState.tickets = [];
    } finally {
      feedbackAdminState.loading = false;
    }
    if (isCurrentTab("feedback") && feedbackView === "admin") renderFeedbackAdminTickets();
  }

  function feedbackAdminTicketHtml(ticket, lang) {
    const answered = ticket.status === "answered";
    const contact = ticket.contact
      ? ` · <a class="feedback-admin-contact" href="mailto:${escapeHtml(ticket.contact)}" dir="ltr">${escapeHtml(ticket.contact)}</a>`
      : "";
    return `
      <article class="feedback-ticket feedback-admin-ticket" data-admin-ticket="${escapeHtml(ticket.id)}">
        <div class="feedback-ticket-head">
          <span class="feedback-ticket-id">${escapeHtml(ticket.id)}</span>
          <span class="feedback-status ${answered ? "answered" : "pending"}">${escapeHtml(
            feedbackStatusLabel(ticket.status, lang)
          )}</span>
        </div>
        <p class="feedback-ticket-meta">${escapeHtml(
          tr(`feedback_kind_${ticket.kind || "idea"}`, lang)
        )} · ${escapeHtml(formatIsoShort(ticket.created_at, lang))}${contact}</p>
        <p class="feedback-ticket-body">${escapeHtml(ticket.body || "")}</p>
        ${
          answered && ticket.reply
            ? `<div class="feedback-reply"><span class="feedback-reply-label">${escapeHtml(tr("feedback_reply_label", lang))}</span><p>${escapeHtml(
                ticket.reply
              )}</p></div>`
            : ""
        }
        <textarea class="feedback-textarea feedback-admin-reply" data-admin-reply="${escapeHtml(
          ticket.id
        )}" rows="3" placeholder="${escapeHtml(tr("feedback_admin_reply_placeholder", lang))}" aria-label="${escapeHtml(
          tr("feedback_admin_reply_placeholder", lang)
        )}">${escapeHtml(ticket.reply || "")}</textarea>
        <button type="button" class="btn-primary btn-compact feedback-admin-send" data-admin-send="${escapeHtml(
          ticket.id
        )}">${escapeHtml(tr(answered ? "feedback_admin_update" : "feedback_admin_send", lang))}</button>
      </article>`;
  }

  function renderFeedbackAdminTickets() {
    const holder = document.getElementById("adminTicketList");
    if (!holder) return;
    const lang = getLang();
    const state = feedbackAdminState;
    if (state.error === "auth") {
      holder.innerHTML = `<div class="feedback-admin-error" role="alert">
          <p class="note-text">${escapeHtml(tr("feedback_admin_expired", lang))}</p>
          <button type="button" class="btn-secondary btn-compact" id="btnFeedbackAdminReauth">${escapeHtml(
            tr("feedback_admin_signin", lang)
          )}</button>
        </div>`;
      const reauth = document.getElementById("btnFeedbackAdminReauth");
      if (reauth) reauth.addEventListener("click", openFeedbackAdminSignIn);
      return;
    }
    if (state.error === "config") {
      holder.innerHTML = `<p class="note-text feedback-empty">${escapeHtml(tr("feedback_unavailable", lang))}</p>`;
      return;
    }
    if (state.error === "offline") {
      holder.innerHTML = `<p class="note-text feedback-empty">${escapeHtml(tr("feedback_offline", lang))}</p>`;
      return;
    }
    if (!state.tickets.length) {
      holder.innerHTML = `<p class="note-text feedback-empty">${escapeHtml(tr("feedback_admin_empty", lang))}</p>`;
      return;
    }
    holder.innerHTML = state.tickets.map((ticket) => feedbackAdminTicketHtml(ticket, lang)).join("");
  }

  async function sendFeedbackAdminReply(id, button) {
    const input = document.querySelector(`[data-admin-reply="${id}"]`);
    const reply = input ? input.value.trim() : "";
    const lang = getLang();
    if (reply.length < 2) {
      showToast(tr("feedback_admin_reply_empty", lang));
      if (input) {
        try {
          input.focus({ preventScroll: true });
        } catch (_) {}
      }
      return;
    }
    if (button) button.disabled = true;
    try {
      const response = await fetch("/api/admin/tickets", {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${(feedbackAdminSession() || {}).token || ""}` },
        body: JSON.stringify({ id, reply })
      });
      if (response.status === 401) {
        feedbackAdminState.error = "auth";
        renderFeedbackAdminTickets();
        return;
      }
      if (!response.ok) {
        showToast(tr("feedback_offline", lang));
        return;
      }
      const target = feedbackAdminState.tickets.find((ticket) => ticket.id === id);
      if (target) {
        target.status = "answered";
        target.reply = reply;
        target.replied_at = new Date().toISOString();
      }
      showToast(tr("feedback_admin_saved", lang));
      renderFeedbackAdminTickets();
    } catch (_) {
      showToast(tr("feedback_offline", lang));
    } finally {
      if (button) button.disabled = false;
    }
  }

  function renderFeedbackAdmin(container) {
    const lang = getLang();
    const state = feedbackAdminState;
    const pendingSuffix = state.pending > 0 ? ` · ${formatNumber(state.pending, lang)}` : "";
    container.innerHTML = `
      ${pageHeadHtml({
        title: tr("feedback_admin_title", lang),
        sub: tr("feedback_admin_sub", lang),
        backTo: "more",
        lang,
        actionHtml: `<button type="button" class="btn-secondary btn-compact" id="btnFeedbackAdminSignOut">${escapeHtml(
          tr("feedback_admin_signout", lang)
        )}</button>`
      })}
      <div class="cms-subnav feedback-admin-filters" role="tablist" aria-label="${escapeHtml(tr("feedback_admin_title", lang))}">
        ${FEEDBACK_ADMIN_FILTERS.map(
          (filter) =>
            `<button type="button" role="tab" class="chip-btn${
              filter === state.filter ? " active" : ""
            }" data-admin-filter="${filter}" aria-selected="${filter === state.filter}">${escapeHtml(
              tr(
                filter === "" ? "feedback_admin_all" : filter === "pending" ? "feedback_admin_pending" : "feedback_admin_answered",
                lang
              )
            )}${filter === "" ? escapeHtml(pendingSuffix) : ""}</button>`
        ).join("")}
      </div>
      <section class="ios-card feedback-admin-panel">
        <div class="feedback-history-head">
          <div class="section-label">${tr("feedback_admin_list_label", lang)}</div>
          <button type="button" class="btn-secondary btn-compact" id="btnAdminRefresh">${escapeHtml(tr("feedback_admin_refresh", lang))}</button>
        </div>
        <div id="adminTicketList"></div>
      </section>
      <section class="ios-card feedback-admin-telegram">
        <div class="section-label">${escapeHtml(tr("feedback_admin_telegram", lang))}</div>
        <p class="note-text">${escapeHtml(tr("feedback_admin_telegram_hint", lang))}</p>
      </section>
    `;

    // The admin view is redrawn on its own, so the back button needs its
    // listener here; without it the only way out was the dock.
    bindGoTabs(container);

    const signOut = document.getElementById("btnFeedbackAdminSignOut");
    if (signOut) signOut.addEventListener("click", signOutFeedbackAdmin);

    const refresh = document.getElementById("btnAdminRefresh");
    if (refresh) refresh.addEventListener("click", () => loadFeedbackAdminTickets(container));

    container.querySelectorAll("[data-admin-filter]").forEach((chip) => {
      chip.addEventListener("click", () => {
        feedbackAdminState.filter = chip.getAttribute("data-admin-filter") || "";
        container.querySelectorAll("[data-admin-filter]").forEach((other) => {
          const on = other === chip;
          other.classList.toggle("active", on);
          other.setAttribute("aria-selected", String(on));
        });
        loadFeedbackAdminTickets(container);
      });
    });

    // Delegated: the list is replaced every time the tickets reload.
    const list = document.getElementById("adminTicketList");
    if (list) {
      list.addEventListener("click", (event) => {
        const btn = event.target && event.target.closest ? event.target.closest("[data-admin-send]") : null;
        if (!btn) return;
        sendFeedbackAdminReply(btn.getAttribute("data-admin-send"), btn);
      });
    }

    if (state.loading || (!state.tickets.length && !state.error)) {
      loadFeedbackAdminTickets(container);
    } else {
      renderFeedbackAdminTickets();
    }
  }

  // Five taps on the page title open the sign-in window; a normal user never
  // needs it and never sees the result (no token, no Manage button).
  function bindFeedbackAdminGate(titleEl) {
    if (!titleEl) return;
    titleEl.classList.add("feedback-admin-gate");
    titleEl.addEventListener("click", () => {
      feedbackTitleTaps += 1;
      clearTimeout(feedbackTitleTapTimer);
      feedbackTitleTapTimer = setTimeout(() => {
        feedbackTitleTaps = 0;
      }, 2000);
      if (feedbackTitleTaps >= 5) {
        feedbackTitleTaps = 0;
        openFeedbackAdminSignIn();
      }
    });
  }

  function bindFeedbackAdminSignIn() {
    const overlay = document.getElementById("feedbackAdminOverlay");
    const input = document.getElementById("feedbackAdminToken");
    const signIn = document.getElementById("btnFeedbackAdminSignIn");
    const cancel = document.getElementById("btnFeedbackAdminCancel");
    if (signIn) signIn.addEventListener("click", submitFeedbackAdminSignIn);
    if (cancel) cancel.addEventListener("click", closeFeedbackAdminSignIn);
    if (input) {
      input.addEventListener("keydown", (event) => {
        if (event.key === "Enter") {
          event.preventDefault();
          submitFeedbackAdminSignIn();
        }
      });
    }
    if (overlay) {
      overlay.addEventListener("click", (event) => {
        if (event.target === overlay) closeFeedbackAdminSignIn();
      });
    }
  }


  function readFeedbackTickets() {
    const raw = Store.getSettings().feedback_tickets;
    // A ticket normally proves itself with the token it was born with. One that
    // was recovered through the device identity has no token; the device header
    // is what proves ownership for those, so it must not be dropped here.
    return Array.isArray(raw) ? raw.filter((ticket) => ticket && ticket.id && (ticket.token || ticket.device_owned)) : [];
  }

  function writeFeedbackTickets(list) {
    Store.updateSetting("feedback_tickets", list.slice(0, 50));
  }

  function feedbackStatusLabel(status, lang) {
    return tr(status === "answered" ? "feedback_answered" : "feedback_pending", lang);
  }

  function feedbackTicketHtml(ticket, lang) {
    const kindLabel = tr(`feedback_kind_${ticket.kind || "idea"}`, lang);
    return `
      <article class="feedback-ticket" data-ticket-id="${escapeHtml(ticket.id)}">
        <div class="feedback-ticket-head">
          <span class="feedback-ticket-id">${escapeHtml(ticket.id)}</span>
          <span class="feedback-status ${ticket.status === "answered" ? "answered" : "pending"}">${escapeHtml(
            feedbackStatusLabel(ticket.status, lang)
          )}</span>
        </div>
        <p class="feedback-ticket-body">${escapeHtml(ticket.body || "")}</p>
        <p class="feedback-ticket-meta">${escapeHtml(kindLabel)} · ${escapeHtml(formatIsoShort(ticket.created_at, lang))}</p>
        ${
          ticket.reply
            ? `<div class="feedback-reply"><span class="feedback-reply-label">${escapeHtml(tr("feedback_reply_label", lang))}</span><p>${escapeHtml(
                ticket.reply
              )}</p></div>`
            : ""
        }
        <button type="button" class="feedback-delete" data-delete-ticket="${escapeHtml(ticket.id)}">${escapeHtml(
          tr("feedback_delete", lang)
        )}</button>
      </article>`;
  }

  function feedbackListHtml(lang) {
    const list = readFeedbackTickets();
    if (!list.length) return `<p class="note-text feedback-empty">${escapeHtml(tr("feedback_empty", lang))}</p>`;
    return list.map((ticket) => feedbackTicketHtml(ticket, lang)).join("");
  }

  // Asks the server for the state of the tickets this device owns. One call for
  // all of them, only when the page is opened (or the refresh button is used).
  async function refreshFeedbackTickets(options = {}) {
    const list = readFeedbackTickets();
    const identity = readDeviceIdentity();
    const knowsDevice = Boolean(identity && identity.id);
    // Nothing to ask about - unless this device is registered, in which case the
    // server can hand back every ticket it ever sent.
    if (!list.length && !knowsDevice) return false;
    await ensureDeviceIdentity();
    const response = await fetch(`${FEEDBACK_API}/lookup`, {
      method: "POST",
      headers: { "Content-Type": "application/json", ...deviceHeaders() },
      body: JSON.stringify({ tickets: list.map((ticket) => ({ id: ticket.id, token: ticket.token })) })
    });
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    const data = await response.json();
    const rows = Array.isArray(data.tickets) ? data.tickets : [];
    const answeredFromDevice = Boolean(data.device_id);
    const byId = new Map(rows.map((row) => [row.id, row]));
    const merged = list.map((ticket) => {
      const fresh = byId.get(ticket.id);
      if (!fresh) return ticket;
      return {
        ...ticket,
        status: fresh.status || ticket.status,
        reply: fresh.reply || "",
        replied_at: fresh.replied_at || null
      };
    });
    if (answeredFromDevice) {
      // Reading the device's own history also brings back tickets whose local
      // copy is gone (a cleared list, a fresh install of the page).
      const known = new Set(merged.map((ticket) => ticket.id));
      rows.forEach((row) => {
        if (known.has(row.id)) return;
        merged.push({
          id: row.id,
          token: "",
          device_owned: true,
          kind: row.kind || "idea",
          body: row.body || "",
          status: row.status || "pending",
          reply: row.reply || "",
          replied_at: row.replied_at || null,
          created_at: row.created_at
        });
      });
    }
    writeFeedbackTickets(merged);
    const holder = document.getElementById("feedbackList");
    if (holder) holder.innerHTML = feedbackListHtml(getLang());
    if (!options.silent) {
      const answered = merged.filter((ticket) => ticket.status === "answered").length;
      showToast(tr(answerQuestionKey(answered), getLang()));
    }
    return true;
  }

  function answerQuestionKey(count) {
    return count > 0 ? "feedback_replies_ready" : "feedback_no_reply_yet";
  }

  async function sendFeedback(text, contact) {
    // The app version and language always travel with a ticket: they say what the
    // report is about, never who wrote it. The device header is only an identity
    // secret created on this device (see ensureDeviceIdentity).
    await ensureDeviceIdentity();
    const response = await fetch(FEEDBACK_API, {
      method: "POST",
      headers: { "Content-Type": "application/json", ...deviceHeaders() },
      body: JSON.stringify({
        body: text,
        kind: feedbackKind,
        contact,
        locale: getLang(),
        appVersion: APP_BUILD.version,
        elapsed: Date.now() - feedbackOpenedAt,
        website: ""
      })
    });
    const payload = await response.json().catch(() => ({}));
    if (!response.ok) {
      const error = new Error(payload.message || `HTTP ${response.status}`);
      error.code = payload.error || "";
      error.status = response.status;
      throw error;
    }
    return payload;
  }

  function renderFeedback(container) {
    const lang = getLang();
    feedbackOpenedAt = Date.now();
    if (feedbackView === "admin" && feedbackAdminSignedIn()) {
      renderFeedbackAdmin(container);
      return;
    }
    feedbackView = "user";
    const tickets = readFeedbackTickets();
    const adminSignedIn = feedbackAdminSignedIn();
    container.innerHTML = `
      ${pageHeadHtml({
        title: tr("feedback_title", lang),
        sub: tr("feedback_subtitle", lang),
        backTo: "more",
        lang,
        actionHtml: adminSignedIn
          ? `<button type="button" class="btn-secondary btn-compact feedback-manage" id="btnFeedbackManage">${escapeHtml(
              tr("feedback_manage", lang)
            )}</button>`
          : ""
      })}
      <section class="ios-card feedback-privacy">
        <span class="feedback-lock" aria-hidden="true">${lockIconSvg()}</span>
        <p class="note-text">${tr("feedback_privacy_hint", lang)}</p>
      </section>
      ${
        feedbackLastSent
          ? `<section class="ios-card feedback-sent" role="status">
              <strong>${escapeHtml(tr("feedback_sent", lang))} · ${escapeHtml(feedbackLastSent.id)}</strong>
              <p class="note-text">${escapeHtml(tr("feedback_sent_hint", lang))}</p>
            </section>`
          : ""
      }
      <section class="ios-card feedback-form">
        <div class="section-label">${tr("feedback_form_label", lang)}</div>
        <div class="feedback-kinds" role="group" aria-label="${escapeHtml(tr("feedback_form_label", lang))}">
          ${FEEDBACK_KINDS.map(
            (kind) =>
              `<button type="button" class="chip-btn feedback-kind${kind === feedbackKind ? " active" : ""}" data-feedback-kind="${kind}" aria-pressed="${
                kind === feedbackKind
              }">${escapeHtml(tr(`feedback_kind_${kind}`, lang))}</button>`
          ).join("")}
        </div>
        <textarea id="feedbackBody" class="feedback-textarea" maxlength="${FEEDBACK_MAX}" rows="5" placeholder="${escapeHtml(
          tr("feedback_placeholder", lang)
        )}" aria-label="${escapeHtml(tr("feedback_form_label", lang))}"></textarea>
        <div class="feedback-counter"><span id="feedbackCount">0</span> / ${FEEDBACK_MAX}</div>
        <input id="feedbackContact" class="feedback-input" type="email" inputmode="email" autocomplete="email" placeholder="${escapeHtml(
          tr("feedback_contact_label", lang)
        )}" aria-label="${escapeHtml(tr("feedback_contact_label", lang))}" />
        <p class="field-hint">${tr("feedback_contact_hint", lang)}</p>
        <button type="button" class="btn-primary feedback-send" id="btnSendFeedback">${escapeHtml(tr("feedback_send", lang))}</button>
      </section>
      <section class="ios-card feedback-history">
        <div class="feedback-history-head">
          <div class="section-label">${tr("feedback_history_title", lang)}</div>
          <button type="button" class="btn-secondary btn-compact" id="btnRefreshFeedback">${escapeHtml(tr("feedback_check", lang))}</button>
        </div>
        <div id="feedbackList">${feedbackListHtml(lang)}</div>
      </section>
    `;

    const bodyInput = document.getElementById("feedbackBody");
    const countEl = document.getElementById("feedbackCount");
    const sendBtn = document.getElementById("btnSendFeedback");

    bodyInput.addEventListener("input", () => {
      countEl.textContent = String(bodyInput.value.length);
    });

    container.querySelectorAll("[data-feedback-kind]").forEach((chip) => {
      chip.addEventListener("click", () => {
        feedbackKind = chip.getAttribute("data-feedback-kind");
        container.querySelectorAll("[data-feedback-kind]").forEach((other) => {
          const on = other === chip;
          other.classList.toggle("active", on);
          other.setAttribute("aria-pressed", String(on));
        });
      });
    });

    sendBtn.addEventListener("click", async () => {
      if (feedbackSending) return;
      const text = bodyInput.value.trim();
      const contact = document.getElementById("feedbackContact").value.trim();
      if (text.length < FEEDBACK_MIN) {
        showToast(tr("feedback_too_short", lang));
        bodyInput.focus();
        return;
      }
      if (contact && !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(contact)) {
        showToast(tr("feedback_bad_email", lang));
        return;
      }
      feedbackSending = true;
      const original = sendBtn.textContent;
      sendBtn.disabled = true;
      sendBtn.textContent = tr("feedback_sending", lang);
      try {
        const created = await sendFeedback(text, contact);
        const list = readFeedbackTickets();
        list.unshift({
          id: created.id,
          token: created.token,
          body: text,
          kind: feedbackKind,
          status: created.status || "pending",
          reply: "",
          replied_at: null,
          created_at: created.created_at || new Date().toISOString()
        });
        writeFeedbackTickets(list);
        feedbackLastSent = { id: created.id };
        renderFeedback(container);
        showToast(tr("feedback_sent", lang));
      } catch (error) {
        if (error.status === 404 || error.status === 501 || error.code === "not_configured") {
          showToast(tr("feedback_unavailable", lang));
        } else if (error.code === "schema_missing" || error.status === 503) {
          // Not the person's fault and retrying will not help until the
          // deployment is migrated: say so instead of "try again".
          showToast(tr("feedback_server_outdated", lang));
        } else if (error.code === "rate_limited") {
          showToast(tr("feedback_rate_limited", lang));
        } else if (error.code === "bad_contact") {
          showToast(tr("feedback_bad_email", lang));
        } else {
          showToast(tr("feedback_failed", lang));
        }
        sendBtn.disabled = false;
        sendBtn.textContent = original;
      } finally {
        feedbackSending = false;
      }
    });

    const refreshBtn = document.getElementById("btnRefreshFeedback");
    if (refreshBtn) {
      refreshBtn.addEventListener("click", async () => {
        refreshBtn.disabled = true;
        try {
          const did = await refreshFeedbackTickets();
          if (!did) showToast(tr("feedback_empty", lang));
        } catch (_) {
          showToast(tr("feedback_offline", lang));
        } finally {
          refreshBtn.disabled = false;
        }
      });
    }

    // Delegated, because the reply check below re-renders this list on its own.
    const listEl = document.getElementById("feedbackList");
    if (listEl) {
      listEl.addEventListener("click", async (event) => {
        const btn = event.target && event.target.closest ? event.target.closest("[data-delete-ticket]") : null;
        if (!btn) return;
        const id = btn.getAttribute("data-delete-ticket");
        const ticket = readFeedbackTickets().find((row) => row.id === id);
        if (!ticket) return;
        if (!window.confirm(tr("feedback_delete_confirm", lang))) return;
        try {
          const response = await fetch(`${FEEDBACK_API}/${encodeURIComponent(id)}`, {
            method: "DELETE",
            headers: { ...(ticket.token ? { "x-ticket-token": ticket.token } : {}), ...deviceHeaders() }
          });
          if (!response.ok && response.status !== 404) throw new Error(`HTTP ${response.status}`);
          writeFeedbackTickets(readFeedbackTickets().filter((row) => row.id !== id));
          const holder = document.getElementById("feedbackList");
          if (holder) holder.innerHTML = feedbackListHtml(lang);
          showToast(tr("feedback_deleted", lang));
        } catch (_) {
          showToast(tr("feedback_offline", lang));
        }
      });
    }

    // There is no visible admin control any more: the way in is five taps on the
    // page title (bindFeedbackAdminGate below), which a normal user never
    // triggers and which leaves no button for a stranger to poke at.
    const manageBtn = document.getElementById("btnFeedbackManage");
    if (manageBtn) {
      manageBtn.addEventListener("click", () => {
        feedbackView = "admin";
        feedbackAdminState = { tickets: [], pending: 0, filter: "", loading: true, error: null };
        renderCurrentTab();
      });
    }
    // Every re-render replaced the header, so the back button had no listener
    // and the page could only be left through the dock. Bind it here, next to
    // the other controls this page owns.
    bindGoTabs(container);
    bindFeedbackAdminGate(container.querySelector(".page-title"));
    // The page is where the identity matters, so a pending registration retries here.
    ensureDeviceIdentity();

    // One quiet check per visit, so a reply shows up without anyone hunting for it.
    if (tickets.length) {
      refreshFeedbackTickets({ silent: true }).catch(() => {});
    }
  }

  return {
    bindFeedbackAdminSignIn, ensureDeviceIdentity, readDeviceIdentity, renderFeedback,
  };
};
