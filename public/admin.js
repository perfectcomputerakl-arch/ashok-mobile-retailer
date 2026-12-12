'use strict';
(() => {
  const $ = (id) => document.getElementById(id);
  let token = localStorage.getItem('ashok_admin_token') || '';
  let currentUser = null;

  async function request(path, options = {}) {
    const headers = { ...(options.headers || {}) };
    if (token) headers.Authorization = `Bearer ${token}`;
    if (options.body && typeof options.body === 'string' && !headers['Content-Type']) headers['Content-Type'] = 'application/json';
    const response = await fetch(`/api${path}`, { ...options, headers });
    const raw = await response.text();
    let data = {};
    try { data = raw ? JSON.parse(raw) : {}; } catch { throw new Error(`Server returned an unreadable response (${response.status}).`); }
    if (!response.ok) throw new Error(data.error || `Request failed (${response.status})`);
    return data;
  }

  function message(id, text, good = false) {
    const el = $(id); el.textContent = text; el.className = good ? 'small success' : 'small error';
  }

  function escapeHtml(value) {
    return String(value ?? '').replace(/[&<>"']/g, ch => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[ch]));
  }

  function showDashboard(user) {
    currentUser = user;
    $('loginPanel').hidden = true;
    $('dashboard').hidden = false;
    $('adminIdentity').textContent = user.email;
    $('watermark').hidden = false;
    $('watermark').textContent = `ASHOK MOBILE • ADMIN • ${user.email} • ${user.id}`;
    loadRetailers(); loadOrders(); loadOffers();
  }

  function logout() {
    token = ''; currentUser = null;
    localStorage.removeItem('ashok_admin_token');
    $('dashboard').hidden = true; $('loginPanel').hidden = false;
    $('adminIdentity').textContent = ''; $('watermark').hidden = true;
  }

  $('loginForm').addEventListener('submit', async (event) => {
    event.preventDefault(); message('loginMessage', 'Signing in…', true);
    try {
      const data = await request('/auth/login', { method: 'POST', body: JSON.stringify({ email: $('email').value.trim(), password: $('password').value }) });
      if (data.user?.role !== 'admin') { token = ''; message('loginMessage', 'This account is not an administrator.'); return; }
      token = data.token; localStorage.setItem('ashok_admin_token', token);
      showDashboard(data.user);
    } catch (error) { message('loginMessage', error.message); }
  });

  $('logoutBtn').addEventListener('click', logout);

  document.querySelectorAll('[data-tab]').forEach(button => button.addEventListener('click', () => {
    document.querySelectorAll('.tabs [data-tab]').forEach(b => b.classList.toggle('active', b === button));
    document.querySelectorAll('.tab').forEach(tab => tab.classList.toggle('active', tab.id === button.dataset.tab));
    if (button.dataset.tab === 'offersTab') loadOffers();
    if (button.dataset.tab === 'ordersTab') loadOrders();
  }));

  async function loadRetailers() {
    $('retailerRows').innerHTML = '<tr><td colspan="5">Loading…</td></tr>';
    try {
      const data = await request('/admin/retailers');
      const rows = data.results || [];
      $('retailerRows').innerHTML = rows.length ? rows.map(r => `<tr>
        <td>${escapeHtml(r.name)}</td><td>${escapeHtml(r.email)}</td>
        <td><span class="badge ${r.active ? '' : 'off'}">${r.active ? 'Active' : 'Inactive'}</span>
          <div class="small">Device: ${r.device_id ? escapeHtml(r.device_id) : 'none'}</div></td>
        <td>${r.created_at ? new Date(r.created_at + (r.created_at.endsWith('Z') ? '' : 'Z')).toLocaleString() : '—'}</td>
        <td>
          <button data-status-id="${escapeHtml(r.id)}" data-active="${r.active ? '0' : '1'}">${r.active ? 'Deactivate' : 'Activate'}</button>
          <button data-reset-id="${escapeHtml(r.id)}" data-name="${escapeHtml(r.name)}" style="margin-top:6px">Reset device</button>
        </td>
      </tr>`).join('') : '<tr><td colspan="5">No retailer accounts yet.</td></tr>';

      $('retailerRows').querySelectorAll('[data-status-id]').forEach(button => button.addEventListener('click', async () => {
        if (!confirm(`Are you sure you want to ${button.textContent.toLowerCase()} this retailer?`)) return;
        try {
          await request('/admin/retailers/status', { method: 'POST', body: JSON.stringify({ id: button.dataset.statusId, active: button.dataset.active === '1' }) });
          loadRetailers();
        } catch (error) { alert(error.message); }
      }));

      $('retailerRows').querySelectorAll('[data-reset-id]').forEach(button => button.addEventListener('click', async () => {
        if (!confirm(`${button.dataset.name} ka device reset karna hai? Wo naye phone par login kar sakega.`)) return;
        try {
          await request('/admin/retailers/reset-device', { method: 'POST', body: JSON.stringify({ id: button.dataset.resetId }) });
          alert('Device reset ho gaya. Retailer ab naye phone par login kar sakta hai.');
          loadRetailers();
        } catch (error) { alert(error.message); }
      }));
    } catch (error) {
      $('retailerRows').innerHTML = `<tr><td colspan="5" class="error">${escapeHtml(error.message)}</td></tr>`;
    }
  }

  $('refreshRetailers').addEventListener('click', loadRetailers);

  $('retailerForm').addEventListener('submit', async (event) => {
    event.preventDefault(); message('retailerMessage', 'Creating account…', true);
    try {
      await request('/admin/retailers', { method: 'POST', body: JSON.stringify({ name: $('retailerName').value.trim(), email: $('retailerEmail').value.trim(), password: $('retailerPassword').value }) });
      $('retailerForm').reset(); message('retailerMessage', 'Retailer account created successfully.', true); loadRetailers();
    } catch (error) { message('retailerMessage', error.message); }
  });

  async function loadOrders() {
    $('orderRows').innerHTML = '<tr><td colspan="6">Loading…</td></tr>';
    try {
      const data = await request('/orders');
      const rows = data.results || [];
      const statuses = ['pending', 'confirmed', 'dispatched', 'completed', 'cancelled'];
      $('orderRows').innerHTML = rows.length ? rows.map(o => `<tr>
        <td>${escapeHtml(o.id).slice(0, 8)}</td>
        <td>${escapeHtml(o.retailer_id).slice(0, 8)}</td>
        <td>₹${Number(o.total || 0).toFixed(2)}</td>
        <td>${escapeHtml(o.status)}</td>
        <td>${o.created_at ? new Date(o.created_at + 'Z').toLocaleString() : '—'}</td>
        <td><select data-order-id="${escapeHtml(o.id)}">
          ${statuses.map(s => `<option value="${s}" ${s === o.status ? 'selected' : ''}>${s}</option>`).join('')}
        </select></td>
      </tr>`).join('') : '<tr><td colspan="6">No orders yet.</td></tr>';

      $('orderRows').querySelectorAll('select[data-order-id]').forEach(sel => sel.addEventListener('change', async () => {
        try {
          await request('/admin/orders/status', { method: 'POST', body: JSON.stringify({ id: sel.dataset.orderId, status: sel.value }) });
          loadOrders();
        } catch (error) { alert(error.message); loadOrders(); }
      }));
    } catch (error) {
      $('orderRows').innerHTML = `<tr><td colspan="6" class="error">${escapeHtml(error.message)}</td></tr>`;
    }
  }

  $('refreshOrders').addEventListener('click', loadOrders);

  async function loadOffers() {
    $('offerList').textContent = 'Loading…';
    try {
      const data = await request('/offers');
      const rows = data.results || [];
      $('offerList').innerHTML = rows.length ? rows.map(o => `<article class="card" style="margin:10px 0"><b>${escapeHtml(o.title)}</b><p>${escapeHtml(o.message)}</p><span class="small">${escapeHtml(o.starts_at || 'Immediately')} → ${escapeHtml(o.ends_at || 'No end date')}</span></article>`).join('') : 'No active offers.';
    } catch (error) { $('offerList').textContent = error.message; }
  }

  $('offerForm').addEventListener('submit', async (event) => {
    event.preventDefault(); message('offerMessageStatus', 'Publishing…', true);
    try {
      const toIso = value => value ? new Date(value).toISOString() : null;
      await request('/admin/offers', { method: 'POST', body: JSON.stringify({ title: $('offerTitle').value.trim(), message: $('offerMessage').value.trim(), starts_at: toIso($('offerStart').value), ends_at: toIso($('offerEnd').value) }) });
      $('offerForm').reset(); message('offerMessageStatus', 'Offer published.', true); loadOffers();
    } catch (error) { message('offerMessageStatus', error.message); }
  });

  $('inventoryForm').addEventListener('submit', async (event) => {
    event.preventDefault();
    const file = $('csvFile').files[0];
    if (!file) return;
    message('inventoryMessage', 'Uploading…', true);
    try {
      const text = await file.text();
      const data = await request('/admin/inventory/csv', { method: 'POST', headers: { 'Content-Type': 'text/csv' }, body: text });
      message('inventoryMessage', `Stock updated for ${data.updated} matching SKU(s).`, true);
      $('inventoryForm').reset();
    } catch (error) { message('inventoryMessage', error.message); }
  });

  if (token) {
    request('/auth/me').then(data => {
      if (data.user?.role === 'admin') showDashboard(data.user); else logout();
    }).catch(logout);
  }
})();
