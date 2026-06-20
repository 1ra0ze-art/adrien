// ============================================================
//  ADRIEN BUSINESS GROUP LTD — Stock Management System
//  app.js
//
//  Data model:
//  - stockItems: { id, name, qty, unit, category }   <- live levels
//  - activity:   { id, type:'in'|'out', itemName, qty, unit, reason, note, by, at }
//  - requests:   { id, name, qty, unit, urgency, note, by, at, status:'pending'|'approved'|'denied', decidedAt, decidedNote }
// ============================================================

// ===== USERS =====
const USERS = {
  manager: { pass: 'stock123', role: 'manager', displayName: 'Eric Habimana' },
  admin:   { pass: 'admin999', role: 'admin',   displayName: 'Adrien (CEO)' }
};

// ===== OPTION LISTS =====
const UNITS = ['bags','tons','kg','g','pcs','pairs','sets','rolls','litres','drums','gallons','meters','sq.m','cu.m','sheets','boxes','pallets','rods','planks','bundles'];

const CATEGORIES = ['Cement & Concrete','Steel & Metal','Nails & Fasteners','Timber & Wood','Bricks & Blocks','Sand & Aggregates','Roofing Materials','Plumbing & Pipes','Electrical','Finishing Materials','Safety Equipment','Tools & Machinery','Fuel & Lubricants','Other'];

const CATEGORY_ICONS = {
  'Cement & Concrete': 'building-bridge-2',
  'Steel & Metal': 'bolt',
  'Nails & Fasteners': 'pin',
  'Timber & Wood': 'trees',
  'Bricks & Blocks': 'brick',
  'Sand & Aggregates': 'mountain',
  'Roofing Materials': 'home',
  'Plumbing & Pipes': 'pipe',
  'Electrical': 'plug',
  'Finishing Materials': 'paint',
  'Safety Equipment': 'helmet',
  'Tools & Machinery': 'tool',
  'Fuel & Lubricants': 'droplet',
  'Other': 'box'
};

const URGENCY_OPTIONS = ['Running low — urgent (< 2 days)','Running low — can wait (< 1 week)','New requirement for next phase','Replacement — item damaged','Replacement — item expired','Safety compliance requirement','Project expansion need','Other'];

const LOW_STOCK_THRESHOLD = 10; // qty at/below this is flagged "low"

// ===== STATE =====
let currentUser = null;
let stockItems  = [];   // [{id, name, qty, unit, category}]
let activity     = [];  // [{id, type, itemName, qty, unit, reason, note, by, byName, at}]
let requests     = [];  // [{id, name, qty, unit, urgency, note, by, byName, at, status, decidedAt, decidedNote}]

// ===== PERSISTENCE =====
function save() {
  localStorage.setItem('abg_stock_items', JSON.stringify(stockItems));
  localStorage.setItem('abg_activity', JSON.stringify(activity));
  localStorage.setItem('abg_requests', JSON.stringify(requests));
}
function load() {
  stockItems = JSON.parse(localStorage.getItem('abg_stock_items') || '[]');
  activity   = JSON.parse(localStorage.getItem('abg_activity') || '[]');
  requests   = JSON.parse(localStorage.getItem('abg_requests') || '[]');
}

// ===== HELPERS =====
function uid() { return Date.now() + Math.floor(Math.random()*1000); }
function opts(arr) { return arr.map(v => `<option value="${v}">${v}</option>`).join(''); }
function fmtTime(iso) {
  const d = new Date(iso);
  return d.toLocaleDateString('en-GB',{day:'2-digit',month:'short',year:'numeric'}) + ' · ' + d.toLocaleTimeString('en-GB',{hour:'2-digit',minute:'2-digit'});
}
function findItemByName(name) {
  return stockItems.find(i => i.name.toLowerCase().trim() === name.toLowerCase().trim());
}
function toast(msg, isError) {
  const t = document.getElementById('toast');
  t.innerHTML = `<i class="ti ti-${isError ? 'alert-circle' : 'check'}"></i> ${msg}`;
  t.className = 'toast show' + (isError ? ' error' : '');
  clearTimeout(window._toastTimer);
  window._toastTimer = setTimeout(() => { t.className = 'toast'; }, 2600);
}

// ===== SCREEN HELPER =====
function show(id) {
  document.querySelectorAll('.screen').forEach(s => s.classList.remove('active'));
  document.getElementById(id).classList.add('active');
}

