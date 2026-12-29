const dashboardApi = async (url, options = {}) => {
  const response = await fetch(url, { credentials: 'same-origin', headers: { 'Content-Type': 'application/json', ...(options.headers || {}) }, ...options });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data.message || 'Request failed.');
  return data;
};
const escapeHtml = (value) => String(value ?? '').replace(/[&<>"']/g, (char) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[char]));
const money = (value) => new Intl.NumberFormat('en-US', { style: 'currency', currency: 'VND', maximumFractionDigits: 0 }).format(Number(value || 0));
const date = (value) => value ? new Intl.DateTimeFormat('en-US', { dateStyle: 'medium' }).format(new Date(value)) : '—';
const titleCase = (value) => String(value || '').replaceAll('_', ' ').replace(/\b\w/g, (letter) => letter.toUpperCase());
const statusClass = (value) => ['completed','verified','passed','delivered','active','confirmed'].includes(value) ? 'good' : ['rejected','failed','cancelled','flagged','disputed','lost'].includes(value) ? 'bad' : 'pending';
const toast = (message, kind = 'success') => { const node = document.querySelector('#toast'); node.textContent = message; node.className = `toast visible ${kind}`; clearTimeout(window.__toastTimer); window.__toastTimer = setTimeout(() => node.className = 'toast', 3500); };

const state = { role: null, user: null, data: null, view: 'overview' };
const navItems = {
  buyer: [['overview','⌂','Overview'],['orders','▤','My orders'],['notifications','♧','Notifications'],['account','◎','Account']],
  seller: [['overview','⌂','Overview'],['orders','▤','Orders'],['products','◇','Products'],['notifications','♧','Notifications'],['account','◎','Store profile']],
  admin: [['overview','⌂','Platform overview'],['verifications','◈','Verification queue'],['disputes','⚑','Disputes'],['users','◎','Users'],['orders','▤','All orders']]
};
function renderNav() {
  document.querySelector('#sideNav').innerHTML = (navItems[state.role] || []).map(([key, icon, label]) => `<a href="#${key}" data-view="${key}" class="${state.view === key ? 'active' : ''}"><span class="nav-icon">${icon}</span>${label}</a>`).join('');
}
function statCard(label, value, foot, icon, accent = '') { return `<article class="stat-card ${accent}"><div class="stat-top">${label}<span class="stat-icon">${icon}</span></div><div class="stat-value">${value}</div><div class="stat-foot">${foot}</div></article>`; }
function table(headers, rows, empty = 'No records found yet.') { return `<div class="table-scroll"><table><thead><tr>${headers.map(h => `<th>${h}</th>`).join('')}</tr></thead><tbody>${rows || `<tr><td colspan="${headers.length}"><div class="empty-state compact">${empty}</div></td></tr>`}</tbody></table></div>`; }
function badge(value) { return `<span class="status-badge ${statusClass(value)}">${escapeHtml(titleCase(value))}</span>`; }
function panel(title, subtitle, content, action = '') { return `<section class="panel"><div class="panel-head"><div><h2>${title}</h2><div class="panel-sub">${subtitle}</div></div>${action}</div>${content}</section>`; }
function notificationList(items = []) { return items.length ? `<div class="notification-list">${items.map(n => `<article class="notification-row"><span class="notification-dot ${n.is_read ? 'read' : ''}"></span><div><strong>${escapeHtml(n.title)}</strong><p>${escapeHtml(n.message)}</p><small>${date(n.created_at)}</small></div></article>`).join('')}</div>` : '<div class="empty-state compact">You are all caught up. New notifications will appear here.</div>'; }

function buyerView(data) {
  const s = data.stats;
  const rows = data.orders.map(o => `<tr><td><strong>${escapeHtml(o.order_code)}</strong><small>${date(o.created_at)}</small></td><td>${escapeHtml(o.seller_name)}</td><td>${money(o.total_amount)}</td><td>${badge(o.payment_status || o.order_status)}</td><td>${badge(o.order_status)}</td><td>${o.order_status === 'delivered' ? `<button class="table-action" data-action="confirm-delivery" data-id="${o.id}">Confirm received</button>` : '—'}</td></tr>`).join('');
  return `<section class="stat-grid">${statCard('Total orders', s.total_orders, 'All purchases on your account', '▤')}${statCard('Active orders', s.active_orders, 'Orders still in progress', '◷')}${statCard('Completed orders', s.completed_orders, 'Successfully completed', '✓')}${statCard('Completed spend', money(s.completed_spend), 'Delivered and completed orders', '↗', 'sand-card')}</section>
  <div class="content-grid dashboard-content-grid">${panel('Recent orders','Track payment checks and delivery progress',table(['Order','Seller','Total','Payment','Order status','Action'],rows,'Your purchases will appear here when you place an order.'),'<a class="text-link" href="#orders" data-view="orders">View all ↗</a>')}${panel('Latest notifications','Updates related to your purchases',notificationList(data.notifications))}</div>
  <div class="section-heading"><div><h2>Purchase journey</h2><p>Each order moves through clear, traceable stages.</p></div></div><div class="journey-grid"><div class="journey-card"><span>01</span><strong>Payment submitted</strong><small>Provide payment details and supporting evidence.</small></div><div class="journey-card"><span>02</span><strong>Verification</strong><small>Automated checks and manual review when needed.</small></div><div class="journey-card"><span>03</span><strong>Delivery</strong><small>Follow shipment updates until your order arrives.</small></div></div>`;
}
function sellerView(data) {
  const s = data.stats;
  const orderRows = data.orders.map(o => `<tr><td><strong>${escapeHtml(o.order_code)}</strong><small>${date(o.created_at)}</small></td><td>${escapeHtml(o.buyer_name)}</td><td>${escapeHtml(o.items || '—')}</td><td>${money(o.total_amount)}</td><td>${badge(o.payment_status || 'pending')}</td><td>${badge(o.order_status)}</td><td>${o.order_status === 'confirmed' ? `<button class="table-action" data-action="order-processing" data-id="${o.id}">Start processing</button>` : o.order_status === 'processing' ? `<button class="table-action" data-action="order-shipped" data-id="${o.id}">Mark shipped</button>` : '—'}</td></tr>`).join('');
  const productRows = data.products.map(p => `<tr><td><strong>${escapeHtml(p.name)}</strong><small>Added ${date(p.created_at)}</small></td><td>${money(p.price)}</td><td>${p.stock_quantity}</td><td>${badge(p.status)}</td><td><button class="table-action" data-action="toggle-stock" data-id="${p.id}" data-stock="${p.stock_quantity}">${p.stock_quantity > 0 ? 'Set out of stock' : 'Restock'}</button></td></tr>`).join('');
  return `<section class="stat-grid">${statCard('Products', s.total_products, `${s.active_products} currently active`, '◇')}${statCard('Total orders', s.total_orders, 'Orders received by your store', '▤')}${statCard('Open orders', s.open_orders, 'Require attention or processing', '◷')}${statCard('Verified revenue', money(s.verified_revenue), 'Payments marked verified', '↗', 'sand-card')}</section>
  <div class="content-grid dashboard-content-grid">${panel('Incoming orders','Orders placed with your store',table(['Order','Buyer','Items','Total','Payment','Order status','Next step'],orderRows,'New orders will appear here.'),'<a class="text-link" href="#orders" data-view="orders">All orders ↗</a>')}${panel('Add a product','Publish an item to your catalogue',`<form id="productForm" class="inline-form"><label>Product name<input name="name" required minlength="2" maxlength="255" placeholder="e.g. Wireless headphones"></label><label>Price (VND)<input name="price" type="number" min="0" step="1" required placeholder="590000"></label><label>Stock quantity<input name="stockQuantity" type="number" min="0" step="1" value="10" required></label><label>Description<textarea name="description" rows="2" placeholder="Product details"></textarea></label><button class="primary-button" type="submit">Create product <span>↗</span></button></form>`)}</div>
  ${panel('Product catalogue','Manage availability and stock',table(['Product','Price','Stock','Status','Action'],productRows,'Your catalogue is empty. Add your first product above.'))}`;
}
function adminView(data) {
  const s = data.stats;
  const queueRows = data.verificationQueue.map(t => `<tr><td><strong>${escapeHtml(t.transaction_reference)}</strong><small>${escapeHtml(t.order_code)}</small></td><td>${escapeHtml(t.buyer_name)}</td><td>${escapeHtml(t.seller_name)}</td><td>${money(t.amount)}</td><td>${badge(t.payment_status)}</td><td><div class="action-group"><button class="table-action approve" data-action="verify" data-id="${t.transaction_id}" data-decision="verified">Approve</button><button class="table-action reject" data-action="verify" data-id="${t.transaction_id}" data-decision="rejected">Reject</button></div></td></tr>`).join('');
  const disputeRows = data.disputes.map(d => `<tr><td><strong>${escapeHtml(d.order_code)}</strong><small>${date(d.created_at)}</small></td><td>${escapeHtml(d.opened_by)}</td><td>${escapeHtml(titleCase(d.reason))}</td><td>${badge(d.dispute_status)}</td></tr>`).join('');
  const userRows = data.users.map(u => `<tr><td><strong>${escapeHtml(u.full_name)}</strong><small>${escapeHtml(u.email)}</small></td><td>${badge(u.role)}</td><td>${badge(u.is_active ? 'active' : 'inactive')}</td><td>${date(u.created_at)}</td></tr>`).join('');
  const orderRows = data.recentOrders.map(o => `<tr><td><strong>${escapeHtml(o.order_code)}</strong><small>${date(o.created_at)}</small></td><td>${escapeHtml(o.buyer_name)}</td><td>${escapeHtml(o.seller_name)}</td><td>${money(o.total_amount)}</td><td>${badge(o.order_status)}</td></tr>`).join('');
  return `<section class="stat-grid">${statCard('Registered users', s.total_users, 'Buyer, seller and admin accounts', '◎')}${statCard('Pending reviews', s.pending_verifications, 'Transactions awaiting admin review', '◈')}${statCard('Open disputes', s.open_disputes, 'Cases requiring attention', '⚑')}${statCard('Verified volume', money(s.verified_volume), 'Transactions marked verified', '↗', 'sand-card')}</section>
  <div class="content-grid dashboard-content-grid">${panel('Verification queue','Review payment submissions requiring attention',table(['Transaction','Buyer','Seller','Amount','Status','Decision'],queueRows,'No transactions are waiting for manual review.'),'<a class="text-link" href="#verifications" data-view="verifications">Open queue ↗</a>')}${panel('Open disputes','Cases requiring administrative attention',table(['Order','Opened by','Reason','Status'],disputeRows,'No open disputes.'),'<a class="text-link" href="#disputes" data-view="disputes">View disputes ↗</a>')}</div>
  <div class="content-grid dashboard-content-grid">${panel('Recent users','Latest accounts registered on TrustLedger',table(['User','Role','Status','Joined'],userRows,'No users found.'))}${panel('Recent orders','Platform-wide order activity',table(['Order','Buyer','Seller','Total','Status'],orderRows,'No orders found.'))}</div>`;
}
function renderSection(view) {
  const d = state.data;
  if (view === 'overview') return state.role === 'buyer' ? buyerView(d) : state.role === 'seller' ? sellerView(d) : adminView(d);
  if (view === 'orders') {
    const list = state.role === 'admin' ? d.recentOrders : d.orders;
    const rows = list.map(o => `<tr><td><strong>${escapeHtml(o.order_code)}</strong><small>${date(o.created_at)}</small></td><td>${escapeHtml(o.buyer_name || o.seller_name || '')}</td><td>${money(o.total_amount)}</td><td>${badge(o.payment_status || '—')}</td><td>${badge(o.order_status)}</td></tr>`).join('');
    return panel(state.role === 'buyer' ? 'My orders' : state.role === 'seller' ? 'Store orders' : 'All orders','Order records loaded from PostgreSQL',table(['Order','Other party','Total','Payment','Order status'],rows,'No orders available.'));
  }
  if (view === 'products' && state.role === 'seller') return sellerView(d).split('</section>')[0] + panel('Product catalogue','Current products',table(['Product','Price','Stock','Status'],d.products.map(p=>`<tr><td>${escapeHtml(p.name)}</td><td>${money(p.price)}</td><td>${p.stock_quantity}</td><td>${badge(p.status)}</td></tr>`).join('')));
  if (view === 'notifications' && state.role !== 'admin') return panel('Notifications','Recent account updates',notificationList(d.notifications));
  if (view === 'verifications' && state.role === 'admin') return panel('Verification queue','Manual review actions are recorded in the audit log',table(['Transaction','Buyer','Seller','Amount','Status','Decision'],d.verificationQueue.map(t=>`<tr><td>${escapeHtml(t.transaction_reference)}<small>${escapeHtml(t.order_code)}</small></td><td>${escapeHtml(t.buyer_name)}</td><td>${escapeHtml(t.seller_name)}</td><td>${money(t.amount)}</td><td>${badge(t.payment_status)}</td><td><div class="action-group"><button class="table-action approve" data-action="verify" data-id="${t.transaction_id}" data-decision="verified">Approve</button><button class="table-action reject" data-action="verify" data-id="${t.transaction_id}" data-decision="rejected">Reject</button></div></td></tr>`).join('')));
  if (view === 'disputes' && state.role === 'admin') return panel('Dispute management','Open and in-review cases',table(['Order','Opened by','Reason','Status'],d.disputes.map(x=>`<tr><td>${escapeHtml(x.order_code)}</td><td>${escapeHtml(x.opened_by)}</td><td>${escapeHtml(x.reason)}</td><td>${badge(x.dispute_status)}</td></tr>`).join('')));
  if (view === 'users' && state.role === 'admin') return panel('User directory','Accounts registered on the platform',table(['User','Role','Status','Joined'],d.users.map(u=>`<tr><td>${escapeHtml(u.full_name)}<small>${escapeHtml(u.email)}</small></td><td>${badge(u.role)}</td><td>${badge(u.is_active?'active':'inactive')}</td><td>${date(u.created_at)}</td></tr>`).join('')));
  if (view === 'account') return panel('Account details','Your authenticated TrustLedger identity',`<div class="account-grid"><div><small>Full name</small><strong>${escapeHtml(state.user.fullName)}</strong></div><div><small>Email address</small><strong>${escapeHtml(state.user.email)}</strong></div><div><small>Role</small><strong>${titleCase(state.role)}</strong></div><div><small>Access</small><strong>Role-based session</strong></div></div>`);
  return panel('Workspace','Select an available workspace section','<div class="empty-state compact">This section is not available for your account role.</div>');
}
async function loadDashboard() {
  try {
    const { user, role, data } = await dashboardApi('/api/dashboard/overview');
    state.user = user; state.role = role; state.data = data;
    document.title = `${titleCase(role)} Dashboard | TrustLedger`;
    document.querySelector('#dashboardTitle').textContent = role === 'admin' ? 'Platform at a glance.' : role === 'seller' ? `Welcome back, ${user.fullName.split(' ')[0]}.` : `Welcome back, ${user.fullName.split(' ')[0]}.`;
    document.querySelector('#dashboardDescription').textContent = role === 'buyer' ? 'Follow your orders, payment checks and deliveries in one place.' : role === 'seller' ? 'Manage your catalogue, incoming orders and verified sales.' : 'Monitor platform activity, verification decisions and account operations.';
    document.querySelector('#topRole').textContent = titleCase(role);
    document.querySelector('#userLabel').textContent = user.fullName;
    document.querySelector('#avatar').textContent = user.fullName.trim().charAt(0).toUpperCase();
    document.querySelector('#todayLabel').textContent = new Intl.DateTimeFormat('en-US', { dateStyle: 'full' }).format(new Date());
    renderNav();
    document.querySelector('#dashboardContent').innerHTML = renderSection(state.view);
  } catch (error) {
    if (/Authentication required|Session is invalid|expired/i.test(error.message)) window.location.href = '/';
    else document.querySelector('#dashboardContent').innerHTML = `<div class="empty-state">Unable to load workspace: ${escapeHtml(error.message)}. Check your database connection and try again.</div>`;
  }
}

async function refresh() { const { data } = await dashboardApi('/api/dashboard/overview'); state.data = data; document.querySelector('#dashboardContent').innerHTML = renderSection(state.view); }
document.addEventListener('click', async (event) => {
  const nav = event.target.closest('[data-view]');
  if (nav) { event.preventDefault(); state.view = nav.dataset.view; renderNav(); document.querySelector('#dashboardContent').innerHTML = renderSection(state.view); document.querySelector('#sidebar').classList.remove('open'); return; }
  const action = event.target.closest('[data-action]');
  if (!action) return;
  action.disabled = true;
  try {
    if (action.dataset.action === 'verify') {
      const decision = action.dataset.decision;
      const reason = decision === 'rejected' ? (window.prompt('Enter a reason for rejecting this payment evidence:') || '') : 'Payment evidence reviewed and approved by an administrator.';
      if (decision === 'rejected' && !reason.trim()) { action.disabled = false; return; }
      await dashboardApi(`/api/dashboard/transactions/${action.dataset.id}/review`, { method: 'POST', body: JSON.stringify({ decision, reason }) });
      toast(`Transaction ${decision}.`);
    } else if (action.dataset.action === 'confirm-delivery') {
      await dashboardApi(`/api/dashboard/orders/${action.dataset.id}/confirm-delivery`, { method: 'POST', body: '{}' }); toast('Order marked as completed.');
    } else if (action.dataset.action === 'order-processing' || action.dataset.action === 'order-shipped') {
      const status = action.dataset.action === 'order-processing' ? 'processing' : 'shipped';
      await dashboardApi(`/api/dashboard/orders/${action.dataset.id}/status`, { method: 'PATCH', body: JSON.stringify({ status }) }); toast(`Order marked ${status}.`);
    } else if (action.dataset.action === 'toggle-stock') {
      const stockQuantity = Number(action.dataset.stock) > 0 ? 0 : 10;
      await dashboardApi(`/api/dashboard/products/${action.dataset.id}`, { method: 'PATCH', body: JSON.stringify({ stockQuantity, status: stockQuantity ? 'active' : 'out_of_stock' }) }); toast('Product stock updated.');
    }
    await refresh();
  } catch (error) { toast(error.message, 'error'); action.disabled = false; }
});
document.addEventListener('submit', async (event) => {
  if (event.target.id !== 'productForm') return;
  event.preventDefault(); const form = new FormData(event.target); const button = event.target.querySelector('button[type=submit]'); button.disabled = true;
  try { await dashboardApi('/api/dashboard/products', { method: 'POST', body: JSON.stringify({ name: form.get('name'), price: form.get('price'), stockQuantity: form.get('stockQuantity'), description: form.get('description') }) }); toast('Product created successfully.'); await refresh(); }
  catch (error) { toast(error.message, 'error'); button.disabled = false; }
});
document.querySelector('#mobileMenu')?.addEventListener('click', () => document.querySelector('#sidebar').classList.toggle('open'));
loadDashboard();

const logoutButton = document.querySelector('#logoutButton');
logoutButton?.addEventListener('click', async () => { logoutButton.disabled = true; try { await dashboardApi('/api/auth/logout', { method: 'POST', body: '{}' }); } finally { window.location.href = '/'; } });
