/* Billing page: shows the current plan and when a change is allowed, then
   takes a plan request and shows the payment steps. Text is set with
   textContent only. The server enforces the change window; this page only
   reflects it. */
(function () {
  const TOKEN_KEY = 'an_dash_token';
  const form = document.getElementById('billingForm');
  const submit = document.getElementById('billingSubmit');
  const errBox = document.getElementById('billingError');
  const panel = document.getElementById('billingPanel');
  const billingRow = document.getElementById('billingRow');
  let config = { kwachaPerUsd: null, payment: {} };
  let status = null;
  let lastNumber = '';

  function token() { return localStorage.getItem(TOKEN_KEY); }
  function kwacha(usd) {
    if (!config.kwachaPerUsd) return 'Kwacha rate not set yet';
    return '≈ K' + Math.round(usd * config.kwachaPerUsd).toLocaleString('en-ZM');
  }
  function selectedPlan() { const r = form.querySelector('input[name="plan"]:checked'); return r ? r.value : null; }
  function selectedBilling() { const r = form.querySelector('input[name="billing"]:checked'); return r ? r.value : 'monthly'; }
  function syncBilling() { billingRow.hidden = selectedPlan() !== 'premium'; }
  function showError(msg) { errBox.textContent = msg; errBox.hidden = false; }

  async function api(path, opts = {}) {
    const res = await fetch(window.apiUrl ? apiUrl(path) : '/api' + path, {
      method: opts.method || 'GET',
      headers: Object.assign({ Authorization: 'Bearer ' + token() }, opts.body ? { 'Content-Type': 'application/json' } : {}),
      body: opts.body ? JSON.stringify(opts.body) : undefined
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || 'Something went wrong.');
    return data;
  }

  function renderStatus() {
    const plan = status.plan === 'premium' ? 'Premium' : 'Basic';
    const period = status.billing === 'yearly' ? 'yearly' : 'monthly';
    let line = `${status.business_name}: you are on ${plan} (${period}).`;
    if (status.current_period_end) {
      line += status.expired ? ' Your plan has expired.' : ` Renews in ${status.days_left} day${status.days_left === 1 ? '' : 's'}.`;
    }
    document.getElementById('currentLine').textContent = line;
    const notice = document.getElementById('windowNotice');
    notice.hidden = status.can_change;
    document.getElementById('windowText').textContent =
      `You can change your plan when 3 days or less remain on your current period, or after it expires.`;
    submit.disabled = !status.can_change;
    form.querySelectorAll('input').forEach(i => { if (!i.disabled) i.disabled = !status.can_change; });
    if (status.can_change) syncBilling();
    // pre-select the current plan so the change is explicit
    const current = form.querySelector(`input[name="plan"][value="${status.plan}"]`);
    if (current) current.checked = true;
    syncBilling();
  }

  form.addEventListener('change', (e) => { if (e.target.name === 'plan') syncBilling(); });

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    errBox.hidden = true;
    const plan = selectedPlan();
    const method = (form.querySelector('input[name="payment_method"]:checked') || {}).value;
    if (!plan) return showError('Choose a plan.');
    if (!method) return showError('Choose a payment method.');
    if (!form.querySelector('input[name="accepted_no_refund"]').checked) return showError('Please confirm that payments are non-refundable.');
    const billing = plan === 'premium' ? selectedBilling() : 'monthly';
    submit.disabled = true;
    try {
      const res = await api('/billing-request', { method: 'POST', body: { plan, billing, payment_method: method } });
      const details = config.payment[method] || {};
      document.getElementById('billRef').textContent = res.reference;
      document.getElementById('billAmount').textContent = `$${res.amount_usd} ${kwacha(res.amount_usd)}`;
      document.getElementById('billMethod').textContent = method === 'mtn' ? 'MTN Mobile Money' : 'Airtel Money';
      document.getElementById('billNumber').textContent = details.number || 'Not available yet — contact us on WhatsApp';
      document.getElementById('billName').textContent = details.accountName || '—';
      lastNumber = details.number || '';
      panel.hidden = false;
      form.hidden = true;
      panel.scrollIntoView({ behavior: 'smooth', block: 'start' });
    } catch (err) {
      showError(err.message);
      submit.disabled = false;
    }
  });

  document.getElementById('billCopy').addEventListener('click', async () => {
    const btn = document.getElementById('billCopy');
    if (!lastNumber) return;
    try { await navigator.clipboard.writeText(lastNumber); btn.innerHTML = '<i class="fa-solid fa-check"></i>Copied'; }
    catch { btn.textContent = 'Copy not supported — write the number down'; }
  });

  document.addEventListener('DOMContentLoaded', async () => {
    if (!token()) { window.location.href = './dashboard.html'; return; }
    try {
      const res = await fetch(window.apiUrl ? apiUrl('/config') : '/api/config');
      if (res.ok) config = await res.json();
    } catch { /* prices still show in dollars */ }
    document.querySelectorAll('[data-kwacha]').forEach(el => { el.textContent = kwacha(Number(el.dataset.kwacha)); });
    try {
      status = await api('/billing-status');
      renderStatus();
    } catch (err) {
      document.getElementById('currentLine').textContent = err.message;
      submit.disabled = true;
    }
  });
})();