// ===== AUTH =====
function doLogin() {
  const u = document.getElementById('loginUser').value.trim();
  const p = document.getElementById('loginPass').value;
  const err = document.getElementById('loginError');
  if (USERS[u] && USERS[u].pass === p) {
    currentUser = { username: u, ...USERS[u] };
    err.classList.remove('show');
    if (currentUser.role === 'admin') {
      document.getElementById('adminName').textContent = currentUser.displayName;
      show('adminScreen');
      adminTab('dashboard', document.querySelector('#adminScreen .sidebar-btn'));
    } else {
      document.getElementById('managerName').textContent = currentUser.displayName;
      show('managerScreen');
      initManagerForms();
      managerTab('whatsin', document.querySelector('#managerScreen .mtab'));
      checkUnseenDecisions();
    }
  } else {
    err.textContent = 'Invalid username or password. Please try again.';
    err.classList.add('show');
  }
}
function doLogout() {
  currentUser = null;
  document.getElementById('loginUser').value = '';
  document.getElementById('loginPass').value = '';
  document.getElementById('loginError').classList.remove('show');
  show('loginScreen');
}

// ===== MANAGER TABS =====
function managerTab(tab, btn) {
  document.querySelectorAll('.mtab').forEach(b => b.classList.remove('active'));
  document.querySelectorAll('.mpanel').forEach(p => p.classList.remove('active'));
  btn.classList.add('active');
  document.getElementById('panel-' + tab).classList.add('active');
  if (tab === 'whatsin')  renderStockTable();
  if (tab === 'stockin')  refreshInItemSelect();
  if (tab === 'stockout') refreshOutItemSelect();
  if (tab === 'needed')   { renderMyRequests(); markDecisionsSeen(); }
  if (tab === 'activity') renderManagerActivity();
}

// ===== NOTIFICATION FOR DECISIONS (approve/deny) =====
function getUnseenDecisions() {
  if (!currentUser || currentUser.role !== 'manager') return [];
  return requests.filter(r => r.by === currentUser.username && r.seenByManager === false && (r.status === 'approved' || r.status === 'denied'));
}

function updateNeededBadge() {
  const n = getUnseenDecisions().length;
  const badge = document.getElementById('neededBadge');
  if (!badge) return;
  if (n > 0) { badge.style.display = 'inline-block'; badge.textContent = n; }
  else badge.style.display = 'none';
}

function markDecisionsSeen() {
  let changed = false;
  requests.forEach(r => {
    if (r.by === currentUser.username && r.seenByManager === false) { r.seenByManager = true; changed = true; }
  });
  if (changed) save();
  updateNeededBadge();
}

function checkUnseenDecisions() {
  updateNeededBadge();
  const unseen = getUnseenDecisions();
  if (unseen.length === 0) return;

  const approved = unseen.filter(r => r.status === 'approved');
  const denied = unseen.filter(r => r.status === 'denied');

  document.getElementById('modalTitle').textContent = 'Update on Your Requests';
  document.getElementById('modalMeta').textContent = `${unseen.length} request${unseen.length>1?'s':''} decided since you last checked`;
  document.getElementById('modalBody').innerHTML = `
    <div style="display:flex; flex-direction:column; gap:10px;">
      ${approved.map(r => `
        <div style="display:flex; align-items:center; gap:12px; background:rgba(96,165,250,0.08); border:1px solid rgba(96,165,250,0.2); border-radius:9px; padding:12px 14px;">
          <div style="width:34px;height:34px;border-radius:8px;background:rgba(96,165,250,0.15);display:flex;align-items:center;justify-content:center;color:#60A5FA;font-size:16px;flex-shrink:0;"><i class="ti ti-circle-check"></i></div>
          <div>
            <div style="font-size:13px;font-weight:600;color:#1C1F26;">${r.name} — Green light given</div>
            <div style="font-size:12px;color:#6B7280;margin-top:2px;">Go ahead and purchase ${r.qty} ${r.unit}. Mark it as received once it arrives.</div>
          </div>
        </div>`).join('')}
      ${denied.map(r => `
        <div style="display:flex; align-items:center; gap:12px; background:rgba(230,120,120,0.08); border:1px solid rgba(230,120,120,0.2); border-radius:9px; padding:12px 14px;">
          <div style="width:34px;height:34px;border-radius:8px;background:rgba(230,120,120,0.15);display:flex;align-items:center;justify-content:center;color:#E67878;font-size:16px;flex-shrink:0;"><i class="ti ti-circle-x"></i></div>
          <div>
            <div style="font-size:13px;font-weight:600;color:#1C1F26;">${r.name} — Denied</div>
            <div style="font-size:12px;color:#6B7280;margin-top:2px;">${r.decidedNote || 'No reason given.'}</div>
          </div>
        </div>`).join('')}
    </div>`;
  document.getElementById('modalFooter').innerHTML = `
    <button class="btn-primary" onclick="dismissDecisionNotice()"><i class="ti ti-check"></i> Got it</button>`;
  document.getElementById('modalOverlay').classList.add('open');
}

