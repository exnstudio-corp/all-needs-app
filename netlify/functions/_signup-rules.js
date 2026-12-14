// Server-side rules for the signup form. The browser form mirrors these,
// but nothing is trusted until it passes here.
const LIMITS = { name: 60, business: 80, email: 120, whatsapp: 20, reference: 24 };
const BUSINESS_TYPES = ['phone_shop', 'repair_shop', 'wholesale', 'other'];
const PLANS = ['basic', 'premium'];
const BILLING = ['monthly', 'yearly'];
// Bank is shown on the form but deliberately not accepted yet.
const PAYMENT_METHODS = ['mtn', 'airtel'];
const MAX_BRANCHES = 50;

function clean(value, max) {
  return String(value ?? '').replace(/[\u0000-\u001f\u007f]/g, '').trim().slice(0, max);
}

function validateSignup(input) {
  const errors = [];
  // Honeypot: a hidden field real people never see or fill. Browser
  // autofill does not target this name, so saved details cannot trip it.
  if (input && input.fax_ref_code) return { errors: ['Request rejected.'] };

  const data = {
    first_name: clean(input.first_name, LIMITS.name),
    last_name: clean(input.last_name, LIMITS.name),
    business_name: clean(input.business_name, LIMITS.business),
    business_type: clean(input.business_type, 20),
    branches: Number(input.branches),
    connect_branches: input.connect_branches === 'yes',
    whatsapp: clean(input.whatsapp, LIMITS.whatsapp).replace(/[\s-]/g, ''),
    email: clean(input.email, LIMITS.email).toLowerCase(),
    plan: clean(input.plan, 10),
    billing: clean(input.billing, 10),
    payment_method: clean(input.payment_method, 10),
    accepted_terms: input.accepted_terms === true || input.accepted_terms === 'yes',
    accepted_no_refund: input.accepted_no_refund === true || input.accepted_no_refund === 'yes',
    accepted_scope: input.accepted_scope === true || input.accepted_scope === 'yes'
  };

  if (!data.first_name) errors.push('First name is required.');
  if (!data.last_name) errors.push('Last name is required.');
  if (!data.business_name) errors.push('Business name is required.');
  if (!BUSINESS_TYPES.includes(data.business_type)) errors.push('Choose a business type.');
  if (!Number.isInteger(data.branches) || data.branches < 1 || data.branches > MAX_BRANCHES) {
    errors.push(`Number of branches must be between 1 and ${MAX_BRANCHES}.`);
  }
  if (data.branches <= 1) data.connect_branches = false;
  if (!/^\+?\d{8,15}$/.test(data.whatsapp)) errors.push('Enter a WhatsApp number with country code, e.g. +260971234567.');
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(data.email) || data.email.length > LIMITS.email) errors.push('Enter a valid email address.');
  if (!PLANS.includes(data.plan)) errors.push('Choose a subscription plan.');
  if (!BILLING.includes(data.billing)) errors.push('Choose monthly or yearly billing.');
  if (data.plan === 'basic' && data.billing === 'yearly') errors.push('Yearly billing is available on the Premium plan.');
  if (!PAYMENT_METHODS.includes(data.payment_method)) errors.push('Choose a payment method (MTN or Airtel).');
  if (!data.accepted_terms) errors.push('You must accept the Terms and Privacy Policy.');
  if (!data.accepted_no_refund) errors.push('You must acknowledge that payments are non-refundable.');
  if (!data.accepted_scope) errors.push('You must confirm the shop sells phone accessories and related items only.');

  return { errors, data };
}

function newReference() {
  const crypto = require('crypto');
  return 'AN-' + crypto.randomBytes(4).toString('hex').toUpperCase();
}

module.exports = { validateSignup, newReference, PLANS, BILLING, PAYMENT_METHODS, LIMITS };
