const STORAGE_KEY = "toeasy_crm_v1";

const OFFERS_BY_TRACK = {
  "Agency Service": [
    "B2B Lead Generation",
    "LinkedIn Outreach",
    "Cold Email Marketing",
    "CRM & Data Entry",
    "Meta & Google Ads",
    "Sales Development (SDR)",
  ],
  "Academy Course": [
    "B2B Lead Gen Mastery",
    "LinkedIn Social Selling",
    "Meta & Google Ads",
    "Cold Email Bootcamp",
    "CRM & Data Enrichment",
    "SDR & B2B Closing",
  ],
};

const STAGES = [
  { key: "New", color: "var(--st-new)" },
  { key: "Contacted", color: "var(--st-contacted)" },
  { key: "Discovery", color: "var(--st-discovery)" },
  { key: "Proposal Sent", color: "var(--st-proposal)" },
  { key: "Won", color: "var(--st-won)" },
  { key: "Lost", color: "var(--st-lost)" },
];

const VIEW_META = {
  board: {
    title: "Pipeline Board",
    sub: "Drag deals across stages or tap any card to log notes",
  },
  table: {
    title: "Deals Table",
    sub: "Sort columns, filter tracks, and manage deals at a glance",
  },
  followups: {
    title: "Follow-Ups Queue",
    sub: "Overdue, due today, idle 5+ days, and upcoming check-ins",
  },
  contacts: {
    title: "Contacts Directory",
    sub: "Every deduplicated prospect and linked deal history",
  },
};

/* Runtime UI state */
let currentView = "board";
let trackFilter = "";
let sortKey = "created";
let sortDir = "desc";
let activeDealId = null;
let editingDealId = null;
let draggedDealId = null;
let confirmCallback = null;

/* Storage helpers */
function emptyState() {
  return {
    companies: [],
    contacts: [],
    deals: [],
    activities: [],
    nextIds: { company: 1, contact: 1, deal: 1, activity: 1 },
    meta: { lastBackupAt: null },
  };
}

function ensureMaxIds(state) {
  const maxId = (arr) => arr.reduce((m, x) => Math.max(m, Number(x.id) || 0), 0);
  state.nextIds = {
    company: Math.max(Number(state.nextIds?.company) || 1, maxId(state.companies) + 1),
    contact: Math.max(Number(state.nextIds?.contact) || 1, maxId(state.contacts) + 1),
    deal: Math.max(Number(state.nextIds?.deal) || 1, maxId(state.deals) + 1),
    activity: Math.max(Number(state.nextIds?.activity) || 1, maxId(state.activities) + 1),
  };
  state.meta = state.meta && typeof state.meta === "object" ? state.meta : { lastBackupAt: null };
  return state;
}

function loadState() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return emptyState();
    const parsed = JSON.parse(raw);
    if (
      !parsed ||
      !Array.isArray(parsed.companies) ||
      !Array.isArray(parsed.contacts) ||
      !Array.isArray(parsed.deals) ||
      !Array.isArray(parsed.activities)
    ) {
      return emptyState();
    }
    return ensureMaxIds(parsed);
  } catch {
    return emptyState();
  }
}

let db = loadState();

function saveState() {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(db));
}

