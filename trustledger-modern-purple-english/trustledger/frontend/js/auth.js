const api = async (url, options = {}) => {
  const response = await fetch(url, {
    credentials: 'same-origin',
    headers: { 'Content-Type': 'application/json', ...(options.headers || {}) },
    ...options
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data.message || 'Something went wrong. Please try again.');
  return data;
};

function showNotice(message, type = 'info') {
  const notice = document.querySelector('#notice');
  if (!notice) return;
  notice.textContent = message;
  notice.className = `notice visible ${type}`;
}

function redirectForRole(role) {
  // All roles share the same protected shell; its content is personalized after /me.
  return '/dashboard.html';
}

const loginForm = document.querySelector('#loginForm');
if (loginForm) {
  api('/api/auth/me').then(({ user }) => { window.location.href = redirectForRole(user.role); }).catch(() => {});
  loginForm.addEventListener('submit', async (event) => {
    event.preventDefault();
    const form = new FormData(loginForm);
    const button = loginForm.querySelector('button[type="submit"]');
    button.disabled = true;
    try {
      const result = await api('/api/auth/login', { method: 'POST', body: JSON.stringify({ email: form.get('email'), password: form.get('password') }) });
      showNotice('Signed in successfully. Opening your workspace…', 'success');
      window.location.href = redirectForRole(result.user.role);
    } catch (error) { showNotice(error.message, 'error'); button.disabled = false; }
  });
}

const registerForm = document.querySelector('#registerForm');
if (registerForm) {
  const role = document.querySelector('#role');
  const shopWrap = document.querySelector('#shopNameWrap');
  const shopInput = shopWrap.querySelector('input');
  role.addEventListener('change', () => {
    const seller = role.value === 'seller';
    shopWrap.hidden = !seller;
    shopInput.required = seller;
  });
  registerForm.addEventListener('submit', async (event) => {
    event.preventDefault();
    const form = new FormData(registerForm);
    const button = registerForm.querySelector('button[type="submit"]');
    button.disabled = true;
    try {
      const result = await api('/api/auth/register', { method: 'POST', body: JSON.stringify({ fullName: form.get('fullName'), email: form.get('email'), password: form.get('password'), role: form.get('role'), shopName: form.get('shopName') }) });
      showNotice('Your account is ready. Opening your workspace…', 'success');
      window.location.href = redirectForRole(result.user.role);
    } catch (error) { showNotice(error.message, 'error'); button.disabled = false; }
  });
}

const forgotForm = document.querySelector('#forgotForm');
if (forgotForm) {
  forgotForm.addEventListener('submit', async (event) => {
    event.preventDefault();
    const form = new FormData(forgotForm);
    try {
      const result = await api('/api/auth/forgot-password', { method: 'POST', body: JSON.stringify({ email: form.get('email') }) });
      showNotice(result.message, 'success');
    } catch (error) { showNotice(error.message, 'error'); }
  });
}

const resetForm = document.querySelector('#resetForm');
if (resetForm) {
  resetForm.addEventListener('submit', async (event) => {
    event.preventDefault();
    const form = new FormData(resetForm);
    if (form.get('newPassword') !== form.get('confirmPassword')) return showNotice('Passwords do not match.', 'error');
    const token = new URLSearchParams(window.location.search).get('token');
    try {
      const result = await api('/api/auth/reset-password', { method: 'POST', body: JSON.stringify({ token, newPassword: form.get('newPassword') }) });
      showNotice(result.message, 'success');
      setTimeout(() => { window.location.href = '/'; }, 1400);
    } catch (error) { showNotice(error.message, 'error'); }
  });
}

const logoutButton = document.querySelector('#logoutButton');
if (logoutButton) {
  logoutButton.addEventListener('click', async () => {
    logoutButton.disabled = true;
    try { await api('/api/auth/logout', { method: 'POST', body: '{}' }); }
    finally { window.location.href = '/'; }
  });
}

const dashboardTitle = document.querySelector('#dashboardTitle');
if (dashboardTitle) {
  const roleContent = {
    buyer: {
      title: 'Your buying space.', description: 'Keep your purchases, payment checks and deliveries in one clear view.',
      primary: 'Purchase overview', sub: 'Your order and transaction activity will be organized here.', empty: 'Your purchases will appear here', emptyDesc: 'When you place an order, you can follow its payment verification and delivery progress from this space.',
      links: [['▣','My orders','Review order status and purchase history.'],['◈','Payment verification','Follow submitted payment evidence.'],['⌖','Delivery tracking','Keep an eye on shipment updates.']], note: 'Shop with greater confidence.', noteText: 'TrustLedger keeps the important steps of your online purchases visible and organized.'
    },
    seller: {
      title: 'Your selling space.', description: 'Manage your store activity and keep orders and payment checks in view.',
      primary: 'Store overview', sub: 'Your products, incoming orders and verification tasks will appear here.', empty: 'Your store activity will appear here', emptyDesc: 'As customers place orders, you will be able to review order details and follow payment verification.',
      links: [['▣','Products','Manage your product catalogue.'],['◷','Orders','Review and process incoming orders.'],['◈','Verification','Review payment evidence and transaction status.']], note: 'Build trust with every order.', noteText: 'Keep transaction information clear and maintain a consistent record of your store activity.'
    },
    admin: {
      title: 'Platform overview.', description: 'Monitor platform activity and access the tools available to administrators.',
      primary: 'Platform monitoring', sub: 'Review system activity and important operational areas.', empty: 'Your monitoring workspace is ready', emptyDesc: 'Platform reports, flagged transactions and dispute queues will be connected in the next development phase.',
      links: [['◎','User management','Review account access and user status.'],['◈','Transaction review','Inspect verification cases and flagged activity.'],['⚑','Disputes','Review and manage reported issues.']], note: 'Responsible oversight.', noteText: 'Administrative actions should be traceable and limited to authorized roles.'
    }
  };
  api('/api/auth/me').then(({ user }) => {
    const content = roleContent[user.role] || roleContent.buyer;
    document.title = `${user.role[0].toUpperCase()}${user.role.slice(1)} Workspace | TrustLedger`;
    dashboardTitle.textContent = content.title;
    document.querySelector('#dashboardDescription').textContent = content.description;
    document.querySelector('#topRole').textContent = `${user.role[0].toUpperCase()}${user.role.slice(1)} overview`;
    document.querySelector('#userLabel').textContent = user.fullName;
    document.querySelector('#avatar').textContent = user.fullName.trim().slice(0, 1).toUpperCase();
    document.querySelector('#workspaceRole').textContent = user.role[0].toUpperCase() + user.role.slice(1);
    document.querySelector('#primaryPanelTitle').textContent = content.primary;
    document.querySelector('#primaryPanelSub').textContent = content.sub;
    document.querySelector('#emptyTitle').textContent = content.empty;
    document.querySelector('#emptyDescription').textContent = content.emptyDesc;
    document.querySelector('#noteTitle').textContent = content.note;
    document.querySelector('#noteText').textContent = content.noteText;
    document.querySelector('#quickList').innerHTML = content.links.map(([icon, title, description]) => `<div class="quick-item"><span class="nav-icon">${icon}</span><div><strong>${title}</strong><span>${description}</span></div></div>`).join('');
    document.querySelector('#todayLabel').textContent = new Intl.DateTimeFormat('en', { dateStyle: 'medium' }).format(new Date());
  }).catch(() => { window.location.href = '/'; });
}