function dismissDecisionNotice() {
  markDecisionsSeen();
  closeModal();
}

// ===== INIT FORMS (dropdowns) =====
function initManagerForms() {
  document.getElementById('inUnit').innerHTML = opts(UNITS);
  document.getElementById('inCategory').innerHTML = opts(CATEGORIES);
  document.getElementById('reqUnit').innerHTML = opts(UNITS);
  document.getElementById('reqUrgency').innerHTML = opts(URGENCY_OPTIONS);
  updateNeededBadge();
}

// ===================================================
//  WHAT'S IN STOCK (live table)
// ===================================================
function renderStockTable() {
  const search = (document.getElementById('stockSearch')?.value || '').toLowerCase();
  const wrap = document.getElementById('stockTableWrap');
  let items = [...stockItems].sort((a,b) => a.name.localeCompare(b.name));
  if (search) items = items.filter(i => i.name.toLowerCase().includes(search));

  if (items.length === 0) {
    wrap.innerHTML = `<div class="empty-state"><i class="ti ti-box-off"></i><p>${stockItems.length === 0 ? 'No items in stock yet. Use "Stock In" to add your first item.' : 'No items match your search.'}</p></div>`;
    return;
  }

  wrap.innerHTML = `
    <table class="stock-table">
      <thead><tr><th>Item</th><th>Category</th><th>Quantity</th><th>Last updated</th></tr></thead>
      <tbody>
        ${items.map(i => {
          const qClass = i.qty <= 0 ? 'qty-out' : i.qty <= LOW_STOCK_THRESHOLD ? 'qty-low' : 'qty-good';
          const lowBadge = i.qty <= LOW_STOCK_THRESHOLD ? `<span class="low-badge">${i.qty<=0?'Out of stock':'Low'}</span>` : '';
          return `<tr>
            <td class="st-name">${i.name}</td>
            <td><span class="cat-tag">${i.category||'Other'}</span></td>
            <td><span class="st-qty ${qClass}">${i.qty} ${i.unit}</span>${lowBadge}</td>
            <td style="color:#6B7280;font-size:12px;">${i.lastUpdated ? fmtTime(i.lastUpdated) : '—'}</td>
          </tr>`;
        }).join('')}
      </tbody>
    </table>`;
}

// ===================================================
//  STOCK IN
// ===================================================
function refreshInItemSelect() {
  const sel = document.getElementById('inItemSelect');
  const sorted = [...stockItems].sort((a,b) => a.name.localeCompare(b.name));
  sel.innerHTML = `<option value="__new__">+ Add new item</option>` +
    sorted.map(i => `<option value="${i.id}">${i.name} (currently ${i.qty} ${i.unit})</option>`).join('');
  onInItemChange();
}
function onInItemChange() {
  const sel = document.getElementById('inItemSelect');
  const newFieldWrap = document.getElementById('inNewNameField');
  if (sel.value === '__new__') {
    newFieldWrap.style.display = '';
    document.getElementById('inNewName').value = '';
  } else {
    newFieldWrap.style.display = 'none';
    const item = stockItems.find(i => i.id == sel.value);
    if (item) {
      document.getElementById('inUnit').value = item.unit;
      document.getElementById('inCategory').value = item.category;
    }
  }
}
function submitStockIn() {
  const sel  = document.getElementById('inItemSelect');
  const errEl = document.getElementById('inError');
  const qty  = parseFloat(document.getElementById('inQty').value);
  const unit = document.getElementById('inUnit').value;
  const category = document.getElementById('inCategory').value;

  if (!qty || qty <= 0) { errEl.textContent = 'Please enter a valid quantity greater than 0.'; return; }

  let itemName;
  if (sel.value === '__new__') {
    itemName = document.getElementById('inNewName').value.trim();
    if (!itemName) { errEl.textContent = 'Please enter the new item name.'; return; }
    if (findItemByName(itemName)) { errEl.textContent = 'This item already exists. Please select it from the dropdown instead.'; return; }
  } else {
    itemName = stockItems.find(i => i.id == sel.value)?.name;
  }
  errEl.textContent = '';

  let item = findItemByName(itemName);
  if (item) {
    item.qty += qty;
    item.lastUpdated = new Date().toISOString();
  } else {
    item = { id: uid(), name: itemName, qty: qty, unit, category, lastUpdated: new Date().toISOString() };
    stockItems.push(item);
  }

  activity.unshift({
    id: uid(), type: 'in', itemName: item.name, qty, unit, note: '',
    by: currentUser.username, byName: currentUser.displayName, at: new Date().toISOString()
  });

  save();
  toast(`${qty} ${unit} of "${item.name}" added to stock.`);

  // reset form
  document.getElementById('inQty').value = '';
  document.getElementById('inNewName').value = '';
  refreshInItemSelect();
  sel.value = item.id;
  onInItemChange();
}

