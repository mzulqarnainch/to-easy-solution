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

const STAGES = ["New", "Contacted", "Discovery", "Proposal Sent", "Won", "Lost"];

let dueOnly = false;
let activeDealId = null;

function emptyState() {
  return {
    companies: [],
    contacts: [],
    deals: [],
    activities: [],
    nextIds: { company: 1, contact: 1, deal: 1, activity: 1 },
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

function todayISO() {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, "0");
  const d = String(now.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

function cleanEmail(value) {
  const text = String(value || "").trim().toLowerCase();
  return text || "";
}

function cleanDomain(value) {
  return String(value || "")
    .trim()
    .toLowerCase()
    .replace(/^https?:\/\//, "")
    .split("/")[0]
    .replace(/^www\./, "");
}

function cleanPhone(value) {
  return String(value || "").replace(/[^\d+]/g, "");
}

function whatsappHref(phone) {
  const digits = String(phone || "").replace(/\D/g, "");
  return digits.length >= 7 ? `https://wa.me/${digits}` : null;
}

function isDue(deal) {
  if (deal.stage === "Won" || deal.stage === "Lost") return false;
  if (deal.next_follow_up && deal.next_follow_up <= todayISO()) return true;
  const lastMs = Date.parse(deal.last_activity_at);
  if (!Number.isNaN(lastMs)) {
    return Date.now() - lastMs >= 5 * 24 * 60 * 60 * 1000;
  }
  return false;
}

function csvCell(value) {
  const text = String(value ?? "");
  return `"${text.replace(/"/g, '""')}"`;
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

function populateOffers() {
  const track = document.getElementById("form-track").value;
  const offerSelect = document.getElementById("form-offer");
  offerSelect.innerHTML = "";
  for (const offer of OFFERS_BY_TRACK[track] || []) {
    const opt = document.createElement("option");
    opt.value = offer;
    opt.textContent = offer;
    offerSelect.appendChild(opt);
  }
}

function findCompany(id) {
  return db.companies.find((c) => c.id === id) || null;
}

function findContact(id) {
  return db.contacts.find((c) => c.id === id) || null;
}

function getFilteredDeals() {
  const q = document.getElementById("filter-q").value.trim().toLowerCase();
  const track = document.getElementById("filter-track").value;
  const stage = document.getElementById("filter-stage").value;

  return db.deals
    .filter((d) => {
      if (track && d.track !== track) return false;
      if (stage && d.stage !== stage) return false;
      if (dueOnly && !isDue(d)) return false;
      if (q) {
        const contact = findContact(d.contact_id);
        const company = findCompany(d.company_id);
        const hay = [
          d.offer,
          d.source,
          contact?.full_name,
          contact?.email,
          contact?.phone,
          company?.name,
        ]
          .filter(Boolean)
          .join(" ")
          .toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    })
    .sort((a, b) => (b.created_at || "").localeCompare(a.created_at || ""));
}

function renderStats() {
  const openDeals = db.deals.filter((d) => d.stage !== "Won" && d.stage !== "Lost");
  const openVal = openDeals.reduce((sum, d) => sum + Number(d.deal_value || 0), 0);
  const wonVal = db.deals
    .filter((d) => d.stage === "Won")
    .reduce((sum, d) => sum + Number(d.deal_value || 0), 0);
  const dueCount = openDeals.filter(isDue).length;

  document.getElementById("stat-open").textContent = openDeals.length;
  document.getElementById("stat-value").textContent = `$${openVal.toLocaleString()}`;
  document.getElementById("stat-won").textContent = `$${wonVal.toLocaleString()}`;
  document.getElementById("stat-due").textContent = dueCount;
}

function renderDeals() {
  const body = document.getElementById("deals-body");
  body.innerHTML = "";
  const deals = getFilteredDeals();

  if (!deals.length) {
    const tr = document.createElement("tr");
    const td = document.createElement("td");
    td.colSpan = 7;
    td.textContent = db.deals.length
      ? "No deals match your current filters."
      : "No deals yet. Add your first lead above.";
    tr.appendChild(td);
    body.appendChild(tr);
    return;
  }

  for (const d of deals) {
    const contact = findContact(d.contact_id);
    const company = findCompany(d.company_id);
    const tr = document.createElement("tr");

    // Contact / Company
    const cTd = document.createElement("td");
    const nameEl = document.createElement("strong");
    nameEl.textContent = contact?.full_name || "Unknown";
    const subEl = document.createElement("span");
    subEl.className = "sub";
    subEl.textContent = [company?.name, contact?.email || contact?.phone]
      .filter(Boolean)
      .join(" • ");
    cTd.append(nameEl, subEl);

    // Track & Offer
    const oTd = document.createElement("td");
    const offerEl = document.createElement("div");
    offerEl.textContent = d.offer;
    const trackEl = document.createElement("span");
    trackEl.className = "sub";
    trackEl.textContent = d.track;
    oTd.append(offerEl, trackEl);

    // Source
    const sTd = document.createElement("td");
    sTd.textContent = d.source;

    // Value
    const vTd = document.createElement("td");
    vTd.textContent = `$${Number(d.deal_value || 0).toLocaleString()}`;

    // Follow-Up
    const fTd = document.createElement("td");
    fTd.textContent = d.next_follow_up || "—";
    if (isDue(d)) {
      const badge = document.createElement("span");
      badge.className = "due-badge";
      badge.textContent = "Due / Idle";
      fTd.appendChild(document.createElement("br"));
      fTd.appendChild(badge);
    }

    // Stage dropdown
    const stTd = document.createElement("td");
    const sel = document.createElement("select");
    for (const st of STAGES) {
      const opt = document.createElement("option");
      opt.value = st;
      opt.textContent = st;
      if (st === d.stage) opt.selected = true;
      sel.appendChild(opt);
    }
    sel.addEventListener("change", () => {
      const oldStage = d.stage;
      d.stage = sel.value;
      d.last_activity_at = new Date().toISOString();
      db.activities.push({
        id: db.nextIds.activity++,
        deal_id: d.id,
        channel: "Pipeline",
        direction: "Internal",
        note: `Stage changed from ${oldStage} to ${d.stage}`,
        created_at: new Date().toISOString(),
      });
      saveState();
      renderAll();
    });
    stTd.appendChild(sel);

    // Actions
    const aTd = document.createElement("td");
    const notesBtn = document.createElement("button");
    notesBtn.type = "button";
    notesBtn.className = "btn-small";
    notesBtn.textContent = "Notes";
    notesBtn.addEventListener("click", () => openActivityDialog(d.id));
    aTd.appendChild(notesBtn);

    const waUrl = whatsappHref(contact?.phone);
    if (waUrl) {
      const waLink = document.createElement("a");
      waLink.href = waUrl;
      waLink.target = "_blank";
      waLink.rel = "noopener noreferrer";
      waLink.className = "btn-small";
      waLink.textContent = "WA";
      aTd.appendChild(waLink);
    }
    if (contact?.email) {
      const mailLink = document.createElement("a");
      mailLink.href = `mailto:${encodeURIComponent(contact.email)}`;
      mailLink.className = "btn-small";
      mailLink.textContent = "Email";
      aTd.appendChild(mailLink);
    }

    tr.append(cTd, oTd, sTd, vTd, fTd, stTd, aTd);
    body.appendChild(tr);
  }
}

function renderAll() {
  renderStats();
  renderDeals();
}

function renderActivityList(dealId) {
  const list = document.getElementById("activity-list");
  list.innerHTML = "";
  const items = db.activities
    .filter((a) => a.deal_id === dealId)
    .sort((a, b) => (b.created_at || "").localeCompare(a.created_at || ""));

  if (!items.length) {
    const li = document.createElement("li");
    li.className = "activity-item";
    li.textContent = "No activity logged yet.";
    list.appendChild(li);
    return;
  }

  for (const item of items) {
    const li = document.createElement("li");
    li.className = "activity-item";
    const head = document.createElement("div");
    head.className = "activity-item-head";
    const left = document.createElement("span");
    left.textContent = `${item.channel} • ${item.direction}`;
    const right = document.createElement("span");
    right.textContent = new Date(item.created_at).toLocaleString();
    head.append(left, right);

    const body = document.createElement("div");
    body.textContent = item.note;

    li.append(head, body);
    list.appendChild(li);
  }
}

function openActivityDialog(dealId) {
  const deal = db.deals.find((d) => d.id === dealId);
  if (!deal) return;
  activeDealId = dealId;
  const contact = findContact(deal.contact_id);
  const company = findCompany(deal.company_id);

  document.getElementById("dialog-title").textContent = `${contact?.full_name || "Lead"} — ${deal.offer}`;
  document.getElementById("dialog-meta").textContent = [
    company?.name,
    deal.track,
    deal.stage,
    contact?.email || contact?.phone,
  ]
    .filter(Boolean)
    .join(" • ");
  document.getElementById("activity-followup").value = deal.next_follow_up || "";
  renderActivityList(dealId);
  document.getElementById("activity-dialog").showModal();
}

document.getElementById("lead-form").addEventListener("submit", (e) => {
  e.preventDefault();
  const msg = document.getElementById("form-msg");
  const data = Object.fromEntries(new FormData(e.target).entries());

  const fullName = (data.full_name || "").trim();
  const email = cleanEmail(data.email);
  const phone = cleanPhone(data.phone);
  const companyName = (data.company_name || "").trim();
  const domain = cleanDomain(data.domain);
  const track = data.track;
  const offer = data.offer;
  const source = data.source;
  const dealValue = Math.max(0, Number(data.deal_value) || 0);
  const nextFollowUp = data.next_follow_up || "";
  const note = (data.note || "").trim() || "Lead captured";

  if (!fullName) {
    msg.textContent = "Full name is required.";
    return;
  }
  if (!email && !phone) {
    msg.textContent = "Enter at least an email address or WhatsApp/phone number.";
    return;
  }

  // Deduplicate company by domain, then exact lowercase name
  let company = null;
  if (domain) {
    company = db.companies.find((c) => c.domain && c.domain === domain) || null;
  }
  if (!company && companyName) {
    company =
      db.companies.find((c) => c.name.toLowerCase() === companyName.toLowerCase()) || null;
  }
  if (!company && (companyName || domain)) {
    company = {
      id: db.nextIds.company++,
      name: companyName || domain,
      domain,
      created_at: new Date().toISOString(),
    };
    db.companies.push(company);
  }

  // Deduplicate contact by email, then phone
  let contact = null;
  if (email) {
    contact = db.contacts.find((c) => c.email && c.email === email) || null;
  }
  if (!contact && phone) {
    contact = db.contacts.find((c) => c.phone && c.phone === phone) || null;
  }

  const matchedExisting = Boolean(contact);
  if (contact) {
    contact.full_name = fullName;
    if (email && !contact.email) contact.email = email;
    if (phone && !contact.phone) contact.phone = phone;
    if (company && !contact.company_id) contact.company_id = company.id;
  } else {
    contact = {
      id: db.nextIds.contact++,
      company_id: company ? company.id : null,
      full_name: fullName,
      email,
      phone,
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
    stage: "New",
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
  msg.textContent = matchedExisting
    ? "Existing contact matched — new deal added cleanly without duplicates."
    : "New contact and deal saved.";
  e.target.reset();
  populateOffers();
  renderAll();
});

document.getElementById("activity-form").addEventListener("submit", (e) => {
  e.preventDefault();
  if (activeDealId == null) return;
  const deal = db.deals.find((d) => d.id === activeDealId);
  if (!deal) return;

  const data = Object.fromEntries(new FormData(e.target).entries());
  const note = (data.note || "").trim();
  if (!note) return;

  const nowIso = new Date().toISOString();
  db.activities.push({
    id: db.nextIds.activity++,
    deal_id: deal.id,
    channel: data.channel,
    direction: data.direction,
    note,
    created_at: nowIso,
  });
  deal.last_activity_at = nowIso;
  deal.next_follow_up = data.next_follow_up || "";

  saveState();
  e.target.reset();
  document.getElementById("activity-followup").value = deal.next_follow_up;
  renderActivityList(deal.id);
  renderAll();
});

document.getElementById("dialog-close").addEventListener("click", () => {
  document.getElementById("activity-dialog").close();
});

document.getElementById("btn-delete-deal").addEventListener("click", () => {
  if (activeDealId == null) return;
  if (!confirm("Delete this deal and its activity notes? Contact details remain saved.")) return;
  db.deals = db.deals.filter((d) => d.id !== activeDealId);
  db.activities = db.activities.filter((a) => a.deal_id !== activeDealId);
  activeDealId = null;
  saveState();
  document.getElementById("activity-dialog").close();
  renderAll();
});

document.getElementById("btn-due-only").addEventListener("click", (e) => {
  dueOnly = !dueOnly;
  e.target.classList.toggle("active", dueOnly);
  renderDeals();
});

document.getElementById("btn-export-csv").addEventListener("click", () => {
  const header = [
    "ID", "Track", "Offer", "Stage", "Source", "Value",
    "Next Follow-Up", "Contact", "Email", "Phone", "Company", "Created At",
  ].map(csvCell).join(",");

  const rows = db.deals.map((d) => {
    const contact = findContact(d.contact_id);
    const company = findCompany(d.company_id);
    return [
      d.id, d.track, d.offer, d.stage, d.source, d.deal_value,
      d.next_follow_up, contact?.full_name, contact?.email,
      contact?.phone, company?.name, d.created_at,
    ].map(csvCell).join(",");
  });

  downloadFile(
    `toeasy_crm_export_${todayISO()}.csv`,
    [header, ...rows].join("\n"),
    "text/csv;charset=utf-8;"
  );
});

document.getElementById("btn-backup-json").addEventListener("click", () => {
  downloadFile(
    `toeasy_crm_backup_${todayISO()}.json`,
    JSON.stringify(db, null, 2),
    "application/json"
  );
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
      alert("Invalid backup file format.");
      return;
    }
    if (!confirm("Restore backup? This replaces current CRM data in this browser.")) return;
    db = ensureMaxIds(parsed);
    saveState();
    renderAll();
    document.getElementById("form-msg").textContent = "Backup restored successfully.";
  } catch {
    alert("Could not read JSON backup file.");
  }
});

document.getElementById("form-track").addEventListener("change", populateOffers);
for (const id of ["filter-q", "filter-track", "filter-stage"]) {
  document.getElementById(id).addEventListener("input", renderDeals);
  document.getElementById(id).addEventListener("change", renderDeals);
}

populateOffers();
renderAll();