/* Utilities */
function todayISO(offsetDays = 0) {
  const d = new Date();
  d.setDate(d.getDate() + offsetDays);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

function formatShortDate(iso) {
  if (!iso) return "—";
  const dt = new Date(iso.length === 10 ? `${iso}T00:00:00` : iso);
  if (Number.isNaN(dt.getTime())) return iso;
  return dt.toLocaleDateString(undefined, { month: "short", day: "numeric" });
}

function formatMoney(num) {
  return `$${Math.round(Number(num) || 0).toLocaleString()}`;
}

function cleanEmail(val) {
  return String(val || "").trim().toLowerCase();
}

function cleanDomain(val) {
  return String(val || "")
    .trim()
    .toLowerCase()
    .replace(/^https?:\/\//, "")
    .split("/")[0]
    .replace(/^www\./, "");
}

function cleanPhone(val) {
  return String(val || "").replace(/[^\d+]/g, "");
}

function phoneDigits(val) {
  return String(val || "").replace(/\D/g, "");
}

function whatsappHref(phone) {
  const digits = phoneDigits(phone);
  return digits.length >= 7 ? `https://wa.me/${digits}` : null;
}

function safeUrl(raw) {
  const trimmed = String(raw || "").trim();
  if (!trimmed) return null;
  const candidate = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
  try {
    const parsed = new URL(candidate);
    if (parsed.protocol === "https:" || parsed.protocol === "http:") return parsed.href;
    return null;
  } catch {
    return null;
  }
}

function getFollowUpStatus(deal) {
  if (deal.stage === "Won" || deal.stage === "Lost") return "closed";
  const today = todayISO();
  if (deal.next_follow_up) {
    if (deal.next_follow_up < today) return "overdue";
    if (deal.next_follow_up === today) return "today";
  }
  const lastMs = Date.parse(deal.last_activity_at);
  if (!Number.isNaN(lastMs) && Date.now() - lastMs >= 5 * 24 * 60 * 60 * 1000) {
    return "idle";
  }
  if (deal.next_follow_up) return "future";
  return "none";
}

function isActionableDue(deal) {
  const st = getFollowUpStatus(deal);
  return st === "overdue" || st === "today" || st === "idle";
}

function daysBetweenISO(isoDate) {
  if (!isoDate) return 999;
  const target = new Date(`${isoDate}T00:00:00`);
  const now = new Date(`${todayISO()}T00:00:00`);
  return Math.round((target - now) / (24 * 60 * 60 * 1000));
}

function findCompany(id) {
  return db.companies.find((c) => c.id === id) || null;
}

function findContact(id) {
  return db.contacts.find((c) => c.id === id) || null;
}

function dealActivityCount(dealId) {
  return db.activities.filter((a) => a.deal_id === dealId).length;
}

function stageIndex(stageKey) {
  const idx = STAGES.findIndex((s) => s.key === stageKey);
  return idx === -1 ? 99 : idx;
}

function el(tag, attrs = {}, ...children) {
  const node = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (v == null || v === false) continue;
    if (k === "class") node.className = v;
    else if (k === "text") node.textContent = v;
    else node.setAttribute(k, String(v));
  }
  for (const ch of children) {
    if (ch == null || ch === false) continue;
    node.append(typeof ch === "string" ? document.createTextNode(ch) : ch);
  }
  return node;
}

function csvCell(value) {
  return `"${String(value ?? "").replace(/"/g, '""')}"`;
}

function downloadFile(filename, content, mime) {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

/* Toasts & Confirm Modal */
function showToast(message, type = "info", undoFn = null) {
  const container = document.getElementById("toast-container");
  const toast = el("div", { class: `toast ${type}` });
  toast.append(el("span", { text: message }));
  if (typeof undoFn === "function") {
    const undoBtn = el("button", { type: "button", class: "toast-undo", text: "Undo" });
    undoBtn.addEventListener("click", () => {
      undoFn();
      toast.remove();
    });
    toast.append(undoBtn);
  }
  container.append(toast);
  setTimeout(() => toast.remove(), undoFn ? 5200 : 3200);
}

function openConfirm({ title, message, okText = "Confirm", onConfirm }) {
  confirmCallback = onConfirm;
  document.getElementById("confirm-title").textContent = title;
  document.getElementById("confirm-message").textContent = message;
  document.getElementById("confirm-ok").textContent = okText;
  document.getElementById("confirm-backdrop").hidden = false;
  document.getElementById("confirm-modal").hidden = false;
  document.getElementById("confirm-ok").focus();
}

function closeConfirm() {
  confirmCallback = null;
  document.getElementById("confirm-backdrop").hidden = true;
  document.getElementById("confirm-modal").hidden = true;
}

async function copyText(text, label) {
  try {
    await navigator.clipboard.writeText(text);
    showToast(`${label} copied`, "ok");
  } catch {
    showToast(`Could not copy ${label}`, "err");
  }
}

/* Filtering */
function getFilteredDeals({ ignoreStage = false } = {}) {
  const q = document.getElementById("filter-q").value.trim().toLowerCase();
  const stage = ignoreStage ? "" : document.getElementById("filter-stage").value;
  const source = document.getElementById("filter-source").value;

  return db.deals.filter((d) => {
    if (trackFilter && d.track !== trackFilter) return false;
    if (stage && d.stage !== stage) return false;
    if (source && d.source !== source) return false;
    if (q) {
      const contact = findContact(d.contact_id);
      const company = findCompany(d.company_id);
      const hay = [
        d.offer,
        d.track,
        d.source,
        d.stage,
        contact?.full_name,
        contact?.email,
        contact?.phone,
        company?.name,
        company?.domain,
      ]
        .filter(Boolean)
        .join(" ")
        .toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });
}

function updateFilterResetVisibility() {
  const q = document.getElementById("filter-q").value.trim();
  const stage = currentView === "table" ? document.getElementById("filter-stage").value : "";
  const source = document.getElementById("filter-source").value;
  document.getElementById("btn-clear-q").hidden = !q;
  document.getElementById("btn-reset-filters").hidden = !(q || trackFilter || stage || source);
  document.getElementById("filter-stage-wrap").hidden = currentView !== "table";
}

/* Badge helpers */
function makeTrackPill(track) {
  const isAgency = track === "Agency Service";
  return el("span", {
    class: `pill ${isAgency ? "pill-agency" : "pill-academy"}`,
    text: isAgency ? "Agency" : "Academy",
  });
}

function makeFollowUpPill(deal) {
  const st = getFollowUpStatus(deal);
  if (st === "overdue") {
    return el("span", { class: "pill pill-overdue", text: `Overdue • ${formatShortDate(deal.next_follow_up)}` });
  }
  if (st === "today") {
    return el("span", { class: "pill pill-today", text: "Due today" });
  }
  if (st === "idle") {
    return el("span", { class: "pill pill-idle", text: "Idle 5+ days" });
  }
  if (st === "future") {
    return el("span", { class: "pill pill-future", text: formatShortDate(deal.next_follow_up) });
  }
  return null;
}

/* Stage transitions */
function moveDealStage(dealId, nextStage, { allowUndo = false } = {}) {
  const deal = db.deals.find((d) => d.id === dealId);
  if (!deal || deal.stage === nextStage) return;

  const prevStage = deal.stage;
  const prevLast = deal.last_activity_at;
  const nowIso = new Date().toISOString();

  deal.stage = nextStage;
  deal.last_activity_at = nowIso;
  const actId = db.nextIds.activity++;
  db.activities.push({
    id: actId,
    deal_id: deal.id,
    channel: "Pipeline",
    direction: "Internal",
    note: `Stage moved from ${prevStage} to ${nextStage}`,
    created_at: nowIso,
  });

  saveState();
  renderAll();
  if (activeDealId === deal.id && !document.getElementById("detail-drawer").hidden) {
    renderDetailDrawer(deal.id);
  }

  const undoFn = allowUndo
    ? () => {
        deal.stage = prevStage;
        deal.last_activity_at = prevLast;
        db.activities = db.activities.filter((a) => a.id !== actId);
        saveState();
        renderAll();
        if (activeDealId === deal.id && !document.getElementById("detail-drawer").hidden) {
          renderDetailDrawer(deal.id);
        }
      }
    : null;

  showToast(`Moved to ${nextStage}`, "ok", undoFn);
}

/* Empty state builder */
function makeEmptyState(isFiltered = false) {
  const box = el("div", { class: "empty-state" });
  const icon = el("div", { class: "empty-icon" });
  icon.innerHTML = `<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="4" width="5" height="16" rx="1.5"/><rect x="10" y="4" width="5" height="11" rx="1.5"/><rect x="17" y="4" width="4" height="14" rx="1.5"/></svg>`;
  box.append(icon);

  if (isFiltered) {
    box.append(
      el("h3", { text: "No matching deals found" }),
      el("p", { text: "Try clearing your search term or switching the track/source filter." }),
      el("div", { class: "empty-actions" }, (() => {
        const b = el("button", { type: "button", class: "btn btn-secondary", text: "Reset Filters" });
        b.addEventListener("click", resetFilters);
        return b;
      })())
    );
    return box;
  }

  box.append(
    el("h3", { text: "Your To Easy Solution pipeline is ready" }),
    el("p", {
      text: "Add your first live prospect or load 4 sample deals to try out drag-and-drop stages, follow-up alerts, and activity notes.",
    })
  );
  const actions = el("div", { class: "empty-actions" });
  const addBtn = el("button", { type: "button", class: "btn btn-primary", text: "+ Add First Deal" });
  addBtn.addEventListener("click", () => openFormDrawer());
  const sampleBtn = el("button", { type: "button", class: "btn btn-secondary", text: "Load 4 Sample Deals" });
  sampleBtn.addEventListener("click", loadSampleData);
  actions.append(addBtn, sampleBtn);
  box.append(actions);
  return box;
}

/* Sample Data Loader (for testing UI/UX cleanly) */
function loadSampleData() {
  const now = new Date();
  const daysAgo = (n) => new Date(now.getTime() - n * 24 * 60 * 60 * 1000).toISOString();

  const co1 = { id: db.nextIds.company++, name: "Apex Freight [Sample]", domain: "apexfreight.example", created_at: daysAgo(9) };
  const co2 = { id: db.nextIds.company++, name: "Beacon Clinics [Sample]", domain: "beaconclinics.example", created_at: daysAgo(6) };
  const co3 = { id: db.nextIds.company++, name: "Northstar SaaS [Sample]", domain: "northstarsaas.example", created_at: daysAgo(4) };
  db.companies.push(co1, co2, co3);

  const c1 = { id: db.nextIds.contact++, company_id: co1.id, full_name: "Kamran Siddiqui", email: "kamran@apexfreight.example", phone: "+923001112233", linkedin_url: "", created_at: daysAgo(9) };
  const c2 = { id: db.nextIds.contact++, company_id: co2.id, full_name: "Sarah Malik", email: "sarah@beaconclinics.example", phone: "+923214445566", linkedin_url: "", created_at: daysAgo(6) };
  const c3 = { id: db.nextIds.contact++, company_id: null, full_name: "Bilal Ahmed", email: "bilal.student@example.com", phone: "+923337778899", linkedin_url: "", created_at: daysAgo(3) };
  const c4 = { id: db.nextIds.contact++, company_id: co3.id, full_name: "Hannah Brooks", email: "hannah@northstarsaas.example", phone: "", linkedin_url: "", created_at: daysAgo(12) };
  db.contacts.push(c1, c2, c3, c4);

  const d1 = { id: db.nextIds.deal++, contact_id: c1.id, company_id: co1.id, track: "Agency Service", offer: "B2B Lead Generation", source: "LinkedIn", stage: "Proposal Sent", deal_value: 1500, next_follow_up: todayISO(-2), last_activity_at: daysAgo(3), created_at: daysAgo(9) };
  const d2 = { id: db.nextIds.deal++, contact_id: c2.id, company_id: co2.id, track: "Agency Service", offer: "Meta & Google Ads", source: "Website", stage: "Discovery", deal_value: 950, next_follow_up: todayISO(0), last_activity_at: daysAgo(2), created_at: daysAgo(6) };
  const d3 = { id: db.nextIds.deal++, contact_id: c3.id, company_id: null, track: "Academy Course", offer: "Cold Email Bootcamp", source: "WhatsApp", stage: "Contacted", deal_value: 180, next_follow_up: todayISO(2), last_activity_at: daysAgo(1), created_at: daysAgo(3) };
  const d4 = { id: db.nextIds.deal++, contact_id: c4.id, company_id: co3.id, track: "Agency Service", offer: "Cold Email Marketing", source: "Referral", stage: "Won", deal_value: 2200, next_follow_up: "", last_activity_at: daysAgo(1), created_at: daysAgo(12) };
  db.deals.push(d1, d2, d3, d4);

  db.activities.push(
    { id: db.nextIds.activity++, deal_id: d1.id, channel: "Email", direction: "Outbound", note: "[Sample] Sent monthly outbound proposal deck ($1,500/mo).", created_at: daysAgo(3) },
    { id: db.nextIds.activity++, deal_id: d2.id, channel: "Call", direction: "Inbound", note: "[Sample] Requested Meta + Google Ads audit call.", created_at: daysAgo(2) },
    { id: db.nextIds.activity++, deal_id: d3.id, channel: "WhatsApp", direction: "Inbound", note: "[Sample] Asked for next cohort timing and outline.", created_at: daysAgo(1) },
    { id: db.nextIds.activity++, deal_id: d4.id, channel: "Pipeline", direction: "Internal", note: "[Sample] Signed 3-month cold email retainer.", created_at: daysAgo(1) }
  );

  saveState();
  renderAll();
  showToast("Loaded 4 sample deals", "ok");
}

/* Rendering: KPIs & Stage Meter */
function renderNavBadges() {
  const openCount = db.deals.filter((d) => d.stage !== "Won" && d.stage !== "Lost").length;
  const dueCount = db.deals.filter(isActionableDue).length;

  document.getElementById("nav-count-board").textContent = openCount;
  document.getElementById("nav-count-table").textContent = db.deals.length;
  document.getElementById("nav-count-contacts").textContent = db.contacts.length;

  const dueBadge = document.getElementById("nav-count-followups");
  dueBadge.textContent = dueCount;
  dueBadge.classList.toggle("zero", dueCount === 0);

  document.getElementById("storage-status").textContent = `${db.deals.length} deals • ${db.contacts.length} contacts saved`;
  document.getElementById("backup-status").textContent = db.meta?.lastBackupAt
    ? `Last backup: ${formatShortDate(db.meta.lastBackupAt)}`
    : "No backup downloaded yet";
}

function renderStats() {
  const openDeals = db.deals.filter((d) => d.stage !== "Won" && d.stage !== "Lost");
  const openAgency = openDeals.filter((d) => d.track === "Agency Service").length;
  const openAcademy = openDeals.filter((d) => d.track === "Academy Course").length;
  const openVal = openDeals.reduce((s, d) => s + Number(d.deal_value || 0), 0);

  const wonDeals = db.deals.filter((d) => d.stage === "Won");
  const lostDeals = db.deals.filter((d) => d.stage === "Lost");
  const wonVal = wonDeals.reduce((s, d) => s + Number(d.deal_value || 0), 0);
  const closedTotal = wonDeals.length + lostDeals.length;
  const winRate = closedTotal ? `${Math.round((wonDeals.length / closedTotal) * 100)}%` : "—";

  const dueCount = db.deals.filter(isActionableDue).length;

  document.getElementById("stat-open").textContent = openDeals.length;
  document.getElementById("stat-open-sub").textContent = `${openAgency} Agency • ${openAcademy} Academy`;
  document.getElementById("stat-value").textContent = formatMoney(openVal);
  document.getElementById("stat-won").textContent = formatMoney(wonVal);
  document.getElementById("stat-winrate").textContent = `Win rate: ${winRate} (${wonDeals.length} won)`;
  document.getElementById("stat-due").textContent = dueCount;
}

function renderStageMeter() {
  const meter = document.getElementById("stage-meter");
  const legend = document.getElementById("stage-legend");
  meter.innerHTML = "";
  legend.innerHTML = "";

  const activeStages = STAGES.filter((s) => s.key !== "Lost");
  const totals = activeStages.map((s) => {
    const items = db.deals.filter((d) => d.stage === s.key);
    return {
      ...s,
      count: items.length,
      value: items.reduce((sum, d) => sum + Number(d.deal_value || 0), 0),
    };
  });

  const grandCount = totals.reduce((s, t) => s + t.count, 0);
  for (const t of totals) {
    if (grandCount > 0 && t.count > 0) {
      const seg = el("div", {
        class: "meter-seg",
        title: `${t.key}: ${t.count} (${formatMoney(t.value)})`,
      });
      seg.style.width = `${(t.count / grandCount) * 100}%`;
      seg.style.background = t.color;
      meter.append(seg);
    }

    const item = el("span", { class: "legend-item" });
    const dot = el("span", { class: "legend-dot" });
    dot.style.background = t.color;
    item.append(dot, el("span", { text: `${t.key}: ${t.count} (${formatMoney(t.value)})` }));
    legend.append(item);
  }
}

/* Rendering: Kanban Board */
function renderBoard() {
  const root = document.getElementById("view-board");
  root.innerHTML = "";

  if (!db.deals.length) {
    root.append(makeEmptyState(false));
    return;
  }

  const deals = getFilteredDeals({ ignoreStage: true });
  const grid = el("div", { class: "board-grid" });

  for (const st of STAGES) {
    const colDeals = deals
      .filter((d) => d.stage === st.key)
      .sort((a, b) => (a.next_follow_up || "9999").localeCompare(b.next_follow_up || "9999"));
    const colSum = colDeals.reduce((s, d) => s + Number(d.deal_value || 0), 0);

    const col = el("div", { class: "kanban-col", "data-stage": st.key });
    const dot = el("span", { class: "col-dot" });
    dot.style.background = st.color;

    col.append(
      el(
        "div",
        { class: "col-head" },
        el(
          "div",
          { class: "col-head-top" },
          dot,
          el("span", { class: "col-title", text: st.key }),
          el("span", { class: "col-count", text: String(colDeals.length) })
        ),
        el("div", { class: "col-sum", text: formatMoney(colSum) })
      )
    );

    const body = el("div", { class: "col-body", "data-stage": st.key });
    body.addEventListener("dragover", (e) => {
      e.preventDefault();
      body.classList.add("drag-over");
    });
    body.addEventListener("dragleave", (e) => {
      if (!body.contains(e.relatedTarget)) body.classList.remove("drag-over");
    });
    body.addEventListener("drop", (e) => {
      e.preventDefault();
      body.classList.remove("drag-over");
      const rawId = e.dataTransfer.getData("text/plain");
      const id = Number(rawId) || draggedDealId;
      if (id) moveDealStage(id, st.key, { allowUndo: true });
    });

    if (!colDeals.length) {
      body.append(el("div", { class: "col-empty", text: "Drop deals here" }));
    } else {
      for (const d of colDeals) {
        body.append(buildDealCard(d));
      }
    }

    col.append(body);
    grid.append(col);
  }

  root.append(grid);
}

function buildDealCard(d) {
  const contact = findContact(d.contact_id);
  const company = findCompany(d.company_id);
  const card = el("article", { class: "deal-card", draggable: "true", tabindex: "0", role: "button" });
  card.dataset.dealId = String(d.id);

  card.addEventListener("dragstart", (e) => {
    draggedDealId = d.id;
    card.classList.add("dragging");
    e.dataTransfer.setData("text/plain", String(d.id));
    e.dataTransfer.effectAllowed = "move";
  });
  card.addEventListener("dragend", () => {
    draggedDealId = null;
    card.classList.remove("dragging");
    document.querySelectorAll(".col-body.drag-over").forEach((n) => n.classList.remove("drag-over"));
  });

  card.addEventListener("click", (e) => {
    if (e.target.closest("a, button")) return;
    openDetailDrawer(d.id);
  });
  card.addEventListener("keydown", (e) => {
    if (e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      openDetailDrawer(d.id);
    }
  });

  card.append(
    el("div", { class: "dc-top" }, makeTrackPill(d.track), el("span", { class: "dc-value", text: formatMoney(d.deal_value) })),
    el("div", { class: "dc-title", text: d.offer }),
    el("div", {
      class: "dc-sub",
      text: [contact?.full_name || "Unknown", company?.name].filter(Boolean).join(" • "),
    })
  );

  const meta = el("div", { class: "dc-meta" }, el("span", { class: "pill pill-source", text: d.source }));
  const fuPill = makeFollowUpPill(d);
  if (fuPill) meta.append(fuPill);
  card.append(meta);

  const foot = el("div", { class: "dc-foot" });
  const actions = el("div", { class: "dc-actions" });
  const waUrl = whatsappHref(contact?.phone);
  if (waUrl) {
    actions.append(el("a", { class: "dc-icon-link", href: waUrl, target: "_blank", rel: "noopener noreferrer", text: "WA" }));
  }
  if (contact?.email) {
    actions.append(el("a", { class: "dc-icon-link", href: `mailto:${encodeURIComponent(contact.email)}`, text: "Email" }));
  }
  const openBtn = el("button", { type: "button", class: "dc-icon-link", text: "Open" });
  openBtn.addEventListener("click", () => openDetailDrawer(d.id));
  actions.append(openBtn);

  const count = dealActivityCount(d.id);
  foot.append(actions, el("span", { class: "dc-notes", text: `${count} note${count === 1 ? "" : "s"}` }));
  card.append(foot);

  return card;
}

/* Rendering: Deals Table */
function renderTable() {
  const wrap = document.getElementById("view-table");
  const body = document.getElementById("deals-body");
  body.innerHTML = "";

  const existingEmpty = wrap.querySelector(".empty-state");
  if (existingEmpty) existingEmpty.remove();
  const tableEl = wrap.querySelector(".table-wrap");

  if (!db.deals.length) {
    tableEl.hidden = true;
    wrap.append(makeEmptyState(false));
    return;
  }

  let deals = getFilteredDeals();
  deals.sort((a, b) => {
    const dir = sortDir === "asc" ? 1 : -1;
    if (sortKey === "name") {
      const na = (findContact(a.contact_id)?.full_name || "").toLowerCase();
      const nb = (findContact(b.contact_id)?.full_name || "").toLowerCase();
      return na.localeCompare(nb) * dir;
    }
    if (sortKey === "value") {
      return (Number(a.deal_value || 0) - Number(b.deal_value || 0)) * dir;
    }
    if (sortKey === "followup") {
      return (a.next_follow_up || "9999-99-99").localeCompare(b.next_follow_up || "9999-99-99") * dir;
    }
    if (sortKey === "stage") {
      return (stageIndex(a.stage) - stageIndex(b.stage)) * dir;
    }
    return (a.created_at || "").localeCompare(b.created_at || "") * dir;
  });

  document.querySelectorAll(".data-table th.sortable .sort-ind").forEach((sp) => (sp.textContent = ""));
  const activeTh = document.querySelector(`.data-table th.sortable[data-sort="${sortKey}"] .sort-ind`);
  if (activeTh) activeTh.textContent = sortDir === "asc" ? "↑" : "↓";

  if (!deals.length) {
    tableEl.hidden = true;
    wrap.append(makeEmptyState(true));
    return;
  }
  tableEl.hidden = false;

  for (const d of deals) {
    const contact = findContact(d.contact_id);
    const company = findCompany(d.company_id);
    const tr = el("tr", { class: "row-clickable" });
    tr.addEventListener("click", (e) => {
      if (e.target.closest("select, a, button")) return;
      openDetailDrawer(d.id);
    });

    const fuCell = el("td");
    const fuPill = makeFollowUpPill(d);
    fuCell.append(fuPill || el("span", { class: "cell-sub", text: d.next_follow_up ? formatShortDate(d.next_follow_up) : "—" }));

    const stageSel = el("select", { class: "table-stage-sel", "aria-label": "Deal stage" });
    for (const s of STAGES) {
      const opt = el("option", { value: s.key, text: s.key });
      if (s.key === d.stage) opt.selected = true;
      stageSel.append(opt);
    }
    stageSel.addEventListener("change", () => moveDealStage(d.id, stageSel.value, { allowUndo: true }));

    const actions = el("div", { class: "action-pair" });
    const notesBtn = el("button", { type: "button", class: "dc-icon-link", text: `Notes (${dealActivityCount(d.id)})` });
    notesBtn.addEventListener("click", () => openDetailDrawer(d.id));
    actions.append(notesBtn);
    const waUrl = whatsappHref(contact?.phone);
    if (waUrl) {
      actions.append(el("a", { class: "dc-icon-link", href: waUrl, target: "_blank", rel: "noopener noreferrer", text: "WA" }));
    }

    tr.append(
      el(
        "td",
        {},
        el("div", { class: "cell-primary", text: contact?.full_name || "Unknown" }),
        el("div", {
          class: "cell-sub",
          text: [company?.name, contact?.email || contact?.phone].filter(Boolean).join(" • "),
        })
      ),
      el("td", {}, el("div", { class: "cell-primary", text: d.offer }), makeTrackPill(d.track)),
      el("td", {}, el("span", { class: "pill pill-source", text: d.source })),
      el("td", {}, el("strong", { text: formatMoney(d.deal_value) })),
      fuCell,
      el("td", {}, stageSel),
      el("td", {}, actions)
    );
    body.append(tr);
  }
}

/* Rendering: Follow-Ups Queue */
function renderFollowUps() {
  const root = document.getElementById("view-followups");
  root.innerHTML = "";

  if (!db.deals.length) {
    root.append(makeEmptyState(false));
    return;
  }

  const openDeals = getFilteredDeals({ ignoreStage: true }).filter((d) => d.stage !== "Won" && d.stage !== "Lost");
  const groups = {
    overdue: { label: "Overdue", cls: "overdue", items: [] },
    today: { label: "Due Today", cls: "today", items: [] },
    idle: { label: "Idle 5+ Days (Needs Check-In)", cls: "idle", items: [] },
    upcoming: { label: "Upcoming (Next 7 Days)", cls: "upcoming", items: [] },
  };

  for (const d of openDeals) {
    const st = getFollowUpStatus(d);
    if (st === "overdue") groups.overdue.items.push(d);
    else if (st === "today") groups.today.items.push(d);
    else if (st === "idle") groups.idle.items.push(d);
    else if (st === "future" && daysBetweenISO(d.next_follow_up) <= 7) groups.upcoming.items.push(d);
  }

  const totalShown = Object.values(groups).reduce((s, g) => s + g.items.length, 0);
  if (!totalShown) {
    const box = el("div", { class: "empty-state" });
    box.append(
      el("h3", { text: "All caught up!" }),
      el("p", { text: "No overdue, due-today, idle, or upcoming 7-day follow-ups match your filters." })
    );
    root.append(box);
    return;
  }

  for (const g of Object.values(groups)) {
    if (!g.items.length) continue;
    g.items.sort((a, b) => (a.next_follow_up || "9999").localeCompare(b.next_follow_up || "9999"));

    const sec = el("div", { class: "queue-group" });
    sec.append(el("div", { class: "queue-head" }, el("h3", { text: g.label }), el("span", { class: "col-count", text: String(g.items.length) })));

    for (const d of g.items) {
      const contact = findContact(d.contact_id);
      const company = findCompany(d.company_id);
      const card = el("div", { class: `queue-card ${g.cls}` });

      card.append(
        el(
          "div",
          { class: "queue-info" },
          el("div", { class: "queue-title", text: `${contact?.full_name || "Unknown"} — ${d.offer}` }),
          el("div", {
            class: "queue-sub",
            text: [company?.name, d.stage, formatMoney(d.deal_value), d.next_follow_up ? `Due ${formatShortDate(d.next_follow_up)}` : "No date set"]
              .filter(Boolean)
              .join(" • "),
          })
        )
      );

      const act = el("div", { class: "queue-actions" });
      const waUrl = whatsappHref(contact?.phone);
      if (waUrl) {
        act.append(el("a", { class: "btn btn-secondary btn-sm", href: waUrl, target: "_blank", rel: "noopener noreferrer", text: "WhatsApp" }));
      }
      if (contact?.email) {
        act.append(el("a", { class: "btn btn-secondary btn-sm", href: `mailto:${encodeURIComponent(contact.email)}`, text: "Email" }));
      }
      const snoozeBtn = el("button", { type: "button", class: "btn btn-secondary btn-sm", text: "Bump +3d" });
      snoozeBtn.addEventListener("click", () => {
        d.next_follow_up = todayISO(3);
        d.last_activity_at = new Date().toISOString();
        saveState();
        renderAll();
        showToast(`Follow-up moved to ${formatShortDate(d.next_follow_up)}`, "ok");
      });
      const openBtn = el("button", { type: "button", class: "btn btn-primary btn-sm", text: "Open" });
      openBtn.addEventListener("click", () => openDetailDrawer(d.id));

      act.append(snoozeBtn, openBtn);
      card.append(act);
      sec.append(card);
    }

    root.append(sec);
  }
}

/* Rendering: Contacts Directory */
function renderContacts() {
  const wrap = document.getElementById("view-contacts");
  const body = document.getElementById("contacts-body");
  body.innerHTML = "";

  const existingEmpty = wrap.querySelector(".empty-state");
  if (existingEmpty) existingEmpty.remove();
  const tableEl = wrap.querySelector(".table-wrap");

  if (!db.contacts.length) {
    tableEl.hidden = true;
    wrap.append(makeEmptyState(false));
    return;
  }

  const q = document.getElementById("filter-q").value.trim().toLowerCase();
  const contacts = db.contacts.filter((c) => {
    const company = findCompany(c.company_id);
    if (!q) return true;
    return [c.full_name, c.email, c.phone, company?.name, company?.domain]
      .filter(Boolean)
      .join(" ")
      .toLowerCase()
      .includes(q);
  });

  if (!contacts.length) {
    tableEl.hidden = true;
    wrap.append(makeEmptyState(true));
    return;
  }
  tableEl.hidden = false;

  for (const c of contacts) {
    const company = findCompany(c.company_id);
    const linked = db.deals.filter((d) => d.contact_id === c.id);
    const openN = linked.filter((d) => d.stage !== "Won" && d.stage !== "Lost").length;
    const totalVal = linked.reduce((s, d) => s + Number(d.deal_value || 0), 0);

    const channels = el("div", { class: "action-pair" });
    if (c.email) {
      const m = el("a", { class: "dc-icon-link", href: `mailto:${encodeURIComponent(c.email)}`, text: c.email });
      channels.append(m);
    }
    if (c.phone) {
      const waUrl = whatsappHref(c.phone);
      channels.append(
        waUrl
          ? el("a", { class: "dc-icon-link", href: waUrl, target: "_blank", rel: "noopener noreferrer", text: c.phone })
          : el("span", { class: "cell-sub", text: c.phone })
      );
    }
    const liUrl = safeUrl(c.linkedin_url);
    if (liUrl) {
      channels.append(el("a", { class: "dc-icon-link", href: liUrl, target: "_blank", rel: "noopener noreferrer", text: "LinkedIn" }));
    }

    const addDealBtn = el("button", { type: "button", class: "btn btn-secondary btn-sm", text: "+ Deal" });
    addDealBtn.addEventListener("click", () => openFormDrawer({ prefillContactId: c.id }));

    const companyCell = el("td");
    if (company) {
      companyCell.append(el("div", { class: "cell-primary", text: company.name }));
      if (company.domain) {
        const href = safeUrl(company.domain);
        companyCell.append(
          href
            ? el("a", { class: "cell-sub", href, target: "_blank", rel: "noopener noreferrer", text: company.domain })
            : el("div", { class: "cell-sub", text: company.domain })
        );
      }
    } else {
      companyCell.append(el("span", { class: "cell-sub", text: "—" }));
    }

    const tr = el("tr");
    tr.append(
      el("td", {}, el("div", { class: "cell-primary", text: c.full_name })),
      companyCell,
      el("td", {}, channels),
      el("td", { text: `${linked.length} (${openN} open)` }),
      el("td", {}, el("strong", { text: formatMoney(totalVal) })),
      el("td", {}, addDealBtn)
    );
    body.append(tr);
  }
}

/* View switcher */
function setView(view) {
  currentView = view;
  document.querySelectorAll(".nav-btn, .nav-tab").forEach((b) => {
    b.classList.toggle("active", b.dataset.view === view);
  });
  document.querySelectorAll(".view-panel").forEach((p) => (p.hidden = true));
  document.getElementById(`view-${view}`).hidden = false;

  const meta = VIEW_META[view];
  document.getElementById("view-title").textContent = meta.title;
  document.getElementById("view-subtitle").textContent = meta.sub;

  closeMobileSidebar();
  updateFilterResetVisibility();
  renderActiveView();
}

function renderActiveView() {
  if (currentView === "board") renderBoard();
  else if (currentView === "table") renderTable();
  else if (currentView === "followups") renderFollowUps();
  else if (currentView === "contacts") renderContacts();
}

function renderAll() {
  renderNavBadges();
  renderStats();
  renderStageMeter();
  updateFilterResetVisibility();
  renderActiveView();
}

function resetFilters() {
  document.getElementById("filter-q").value = "";
  document.getElementById("filter-stage").value = "";
  document.getElementById("filter-source").value = "";
  trackFilter = "";
  document.querySelectorAll(".seg-btn").forEach((b) => b.classList.toggle("active", b.dataset.track === ""));
  renderAll();
}

/* Sidebar mobile controls */
function closeMobileSidebar() {
  document.getElementById("sidebar").classList.remove("open");
  if (document.getElementById("form-drawer").hidden && document.getElementById("detail-drawer").hidden) {
    document.getElementById("sidebar-backdrop").hidden = true;
  }
}

/* Add / Edit Deal Drawer */
function populateOffers(selectedOffer = "") {
  const track = document.getElementById("form-track").value;
  const sel = document.getElementById("form-offer");
  sel.innerHTML = "";
  const list = [...(OFFERS_BY_TRACK[track] || [])];
  if (selectedOffer && !list.includes(selectedOffer)) list.unshift(selectedOffer);
  for (const offer of list) {
    const opt = el("option", { value: offer, text: offer });
    if (offer === selectedOffer) opt.selected = true;
    sel.append(opt);
  }
}

function updateDuplicateHint() {
  const hint = document.getElementById("form-dup-hint");
  if (editingDealId != null) {
    hint.hidden = true;
    return;
  }
  const email = cleanEmail(document.getElementById("f-email").value);
  const digits = phoneDigits(document.getElementById("f-phone").value);

  let match = null;
  if (email) match = db.contacts.find((c) => c.email && c.email === email) || null;
  if (!match && digits.length >= 7) {
    match = db.contacts.find((c) => phoneDigits(c.phone) === digits) || null;
  }

  if (match) {
    hint.textContent = `Existing contact matched: ${match.full_name}. Saving will attach this new deal without creating a duplicate contact.`;
    hint.hidden = false;
  } else {
    hint.hidden = true;
  }
}

function openFormDrawer({ editDealId = null, prefillContactId = null } = {}) {
  closeDetailDrawer();
  editingDealId = editDealId;

  const form = document.getElementById("lead-form");
  form.reset();
  document.getElementById("form-error").hidden = true;
  document.getElementById("form-dup-hint").hidden = true;

  if (editDealId != null) {
    const d = db.deals.find((x) => x.id === editDealId);
    if (!d) return;
    const c = findContact(d.contact_id);
    const co = findCompany(d.company_id);

    document.getElementById("form-drawer-title").textContent = "Edit Deal";
    document.getElementById("form-submit-btn").textContent = "Update Deal";
    document.getElementById("form-note-wrap").hidden = true;

    document.getElementById("f-full-name").value = c?.full_name || "";
    document.getElementById("f-email").value = c?.email || "";
    document.getElementById("f-phone").value = c?.phone || "";
    document.getElementById("f-linkedin").value = c?.linkedin_url || "";
    document.getElementById("f-company").value = co?.name || "";
    document.getElementById("f-domain").value = co?.domain || "";
    document.getElementById("form-track").value = d.track;
    populateOffers(d.offer);
    document.getElementById("f-source").value = d.source;
    document.getElementById("f-stage").value = d.stage;
    document.getElementById("f-value").value = d.deal_value || "";
    document.getElementById("f-followup").value = d.next_follow_up || "";
  } else {
    document.getElementById("form-drawer-title").textContent = "Add New Deal";
    document.getElementById("form-submit-btn").textContent = "Save Deal";
    document.getElementById("form-note-wrap").hidden = false;
    document.getElementById("f-stage").value = "New";
    populateOffers();

    if (prefillContactId != null) {
      const c = findContact(prefillContactId);
      const co = c ? findCompany(c.company_id) : null;
      if (c) {
        document.getElementById("f-full-name").value = c.full_name || "";
        document.getElementById("f-email").value = c.email || "";
        document.getElementById("f-phone").value = c.phone || "";
        document.getElementById("f-linkedin").value = c.linkedin_url || "";
      }
      if (co) {
        document.getElementById("f-company").value = co.name || "";
        document.getElementById("f-domain").value = co.domain || "";
      }
      updateDuplicateHint();
    }
  }

  document.getElementById("form-drawer-backdrop").hidden = false;
  document.getElementById("form-drawer").hidden = false;
  document.getElementById("f-full-name").focus();
}

function closeFormDrawer() {
  editingDealId = null;
  document.getElementById("form-drawer-backdrop").hidden = true;
  document.getElementById("form-drawer").hidden = true;
}

/* Deal Detail & Timeline Drawer */
function renderDetailDrawer(dealId) {
  const d = db.deals.find((x) => x.id === dealId);
  if (!d) return;
  const c = findContact(d.contact_id);
  const co = findCompany(d.company_id);

  const badges = document.getElementById("detail-badges");
  badges.innerHTML = "";
  badges.append(makeTrackPill(d.track));
  const fuPill = makeFollowUpPill(d);
  if (fuPill) badges.append(fuPill);

  document.getElementById("detail-title").textContent = d.offer;
  document.getElementById("detail-meta").textContent = [c?.full_name || "Unknown", co?.name].filter(Boolean).join(" • ");

  const stSel = document.getElementById("detail-stage");
  stSel.innerHTML = "";
  for (const s of STAGES) {
    const opt = el("option", { value: s.key, text: s.key });
    if (s.key === d.stage) opt.selected = true;
    stSel.append(opt);
  }

  const qc = document.getElementById("detail-quick-contact");
  qc.innerHTML = "";
  if (c?.email) {
    qc.append(el("a", { class: "btn btn-secondary btn-sm", href: `mailto:${encodeURIComponent(c.email)}`, text: "Send Email" }));
    const copyEm = el("button", { type: "button", class: "btn btn-ghost btn-sm", text: "Copy Email" });
    copyEm.addEventListener("click", () => copyText(c.email, "Email"));
    qc.append(copyEm);
  }
  const waUrl = whatsappHref(c?.phone);
  if (waUrl) {
    qc.append(el("a", { class: "btn btn-secondary btn-sm", href: waUrl, target: "_blank", rel: "noopener noreferrer", text: "WhatsApp" }));
    const copyPh = el("button", { type: "button", class: "btn btn-ghost btn-sm", text: "Copy Phone" });
    copyPh.addEventListener("click", () => copyText(c.phone, "Phone"));
    qc.append(copyPh);
  }
  const liUrl = safeUrl(c?.linkedin_url);
  if (liUrl) {
    qc.append(el("a", { class: "btn btn-secondary btn-sm", href: liUrl, target: "_blank", rel: "noopener noreferrer", text: "LinkedIn" }));
  }

  document.getElementById("detail-value").textContent = formatMoney(d.deal_value);
  document.getElementById("detail-source").textContent = d.source;
  document.getElementById("detail-followup").textContent = d.next_follow_up ? formatShortDate(d.next_follow_up) : "Not set";
  document.getElementById("detail-created").textContent = formatShortDate(d.created_at);
  document.getElementById("detail-followup-input").value = d.next_follow_up || "";

  const tl = document.getElementById("detail-activity-list");
  tl.innerHTML = "";
  const items = db.activities
    .filter((a) => a.deal_id === d.id)
    .sort((a, b) => (b.created_at || "").localeCompare(a.created_at || ""));

  if (!items.length) {
    tl.append(el("li", { class: "tl-item" }, el("div", { class: "tl-note", text: "No activities logged yet." })));
  } else {
    for (const item of items) {
      tl.append(
        el(
          "li",
          { class: "tl-item" },
          el(
            "div",
            { class: "tl-head" },
            el("span", { class: "tl-chan", text: `${item.channel} • ${item.direction}` }),
            el("span", { text: new Date(item.created_at).toLocaleString() })
          ),
          el("div", { class: "tl-note", text: item.note })
        )
      );
    }
  }
}

function openDetailDrawer(dealId) {
  closeFormDrawer();
  activeDealId = dealId;
  renderDetailDrawer(dealId);
  document.getElementById("detail-drawer-backdrop").hidden = false;
  document.getElementById("detail-drawer").hidden = false;
}

function closeDetailDrawer() {
  activeDealId = null;
  document.getElementById("detail-drawer-backdrop").hidden = true;
  document.getElementById("detail-drawer").hidden = true;
}

/* Form submit (Create or Edit) */
function upsertCompany(companyName, domain, existingId = null) {
  let company = null;
  if (domain) company = db.companies.find((c) => c.domain && c.domain === domain) || null;
  if (!company && companyName) {
    company = db.companies.find((c) => c.name.toLowerCase() === companyName.toLowerCase()) || null;
  }
  if (!company && existingId) {
    company = findCompany(existingId);
  }
  if (company) {
    if (companyName) company.name = companyName;
    if (domain) company.domain = domain;
    return company;
  }
  if (companyName || domain) {
    company = {
      id: db.nextIds.company++,
      name: companyName || domain,
      domain,
      created_at: new Date().toISOString(),
    };
    db.companies.push(company);
    return company;
  }
  return null;
}

document.getElementById("lead-form").addEventListener("submit", (e) => {
  e.preventDefault();
  const errBox = document.getElementById("form-error");
  errBox.hidden = true;

  const data = Object.fromEntries(new FormData(e.target).entries());
  const fullName = (data.full_name || "").trim();
  const email = cleanEmail(data.email);
  const phone = cleanPhone(data.phone);
  const linkedinUrl = (data.linkedin_url || "").trim();
  const companyName = (data.company_name || "").trim();
  const domain = cleanDomain(data.domain);
  const track = data.track;
  const offer = data.offer;
  const source = data.source;
  const stage = data.stage || "New";
  const dealValue = Math.max(0, Number(data.deal_value) || 0);
  const nextFollowUp = data.next_follow_up || "";
  const note = (data.note || "").trim() || "Lead captured";

  if (!fullName) {
    errBox.textContent = "Full name is required.";
    errBox.hidden = false;
    return;
  }
  if (!email && !phone) {
    errBox.textContent = "Provide at least an email address or WhatsApp/phone number.";
    errBox.hidden = false;
    return;
  }
  if (linkedinUrl && !safeUrl(linkedinUrl)) {
    errBox.textContent = "Enter a valid LinkedIn URL (starting with https://).";
    errBox.hidden = false;
    return;
  }

  if (editingDealId != null) {
    const deal = db.deals.find((x) => x.id === editingDealId);
    if (!deal) return;
    const contact = findContact(deal.contact_id);
    if (contact) {
      if (email && db.contacts.some((c) => c.id !== contact.id && c.email === email)) {
        errBox.textContent = "Another contact already uses that email address.";
        errBox.hidden = false;
        return;
      }
      const company = upsertCompany(companyName, domain, deal.company_id);
      contact.full_name = fullName;
      contact.email = email;
      contact.phone = phone;
      contact.linkedin_url = linkedinUrl;
      if (company) {
        contact.company_id = company.id;
        deal.company_id = company.id;
      }
    }
    const oldStage = deal.stage;
    deal.track = track;
    deal.offer = offer;
    deal.source = source;
    deal.stage = stage;
    deal.deal_value = dealValue;
    deal.next_follow_up = nextFollowUp;
    deal.last_activity_at = new Date().toISOString();

    if (oldStage !== stage) {
      db.activities.push({
        id: db.nextIds.activity++,
        deal_id: deal.id,
        channel: "Pipeline",
        direction: "Internal",
        note: `Stage changed from ${oldStage} to ${stage} (via Edit)`,
        created_at: new Date().toISOString(),
      });
    }

    saveState();
    const savedId = deal.id;
    closeFormDrawer();
    renderAll();
    openDetailDrawer(savedId);
    showToast("Deal updated", "ok");
    return;
  }

  // Create mode with contact deduplication
  const company = upsertCompany(companyName, domain);
  const digits = phoneDigits(phone);
  let contact = null;
  if (email) contact = db.contacts.find((c) => c.email && c.email === email) || null;
  if (!contact && digits.length >= 7) {
    contact = db.contacts.find((c) => phoneDigits(c.phone) === digits) || null;
  }

  const matched = Boolean(contact);
  if (contact) {
    contact.full_name = fullName;
    if (email && !contact.email) contact.email = email;
    if (phone && !contact.phone) contact.phone = phone;
    if (linkedinUrl && !contact.linkedin_url) contact.linkedin_url = linkedinUrl;
    if (company && !contact.company_id) contact.company_id = company.id;
  } else {
    contact = {
      id: db.nextIds.contact++,
      company_id: company ? company.id : null,
      full_name: fullName,
      email,
      phone,
      linkedin_url: linkedinUrl,
      created_at: new Date().toISOString(),
    };
    db.contacts.push(contact);
  }

  const nowIso = new Date().toISOString();
  const deal = {
    id: db.nextIds.deal++,
    contact_id: contact.id,
    company_id: company ? company.id : null,
    track,
    offer,
    source,
    stage,
    deal_value: dealValue,
    next_follow_up: nextFollowUp,
    last_activity_at: nowIso,
    created_at: nowIso,
  };
  db.deals.push(deal);
  db.activities.push({
    id: db.nextIds.activity++,
    deal_id: deal.id,
    channel: source,
    direction: "Inbound",
    note,
    created_at: nowIso,
  });

  saveState();
  closeFormDrawer();
  renderAll();
  showToast(
    matched ? "Existing contact matched — new deal added" : "New deal saved",
    "ok"
  );
});

/* Event Bindings */
document.querySelectorAll(".nav-btn, .nav-tab").forEach((btn) => {
  btn.addEventListener("click", () => setView(btn.dataset.view));
});

document.getElementById("btn-mobile-menu").addEventListener("click", () => {
  document.getElementById("sidebar").classList.add("open");
  document.getElementById("sidebar-backdrop").hidden = false;
});
document.getElementById("sidebar-backdrop").addEventListener("click", closeMobileSidebar);

document.getElementById("card-due-jump").addEventListener("click", () => setView("followups"));
document.getElementById("btn-new-deal").addEventListener("click", () => openFormDrawer());
document.getElementById("form-drawer-close").addEventListener("click", closeFormDrawer);
document.getElementById("form-cancel-btn").addEventListener("click", closeFormDrawer);
document.getElementById("form-drawer-backdrop").addEventListener("click", closeFormDrawer);
document.getElementById("form-track").addEventListener("change", () => populateOffers());
document.getElementById("f-email").addEventListener("input", updateDuplicateHint);
document.getElementById("f-phone").addEventListener("input", updateDuplicateHint);

document.getElementById("detail-close").addEventListener("click", closeDetailDrawer);
document.getElementById("detail-drawer-backdrop").addEventListener("click", closeDetailDrawer);
document.getElementById("detail-stage").addEventListener("change", (e) => {
  if (activeDealId != null) moveDealStage(activeDealId, e.target.value, { allowUndo: true });
});
document.getElementById("detail-quick-win").addEventListener("click", () => {
  if (activeDealId != null) moveDealStage(activeDealId, "Won", { allowUndo: true });
});
document.getElementById("detail-quick-lost").addEventListener("click", () => {
  if (activeDealId != null) moveDealStage(activeDealId, "Lost", { allowUndo: true });
});
document.getElementById("detail-edit-btn").addEventListener("click", () => {
  if (activeDealId != null) openFormDrawer({ editDealId: activeDealId });
});
document.getElementById("detail-delete-btn").addEventListener("click", () => {
  if (activeDealId == null) return;
  const targetId = activeDealId;
  openConfirm({
    title: "Delete Deal?",
    message: "This removes the deal and its activity timeline. The contact stays saved in your Contacts directory.",
    okText: "Delete Deal",
    onConfirm: () => {
      db.deals = db.deals.filter((d) => d.id !== targetId);
      db.activities = db.activities.filter((a) => a.deal_id !== targetId);
      saveState();
      closeDetailDrawer();
      renderAll();
      showToast("Deal deleted", "info");
    },
  });
});

document.querySelectorAll(".preset-bar .chip-btn").forEach((btn) => {
  btn.addEventListener("click", () => {
    if (activeDealId == null) return;
    const d = db.deals.find((x) => x.id === activeDealId);
    if (!d) return;
    const val = btn.dataset.days;
    d.next_follow_up = val === "clear" ? "" : todayISO(Number(val));
    d.last_activity_at = new Date().toISOString();
    saveState();
    renderDetailDrawer(d.id);
    renderAll();
    showToast(val === "clear" ? "Follow-up cleared" : `Follow-up set to ${formatShortDate(d.next_follow_up)}`, "ok");
  });
});

document.getElementById("detail-activity-form").addEventListener("submit", (e) => {
  e.preventDefault();
  if (activeDealId == null) return;
  const d = db.deals.find((x) => x.id === activeDealId);
  if (!d) return;
  const data = Object.fromEntries(new FormData(e.target).entries());
  const note = (data.note || "").trim();
  if (!note) return;

  const nowIso = new Date().toISOString();
  db.activities.push({
    id: db.nextIds.activity++,
    deal_id: d.id,
    channel: data.channel,
    direction: data.direction,
    note,
    created_at: nowIso,
  });
  d.last_activity_at = nowIso;
  d.next_follow_up = data.next_follow_up || "";

  saveState();
  e.target.reset();
  renderDetailDrawer(d.id);
  renderAll();
  showToast("Activity logged", "ok");
});

/* Search, Track, Source & Sorting */
document.getElementById("filter-q").addEventListener("input", renderAll);
document.getElementById("btn-clear-q").addEventListener("click", () => {
  document.getElementById("filter-q").value = "";
  renderAll();
});
document.querySelectorAll(".seg-btn").forEach((b) => {
  b.addEventListener("click", () => {
    trackFilter = b.dataset.track;
    document.querySelectorAll(".seg-btn").forEach((x) => x.classList.toggle("active", x === b));
    renderAll();
  });
});
document.getElementById("filter-stage").addEventListener("change", renderAll);
document.getElementById("filter-source").addEventListener("change", renderAll);
document.getElementById("btn-reset-filters").addEventListener("click", resetFilters);

document.querySelectorAll(".data-table th.sortable").forEach((th) => {
  th.addEventListener("click", () => {
    const key = th.dataset.sort;
    if (sortKey === key) sortDir = sortDir === "asc" ? "desc" : "asc";
    else {
      sortKey = key;
      sortDir = key === "value" ? "desc" : "asc";
    }
    renderTable();
  });
});

/* Export, Backup & Restore */
document.getElementById("btn-export-csv").addEventListener("click", () => {
  const header = [
    "ID", "Track", "Offer", "Stage", "Source", "Value",
    "Next Follow-Up", "Contact", "Email", "Phone", "LinkedIn", "Company", "Domain", "Created At",
  ].map(csvCell).join(",");
  const rows = db.deals.map((d) => {
    const c = findContact(d.contact_id);
    const co = findCompany(d.company_id);
    return [
      d.id, d.track, d.offer, d.stage, d.source, d.deal_value,
      d.next_follow_up, c?.full_name, c?.email, c?.phone, c?.linkedin_url || "",
      co?.name, co?.domain, d.created_at,
    ].map(csvCell).join(",");
  });
  downloadFile(`toeasy_crm_export_${todayISO()}.csv`, [header, ...rows].join("\n"), "text/csv;charset=utf-8;");
  showToast("CSV exported", "ok");
});

document.getElementById("btn-backup-json").addEventListener("click", () => {
  db.meta = db.meta || {};
  db.meta.lastBackupAt = new Date().toISOString();
  saveState();
  downloadFile(`toeasy_crm_backup_${todayISO()}.json`, JSON.stringify(db, null, 2), "application/json");
  renderNavBadges();
  showToast("JSON backup downloaded", "ok");
});

document.getElementById("input-restore-json").addEventListener("change", async (e) => {
  const file = e.target.files?.[0];
  e.target.value = "";
  if (!file) return;
  try {
    const parsed = JSON.parse(await file.text());
    if (
      !Array.isArray(parsed.companies) ||
      !Array.isArray(parsed.contacts) ||
      !Array.isArray(parsed.deals) ||
      !Array.isArray(parsed.activities)
    ) {
      showToast("Invalid backup JSON format", "err");
      return;
    }
    openConfirm({
      title: "Restore Backup?",
      message: `This will replace your current browser data with ${parsed.deals.length} deals and ${parsed.contacts.length} contacts from "${file.name}".`,
      okText: "Restore Data",
      onConfirm: () => {
        db = ensureMaxIds(parsed);
        saveState();
        renderAll();
        showToast("Backup restored successfully", "ok");
      },
    });
  } catch {
    showToast("Could not read JSON file", "err");
  }
});

/* Confirm modal buttons */
document.getElementById("confirm-cancel").addEventListener("click", closeConfirm);
document.getElementById("confirm-backdrop").addEventListener("click", closeConfirm);
document.getElementById("confirm-ok").addEventListener("click", () => {
  const fn = confirmCallback;
  closeConfirm();
  if (typeof fn === "function") fn();
});

/* Keyboard shortcuts */
document.addEventListener("keydown", (e) => {
  if (e.key === "Escape") {
    if (!document.getElementById("confirm-modal").hidden) closeConfirm();
    else if (!document.getElementById("form-drawer").hidden) closeFormDrawer();
    else if (!document.getElementById("detail-drawer").hidden) closeDetailDrawer();
    else closeMobileSidebar();
    return;
  }
  const tag = document.activeElement?.tagName;
  if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return;
  if (e.key === "n" || e.key === "N") {
    e.preventDefault();
    openFormDrawer();
  } else if (e.key === "/") {
    e.preventDefault();
    document.getElementById("filter-q").focus();
  }
});

/* Initial render */
populateOffers();
renderAll();