// ===================================================
//  STOCK OUT
// ===================================================
function refreshOutItemSelect() {
  const sel = document.getElementById('outItemSelect');
  const sorted = [...stockItems].sort((a,b) => a.name.localeCompare(b.name));
  if (sorted.length === 0) {
    sel.innerHTML = `<option value="">No items in stock yet</option>`;
    document.getElementById('outAvailHint').textContent = '';
    document.getElementById('outUnit').value = '';
    return;
  }
  sel.innerHTML = sorted.map(i => `<option value="${i.id}">${i.name}</option>`).join('');
  onOutItemChange();
}
function onOutItemChange() {
  const sel = document.getElementById('outItemSelect');
  const item = stockItems.find(i => i.id == sel.value);
  const hint = document.getElementById('outAvailHint');
  if (item) {
    document.getElementById('outUnit').value = item.unit;
    hint.innerHTML = `Available: <strong>${item.qty} ${item.unit}</strong>`;
  } else {
    hint.textContent = '';
  }
}
function submitStockOut() {
  const sel  = document.getElementById('outItemSelect');
  const errEl = document.getElementById('outError');
  const qty  = parseFloat(document.getElementById('outQty').value);
  const note = document.getElementById('outNote').value.trim();
  const item = stockItems.find(i => i.id == sel.value);

  if (!item) { errEl.textContent = 'Please select an item. If none exist yet, add stock first using Stock In.'; return; }
  if (!qty || qty <= 0) { errEl.textContent = 'Please enter a valid quantity greater than 0.'; return; }
  if (qty > item.qty) { errEl.textContent = `You cannot remove more than what's available (${item.qty} ${item.unit} in stock).`; return; }
  errEl.textContent = '';

  item.qty -= qty;
  item.lastUpdated = new Date().toISOString();

  activity.unshift({
    id: uid(), type: 'out', itemName: item.name, qty, unit: item.unit, note,
    by: currentUser.username, byName: currentUser.displayName, at: new Date().toISOString()
  });

  save();
  toast(`${qty} ${item.unit} of "${item.name}" removed from stock.`);

  document.getElementById('outQty').value = '';
  document.getElementById('outNote').value = '';
  refreshOutItemSelect();
  sel.value = item.id;
  onOutItemChange();
}

// ===================================================
//  WHAT'S NEEDED (requests -> admin approval)
// ===================================================
function submitRequest() {
  const name = document.getElementById('reqName').value.trim();
  const qty  = parseFloat(document.getElementById('reqQty').value);
  const unit = document.getElementById('reqUnit').value;
  const urgency = document.getElementById('reqUrgency').value;
  const note = document.getElementById('reqNote').value.trim();
  const errEl = document.getElementById('reqError');

  if (!name) { errEl.textContent = 'Please enter the item needed.'; return; }
  if (!qty || qty <= 0) { errEl.textContent = 'Please enter a valid quantity.'; return; }
  errEl.textContent = '';

  requests.unshift({
    id: uid(), name, qty, unit, urgency, note,
    by: currentUser.username, byName: currentUser.displayName,
    at: new Date().toISOString(), status: 'pending', decidedAt: null, decidedNote: '',
    seenByManager: true
  });
  save();
  toast(`Request for "${name}" sent to admin.`);

  document.getElementById('reqName').value = '';
  document.getElementById('reqQty').value = '';
  document.getElementById('reqNote').value = '';
  renderMyRequests();
}

