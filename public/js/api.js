/* Thin wrapper around the Netlify Functions endpoints. */
(function () {
  const BASE = (window.AppConfig && window.AppConfig.apiBase) || '/api';
  const TOKEN_KEY = 'an_dash_token';
  const TOKEN_EXP_KEY = 'an_dash_token_exp';
  const BRANCH_KEY = 'an_dash_branch';

  function getToken() {
    const token = localStorage.getItem(TOKEN_KEY);
    const exp = Number(localStorage.getItem(TOKEN_EXP_KEY) || 0);
    if (!token || Date.now() > exp) return null;
    return token;
  }

  function setToken(token, hours) {
    localStorage.setItem(TOKEN_KEY, token);
    localStorage.setItem(TOKEN_EXP_KEY, String(Date.now() + hours * 60 * 60 * 1000));
  }

  function clearToken() {
    localStorage.removeItem(TOKEN_KEY);
    localStorage.removeItem(TOKEN_EXP_KEY);
    localStorage.removeItem(BRANCH_KEY);
    localStorage.removeItem('an_dash_plan');
  }

  const PLAN_KEY = 'an_dash_plan';
  function getPlan() { return getToken() ? localStorage.getItem(PLAN_KEY) : null; }
  function setPlan(plan) { if (plan) localStorage.setItem(PLAN_KEY, plan); else localStorage.removeItem(PLAN_KEY); }

  function getBranch() {
    return getToken() ? localStorage.getItem(BRANCH_KEY) : null;
  }

  function setBranch(branch) {
    localStorage.setItem(BRANCH_KEY, branch);
  }

  async function request(path, { method = 'GET', body, auth = false } = {}) {
    const headers = {};
    if (body !== undefined) headers['Content-Type'] = 'application/json';
    if (auth) {
      const token = getToken();
      if (!token) {
        const err = new Error('Your session has expired. Please log in again.');
        err.authRequired = true;
        throw err;
      }
      headers['Authorization'] = `Bearer ${token}`;
    }

    let res;
    try {
      res = await fetch(`${BASE}${path}`, {
        method,
        headers,
        body: body !== undefined ? JSON.stringify(body) : undefined
      });
    } catch (networkErr) {
      const offline = new Error('Could not reach the server. Check your connection and try again.');
      offline.network = true;
      throw offline;
    }

    let data = {};
    try { data = await res.json(); } catch { /* empty body */ }

    if (res.status === 401 && auth) {
      clearToken();
      const err = new Error(data.error || 'Your session has expired. Please log in again.');
      err.authRequired = true;
      throw err;
    }

    if (!res.ok) {
      const failure = new Error(data.error || 'Something went wrong. Please try again.');
      failure.gate = data.gate || null;
      throw failure;
    }

    return data;
  }

  window.Api = {
    getToken, setToken, clearToken, getBranch, setBranch, getPlan, setPlan,
    getConfig: () => request('/config'),
    login: (username, password) => request('/login', { method: 'POST', body: { username, password } }),
    listItems: (section) => request(`/items-list?section=${encodeURIComponent(section)}`),
    searchItems: (q) => request(`/items-search?q=${encodeURIComponent(q)}`),
    addItem: (payload) => request('/items-add', { method: 'POST', body: payload, auth: true }),
    removeItem: (id, mode = 'delist') => request('/items-remove', { method: 'POST', body: { id, mode }, auth: true }),
    batchRemoveItems: (ids) => request('/items-batch-remove', { method: 'POST', body: { ids }, auth: true }),
    batchSetPricing: (model_names, price) => request('/pricing-batch-set', { method: 'POST', body: { model_names, price }, auth: true }),
    listManageItems: () => request('/items-manage-list', { auth: true }),
    listBrowse: (section) => request(`/items-browse-list?section=${encodeURIComponent(section)}`, { auth: true }),
    listSort: () => request('/sort-list', { auth: true }),
    batchSetThresholds: (model_names, threshold) => request('/thresholds-batch-set', { method: 'POST', body: { model_names, threshold }, auth: true }),
    updateStock: (id, stock_count) => request('/items-update-stock', { method: 'POST', body: { id, stock_count }, auth: true }),
    exportInquiry: (since) => request(`/inquiry-export?since=${encodeURIComponent(since)}`, { auth: true }),
    listGallery: () => request('/gallery-list'),
    listGalleryDashboard: () => request('/gallery-list', { auth: true }),
    uploadGalleryImage: (filename, contentType, base64) => request('/gallery-upload-image', { method: 'POST', body: { filename, contentType, base64 }, auth: true }),
    addGalleryItem: (payload) => request('/gallery-add', { method: 'POST', body: payload, auth: true }),
    removeGalleryItem: (id) => request('/gallery-remove', { method: 'POST', body: { id }, auth: true }),
    listPricing: () => request('/pricing-list', { auth: true }),
    setPricing: (model_name, price) => request('/pricing-set', { method: 'POST', body: { model_name, price }, auth: true }),
    listCatalog: () => request('/models-catalog'),
    listModels: () => request('/models-list', { auth: true }),
    addSuggestion: (message, contact) => request('/suggestions-add', { method: 'POST', body: { message, contact } }),
    listSuggestions: () => request('/suggestions-list', { auth: true }),
    listSignupRequests: () => request('/signup-requests-list', { auth: true }),
    approveSignup: (request_id, username, business_name) => request('/signup-approve', { method: 'POST', body: { request_id, username, business_name }, auth: true }),
    listMerchants: () => request('/merchants-list', { auth: true }),
    setMerchantStatus: (id, action, clear_fees) => request('/merchant-status', { method: 'POST', body: { id, action, confirm: true, clear_fees: !!clear_fees }, auth: true }),
    sendMessage: (ids, body) => request('/messages', { method: 'POST', body: { ids, body }, auth: true }),
    listMyMessages: () => request('/messages', { auth: true }),
    listCustomTypes: () => request('/custom-types', { auth: true }),
    bulkAdd: (model_name, count) => request('/items-bulk', { method: 'POST', body: { model_name, count }, auth: true }),
    listOverview: () => request('/items-overview', { auth: true }),
    listSellable: () => request('/sellable-items', { auth: true }),
    confirmSale: (item_id, units, unit_price, client_request_id) => request('/sell-confirm', { method: 'POST', body: { item_id, units, unit_price, client_request_id }, auth: true }),
    listSales: (from, to) => request(`/sales-list?from=${encodeURIComponent(from)}&to=${encodeURIComponent(to)}`, { auth: true }),
    salesReport: (from, to) => request(`/sales-report?from=${encodeURIComponent(from)}&to=${encodeURIComponent(to)}`, { auth: true }),
    pushSubscribe: (subscription) => request('/push-subscribe', { method: 'POST', body: { subscription }, auth: true }),
    listBranches: () => request('/branches-list', { auth: true }),
    myPermissions: () => request('/my-permissions', { auth: true }),
    createBranch: (merchant_id, name) => request('/branch-create', { method: 'POST', body: { merchant_id, name }, auth: true }),
    setBranchPermissions: (branch_id, permissions) => request('/branch-permissions-set', { method: 'POST', body: { branch_id, permissions }, auth: true }),
    addCustomType: (name) => request('/custom-types', { method: 'POST', body: { name }, auth: true }),
    setMerchantPlan: (id, plan, billing) => request('/merchant-set-plan', { method: 'POST', body: { id, plan, billing }, auth: true }),
    uploadImage: (filename, contentType, base64) => request('/upload-image', { method: 'POST', body: { filename, contentType, base64 }, auth: true })
  };
})();
