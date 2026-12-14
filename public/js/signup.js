/* Signup page: fills in kwacha equivalents, shows billing options for the
   Premium plan, submits the form to the server, and shows payment steps.
   Every value shown to the user is set with textContent (never innerHTML). */
(function () {
  const form = document.getElementById('signupForm');
  const errBox = document.getElementById('signupError');
  const submitBtn = document.getElementById('signupSubmit');
  const panel = document.getElementById('paymentPanel');
  const billingRow = document.getElementById('billingRow');
  const billingField = document.getElementById('billingField');
  const connectField = document.getElementById('connectField');
  const branchesInput = document.getElementById('branches');
  let config = { kwachaPerUsd: null, payment: {} };
  let lastPayment = null;

  function kwacha(usd) {
    if (!config.kwachaPerUsd) return 'Kwacha rate not set yet';
    return '≈ K' + Math.round(usd * config.kwachaPerUsd).toLocaleString('en-ZM');
  }

  function renderKwacha() {
    document.querySelectorAll('[data-kwacha]').forEach(el => {
      el.textContent = kwacha(Number(el.dataset.kwacha));
    });
  }

  function selectedPlan() {
    const r = form.querySelector('input[name="plan"]:checked');
    return r ? r.value : null;
  }

  function syncPlan() {
    const plan = selectedPlan();
    const premium = plan === 'premium';
    billingRow.hidden = !premium;
    if (!premium) {
      billingField.value = 'monthly';
      form.querySelector('input[name="billing_choice"][value="monthly"]').checked = true;
    }
    billingField.value = premium
      ? form.querySelector('input[name="billing_choice"]:checked').value
      : 'monthly';
  }

  function syncBranches() {
    const n = Number(branchesInput.value);
    connectField.hidden = !(n > 1);
  }

  function showError(message) {
    errBox.textContent = message;
    errBox.hidden = false;
    errBox.scrollIntoView({ behavior: 'smooth', block: 'center' });
  }

  function clientCheck() {
    const data = new FormData(form);
    const required = ['first_name', 'last_name', 'business_name', 'business_type', 'whatsapp', 'email', 'plan', 'payment_method'];
    for (const key of required) {
      if (!String(data.get(key) || '').trim()) return 'Please complete every required field.';
    }
    if (!data.get('accepted_scope') || !data.get('accepted_no_refund') || !data.get('accepted_terms')) {
      return 'Please tick all three confirmations before submitting.';
    }
    return null;
  }

  function showPayment(reference, method, email) {
    const details = config.payment[method] || {};
    const isPremiumYearly = selectedPlan() === 'premium' && billingField.value === 'yearly';
    const usd = selectedPlan() === 'premium' ? (isPremiumYearly ? 500 : 50) : 19;
    const kw = config.kwachaPerUsd ? ' (≈ K' + Math.round(usd * config.kwachaPerUsd).toLocaleString('en-ZM') + ')' : '';
    document.getElementById('refCode').textContent = reference;
    document.getElementById('payAmount').textContent = '$' + usd + kw;
    document.getElementById('payMethodLabel').textContent = method === 'mtn' ? 'MTN Mobile Money' : 'Airtel Money';
    document.getElementById('payNumber').textContent = details.number || 'Not available yet — contact us on WhatsApp';
    document.getElementById('payName').textContent = details.accountName || '—';
    document.getElementById('payEmail').textContent = email;
    lastPayment = details.number || '';
    panel.hidden = false;
    form.hidden = true;
    panel.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  document.getElementById('copyNumberBtn').addEventListener('click', async () => {
    const btn = document.getElementById('copyNumberBtn');
    if (!lastPayment) return;
    try {
      await navigator.clipboard.writeText(lastPayment);
      btn.innerHTML = '<i class="fa-solid fa-check"></i>Copied';
    } catch {
      btn.textContent = 'Copy not supported — please write the number down';
    }
  });

  form.addEventListener('change', (e) => {
    if (e.target.name === 'plan' || e.target.name === 'billing_choice') syncPlan();
  });
  branchesInput.addEventListener('input', syncBranches);

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    errBox.hidden = true;
    const problem = clientCheck();
    if (problem) return showError(problem);

    const data = new FormData(form);
    const payload = {
      first_name: data.get('first_name'),
      last_name: data.get('last_name'),
      business_name: data.get('business_name'),
      business_type: data.get('business_type'),
      branches: data.get('branches'),
      connect_branches: data.get('connect_branches') || 'no',
      whatsapp: data.get('whatsapp'),
      email: data.get('email'),
      plan: data.get('plan'),
      billing: data.get('plan') === 'premium' ? data.get('billing_choice') : 'monthly',
      payment_method: data.get('payment_method'),
      accepted_scope: data.get('accepted_scope') === 'on',
      accepted_no_refund: data.get('accepted_no_refund') === 'on',
      accepted_terms: data.get('accepted_terms') === 'on',
      fax_ref_code: ''
    };

    submitBtn.disabled = true;
    submitBtn.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i>Sending…';
    try {
      const res = await fetch(window.apiUrl ? apiUrl('/signup-submit') : '/api/signup-submit', {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload)
      });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(body.error || 'Could not send your request. Please try again.');
      showPayment(body.reference, payload.payment_method, payload.email);
    } catch (err) {
      showError(err.message);
    } finally {
      submitBtn.disabled = false;
      submitBtn.innerHTML = '<i class="fa-solid fa-paper-plane"></i>Submit request';
    }
  });

  document.addEventListener('DOMContentLoaded', async () => {
    syncPlan();
    syncBranches();
    try {
      const res = await fetch(window.apiUrl ? apiUrl('/config') : '/api/config');
      if (res.ok) config = await res.json();
    } catch { /* offline: prices still show in dollars, payment details will say unavailable */ }
    renderKwacha();
  });
})();