function renderMyRequests() {
  const mine = requests.filter(r => r.by === currentUser.username);
  const el = document.getElementById('myRequestsList');
  if (mine.length === 0) {
    el.innerHTML = `<div class="empty-state"><i class="ti ti-bulb-off"></i><p>You haven't sent any requests yet.</p></div>`;
    return;
  }
  el.innerHTML = mine.map(r => requestCardHTML(r, false)).join('');
}

function urgencyClass(u) {
  if (u.includes('urgent')) return 'urgency-high';
  if (u.includes('can wait')) return 'urgency-med';
  return 'urgency-low';
}

function requestCardHTML(r, adminView) {
  const statusLabel = { pending: 'Pending', approved: 'Approved — Purchase', denied: 'Denied', received: 'Received' };
  return `
    <div class="request-card">
      <div class="req-info">
        <div class="req-name">${r.name}</div>
        <div class="req-meta">
          ${adminView ? `<i class="ti ti-user" style="font-size:11px;"></i> ${r.byName} &nbsp;·&nbsp; ` : ''}
          ${fmtTime(r.at)}
        </div>
        <span class="req-urgency ${urgencyClass(r.urgency)}">${r.urgency}</span>
        ${r.note ? `<div style="font-size:12px;color:#6B7280;margin-top:6px;">"${r.note}"</div>` : ''}
        ${r.status !== 'pending' ? `<div style="font-size:11px;color:#6B7280;margin-top:6px;">${r.status === 'received' ? 'Received' : 'Decided'} ${fmtTime(r.decidedAt)}${r.decidedNote ? ' — ' + r.decidedNote : ''}</div>` : ''}
      </div>
      <div class="req-qty-box">
        <div class="req-qty">${r.qty}</div>
        <div class="req-unit-lbl">${r.unit}</div>
      </div>
      ${adminView && r.status === 'pending' ? `
        <div class="req-actions">
          <button class="btn-approve" onclick="approveRequest(${r.id})"><i class="ti ti-check"></i> Give Green Light</button>
          <button class="btn-deny" onclick="openDenyModal(${r.id})"><i class="ti ti-x"></i> Deny</button>
        </div>
      ` : !adminView && r.status === 'approved' ? `
        <div class="req-actions">
          <button class="btn-approve" onclick="markRequestReceived(${r.id})"><i class="ti ti-truck-delivery"></i> Mark as Received</button>
        </div>
      ` : `<span class="req-status-badge status-${r.status}">${statusLabel[r.status] || r.status}</span>`}
    </div>`;
}

// ===================================================
//  MANAGER ACTIVITY LOG
// ===================================================
function renderManagerActivity() {
  const mine = activity.filter(a => a.by === currentUser.username);
  const el = document.getElementById('activityList');
  if (mine.length === 0) {
    el.innerHTML = `<div class="empty-state"><i class="ti ti-history-toggle"></i><p>No activity recorded yet.</p></div>`;
    return;
  }
  el.innerHTML = mine.map(activityRowHTML).join('');
}

function activityRowHTML(a) {
  const icon = a.type === 'in' ? 'arrow-bar-to-down' : a.type === 'out' ? 'arrow-bar-to-up' : 'bulb';
  const cls  = a.type === 'in' ? 'in' : a.type === 'out' ? 'out' : 'req';
  const label = a.type === 'in' ? 'Stock In' : a.type === 'out' ? 'Stock Out' : 'Request Approved';
  return `
    <div class="activity-row">
      <div class="act-icon ${cls}"><i class="ti ti-${icon}"></i></div>
      <div class="act-body">
        <div class="act-title">${label} — ${a.itemName}</div>
        ${a.note ? `<div class="act-sub">${a.note}</div>` : ''}
      </div>
      <div class="act-qty ${cls}">${a.type==='in'?'+':a.type==='out'?'−':'+'}${a.qty} ${a.unit}</div>
      <div class="act-time">${fmtTime(a.at)}</div>
    </div>`;
}

