// GR Fuel Log app. Plain JavaScript: renders views from state, talks to Supabase, uses calc.js for the math.
(function () {
  "use strict";
  const C = window.Calc, V = window.Service, CFG = window.APP_CONFIG;
  const P = window.PARTNER || null; // a branded partner version sets this; plain GR Fuel Log leaves it out
  const sb = window.supabase.createClient(CFG.supabaseUrl, CFG.supabaseKey, { auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: false, ...(P ? { storageKey: `sb-${P.storageKey}-auth` } : {}) } });

  // ---------- helpers ----------
  const $ = (s) => document.querySelector(s);
  const esc = (v) => String(v ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const num = C.num;
  const today = () => new Date().toLocaleDateString("en-CA");
  const fmtDate = (d) => { if (!d) return ""; const [y, m, dd] = String(d).slice(0, 10).split("-").map(Number); return new Date(y, m - 1, dd).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" }); };
  const APP_VERSION = 51, APP_DATE = "2026-12-22"; // bump with the ?v= numbers in index.html and sw.js
  const fmtShort = (d) => { if (!d) return ""; const [y, m, dd] = String(d).slice(0, 10).split("-").map(Number); return new Date(y, m - 1, dd).toLocaleDateString("en-US", { month: "short", day: "numeric" }); };
  const money = (x) => x === null || x === undefined ? "—" : "$" + Number(x).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const miles = (x) => Math.round(x).toLocaleString("en-US");
  const SK = P ? P.storageKey + "-" : ""; // a partner version keeps its own notes on the phone
  // The how-to video, linked from More. A partner version names its own in partner.js (howTo), or shows none.
  const HOWTO = P ? P.howTo || "" : "https://www.youtube.com/shorts/vaG4zbeeRMM";
  const WATCH = "https://www.youtube.com/watch?v=A4hTJjQ2quU"; // the same how-to in landscape, on GR Fuel Log's front page
  const store = { get(k) { try { return localStorage.getItem(k); } catch { return null; } }, set(k, v) { try { localStorage.setItem(k, v); } catch { /* private mode */ } }, del(k) { try { localStorage.removeItem(k); } catch { /* private mode */ } } };
  const NK = "next-"; // notes on the phone (guest settings, saved data, fills waiting to upload). Named when version 50 was tested at /next/, and kept so nothing saved there is lost
  const deviceId = (() => { let id = store.get("device-id"); if (!id) { id = (crypto.randomUUID ? crypto.randomUUID() : String(Math.random()).slice(2) + Date.now()); store.set("device-id", id); } return id; })();
  const ICONS = {
    pump: "M4 20V6a2 2 0 0 1 2-2h6a2 2 0 0 1 2 2v14M3 20h12M6 9h6M14 10h2a2 2 0 0 1 2 2v4a1.5 1.5 0 0 0 3 0V8l-3-3",
    log: "M9 3h6v3H9zM8 4H6a2 2 0 0 0-2 2v13a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V6a2 2 0 0 0-2-2h-2M12 10v7M8.5 13.5h7",
    history: "M3 3v18h18M7 15l4-4 3 3 5-6",
    community: "M16 20v-1a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v1M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8M22 20v-1a4 4 0 0 0-3-3.9M16 3.1a4 4 0 0 1 0 7.8",
    more: "M4 6h16M4 12h16M4 18h16",
    camera: "M3 8a2 2 0 0 1 2-2h2l2-2h6l2 2h2a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2zM12 17a4 4 0 1 0 0-8 4 4 0 0 0 0 8",
    chevron: "M9 6l6 6-6 6",
    pin: "M12 21s-6.5-5.6-6.5-11a6.5 6.5 0 1 1 13 0c0 5.4-6.5 11-6.5 11zM12 12.5a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5",
    play: "M7 4.5v15l12.5-7.5z",
  };
  const icon = (name, size = 22) => `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${ICONS[name]}"></path></svg>`;

  // ---------- state ----------
  const S = {
    ready: false, user: null, profile: null, settings: C.withDefaults({}), fills: [], oil: [], svcLog: [], car: null, myStations: [], stations: [], quota: null,
    community: null, communityDays: 90, admin: null, view: "pump", offline: !navigator.onLine, flash: "",
    pump: { dte: "", sensor: "", which: "primary", other: null, mode: "full", amount: "", gasOnly: false, priceE85: "", priceGas: "", showPrices: false },
    // guest: the pump plan with no account. big: the pump screen. stale: showing data saved on this phone.
    guest: /^#try\b/.test(location.hash), big: false, stale: null, loadFailed: false, offlineAuth: false, wake: null,
    known: [], picker: null, loc: null, geoPerm: "unknown", stationId: null, stationDetail: null, pumpSuggest: null, fillSuggest: null,
    form: null, oilForm: null, remForm: null, svc: null, carForm: null,
    signin: { step: "email", email: store.get(SK + "last-email") || "", code: "", error: "", busy: false, captcha: "" },
  };
  const isAdmin = () => !!(S.profile && S.profile.is_admin);
  const approved = () => !!(S.profile && S.profile.status === "approved") && (!P || S.partnerStatus === "approved");
  const needsSetup = () => approved() && !S.settings.setupDone && !S.settings.primaryE85 && S.fills.length === 0 && !S.setupDone;
  // The pump plan with no account: someone trying the app, or a member whose data couldn't load.
  const isGuest = () => !!S.guest && (!S.user || !S.profile);
  const canPlan = () => approved() || isGuest();

  // ---------- data ----------
  async function loadAll() {
    const uid = S.user.id;
    const [p, f, o, c, ms, st, q, kn, pa] = await Promise.all([
      sb.from("profiles").select("*").eq("id", uid).single(),
      sb.from("fills").select("*").order("date").order("odometer"),
      sb.from("oil_changes").select("*").order("date"),
      sb.from("car_model").select("*").eq("user_id", uid).maybeSingle(),
      sb.from("my_stations").select("*"),
      sb.from("station_estimates").select("*"),
      sb.rpc("receipt_quota"),
      sb.rpc("stations_known", { p_lat: null, p_lon: null }),
      P ? sb.rpc("partner_request", { p_partner: P.id }) : Promise.resolve({ data: null }),
    ]);
    if (!p.data && p.error && netErr(p.error)) { if (!useSnapshot(uid)) S.loadFailed = true; return; }
    S.loadFailed = false; S.stale = null; S.offlineAuth = false;
    if (P) S.partnerStatus = pa.data || "pending";
    S.profile = p.data || null;
    S.settings = C.withDefaults(S.profile && S.profile.settings);
    S.fills = f.data || []; setSvcLog(o.data || []); S.car = c.data || null; S.myStations = ms.data || []; S.stations = st.data || []; S.quota = q.data || null; S.known = kn.data || [];
    mergeQueued(); saveSnapshot();
    if (S.pump.sensor === "") { const last = C.deriveRows(S.fills, S.settings).slice(-1)[0]; if (last && last.blend !== null) S.pump.sensor = String(Math.round(last.blend)); }
  }
  async function reloadFills() {
    const [f, o] = await Promise.all([sb.from("fills").select("*").order("date").order("odometer"), sb.from("oil_changes").select("*").order("date")]);
    if (f.data) S.fills = f.data; if (o.data) setSvcLog(o.data);
    mergeQueued(); if (f.data) saveSnapshot();
  }

  // ---------- offline ----------
  // The phone keeps a copy of what the app last loaded, so the plan opens with your car and stations at a pump with
  // no signal. Fills saved offline wait here and upload when the connection is back. Each new fill carries its own id,
  // so one that uploaded just as the signal dropped is never saved twice.
  const netErr = (e) => !!e && (S.offline || !navigator.onLine || /fetch|network|load failed|timed? ?out|offline|aborted/i.test(String(e.message || e)));
  const snapKey = (uid) => NK + "copy-" + uid, queueKey = () => NK + "queue-" + (S.user ? S.user.id : "");
  function saveSnapshot() {
    if (!S.user || !S.profile) return;
    const snap = { at: new Date().toISOString(), profile: S.profile, fills: S.fills.filter((f) => !f._queued), svc: S.svcLog, car: S.car, myStations: S.myStations, stations: S.stations, known: S.known, partnerStatus: S.partnerStatus || null };
    try { localStorage.setItem(snapKey(S.user.id), JSON.stringify(snap)); } catch { /* full or private mode: the plan still works online */ }
  }
  function useSnapshot(uid) {
    let snap = null; try { snap = JSON.parse(store.get(snapKey(uid)) || "null"); } catch { snap = null; }
    if (!snap || !snap.profile) return false;
    S.profile = snap.profile; S.settings = C.withDefaults(snap.profile.settings); S.fills = snap.fills || []; setSvcLog(snap.svc || []);
    S.car = snap.car || null; S.myStations = snap.myStations || []; S.stations = snap.stations || []; S.known = snap.known || []; if (P) S.partnerStatus = snap.partnerStatus || "pending";
    const d = new Date(snap.at), mins = (Date.now() - d) / 60000;
    S.stale = mins < 90 ? "a little while ago" : d.toDateString() === new Date().toDateString() ? "earlier today" : `on ${d.toLocaleDateString("en-US", { month: "short", day: "numeric" })}`;
    S.loadFailed = false; mergeQueued();
    if (S.pump.sensor === "") { const last = C.deriveRows(S.fills, S.settings).slice(-1)[0]; if (last && last.blend !== null) S.pump.sensor = String(Math.round(last.blend)); }
    return true;
  }
  function queue() { if (!S.user) return []; try { return JSON.parse(store.get(queueKey()) || "[]"); } catch { return []; } }
  function setQueue(q) { if (q.length) store.set(queueKey(), JSON.stringify(q)); else store.del(queueKey()); }
  // Fills waiting to upload show in History like any other, marked as waiting.
  function mergeQueued() {
    const q = queue(); if (!q.length) return;
    let fills = S.fills.filter((f) => !f._queued);
    for (const it of q) {
      if (it.op === "insert") fills.push({ ...it.row, _queued: true });
      else if (it.op === "update") fills = fills.map((f) => (f.id === it.id ? { ...f, ...it.row, _queued: true } : f));
    }
    S.fills = fills;
  }
  // Keep a save on the phone. An edit to a fill that's still waiting changes the waiting copy.
  function enqueue(item) {
    const q = queue(), i = q.findIndex((x) => x.op === "insert" && x.row.id === (item.id || (item.row && item.row.id)));
    if (i >= 0 && item.op === "update") q[i] = { ...q[i], row: { ...q[i].row, ...item.row }, error: null };
    else if (item.op === "update") { const j = q.findIndex((x) => x.op === "update" && x.id === item.id); if (j >= 0) q[j] = { ...q[j], row: { ...q[j].row, ...item.row }, error: null }; else q.push(item); }
    else q.push(item);
    setQueue(q); mergeQueued();
  }
  async function flushQueue() {
    if (!S.user || S.offlineAuth || S.offline || flushQueue.busy) return;
    let q = queue(); if (!q.length) return;
    flushQueue.busy = true; let sent = 0;
    try {
      while (q.length) {
        const it = q[0];
        const res = it.op === "insert" ? await sb.from("fills").insert(it.row) : await sb.from("fills").update(it.row).eq("id", it.id);
        if (res.error && res.error.code !== "23505") { // 23505: it already uploaded
          if (!netErr(res.error)) { q[0] = { ...it, error: "the server didn't accept it" }; setQueue(q); }
          break;
        }
        q = q.slice(1); setQueue(q); sent++;
      }
    } finally { flushQueue.busy = false; }
    if (sent) { await reloadFills(); refreshLearning(); toast(sent === 1 ? "Your saved fill uploaded." : `Your ${sent} saved fills uploaded.`); render(); }
    else render();
  }
  // Every logged service sits in one list; oil changes are the entries marked "oil".
  function setSvcLog(rows) { S.svcLog = rows; S.oil = rows.filter((x) => (x.item || "oil") === "oil"); }
  // The learn function runs a moment after each change; pick up what it learned.
  function refreshLearning(delay = 5000) {
    setTimeout(async () => {
      const [c, ms, st] = await Promise.all([sb.from("car_model").select("*").eq("user_id", S.user.id).maybeSingle(), sb.from("my_stations").select("*"), sb.from("station_estimates").select("*")]);
      S.car = c.data || S.car; S.myStations = ms.data || S.myStations; S.stations = st.data || S.stations; S.community = null;
      // On the pump screen only the plan's numbers change, so redraw just those: a full redraw would drop the keyboard
      // and wipe a reading being typed.
      if (S.view === "pump" && !S.picker && $("#readout")) renderReadout();
      else if (S.view === "pump" && !S.picker && onePump()) updateFillEst();
      else if (["pump", "learned", "community"].includes(S.view)) render();
    }, delay);
  }
  async function refreshQuota() { const q = await sb.rpc("receipt_quota"); if (q.data) S.quota = q.data; }

  // ---------- routing ----------
  const VIEWS = ["pump", "log", "history", "community", "more", "service", "learned", "car", "about", "admin", "station"];
  function go(view) { if (location.hash !== "#" + view) location.hash = view; else { S.view = view; render(); } }
  function route() {
    let v = location.hash.replace("#", "") || "pump";
    if (v === "oil") v = "service"; // the old name for the Service page
    if (!VIEWS.includes(v)) v = "pump"; // #try (the plan with no account) lands here too
    if (v === "admin" && !isAdmin()) v = "more";
    if (v === "station" && !S.stationId) v = "community";
    S.view = v; S.picker = null;
    if (S.big) { S.big = false; keepAwake(false); }
    if (v === "log" && (!S.form || (!S.form.id && !!S.form.one !== onePump()))) S.form = newForm();
    freshDate();
    if (v === "community" && !S.community) loadCommunity();
    if (v === "about") loadSummary();
    if (v === "admin") loadAdmin();
    if (v === "car") S.carForm = null;
    if (v !== "service") { S.svc = null; S.oilForm = null; S.remForm = null; }
    if (v === "station" && !S.stationDetail) loadStation();
    if (v === "pump" && approved() && !needsSetup()) maybeSuggest(); // not while the car is being set up
    render();
    window.scrollTo(0, 0);
  }
  window.addEventListener("hashchange", route);

  // ---------- rendering ----------
  function render() {
    const app = $("#app");
    let html = "";
    if (!S.ready) html = `<p class="muted">Loading…</p>`;
    else if (S.big && canPlan()) html = vBig();
    else if (!S.user) html = S.guest ? vGuest() : vSignin();
    else if (!S.profile) html = S.loadFailed ? (S.guest ? vGuest() : vLoadFailed()) : `<p class="muted">Setting up your account…</p>`;
    else if (S.profile.status !== "approved") html = vPending();
    else if (P && S.partnerStatus !== "approved") html = vPartnerPending();
    else if (S.picker) html = vPicker();
    else if (needsSetup()) html = vCar(true);
    else html = banners() + ({ pump: () => (onePump() ? vFill() : vPump()), log: () => (onePump() && S.form && S.form.one ? vFill() : vLog()), history: vHistory, community: vCommunity, more: vMore, service: vService, learned: vLearned, car: () => vCar(false), about: vAbout, admin: vAdmin, station: vStation }[S.view])();
    if (P && S.user && approved()) html = brandBar() + html; // the partner's logo on every screen
    const big = !!S.big && canPlan();
    document.body.classList.toggle("signin", !big && !isGuest() && (!S.user || !!(S.profile && !approved()) || (!S.profile && S.loadFailed)));
    document.body.classList.toggle("big", big);
    app.innerHTML = html;
    $("#tabs").hidden = big || !(S.user && approved() && !needsSetup() && !S.picker);
    if (!$("#tabs").hidden) renderTabs();
    if (!S.user && !S.guest) mountTurnstile();
    if (!big && S.view === "pump" && canPlan() && !S.picker) renderReadout();
  }
  function renderTabs() {
    const tab = { pump: "pump", log: onePump() ? "pump" : "log", history: "history", community: "community", station: "community" }[S.view] || "more";
    const tabs = $("#tabs");
    if (!tabs.querySelector("nav")) tabs.innerHTML = `${P && P.promo ? `<div class="promo" id="promo"></div>` : ""}<nav aria-label="Sections"></nav>`;
    tabs.querySelector("nav").innerHTML = (onePump() ? [["pump", "Fill"], ["history", "History"], ["community", "Community"], ["more", "More"]]
      : [["pump", "Pump"], ["log", "Log"], ["history", "History"], ["community", "Community"], ["more", "More"]])
      .map(([id, label]) => `<a href="#${id}" aria-current="${tab === id ? "page" : "false"}">${icon(id === "log" ? "log" : id)}<span>${label}</span></a>`).join("");
    if (P && P.promo) renderPromo();
  }

  // ---------- partner promo bar ----------
  // One slim line above the bottom menu that scrolls by itself: the partner's current sale, then products that fit
  // this owner's car. Each opens the partner's product page. It's only redrawn when the car or the sale changes,
  // so the scrolling doesn't restart on every screen.
  function saleOn() {
    const s = P.promo.sale;
    return !!s && !(s.ends && Date.parse(s.ends) <= Date.now()) && !(s.until && today() > s.until);
  }
  function endsTxt(iso) {
    const ms = Date.parse(iso) - Date.now();
    if (!(ms > 0)) return "";
    const d = Math.floor(ms / 86400000), h = Math.floor(ms / 3600000) % 24, m = Math.floor(ms / 60000) % 60;
    return `Ends in ${d ? `${d}d ${h}h` : h ? `${h}h ${m}m` : `${Math.max(1, m)}m`}`;
  }
  function promoLinks(focusable) {
    const model = carModel(), pr = P.promo, out = [], t = focusable ? "" : ` tabindex="-1"`;
    if (saleOn()) { const s = pr.sale; out.push(`<a href="${esc(s.url)}" target="_blank" rel="noopener"${t}><span class="sale">${esc(s.title)}</span>${s.detail ? `<span>${esc(s.detail)}</span>` : ""}${s.ends ? `<span class="ends">${esc(endsTxt(s.ends))}</span>` : ""}</a>`); }
    for (const it of pr.items) if (!model || !it.models || it.models.includes(model)) out.push(`<a href="${esc(it.url)}" target="_blank" rel="noopener"${t}>${it.sale ? `<span class="tag">Sale</span>` : ""}<span>${esc(it.name)}</span></a>`);
    return out.join(`<span class="sep" aria-hidden="true"></span>`) + `<span class="sep" aria-hidden="true"></span>`;
  }
  function renderPromo() {
    const el = $("#promo"); if (!el) return;
    const key = `${carModel()}|${saleOn()}`;
    if (el.dataset.key === key) return;
    el.dataset.key = key;
    el.setAttribute("aria-label", `${P.name}: offers`);
    el.innerHTML = `<div class="track"><span class="half">${promoLinks(true)}</span><span class="half" aria-hidden="true">${promoLinks(false)}</span></div>`;
    const half = el.querySelector(".half");
    el.style.setProperty("--dur", Math.max(20, Math.round((half ? half.offsetWidth : 1600) / 40)) + "s"); // about 40 pixels a second
  }
  if (P && P.promo) {
    // The countdown ticks once a minute; a touch pauses the scroll for a moment so a link can be tapped.
    setInterval(() => { const s = P.promo.sale; if (!s || !s.ends) return; document.querySelectorAll("#promo .ends").forEach((e) => { e.textContent = endsTxt(s.ends); }); if (!saleOn()) renderPromo(); }, 60000);
    document.addEventListener("pointerdown", (e) => { const pr = e.target.closest && e.target.closest("#promo"); if (!pr) return; pr.classList.add("paused"); clearTimeout(renderPromo.t); renderPromo.t = setTimeout(() => pr.classList.remove("paused"), 2500); });
  }
  function banners() {
    const out = [];
    if (S.offline || S.offlineAuth) out.push(`<div class="banner info">${S.offline ? "You're offline." : "Can't reach the app's server right now."} The pump plan still works, and fills you save upload once you're back online.</div>`);
    else if (S.stale) out.push(`<div class="banner info">Showing what this phone saved ${esc(S.stale)}. Pull down or reopen the app to refresh.</div>`);
    const q = queue().filter((x) => x.op === "insert").length, failed = queue().find((x) => x.error);
    if (failed) out.push(`<div class="banner warn">A fill saved on this phone couldn't upload: ${esc(failed.error)}. It's kept here; open it in History to fix it.</div>`);
    else if (q && !S.offline && !S.offlineAuth) out.push(`<div class="banner info">Uploading ${q} fill${q === 1 ? "" : "s"} saved on this phone…</div>`);
    // Confirmations show in the bottom bar only, so the page doesn't jump. An Undo already showing stays.
    if (S.flash) { const el = $("#toast"); if (!(el && !el.hidden && toast.fn)) toast(S.flash); S.flash = ""; }
    if (S.view === "pump") out.push(onePump() ? "" : afterAskHtml(), serviceNoteHtml());
    return out.join("");
  }

  // ---------- sign in ----------
  const DISCLAIMER = "Not affiliated with Toyota, the U.S. DOE or the Renewable Fuels Association. Blend plans are estimates, and station info can be out of date. Use at your own risk.";
  function vSignin() {
    const s = S.signin;
    const err = s.error ? `<p class="note-err" role="alert">${esc(s.error)}</p>` : "";
    const form = s.step === "email" ? `
      <form class="card" data-form="sendCode" style="color: var(--ink)">
        <label class="field" for="email">Email<input id="email" type="email" autocomplete="email" inputmode="email" required value="${esc(s.email)}"></label>
        ${s.note ? `<p class="note-ok" role="status">${esc(s.note)}</p>` : ""}
        <div id="bot-check"></div>
        ${err}
        <button class="btn primary full" type="submit" ${s.busy ? "disabled" : ""}>${s.busy ? '<span class="spinner"></span>' : ""}Send me a code</button>
      </form>` : `
      <form class="card" data-form="verifyCode" style="color: var(--ink)">
        <p class="note-ok">Code sent to ${esc(s.email)}. Check your email, then enter the code here.</p>
        <label class="field" for="code">Code<input id="code" class="code" type="text" inputmode="numeric" autocomplete="one-time-code" maxlength="10" pattern="[0-9]{6,10}" required value="${esc(s.code)}"></label>
        ${err}
        <button class="btn primary full" type="submit" ${s.busy ? "disabled" : ""}>${s.busy ? '<span class="spinner"></span>' : ""}Sign in</button>
        <div class="row"><button type="button" class="link" data-act="resend">Send a new code</button><span class="grow"></span><button type="button" class="link" data-act="otherEmail">Use another email</button></div>
      </form>`;
    // The partner preview (sample data, nothing saved) has no sign-in: one button starts it.
    if (P && P.preview) return `<div class="stack">${markHtml()}<p class="powered">${esc(P.poweredBy)}</p><p class="soft" style="font-size:17px;color:var(--readout-soft)">${esc(P.tagline)}</p></div>
      <div class="card stack" style="color: var(--ink)"><p>${esc(P.preview.welcome)}</p><button type="button" class="btn primary full" data-act="previewStart">Start the preview</button></div>
      <p style="color:var(--readout-soft);font-size:14px">${esc(P.preview.note)}</p>
      <p class="fine">${esc(P.concept)} ${DISCLAIMER}</p>`;
    if (P) return `<div class="stack">${markHtml()}<p class="powered">${esc(P.poweredBy)}</p><p class="soft" style="font-size:17px;color:var(--readout-soft)">${esc(P.tagline)}</p></div>
      ${form}<p style="color:var(--readout-soft);font-size:14px">No password: you sign in with a code we email you. During the preview, each new account is approved by hand.${CFG.turnstileSiteKey ? " A quick bot check runs first." : ""}</p>
      <p class="fine">${esc(P.concept)} ${DISCLAIMER}</p>`;
    return `<div class="stack"><span class="wordmark">GR FUEL LOG</span><p class="soft" style="font-size:17px;color:var(--readout-soft)">Blend math at the pump, a log that learns your E85, and real numbers from other GR Corolla owners.</p>
      <button type="button" class="btn primary full try" data-act="tryPlan">${icon("pump", 20)}Try the pump plan<span>No account needed</span></button>
      <a class="watch" href="${WATCH}" target="_blank" rel="noopener">${icon("play", 18)}Watch how it works<span>90-second video</span></a></div>
      ${form}<p style="color:var(--readout-soft);font-size:14px">Sign in to save your fills. No password. New here? Signing in creates your account.${CFG.turnstileSiteKey ? " A quick bot check runs first." : ""}</p>
      <p class="fine">${DISCLAIMER}</p>`;
  }
  function mountTurnstile() {
    if (!$("#bot-check") || !CFG.turnstileSiteKey) return;
    const ready = () => window.turnstile && typeof window.turnstile.render === "function";
    // Draw into whichever box is on screen when the script is ready; the page may have redrawn while it loaded.
    const draw = () => {
      const el = $("#bot-check");
      if (!el || !ready() || el.dataset.drawn) return;
      el.dataset.drawn = "1";
      window.turnstile.render(el, { sitekey: CFG.turnstileSiteKey, theme: "auto", callback: (t) => { S.signin.captcha = t; }, "expired-callback": () => { S.signin.captcha = ""; } });
    };
    if (ready()) draw();
    else if (!document.querySelector("script[data-turnstile]")) {
      const sc = document.createElement("script");
      sc.src = "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit"; sc.async = true; sc.dataset.turnstile = "1"; sc.onload = draw;
      document.head.appendChild(sc);
    }
  }
  async function sendCode(email) {
    const s = S.signin; s.email = email.trim().toLowerCase(); s.error = ""; s.busy = true; render();
    if (!/^[^\s@.]+(\.[^\s@.]+)*@[^\s@.]+(\.[^\s@.]+)+$/.test(s.email)) { s.busy = false; s.error = "That email address doesn't look right. Check for typos like a double dot."; render(); return; }
    if (CFG.turnstileSiteKey && !s.captcha) { s.busy = false; s.error = "Finish the bot check above, then send the code."; render(); return; }
    const { error } = await sb.auth.signInWithOtp({ email: s.email, options: { shouldCreateUser: true, captchaToken: s.captcha || undefined } });
    s.busy = false; s.captcha = "";
    if (error) { s.error = /rate|seconds/i.test(error.message) ? "Too many codes requested. Wait a minute, then try again." : /captcha/i.test(error.message) ? "The bot check didn't go through. Reload the page and try again." : (error.status || 0) >= 500 ? "The app couldn't send email just now. Try again in a few minutes." : "Couldn't send the code. Check the address and try again."; }
    else { s.step = "code"; store.set(SK + "last-email", s.email); }
    render();
    if (s.step === "code") setTimeout(() => $("#code") && $("#code").focus(), 50);
  }
  async function verifyCode(code) {
    const s = S.signin; s.code = code.replace(/\D/g, ""); s.error = ""; s.busy = true; render();
    const { error } = await sb.auth.verifyOtp({ email: s.email, token: s.code, type: "email" });
    s.busy = false;
    if (error) { s.error = "That code didn't work. Check it, or send a new one."; render(); }
  }

  // The app's name on the welcome screens: GR Fuel Log's wordmark, or the partner's logo and product name.
  const markHtml = () => (P ? `<div class="brandmark"><img src="${esc(P.logo.dark)}" alt="${esc(P.logo.alt)}" width="157" height="34"><b>${esc(P.product)}</b></div>` : `<span class="wordmark">GR FUEL LOG</span>`);
  // The slim bar with the partner's logo at the top of every screen.
  const brandBar = () => `<div class="brandbar"><picture><source srcset="${esc(P.logo.dark)}" media="(prefers-color-scheme: dark)"><img src="${esc(P.logo.light)}" alt="${esc(P.logo.alt)}" width="92" height="20"></picture><span>${esc(P.product)}</span></div>`;
  // A partner version stays locked until the admin approves this account for it.
  function vPartnerPending() {
    const no = S.partnerStatus === "rejected";
    return `${markHtml()}
      <div class="card" style="color: var(--ink)">
        <h1>${no ? "This account isn't approved" : "Waiting for approval"}</h1>
        <p>${no ? `${esc(P.name)} is in a private preview, and this account wasn't approved for it.` : `${esc(P.name)} is in a private preview. Your request has been sent. You can use the app as soon as it's approved.`}</p>
        <p class="small muted">Signed in as ${esc(S.user.email)}</p>
        <div class="row">${no ? "" : `<button class="btn primary" data-act="recheck">Check again</button>`}<button class="btn" data-act="signOut">Sign out</button></div>
      </div>`;
  }
  function vPending() {
    const rejected = S.profile.status === "rejected";
    return `${markHtml()}
      <div class="card" style="color: var(--ink)">
        <h1>${rejected ? "This account wasn't approved" : "Waiting for approval"}</h1>
        <p>${rejected ? "Contact the person who shared the app with you if you think this is a mistake." : "New sign-ups are approved automatically most of the time. This one is waiting for the admin to check it. You can close the app and come back later."}</p>
        <div class="row">${rejected ? "" : `<button class="btn primary" data-act="recheck">Check again</button>`}<button class="btn" data-act="signOut">Sign out</button></div>
      </div>`;
  }

  // ---------- pump plan ----------
  const stepperHtml = (s) => `<div class="stepper" role="group" aria-label="Target blend"><button type="button" data-act="target" data-d="-1" aria-label="Lower target">−</button><span id="tgt">E${s.target}</span><button type="button" data-act="target" data-d="1" aria-label="Raise target">+</button></div>`;
  const readingsHtml = () => `<div class="grid2">
          <label class="field" for="dte">Miles to empty (DTE)<input id="dte" type="number" inputmode="decimal" min="0" data-pump="dte" value="${esc(S.pump.dte)}" placeholder="35"></label>
          <label class="field" for="sensor">Flex sensor now (%)<input id="sensor" type="number" inputmode="decimal" min="0" max="100" data-pump="sensor" value="${esc(S.pump.sensor)}" placeholder="38"></label>
        </div>`;
  // How much is going in: a fill to full (the usual), a set number of gallons, or a dollar amount. Gas only when the
  // station has no E85.
  function amountHtml() {
    const m = S.pump.mode;
    return `<div class="stack"><span class="small muted" id="amtLabel">How much are you adding?</span>
          <div class="seg" role="group" aria-labelledby="amtLabel">${[["full", "Fill to full"], ["gal", "Gallons"], ["usd", "Dollars"]].map(([v, l]) => `<button type="button" data-act="amtMode" data-v="${v}" aria-pressed="${m === v}">${l}</button>`).join("")}</div>
          ${m === "full" ? "" : `<label class="field" for="amt">${m === "gal" ? "Gallons to add, E85 and gas together" : "Dollars to spend, E85 and gas together"}<input id="amt" type="number" inputmode="decimal" min="0" step="${m === "gal" ? "0.1" : "1"}" data-pump="amount" value="${esc(S.pump.amount)}" placeholder="${m === "gal" ? "6" : "30"}"></label>`}
          ${pricesHtml()}
          <label class="check" for="gasOnly"><input id="gasOnly" type="checkbox" data-pumpchk="gasOnly" ${S.pump.gasOnly ? "checked" : ""}>No E85 here: plan gas only</label></div>`;
  }
  // Pump prices for the dollar amounts: what you typed, else the latest members logged at the plan's stations.
  function planPrices() {
    const s = S.settings, typed = (v) => { const n = num(v); return n !== null && n > 0 && n < C.MAX_PRICE ? { value: n, who: "typed" } : null; };
    let e85 = null, gas = null;
    if (!isGuest()) {
      const st = S.pump.which === "other" && S.pump.other ? { station: S.pump.other.name, station_id: S.pump.other.id } : { station: s.primaryE85, station_id: s.primaryE85Id };
      e85 = st.station ? stationPrice({ kind: "e85", ...st }) : null;
      gas = s.primaryGas ? stationPrice({ kind: "gas", grade: s.gasGrade, station: s.primaryGas, station_id: s.primaryGasId }) : null;
    }
    return { e85: typed(S.pump.priceE85) || e85, gas: typed(S.pump.priceGas) || gas, e85Auto: e85, gasAuto: gas };
  }
  const whoTxt = (pr) => (pr.who === "typed" ? "" : pr.who === "members" ? " (members' latest)" : " (your last)");
  function pricesHtml() {
    const pr = planPrices(), s = S.settings, need = S.pump.mode === "usd" && (!pr.gas || (!pr.e85 && !S.pump.gasOnly));
    if (!S.pump.showPrices && !need) {
      const known = [pr.e85 && `E85 $${pr.e85.value.toFixed(2)}${whoTxt(pr.e85)}`, pr.gas && `${s.gasGrade} $${pr.gas.value.toFixed(2)}${whoTxt(pr.gas)}`].filter(Boolean).join(", ");
      return `<p class="small muted" id="priceLine">${known ? `Prices: ${esc(known)}.` : "Add pump prices to see what each pump costs."} <button type="button" class="link" data-act="showPrices">${known ? "Change" : "Add prices"}</button></p>`;
    }
    return `<div class="grid2">
          <label class="field" for="prE85">E85 $ a gallon<input id="prE85" type="number" inputmode="decimal" min="0" step="0.01" data-pump="priceE85" value="${esc(S.pump.priceE85)}" placeholder="${pr.e85Auto ? pr.e85Auto.value.toFixed(2) : "2.39"}"></label>
          <label class="field" for="prGas">${s.gasGrade} octane $ a gallon<input id="prGas" type="number" inputmode="decimal" min="0" step="0.01" data-pump="priceGas" value="${esc(S.pump.priceGas)}" placeholder="${pr.gasAuto ? pr.gasAuto.value.toFixed(2) : "3.49"}"></label></div>`;
  }
  const planButtons = () => `<div class="row"><button type="button" class="btn dark grow" id="bigBtn" data-act="bigOpen" disabled>Pump screen</button>${isGuest()
    ? `<button type="button" class="btn primary grow" data-act="guestSignin">Sign in to save</button>` : `<button class="btn primary grow" id="logPlan" data-act="logPlan" disabled>Log this fill</button>`}</div>`;
  function vPump() {
    const s = S.settings;
    return `<header class="head"><div class="stack"><span class="eyebrow">${P ? esc(P.name) : "GR Fuel Log"}</span><h1>Pump plan</h1></div>
        ${stepperHtml(s)}</header>
      <section class="card">
        ${readingsHtml()}
        <div class="stack"><span class="small muted" id="stLabel">E85 station</span>
          <div class="seg" role="group" aria-labelledby="stLabel">
            <button type="button" data-act="which" data-w="primary" aria-pressed="${S.pump.which === "primary"}">${s.primaryE85 ? esc(s.primaryE85) : "Choose primary station"}</button>
            <button type="button" data-act="which" data-w="other" aria-pressed="${S.pump.which === "other"}">${S.pump.other ? esc(S.pump.other.name) : "Other station"}</button>
          </div>
          ${S.pump.which === "other" ? `<div class="row"><button type="button" class="link" data-act="pickOther">${S.pump.other ? "Change station" : "Choose the station"}</button>${S.pump.other ? `<button type="button" class="link" data-act="pumpRemove">Remove</button>` : ""}</div>` : ""}
          ${unmatchedHtml(s)}</div>
        ${amountHtml()}
        <p class="small muted">Gas: ${esc(s.primaryGas || "your gas station")} · ${s.ethanolFree ? "ethanol-free " : ""}${s.gasGrade} octane (E${C.gasEthanol(s)})</p>
      </section>
      <div id="pumpSuggest">${suggestHtml()}</div>
      <section class="dark readout" id="readout" aria-live="polite"></section>
      <div id="planWarn" class="gap"></div>
      ${planButtons()}`;
  }
  // ---------- pump plan with no account ----------
  // Anyone can run the plan: the season's E85 (or a strength they know) and their own tune limit and gas, kept on this
  // phone. Nothing is sent anywhere. Signing in adds saving and the learning.
  const GUEST = { target: 40, tuneLimit: 50, gasGrade: 93, ethanolFree: false, e85Known: "", priceE85: "", priceGas: "" };
  function guestPrefs() { try { return { ...GUEST, ...JSON.parse(store.get(NK + "guest") || "{}") }; } catch { return { ...GUEST }; } }
  const guestSettings = (g) => C.withDefaults({ target: g.target, tuneLimit: g.tuneLimit, gasGrade: g.gasGrade, ethanolFree: !!g.ethanolFree });
  function saveGuest(patch) { const g = { ...guestPrefs(), ...patch }; store.set(NK + "guest", JSON.stringify(g)); S.settings = guestSettings(g); return g; }
  function startGuest() {
    const g = guestPrefs();
    S.guest = true; S.view = "pump"; S.big = false; S.settings = guestSettings(g); S.car = null; S.myStations = []; S.stations = [];
    S.pump = { ...S.pump, which: "primary", other: null, priceE85: g.priceE85, priceGas: g.priceGas };
  }
  function guestAssumption() {
    const k = num(guestPrefs().e85Known);
    if (k !== null && k >= 40 && k <= 100) return { value: k, sd: 3, source: "typed", why: "the strength you entered", last: null, switch: null };
    return C.e85Assumption({ which: "primary", settings: {}, today: today() });
  }
  function vGuest() {
    const s = S.settings, g = guestPrefs(), as = guestAssumption();
    const seg = (key, opts, label) => `<div class="seg" role="group" aria-label="${label}">${opts.map(([v, l]) => `<button type="button" data-act="gset" data-k="${key}" data-v="${v}" aria-pressed="${String(g[key]) === String(v)}">${l}</button>`).join("")}</div>`;
    const summary = `Tune limit E${s.tuneLimit} · ${s.ethanolFree ? "ethanol-free " : ""}${s.gasGrade} octane · E85 at E${Math.round(as.value)}`;
    const back = S.user && S.loadFailed ? `<button type="button" class="link" data-act="retryLoad">Try loading your account again</button>` : `<button type="button" class="link" data-act="guestExit">Sign in</button>`;
    return `<header class="head"><div class="stack"><span class="eyebrow">GR Fuel Log · no account</span><h1>Pump plan</h1></div>
        ${stepperHtml(s)}</header>
      <section class="card">
        ${readingsHtml()}
        ${amountHtml()}
      </section>
      <details class="card" id="guestCar" ${S.guestOpen ? "open" : ""}><summary><b>Your car</b><span class="small muted">${esc(summary)}</span></summary>
        <div class="stack"><b>Your tune's ethanol limit</b>${seg("tuneLimit", C.TUNE_LIMITS.map((v) => [v, "E" + v]), "Tune limit")}
          <span class="small muted">The blend where your tune sets a code. Plans keep the high end of the likely range under it. Not sure? Use E50.</span></div>
        <div class="stack"><b>Gas you mix with</b>${seg("gasGrade", C.GRADES.map((v) => [v, v]), "Gas grade")}</div>
        <label class="check" for="g-e0"><input id="g-e0" type="checkbox" data-gchk="ethanolFree" ${g.ethanolFree ? "checked" : ""}>Ethanol-free gas (E0)</label>
        <label class="field" for="g-e85">E85 strength, if you know it (%)<input id="g-e85" type="number" inputmode="decimal" min="40" max="100" data-g="e85Known" value="${esc(g.e85Known)}" placeholder="E${C.seasonalDefault(today())}, the ${C.seasonalDefault(today()) === 85 ? "summer" : "winter"} default"></label>
        <span class="small muted">Pump E85 runs from about E51 to E83 by season and station. A test kit or the sensor change after a fill tells you yours. Members' accounts learn it on their own.</span>
      </details>
      <section class="dark readout" id="readout" aria-live="polite"></section>
      <div id="planWarn" class="gap"></div>
      ${planButtons()}
      <section class="card"><h2>Save your fills</h2>
        <p class="small">With a free account the app logs each fill, measures your stations' real E85 and learns your car's fuel left, so the plan gets tighter every fill. Nothing here is saved or sent until you sign in.</p>
        <div class="row">${back}</div></section>
      <p class="small muted">${esc(DISCLAIMER)}</p>`;
  }
  // Shown when a member's account can't load (no signal on first open). The plan still works without it.
  function vLoadFailed() {
    return `<div class="stack"><span class="wordmark">GR FUEL LOG</span></div>
      <div class="card" style="color: var(--ink)">
        <h1>Can't reach the app's server</h1>
        <p>Check your signal, then try again. The pump plan works without a connection, using the season's E85 strength.</p>
        <div class="row"><button class="btn primary" data-act="tryPlan">Open the pump plan</button><button class="btn" data-act="retryLoad">Try again</button></div>
      </div><p></p><p class="fine">${DISCLAIMER}</p>`;
  }
  // ---------- pump screen ----------
  // Big type for standing at the pump: what to pump, in order, and what it costs. The screen stays on while it's open.
  const bigLine = (k, v, sub) => `<div class="bigline"><span class="bk">${esc(k)}</span><span class="bv">${esc(v)}</span>${sub ? `<span class="bs">${esc(sub)}</span>` : ""}</div>`;
  function vBig() {
    let rows = "";
    if (!isGuest() && onePump()) {
      const e = S.form ? fillEstimate() : null;
      rows = e ? bigLine("To fill", `~${e.gal.toFixed(1)} gal`, e.cost !== null ? `about ${money(e.cost)}` : "") : `<p class="bk">Enter miles to empty first.</p>`;
    } else {
      const { p, prices } = currentPlan(), s = S.settings, cost = (gal, pr) => (pr && gal > 0 ? `about ${money(gal * pr.value)}` : "");
      if (!p) rows = `<p class="bk">Enter miles to empty and the flex sensor reading first.</p>`;
      else if (p.overCap) rows = bigLine("Don't fill yet", `~E${Math.round(p.predicted)}`, p.burnTo !== null ? `Burn down to about ${p.burnTo} miles to empty` : "Burn this tank down further");
      else {
        let n = 0;
        if (p.e85gal > 0) rows += bigLine(`${++n} · E85`, `${p.e85gal.toFixed(1)} gal`, cost(p.e85gal, prices.e85));
        rows += bigLine(`${++n} · ${s.gasGrade} octane`, p.partial ? `${p.gas.toFixed(1)} gal` : "Fill to full", p.partial ? cost(p.gas, prices.gas) : [`~${p.gas.toFixed(1)} gal`, cost(p.gas, prices.gas)].filter(Boolean).join(" · "));
        rows += bigLine("Lands at", `~E${Math.round(p.predicted)}`, `likely E${Math.round(p.lo)} to E${Math.round(p.hi)}`);
        if (p.cost !== undefined) rows += `<p class="bs">${p.capped ? `A full tank is about ${money(p.cost)}` : `About ${money(p.cost)} in all`}</p>`;
      }
    }
    return `<div class="bigview"><div class="row" style="align-items:center"><span class="eyebrow">Pump screen</span><span class="grow"></span><button type="button" class="btn" data-act="bigClose">Close</button></div>
      ${rows}<p class="small soft" id="wakeNote">${S.wake ? "The screen stays on while this is open." : "Keep this open while you pump."}</p></div>`;
  }
  async function keepAwake(on) {
    try {
      if (on && "wakeLock" in navigator) { if (!S.wake) { S.wake = await navigator.wakeLock.request("screen"); S.wake.addEventListener("release", () => { S.wake = null; }); } }
      else if (!on && S.wake) { const w = S.wake; S.wake = null; await w.release(); }
    } catch { S.wake = null; }
    const n = $("#wakeNote"); if (n) n.textContent = S.wake ? "The screen stays on while this is open." : "Keep this open while you pump.";
  }
  // A phone drops the wake lock when the app goes to the background; take it again on return.
  document.addEventListener("visibilitychange", () => { if (document.visibilityState === "visible" && S.big) keepAwake(true); });
  // The app learns from the sensor reading after a fill, once the gauge settles. Ask for it on the pump screen.
  function pendingAfter() {
    const f = S.fills[S.fills.length - 1];
    if (!f || num(f.sensor_after) !== null || store.get(SK + "skip-after") === f.id) return null;
    return (Date.parse(today()) - Date.parse(f.date)) / 86400000 <= 10 ? f : null;
  }
  function afterAskHtml() {
    const f = pendingAfter();
    if (!f) return "";
    return `<form class="banner info after-ask" data-form="saveAfter" novalidate><label for="afterNow" class="grow">Gauge settled? Add the flex sensor reading from your ${fmtShort(f.date)} fill.</label>
      <span class="row" style="flex-wrap:nowrap"><input id="afterNow" type="number" inputmode="decimal" min="0" max="100" placeholder="%" aria-label="Flex sensor reading, percent"><button class="btn" type="submit">Save</button><button type="button" class="link" data-act="skipAfter">Skip</button></span></form>`;
  }
  async function saveAfter() {
    const f = pendingAfter(), el = $("#afterNow"), v = el ? num(el.value) : null;
    if (!f) return;
    if (v === null || v < 0 || v > 100) { toast("Enter the sensor reading, from 0 to 100."); return; }
    const waiting = queue().some((x) => x.op === "insert" && x.row.id === f.id);
    const { error } = S.offline || S.offlineAuth || waiting ? { error: { message: "offline" } } : await sb.from("fills").update({ sensor_after: v }).eq("id", f.id);
    if (error && netErr(error)) { enqueue({ op: "update", id: f.id, row: { sensor_after: v } }); S.pump.sensor = String(v); toast("Saved on this phone. It uploads when you're back online."); render(); return; }
    if (error) { toast("Couldn't save. Check your connection and try again."); return; }
    S.pump.sensor = String(v); S.flash = "Reading saved.";
    await reloadFills(); refreshLearning(); render();
  }
  function currentPlan() {
    const s = S.settings, dte = num(S.pump.dte), sensor = num(S.pump.sensor);
    const as = isGuest() ? guestAssumption() : C.e85Assumption({ which: S.pump.which, other: S.pump.other, settings: s, myStations: S.myStations, stations: S.stations, car: S.car, today: today() });
    const prices = planPrices();
    if (dte === null || sensor === null || dte < 0 || sensor < 0 || sensor > 100) return { as, p: null, prices, need: "" };
    const args = { dte, sensor, target: s.target, tuneLimit: s.tuneLimit, e85: as.value, e85Sd: as.sd, gasEth: C.gasEthanol(s), car: isGuest() ? null : S.car, tank: V.tank(carModel()), gasOnly: !!S.pump.gasOnly };
    const amt = num(S.pump.amount);
    let p = null, need = "";
    if (S.pump.mode === "gal") { if (amt > 0) p = C.plan({ ...args, add: amt }); else need = "Enter the gallons you're adding."; }
    else if (S.pump.mode === "usd") {
      if (!(amt > 0)) need = "Enter the dollars you're spending.";
      else { p = C.planForDollars(args, amt, { e85: prices.e85 && prices.e85.value, gas: prices.gas && prices.gas.value }); if (!p) need = S.pump.gasOnly ? "Add the gas price to plan by dollars." : "Add both pump prices to plan by dollars."; }
    } else p = C.plan(args);
    return { as, p, dte, sensor, prices, need };
  }
  function renderReadout() {
    const el = $("#readout"); if (!el) return;
    const s = S.settings, { as, p, sensor, prices, need } = currentPlan();
    const pct = (v) => ((Math.min(85, Math.max(20, v)) - 20) / 65 * 100).toFixed(2) + "%";
    const ticks = [20, 30, 40, 50, 60, 70, 80].map((v) => `<span class="tick" style="left:${pct(v)}">E${v}</span>`).join("");
    const strip = `<div class="strip" aria-hidden="true"><div class="track"></div><div class="band" style="left:${pct(s.target - 3)};width:calc(${pct(s.target + 3)} - ${pct(s.target - 3)})"></div><div class="limit" style="left:${pct(s.tuneLimit)}"></div>${p ? `<div class="range-bar" style="left:${pct(p.lo)};width:calc(${pct(p.hi)} - ${pct(p.lo)})"></div><div class="mark" style="left:${pct(p.predicted)}"></div>` : ""}${ticks}</div>`;
    const gasLabel = `${s.gasGrade} octane`;
    const last = as.last ? ` Last measured E${Math.round(as.last.value)} on ${fmtShort(as.last.date)}.` : "";
    const biasNote = S.car && !isGuest() && S.car.bias_basis > 0 && Math.abs(S.car.bias) >= 0.5 ? ` Your sensor's ${S.car.bias > 0 ? "+" : ""}${Number(S.car.bias).toFixed(1)} offset is corrected.` : "";
    const usd = (gal, pr) => (pr && gal > 0 ? `<span class="usd">about ${money(gal * pr.value)}</span>` : "");
    const val = (v, extra) => `<span class="stack" style="justify-items:end;gap:2px">${v}${extra || ""}</span>`;
    const warn = [];
    let e85Txt = "— gal", gasTxt = p && p.partial ? "— gal" : "fill to full", landTxt = "E—", rangeTxt = "", e85Usd = "", gasUsd = "", head = "";
    if (p) {
      const pred = Math.round(p.predicted), hi = Math.round(p.hi);
      if (sensor >= s.tuneLimit) warn.push(["bad", `The tank reads E${sensor} right now, at or past your tune's E${s.tuneLimit} limit. The plan below brings it back down.`]);
      if (p.overCap) {
        e85Txt = "0 gal"; gasTxt = "don't fill yet"; landTxt = "E" + pred;
        warn.push(["bad", `Even ${p.partial ? "that much" : "a full tank of"} gas lands at about E${pred}, likely up to E${hi}: too close to your tune's E${s.tuneLimit} limit. ${p.burnTo !== null ? `Burn this tank down to about ${p.burnTo} miles to empty, then re-run.` : "Burn this tank down further and re-run."}`]);
      } else {
        e85Txt = p.e85gal.toFixed(1) + " gal"; e85Usd = usd(p.e85gal, prices.e85);
        gasTxt = p.partial ? `${p.gas.toFixed(1)} gal` : `fill to full (~${p.gas.toFixed(1)} gal)`; gasUsd = usd(p.gas, prices.gas);
        landTxt = "~E" + pred; rangeTxt = `likely E${Math.round(p.lo)} to E${hi}`;
        if (p.trimmedFrom !== null) warn.push(["warn", p.e85gal > 0 ? `Trimmed from ${p.trimmedFrom.toFixed(1)} to ${p.e85gal.toFixed(1)} gal of E85, so even the high end of the range stays under your tune's E${s.tuneLimit} limit. It lands a little under E${s.target}.`
          : `Skip E85 this fill: with any E85, the high end of the range could reach your tune's E${s.tuneLimit} limit. Gas alone lands at about E${pred}.`]);
        else if (p.clamped === "zero") warn.push(["warn", `The tank is already rich, so skip E85 this fill. Gas alone lands at about E${pred}.`]);
        if (p.clamped === "full") warn.push(["warn", `All E85 still can't reach E${s.target} ${p.partial ? "with that much" : "this fill"}: the pump's E85 is running about E${Math.round(as.value)}. It lands at about E${pred}.${p.reachAt !== null ? ` To reach E${s.target}, fill at about ${p.reachAt} miles to empty or lower.` : ""}`]);
        if (p.gasOnly) warn.push(["info", `Gas only: this fill lands at about E${pred}.`]);
        if (p.cost !== undefined) head = p.capped ? `A full tank costs about ${money(p.cost)}, under your ${money(p.dollars)}.` : `${p.add.toFixed(1)} gal in all, about ${money(p.cost)}.`;
        else if (p.partial) head = `${p.add.toFixed(1)} gal in all${prices.gas && (prices.e85 || !p.e85gal) ? `, about ${money(p.e85gal * (prices.e85 ? prices.e85.value : 0) + p.gas * prices.gas.value)}` : ""}.`;
      }
      if (as.last && Math.abs(as.last.value - as.value) >= 8) warn.push(["warn", `Your last fill here measured E${Math.round(as.last.value)}, ${Math.round(Math.abs(as.last.value - as.value))} points off what this plan assumes. The station may have switched blends, so check the sensor after this fill.`]);
    }
    el.classList.toggle("idle", !p);
    el.innerHTML = `${head ? `<p class="small soft">${esc(head)}</p>` : ""}<div class="line"><span class="k">E85</span>${val(`<span class="v">${e85Txt}</span>`, e85Usd)}</div>
      <div class="line"><span class="k">${esc(gasLabel)}</span>${val(`<span class="v mid">${gasTxt}</span>`, gasUsd)}</div>
      <div class="line"><span class="k">Lands at</span>${val(`<span class="v mid">${landTxt}</span>`, `<span class="range">${rangeTxt}</span>`)}</div>
      ${strip}
      <p class="small soft">${p ? "" : esc(need || "Enter DTE and the flex sensor reading.") + " "}E85 assumed at E${Math.round(as.value)} ±${Math.max(1, Math.round(as.sd))} (${esc(as.why)}).${last}${biasNote}${p ? ` About ${p.R.toFixed(1)} gal left in the tank.` : ""} The shaded bar is the likely range; the red line is your tune's E${s.tuneLimit} limit.</p>`;
    $("#planWarn").innerHTML = warn.map(([k, t]) => `<div class="banner ${k}">${esc(t)}</div>`).join("");
    const btn = $("#logPlan"); if (btn) btn.disabled = !p || p.overCap;
    const big = $("#bigBtn"); if (big) big.disabled = !p;
  }

  // Primary stations typed in before the shared station list existed. Matching them links your fills to what
  // members learn about each station. The same typed name for E85 and gas is matched once.
  function unmatchedPrimaries(s) {
    const out = [];
    for (const k of ["primaryE85", "primaryGas"]) {
      if (!s[k] || s[k + "Id"]) continue;
      const same = out.find((u) => u.name === s[k]);
      if (same) same.keys.push(k); else out.push({ name: s[k], keys: [k] });
    }
    return out;
  }
  function unmatchedHtml(s) {
    const u = unmatchedPrimaries(s);
    if (!u.length) return "";
    return `<div class="banner info" style="display:grid;gap:6px;justify-content:stretch"><span>${u.map((x) => `<b>${esc(x.name)}</b>`).join(" and ")} ${u.length > 1 ? "aren't" : "isn't"} on the shared station list yet. Pick ${u.length > 1 ? "them" : "it"} from the list so your fills count toward what members learn there.</span>
      ${u.map((x, i) => `<button type="button" class="link" style="justify-self:start" data-act="matchPrimary" data-i="${i}">Match ${esc(x.name)}${x.keys.length > 1 ? "" : x.keys[0] === "primaryGas" ? " (gas)" : " (E85)"}</button>`).join("")}</div>`;
  }

  // ---------- log a fill ----------
  // A stop starts at the owner's usual station for that fuel. `auto` marks a station the app filled in rather than one
  // the owner picked, so a receipt from another station, or switching the fuel, can replace it.
  const defaultStation = (kind) => { const s = S.settings; return kind === "e85" ? { station: s.primaryE85 || "", station_id: s.primaryE85Id || "" } : kind === "gas" ? { station: s.primaryGas || "", station_id: s.primaryGasId || "" } : { station: "", station_id: "" }; };
  function blankStop(kind) {
    const s = S.settings, d = defaultStation(kind);
    return { kind, station: d.station, station_id: d.station_id, auto: !!d.station, grade: s.gasGrade, ethanol: kind === "gas" ? null : "", fuelName: "",
      gallons: "", price: "", total: "", totalManual: false, note: "", noteKind: "", hl: {}, image: null, offerClaude: false, dateOffer: "", busy: false };
  }
  // In the preview, a new fill starts with the odometer reading that fits the sample log: the last fill plus the miles
  // this tank has gone (the gallons burned to reach today's miles to empty, at the log's own mpg). Owners of the real
  // app always type their own reading.
  function previewOdo(dte) {
    const fills = [...S.fills].filter((x) => num(x.odometer) !== null).sort((a, b) => String(a.date).localeCompare(String(b.date)) || Number(a.odometer) - Number(b.odometer));
    if (fills.length < 2) return "";
    const last = fills[fills.length - 1], car = S.car || {};
    // Since the last fill the car has run on that fill's fuel, so use the log's mileage on the same fuel: the miles after
    // each such fill over the gallons that refilled them.
    const fuel = (x) => [...new Set((x.stops || []).map((st) => st.kind))].sort().join("+"), galOf = (x) => (x.stops || []).reduce((b, st) => b + (Number(st.gallons) || 0), 0);
    const pairs = fills.slice(0, -1).map((x, i) => [x, fills[i + 1]]), same = pairs.filter(([x]) => fuel(x) === fuel(last));
    const use = same.length ? same : pairs, miles = use.reduce((a, [x, y]) => a + Number(y.odometer) - Number(x.odometer), 0), gal = use.reduce((a, [, y]) => a + galOf(y), 0);
    const mpg = gal ? miles / gal : 23.5;
    const left = (num(car.dte_a) ?? 0.95) + (num(dte) ?? 30) / (num(car.dte_b) || 20.4);
    return String(Math.round(Number(last.odometer) + Math.max(0, V.tank(carModel()) - left) * mpg));
  }
  const inPreview = () => !!(P && P.preview);
  function newForm(fromPlan) {
    const s = S.settings;
    const f = { id: null, date: today(), autoDate: true, odometer: "", dte: "", sensor_before: "", sensor_after: "", full: true, notes: "", target: s.target, plan: null, stops: [blankStop("e85"), blankStop("gas")], confirmDelete: false, error: "" };
    if (fromPlan) {
      const { as, p, dte, sensor } = currentPlan();
      if (p) { f.dte = String(dte); f.sensor_before = String(sensor); f.plan = { e85: p.e85gal, predicted: C.r1(p.predicted), e85Assumed: Math.round(as.value), ...(p.partial ? { gas: C.r1(p.gas) } : {}) };
        f.stops[0].note = p.e85gal > 0 ? `Plan: ${p.e85gal.toFixed(1)} gal of E85, then ${p.partial ? `${p.gas.toFixed(1)} gal of gas` : "fill to full with gas"}.` : `Plan: gas only, ${p.partial ? `${p.gas.toFixed(1)} gal` : "fill to full"}.`;
        f.planGal = { e85: p.e85gal.toFixed(1), gas: (p.partial ? "" : "~") + p.gas.toFixed(1) }; f.full = !p.partial;
        if (!(p.e85gal > 0)) f.stops = [blankStop("gas")]; }
      if (S.pump.which === "other") { f.stops[0].station = S.pump.other ? S.pump.other.name : ""; f.stops[0].station_id = S.pump.other ? S.pump.other.id : ""; f.stops[0].auto = false; }
    }
    if (onePump()) { f.one = true; f.target = null; f.stops = [blankStop("e85")]; }
    if (inPreview()) { f.odometer = previewOdo(f.dte); f.autoOdo = !!f.odometer; }
    return f;
  }
  function editForm(fill) {
    return { id: fill.id, one: onePump(), showEth: num(fill.sensor_before) !== null || num(fill.sensor_after) !== null,
      date: fill.date, odometer: String(fill.odometer ?? ""), noOdo: num(fill.odometer) === null, dte: fill.dte ?? "", sensor_before: fill.sensor_before ?? "", sensor_after: fill.sensor_after ?? "",
      full: fill.full !== false, notes: fill.notes || "", target: fill.target ?? (onePump() ? null : S.settings.target), plan: fill.plan || null, confirmDelete: false, error: "",
      stops: (fill.stops || []).map((st) => ({ ...blankStop(st.kind || "e85"), auto: false, ...st, gallons: st.gallons ?? "", price: st.price ?? "", total: st.total ?? "", ethanol: st.ethanol ?? (st.kind === "gas" ? null : ""), totalManual: st.total !== null && st.total !== undefined, note: "", noteKind: "", hl: {}, image: null })) };
  }
  // The most recent fill, so a new fill can show the last odometer reading.
  function lastFill() {
    return [...S.fills].filter((x) => num(x.odometer) !== null).sort((a, b) => String(a.date).localeCompare(String(b.date)) || Number(a.odometer) - Number(b.odometer)).pop() || null;
  }
  // More than this since the fill before is almost always a typo, usually an extra digit. Saved, it would put every
  // service reminder at "Due now", so the app asks once before saving it.
  const ODO_JUMP = 3000;
  // The fill just before this one by date (never the fill itself), to check its odometer reading against.
  function prevFill(f) {
    return [...S.fills].filter((x) => x.id !== f.id && num(x.odometer) !== null && String(x.date) <= String(f.date))
      .sort((a, b) => String(a.date).localeCompare(String(b.date)) || Number(a.odometer) - Number(b.odometer)).pop() || null;
  }
  // The first fill dated after this one. Its odometer should read higher, or one of the two dates is wrong.
  function nextFill(f) {
    return [...S.fills].filter((x) => x.id !== f.id && num(x.odometer) !== null && String(x.date) > String(f.date))
      .sort((a, b) => String(a.date).localeCompare(String(b.date)) || Number(a.odometer) - Number(b.odometer))[0] || null;
  }
  function odoCheck(f) {
    const prev = prevFill(f), next = nextFill(f), odo = num(f.odometer);
    if (odo === null) return null;
    if (next && odo > Number(next.odometer)) return { ok: false, text: `This fill is dated ${fmtDate(f.date)}, but your ${fmtDate(next.date)} fill has fewer miles (${miles(next.odometer)}). Check the date.` };
    if (!prev) return null;
    const gap = odo - Number(prev.odometer), at = `${miles(prev.odometer)} mi on ${fmtShort(prev.date)}`;
    if (gap <= 0) return { ok: false, text: `That's not more than your last fill (${at}). Check the reading.` };
    if (gap > ODO_JUMP) return { ok: false, text: `That's ${miles(gap)} mi since your last fill (${at}). Check for an extra digit.` };
    return { ok: true, text: `${miles(gap)} mi since your last fill (${at}).` };
  }
  function odoHint() {
    const f = S.form, last = lastFill();
    if (f && f.id && f.noOdo && num(f.odometer) === null) return { text: "No odometer reading on this fill. You can leave it blank.", warn: false };
    if (!f || !last) return { text: "", warn: false };
    const c = odoCheck(f);
    if (f.id) return c && !c.ok ? { text: c.text, warn: true } : { text: "", warn: false }; // editing: only speak up when it looks wrong
    if (num(f.odometer) === null) return { text: `Last fill: ${miles(last.odometer)} mi on ${fmtShort(last.date)}.`, warn: false };
    return c ? { text: c.text, warn: !c.ok } : { text: "", warn: false };
  }
  function updateOdoHint() { const el = $("#f-odo-hint"); if (!el) return; const h = odoHint(); el.textContent = h.text; el.className = h.warn ? "small note-warn" : "small muted"; }
  // ---------- fill (one pump) ----------
  // One screen for owners who fill from one pump: what the tank should take, then the fill itself. Editing a one-pump
  // fill from History uses the same form, without the estimate.
  function fillEstimate() {
    const f = S.form, st = f && f.stops[0], dte = num(f && f.dte);
    if (!st || dte === null || dte < 0) return null;
    const tank = V.tank(carModel()), left = C.fuelLeft(dte, S.car, tank), gal = Math.max(0, tank - left), price = stationPrice(st);
    return { dte, left, gal, price, cost: price ? gal * price.value : null, learned: !!(S.car && num(S.car.dte_n) >= 3) };
  }
  // The pump price to expect: the latest one members logged at this station, else this owner's own last one there.
  function stationPrice(st) {
    const fuel = st.kind === "e85" ? "E85" : st.kind === "gas" ? `${st.grade || S.settings.gasGrade} octane` : null;
    if (!fuel || !st.station) return null;
    const card = st.station_id ? (S.known || []).find((c) => String(c.id) === String(st.station_id)) : null;
    const fu = card && (card.fuels || []).find((x) => x.fuel === fuel && num(x.price));
    if (fu) return { value: num(fu.price), who: "members" };
    const same = (x) => x.kind === st.kind && (st.station_id ? x.station_id === st.station_id : x.station === st.station) && num(x.price);
    const mine = [...S.fills].sort((a, b) => String(b.date).localeCompare(String(a.date))).flatMap((x) => x.stops || []).find(same);
    return mine ? { value: num(mine.price), who: "you" } : null;
  }
  function fillEstHtml() {
    const e = fillEstimate(), st = S.form.stops[0], fuel = st.kind === "e85" ? "E85" : st.kind === "gas" ? "gas" : "fuel";
    if (!e) return `<div class="line"><span class="k">To fill</span><span class="v">— gal</span></div><p class="small soft">Enter miles to empty for the gallons and cost to expect.</p>`;
    const priceTxt = e.price ? `At $${e.price.value.toFixed(2)} a gallon, ${e.price.who === "members" ? `the latest ${fuel} price members logged here` : `your last ${fuel} price here`}. ` : "";
    const leftTxt = e.learned ? `About ${e.left.toFixed(1)} gal are left at ${e.dte} miles to empty, learned from your fills.`
      : `About ${e.left.toFixed(1)} gal should be left at ${e.dte} miles to empty. The app learns your car's real number from your fills.`;
    return `<div class="line"><span class="k">To fill</span><span class="v">~${e.gal.toFixed(1)} gal</span></div>
      ${e.cost !== null ? `<div class="line"><span class="k">About</span><span class="v mid">${money(e.cost)}</span></div>` : ""}
      <p class="small soft">${priceTxt}${leftTxt}</p>`;
  }
  function updateFillEst() {
    const el = $("#fillEst"); if (!el || !S.form) return;
    el.innerHTML = fillEstHtml(); el.classList.toggle("idle", !fillEstimate());
    const g = $("#ga0"), e = S.form.stops.length === 1 ? fillEstimate() : null; if (g) g.placeholder = e ? e.gal.toFixed(1) : "";
  }
  function vFill() {
    if (S.view === "pump" && (!S.form || S.form.id || !S.form.one)) S.form = newForm();
    const f = S.form, home = !f.id;
    if (!f.stops.length) f.stops.push(blankStop("e85"));
    const eth = f.showEth ? `<div class="grid2">
          <label class="field" for="f-before">Ethanol % before<input id="f-before" type="number" min="0" max="100" inputmode="decimal" data-f="sensor_before" value="${esc(f.sensor_before)}"></label>
          <label class="field" for="f-after">Ethanol % after<input id="f-after" type="number" min="0" max="100" inputmode="decimal" data-f="sensor_after" value="${esc(f.sensor_after)}" placeholder="Once it settles"></label></div>
        <p class="small muted">From your car's gauge or a scan tool. With both readings, the app measures this station's E85 itself.</p>`
      : `<button type="button" class="link" data-act="showEth" style="justify-self:start">Add ethanol readings (optional)</button>`;
    return `<header class="head"><div class="stack">${home ? `<span class="eyebrow">${P ? esc(P.name) : "GR Fuel Log"}</span>` : ""}<h1>${home ? "Fill up" : "Edit fill"}</h1></div></header>
      ${home ? `<div id="fillSuggest">${fillSuggestHtml()}</div>` : ""}
      <form class="gap" data-form="saveFill" novalidate>
        <section class="card">
          <div class="grid2">
            <label class="field" for="f-dte">Miles to empty<input id="f-dte" type="number" min="0" inputmode="decimal" data-f="dte" value="${esc(f.dte)}" placeholder="35"></label>
            <label class="field" for="f-odo">Odometer<input id="f-odo" type="number" min="0" inputmode="decimal" data-f="odometer" value="${esc(f.odometer)}"${home && lastFill() ? ` placeholder="Last: ${miles(lastFill().odometer)}"` : ""} aria-describedby="f-odo-hint"></label>
          </div>
          ${(() => { const h = odoHint(); return `<p id="f-odo-hint" class="small ${h.warn ? "note-warn" : "muted"}" aria-live="polite">${esc(h.text)}</p>`; })()}
          <label class="field" for="f-date">Date<input id="f-date" type="date" data-f="date" value="${esc(f.date)}" required></label>
        </section>
        ${home ? `<section class="dark readout${fillEstimate() ? "" : " idle"}" id="fillEst" aria-live="polite">${fillEstHtml()}</section>
          <button type="button" class="btn dark full" data-act="bigOpen">Pump screen</button>` : ""}
        <section class="card">
          <div class="head"><h2>At the pump</h2><span class="small muted">${S.settings.receiptMode === "off" ? "" : "Photos are read, then discarded"}</span></div>
          <div id="stops" class="gap">${f.stops.map(stopHtml).join("")}</div>
          ${f.stops.length < 2 ? `<button type="button" class="link" data-act="addStop" style="justify-self:start">Add a second pump (E85 and gas in one fill)</button>` : ""}
          <label class="check" for="f-full"><input id="f-full" type="checkbox" data-f="full" ${f.full ? "checked" : ""}>Filled to full</label>
          ${eth}
          <label class="field" for="f-notes">Notes<textarea id="f-notes" data-f="notes" rows="2">${esc(f.notes)}</textarea></label>
        </section>
        <p class="small muted" id="f-summary">${esc(formSummary())}</p>
        ${f.error ? `<p class="note-err" role="alert">${esc(f.error)}</p>` : ""}
        <div class="row"><button class="btn primary grow" type="submit" data-busy>Save fill</button>${home ? "" : `<button type="button" class="btn" data-act="cancelFill">Cancel</button>`}</div>
        ${f.id ? (f.confirmDelete ? `<div class="confirm"><span class="grow">Delete this fill for good?</span><button type="button" class="btn danger" data-act="deleteFill">Delete</button><button type="button" class="btn" data-act="keepFill">Keep it</button></div>`
          : `<button type="button" class="btn danger" data-act="askDeleteFill">Delete this fill</button>`) : ""}
      </form>`;
  }

  function vLog() {
    const f = S.form;
    return `<header class="head"><h1>${f.id ? "Edit fill" : "Log a fill"}</h1><span class="chip target">Target E${esc(f.target)}</span></header>
      <form class="gap" data-form="saveFill" novalidate>
        <section class="card">
          <div class="grid2">
            <label class="field" for="f-date">Date<input id="f-date" type="date" data-f="date" value="${esc(f.date)}" required></label>
            <label class="field" for="f-odo">Odometer<input id="f-odo" type="number" min="0" inputmode="decimal" data-f="odometer" value="${esc(f.odometer)}"${!f.id && lastFill() ? ` placeholder="Last: ${miles(lastFill().odometer)}"` : ""} aria-describedby="f-odo-hint"></label>
          </div>
          ${(() => { const h = odoHint(); return h.text ? `<p id="f-odo-hint" class="small ${h.warn ? "note-warn" : "muted"}" aria-live="polite">${esc(h.text)}</p>` : `<p id="f-odo-hint" class="small muted" aria-live="polite"></p>`; })()}
          <h2>Before filling</h2>
          <div class="grid2">
            <label class="field" for="f-dte">Miles to empty<input id="f-dte" type="number" min="0" inputmode="decimal" data-f="dte" value="${esc(f.dte)}"></label>
            <label class="field" for="f-before">Flex sensor (%)<input id="f-before" type="number" min="0" max="100" inputmode="decimal" data-f="sensor_before" value="${esc(f.sensor_before)}"></label>
          </div>
        </section>
        <section class="card">
          <div class="head"><h2>Pump stops</h2><span class="small muted">${S.settings.receiptMode === "off" ? "" : "Photos are read, then discarded"}</span></div>
          <div id="stops" class="gap">${f.stops.map(stopHtml).join("")}</div>
          <button type="button" class="btn" data-act="addStop">Add a pump stop</button>
        </section>
        <section class="card">
          <h2>After filling</h2>
          <label class="field" for="f-after">Flex sensor after the fill (%)<input id="f-after" type="number" min="0" max="100" inputmode="decimal" data-f="sensor_after" value="${esc(f.sensor_after)}" placeholder="Add once the gauge settles"></label>
          <label class="check" for="f-full"><input id="f-full" type="checkbox" data-f="full" ${f.full ? "checked" : ""}>Filled to full</label>
          <label class="field" for="f-notes">Notes<textarea id="f-notes" data-f="notes" rows="2">${esc(f.notes)}</textarea></label>
        </section>
        <p class="small muted" id="f-summary">${esc(formSummary())}</p>
        ${f.error ? `<p class="note-err" role="alert">${esc(f.error)}</p>` : ""}
        <div class="row"><button class="btn primary grow" type="submit" data-busy>Save fill</button><button type="button" class="btn" data-act="cancelFill">Cancel</button></div>
        ${f.id ? (f.confirmDelete ? `<div class="confirm"><span class="grow">Delete this fill for good?</span><button type="button" class="btn danger" data-act="deleteFill">Delete</button><button type="button" class="btn" data-act="keepFill">Keep it</button></div>` : `<button type="button" class="btn danger" data-act="askDeleteFill">Delete this fill</button>`) : ""}
      </form>`;
  }
  function stopHtml(st, i) {
    const s = S.settings, mode = s.receiptMode;
    const hl = (k) => (st.hl[k] === "missing" ? "missing" : st.hl[k] ? "hl" : "");
    const kinds = [["e85", "E85"], ["gas", `Gas · ${st.grade || s.gasGrade}`], ["other", "Other"]];
    const quota = S.quota ? Math.max(0, S.quota.daily_limit - S.quota.used_today) : null;
    const claudeOk = mode !== "phone" && mode !== "off";
    return `<div class="stop" data-i="${i}">
      ${S.form.one && S.form.stops.length < 2 ? "" : `<div class="head stop-head"><b>Stop ${i + 1}</b><button type="button" class="link" data-act="askRemoveStop" data-i="${i}">Remove</button></div>`}
      ${S.form.confirmStop === i ? (() => { const g = num(st.gallons), t = num(st.total) ?? (g !== null && num(st.price) !== null ? g * num(st.price) : null); const what = [g !== null ? `${g.toFixed(2)} gal` : "", t !== null ? money(t) : ""].filter(Boolean).join(", ");
        return `<div class="confirm" role="alert"><span class="grow">Delete stop ${i + 1}${what ? ` (${what})` : ""}?</span><button type="button" class="btn danger" data-act="removeStop" data-i="${i}">Delete</button><button type="button" class="btn" data-act="keepStop">Keep</button></div>`; })() : ""}
      <div class="seg" role="group" aria-label="Fuel for stop ${i + 1}">${kinds.map(([k, l]) => `<button type="button" data-act="stopKind" data-i="${i}" data-k="${k}" aria-pressed="${st.kind === k}">${esc(l)}</button>`).join("")}</div>
      ${st.kind === "gas" ? `<div class="${num(st.ethanol) !== null ? "grid2" : "stack"}"><label class="field" for="g${i}">Grade<select id="g${i}" data-s="grade" data-i="${i}">${gradeOptions(st.grade)}</select></label>
        ${num(st.ethanol) !== null ? `<label class="field" for="ge${i}">Ethanol %<input id="ge${i}" type="number" min="0" max="100" inputmode="decimal" data-s="ethanol" data-i="${i}" value="${esc(st.ethanol ?? "")}" placeholder="${C.gasEthanol(s, st.grade)}"></label>` : ""}</div>` : ""}
      ${st.kind === "other" ? `<div class="grid2" style="grid-template-columns:minmax(0,2fr) minmax(0,1fr)"><label class="field" for="fn${i}">What fuel<input id="fn${i}" type="text" data-s="fuelName" data-i="${i}" value="${esc(st.fuelName)}" placeholder="Race fuel, blender pump E30…"></label>
        <label class="field" for="oe${i}">Ethanol %<input id="oe${i}" type="number" min="0" max="100" inputmode="decimal" data-s="ethanol" data-i="${i}" value="${esc(st.ethanol ?? "")}" class="${hl("ethanol")}"></label></div>
        <p class="note">For ethanol-free gas, race fuel, a blender pump or any blend that isn't your usual. The math uses the ethanol % you enter.</p>` : ""}
      <div class="field"><span id="stl${i}">Station</span><button type="button" id="st${i}" class="pickbtn ${hl("station")}" data-act="pickStation" data-i="${i}" aria-labelledby="stl${i} st${i}"><span class="stack" style="gap:2px;min-width:0">${st.station ? esc(st.station) : `<span class="muted">Choose station</span>`}${st.station && !st.station_id ? `<span class="small muted">Not matched to the shared list. Tap to match it.</span>` : ""}</span>${icon("chevron", 18)}</button></div>
      <div class="grid3">
        <label class="field" for="ga${i}">Gallons<input id="ga${i}" type="number" min="0" inputmode="decimal" step="0.001" data-s="gallons" data-i="${i}" value="${esc(st.gallons)}" class="${hl("gallons")}"${planGalHint(i)}></label>
        <label class="field" for="pr${i}">$ per gal<input id="pr${i}" type="number" min="0" inputmode="decimal" step="0.001" data-s="price" data-i="${i}" value="${esc(st.price)}" class="${hl("price")}"></label>
        <label class="field" for="to${i}">Total $<input id="to${i}" type="number" min="0" inputmode="decimal" step="0.01" data-s="total" data-i="${i}" value="${esc(st.total)}" class="${hl("total")}" placeholder="auto"></label>
      </div>
      ${mode !== "off" ? `<input type="file" accept="image/*" capture="environment" id="ph${i}" data-photo="${i}" hidden><input type="file" accept="image/*" id="pl${i}" data-photo="${i}" hidden>
        <div class="row" style="align-items:center"><button type="button" class="btn" data-act="scan" data-i="${i}" ${st.busy ? "disabled" : ""}>${st.busy ? '<span class="spinner"></span>' : icon("camera", 20)}Scan receipt</button><button type="button" class="link" data-act="pickPhoto" data-i="${i}" ${st.busy ? "disabled" : ""}>Choose a photo</button></div>` : ""}
      ${st.note ? `<p class="${st.noteKind === "ok" ? "note-ok" : st.noteKind === "err" ? "note-err" : "note"}" aria-live="polite">${esc(st.note)}</p>` : ""}
      ${st.dateOffer && st.dateOffer !== S.form.date ? `<button type="button" class="btn" data-act="useReceiptDate" data-i="${i}" style="justify-self:start">Use ${fmtShort(st.dateOffer)}</button>` : ""}
      ${st.offerClaude && claudeOk && st.image ? `<button type="button" class="btn dark" data-act="claudeRead" data-i="${i}" ${st.busy || quota === 0 ? "disabled" : ""}>Read it with Claude <span class="small" style="color:var(--readout-soft)">· ${quota === null ? "" : quota + " left today"}</span></button>` : ""}
    </div>`;
  }
  function renderStops() { const el = $("#stops"); if (el) el.innerHTML = S.form.stops.map(stopHtml).join(""); updateSummary(); updateFillEst(); const sg = $("#fillSuggest"); if (sg) sg.innerHTML = fillSuggestHtml(); }
  function formSummary() {
    const t = C.stopTotals({ stops: cleanStops(S.form.stops) }, S.settings);
    if (!t.gallons) return "";
    const parts = [t.e85 && `${t.e85.toFixed(2)} E85`, t.gas && `${t.gas.toFixed(2)} gas`, t.other && `${t.other.toFixed(2)} other`].filter(Boolean).join(", ");
    return `${t.gallons.toFixed(2)} gal so far (${parts}) for ${money(t.cost)}.`;
  }
  function updateSummary() { const el = $("#f-summary"); if (el) el.textContent = formSummary(); }
  // The pump plan's gallons, shown faded in the first stop of that fuel as a reminder.
  function planGalHint(i) {
    if (S.form && S.form.one) { const e = S.form.stops.length === 1 ? fillEstimate() : null; return e ? ` placeholder="${e.gal.toFixed(1)}" aria-description="About ${e.gal.toFixed(1)} gallons to fill"` : ""; }
    const f = S.form, st = f && f.stops[i], g = f && f.planGal && st ? f.planGal[st.kind] : null;
    if (!g || f.stops.findIndex((x) => x.kind === st.kind) !== i) return "";
    return ` placeholder="${esc(g)}" aria-description="Pump plan: ${esc(g.replace("~", "about "))} gallons"`;
  }
  // A gas stop's grades: pump gas, then race fuel (no ethanol), plus the stop's own grade when it's in neither list
  // (an octane read from a receipt, like 108).
  function gradeOptions(cur) {
    const g = num(cur), extra = g !== null && !C.GRADES.includes(g) && !C.RACE_GRADES.includes(g) ? g : null;
    const add = (list, fits) => (extra !== null && fits ? [...list, extra].sort((a, b) => a - b) : list);
    const opt = (v) => `<option value="${v}" ${g === v ? "selected" : ""}>${v} octane</option>`;
    return `${add(C.GRADES, extra < 100).map(opt).join("")}<optgroup label="Race fuel, no ethanol">${add(C.RACE_GRADES, extra >= 100).map(opt).join("")}</optgroup>`;
  }
  function cleanStops(stops) {
    return stops.map((st) => {
      const g = num(st.gallons), p = num(st.price); let t = num(st.total);
      if (t === null && g !== null && p !== null) t = Math.round(g * p * 100) / 100;
      const out = { kind: st.kind, station: String(st.station || "").trim(), gallons: g, price: p, total: t };
      if (st.station_id) out.station_id = st.station_id;
      if (st.kind === "gas") { out.grade = Number(st.grade) || S.settings.gasGrade; if (num(st.ethanol) !== null) out.ethanol = num(st.ethanol); }
      if (st.kind === "other") { out.fuelName = String(st.fuelName || "").trim(); out.ethanol = num(st.ethanol); }
      return out;
    }).filter((st) => st.gallons !== null || st.total !== null);
  }
  async function saveFill() {
    const f = S.form; f.error = "";
    const fail = (m) => { f.error = m; render(); };
    if (!/^\d{4}-\d\d-\d\d$/.test(f.date)) return fail("Enter the fill date.");
    const odo = num(f.odometer);
    if (odo === null ? !(f.id && f.noOdo) : odo <= 0) return fail("Enter the odometer reading.");
    if (odo !== null && odo >= 2000000) return fail("Check the odometer reading. It's over 2 million miles.");
    const chk = odo === null ? null : odoCheck(f);
    if (chk && !chk.ok && inPreview()) { const fit = previewOdo(f.dte); return fail(`${chk.text} This demo's numbers follow its sample log${fit ? `, so use a reading like ${miles(Number(fit))}` : ""}.`); }
    const asked = `${odo} ${f.date}`; // asked once per reading and date
    if (chk && !chk.ok && f.odoOk !== asked) { f.odoOk = asked; return fail(`${chk.text} If it's right, tap Save fill again.`); }
    const dte = num(f.dte);
    if (dte !== null && dte < 0) return fail("Miles to empty can't be negative.");
    if (dte !== null && dte >= 1000) return fail("Check the miles to empty. It's 1,000 or more.");
    const stops = cleanStops(f.stops);
    if (!stops.length) return fail(f.one ? "Enter the gallons." : "Add the gallons for at least one pump stop.");
    if (stops.some((s) => s.gallons === null)) return fail("Every pump stop needs its gallons.");
    if (stops.some((s) => s.gallons < 0 || (s.price !== null && s.price < 0) || (s.total !== null && s.total < 0))) return fail("Gallons, prices and totals can't be negative.");
    if (stops.some((s) => s.kind === "other" && (s.ethanol === null || s.ethanol < 0 || s.ethanol > 100))) return fail("Enter the ethanol % for each Other fuel stop.");
    if (stops.some((s) => s.kind === "gas" && s.ethanol !== undefined && (s.ethanol < 0 || s.ethanol > 100))) return fail("The gas ethanol % must be between 0 and 100.");
    const gallons = stops.reduce((a, s) => a + s.gallons, 0);
    const tank = V.tank(carModel());
    if (gallons > tank + 1) return fail(`That's ${gallons.toFixed(2)} gal, more than the ${tank} gal tank holds. Check the gallons.`);
    for (const [k, label] of [["sensor_before", "The before reading"], ["sensor_after", "The after reading"]]) { const v = num(f[k]); if (v !== null && (v < 0 || v > 100)) return fail(`${label} must be between 0 and 100.`); }
    const row = { date: f.date, odometer: odo, dte: num(f.dte), sensor_before: num(f.sensor_before), sensor_after: num(f.sensor_after), full: !!f.full,
      target: num(f.target), stops, plan: f.plan, notes: String(f.notes || "").trim() || null };
    if (!f.id) row.id = crypto.randomUUID ? crypto.randomUUID() : null; // its own id, so a retry can't save it twice
    if (!row.id) delete row.id;
    const waiting = f.id && queue().some((x) => x.op === "insert" && x.row.id === f.id);
    const res = S.offline || S.offlineAuth || waiting ? { error: { message: "offline" } } : f.id ? await sb.from("fills").update(row).eq("id", f.id) : await sb.from("fills").insert(row);
    if (res.error && netErr(res.error) && !inPreview() && (row.id || f.id)) {
      enqueue(f.id ? { op: "update", id: f.id, row } : { op: "insert", row });
      S.form = null; toast(waiting ? "Saved on this phone. It uploads when you're back online." : "No connection, so it's saved on this phone. It uploads when you're back online.");
      go("history"); return;
    }
    if (res.error) return fail(S.offline ? "You're offline. Save again once you have a signal." : "Couldn't save. Check your connection and try again.");
    // Saved: this replaces a "Station set · Undo" note for one of the form's stops, which has nothing left to undo.
    S.form = null; toast(f.id ? "Fill updated." : "Fill saved.");
    await reloadFills();
    // Service reminders count from the first odometer reading the app has for this car.
    if (odo && num(S.settings.serviceStart) === null) await saveSettings({ ...S.settings, serviceStart: odo });
    refreshLearning(); go("history");
  }

  // ---------- receipt reading ----------
  async function shrink(file, maxSide = 1568) {
    const bmp = await createImageBitmap(file, { imageOrientation: "from-image" });
    const scale = Math.min(1, maxSide / Math.max(bmp.width, bmp.height));
    const c = document.createElement("canvas"); c.width = Math.round(bmp.width * scale); c.height = Math.round(bmp.height * scale);
    c.getContext("2d").drawImage(bmp, 0, 0, c.width, c.height);
    const blob = await new Promise((r) => c.toBlob(r, "image/jpeg", 0.85));
    const base64 = await new Promise((r) => { const fr = new FileReader(); fr.onload = () => r(String(fr.result).split(",")[1]); fr.readAsDataURL(blob); });
    return { blob, base64 };
  }
  let tesseractLoading = null;
  function loadTesseract() {
    if (window.Tesseract) return Promise.resolve();
    if (!tesseractLoading) tesseractLoading = new Promise((ok, bad) => { const sc = document.createElement("script"); sc.src = "https://cdn.jsdelivr.net/npm/tesseract.js@7.0.0/dist/tesseract.min.js"; sc.onload = ok; sc.onerror = bad; document.head.appendChild(sc); });
    return tesseractLoading;
  }
  async function phoneText(blob) {
    await loadTesseract();
    const worker = await window.Tesseract.createWorker("eng");
    try { const { data } = await worker.recognize(blob); return data.text || ""; } finally { await worker.terminate(); }
  }
  function applyReceipt(i, r, source) {
    const st = S.form.stops[i]; st.hl = {};
    const filled = [];
    if (r.fuel === "e85" || r.fuel === "E85") { st.kind = "e85"; filled.push("fuel"); }
    else if (r.fuel === "gas") { st.kind = "gas"; const oct = num(r.octane); if (oct !== null && oct > 0 && oct <= C.MAX_OCTANE) st.grade = oct; filled.push("fuel"); }
    else if (r.fuel === "other") {
      // Race fuel read as "other" but with its octane printed is gas, from the race grades (no ethanol).
      const oct = num(r.octane);
      if (oct !== null && oct >= 100 && oct <= C.MAX_OCTANE) { st.kind = "gas"; st.grade = oct; filled.push("fuel"); } else st.kind = "other";
    }
    // A read with an impossible ethanol % (over 100 is more than pure ethanol) or octane is ignored. Race fuel octane
    // runs past 100, up to C.MAX_OCTANE.
    const eth = num(r.ethanol ?? r.ethanol_percent);
    if (eth !== null && eth >= 0 && eth <= 100 && st.kind !== "e85") st.ethanol = eth;
    if (r.station) {
      if (!st.station_id) { const m = matchKnown(r.station); if (m) { st.station = m.name; st.station_id = m.id; } else st.station = matchStation(r.station); st.auto = false; }
      st.hl.station = 1; filled.push("station");
    }
    const g = num(r.gallons), p = num(r.price ?? r.price_per_gallon), t = num(r.total);
    if (g !== null && g > 0 && g < 40) { st.gallons = String(g); st.hl.gallons = 1; filled.push("gallons"); } else st.hl.gallons = "missing";
    if (p !== null && p > 0 && p <= C.MAX_PRICE) { st.price = String(p); st.hl.price = 1; filled.push("price"); }
    if (t !== null && t > 0 && t < 400) { st.total = String(t); st.totalManual = true; st.hl.total = 1; filled.push("total"); }
    // The fill keeps the actual day. The receipt's date only checks it: another recent day is offered, never set.
    let dateNote = ""; st.dateOffer = "";
    if (!S.form.id) {
      freshDate();
      const chk = C.checkReceiptDate(r.date, S.form.date, today()), on = fmtDate(S.form.date);
      if (chk === "recent") { st.dateOffer = r.date; dateNote = ` The receipt says ${fmtDate(r.date)}; this fill is dated ${on}.`; }
      else if (chk === "wrong") dateNote = ` The receipt's date read as ${fmtDate(r.date)}. That looks wrong, so this fill stays on ${on}.`;
    }
    const ok = filled.includes("gallons") && (filled.includes("price") || filled.includes("total"));
    // A station the app filled in (the owner's usual one) gives way to a receipt from somewhere else: only after a read
    // that worked, only for a different brand (the usual station's own receipt keeps it), and only to a station on file
    // or a name Claude read. Without a station on the receipt, a new fuel moves it to that fuel's usual station.
    if (ok && st.auto) {
      const brand = (x) => C.stationKey(x).split(" ")[0] || "";
      if (r.station && brand(r.station) && brand(r.station) !== brand(st.station)) {
        const m = matchKnown(r.station), mb = m && brand(`${m.brand || ""} ${m.name}`) === brand(r.station) ? m : null;
        if (mb) Object.assign(st, { station: mb.name, station_id: mb.id, auto: false });
        else if (source === "claude") {
          // "EVANSVILLE COSTCO" is still the usual Costco, so it keeps its place on the shared station list.
          const name = matchStation(r.station), usual = name === st.station && C.stationKey(r.station).split(" ").includes(brand(st.station));
          if (!usual) Object.assign(st, { station: name, station_id: "", auto: false });
        }
      } else if (!r.station && filled.includes("fuel") && defaultStation(st.kind).station) Object.assign(st, defaultStation(st.kind), { auto: true });
    }
    st.note = ok ? `${source === "claude" ? "Read by Claude" : "Read on your phone"}. Check the highlighted numbers before saving.` : source === "claude" ? "Claude couldn't read this receipt clearly. Type the numbers in." : "Your phone couldn't read every number on this receipt.";
    st.note += dateNote;
    st.noteKind = ok ? "ok" : "err";
    return ok;
  }
  function matchStation(text) {
    const known = [S.settings.primaryE85, S.settings.primaryGas, ...S.stations.map((s) => s.display_name), ...S.fills.flatMap((f) => (f.stops || []).map((s) => s.station))].filter(Boolean);
    const words = C.stationKey(text).split(" ").filter((w) => w.length > 2);
    const hit = known.find((k) => words.some((w) => C.stationKey(k).split(" ").includes(w)));
    return hit || String(text).slice(0, 60);
  }
  async function scanReceipt(i, file) {
    const st = S.form.stops[i], mode = S.settings.receiptMode;
    st.busy = true; st.note = "Preparing the photo…"; st.noteKind = ""; st.offerClaude = false; renderStops();
    try { st.image = await shrink(file); } catch { st.busy = false; st.note = "That photo couldn't be opened. Try another one."; st.noteKind = "err"; renderStops(); return; }
    if (mode === "claude") { st.busy = false; return claudeRead(i); }
    st.note = "Reading on your phone…"; renderStops();
    let ok = false;
    try { ok = applyReceipt(i, C.parseReceiptText(await phoneText(st.image.blob)), "phone"); }
    catch { st.note = "Your phone couldn't read this receipt."; st.noteKind = "err"; }
    st.busy = false;
    if (ok || mode === "phone") st.image = null;
    else {
      // The phone missed a number: hand the photo to Claude right away while today's and this month's reads last.
      await refreshQuota();
      const q = S.quota;
      const left = q ? Math.min(q.daily_limit - q.used_today, (q.month_cap ?? Infinity) - (q.month_used ?? 0)) : 1;
      if (left > 0) { renderStops(); updateDateInput(); return claudeRead(i); }
      st.offerClaude = true;
    }
    renderStops(); updateDateInput();
  }
  async function claudeRead(i) {
    const st = S.form.stops[i];
    if (!st.image) return;
    st.busy = true; st.note = "Claude is reading the receipt…"; st.noteKind = ""; renderStops();
    const { data, error } = await sb.functions.invoke("read-receipt", { body: { image: st.image.base64, media_type: "image/jpeg" } });
    st.busy = false;
    if (error) {
      let code = "";
      try { code = (await error.context.json()).error; } catch { /* no body */ }
      st.note = { daily_limit: "You've used today's Claude reads. Type the numbers in, or try tomorrow.", month_cap: "This month's Claude reads are used up, so the app is using phone reading only until next month.",
        not_configured: "Claude reading isn't switched on yet. Type the numbers in.", unreadable: "Claude couldn't read this receipt clearly. Type the numbers in." }[code] || "Couldn't reach Claude. Check your signal and try again.";
      st.noteKind = "err"; st.offerClaude = code !== "daily_limit" && code !== "month_cap" && code !== "unreadable";
    } else {
      applyReceipt(i, data.receipt || {}, "claude");
      st.image = null; st.offerClaude = false;
    }
    await refreshQuota(); renderStops(); updateDateInput();
  }
  // A form left open in the background since another day moves to today, unless the owner chose its date.
  function freshDate() { const f = S.form; if (f && !f.id && f.autoDate && f.date !== today()) { f.date = today(); updateDateInput(); } }
  document.addEventListener("visibilitychange", () => { if (document.visibilityState === "visible") freshDate(); });
  function updateDateInput() { const d = $("#f-date"); if (d && S.form) { d.value = S.form.date; updateOdoHint(); } }

  // ---------- history ----------
  function vHistory() {
    const rows = C.deriveRows(S.fills, S.settings);
    if (!rows.length) return onePump() ? `<h1>History</h1><section class="card"><p class="muted">No fills yet. Log your first one from the Fill tab and it shows up here with its gallons, cost and cost per mile.</p><a class="btn primary" href="#pump">Log a fill</a></section>`
      : `<h1>History</h1><section class="card"><p class="muted">No fills yet. Log your first one from the Log tab and it shows up here with its blend, cost and cost per mile.</p><a class="btn primary" href="#log">Log a fill</a></section>`;
    if (onePump()) return vHistoryOne(rows);
    const last = C.summarize(rows.slice(-5)), all = C.summarize(rows);
    const stat = (v, k) => `<div class="stat"><b>${v}</b><span>${k}</span></div>`;
    const chartRows = rows.filter((r) => r.blend !== null).slice(-10);
    const vals = chartRows.map((r) => r.blend), tgt = S.settings.target;
    const lo = Math.min(tgt - 8, ...vals) - 2, hi = Math.max(tgt + 8, ...vals) + 2, H = 130, pad = 12;
    const y = (v) => (pad + (hi - v) / (hi - lo) * (H - 2 * pad)).toFixed(1) + "px";
    const color = { on: "var(--good)", low: "var(--low)", high: "var(--high)", danger: "var(--danger)", none: "var(--muted)" };
    const grid = [Math.ceil(lo / 10) * 10, Math.ceil(lo / 10) * 10 + 10, Math.ceil(lo / 10) * 10 + 20].filter((v) => v < hi);
    const chart = chartRows.length ? `<div class="chart" role="img" aria-label="Blend after each of the last ${chartRows.length} fills">
        <div class="bandarea" style="top:${y(tgt + 3)};height:${(6 / (hi - lo) * (H - 2 * pad)).toFixed(1)}px"></div>
        ${grid.map((v) => `<div class="gl" style="top:${y(v)}"><span>E${v}</span></div>`).join("")}
        ${chartRows.map((r, i) => `<div class="dot" style="left:calc(34px + ${((i + 0.5) / chartRows.length * 88).toFixed(1)}%);top:${y(r.blend)};background:${color[r.band]}"></div>`).join("")}
      </div><div class="legend"><span><i style="background:var(--good)"></i>On target, within 3</span><span><i style="background:var(--low)"></i>More than 3 low</span><span><i style="background:var(--high)"></i>More than 3 high</span></div>` : "";
    const label = { on: "on target", low: "low", high: "high", danger: "near limit", none: "no reading" };
    return `<h1>History</h1>
      <section class="card"><h2>Last 5 fills</h2>
        <div class="stats">${stat(last.cpm === null ? "—" : "$" + last.cpm.toFixed(3), "Cost per mile")}${stat(last.mpg === null ? "—" : last.mpg.toFixed(1), "MPG")}${stat(last.avgBlend === null ? "—" : "E" + last.avgBlend.toFixed(1), "Average blend")}${stat(last.onTarget === null ? "—" : Math.round(last.onTarget * 100) + "%", "On target")}</div>
        ${chart}
        <p class="small muted num">All time: ${all.count} fills, ${money(all.spent)} spent${all.cpm === null ? "" : `, $${all.cpm.toFixed(3)} per mile`}${all.mpg === null ? "" : `, ${all.mpg.toFixed(1)} mpg`}${all.onTarget === null ? "" : `, ${Math.round(all.onTarget * 100)}% on target`}.</p>
      </section>
      <p class="small muted">Tap a fill to edit or delete it.</p>
      <section class="card list">${[...rows].reverse().map((r) => `<button type="button" class="item" data-act="editFill" data-id="${esc(r.f.id)}">
          <span class="t">${fmtDate(r.f.date)}${r.f._queued ? ` <span class="chip queued">Waiting to upload</span>` : ""}</span><span class="r"><span class="chip ${r.band}">${r.blend === null ? "no reading" : `E${C.r1(r.blend)} · ${label[r.band]}`}</span></span>
          <span class="d num">${num(r.f.odometer) === null ? "Odometer not recorded" : miles(r.f.odometer) + " mi"} · ${r.t.e85 ? r.t.e85.toFixed(2) + " E85" : ""}${r.t.gas ? " + " + r.t.gas.toFixed(2) + " gas" : ""}${r.t.other ? " + " + r.t.other.toFixed(2) + " other" : ""}</span>
          <span class="d r num">${money(r.t.cost)}${r.cpm ? " · $" + r.cpm.toFixed(3) + "/mi" : ""}</span></button>`).join("")}</section>`;
  }

  // History for one-pump owners: gallons, cost and mileage, with each fill's fuel instead of a blend.
  function vHistoryOne(rows) {
    // Each fill's own fuel: the car runs on it until the next fill, whose gallons replace what it burned. So its mileage
    // and cost per mile are known once the next fill is in, and a gas fill shows gas's numbers, not the E85 before it.
    const tank = rows.map((r, i) => {
      const n = rows[i + 1];
      if (!n || !n.miles || !(n.t.gallons > 0) || !(r.t.gallons > 0) || n.f.full === false || r.f.full === false) return null;
      const cost = r.t.cost > 0 ? (r.t.cost / r.t.gallons) * n.t.gallons : null;
      return { miles: n.miles, gal: n.t.gallons, cost, mpg: n.miles / n.t.gallons, cpm: cost === null ? null : cost / n.miles };
    });
    // The summaries use the same tanks: the last 5 fills' fuel, and all of it.
    const sum = (rs, tks) => {
      const priced = tks.filter((t) => t.cost !== null), m = tks.reduce((a, t) => a + t.miles, 0), g = tks.reduce((a, t) => a + t.gal, 0);
      const pm = priced.reduce((a, t) => a + t.miles, 0), c = priced.reduce((a, t) => a + t.cost, 0), gal = rs.reduce((a, r) => a + r.t.gallons, 0);
      return { count: rs.length, gal, avgGal: rs.length ? gal / rs.length : null, spent: rs.reduce((a, r) => a + r.t.cost, 0), cpm: pm ? c / pm : null, mpg: g ? m / g : null };
    };
    const last = sum(rows.slice(-5), tank.slice(-6).filter(Boolean).slice(-5)), all = sum(rows, tank.filter(Boolean));
    const stat = (v, k) => `<div class="stat"><b>${v}</b><span>${k}</span></div>`;
    const fuelOf = (r) => {
      const kinds = [r.t.e85 && "e85", r.t.gas && "gas", r.t.other && "other"].filter(Boolean);
      if (kinds.length > 1) return { chip: r.blend === null ? "E85 + gas" : `E${C.r1(r.blend)} blend`, cls: "none", what: "" };
      const g = (r.f.stops || []).find((x) => x.kind === "gas");
      return { e85: { chip: "E85", cls: "on", what: "E85" }, gas: { chip: `Gas · ${g && g.grade ? g.grade : S.settings.gasGrade}`, cls: "none", what: "gas" }, other: { chip: "Other", cls: "none", what: "other" } }[kinds[0]] || { chip: "No gallons", cls: "none", what: "" };
    };
    return `<h1>History</h1>
      <section class="card"><h2>Last 5 fills</h2>
        <div class="stats">${stat(last.cpm === null ? "—" : "$" + last.cpm.toFixed(3), "Cost per mile")}${stat(last.mpg === null ? "—" : last.mpg.toFixed(1), "MPG")}${stat(last.avgGal === null ? "—" : last.avgGal.toFixed(1) + " gal", "Average fill")}${stat(money(last.spent), "Spent")}</div>
        <p class="small muted num">All time: ${all.count} fill${all.count === 1 ? "" : "s"}, ${all.gal.toFixed(1)} gallons, ${money(all.spent)} spent${all.cpm === null ? "" : `, $${all.cpm.toFixed(3)} per mile`}${all.mpg === null ? "" : `, ${all.mpg.toFixed(1)} mpg`}.</p>
      </section>
      <p class="small muted">Tap a fill to edit or delete it. Each fill's cost per mile and mpg show once the next fill is in.</p>
      <section class="card list">${rows.map((r, i) => [r, tank[i]]).reverse().map(([r, tk]) => { const fu = fuelOf(r); return `<button type="button" class="item" data-act="editFill" data-id="${esc(r.f.id)}">
          <span class="t">${fmtDate(r.f.date)}${r.f._queued ? ` <span class="chip queued">Waiting to upload</span>` : ""}</span><span class="r"><span class="chip ${fu.cls}">${esc(fu.chip)}</span></span>
          <span class="d num">${num(r.f.odometer) === null ? "Odometer not recorded" : miles(r.f.odometer) + " mi"} · ${fu.what ? `${r.t.gallons.toFixed(2)} gal ${fu.what}` : [r.t.e85 && `${r.t.e85.toFixed(2)} E85`, r.t.gas && `${r.t.gas.toFixed(2)} gas`, r.t.other && `${r.t.other.toFixed(2)} other`].filter(Boolean).join(" + ")}${tk ? ` · ${tk.mpg.toFixed(1)} mpg` : ""}</span>
          <span class="d r num">${money(r.t.cost)}${tk && tk.cpm !== null ? " · $" + tk.cpm.toFixed(3) + "/mi" : ""}</span></button>`; }).join("")}</section>`;
  }

  // ---------- community ----------
  async function loadCommunity() {
    const [{ data }] = await Promise.all([sb.rpc("community_stats", { p_days: S.communityDays || null }), loadKnown()]);
    S.community = data || { owners: 0, stations: [], blends: [], grades: [] };
    if (S.view === "community") render();
  }
  function vCommunity() {
    const c = S.community;
    const head = `<div class="stack"><h1>Community</h1><p class="muted">${c ? `${c.owners} owner${c.owners === 1 ? "" : "s"} sharing · ${S.communityDays ? "last 90 days" : "all time"}` : "Loading…"}</p></div>
      <div class="seg" role="group" aria-label="Time span"><button type="button" data-act="days" data-d="90" aria-pressed="${S.communityDays === 90}">Last 90 days</button><button type="button" data-act="days" data-d="0" aria-pressed="${!S.communityDays}">All time</button></div>`;
    if (!c) return head;
    const pos = (v) => ((Math.min(85, Math.max(50, v)) - 50) / 35 * 100).toFixed(1) + "%";
    const stations = c.stations.length ? c.stations.map((s) => `<div class="stack" style="gap:6px"><div class="head"><span>${esc(s.name)}</span><span class="big" style="font:700 28px/1 var(--display)">E${s.value}</span></div>
        <div class="bar"><div class="fill" style="width:${pos(s.value)}"></div>${s.switch_from ? `<div class="was" style="left:${pos(s.switch_from)}"></div>` : ""}</div>
        <span class="small soft">${s.switch_date ? `Switched from E${s.switch_from} on ${fmtShort(s.switch_date)} · ` : ""}${s.n} fills from ${s.owners} owners</span></div>`).join("")
      : `<p class="soft">No station has a measured E85 strength yet. It's worked out from fills with flex sensor readings before and after.</p>`;
    const blends = c.blends.length ? `<table><thead><tr><th>Blend</th><th class="n">$/mile</th><th class="n">MPG</th><th class="n">Fills</th></tr></thead><tbody>${c.blends.map((b) => `<tr><td>${esc(b.label)}</td><td class="n">$${Number(b.cpm).toFixed(3)}</td><td class="n">${b.mpg ?? "—"}</td><td class="n">${b.n}</td></tr>`).join("")}</tbody></table>` : `<p class="muted small">Shows once a blend range has fills from 2 or more owners.</p>`;
    const grades = c.grades.length ? `<div class="grid3">${c.grades.map((g) => `<div class="stat"><b style="font-size:22px">$${Number(g.cpm).toFixed(3)}</b><span>${esc(g.grade)} octane</span></div>`).join("")}</div>` : `<p class="muted small">Shows once a grade has fills from 2 or more owners.</p>`;
    const known = S.known || [];
    const shown = S.allStations ? known : known.slice(0, 8);
    const stationList = `<section class="card list"><h2 style="padding-top:10px">Stations members use</h2>${known.length ? shown.map((k) => stationRow(k, "openStation")).join("") : `<p class="small muted" style="padding-bottom:10px">Stations show up here once a member logs a fill there.</p>`}
      ${known.length > shown.length ? `<button type="button" class="link" data-act="allStations" style="padding-bottom:12px">Show all ${known.length}</button>` : ""}</section>`;
    return head + stationList + `<section class="dark"><h2>Real E85 strength by station</h2>${stations}<p class="small dim">Bar runs from E50 to E85. Grey tick: the reading before the last blend switch.</p></section>
      ${S.moreNumbers ? `<section class="card"><h2>Cost per mile by blend</h2>${blends}</section>
      <section class="card"><h2>Cost per mile by gas grade</h2>${grades}${c.on_target !== null && c.on_target !== undefined ? `<p><b>${c.on_target}%</b> of shared fills landed within 3 points of their owner's target.</p>` : ""}</section>`
        : `<button type="button" class="link" data-act="moreNumbers" style="justify-self:start">More numbers: cost per mile by blend and gas grade</button>`}
      <section class="card" style="background:var(--sunken)"><p class="small"><b>${S.settings.share ? "Your fills are shared." : "Your fills are private."}</b> Only the month, station, blend, E85 strength, mpg, cost per mile and pump prices leave a log. Stations show their name and address, but never who fills there.</p><a href="#car" class="link">Change sharing</a></section>`;
  }

  // ---------- more, oil, learned ----------
  function vMore() {
    const next = V.sortRows(serviceState().rows).filter((r) => r.level !== "off")[0];
    const items = [
      ["service", "Service", next && next.dueMiles !== null ? `Next: ${next.name}. ${dueTxt(next)}` : "Oil changes and scheduled service reminders", next ? svcChip(next) : ""],
      ["learned", "What the app has learned", onePump() ? "E85 strength, fuel left" : "E85 strength, your sensor, fuel left, accuracy", ""],
      ["car", "Your car and settings", onePump() ? "Model year, how you fill up, gas, receipts, sharing" : "Model year, target, tune limit, gas, receipts, sharing", ""],
      ...(HOWTO ? [[HOWTO, "How to use the app", "A 90-second video on YouTube", ""]] : []),
      P ? ["about", "About and contact", `Contact ${P.logo.alt}, the app's version, where its data comes from`, ""] : ["about", "About and disclaimer", "What the app is and where its data comes from", ""],
    ];
    if (isAdmin()) items.push(["admin", "Admin", "Sign-ups, warnings, receipt budget", ""]);
    return `<div class="stack"><h1>More</h1><p class="muted">Signed in as ${esc(S.profile.handle || S.user.email)}</p></div>
      <nav class="card list" aria-label="More">${items.map(([href, t, d, badge]) => `<a class="item" ${/^https:/.test(href) ? `href="${esc(href)}" target="_blank" rel="noopener"` : `href="#${href}"`} style="grid-template-columns:minmax(0,1fr) auto auto;align-items:center"><span class="stack"><span class="t">${t}</span><span class="d">${esc(d)}</span></span>${badge || "<span></span>"}${icon("chevron", 18)}</a>`).join("")}</nav>
      <button class="btn full" data-act="signOut">Sign out</button>`;
  }
  // ---------- service ----------
  // Which car this is. GR Fuel Log is for the GR Corolla; a partner version lets the owner choose.
  const carModel = () => S.settings.model || (P && P.models ? "" : "grc");
  // How this owner fills up. One pump: E85 (or gas when there's no E85) and the car adapts on its own, like OE flex fuel,
  // so the app logs miles to empty and gallons. Two pumps: E85 and gas in one fill, planned to hit a target blend.
  // Owners from before the choice existed blend, so no setting means two pumps.
  const onePump = () => S.settings.pumps === "one";
  const carName = () => { const m = P && P.models ? P.models.find((x) => x.id === carModel()) : null, c = V.CARS[carModel()]; return m ? m.name : c ? c.name : "car"; };
  const odoNow = () => Math.max(0, ...S.fills.map((f) => Number(f.odometer) || 0), ...S.svcLog.map((o) => Number(o.odometer) || 0));
  // Every reminder for this car and where it stands. Until the model year is known, only the oil change shows.
  function serviceState() {
    const s = S.settings, model = carModel(), info = V.resolve(model, s.year, s.trans);
    const list = s.year && info.car ? V.items(model, s.year, s.trans) : [V.oilItem(model)];
    const overrides = { ...(s.service || {}) };
    if (num(s.oilMiles) !== null || num(s.oilMonths) !== null) overrides.oil = { ...(overrides.oil || {}), miles: s.oilMiles, months: s.oilMonths };
    const odo = odoNow();
    // Counting starts at the odometer the app first knew; until that's saved, count from where the car is now.
    return { info, odo, rows: V.status(list, S.svcLog, odo, today(), { start: num(s.serviceStart) ?? (odo || null), overrides }) };
  }
  function dueTxt(r) {
    if (r.level === "off") return "Reminder off";
    if (r.dueMiles === null) return "Starts counting after your first fill";
    if (r.level === "due") return r.milesLeft !== null && r.milesLeft < 0 ? `Due now, ${miles(-r.milesLeft)} miles over` : r.daysLeft !== null && r.daysLeft < 0 ? `Due now, ${-r.daysLeft} days over` : "Due now";
    const byDays = r.daysLeft !== null && (r.milesLeft === null || r.daysLeft / 30 < r.milesLeft / 1000);
    return r.level === "soon" ? (byDays ? `Due in ${r.daysLeft} days` : `Due in ${miles(Math.max(0, r.milesLeft))} miles`)
      : `Due at ${miles(r.dueMiles)} mi${r.dueDate ? ` or ${fmtDate(r.dueDate)}` : ""}`;
  }
  const svcChip = (r) => (r.level === "due" ? `<span class="chip due">Due now</span>` : r.level === "soon" ? `<span class="chip soon">Due soon</span>` : r.level === "off" ? `<span class="chip none">Off</span>` : "");
  // The note on the pump screen: the most pressing service, with Done and Later.
  function serviceNoteHtml() {
    const nag = V.nagging(serviceState().rows, today());
    if (!nag.length) return "";
    const r = nag[0], more = nag.length - 1;
    return `<div class="banner ${r.level === "due" ? "bad" : "warn"} svc-note"><span class="grow"><b>${esc(r.name)}.</b> ${esc(dueTxt(r))}.${more ? ` <a href="#service" class="link">${more} more</a>` : ""}</span>
      <button type="button" class="link" data-act="svcDone" data-k="${r.key}">Done</button><button type="button" class="link" data-act="svcLater" data-k="${r.key}">Later</button></div>`;
  }
  function oilChoices() {
    const mine = [...new Set([...(S.settings.oilTypes || []), ...S.oil.map((o) => o.oil_type)].filter(Boolean))];
    return { mine: mine.filter((o) => !C.COMMON_OILS.includes(o)), common: C.COMMON_OILS };
  }
  const factoryFilter = () => (carModel() === "grc" ? C.FACTORY_FILTER : ""); // the only car whose filter part is on file
  function newSvcForm(key) {
    const lastOil = S.oil.slice(-1)[0] || {}, odo = odoNow();
    return { id: null, item: key, date: today(), odometer: odo ? String(odo) : "", oil: lastOil.oil_type || "", filter: lastOil.filter_type || factoryFilter(), notes: "", customOil: false, customFilter: false, error: "", confirmDelete: false };
  }
  const logLine = (o, names) => `<button type="button" class="item" data-act="editOil" data-id="${esc(o.id)}"><span class="t">${names ? esc(names[o.item || "oil"] || "Service") : fmtDate(o.date)}</span><span class="r muted">${miles(o.odometer)} mi</span>
    <span class="d">${names ? fmtDate(o.date) + (o.oil_type ? " · " + esc(o.oil_type) : "") : esc((o.item || "oil") === "oil" ? (o.oil_type || "Oil not recorded") + (o.filter_type ? " · " + o.filter_type : "") : o.notes || "Done")}</span><span></span></button>`;
  function vService() {
    const s = S.settings, { info, rows } = serviceState();
    if (S.svc) { const r = rows.find((x) => x.key === S.svc.key); if (r) return vServiceItem(r); S.svc = null; }
    const names = Object.fromEntries(rows.map((r) => [r.key, r.name]));
    const source = s.year && info.car ? `<p class="small muted">${info.checked ? `From Toyota's ${info.year} ${esc(info.name)} maintenance guide, checked ${fmtDate(info.checkedOn)}.`
      : `Toyota's ${info.year} ${esc(info.name)} guide hasn't been checked yet, so this uses the ${info.usedYear} schedule.`} <a href="${esc(info.guide)}" target="_blank" rel="noopener">Open the guide</a></p>`
      : `<div class="banner info"><span class="grow">Add your model year to see the full service schedule for your ${esc(carName())}.</span><a href="#car" class="link">Add it</a></div>`;
    const carNote = info.car && info.car.note && P ? `<p class="small muted">${esc(info.car.note)}</p>` : "";
    const needTrans = s.year && info.car && !info.trans ? `<div class="banner info"><span class="grow">Choose manual or automatic to see the transmission service.</span><a href="#car" class="link">Choose</a></div>` : "";
    const list = V.sortRows(rows).map((r) => `<button type="button" class="item" data-act="svcOpen" data-k="${r.key}"><span class="t">${esc(r.name)}</span><span class="r">${svcChip(r)}</span>
        <span class="d">${esc(r.level === "due" || r.level === "soon" ? dueTxt(r) + (r.dueMiles !== null ? ` · at ${miles(r.dueMiles)} mi` : "") : dueTxt(r))}${r.practice ? " · owner practice" : ""}</span><span></span></button>`).join("");
    const log = [...S.svcLog].sort((a, b) => String(b.date).localeCompare(String(a.date)) || Number(b.odometer) - Number(a.odometer));
    return `<div class="stack"><h1>Service</h1><p class="muted">Reminders for your ${s.year ? s.year + " " : ""}${esc(carName())}. Tap one to mark it done or change it.</p></div>
      ${source}${carNote}${needTrans}
      <section class="card list">${list}</section>
      ${log.length ? `<h2>Done so far</h2><section class="card list">${log.map((o) => logLine(o, names)).join("")}</section>` : ""}`;
  }
  // One service: where it stands, mark it done, and its reminder.
  function vServiceItem(r) {
    const f = S.oilForm && S.oilForm.item === r.key ? S.oilForm : (S.oilForm = newSvcForm(r.key));
    const rem = S.remForm && S.remForm.key === r.key ? S.remForm : (S.remForm = { key: r.key, on: r.level !== "off", miles: String(r.miles), months: String(r.months), error: "" });
    const isOil = r.key === "oil", { mine, common } = oilChoices();
    const filters = [...new Set([factoryFilter(), ...(S.settings.filterTypes || []), ...S.oil.map((o) => o.filter_type)].filter(Boolean))];
    const opt = (v, label = v) => `<option value="${esc(v)}" ${f.oil === v ? "selected" : ""}>${esc(label)}</option>`;
    const base = svcBase(r.key);
    const every = (it) => `every ${miles(it.miles)} miles or ${it.months} months`;
    const status = r.level === "off" ? `<section class="card"><p class="muted">This reminder is off.</p></section>` : r.dueMiles === null ? `<section class="card"><p class="muted">Starts counting after your first fill, when the app knows your odometer.</p></section>`
      : `<section class="dark"><div class="head"><h2>Next due</h2>${r.level === "ok" ? `<span class="chip on">OK</span>` : svcChip(r)}</div>
        <div class="grid2"><div class="stack"><span class="big" style="font:700 30px/1 var(--display)">${r.milesLeft === null ? "—" : r.milesLeft >= 0 ? miles(r.milesLeft) + " mi" : miles(-r.milesLeft) + " mi over"}</span><span class="small soft">due at ${miles(r.dueMiles)}</span></div>
        ${r.dueDate ? `<div class="stack"><span class="big" style="font:700 30px/1 var(--display)">${r.daysLeft >= 0 ? r.daysLeft + " days" : -r.daysLeft + " days over"}</span><span class="small soft">due ${fmtDate(r.dueDate)}</span></div>` : `<div class="stack"><span class="small soft">${r.last ? "" : "Assumes it was done on schedule before the app started tracking. Mark it done to set the real date."}</span></div>`}</div>
        <p class="small soft">${every(r)[0].toUpperCase() + every(r).slice(1)}, whichever comes first.</p></section>`;
    const mineLog = S.svcLog.filter((o) => (o.item || "oil") === r.key).sort((a, b) => String(b.date).localeCompare(String(a.date)) || Number(b.odometer) - Number(a.odometer));
    return `<header class="head"><h1>${esc(r.name)}</h1><button type="button" class="btn" data-act="svcClose">Back</button></header>
      ${r.practice || r.note ? `<p class="small muted">${r.practice ? "Owner practice, not required by Toyota. " : ""}${esc(r.note || "")}</p>` : ""}
      ${status}
      <form class="card" data-form="saveOil" novalidate><h2>${f.id ? "Edit this entry" : "Mark it done"}</h2>
        <div class="grid2"><label class="field" for="o-date">Date<input id="o-date" type="date" data-o="date" value="${esc(f.date)}"></label>
          <label class="field" for="o-odo">Odometer<input id="o-odo" type="number" min="0" inputmode="decimal" data-o="odometer" value="${esc(f.odometer)}"></label></div>
        ${isOil ? `<label class="field" for="o-oil">Oil<select id="o-oil" data-o="oil">
          <option value="" ${!f.oil ? "selected" : ""} disabled>Choose an oil</option>
          ${mine.length ? `<optgroup label="Your oils">${mine.map((o) => opt(o)).join("")}</optgroup>` : ""}
          <optgroup label="Most used by owners">${common.map((o) => opt(o, o + (o.startsWith("Toyota") ? " (factory fill)" : ""))).join("")}</optgroup>
          <option value="__custom" ${f.customOil ? "selected" : ""}>Add your own oil…</option></select></label>
        ${f.customOil ? `<label class="field" for="o-oil-own">Your oil<input id="o-oil-own" type="text" data-o="oilOwn" placeholder="Brand and viscosity" value="${esc(f.oilOwn || "")}"></label>` : ""}
        <label class="field" for="o-filter">Filter<select id="o-filter" data-o="filter">${filters.length ? "" : `<option value="" ${!f.filter && !f.customFilter ? "selected" : ""}>Not recorded</option>`}${filters.map((x) => `<option value="${esc(x)}" ${f.filter === x ? "selected" : ""}>${esc(x)}${x === C.FACTORY_FILTER ? " (factory)" : ""}</option>`).join("")}<option value="__custom" ${f.customFilter ? "selected" : ""}>Add your own filter…</option></select></label>
        ${f.customFilter ? `<label class="field" for="o-filter-own">Your filter<input id="o-filter-own" type="text" data-o="filterOwn" placeholder="Brand and part number" value="${esc(f.filterOwn || "")}"></label>` : ""}` : ""}
        <label class="field" for="o-notes">Notes<textarea id="o-notes" rows="2" data-o="notes">${esc(f.notes)}</textarea></label>
        ${f.error ? `<p class="note-err" role="alert">${esc(f.error)}</p>` : ""}
        <div class="row"><button class="btn primary grow" type="submit">${f.id ? "Save changes" : "Save as done"}</button>${f.id ? `<button type="button" class="btn" data-act="cancelOil">Cancel</button>` : ""}</div>
        ${f.id ? (f.confirmDelete ? `<div class="confirm"><span class="grow">Delete this entry?</span><button type="button" class="btn danger" data-act="deleteOil">Delete</button><button type="button" class="btn" data-act="keepOil">Keep it</button></div>` : `<button type="button" class="btn danger" data-act="askDeleteOil">Delete this entry</button>`) : ""}
      </form>
      <form class="card" data-form="saveRem" novalidate><h2>Reminder</h2>
        <label class="check" for="rem-on"><input id="rem-on" type="checkbox" data-rem="on" ${rem.on ? "checked" : ""}><b>Remind me</b></label>
        <div class="grid2"><label class="field" for="rem-mi">Every (miles)<input id="rem-mi" type="number" inputmode="numeric" min="1" data-rem="miles" value="${esc(rem.miles)}"></label>
          <label class="field" for="rem-mo">Or every (months)<input id="rem-mo" type="number" inputmode="decimal" min="1"${monthsCap(base) ? ` max="${monthsCap(base)}"` : ""} step="any" data-rem="months" value="${esc(rem.months)}"></label></div>
        <p class="small muted">${r.practice ? "Owner practice" : "Toyota's schedule"}: ${every(base)}.${r.custom ? " You've set your own." : ""}</p>
        ${rem.error ? `<p class="note-err" role="alert">${esc(rem.error)}</p>` : ""}
        <button class="btn" type="submit">Save reminder</button>
      </form>
      ${mineLog.length ? `<h2>Done so far</h2><section class="card list">${mineLog.map((o) => logLine(o, null)).join("")}</section>` : ""}`;
  }
  async function saveOil() {
    const f = S.oilForm; f.error = "";
    const isOil = (f.item || "oil") === "oil";
    const oil = f.customOil ? String(f.oilOwn || "").trim() : f.oil, filter = f.customFilter ? String(f.filterOwn || "").trim() : f.filter;
    if (!/^\d{4}-\d\d-\d\d$/.test(f.date)) { f.error = "Enter the date."; return render(); }
    const odo = num(f.odometer); if (odo === null || odo <= 0) { f.error = "Enter the odometer reading."; return render(); }
    if (odo >= 2000000) { f.error = "Check the odometer reading. It's over 2 million miles."; return render(); }
    const now = odoNow();
    if (now && odo > now + ODO_JUMP && inPreview()) { f.error = `That's ${miles(odo - now)} mi past this demo car's latest reading (${miles(now)} mi). Use a reading near ${miles(now)}.`; return render(); }
    if (now && odo > now + ODO_JUMP && f.odoOk !== odo) {
      f.odoOk = odo; f.error = `That's ${miles(odo - now)} mi past your latest reading (${miles(now)} mi). Check for an extra digit. If it's right, tap ${f.id ? "Save changes" : "Save as done"} again.`; return render();
    }
    if (isOil && !oil) { f.error = "Choose or add the oil."; return render(); }
    const row = { item: f.item || "oil", date: f.date, odometer: odo, oil_type: isOil ? oil : null, filter_type: isOil ? filter || null : null, notes: String(f.notes || "").trim() || null };
    const res = f.id ? await sb.from("oil_changes").update(row).eq("id", f.id) : await sb.from("oil_changes").insert(row);
    if (res.error) { f.error = "Couldn't save. Check your connection and try again."; return render(); }
    const s = { ...S.settings };
    if (isOil && f.customOil && !C.COMMON_OILS.includes(oil)) s.oilTypes = [...new Set([...(s.oilTypes || []), oil])];
    if (isOil && f.customFilter && filter) s.filterTypes = [...new Set([...(s.filterTypes || []), filter])];
    // Marking it done ends any "later" on this reminder.
    if (s.service && s.service[row.item] && s.service[row.item].later) { s.service = { ...s.service, [row.item]: { ...s.service[row.item] } }; delete s.service[row.item].later; }
    if (JSON.stringify(s) !== JSON.stringify(S.settings)) await saveSettings(s);
    S.oilForm = null; S.remForm = null; S.svc = null; S.flash = "Saved."; await reloadFills(); render(); window.scrollTo(0, 0);
  }
  // Toyota's schedule for one service on this car.
  function svcBase(key) { return V.items(carModel(), S.settings.year, S.settings.trans).find((x) => x.key === key) || V.oilItem(carModel()); }
  // An owner's own reminder: any number of miles from 1 up, and 1 to 12 months for a service Toyota schedules within
  // a year (oil, tire rotation). Longer ones (brake fluid every 24 months, coolant every 60) take 1 month or more.
  const monthsCap = (it) => (it.months <= 12 ? 12 : null);
  async function saveRem() {
    const rem = S.remForm, key = rem.key; rem.error = "";
    const mi = num(rem.miles), mo = num(rem.months), base = svcBase(key), cap = monthsCap(base);
    if (rem.on && !(mi >= 1)) { rem.error = "Enter the miles as a number, 1 or more."; return render(); }
    if (rem.on && !(mo >= 1 && (cap === null || mo <= cap))) { rem.error = cap ? `Enter the months as a number from 1 to ${cap}.` : "Enter the months as a number, 1 or more."; return render(); }
    const own = rem.on && (mi !== base.miles || mo !== base.months);
    const s = { ...S.settings, service: { ...(S.settings.service || {}) } };
    const entry = { ...(s.service[key] || {}) };
    delete entry.miles; delete entry.months; delete entry.later;
    if (rem.on) delete entry.off; else entry.off = true;
    if (key === "oil") { s.oilMiles = own ? mi : null; s.oilMonths = own ? mo : null; }
    else if (own) { entry.miles = mi; entry.months = mo; }
    if (Object.keys(entry).length) s.service[key] = entry; else delete s.service[key];
    if (!(await saveSettings(s))) { rem.error = "Couldn't save. Check your connection and try again."; return render(); }
    S.remForm = null; S.flash = rem.on ? "Reminder saved." : "Reminder turned off."; render();
  }

  // The station lists update every week; the About page shows the latest of each.
  async function loadSummary() {
    const { data } = await sb.rpc("station_summary");
    S.summary = data || null; if (S.view === "about") render();
  }
  const n0 = (v) => Number(v || 0).toLocaleString("en-US");
  const fmtRun = (d) => new Date(d).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric", timeZone: "America/Chicago" });
  function updateLine(name, u) {
    if (!u) return "";
    const change = [u.added !== null && u.added !== undefined ? `${n0(u.added)} added` : "", u.removed !== null && u.removed !== undefined ? `${n0(u.removed)} removed` : ""].filter(Boolean).join(", ");
    const prices = u.recent_prices !== null && u.recent_prices !== undefined ? `, ${n0(u.recent_prices)} with a price reported in the past week` : "";
    const count = u.listed && u.listed !== u.total && name !== "U.S. DOE" ? `${n0(u.listed)} stations listed, ${n0(u.total)} of them not on the DOE list` : `${n0(u.total)} stations`;
    return `<li><b>${name}</b>, updated ${fmtRun(u.ran_at)}: ${count}${change ? ` (${change})` : ""}${prices}.</li>`;
  }
  function vAbout() {
    const m = S.summary;
    const stations = m ? `<section class="card"><h2>E85 stations</h2><p><b>${n0(m.total)}</b> E85 stations as of ${fmtRun((m.e85prices && m.doe ? [m.e85prices.ran_at, m.doe.ran_at].sort().pop() : (m.e85prices || m.doe || {}).ran_at) || Date.now())}.</p>
        <ul class="small">${updateLine("U.S. DOE", m.doe)}${updateLine("E85prices.com", m.e85prices)}</ul>
        <p class="small muted">Both lists update automatically every week. A station on both lists counts once.</p></section>`
      : `<section class="card"><h2>E85 stations</h2><p class="small muted"><span class="spinner"></span> Loading…</p></section>`;
    if (P) return vAboutPartner(stations);
    return `<h1>About and disclaimer</h1>
      <section class="card"><h2>About</h2><p>GR Fuel Log is a free app for GR Corolla owners running E85: blend math at the pump, a fill log that learns your E85, and numbers from other owners.</p>
        <p><b>Version ${APP_VERSION}</b> <span class="muted">· updated ${fmtDate(APP_DATE)}</span></p>
        <p class="small muted">E85 station lists: U.S. DOE Alternative Fuels Data Center and <a href="https://e85prices.com" target="_blank" rel="noopener">E85prices.com</a> (Renewable Fuels Association). Map data © <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap</a> contributors. ZIP code and town locations: <a href="https://www.geonames.org" target="_blank" rel="noopener">GeoNames</a> (CC BY 4.0).</p></section>
      ${stations}
      <section class="card"><h2>Disclaimer</h2><p>Not affiliated with Toyota, the U.S. DOE or the Renewable Fuels Association. Blend plans are estimates, so check your flex-fuel sensor after every fill. Station info can be out of date. Use at your own risk.</p></section>`;
  }
  // A partner version's About: the partner's contact details first, then the app, its data and the disclaimer.
  function vAboutPartner(stations) {
    const c = P.contact || {}, st = S.settings, info = V.resolve(carModel(), st.year, st.trans);
    const pkg = P.packages && P.packages[carModel()] ? (P.packages[carModel()].find((k) => k.id === st.pkg) || {}).name : "";
    const car = [st.year, carName(), info.trans ? `(${V.TRANS[info.trans].toLowerCase()})` : ""].filter(Boolean).join(" ");
    // The support email opens with what the shop needs to know, so the owner only describes the problem.
    const body = [`App: ${P.name}, version ${APP_VERSION}`, `Car: ${car}`, pkg ? `Package: ${pkg}` : "", `Tune limit: E${st.tuneLimit}${st.tuneLimitNotSure ? " (not sure)" : ""}, target E${st.target}`, "", "What's going on:", ""].filter((x, i) => x || i > 3).join("\n");
    const mail = (to, subject) => `mailto:${to}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
    const tel = (c.phone || "").replace(/[^0-9]/g, "");
    const row = (href, t, d, ext) => `<a class="item" href="${esc(href)}"${ext ? ` target="_blank" rel="noopener"` : ""}><span class="stack"><span class="t">${esc(t)}</span><span class="d">${esc(d)}</span></span>${icon("chevron", 18)}</a>`;
    const contact = `<section class="card list contact"><h2 style="padding-top:10px">${esc(P.logo.alt)}</h2>
        ${c.phone ? row(`tel:+1${tel}`, `Call ${c.phone}`, c.phoneNote || "", false) + row(`sms:+1${tel}`, `Text ${c.phone}`, "Texts go to the same number", false) : ""}
        ${c.support ? row(mail(c.support, `${P.name}: support request`), "Support request", `Emails ${c.support} with your car's details filled in`, false) : ""}
        ${c.contactForm ? row(c.contactForm, "Contact form", c.contactForm.replace(/^https?:\/\//, ""), true) : ""}
        ${c.website ? row(c.website, "Website", c.website.replace(/^https?:\/\//, ""), true) : ""}
        ${c.info ? row(`mailto:${c.info}`, "Email", c.info, false) : ""}
        ${c.instagram ? row(c.instagram, "Instagram", "@" + c.instagram.replace(/\/+$/, "").split("/").pop(), true) : ""}
        ${c.address ? row(`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(c.address)}`, "Shop", c.address, true) : ""}
      </section>`;
    return `<h1>About and contact</h1>${contact}
      <section class="card"><h2>About this app</h2><p>${esc(P.tagline)}</p>
        <p><b>Version ${APP_VERSION}</b> <span class="muted">· updated ${fmtDate(APP_DATE)}</span></p>
        <p class="small"><b>${esc(P.poweredBy)}.</b> ${esc(P.concept)}</p>
        <p class="small muted">E85 station lists: U.S. DOE Alternative Fuels Data Center and <a href="https://e85prices.com" target="_blank" rel="noopener">E85prices.com</a> (Renewable Fuels Association). Map data © <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap</a> contributors. ZIP code and town locations: <a href="https://www.geonames.org" target="_blank" rel="noopener">GeoNames</a> (CC BY 4.0).</p></section>
      ${stations}
      <section class="card"><h2>Disclaimer</h2><p>Not affiliated with Toyota, Subaru, the U.S. DOE or the Renewable Fuels Association. Blend plans are estimates, so check your flex-fuel sensor after every fill. Station info can be out of date. Use at your own risk.</p></section>`;
  }
  function vLearned() {
    const car = S.car, s = S.settings;
    const pos = (v) => ((Math.min(85, Math.max(50, v)) - 50) / 35 * 100).toFixed(1) + "%";
    const rows = S.myStations.map((m) => {
      const pm = Math.max(1, Math.round(Number(m.sd)));
      const isPrimary = C.keyFor(s.primaryE85Id, s.primaryE85) === m.station_key;
      return `<div class="stack" style="gap:6px"><div class="head"><span>${isPrimary ? "Primary · " : ""}${esc(m.display_name)}</span><span class="big" style="font:700 26px/1 var(--display)">E${Math.round(m.value)} ±${pm}</span></div>
        <div class="bar"><div class="rng" style="left:${pos(m.value - pm)};width:${(2 * pm / 35 * 100).toFixed(1)}%"></div><div class="tick" style="left:${pos(m.value)}"></div></div>
        <span class="small soft">${m.n_total} fill${m.n_total === 1 ? "" : "s"}: ${m.n_mine} yours${m.n_total > m.n_mine ? `, ${m.n_total - m.n_mine} from other owners` : ""}.${m.switch_date ? ` Blend switch spotted ${fmtShort(m.switch_date)}, from E${Math.round(m.switch_from)} to E${Math.round(m.switch_to)}.` : ""}${m.last_value !== null ? ` Last measured E${Math.round(m.last_value)} on ${fmtShort(m.last_date)}.` : ""}</span></div>`;
    }).join("");
    const regional = car && car.regional_value !== null ? `A station with no fills yet starts from the current average of measured stations, E${Math.round(car.regional_value)} ±${Math.round(car.regional_sd)}.` : `A station with no fills yet starts from the seasonal default: E85 April to September, E70 October to March.`;
    const sensor = !car ? `<p class="muted">Learns once you've logged fills with sensor readings.</p>` : car.bias_basis > 0
      ? `<p><b>Reads about ${Math.abs(car.bias) < 0.5 ? "right on" : `${Math.abs(Number(car.bias)).toFixed(1)} points ${car.bias > 0 ? "high" : "low"}`}</b> <span class="muted">(±${Number(car.bias_sd).toFixed(1)})</span></p><p class="small muted">Found by comparing your fills with other owners' fills at the same stations. Plans correct for it.</p>`
      : `<p class="muted">Not enough shared fills at your stations yet to tell your sensor apart from the fuel. This needs other owners who share filling at the same stations.</p>`;
    const months = car && Array.isArray(car.accuracy_by_month) ? car.accuracy_by_month.slice(-3) : [];
    const acc = car && car.accuracy_recent !== null ? `<div class="row" style="align-items:baseline"><b style="font:700 34px/1 var(--display);color:var(--good)">${Number(car.accuracy_recent).toFixed(1)} points</b><span class="muted">average miss, last ${car.accuracy_n} fills</span></div>
        ${months.length ? `<div class="grid3">${months.map((m) => `<div class="stat"><b style="font-size:20px">${Number(m.miss).toFixed(1)}</b><span>${new Date(m.month + "-02").toLocaleDateString("en-US", { month: "long" })}</span></div>`).join("")}</div>` : ""}
        <p class="small muted">Each fill is predicted before its sensor reading comes in, so this is the real miss, not a best fit after the fact.</p>`
      : `<p class="muted">Shows once you've logged a few fills with sensor readings before and after.</p>`;
    return `<div class="stack"><h1>What the app has learned</h1><p class="muted">Updated after every fill. Each number shows how sure the app is.</p></div>
      <section class="dark"><h2>Real E85 strength</h2>${rows || (onePump() ? `<p class="soft">Not measured from your fills yet. Add ethanol readings to a fill (optional) and the app measures your station's E85 itself. Until then, Community shows other members' numbers.</p>` : `<p class="soft">No measured fills yet. Log fills with your flex sensor reading before and after.</p>`)}<p class="small dim">${regional}</p></section>
      ${onePump() ? "" : `<section class="card"><h2>Your flex sensor</h2>${sensor}</section>`}
      <section class="card"><h2>Fuel left when the tank is low</h2>${(() => { const a = car ? Number(car.dte_a) : 0.95, b = car ? Number(car.dte_b) : 20, left = (d) => (a + d / b).toFixed(1);
        return `<p><b style="font:700 24px/1.1 var(--display)">About ${left(30)} gallons</b> at 30 miles to empty <span class="muted">(±${car ? Number(car.dte_sd).toFixed(1) : "0.4"})</span></p>
        <p class="small muted">About ${left(0)} gallons are still in the tank when the dash shows 0 miles. ${car && car.dte_n ? `Worked out from your last ${car.dte_n} full fills. ` : "A starting estimate until your fills refine it. "}Tunes change this, so it's learned for your car only.</p>`; })()}</section>
      ${onePump() ? "" : `<section class="card"><h2>Accuracy</h2>${acc}</section>`}
      <section class="card"><h2>How it learns</h2><p class="small">Every fill is a measurement. The app follows each station's E85 through the seasons, spots a blend switch within a fill or two, and tells your sensor's quirks apart from the fuel by comparing with other owners.</p></section>
      <section class="card"><h2>Reset learning</h2><p class="small muted">${S.profile.learn_since ? `Learning uses your fills from ${fmtDate(S.profile.learn_since)} on. ` : ""}Starts your car's learning over from today. Only for a new tune or a new flex sensor.</p>
        ${S.confirmReset ? resetWarning() : `<button class="btn danger" data-act="askReset">Reset my car's learning</button>`}</section>`;
  }

  // The reset's "are you sure": says plainly what stops counting and what stays, before anything changes.
  function resetWarning() {
    const since = S.profile.learn_since;
    const n = (S.fills || []).filter((f) => !since || f.date >= since).length;
    const lead = n === 1 ? "Your 1 fill so far stops counting toward" : n ? `Your ${n} fills so far stop counting toward` : "This restarts";
    return `<div class="confirm reset-warn" role="alertdialog" aria-labelledby="resetQ">
      <b id="resetQ">Are you sure? You can't undo this in the app.</b>
      <p class="small">${lead} your sensor and fuel-left learning, so plans will be less exact for a few fills. Nothing is deleted: fills stay in History and still count toward station E85.</p>
      <div class="row"><button class="btn danger" data-act="resetLearn">Yes, reset</button><button class="btn" data-act="cancelReset">Cancel</button></div>
    </div>`;
  }

  // ---------- your car ----------
  function vCar(first) {
    const st = S.settings;
    const f = S.carForm || (S.carForm = { ...st, model: carModel(), year: st.year ? String(st.year) : "", trans: st.trans || "", tuneLimit: st.tuneLimitNotSure ? "50ns" : st.tuneLimit, handle: S.profile.handle || "",
      receiptOn: st.receiptMode !== "off", pkg: st.pkg || "", pumps: st.pumps || (first ? (P ? P.defaultPumps || "one" : "") : "two"), forumName: st.forumName || "", instagram: st.instagram || "", error: "",
      share: first && !P ? null : st.share });
    const seg = (key, opts, label) => `<div class="seg" role="group" aria-label="${label}">${opts.map(([v, l]) => `<button type="button" data-act="set" data-k="${key}" data-v="${v}" aria-pressed="${String(f[key]) === String(v)}">${l}</button>`).join("")}</div>`;
    const mx = C.maxTarget({ tuneLimit: Number(String(f.tuneLimit).replace("ns", "")) });
    const pickField = (label, key, kind, id) => `<div class="field"><span id="${id}-l">${label}</span><button type="button" id="${id}" class="pickbtn" data-act="pickPrimary" data-p="${kind}" aria-labelledby="${id}-l ${id}"><span class="stack" style="gap:2px;min-width:0">${f[key] ? esc(f[key]) : `<span class="muted">Choose station</span>`}${f[key] && !f[key + "Id"] ? `<span class="small muted">Not matched to the shared list yet. Tap to match it.</span>` : ""}</span>${icon("chevron", 18)}</button>${f[key] && !first ? `<button type="button" class="link" data-act="clearPrimary" data-k="${key}" style="justify-self:start">Remove</button>` : ""}</div>`;
    const models = P && P.models ? P.models : null, info = V.resolve(f.model, f.year, f.trans);
    const soon = models ? models.filter((m) => m.soon).map((m) => m.name) : [];
    const packs = P && P.packages && P.packages[f.model] ? P.packages[f.model] : null;
    const car = `<section class="card"><h2>Car</h2>
          ${models ? `<div class="stack"><b>Model</b>${seg("model", models.filter((m) => !m.soon).map((m) => [m.id, esc(m.name)]), "Model")}${soon.length ? `<span class="small muted">${esc(soon.join(", "))}: coming soon.</span>` : ""}</div>` : ""}
          ${info.car ? `<div class="stack"><b>Model year</b>${seg("year", V.offeredYears(f.model).map((y) => [y, y]), "Model year")}</div>` : ""}
          ${info.car && f.year && info.transOptions.length > 1 ? `<div class="stack"><b>Transmission</b>${seg("trans", info.transOptions.map((t) => [t, V.TRANS[t]]), "Transmission")}</div>` : ""}
          ${packs ? `<div class="stack"><b>${esc(P.packageLabel || "Your package")}</b>${seg("pkg", packs.map((k) => [k.id, esc(k.name)]), "Package")}<span class="small muted">Sets a starting target and tune limit. You can change both below.</span></div>` : ""}
          <p class="small muted">${f.year && info.car && !info.checked ? `Toyota's ${esc(f.year)} maintenance guide hasn't been checked yet, so service reminders use the ${info.usedYear} schedule for now.` : "Sets the tank size and the service schedule."}</p>
        </section>`;
    const blend = `<section class="card"><h2>Blend</h2>
          <div class="head"><span class="stack"><b>Target blend</b><span class="small muted">E30 to E${mx}</span></span>
            <div class="stepper" role="group" aria-label="Target blend"><button type="button" data-act="carTarget" data-d="-1" aria-label="Lower target">−</button><span>E${f.target}</span><button type="button" data-act="carTarget" data-d="1" aria-label="Raise target">+</button></div></div>
          <div class="stack"><b>Your tune's ethanol limit</b>${seg("tuneLimit", [...C.TUNE_LIMITS.map((v) => [v, "E" + v]), ["50ns", "Not sure"]], "Tune limit")}
            <span class="small muted">The blend where your tune sets a code. Plans keep the high end of the likely range under it, and the middle at least 2 points under. Not sure uses E50, the safest choice.</span></div>
        </section>`;
    // Two plain answers, each saying what the app then does. Nothing is picked for a new owner.
    const choice = (key, v, title, desc) => `<button type="button" class="choice" data-act="set" data-k="${key}" data-v="${v}" aria-pressed="${String(f[key]) === String(v)}"><b>${title}</b><span>${desc}</span></button>`;
    const pumps = `<section class="card"><h2>How you fill up</h2>
          <div class="stack" role="group" aria-labelledby="pumpsQ"><b id="pumpsQ">When you fill up, do you mix E85 and gas?</b>
            ${choice("pumps", "two", "Yes, I mix them", "E85 from one pump, then gas from another, to hit a blend like E40. The app works out the gallons of each.")}
            ${choice("pumps", "one", "No, one fuel per fill", "E85 when you can get it, or gas. Your car adapts on its own, like factory flex fuel. The app logs miles to empty and gallons.")}</div>
        </section>`;
    const shareQ = `<section class="card"><h2>Community</h2>
          <div class="stack" role="group" aria-labelledby="shareQ"><b id="shareQ">Share your fills with other owners?</b>
            ${choice("share", "yes", "Yes, share them", "Your fills help everyone's plans: members' stations get measured faster.")}
            ${choice("share", "no", "No, keep them private", "Your plans still use what other members share.")}
            <span class="small muted">Shared: month, station, blend, E85 strength, mpg, cost per mile and pump prices. Never shared: dates, odometer, notes, receipts, addresses or your email. You can change this later.</span></div>
        </section>`;
    const blendIf = f.pumps === "two" ? blend : "";
    const profile = P && P.profile ? `<section class="card"><h2>You <span class="small muted" style="text-transform:none;letter-spacing:0">· optional</span></h2>
          <label class="field" for="c-forum">${esc(P.profile.forumLabel || "Forum name")}<input id="c-forum" type="text" maxlength="40" autocomplete="off" data-c="forumName" value="${esc(f.forumName)}"></label>
          <label class="field" for="c-ig">Instagram<input id="c-ig" type="text" maxlength="40" autocomplete="off" autocapitalize="none" data-c="instagram" value="${esc(f.instagram)}" placeholder="@yourhandle"></label>
        </section>` : "";
    const err = f.error ? `<p class="note-err" role="alert">${esc(f.error)}</p>` : "";
    // First time: only what the pump plan needs. Everything else has a sensible default and lives in settings.
    if (first) return `<div class="stack"><h1>Set up your car</h1><p class="muted">A few answers so the app fits your car. You can change any of it later.</p></div>
      <form class="gap" data-form="saveCar" novalidate>
        ${P ? car + pumps : pumps + car}${blendIf}
        <section class="card"><h2>E85</h2>${pickField("Where you usually buy E85", "primaryE85", "e85", "c-e85")}</section>
        ${P ? "" : shareQ}${profile}${err}
        <button class="btn primary full" type="submit">Save and start</button>
      </form>`;
    return `<div class="stack"><h1>Your car</h1><p class="muted">Change any of it here.</p></div>
      <form class="gap" data-form="saveCar" novalidate>
        ${car}${pumps}${blendIf}
        <section class="card"><h2>Fuel</h2>
          <div class="stack"><b>${f.pumps === "two" ? "Gas grade you mix with" : "Gas grade you buy"}</b>${seg("gasGrade", C.GRADES.map((g) => [g, g]), "Gas grade")}</div>
          <label class="check" for="c-e0"><input id="c-e0" type="checkbox" data-c="ethanolFree" ${f.ethanolFree ? "checked" : ""}>Ethanol-free (E0)</label>
          <p class="small muted">The math uses your gas's own ethanol: E10 for most grades, E15 for Unleaded 88, none when ethanol-free or for race fuel (100 octane and up).</p>
          ${pickField("Primary E85 station", "primaryE85", "e85", "c-e85")}
          ${pickField("Primary gas station", "primaryGas", "gas", "c-gas")}
        </section>
        <section class="card"><h2>Receipt photos</h2>
          <label class="check" for="c-rx"><input id="c-rx" type="checkbox" data-c="receiptOn" ${f.receiptOn ? "checked" : ""}><b>Read my receipt photos</b></label>
          <p class="small muted">Snap the pump receipt and the app fills in the gallons and price. Photos are read, then discarded. Off means you type the numbers in.</p>
        </section>
        <section class="card"><h2>Community</h2>
          <label class="check" for="c-share"><input id="c-share" type="checkbox" data-c="share" ${f.share ? "checked" : ""}><b>Share my fills with the community</b></label>
          <p class="small muted">Shared: month, station, blend, E85 strength, mpg, cost per mile and pump prices. Never shared: dates, odometer, notes, receipts, addresses or your email.</p>
          <label class="field" for="c-handle">Handle (only the admin sees it)<input id="c-handle" type="text" maxlength="40" data-c="handle" value="${esc(f.handle)}"></label>
        </section>
        ${profile}
        <section class="card"><h2>Your data</h2>
          <p class="small muted">Download what you've logged as a spreadsheet file (CSV) that opens in Excel, Numbers or Google Sheets.</p>
          <div class="row"><button type="button" class="btn" data-act="exportFills" ${S.fills.length ? "" : "disabled"}>Download fills</button><button type="button" class="btn" data-act="exportService" ${S.svcLog.length ? "" : "disabled"}>Download service log</button></div>
          <p class="small muted">To delete one fill, open it from History. To delete one service entry, open it from Service. Or remove everything you've logged:</p>
          ${S.confirmWipe ? `<div class="confirm"><span class="grow">Delete all ${S.fills.length} fill${S.fills.length === 1 ? "" : "s"} and ${S.svcLog.length} service entr${S.svcLog.length === 1 ? "y" : "ies"} for good? This can't be undone.</span><button type="button" class="btn danger" data-act="wipeLogs">Delete all</button><button type="button" class="btn" data-act="keepLogs">Keep them</button></div>`
            : `<button type="button" class="btn danger" data-act="askWipe" ${S.fills.length + S.svcLog.length ? "" : "disabled"}>Delete all my fills and service entries</button>`}
          <p class="small muted">Or delete your account: your fills, service log, settings and sign-in, for good. Stations you added stay on the shared list without your name.</p>
          ${S.confirmDelAcct ? `<div class="confirm" role="alertdialog" aria-labelledby="delQ"><span class="grow" id="delQ">Delete your account and everything in it for good? This can't be undone. Download your fills first if you want a copy.</span><button type="button" class="btn danger" data-act="deleteAccount">Delete my account</button><button type="button" class="btn" data-act="keepAccount">Keep it</button></div>`
            : `<button type="button" class="btn danger" data-act="askDelAcct">Delete my account</button>`}</section>
        ${err}
        <button class="btn primary full" type="submit">Save</button>
      </form>`;
  }
  async function saveSettings(settings, handle) {
    // Once past first-time setup, mark it done, so clearing a primary later never sends you back to it.
    const patch = { settings: needsSetup() ? { ...settings } : { ...settings, setupDone: true } };
    if (handle !== undefined) patch.handle = handle || null;
    const { error } = await sb.from("profiles").update(patch).eq("id", S.user.id);
    if (!error) { S.settings = C.withDefaults(patch.settings); S.profile = { ...S.profile, ...patch }; }
    return !error;
  }
  async function saveCar() {
    const f = S.carForm; f.error = "";
    const first = needsSetup(), s = { ...S.settings }, wasOne = onePump();
    const fail = (m) => { f.error = m; render(); };
    for (const k of ["target", "tuneLimit", "gasGrade"]) s[k] = Number(String(f[k]).replace("ns", ""));
    s.tuneLimitNotSure = String(f.tuneLimit) === "50ns";
    const info = V.resolve(f.model, f.year, f.trans);
    if (P && P.models && !info.car) return fail("Choose your car.");
    if (!f.pumps) return fail("Choose how you fill up: mix E85 and gas, or one fuel per fill.");
    if (f.share === null || f.share === undefined || f.share === "") return fail("Choose whether to share your fills with other owners.");
    if (first && !f.year) return fail("Choose your model year.");
    if (f.year && info.car && !info.trans) return fail("Choose manual or automatic.");
    s.pumps = f.pumps === "two" ? "two" : "one";
    Object.assign(s, { year: f.year ? Number(f.year) : null, trans: (f.year && info.trans) || "", ethanolFree: !!f.ethanolFree, primaryE85: String(f.primaryE85 || "").trim(), primaryGas: String(f.primaryGas || "").trim(), share: f.share === true || f.share === "yes" });
    if (P && P.models) s.model = f.model;
    if (P && P.packages) s.pkg = f.pkg || "";
    if (P && P.profile) { s.forumName = String(f.forumName || "").trim().slice(0, 40); s.instagram = String(f.instagram || "").trim().replace(/^@+/, "").slice(0, 40); }
    // One switch: on keeps whichever way of reading was already set, off types the numbers in.
    s.receiptMode = f.receiptOn ? (S.settings.receiptMode !== "off" ? S.settings.receiptMode : "phone_first") : "off";
    s.primaryE85Id = s.primaryE85 ? String(f.primaryE85Id || "") : ""; s.primaryGasId = s.primaryGas ? String(f.primaryGasId || "") : "";
    if (!s.primaryE85 && first) return fail("Choose the station where you usually buy E85.");
    s.setupDone = true;
    // Service reminders count from the odometer the app first knew for this car.
    if (s.year && num(s.serviceStart) === null && odoNow() > 0) s.serviceStart = odoNow();
    s.target = Math.min(s.target, C.maxTarget(s));
    if (!(await saveSettings(s, String(f.handle || "").trim()))) return fail("Couldn't save. Check your connection and try again.");
    // The preview's sample log appears once a car is set up, and is swapped for the other kind when the owner switches
    // between one and two pumps.
    if (P && P.preview && (first || wasOne !== (s.pumps === "one"))) await loadAll();
    if (s.year && info.car && !info.checked) sb.rpc("report_unchecked_year", { p_model: carModel(), p_year: s.year }).then(() => {}, () => {});
    // Saved: this replaces a "Station set · Undo" note from the form, which would otherwise cover the pump plan.
    if (S.form && !!S.form.one !== (s.pumps === "one")) S.form = null; // a form made for the other way of filling up
    S.carForm = null; S.setupDone = true; toast("Settings saved."); refreshLearning(4000); go("pump"); maybeSuggest();
  }

  // ---------- export ----------
  const csvCell = (v) => { const t = v === null || v === undefined ? "" : String(v); return /[",\r\n]/.test(t) || /^[=+\-@]/.test(t) ? `"${(/^[=+\-@]/.test(t) ? "'" : "") + t.replace(/"/g, '""')}"` : t; };
  const csv = (rows) => rows.map((r) => r.map(csvCell).join(",")).join("\r\n");
  function download(name, text) {
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob(["\ufeff" + text], { type: "text/csv;charset=utf-8" })); a.download = name;
    document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 2000);
  }
  function exportFills() {
    const rows = C.deriveRows(S.fills, S.settings), g2 = (x) => (x ? x.toFixed(2) : "");
    const stopTxt = (st) => `${st.kind === "e85" ? "E85" : st.kind === "gas" ? `${st.grade || S.settings.gasGrade} octane` : st.fuelName || "Other"} ${num(st.gallons) ?? "?"} gal${num(st.price) !== null ? ` at $${Number(st.price).toFixed(3)}` : ""}${st.station ? ` (${st.station})` : ""}`;
    const head = ["Date", "Odometer", "Miles to empty", "Sensor before (%)", "Sensor after (%)", "Blend (E)", "Target (E)", "Filled to full", "E85 gal", "Gas gal", "Other gal", "Total gal", "Total $", "Miles", "Cost per mile", "Pump stops", "Notes"];
    const body = rows.map((r) => [r.f.date, r.f.odometer, r.f.dte, r.f.sensor_before, r.f.sensor_after, r.blend === null ? "" : C.r1(r.blend), r.f.target, r.f.full === false ? "no" : "yes",
      g2(r.t.e85), g2(r.t.gas), g2(r.t.other), g2(r.t.gallons), r.t.cost.toFixed(2), r.miles ?? "", r.cpm ? r.cpm.toFixed(3) : "", (r.f.stops || []).map(stopTxt).join("; "), r.f.notes || ""]);
    download(`gr-fuel-log-fills-${today()}.csv`, csv([head, ...body]));
    toast(`Downloaded ${body.length} fill${body.length === 1 ? "" : "s"}.`);
  }
  function exportService() {
    const rows = [...S.svcLog].sort((a, b) => String(a.date).localeCompare(String(b.date)));
    const body = rows.map((o) => [o.date, o.odometer, svcBase(o.item || "oil").name || o.item || "Oil change", o.oil_type || "", o.filter_type || "", o.notes || ""]);
    download(`gr-fuel-log-service-${today()}.csv`, csv([["Date", "Odometer", "Service", "Oil", "Filter", "Notes"], ...body]));
    toast(`Downloaded ${body.length} service entr${body.length === 1 ? "y" : "ies"}.`);
  }

  // ---------- admin ----------
  async function loadAdmin() {
    const [{ data, error }, pl] = await Promise.all([sb.rpc("admin_overview"), sb.rpc("admin_partner_list")]);
    S.admin = error ? { error: true } : { ...data, partners: (pl && pl.data) || [] };
    if (S.view === "admin") render();
  }
  function vAdmin() {
    const a = S.admin;
    if (!a) return `<h1>Admin</h1><p class="muted">Loading…</p>`;
    if (a.error) return `<h1>Admin</h1><p class="note-err">Couldn't load the admin page.</p>`;
    const c = a.config || {};
    const tone = { approved: ["on", "Approved"], held: ["soon", "Held"], approved_by_admin: ["on", "Approved by you"], rejected: ["none", "Rejected"] };
    const held = a.held.length ? a.held.map((h) => `<div class="stack" style="gap:8px"><b>${esc(h.email)}${h.handle ? ` · "${esc(h.handle)}"` : ""}</b><span class="small">Held ${fmtShort(h.created_at)}: ${esc(h.reason || "")}.</span>
        <div class="row"><button class="btn dark grow" data-act="decide" data-id="${esc(h.id)}" data-ok="1">Approve</button><button class="btn danger grow" data-act="decide" data-id="${esc(h.id)}" data-ok="0">Reject</button></div></div>`).join("")
      : `<p class="small">Nobody is waiting.</p>`;
    const flagged = a.flagged.length ? `<section class="card"><h2>Held out of the community view</h2>${a.flagged.map((x) => `<div class="row"><span class="grow">${esc(x.handle || x.email)}</span><button class="btn" data-act="unflag" data-id="${esc(x.id)}">Let back in</button></div>`).join("")}</section>` : "";
    const pct = c.claude_monthly_cap ? Math.min(100, a.month_reads / c.claude_monthly_cap * 100) : 0;
    return `<div class="stack"><h1>Admin</h1><p class="muted">Only you see this page. ${a.owners} owner${a.owners === 1 ? "" : "s"} · ${a.joined_month} joined this month</p></div>
      <section class="card" style="${a.held.length ? "background:var(--danger-bg);border-color:var(--danger)" : ""}"><h2>Waiting for you · ${a.held.length}</h2>${held}</section>
      ${partnerHtml(a.partners || [])}
      ${flagged}
      <section class="card list"><h2 style="padding-top:10px">Sign-up record</h2>${a.log.length ? a.log.map((l) => `<div class="item" style="cursor:default"><span class="t">${esc(l.email)}</span><span class="r"><span class="chip ${tone[l.decision][0]}">${tone[l.decision][1]}</span></span><span class="d">${fmtShort(l.created_at)} · ${esc(l.reason)}</span><span></span></div>`).join("") : `<p class="small muted" style="padding-bottom:10px">No sign-ups yet.</p>`}</section>
      <section class="dark"><h2>Receipt budget · this month</h2><div class="head"><span class="big" style="font:700 30px/1 var(--display)">${a.month_reads} of ${miles(c.claude_monthly_cap || 0)}</span><span class="small soft">Claude reads · about $${(a.month_reads * 0.0005).toFixed(2)}</span></div>
        <div class="bar"><div class="fill" style="width:${pct.toFixed(1)}%"></div></div><p class="small soft">Each owner gets ${c.claude_daily_per_user} Claude reads a day. At the monthly cap, everyone falls back to phone reading.</p></section>
      <form class="card" data-form="saveRules" novalidate><h2>Rules</h2>
        <div class="grid2"><label class="field" for="r-h">Hold after (sign-ups per hour)<input id="r-h" type="number" inputmode="numeric" min="1" value="${c.pace_per_hour}"></label><label class="field" for="r-d">Hold after (per day)<input id="r-d" type="number" inputmode="numeric" min="1" value="${c.pace_per_day}"></label>
          <label class="field" for="r-u">Claude reads per owner per day<input id="r-u" type="number" inputmode="numeric" min="0" value="${c.claude_daily_per_user}"></label><label class="field" for="r-m">Claude reads per month, everyone<input id="r-m" type="number" inputmode="numeric" min="0" value="${c.claude_monthly_cap}"></label></div>
        <label class="check" for="r-hold"><input id="r-hold" type="checkbox" ${c.hold_all ? "checked" : ""}>Hold every new sign-up for now</label>
        <button class="btn" type="submit">Save rules</button></form>
      <section class="card"><h2>Warnings</h2>${a.alerts.length ? a.alerts.map((x) => `<p class="small"><b>${fmtShort(x.created_at)}</b> · ${esc(x.message)} <span class="muted">${x.emailed_at ? "Emailed." : x.email_error ? "Not emailed: " + esc(x.email_error) : "Sending…"}</span></p>`).join("") : `<p class="small muted">No warnings.</p>`}
        <p class="small muted">Emailed to ${esc(c.admin_email)} from ${esc(c.mail_from)}.</p></section>`;
  }

  // Who asked to use a partner version (LIMIT+1 Flex Fuel and the like). Nobody gets in until approved here.
  function partnerHtml(list) {
    const waiting = list.filter((x) => x.status === "pending").length;
    const btn = (x, ok, label, cls) => `<button class="btn ${cls} grow" data-act="partnerDecide" data-id="${esc(x.user_id)}" data-p="${esc(x.partner)}" data-ok="${ok ? 1 : 0}">${label}</button>`;
    const rows = list.map((x) => `<div class="stack" style="gap:8px"><b>${esc(x.email || "(deleted account)")}${x.handle ? ` · "${esc(x.handle)}"` : ""}</b>
        <span class="small">${esc(x.partner_name)} · asked ${fmtShort(x.requested_at)} · ${x.status === "pending" ? "waiting" : x.status === "approved" ? "approved" : "rejected"}</span>
        <div class="row">${x.status !== "approved" ? btn(x, true, "Approve", "dark") : ""}${x.status === "pending" ? btn(x, false, "Reject", "danger") : x.status === "approved" ? btn(x, false, "Take access away", "danger") : ""}</div></div>`).join("");
    return `<section class="card" style="${waiting ? "background:var(--danger-bg);border-color:var(--danger)" : ""}"><h2>Partner versions · ${waiting} waiting</h2>
      ${rows || `<p class="small">Nobody has asked to use a partner version yet.</p>`}<p class="small muted">Each request is emailed to fuel@shadyacres.my. The app stays locked on that phone until you approve it.</p></section>`;
  }

  // ---------- undo bar ----------
  // A short note at the bottom of the screen. A plain one leaves after 4 seconds, or as soon as the member taps or
  // scrolls; one with Undo stays 7 seconds, since the member may still want it.
  function toast(text, actLabel, fn) {
    let el = $("#toast");
    if (!el) {
      el = document.createElement("div"); el.id = "toast"; el.className = "toast"; el.setAttribute("role", "status"); document.body.appendChild(el);
      const away = (e) => { if (el.hidden || toast.fn || (e.type === "scroll" && Date.now() - toast.at < 900) || (e.target && e.target.closest && e.target.closest("#toast"))) return; el.hidden = true; };
      document.addEventListener("pointerdown", away, true); window.addEventListener("scroll", away, { passive: true });
      el.addEventListener("click", (e) => { if (!e.target.closest("[data-act]")) { el.hidden = true; toast.fn = null; } });
    }
    clearTimeout(toast.t); toast.fn = fn || null; toast.at = Date.now(); // a page change scrolls to the top: that is not the member scrolling
    el.innerHTML = `<span>${esc(text)}</span>${actLabel ? `<button type="button" class="link" data-act="toastAct">${esc(actLabel)}</button>` : ""}`;
    el.hidden = false;
    toast.t = setTimeout(() => { el.hidden = true; toast.fn = null; }, actLabel ? 7000 : 4000);
  }

  // ---------- stations ----------
  // One shared record per station, named Brand · Street. A station shows up for every member once a member who
  // shares has logged a fill there. The phone's location only sorts stations and spots duplicates; fills never store it.
  const BRANDS = C.BRANDS;
  const distTxt = (m) => (m === null || m === undefined ? "" : m < 160 ? `${Math.max(10, Math.round((m * 3.281) / 10) * 10)} ft` : `${(m / 1609.34).toFixed(m < 16000 ? 1 : 0)} mi`);
  const monthTxt = (ym) => { if (!ym) return ""; const [y, m] = String(ym).split("-").map(Number); return new Date(y, m - 1, 1).toLocaleDateString("en-US", { month: "short", year: "numeric" }); };
  const previewName = (f) => C.cleanStation(f.brand, f.street).label;
  // What the add or rename form points out as you type: a likely misspelled brand, a missing street or street number.
  function nameHints(brand, street, fixAct) {
    const c = C.cleanStation(brand, street), out = [];
    if (c.suggest) out.push(`<p class="small">Did you mean <button type="button" class="link" data-act="${fixAct}" data-b="${esc(c.suggest)}">${esc(c.suggest)}</button>?</p>`);
    if (String(brand || "").trim().length >= 2 && c.needsStreet) out.push(`<p class="small muted">Add the street, like 6328 E Lloyd Expy, so members can tell stations apart.</p>`);
    else if (c.needsNumber) out.push(`<p class="small muted">Add the street number if you can see it, like 6328 E Lloyd Expy. It tells two stations on the same road apart.</p>`);
    return out.join("");
  }
  const placeTxt = (f) => { const p = C.cleanStation(f.brand, f.street).place; return p ? ` · ${p}` : ""; };
  function watchGeoPermission() {
    try { navigator.permissions.query({ name: "geolocation" }).then((p) => { S.geoPerm = p.state; p.onchange = () => { S.geoPerm = p.state; }; }, () => {}); } catch { /* not supported */ }
  }
  function locate() {
    return new Promise((resolve, reject) => {
      if (S.loc && Date.now() - S.loc.at < 120000) return resolve(S.loc);
      if (!navigator.geolocation) return reject({ code: 0 });
      navigator.geolocation.getCurrentPosition((p) => { S.loc = { lat: p.coords.latitude, lon: p.coords.longitude, at: Date.now() }; resolve(S.loc); }, reject, { enableHighAccuracy: true, timeout: 15000, maximumAge: 60000 });
    });
  }
  async function loadKnown() {
    const { data, error } = await sb.rpc("stations_known", { p_lat: S.loc ? S.loc.lat : null, p_lon: S.loc ? S.loc.lon : null });
    if (!error) S.known = (data || []).filter((c) => !pendingDeletes.has(c.id));
    return !error;
  }
  // E85prices.com (Renewable Fuels Association): whether it lists a station, and an E85 price from the last 3 months.
  const e85pListed = (c) => !!(c && c.e85prices && c.e85prices.listed);
  const e85pPrice = (c) => (c && c.e85prices && c.e85prices.price ? `E85 $${Number(c.e85prices.price).toFixed(2)} on ${fmtShort(c.e85prices.price_date)} (E85prices.com)` : "");
  const listedTxt = (by) => (by === "both" ? "on the DOE and E85prices.com lists" : by === "e85prices" ? "on the E85prices.com list" : "on the U.S. DOE E85 list");
  function fuelChips(c, max = 3) {
    return (c.fuels || []).slice(0, max).map((f) => `<span class="chip ${f.fuel === "E85" ? "on" : "none"}">${esc(f.fuel.replace(" octane", ""))}${f.price ? ` · $${Number(f.price).toFixed(2)}` : ""}</span>`).join("");
  }
  function stationRow(c, act) {
    const memberE85 = (c.fuels || []).some((f) => f.fuel === "E85");
    const sub = [[c.city, c.state].filter(Boolean).join(", "), c.members ? `${c.members} member${c.members === 1 ? "" : "s"}` : "", c.mine ? "you've used it" : "", memberE85 ? "" : e85pPrice(c)].filter(Boolean).join(" · ");
    const listed = ((c.listed && c.listed.e85) || e85pListed(c)) && !memberE85 ? `<span class="chip none">E85 listed</span>` : "";
    const e85 = c.e85 ? `<span class="chip target">E${Math.round(c.e85.value)}</span>` : listed;
    return `<button type="button" class="srow" data-act="${act}" data-id="${esc(c.id)}"><span class="stack" style="gap:4px;min-width:0"><b>${esc(c.name)}</b>${sub ? `<span class="small muted">${esc(sub)}</span>` : ""}${e85 || (c.fuels || []).length ? `<span class="badges">${e85}${fuelChips(c)}</span>` : ""}</span><span class="dist">${distTxt(c.distance_m)}</span></button>`;
  }
  function candRow(x) { return candRowAt(x, x.distance_m); }
  function candRowAt(x, dist) {
    const where = [[x.city, x.state].filter(Boolean).join(", "), x.known ? "members use it" : x.e85_listed ? listedTxt(x.listed_by) : "on the map", e85pPrice(x), x.standardized ? "" : "you'll confirm the name"].filter(Boolean).join(" · ");
    return `<button type="button" class="srow" data-act="pickerChoose" data-id="${esc(x.id)}"><span class="stack" style="gap:4px;min-width:0"><b>${esc(x.name)}</b><span class="small muted">${esc(where)}</span></span><span class="dist">${distTxt(dist)}</span></button>`;
  }
  // Searches the whole station list (DOE and E85prices.com) like a map search: a ZIP, a town, a state, a brand or
  // street, or a mix. The server works out the place; results come back as stations near it and stations by name.
  async function searchStations(p, q) {
    q = String(q || "").trim();
    clearTimeout(p.st);
    if (q.length < 3) { p.search = null; return renderPicker(); }
    if (p.search && p.search.q === q && !p.search.error) return renderPicker();
    p.search = { q, busy: true, data: p.search && p.search.data };
    renderPicker();
    const { data, error } = await sb.rpc("stations_search", { p_q: q, p_lat: S.loc ? S.loc.lat : null, p_lon: S.loc ? S.loc.lon : null });
    if (S.picker !== p || !p.search || p.search.q !== q) return;
    p.search = { q, busy: false, error: !!error, data: error ? null : data };
    renderPicker();
  }
  const searchHits = (p) => (p.search && p.search.data ? [...(p.search.data.near || []), ...(p.search.data.matches || [])] : []);
  function searchBody(p, skip = []) {
    const r = p.search;
    if (!r) return "";
    if (r.busy && !r.data) return `<p class="small muted"><span class="spinner"></span> Searching all E85 stations…</p>`;
    if (r.error) return `<p class="note-err" role="alert">Couldn't search right now. Check your connection and try again.</p>`;
    const d = r.data || {}, place = d.place, spin = r.busy ? ` <span class="spinner"></span>` : "";
    const near = (d.near || []).filter((x) => !skip.includes(x.id)), matches = (d.matches || []).filter((x) => !skip.includes(x.id));
    const others = (d.others || []).length ? `<p class="small muted">Did you mean ${(d.others).map((o) => `<button type="button" class="link" data-act="searchPlace" data-q="${esc(o)}">${esc(o)}</button>`).join(", ")}?</p>` : "";
    const far = near.length && near.every((x) => x.place_m > 80467);
    const nearHtml = place && near.length ? `<h2>${far ? "Closest" : "Near"} ${esc(place.label)}</h2>${far ? `<p class="small muted">Nothing within 50 miles. These are the closest.</p>` : ""}<div class="card list">${near.map((x) => candRowAt(x, x.place_m)).join("")}</div>` : "";
    const matchHtml = matches.length ? `<h2>${place && place.kind === "state" ? `E85 stations in ${esc(place.label)}` : place && !d.name_first ? "Other matches" : "Matching stations"}</h2><div class="card list">${matches.map(candRow).join("")}</div>` : "";
    if (!nearHtml && !matchHtml) return `<p class="muted">No stations match “${esc(r.q)}”.${spin} Try a town, ZIP code, brand or street.</p>${others}`;
    const head = `<p class="small muted">Searched all E85 stations from the DOE and E85prices.com.${spin}</p>`;
    return head + (d.name_first ? matchHtml + others + nearHtml : nearHtml + others + matchHtml);
  }
  function matchKnown(text) {
    const words = C.stationKey(text).split(" ").filter((w) => w.length > 2);
    const hits = (S.known || []).filter((c) => words.some((w) => C.stationKey(`${c.brand || ""} ${c.name}`).split(" ").includes(w)));
    return hits.sort((a, b) => (a.distance_m ?? 1e9) - (b.distance_m ?? 1e9) || b.members - a.members)[0] || null;
  }

  // The picker: choose a station members use, or add one in the standard Brand · Street form.
  function openPicker(target, kind, opts = {}) {
    S.picker = { target, kind, q: "", step: "list", busy: false, error: "", locState: S.loc && Date.now() - S.loc.at < 120000 ? "ok" : "idle", cands: null, form: null, scrollY: window.scrollY };
    if (opts.search) { S.picker.step = "add"; S.picker.lq = opts.search; S.picker.form = { id: null, brand: C.cleanStation(opts.search, "").brand, street: "" }; }
    try { history.pushState({ picker: true }, ""); } catch { /* ignore */ }
    render(); window.scrollTo(0, 0);
    if (opts.search) searchStations(S.picker, opts.search);
    refreshKnown(S.picker, S.geoPerm === "granted" && S.picker.locState !== "ok");
  }
  async function refreshKnown(p, withLocation) {
    p.busy = true; renderPicker();
    if (withLocation) { try { await locate(); p.locState = "ok"; } catch (e) { p.locState = e && e.code === 1 ? "denied" : "error"; } }
    const ok = await loadKnown();
    if (S.picker !== p) return;
    p.busy = false; if (!ok) p.error = "Couldn't load stations. Check your connection and try again.";
    renderPicker();
  }
  function closePicker() {
    const p = S.picker; S.picker = null; render();
    if (p) window.scrollTo(0, p.scrollY || 0);
    try { if (history.state && history.state.picker) history.back(); } catch { /* ignore */ }
  }
  window.addEventListener("popstate", () => { if (S.picker) { const y = S.picker.scrollY; S.picker = null; render(); window.scrollTo(0, y || 0); } });
  function applyStation(label, id, created) {
    const t = S.picker.target;
    let restore = null;
    if (t.type === "stop" && S.form && S.form.stops[t.i]) {
      const form = S.form, st = form.stops[t.i], prev = { station: st.station, station_id: st.station_id };
      st.station = label; st.station_id = id; st.auto = false; if (st.hl) delete st.hl.station;
      restore = () => { if (S.form === form && form.stops[t.i]) Object.assign(form.stops[t.i], prev); };
    } else if (t.type === "pumpOther") {
      const prev = { other: S.pump.other, which: S.pump.which };
      S.pump.other = { id, name: label }; S.pump.which = "other";
      restore = () => { S.pump.other = prev.other; S.pump.which = prev.which; };
    } else if ((t.type === "primaryE85" || t.type === "primaryGas") && S.carForm) {
      const cf = S.carForm, k = t.type, prev = { name: cf[k], id: cf[k + "Id"] };
      cf[k] = label; cf[k + "Id"] = id;
      restore = () => { if (S.carForm === cf) { cf[k] = prev.name; cf[k + "Id"] = prev.id; } };
    } else if (t.type === "primaryNow") {
      const keys = t.keys || ["primaryE85"], prev = {}, patch = {};
      for (const k of keys) { prev[k] = S.settings[k]; prev[k + "Id"] = S.settings[k + "Id"]; patch[k] = label; patch[k + "Id"] = id; }
      saveSettings({ ...S.settings, ...patch }).then(() => { if (!S.picker) render(); }); if (keys.includes("primaryE85")) S.pump.which = "primary";
      restore = () => saveSettings({ ...S.settings, ...prev }).then(render);
    }
    closePicker();
    toast(`Station set to ${label}.`, "Undo", async () => {
      if (restore) await restore();
      if (created) { const { error } = await sb.rpc("delete_station", { p_id: id }); if (!error) S.known = (S.known || []).filter((k) => k.id !== id); }
      render();
    });
  }
  function pickerChoose(id) {
    const p = S.picker;
    const c = [...(p.step === "list" && !p.nearOn ? S.known || [] : []), ...(p.step === "list" && p.nearOn ? p.near || [] : []), ...searchHits(p), ...(p.cands || []), ...(S.known || [])].find((x) => x.id === id);
    if (!c) return;
    if (!c.standardized) { p.from = p.step; p.step = "confirm"; p.error = ""; p.form = { id: c.id, brand: c.brand || "", street: c.street || "" }; render(); return; }
    applyStation(c.name, c.id);
  }
  function vPicker() {
    const p = S.picker;
    const what = p.kind === "e85" ? "E85 station" : p.kind === "gas" ? "Gas station" : "Station";
    return `<header class="head"><div class="stack"><span class="eyebrow">${p.step === "list" ? "Choose a station" : p.step === "confirm" ? "Confirm the name" : "Add a station"}</span><h1>${what}</h1></div><button type="button" class="btn" data-act="pickerClose">Close</button></header>
      ${p.step === "list" ? `<label class="field" for="pickQ">Search stations<input id="pickQ" type="search" autocomplete="off" value="${esc(p.q)}" placeholder="Town, ZIP, brand or street"></label>` : ""}
      ${p.step === "add" ? `<label class="field" for="pickLookup">Search every E85 station<input id="pickLookup" type="search" autocomplete="off" value="${esc(p.lq || "")}" placeholder="Town, ZIP, brand or street"></label>` : ""}
      <div id="pickBody" class="gap">${pickerBody()}</div>
      <p class="small muted">Your location only sorts stations and spots duplicates. It's never saved with a fill. E85 station lists: U.S. DOE Alternative Fuels Data Center and <a href="https://e85prices.com" target="_blank" rel="noopener">E85prices.com</a> (Renewable Fuels Association). Map data © <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap</a> contributors. Town and ZIP locations: <a href="https://www.geonames.org" target="_blank" rel="noopener">GeoNames</a>.</p>`;
  }
  function renderPicker() { if (!S.picker) return; const el = $("#pickBody"); if (el) el.innerHTML = pickerBody(); else render(); }
  function pickerBody() {
    const p = S.picker;
    if (p.step === "add") return addBody(p);
    if (p.step === "confirm") return `<p>This station doesn't have a standard name yet. Check the brand and street. Every member will see them.</p>${nameForm(p, "Confirm the name")}`;
    const q = C.stationKey(p.q);
    const hidden = S.settings.hiddenStations || [];
    const matches = (S.known || []).filter((c) => !q || C.stationKey([c.name, c.brand, c.street, c.city, c.state].join(" ")).includes(q));
    const list = matches.filter((c) => p.showHidden || !hidden.includes(c.id));
    const nHidden = matches.length - list.length;
    const loc = `<button type="button" class="btn full near-btn" data-act="${p.nearOn ? "pickerNearOff" : "pickerNear"}" aria-pressed="${!!p.nearOn}">${icon("pin", 18)}<span>Use my current location</span></button>`;
    if (p.nearOn) return `${p.error ? `<p class="note-err" role="alert">${esc(p.error)}</p>` : ""}${loc}${nearBody(p, q)}<button type="button" class="link" data-act="pickerAdd" style="justify-self:start">Add a station that isn't listed</button>`;
    const head = list.length ? `<div class="head"><h2>${p.editing ? "Delete or hide stations" : "Stations"}</h2><button type="button" class="link" data-act="pickerEdit">${p.editing ? "Done" : "Edit"}</button></div>` : "";
    const foot = nHidden ? `<button type="button" class="link" data-act="pickerShowHidden">Show ${nHidden} hidden station${nHidden === 1 ? "" : "s"}</button>`
      : p.showHidden && hidden.length ? `<button type="button" class="link" data-act="pickerShowHidden">Hide them again</button>` : "";
    const tip = p.editing ? `<p class="small muted">Delete removes a station you added that no other member has used. Hide takes a station out of your app but other members still see it. Either way it comes off your pump plan and the fill you're logging, so you'll choose a station again. Tip: you can also swipe a station left.</p>` : "";
    const searching = String(p.q || "").trim().length >= 3;
    const rows = list.length ? `${head}${tip}<div class="card list">${list.map((c) => pickRow(c, p, hidden)).join("")}</div>${foot}`
      : p.busy ? `<p class="small muted"><span class="spinner"></span> Loading stations…</p>`
      : searching ? foot
      : `<p class="muted">${q ? "No station you use matches. Type 3 or more letters to search every E85 station." : "No stations yet. Search by town, ZIP or brand, or add the one you're using."}</p>${foot}`;
    const all = searching ? searchBody(p, list.map((c) => c.id)) : "";
    return `${p.error ? `<p class="note-err" role="alert">${esc(p.error)}</p>` : ""}${loc}${rows}${all}<button type="button" class="link" data-act="pickerAdd" style="justify-self:start">Add a station that isn't listed</button>`;
  }
  // The closest stations to where you are now, nearest first, filtered by whatever is typed in the search box.
  // Stations waiting out their Undo window after a delete stay out of it.
  function nearBody(p, q) {
    const what = p.kind === "e85" ? "E85 stations" : "stations";
    const head = `<div class="head"><h2>Closest ${what} to you</h2><button type="button" class="link" data-act="pickerNearOff">My stations</button></div>`;
    if (p.nearBusy || (!p.near && !p.nearErr)) return `${head}<p class="small muted"><span class="spinner"></span> Finding stations near you…</p>`;
    if (p.nearErr) return `${head}<p class="note-err" role="alert">${esc(p.nearErr)}</p><button type="button" class="btn full" data-act="pickerNear">Try again</button>`;
    const near = p.near.filter((c) => !pendingDeletes.has(c.id));
    const list = near.filter((c) => !q || C.stationKey([c.name, c.brand, c.street, c.city, c.state].join(" ")).includes(q));
    // Typing searches every E85 station too, so "Dallas" works here just like in My stations.
    const all = String(p.q || "").trim().length >= 3 ? searchBody(p, list.map((c) => c.id)) : "";
    if (!near.length) return `${head}<p class="muted">No ${what} on file within 50 miles of you. Search above, or add the one you're using below.</p>${all}`;
    if (!list.length) return `${head}<p class="muted">None of the ${near.length} closest ${what} match "${esc(p.q)}".</p>${all}`;
    return `${head}<div class="card list">${list.map(candRow).join("")}</div>${all}`;
  }
  // A location problem goes back to My stations with the message on top, so search works and one tap tries again.
  async function findNear(p) {
    p.nearOn = true; p.nearBusy = true; p.nearErr = ""; p.near = null; p.swiped = null; p.error = ""; renderPicker();
    try { await locate(); p.locState = "ok"; } catch (e) {
      if (S.picker !== p) return;
      p.locState = e && e.code === 1 ? "denied" : "error"; p.nearBusy = false; p.nearOn = false;
      p.error = p.locState === "denied" ? "Location is off for this site. Turn it on in your browser's settings for this site, or search by brand, street or city."
        : "Couldn't get your location. Tap Use my current location to try again, or search by brand, street or city.";
      return renderPicker();
    }
    if (S.picker !== p) return;
    const { data, error } = await sb.rpc("stations_near", { p_lat: S.loc.lat, p_lon: S.loc.lon, p_e85_only: p.kind === "e85" });
    if (S.picker !== p) return;
    p.nearBusy = false;
    if (error) p.nearErr = "Couldn't load stations near you. Check your connection and try again."; else p.near = data || [];
    renderPicker();
    loadKnown().then(() => { if (S.picker === p) renderPicker(); });
  }
  // One station in the picker. In Edit mode, or after a swipe left, it shows Delete (a station you added that
  // nobody else has used), Hide (any other station) or Unhide.
  function pickRow(c, p, hidden) {
    const isHidden = hidden.includes(c.id), open = p.editing || p.swiped === c.id;
    const act = isHidden ? ["pickerUnhide", "Unhide", ""] : c.can_delete ? ["pickerDelete", "Delete", "danger"] : ["pickerHide", "Hide", ""];
    const btn = open ? `<button type="button" class="btn ${act[2]} srow-act" data-act="${act[0]}" data-id="${esc(c.id)}" aria-label="${act[1]} ${esc(c.name)}">${act[1]}</button>` : "";
    return `<div class="srow-wrap${open ? " open" : ""}${isHidden ? " is-hidden" : ""}" data-swipe="${esc(c.id)}">${stationRow(c, "pickerChoose")}${btn}</div>`;
  }
  // Deleting waits for the Undo bar to time out, so Undo can bring the station back.
  const pendingDeletes = new Map();
  async function finishDelete(id) {
    const job = pendingDeletes.get(id); if (!job) return;
    pendingDeletes.delete(id); clearTimeout(job.timer);
    const { data, error } = await sb.rpc("delete_station", { p_id: id });
    if (error) { S.known = [...(S.known || [])]; S.known.splice(Math.min(job.index, S.known.length), 0, job.card); renderPicker(); toast(`Couldn't delete ${job.card.name}. Another member may have used it.`); return; }
    await afterStationDeleted(id);
    return data;
  }
  // Removing a station from your app also takes it off the pump plan (primary or other), the fill you're
  // logging and your primary settings, so you choose or add a station again. Saved fills keep the name.
  function detachStation(id) {
    const before = { other: S.pump.other, which: S.pump.which, stops: [], car: null };
    if (S.pump.other && S.pump.other.id === id) { S.pump.other = null; if (S.pump.which === "other") S.pump.which = "primary"; }
    if (S.form) S.form.stops.forEach((st, i) => { if (st.station_id === id) { before.stops.push([S.form, i, st.station, st.station_id]); st.station = ""; st.station_id = ""; } });
    if (S.carForm) {
      before.car = [S.carForm, { primaryE85: S.carForm.primaryE85, primaryE85Id: S.carForm.primaryE85Id, primaryGas: S.carForm.primaryGas, primaryGasId: S.carForm.primaryGasId }];
      for (const k of ["primaryE85", "primaryGas"]) if (S.carForm[k + "Id"] === id) { S.carForm[k] = ""; S.carForm[k + "Id"] = ""; }
    }
    const patch = {}, undoPatch = {};
    for (const k of ["primaryE85", "primaryGas"]) if (S.settings[k + "Id"] === id) { patch[k] = ""; patch[k + "Id"] = ""; undoPatch[k] = S.settings[k]; undoPatch[k + "Id"] = id; }
    return {
      patch, undoPatch,
      restore() {
        S.pump.other = before.other; S.pump.which = before.which;
        for (const [form, i, name, sid] of before.stops) if (form.stops[i]) { form.stops[i].station = name; form.stops[i].station_id = sid; }
        if (before.car && S.carForm === before.car[0]) Object.assign(S.carForm, before.car[1]);
      },
    };
  }
  async function afterStationDeleted(id) {
    detachStation(id);
    const { data: prof } = await sb.from("profiles").select("*").eq("id", S.user.id).single();
    if (prof) { S.profile = prof; S.settings = C.withDefaults(prof.settings); }
    await reloadFills(); refreshLearning(3000);
  }
  const flushDeletes = () => { for (const id of [...pendingDeletes.keys()]) finishDelete(id); };
  document.addEventListener("visibilitychange", () => { if (document.visibilityState === "hidden") flushDeletes(); });
  window.addEventListener("pagehide", flushDeletes);
  async function setHidden(id, hide) {
    const cur = new Set(S.settings.hiddenStations || []);
    if (hide) cur.add(id); else cur.delete(id);
    await saveSettings({ ...S.settings, hiddenStations: [...cur] });
  }
  // Swipe a station left to reveal its button; swipe right to close it.
  let swipe = null;
  document.addEventListener("touchstart", (e) => { const w = e.target.closest("[data-swipe]"); swipe = w && S.picker ? { id: w.dataset.swipe, x: e.touches[0].clientX, y: e.touches[0].clientY, done: false } : null; }, { passive: true });
  document.addEventListener("touchmove", (e) => {
    if (!swipe || swipe.done || !S.picker) return;
    const dx = e.touches[0].clientX - swipe.x, dy = e.touches[0].clientY - swipe.y;
    if (Math.abs(dx) < 40 || Math.abs(dx) < Math.abs(dy) * 1.5) return;
    swipe.done = true; S.swipedAt = Date.now();
    S.picker.swiped = dx < 0 ? swipe.id : null; renderPicker();
  }, { passive: true });
  async function findCandidates(p) {
    p.locBusy = true; p.error = ""; renderPicker();
    try { await locate(); p.locState = "ok"; } catch (e) { p.locState = e && e.code === 1 ? "denied" : "error"; p.locBusy = false; return renderPicker(); }
    // Only stations already on file: the DOE E85 list, members' stations and map stations loaded earlier.
    const { data } = await sb.rpc("stations_at", { p_lat: S.loc.lat, p_lon: S.loc.lon, p_radius_m: 200 });
    if (S.picker !== p) return;
    p.cands = data || []; p.locBusy = false; renderPicker();
  }
  function addBody(p) {
    let top;
    if (String(p.lq || "").trim().length >= 3) {
      top = searchBody(p) || `<p class="small muted"><span class="spinner"></span> Searching all E85 stations…</p>`;
    } else if (p.locState !== "ok") {
      top = p.locBusy ? `<p class="small muted"><span class="spinner"></span> Finding your location…</p>`
        : `<p>Search above, or if you're at the station, use your location to see what's on file right here.</p><button type="button" class="btn dark full" data-act="pickerHere">I'm at the station · use my location</button>${p.locState === "denied" ? `<p class="small muted">Location is off for this site. You can still add the station without it.</p>` : p.locState === "error" ? `<p class="small muted">Couldn't get your location. You can still add the station without it.</p>` : ""}`;
    } else {
      const c = p.cands || [];
      top = `${p.locBusy ? `<p class="small muted"><span class="spinner"></span> Looking nearby…</p>` : ""}
        ${c.length ? `<h2>Is it one of these?</h2><div class="card list">${c.map(candRow).join("")}</div>` : p.locBusy ? "" : `<p class="muted">No stations on file within 200 m of you.</p>`}
`;
    }
    if (!p.form || p.form.id) p.form = { id: null, brand: p.q || "", street: "" };
    return top + nameForm(p, p.locState === "ok" && (p.cands || []).length ? "Not listed? Add it" : "Add it");
  }
  function nameForm(p, title) {
    const f = p.form;
    const brands = [...new Set([...BRANDS, ...(S.known || []).map((c) => c.brand).filter(Boolean)])].sort((a, b) => a.localeCompare(b));
    const where = f.id ? "" : p.locState === "ok" ? " at your current location" : ", without a location";
    return `<form class="card" data-form="pickSave" novalidate><h2>${esc(title)}</h2>
      <label class="field" for="pickBrand">Brand or station name<input id="pickBrand" type="text" list="brandList" maxlength="60" autocomplete="off" data-pk="brand" value="${esc(f.brand)}" placeholder="MotoMart, Casey's, Costco…"></label>
      <datalist id="brandList">${brands.map((b) => `<option value="${esc(b)}">`).join("")}</datalist>
      <label class="field" for="pickStreet">Street or road<input id="pickStreet" type="text" maxlength="80" autocomplete="off" data-pk="street" value="${esc(f.street)}" placeholder="6328 E Lloyd Expy"></label>
      <div id="pickHints" aria-live="polite">${nameHints(f.brand, f.street, "pickBrandFix")}</div>
      <p class="small muted">Saved as <b id="pickPreview">${esc(previewName(f))}</b><span id="pickPlace">${esc(placeTxt(f))}</span>${where}. Every member sees this name once you log a fill there.</p>
      ${p.error ? `<p class="note-err" role="alert">${esc(p.error)}</p>` : ""}
      <div class="row"><button class="btn primary grow" type="submit">${f.id ? "Confirm and use" : "Add and use"}</button><button type="button" class="btn" data-act="pickerBack">Back</button></div></form>`;
  }
  async function pickerSave() {
    const p = S.picker, f = p.form; p.error = "";
    const c0 = C.cleanStation(f.brand, f.street), brand = c0.brand, street = c0.street;
    if (brand.length < 2) { p.error = "Enter the brand or station name."; return renderPicker(); }
    const at = p.locState === "ok" && S.loc, place = { p_city: c0.city, p_state: c0.state, p_postcode: c0.postcode };
    const res = f.id ? await sb.rpc("standardize_station", { p_id: f.id, p_brand: brand, p_street: street, ...place })
      : await sb.rpc("add_station", { p_brand: brand, p_street: street, p_lat: at ? S.loc.lat : null, p_lon: at ? S.loc.lon : null, ...place });
    if (S.picker !== p) return;
    if (res.error) { p.error = /too many/.test(res.error.message || "") ? "You've added 10 stations today. Try again tomorrow." : "Couldn't save the station. Check your connection and try again."; return renderPicker(); }
    const c = res.data, created = !f.id && c.source === "custom" && !(S.known || []).some((x) => x.id === c.id);
    S.known = [c, ...(S.known || []).filter((x) => x.id !== c.id)];
    applyStation(c.name, c.id, created);
  }

  // Station page: what members know about one station.
  function openStation(id) { S.stationId = id; S.stationDetail = null; S.stEdit = null; S.stConfirmDelete = false; go("station"); }
  async function saveStationName() {
    const se = S.stEdit, c0 = C.cleanStation(se.brand, se.street), brand = c0.brand, street = c0.street;
    if (brand.length < 2) { se.error = "Enter the brand or station name."; return render(); }
    const { data, error } = await sb.rpc("standardize_station", { p_id: S.stationId, p_brand: brand, p_street: street, p_city: c0.city, p_state: c0.state, p_postcode: c0.postcode });
    if (error || !data) { se.error = "Couldn't save the name. Check your connection and try again."; return render(); }
    S.stEdit = null; S.known = (S.known || []).map((k) => (k.id === data.id ? { ...k, ...data, distance_m: k.distance_m } : k));
    const { data: prof } = await sb.from("profiles").select("*").eq("id", S.user.id).single();
    if (prof) { S.profile = prof; S.settings = C.withDefaults(prof.settings); }
    if (S.pump.other && S.pump.other.id === data.id) S.pump.other.name = data.name;
    await reloadFills(); S.flash = `Renamed to ${data.name}.`; S.stationDetail = null; await loadStation(); if (S.view !== "station") render();
  }
  async function loadStation() {
    const id = S.stationId; if (!id) return;
    const { data } = await sb.rpc("station_detail", { p_id: id, p_lat: S.loc ? S.loc.lat : null, p_lon: S.loc ? S.loc.lon : null });
    if (S.stationId !== id) return;
    S.stationDetail = data || { missing: true }; if (S.view === "station") render();
  }
  function priceSpark(rows) {
    if (rows.length < 2) return "";
    const v = rows.map((r) => Number(r.price)), lo = Math.min(...v), hi = Math.max(...v), span = hi - lo || 0.1;
    const pts = v.map((y, i) => [(i / (v.length - 1)) * 296 + 2, 36 - ((y - lo) / span) * 30]);
    return `<svg class="spark" viewBox="0 0 300 40" preserveAspectRatio="none" role="img" aria-label="Price trend"><polyline points="${pts.map((q) => q.map((n) => n.toFixed(1)).join(",")).join(" ")}" fill="none" stroke="currentColor" stroke-width="2" vector-effect="non-scaling-stroke"></polyline>${pts.map((q) => `<circle cx="${q[0].toFixed(1)}" cy="${q[1].toFixed(1)}" r="2.5" fill="currentColor"></circle>`).join("")}</svg>`;
  }
  function vStation() {
    const d = S.stationDetail;
    if (!d) return `<a class="link" href="#community">← Community</a><p class="muted">Loading station…</p>`;
    if (d.missing || !d.card) return `<a class="link" href="#community">← Community</a><p class="muted">This station isn't available.</p>`;
    const c = d.card;
    const addr = [c.street, [c.city, c.state].filter(Boolean).join(", ")].filter(Boolean).join(" · ");
    const fuels = c.fuels.length ? `<table><thead><tr><th>Fuel</th><th class="n">Latest price</th><th class="n">Last seen</th></tr></thead><tbody>${c.fuels.map((f) => `<tr><td>${esc(f.fuel)}</td><td class="n">${f.price ? `$${Number(f.price).toFixed(2)}<br><span class="small muted">${monthTxt(f.price_month)}</span>` : "—"}</td><td class="n">${monthTxt(f.last_month)}</td></tr>`).join("")}</tbody></table>` : `<p class="muted small">No fills logged here yet.</p>`;
    const e = c.e85;
    const e85 = e ? `<section class="dark"><h2>Real E85 strength</h2><span class="big" style="font:700 40px/1 var(--display)">E${Math.round(e.value)} <span style="font-size:22px">±${Math.max(1, Math.round(e.sd))}</span></span><p class="small soft">Measured from ${e.n} fill${e.n === 1 ? "" : "s"}${e.last_month ? `, latest ${monthTxt(e.last_month)}` : ""}.${e.switch_month ? ` Blend switch spotted ${monthTxt(e.switch_month)}, from E${e.switch_from} to E${e.switch_to}.` : ""}</p></section>`
      : c.fuels.some((f) => f.fuel === "E85") || (c.listed && c.listed.e85) || e85pListed(c) ? `<section class="dark"><h2>Real E85 strength</h2><p class="small soft">Not measured yet. It's worked out from fills with flex sensor readings before and after filling.</p></section>` : "";
    const L = c.listed;
    const doe = L ? `<section class="card"><h2>U.S. DOE E85 list</h2>${L.e85 ? `<p>${L.status === "T" ? "<b>Listed as temporarily unavailable.</b> " : ""}Listed as selling E85${L.blender ? " from a blender pump" : ""}${(L.blends || []).length ? `, also ${esc(L.blends.join(", "))}` : ""}.</p>${L.hours ? `<p class="small muted">Hours: ${esc(L.hours)}</p>` : ""}${L.confirmed ? `<p class="small muted">Last confirmed by DOE ${monthTxt(L.confirmed)}.</p>` : ""}` : `<p>No longer on the DOE list.</p>`}
      <p class="small muted">Members' fills count for more than the list. Spot a mistake? Report it on the <a href="https://afdc.energy.gov/stations" target="_blank" rel="noopener">DOE station locator</a>.</p></section>` : "";
    const P = c.e85prices;
    const e85p = P ? `<section class="card"><h2>E85prices.com</h2><p>${P.listed ? "Listed as selling E85." : "No longer on the E85prices.com list."}
        ${P.price ? `Last reported E85 price: <b>$${Number(P.price).toFixed(2)}</b> on ${fmtShort(P.price_date)}.` : P.listed ? "No E85 price reported there in the last 3 months." : ""}</p>
      <p class="small muted">Prices on <a href="https://e85prices.com" target="_blank" rel="noopener">E85prices.com</a> (Renewable Fuels Association) are reported by drivers.</p></section>` : "";
    const byFuel = new Map();
    for (const r of d.prices) { if (!byFuel.has(r.fuel)) byFuel.set(r.fuel, []); byFuel.get(r.fuel).push(r); }
    const hist = byFuel.size ? [...byFuel.entries()].map(([fuel, rows]) => `<div class="stack" style="gap:6px"><b>${esc(fuel)}</b>${priceSpark(rows)}<span class="small muted">${rows.slice(-4).map((r) => `${monthTxt(r.month)}: $${Number(r.price).toFixed(2)}`).join(" · ")}</span></div>`).join("")
      : `<p class="muted small">Prices show up as members log fills here.</p>`;
    const se = S.stEdit;
    const manage = c.can_rename || c.can_delete ? `<section class="card"><h2>${c.added_by_you ? "You added this station" : "Fix this station"}</h2>
      ${se ? `<form class="gap" data-form="stSave" novalidate>
          <label class="field" for="st-brand">Brand or station name<input id="st-brand" type="text" maxlength="60" data-se="brand" value="${esc(se.brand)}"></label>
          <label class="field" for="st-street">Street or road<input id="st-street" type="text" maxlength="80" data-se="street" value="${esc(se.street)}" placeholder="6328 E Lloyd Expy"></label>
          <div id="stHints" aria-live="polite">${nameHints(se.brand, se.street, "stBrandFix")}</div>
          ${se.error ? `<p class="note-err" role="alert">${esc(se.error)}</p>` : ""}
          <div class="row"><button class="btn primary grow" type="submit">Save name</button><button type="button" class="btn" data-act="stCancel">Cancel</button></div></form>`
        : S.stConfirmDelete ? `<div class="confirm"><span class="grow">Delete this station for good? Your fills there keep the name.</span><button type="button" class="btn danger" data-act="stDelete">Delete</button><button type="button" class="btn" data-act="stCancel">Keep it</button></div>`
        : `<div class="row">${c.can_rename ? `<button type="button" class="btn" data-act="stRename">Fix the name</button>` : ""}${c.can_delete ? `<button type="button" class="btn danger" data-act="stAskDelete">Delete this station</button>` : ""}</div>`}
      <p class="small muted">${c.can_delete ? "You can change or delete it until another member logs a fill there." : "You can fix the name until another member uses this station."}</p></section>` : "";
    return `<a class="link" href="#community">← Community</a>
      <div class="stack"><h1>${esc(c.name)}</h1><p class="muted">${esc(addr || "No address on file")}${c.distance_m !== null && c.distance_m !== undefined ? ` · ${distTxt(c.distance_m)} away` : ""}</p>
        <p class="small muted">${c.members} member${c.members === 1 ? "" : "s"} fill here${c.mine ? ` · you've logged ${c.mine} stop${c.mine === 1 ? "" : "s"} here` : ""}</p></div>
      ${e85}
      <section class="card"><h2>Fuels sold here</h2>${fuels}</section>
      ${doe}${e85p}
      <section class="card"><h2>Price history</h2>${hist}</section>
      ${manage}
      <p class="small muted">From fills logged by members who share. Other members' prices are shown by month, and who filled where is never shown.</p>`;
  }

  // Pump plan: notice when you're standing at a known E85 station that isn't your primary.
  // The station the phone is at, offered for this fill when it isn't the one already on it.
  const fillSuggestHtml = () => { const c = S.fillSuggest, st = S.form && S.form.stops[0];
    return c && st && Date.now() - c.at < 600000 && String(c.id) !== String(st.station_id) ? `<div class="banner info"><span class="grow">At ${esc(c.name)}?</span><button type="button" class="link" data-act="useFillSuggest">Use it for this fill</button></div>` : ""; };
  const suggestHtml = () => (S.pumpSuggest ? `<div class="banner info"><span>At ${esc(S.pumpSuggest.name)}?</span><button type="button" class="link" data-act="useSuggest">Use it for this plan</button></div>` : "");
  async function maybeSuggest() {
    if (S.geoPerm !== "granted" || (S.suggestAt && Date.now() - S.suggestAt < 120000)) return;
    S.suggestAt = Date.now(); S.fillSuggest = null; // a fresh look; an old "At …?" doesn't outlive it
    try { await locate(); } catch { return; }
    if (!(await loadKnown())) return;
    const c = (S.known || [])[0];
    const sellsE85 = c && (c.e85 || (c.fuels || []).some((f) => f.fuel === "E85"));
    if (onePump()) {
      // A one-pump owner may stop anywhere, E85 or not: a station members use, else any station on file right here with
      // a standard name. `e85` is false only when the lists say it has none (then "Use it" picks gas), null when unsure.
      let near = c && c.distance_m !== null && c.distance_m <= 150 ? { id: c.id, name: c.name, e85: sellsE85 || (c.listed && c.listed.e85) ? true : null } : null;
      if (!near) {
        const { data } = await sb.rpc("stations_at", { p_lat: S.loc.lat, p_lon: S.loc.lon, p_radius_m: 150 });
        const a = (data || []).filter((x) => x.distance_m !== null && x.distance_m <= 150 && x.standardized !== false).sort((x, y) => x.distance_m - y.distance_m)[0];
        if (a) near = { id: a.id, name: a.name, e85: !!(a.e85_listed || (a.e85prices && a.e85prices.price)) };
      }
      S.fillSuggest = near ? { ...near, at: Date.now() } : null;
      const el = $("#fillSuggest"); if (el && S.view === "pump") el.innerHTML = fillSuggestHtml();
      return;
    }
    S.pumpSuggest = c && c.distance_m !== null && c.distance_m <= 150 && sellsE85 && c.id !== S.settings.primaryE85Id && (!S.pump.other || S.pump.other.id !== c.id) ? c : null;
    const el = $("#pumpSuggest"); if (el && S.view === "pump") el.innerHTML = suggestHtml();
  }

  // ---------- events ----------
  const ACT = {
    target: async (el) => {
      const s = { ...S.settings }; s.target = Math.max(30, Math.min(C.maxTarget(s), s.target + Number(el.dataset.d))); S.settings = C.withDefaults(s); $("#tgt").textContent = "E" + s.target; renderReadout();
      if (isGuest()) { saveGuest({ target: s.target }); return; } // a guest's settings stay on this phone
      clearTimeout(ACT._t); ACT._t = setTimeout(() => saveSettings(S.settings), 800);
    },
    tryPlan: () => { startGuest(); if (location.hash !== "#try") history.replaceState(null, "", "#try"); render(); window.scrollTo(0, 0); },
    guestExit: () => { S.guest = false; S.big = false; history.replaceState(null, "", location.pathname + location.search); render(); window.scrollTo(0, 0); },
    guestSignin: () => ACT.guestExit(),
    gset: (el) => {
      const k = el.dataset.k, v = Number(el.dataset.v), g = guestPrefs(), patch = { [k]: v };
      if (k === "tuneLimit") patch.target = Math.min(g.target, C.maxTarget({ tuneLimit: v }));
      saveGuest(patch); S.guestOpen = true; render();
    },
    retryLoad: async () => { if (!S.user) return; S.guest = false; S.loadFailed = false; render(); await loadAll(); S.ready = true; route(); flushQueue(); },
    amtMode: (el) => { S.pump.mode = el.dataset.v; render(); const a = $("#amt"); if (a) a.focus(); },
    showPrices: () => { S.pump.showPrices = true; render(); const e = $("#prE85"); if (e) e.focus(); },
    bigOpen: () => { S.big = true; render(); window.scrollTo(0, 0); keepAwake(true); },
    bigClose: () => { S.big = false; keepAwake(false); render(); },
    exportFills: () => exportFills(),
    exportService: () => exportService(),
    askDelAcct: () => { S.confirmDelAcct = true; render(); },
    keepAccount: () => { S.confirmDelAcct = false; render(); },
    deleteAccount: async () => {
      const uid = S.user.id, { error } = await sb.rpc("delete_my_account");
      S.confirmDelAcct = false;
      if (error) { S.carForm.error = /PGRST202|could not find|does not exist/i.test(`${error.code} ${error.message}`) ? "Deleting accounts from the app isn't switched on yet. Nothing was deleted." : "Couldn't delete your account. Check your connection and try again. Nothing was deleted."; return render(); }
      store.del(snapKey(uid)); store.del(NK + "queue-" + uid);
      S.signin = { ...S.signin, step: "email", email: "", code: "", error: "", note: "Your account and everything in it were deleted." };
      await sb.auth.signOut({ scope: "local" });
    },
    which: (el) => {
      if (el.dataset.w === "other" && !S.pump.other) return openPicker({ type: "pumpOther" }, "e85");
      if (el.dataset.w === "primary" && !S.settings.primaryE85) return openPicker({ type: "primaryNow" }, "e85");
      S.pump.which = el.dataset.w; render();
    },
    // The other station comes off this plan with one tap and an Undo. The primary is changed in Your car.
    pumpRemove: () => {
      if (!S.pump.other) return;
      const prev = { other: S.pump.other, which: S.pump.which };
      S.pump.other = null; S.pump.which = "primary"; render();
      toast(`${prev.other.name} removed from the plan.`, "Undo", () => { S.pump.other = prev.other; S.pump.which = prev.which; render(); });
    },
    useReceiptDate: (el) => {
      const st = S.form && S.form.stops[Number(el.dataset.i)]; if (!st || !st.dateOffer) return;
      S.form.date = st.dateOffer; S.form.autoDate = false; S.form.stops.forEach((x) => { x.dateOffer = ""; }); st.note = `This fill is now dated ${fmtDate(S.form.date)}.`; st.noteKind = "ok";
      renderStops(); updateDateInput();
    },
    skipAfter: () => { const f = pendingAfter(); if (f) store.set(SK + "skip-after", f.id); render(); },
    moreNumbers: () => { S.moreNumbers = true; render(); },
    svcOpen: (el) => { S.svc = { key: el.dataset.k }; S.oilForm = null; S.remForm = null; render(); window.scrollTo(0, 0); },
    svcClose: () => { S.svc = null; S.oilForm = null; S.remForm = null; render(); window.scrollTo(0, 0); },
    svcDone: (el) => { S.svc = { key: el.dataset.k }; S.oilForm = null; S.remForm = null; go("service"); },
    svcLater: async (el) => {
      const k = el.dataset.k, prev = S.settings.service || {};
      await saveSettings({ ...S.settings, service: { ...prev, [k]: { ...(prev[k] || {}), later: V.addMonths(today(), 0.5) } } }); render();
      toast("OK. I'll remind you again in two weeks.", "Undo", async () => { await saveSettings({ ...S.settings, service: prev }); render(); });
    },
    toastAct: () => { const fn = toast.fn; toast.fn = null; const el = $("#toast"); if (el) el.hidden = true; if (fn) fn(); },
    clearPrimary: (el) => {
      const cf = S.carForm, k = el.dataset.k, prev = { name: cf[k], id: cf[k + "Id"] };
      cf[k] = ""; cf[k + "Id"] = ""; render();
      toast(k === "primaryE85" ? "Primary E85 station removed. Save to keep it that way." : "Primary gas station removed. Save to keep it that way.", "Undo", () => { if (S.carForm === cf) { cf[k] = prev.name; cf[k + "Id"] = prev.id; render(); } });
    },
    stRename: () => { const c = S.stationDetail.card; S.stEdit = { brand: c.brand || "", street: c.street || "", error: "" }; S.stConfirmDelete = false; render(); },
    stCancel: () => { S.stEdit = null; S.stConfirmDelete = false; render(); },
    stAskDelete: () => { S.stConfirmDelete = true; S.stEdit = null; render(); },
    stDelete: async () => {
      const id = S.stationId;
      const { data, error } = await sb.rpc("delete_station", { p_id: id });
      if (error) { S.flash = "Couldn't delete the station. Another member may have logged a fill there."; S.stConfirmDelete = false; return render(); }
      S.known = (S.known || []).filter((k) => k.id !== id);
      await afterStationDeleted(id);
      S.stConfirmDelete = false; S.stationDetail = null;
      S.flash = data && data.fills_unlinked ? `Station deleted. Your ${data.fills_unlinked} fill${data.fills_unlinked === 1 ? "" : "s"} there kept the station name.` : "Station deleted.";
      go("community");
    },
    pickerEdit: () => { const p = S.picker; p.editing = !p.editing; p.swiped = null; renderPicker(); },
    pickerShowHidden: () => { const p = S.picker; p.showHidden = !p.showHidden; renderPicker(); },
    pickerHide: async (el) => {
      const id = el.dataset.id, c = (S.known || []).find((k) => k.id === id); if (!c) return;
      const d = detachStation(id), hidden = new Set(S.settings.hiddenStations || []); hidden.add(id);
      S.picker.swiped = null;
      await saveSettings({ ...S.settings, ...d.patch, hiddenStations: [...hidden] }); renderPicker();
      toast(`${c.name} removed from your app.`, "Undo", async () => {
        const h = new Set(S.settings.hiddenStations || []); h.delete(id);
        await saveSettings({ ...S.settings, ...d.undoPatch, hiddenStations: [...h] }); d.restore(); S.picker ? renderPicker() : render();
      });
    },
    pickerUnhide: async (el) => { await setHidden(el.dataset.id, false); S.picker.swiped = null; renderPicker(); },
    pickerDelete: (el) => {
      const id = el.dataset.id, index = (S.known || []).findIndex((k) => k.id === id); if (index < 0) return;
      const card = S.known[index];
      S.known = S.known.filter((k) => k.id !== id); S.picker.swiped = null;
      const d = detachStation(id);
      if (Object.keys(d.patch).length) saveSettings({ ...S.settings, ...d.patch });
      renderPicker();
      pendingDeletes.set(id, { card, index, timer: setTimeout(() => finishDelete(id), 10000) });
      toast(`${card.name} deleted.`, "Undo", async () => {
        const job = pendingDeletes.get(id); if (!job) return;
        clearTimeout(job.timer); pendingDeletes.delete(id);
        S.known = [...(S.known || [])]; S.known.splice(Math.min(job.index, S.known.length), 0, job.card);
        if (Object.keys(d.undoPatch).length) await saveSettings({ ...S.settings, ...d.undoPatch });
        d.restore(); S.picker ? renderPicker() : render();
      });
    },
    askWipe: () => { S.confirmWipe = true; render(); },
    keepLogs: () => { S.confirmWipe = false; render(); },
    wipeLogs: async () => {
      const [a, b] = await Promise.all([sb.from("fills").delete().eq("user_id", S.user.id), sb.from("oil_changes").delete().eq("user_id", S.user.id)]);
      S.confirmWipe = false;
      if (a.error || b.error) { S.carForm.error = "Couldn't delete everything. Check your connection and try again."; return render(); }
      await reloadFills(); refreshLearning(3000); S.flash = "All your fills and service entries were deleted."; render(); window.scrollTo(0, 0);
    },
    pickOther: () => openPicker({ type: "pumpOther" }, "e85"),
    pickStation: (el) => { const i = Number(el.dataset.i); openPicker({ type: "stop", i }, S.form.stops[i].kind); },
    pickPrimary: (el) => openPicker({ type: el.dataset.p === "gas" ? "primaryGas" : "primaryE85" }, el.dataset.p),
    matchPrimary: (el) => {
      const u = unmatchedPrimaries(S.settings)[Number(el.dataset.i)]; if (!u) return;
      openPicker({ type: "primaryNow", keys: u.keys }, u.keys.includes("primaryE85") ? "e85" : "gas", { search: u.name });
    },
    pickBrandFix: (el) => { if (S.picker && S.picker.form) { S.picker.form.brand = el.dataset.b; renderPicker(); } },
    stBrandFix: (el) => { if (S.stEdit) { S.stEdit.brand = el.dataset.b; render(); } },
    pickerClose: () => closePicker(),
    pickerLocate: () => refreshKnown(S.picker, true),
    pickerNear: () => findNear(S.picker),
    pickerNearOff: () => { if (S.picker) { S.picker.nearOn = false; S.picker.nearErr = ""; S.picker.error = ""; renderPicker(); } },
    pickerChoose: (el) => pickerChoose(el.dataset.id),
    searchPlace: (el) => { const p = S.picker; if (!p) return; const q = el.dataset.q; if (p.step === "add") p.lq = q; else p.q = q; render(); searchStations(p, q); },
    pickerAdd: () => { const p = S.picker; p.step = "add"; if (!p.lq && String(p.q || "").trim().length >= 3) p.lq = p.q.trim(); p.error = ""; p.form = null; p.swiped = null; render(); if (p.locState === "ok" || S.geoPerm === "granted") findCandidates(p); },
    pickerHere: () => findCandidates(S.picker),
    pickerBack: () => { const p = S.picker; p.step = p.step === "confirm" && p.from === "add" ? "add" : "list"; p.form = null; p.error = ""; render(); },
    openStation: (el) => openStation(el.dataset.id),
    allStations: () => { S.allStations = true; render(); },
    // The station it suggested: on the first stop, with gas when that station has no E85.
    useFillSuggest: () => { const c = S.fillSuggest, st = S.form && S.form.stops[0]; if (!c || !st) return;
      Object.assign(st, { station: c.name, station_id: c.id, auto: false }); if (c.e85 === false && st.kind === "e85") st.kind = "gas"; S.fillSuggest = null; render(); },
    useSuggest: () => { const c = S.pumpSuggest; if (!c) return; S.pump.other = { id: c.id, name: c.name }; S.pump.which = "other"; S.pumpSuggest = null; render(); },
    logPlan: () => { S.form = newForm(true); go("log"); },
    addStop: () => { S.form.stops.push(blankStop(S.form.stops.length ? "gas" : "e85")); if (S.form.one) render(); else renderStops(); },
    askRemoveStop: (el) => { S.form.confirmStop = Number(el.dataset.i); renderStops(); },
    keepStop: () => { S.form.confirmStop = null; renderStops(); },
    removeStop: (el) => {
      const form = S.form, i = Number(el.dataset.i), [gone] = form.stops.splice(i, 1);
      // On the one-pump Fill screen the "second pump" link comes and goes with the stops, so it redraws the whole form.
      const redraw = () => (form.one ? render() : renderStops());
      form.confirmStop = null; redraw();
      toast(`Stop ${i + 1} deleted.`, "Undo", () => { if (S.form !== form) return; form.stops.splice(Math.min(i, form.stops.length), 0, gone); redraw(); });
    },
    // Switching the fuel moves a station the app filled in to that fuel's usual one (when there is one); a picked one stays.
    stopKind: (el) => { const st = S.form.stops[Number(el.dataset.i)]; st.kind = el.dataset.k; const d = defaultStation(st.kind); if ((!st.station || st.auto) && d.station) Object.assign(st, d, { auto: true }); renderStops(); },
    scan: (el) => { const inp = $("#ph" + el.dataset.i); if (inp) inp.click(); },          // opens the camera
    pickPhoto: (el) => { const inp = $("#pl" + el.dataset.i); if (inp) inp.click(); },     // opens the photo library
    claudeRead: (el) => claudeRead(Number(el.dataset.i)),
    cancelFill: () => { S.form = null; go("history"); },
    askDeleteFill: () => { S.form.confirmDelete = true; render(); },
    showEth: () => { S.form.showEth = true; render(); const el = $("#f-before"); if (el) el.focus(); },
    keepFill: () => { S.form.confirmDelete = false; render(); },
    deleteFill: async () => {
      if (queue().some((x) => x.op === "insert" && x.row.id === S.form.id)) {
        setQueue(queue().filter((x) => !(x.row && x.row.id === S.form.id) && x.id !== S.form.id));
        S.fills = S.fills.filter((x) => x.id !== S.form.id); S.form = null; toast("Fill deleted."); return go("history");
      }
      const gone = S.fills.find((x) => x.id === S.form.id);
      const { error } = await sb.from("fills").delete().eq("id", S.form.id); if (error) { S.form.error = "Couldn't delete. Try again."; return render(); }
      S.form = null; await reloadFills(); refreshLearning(); go("history");
      if (gone) toast("Fill deleted.", "Undo", async () => { const { error: e2 } = await sb.from("fills").insert({ ...gone }); if (!e2) { await reloadFills(); refreshLearning(); render(); toast("Fill restored."); } else toast("Couldn't restore the fill."); });
    },
    editFill: (el) => { const f = S.fills.find((x) => x.id === el.dataset.id); if (f) { S.form = editForm(f); go("log"); } },
    days: (el) => { S.communityDays = Number(el.dataset.d) || 0; S.community = null; render(); loadCommunity(); },
    editOil: (el) => {
      const o = S.svcLog.find((x) => x.id === el.dataset.id); if (!o) return;
      const common = [...C.COMMON_OILS, ...oilChoices().mine], item = o.item || "oil", isOil = item === "oil";
      S.svc = { key: item }; S.remForm = null;
      S.oilForm = { id: o.id, item, date: o.date, odometer: String(o.odometer), oil: !isOil || common.includes(o.oil_type) ? o.oil_type || "" : "__custom", customOil: isOil && !common.includes(o.oil_type), oilOwn: o.oil_type, filter: o.filter_type || C.FACTORY_FILTER, notes: o.notes || "", error: "", confirmDelete: false };
      render(); window.scrollTo(0, 0);
    },
    cancelOil: () => { S.oilForm = null; S.svc = null; render(); },
    askDeleteOil: () => { S.oilForm.confirmDelete = true; render(); },
    keepOil: () => { S.oilForm.confirmDelete = false; render(); },
    deleteOil: async () => {
      const gone = S.svcLog.find((x) => x.id === S.oilForm.id);
      await sb.from("oil_changes").delete().eq("id", S.oilForm.id); S.oilForm = null; S.svc = null; await reloadFills(); render();
      if (gone) toast("Entry deleted.", "Undo", async () => { const { error } = await sb.from("oil_changes").insert({ ...gone }); if (!error) { await reloadFills(); render(); toast("Entry restored."); } else toast("Couldn't restore the entry."); });
    },
    askReset: () => { S.confirmReset = true; render(); const w = $(".reset-warn"); if (w) w.scrollIntoView({ block: "center", behavior: "smooth" }); },
    cancelReset: () => { S.confirmReset = false; render(); },
    resetLearn: async () => { await sb.from("profiles").update({ learn_since: today() }).eq("id", S.user.id); S.profile.learn_since = today(); S.confirmReset = false; S.flash = "Your car's learning starts over from today."; refreshLearning(); render(); },
    set: (el) => {
      const f = S.carForm, k = el.dataset.k; f[k] = el.dataset.v; f.error = "";
      if (k === "model") { f.year = ""; f.trans = ""; f.pkg = ""; }
      if (k === "year") { const t = V.resolve(f.model, f.year, f.trans); f.trans = t.trans || ""; }
      // A package preset fills in the target and tune limit it was built for; both stay editable.
      if (k === "pkg" && P && P.packages) { const pk = (P.packages[f.model] || []).find((x) => x.id === f.pkg); if (pk) { if (pk.limit) f.tuneLimit = pk.limitSure === false ? "50ns" : pk.limit; if (pk.target) f.target = pk.target; } }
      if (k === "tuneLimit" || k === "pkg") f.target = Math.min(Number(f.target), C.maxTarget({ tuneLimit: Number(String(f.tuneLimit).replace("ns", "")) }));
      render();
    },
    carTarget: (el) => { const f = S.carForm; f.target = Math.max(30, Math.min(C.maxTarget({ tuneLimit: Number(String(f.tuneLimit).replace("ns", "")) }), Number(f.target) + Number(el.dataset.d))); render(); },
    partnerDecide: async (el) => { await sb.rpc("admin_partner_decide", { p_user: el.dataset.id, p_partner: el.dataset.p, p_approve: el.dataset.ok === "1" }); loadAdmin(); },
    decide: async (el) => { await sb.rpc("admin_decide", { p_user: el.dataset.id, p_approve: el.dataset.ok === "1" }); loadAdmin(); },
    unflag: async (el) => { await sb.rpc("admin_unflag", { p_user: el.dataset.id }); loadAdmin(); },
    recheck: async () => {
      const { data } = await sb.from("profiles").select("*").eq("id", S.user.id).single(); if (data) S.profile = data;
      if (P) { const pr = await sb.rpc("partner_request", { p_partner: P.id }); if (pr.data) S.partnerStatus = pr.data; }
      if (approved()) await loadAll(); render();
    },
    resend: () => { S.signin.step = "email"; render(); },
    otherEmail: () => { S.signin = { ...S.signin, step: "email", email: "", code: "", error: "" }; render(); },
    signOut: async () => { S.guest = false; S.big = false; S.offlineAuth = false; await sb.auth.signOut({ scope: "local" }); },
    previewStart: async () => { await sb.auth.signInAnonymously(); },
  };
  document.addEventListener("click", (e) => {
    const el = e.target.closest("[data-act]"); if (!el) return; e.preventDefault();
    if (el.dataset.act === "pickerChoose" && S.swipedAt && Date.now() - S.swipedAt < 400) return;
    if (el.dataset.act === "pickerChoose" && S.picker && S.picker.swiped) { S.picker.swiped = null; return renderPicker(); }
    const fn = ACT[el.dataset.act]; if (fn) fn(el, e);
  });
  // No number in the app is ever negative or written with an exponent, so those keys do nothing in a number box,
  // and a pasted negative loses its minus sign.
  document.addEventListener("keydown", (e) => { if (e.target && e.target.type === "number" && ["-", "+", "e", "E"].includes(e.key)) e.preventDefault(); });
  document.addEventListener("input", (e) => {
    const el = e.target;
    if (el.type === "number" && el.value.startsWith("-")) el.value = el.value.slice(1);
    if (el.dataset.pump) {
      S.pump[el.dataset.pump] = el.value;
      if (isGuest() && /^price/.test(el.dataset.pump)) saveGuest({ [el.dataset.pump]: el.value });
      renderReadout(); return;
    }
    if (el.dataset.pumpchk) { S.pump[el.dataset.pumpchk] = el.checked; renderReadout(); return; }
    if (el.dataset.g && isGuest()) { saveGuest({ [el.dataset.g]: el.value }); renderReadout(); return; }
    if (el.dataset.gchk && isGuest()) { saveGuest({ [el.dataset.gchk]: el.checked }); S.guestOpen = true; render(); return; }
    if (el.id === "pickQ" && S.picker) { const p = S.picker; p.q = el.value; clearTimeout(p.st); if (p.q.trim().length < 3) p.search = null; renderPicker(); p.st = setTimeout(() => searchStations(p, p.q), 350); return; }
    if (el.dataset.se && S.stEdit) { S.stEdit[el.dataset.se] = el.value; const h = $("#stHints"); if (h) h.innerHTML = nameHints(S.stEdit.brand, S.stEdit.street, "stBrandFix"); return; }
    if (el.id === "pickLookup" && S.picker) { const p = S.picker; p.lq = el.value; clearTimeout(p.st); if (p.lq.trim().length < 3) p.search = null; renderPicker(); p.st = setTimeout(() => searchStations(p, p.lq), 350); return; }
    if (el.dataset.pk && S.picker && S.picker.form) {
      const f = S.picker.form; f[el.dataset.pk] = el.value;
      const pv = $("#pickPreview"), pl = $("#pickPlace"), h = $("#pickHints");
      if (pv) pv.textContent = previewName(f); if (pl) pl.textContent = placeTxt(f); if (h) h.innerHTML = nameHints(f.brand, f.street, "pickBrandFix");
      return;
    }
    if (el.dataset.f && S.form) {
      S.form[el.dataset.f] = el.type === "checkbox" ? el.checked : el.value;
      if (el.dataset.f === "odometer") { S.form.autoOdo = false; updateOdoHint(); }
      if (el.dataset.f === "date") { S.form.autoDate = false; updateOdoHint(); }
      if (el.dataset.f === "dte" && S.form.one) {
        if (S.form.autoOdo) { S.form.odometer = previewOdo(S.form.dte); const o = $("#f-odo"); if (o) o.value = S.form.odometer; updateOdoHint(); }
        updateFillEst();
      }
      return;
    }
    if (el.dataset.s && S.form) {
      const i = Number(el.dataset.i), st = S.form.stops[i], k = el.dataset.s;
      st[k] = el.value; if (st.hl[k]) { delete st.hl[k]; el.classList.remove("hl", "missing"); }
      if (k === "total") st.totalManual = el.value.trim() !== "";
      if ((k === "gallons" || k === "price") && !st.totalManual) { const g = num(st.gallons), p = num(st.price); st.total = g !== null && p !== null ? (Math.round(g * p * 100) / 100).toFixed(2) : ""; const t = $("#to" + i); if (t) t.value = st.total; }
      updateSummary(); return;
    }
    if (el.dataset.o && S.oilForm) { S.oilForm[el.dataset.o] = el.value; return; }
    if (el.dataset.rem && S.remForm) { S.remForm[el.dataset.rem] = el.type === "checkbox" ? el.checked : el.value; return; }
    if (el.dataset.c && S.carForm) { S.carForm[el.dataset.c] = el.type === "checkbox" ? el.checked : el.value; }
  });
  document.addEventListener("change", (e) => {
    const el = e.target;
    if (el.dataset.photo !== undefined && el.files && el.files[0]) { const file = el.files[0]; el.value = ""; scanReceipt(Number(el.dataset.photo), file); return; }
    if (el.dataset.s === "grade" && S.form) { S.form.stops[Number(el.dataset.i)].grade = Number(el.value); renderStops(); return; }
    if (el.dataset.o === "oil" && S.oilForm) { S.oilForm.customOil = el.value === "__custom"; S.oilForm.oil = el.value; render(); return; }
    if (el.dataset.o === "filter" && S.oilForm) { S.oilForm.customFilter = el.value === "__custom"; S.oilForm.filter = el.value; render(); return; }
    if (el.type === "radio" && el.dataset.c && S.carForm) { S.carForm[el.dataset.c] = el.value; return; }
    if (el.type === "checkbox" && el.dataset.c && S.carForm) { S.carForm[el.dataset.c] = el.checked; return; }
    if (el.type === "checkbox" && el.dataset.f && S.form) S.form[el.dataset.f] = el.checked;
    if (el.dataset.pumpchk) { S.pump[el.dataset.pumpchk] = el.checked; renderReadout(); }
  });
  document.addEventListener("submit", async (e) => {
    const form = e.target.closest("[data-form]"); if (!form) return;
    e.preventDefault();
    const btn = form.querySelector('[type="submit"]'); if (btn) btn.disabled = true;
    try {
      const k = form.dataset.form;
      if (k === "sendCode") await sendCode($("#email").value);
      else if (k === "verifyCode") await verifyCode($("#code").value);
      else if (k === "saveFill") await saveFill();
      else if (k === "saveOil") await saveOil();
      else if (k === "saveRem") await saveRem();
      else if (k === "saveAfter") await saveAfter();
      else if (k === "saveCar") await saveCar();
      else if (k === "pickSave") await pickerSave();
      else if (k === "stSave") await saveStationName();
      else if (k === "saveRules") {
        // Whole numbers only: sign-up pace 1 or more, Claude reads 0 or more (0 turns Claude reading off). An empty box
        // is a mistake, not a 0.
        const v = (id) => num($(id).value), whole = (x, min) => x !== null && Number.isInteger(x) && x >= min;
        const r = { h: v("#r-h"), d: v("#r-d"), u: v("#r-u"), m: v("#r-m") };
        if (!whole(r.h, 1) || !whole(r.d, 1)) toast("Sign-ups per hour and per day must be whole numbers, 1 or more.");
        else if (!whole(r.u, 0) || !whole(r.m, 0)) toast("Claude reads must be whole numbers, 0 or more.");
        else {
          const { error } = await sb.rpc("admin_update_config", { p_pace_hour: r.h, p_pace_day: r.d, p_hold_all: $("#r-hold").checked, p_daily: r.u, p_monthly: r.m });
          S.flash = error ? "Couldn't save the rules. Check your connection and try again." : "Rules saved."; await loadAdmin();
        }
      }
    } finally { if (btn && btn.isConnected) btn.disabled = false; }
  });
  window.addEventListener("online", () => { S.offline = false; render(); flushQueue(); });
  window.addEventListener("offline", () => { S.offline = true; render(); });

  // ---------- start ----------
  sb.auth.onAuthStateChange((event, session) => {
    const user = session ? session.user : null;
    // No session, but this phone still holds the sign-in and a copy of the data: the sign-in couldn't be refreshed
    // (no signal). Open the member's own copy; the app signs in for real once the connection is back.
    if (!user && event !== "SIGNED_OUT") { const su = storedUser(); if (su && useSnapshotFor(su)) return; }
    const changed = (user && user.id) !== (S.user && S.user.id) || (user && S.offlineAuth);
    S.offlineAuth = false;
    S.user = user;
    if (!user) { Object.assign(S, { profile: null, fills: [], oil: [], svcLog: [], car: null, myStations: [], stations: [], form: null, oilForm: null, remForm: null, svc: null, carForm: null, admin: null, community: null }); S.ready = true; render(); return; }
    if (changed) {
      setTimeout(async () => {
        await loadAll();
        S.ready = true;
        if (!S.loadFailed) sb.rpc("register_device", { p_device: deviceId, p_agent: navigator.userAgent.slice(0, 200) }).then(() => {}, () => {}); // rpc() only sends once awaited
        route(); flushQueue();
      }, 0);
    }
  });
  sb.auth.getSession().then(({ data }) => { if (!data.session && !S.user) { S.ready = true; render(); } }, () => { if (!S.user) { S.ready = true; render(); } });
  // The sign-in this phone holds, read directly: supabase-js keeps it while it can't be refreshed offline.
  function storedUser() {
    try {
      const ref = new URL(CFG.supabaseUrl).hostname.split(".")[0], v = JSON.parse(localStorage.getItem(P ? `sb-${P.storageKey}-auth` : `sb-${ref}-auth-token`) || "null");
      const u = v && (v.user || (v.currentSession && v.currentSession.user));
      return u && u.id ? { id: u.id, email: u.email } : null;
    } catch { return null; }
  }
  function useSnapshotFor(u) {
    if (S.user && S.user.id === u.id && S.profile) return true; // already showing it
    const prev = S.user; S.user = u;
    if (!useSnapshot(u.id)) { S.user = prev; return false; }
    S.offlineAuth = true; S.ready = true; route(); return true;
  }
  watchGeoPermission();
  if (!(P && P.preview) && "serviceWorker" in navigator && location.protocol === "https:") navigator.serviceWorker.register("sw.js").catch(() => {}); // the preview is online only
  render();
})();
