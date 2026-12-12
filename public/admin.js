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
        try { await request('/admin/retailers/status', { method: 'POST', body: JSON.stringify({ id: button.dataset.statusId, active: button.dataset.active === '1' }) }); loadRetailers(); }
        catch (error) { alert(error.message); }
      }));

      $('retailerRows').querySelectorAll('[data-reset-id]').forEach(button => button.addEventListener('click', async () => {
        if (!confirm(`${button.dataset.name} ka device reset karna hai? Wo naye phone par login kar sakega.`)) return;
        try {
          await request('/admin/retailers/reset-device', { method: 'POST', body: JSON.stringify({ id: button.dataset.resetId }) });
          alert('Device reset ho gaya. Retailer ab naye phone par login kar sakta hai.');
          loadRetailers();
        } catch (error) { alert(error.message); }
      }));
    } catch (error) { $('retailerRows').innerHTML = `<tr><td colspan="5" class="error">${escapeHtml(error.message)}</td></tr>`; }
  }