// ===================================================
//  ADMIN TABS
// ===================================================
function adminTab(tab, btn) {
  document.querySelectorAll('#adminScreen .sidebar-btn').forEach(b => b.classList.remove('active'));
  document.querySelectorAll('.admin-panel').forEach(p => p.classList.remove('active'));
  btn.classList.add('active');
  const map = { dashboard: 'adminDashboard', stock: 'adminStock', requests: 'adminRequests', activity: 'adminActivity' };
  document.getElementById(map[tab]).classList.add('active');
  if (tab === 'dashboard') renderDashboard();
  if (tab === 'stock')     renderAdminStock();
  if (tab === 'requests')  renderAdminRequests();
  if (tab === 'activity')  renderAdminActivity();
  updatePendingBadge();
}

function updatePendingBadge() {
  const n = requests.filter(r => r.status === 'pending').length;
  const badge = document.getElementById('pendingBadge');
  if (n > 0) { badge.style.display = 'inline-block'; badge.textContent = n; }
  else badge.style.display = 'none';
}

// ===== DASHBOARD =====
function renderDashboard() {
  const totalItems = stockItems.length;
  const totalUnits = stockItems.reduce((s,i) => s + i.qty, 0);
  const lowItems = stockItems.filter(i => i.qty <= LOW_STOCK_THRESHOLD);
  const pendingReqs = requests.filter(r => r.status === 'pending');

  document.getElementById('dashStats').innerHTML = `
    <div class="stat-card">
      <div class="stat-card-label"><i class="ti ti-box"></i> Total Items Tracked</div>
      <div class="stat-card-value">${totalItems}</div>
    </div>
    <div class="stat-card accent-gold">
      <div class="stat-card-label"><i class="ti ti-stack"></i> Total Units in Stock</div>
      <div class="stat-card-value">${totalUnits.toLocaleString()}</div>
    </div>
    <div class="stat-card accent-red">
      <div class="stat-card-label"><i class="ti ti-alert-triangle"></i> Low Stock Alerts</div>
      <div class="stat-card-value">${lowItems.length}</div>
    </div>
    <div class="stat-card accent-gold">
      <div class="stat-card-label"><i class="ti ti-bulb"></i> Pending Requests</div>
      <div class="stat-card-value">${pendingReqs.length}</div>
    </div>`;

  // Pending requests preview
  const reqEl = document.getElementById('dashRequests');
  reqEl.innerHTML = pendingReqs.length === 0
    ? `<div class="empty-state" style="padding:1.5rem;"><i class="ti ti-check" style="font-size:30px;"></i><p>No pending requests.</p></div>`
    : pendingReqs.slice(0,4).map(r => requestCardHTML(r, true)).join('');

  // Low stock preview
  const lowEl = document.getElementById('dashLowStock');
  lowEl.innerHTML = lowItems.length === 0
    ? `<div class="empty-state" style="padding:1.5rem;"><i class="ti ti-check" style="font-size:30px;"></i><p>All stock levels healthy.</p></div>`
    : lowItems.slice(0,6).map(i => `
        <div class="low-stock-row">
          <span>${i.name}</span>
          <span class="st-qty ${i.qty<=0?'qty-out':'qty-low'}">${i.qty} ${i.unit}</span>
        </div>`).join('');

  // Recent activity
  document.getElementById('dashRecentActivity').innerHTML = activity.length === 0
    ? `<div class="empty-state"><i class="ti ti-history-toggle"></i><p>No activity yet.</p></div>`
    : activity.slice(0,8).map(activityRowHTML).join('');
}

// ===== ADMIN STOCK TABLE =====
let adminStockView = 'category';

function setStockView(mode) {
  adminStockView = mode;
  document.getElementById('viewCatBtn').classList.toggle('active', mode === 'category');
  document.getElementById('viewTableBtn').classList.toggle('active', mode === 'table');
  renderAdminStock();
}

function renderAdminStock() {
  if (adminStockView === 'category') renderAdminStockByCategory();
  else renderAdminStockTable();
}

function renderAdminStockByCategory() {
  const search = (document.getElementById('adminStockSearch')?.value || '').toLowerCase();
  const wrap = document.getElementById('adminStockTableWrap');
  let items = [...stockItems];
  if (search) items = items.filter(i => i.name.toLowerCase().includes(search));

  if (items.length === 0) {
    wrap.innerHTML = `<div class="empty-state"><i class="ti ti-box-off"></i><p>${stockItems.length === 0 ? 'No stock data yet.' : 'No items match your search.'}</p></div>`;
    return;
  }

  // Group by category
  const groups = {};
  items.forEach(i => {
    const cat = i.category || 'Other';
    if (!groups[cat]) groups[cat] = [];
    groups[cat].push(i);
  });

  const sortedCats = Object.keys(groups).sort((a,b) => a.localeCompare(b));

  wrap.innerHTML = sortedCats.map(cat => {
    const catItems = groups[cat].sort((a,b) => a.name.localeCompare(b.name));
    const icon = CATEGORY_ICONS[cat] || 'box';
    return `
      <div class="category-group">
        <div class="category-group-header">
          <div class="category-icon-wrap"><i class="ti ti-${icon}"></i></div>
          <span class="category-group-title">${cat}</span>
          <span class="category-group-count">${catItems.length} item${catItems.length > 1 ? 's' : ''}</span>
        </div>
        <div class="category-items-grid">
          ${catItems.map(i => {
            const qClass = i.qty <= 0 ? 'qty-out' : i.qty <= LOW_STOCK_THRESHOLD ? 'qty-low' : 'qty-good';
            return `
              <div class="category-item-card">
                <div>
                  <div class="cic-name">${i.name}</div>
                  <div class="cic-updated">${i.lastUpdated ? 'Updated ' + fmtTime(i.lastUpdated) : ''}</div>
                </div>
                <div class="cic-qty-box">
                  <div class="cic-qty ${qClass}">${i.qty}</div>
                  <div class="cic-unit">${i.unit}</div>
                </div>
              </div>`;
          }).join('')}
        </div>
      </div>`;
  }).join('');
}

function renderAdminStockTable() {
  const search = (document.getElementById('adminStockSearch')?.value || '').toLowerCase();
  const wrap = document.getElementById('adminStockTableWrap');
  let items = [...stockItems].sort((a,b) => a.name.localeCompare(b.name));
  if (search) items = items.filter(i => i.name.toLowerCase().includes(search));

  if (items.length === 0) {
    wrap.innerHTML = `<div class="empty-state"><i class="ti ti-box-off"></i><p>No stock data yet.</p></div>`;
    return;
  }
  wrap.innerHTML = `
    <table class="stock-table">
      <thead><tr><th>Item</th><th>Category</th><th>Quantity</th><th>Last updated</th></tr></thead>
      <tbody>
        ${items.map(i => {
          const qClass = i.qty <= 0 ? 'qty-out' : i.qty <= LOW_STOCK_THRESHOLD ? 'qty-low' : 'qty-good';
          const lowBadge = i.qty <= LOW_STOCK_THRESHOLD ? `<span class="low-badge">${i.qty<=0?'Out of stock':'Low'}</span>` : '';
          return `<tr>
            <td class="st-name">${i.name}</td>
            <td><span class="cat-tag">${i.category||'Other'}</span></td>
            <td><span class="st-qty ${qClass}">${i.qty} ${i.unit}</span>${lowBadge}</td>
            <td style="color:#6B7280;font-size:12px;">${i.lastUpdated ? fmtTime(i.lastUpdated) : '—'}</td>
          </tr>`;
        }).join('')}
      </tbody>
    </table>`;
}

// ===== ADMIN REQUESTS =====
function renderAdminRequests() {
  const filter = document.getElementById('reqFilterStatus')?.value ?? 'pending';
  let list = requests;
  if (filter) list = list.filter(r => r.status === filter);
  const el = document.getElementById('adminRequestList');
  if (list.length === 0) {
    el.innerHTML = `<div class="empty-state"><i class="ti ti-inbox"></i><p>No requests found.</p></div>`;
    return;
  }
  el.innerHTML = list.map(r => requestCardHTML(r, true)).join('');
  updatePendingBadge();
}

function approveRequest(id) {
  const r = requests.find(req => req.id === id);
  if (!r) return;

  // Admin only gives the green light to purchase — stock is NOT updated yet.
  r.status = 'approved';
  r.decidedAt = new Date().toISOString();
  r.decidedNote = `Green light given by ${currentUser.displayName} — awaiting purchase & delivery`;
  r.seenByManager = false;

  save();
  toast(`Green light given — "${r.name}" approved for purchase. Stock will update once received.`);
  renderAdminRequests();
  renderDashboard();
}

function markRequestReceived(id) {
  const r = requests.find(req => req.id === id);
  if (!r) return;

  // Now the items have actually arrived — update stock for real.
  let item = findItemByName(r.name);
  if (item) {
    item.qty += r.qty;
    item.lastUpdated = new Date().toISOString();
  } else {
    item = { id: uid(), name: r.name, qty: r.qty, unit: r.unit, category: 'Other', lastUpdated: new Date().toISOString() };
    stockItems.push(item);
  }

  activity.unshift({
    id: uid(), type: 'in', itemName: item.name, qty: r.qty, unit: r.unit,
    note: `Received — approved request by ${r.byName}`, isApproved: true,
    by: currentUser.username, byName: currentUser.displayName, at: new Date().toISOString()
  });

  r.status = 'received';
  r.decidedAt = new Date().toISOString();
  r.decidedNote = `Marked received by ${currentUser.displayName}`;

  save();
  toast(`${r.qty} ${r.unit} of "${r.name}" received and added to stock.`);
  renderMyRequests();
  if (document.getElementById('panel-whatsin')?.classList.contains('active')) renderStockTable();
}

function openDenyModal(id) {
  const r = requests.find(req => req.id === id);
  if (!r) return;
  document.getElementById('modalTitle').textContent = 'Deny Request';
  document.getElementById('modalMeta').textContent = `${r.name} — requested by ${r.byName}`;
  document.getElementById('modalBody').innerHTML = `
    <div class="field">
      <label>Reason for denial (optional, visible to stock manager)</label>
      <textarea id="denyReasonInput" rows="3" placeholder="e.g. Over budget this month, alternative supplier being sourced..."></textarea>
    </div>`;
  document.getElementById('modalFooter').innerHTML = `
    <button class="btn-ghost" onclick="closeModal()">Cancel</button>
    <button class="btn-deny" onclick="confirmDeny(${r.id})"><i class="ti ti-x"></i> Confirm Deny</button>`;
  document.getElementById('modalOverlay').classList.add('open');
}

function confirmDeny(id) {
  const r = requests.find(req => req.id === id);
  if (!r) return;
  const reasonText = document.getElementById('denyReasonInput')?.value.trim();
  r.status = 'denied';
  r.decidedAt = new Date().toISOString();
  r.decidedNote = `Denied by ${currentUser.displayName}` + (reasonText ? `: ${reasonText}` : '');
  r.seenByManager = false;
  save();
  closeModal();
  toast(`Request for "${r.name}" denied.`, true);
  renderAdminRequests();
  renderDashboard();
}

// ===== ADMIN ACTIVITY =====
function renderAdminActivity() {
  const filterType = document.getElementById('actFilterType')?.value || '';
  let list = activity;
  if (filterType === 'in')  list = list.filter(a => a.type === 'in' && !a.isApproved);
  if (filterType === 'out') list = list.filter(a => a.type === 'out');
  if (filterType === 'approved') list = list.filter(a => a.isApproved);

  const el = document.getElementById('adminActivityList');
  if (list.length === 0) {
    el.innerHTML = `<div class="empty-state"><i class="ti ti-history-toggle"></i><p>No activity found.</p></div>`;
    return;
  }
  el.innerHTML = list.map(a => `
    <div class="activity-row">
      <div class="act-icon ${a.type}"><i class="ti ti-${a.type==='in'?'arrow-bar-to-down':'arrow-bar-to-up'}"></i></div>
      <div class="act-body">
        <div class="act-title">${a.itemName} <span style="color:#6B7280;font-weight:400;">by ${a.byName}</span></div>
        ${a.note ? `<div class="act-sub">${a.note}</div>` : ''}
      </div>
      <div class="act-qty ${a.type}">${a.type==='in'?'+':'−'}${a.qty} ${a.unit}</div>
      <div class="act-time">${fmtTime(a.at)}</div>
    </div>`).join('');
}

// ===== MODAL =====
function closeModal() {
  document.getElementById('modalOverlay').classList.remove('open');
}

// ===== KEYBOARD =====
document.addEventListener('keydown', e => {
  if (e.key === 'Escape') closeModal();
  if (e.key === 'Enter' && document.getElementById('loginScreen').classList.contains('active')) doLogin();
});

// ===== BOOT =====
load();
