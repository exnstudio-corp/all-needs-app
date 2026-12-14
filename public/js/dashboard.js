/* Merchant dashboard: auth gate, browse+remove, add item, pricing, inbox. */
(function () {
  const SECTIONS = ['stock', 'new', 'misc'];
  const DASH_TABS = ['overview', 'stock', 'new', 'misc', 'gallery', 'manage', 'sort', 'add', 'pricing', 'inbox'];
  const MAX_DESC_WORDS = 50;
  const MAX_IMAGES = 3;
  const MAX_IMAGE_BYTES = 200 * 1024;

  const state = {
    tab: 'stock',
    layouts: JSON.parse(localStorage.getItem('an_layouts') || '{}'),
    whatsappNumber: '',
    models: [],
    pendingImages: [], // { filename, contentType, base64, previewUrl, size }
    editingModel: null,
    batchType: null,
    batch: [],
    editingIndex: null,
    selectMode: false,
    selectedManageIds: new Set(),
    sortSelectMode: false,
    selectedSortIds: new Set()
  };
  SECTIONS.forEach(s => { if (!state.layouts[s]) state.layouts[s] = 'grid'; });

  const els = {};

  document.addEventListener('DOMContentLoaded', init);

  async function init() {
    cacheEls();
    bindLoginForm();
    bindLogout();
    bindDashTabs();
    bindLayoutToggle();
    bindAddItemForm();
    bindPricingForm();
    bindManageTable();
    bindSortTable();
    bindInquiryModal();
    bindCompose();
    bindBulkAdd();
    bindBranchAdmin();
    bindDashFilters();
    bindGalleryForm();
    bindDashSearch();
    bindLogoFallback();
    bindGlobalKeyboard();

    if (Api.getToken()) {
      enterDashboard();
    } else {
      showLoginGate();
    }
  }

  function cacheEls() {
    els.loginGate = document.getElementById('loginGate');
    els.loginForm = document.getElementById('loginForm');
    els.loginError = document.getElementById('loginError');
    els.dashboardShell = document.getElementById('dashboardShell');
    els.logoutBtn = document.getElementById('logoutBtn');
    els.dashTabs = document.querySelectorAll('.dash-tab');
    els.browsePanel = document.getElementById('panel-browse');
    els.layoutToggle = document.getElementById('layoutToggle');
    els.layoutButtons = document.querySelectorAll('.layout-toggle button');
    els.itemsWrap = document.getElementById('itemsWrap');
    els.sectionCount = document.getElementById('sectionCount');

    els.addForm = document.getElementById('addItemForm');
    els.bulkAddForm = document.getElementById('bulkAddForm');
    els.bulkModel = document.getElementById('bulkModel');
    els.bulkCount = document.getElementById('bulkCount');
    els.bulkSubmitBtn = document.getElementById('bulkSubmitBtn');
    els.typeSelect = document.getElementById('itemType');
    els.modelInput = document.getElementById('itemModel');
    els.modelSuggestions = document.getElementById('modelSuggestions');
    els.descInput = document.getElementById('itemDescription');
    els.descCount = document.getElementById('descCount');
    els.stockInput = document.getElementById('itemStock');
    els.priceInput = document.getElementById('itemManualPrice');
    els.imageDrop = document.getElementById('imageDrop');
    els.imageInput = document.getElementById('imageFileInput');
    els.imagePreviews = document.getElementById('imagePreviews');

    els.pricingForm = document.getElementById('pricingForm');
    els.pricingModel = document.getElementById('pricingModel');
    els.pricingModelSuggestions = document.getElementById('pricingModelSuggestions');
    els.pricingPrice = document.getElementById('pricingPrice');
    els.pricingSubmitLabel = document.getElementById('pricingSubmitLabel');
    els.pricingTableBody = document.getElementById('pricingTableBody');

    els.customTypeField = document.getElementById('customTypeField');
    els.customTypeInput = document.getElementById('itemTypeCustom');

    els.inboxList = document.getElementById('inboxList');
    els.signupSection = document.getElementById('signupSection');
    els.salesSection = document.getElementById('salesSection');
    els.salesList = document.getElementById('salesList');
    els.signupList = document.getElementById('signupList');
    els.merchantsSection = document.getElementById('merchantsSection');
    els.branchesSection = document.getElementById('branchesSection');
    els.branchesList = document.getElementById('branchesList');
    els.branchClient = document.getElementById('branchClient');
    els.branchName = document.getElementById('branchName');
    els.branchCreateBtn = document.getElementById('branchCreateBtn');
    els.merchantsList = document.getElementById('merchantsList');
    els.logo = document.getElementById('siteLogo');
    els.branchBadge = document.getElementById('branchBadge');

    els.manageTableBody = document.getElementById('manageTableBody');

    els.createInquiryBtn = document.getElementById('createInquiryBtn');
    els.inquiryModal = document.getElementById('inquiryModal');
    els.inquiryForm = document.getElementById('inquiryForm');
    els.inquirySince = document.getElementById('inquirySince');
    els.inquiryCancel = document.getElementById('inquiryCancel');

    els.stockField = document.getElementById('stockField');
    els.manualPriceField = document.getElementById('manualPriceField');
    els.imagesField = document.getElementById('imagesField');
    els.targetField = document.getElementById('targetField');
    els.announcementTargetHint = document.getElementById('announcementTargetHint');
    els.addItemSubmitBtn = document.getElementById('addItemSubmitBtn');

    els.batchIndicator = document.getElementById('batchIndicator');
    els.batchIndicatorType = document.getElementById('batchIndicatorType');
    els.batchIndicatorCount = document.getElementById('batchIndicatorCount');
    els.batchFinishBtn = document.getElementById('batchFinishBtn');
    els.batchDiscardBtn = document.getElementById('batchDiscardBtn');
    els.batchCancelEditBtn = document.getElementById('batchCancelEditBtn');
    els.batchList = document.getElementById('batchList');

    els.manageSelectToggle = document.getElementById('manageSelectToggle');
    els.manageSelectHeadCell = document.getElementById('manageSelectHeadCell');
    els.manageBatchBar = document.getElementById('manageBatchBar');
    els.manageSelectedCount = document.getElementById('manageSelectedCount');
    els.batchRemoveBtn = document.getElementById('batchRemoveBtn');
    els.batchPriceBtn = document.getElementById('batchPriceBtn');
    els.batchPriceModal = document.getElementById('batchPriceModal');
    els.batchPriceModalCount = document.getElementById('batchPriceModalCount');
    els.batchPriceForm = document.getElementById('batchPriceForm');
    els.batchPriceInput = document.getElementById('batchPriceInput');
    els.batchPriceCancel = document.getElementById('batchPriceCancel');

    els.sortTableBody = document.getElementById('sortTableBody');
    els.sortSelectToggle = document.getElementById('sortSelectToggle');
    els.sortSelectHeadCell = document.getElementById('sortSelectHeadCell');
    els.sortBatchBar = document.getElementById('sortBatchBar');
    els.sortSelectedCount = document.getElementById('sortSelectedCount');
    els.sortProceedBtn = document.getElementById('sortProceedBtn');
    els.thresholdModal = document.getElementById('thresholdModal');
    els.thresholdModalCount = document.getElementById('thresholdModalCount');
    els.thresholdForm = document.getElementById('thresholdForm');
    els.thresholdInput = document.getElementById('thresholdInput');
    els.thresholdCancel = document.getElementById('thresholdCancel');

    els.galleryAddForm = document.getElementById('galleryAddForm');
    els.galleryModel = document.getElementById('galleryModel');
    els.galleryPrice = document.getElementById('galleryPrice');
    els.galleryDescription = document.getElementById('galleryDescription');
    els.galleryDescCount = document.getElementById('galleryDescCount');
    els.galleryImageDrop = document.getElementById('galleryImageDrop');
    els.galleryImageInput = document.getElementById('galleryImageInput');
    els.galleryImagePreview = document.getElementById('galleryImagePreview');
    els.gallerySubmitBtn = document.getElementById('gallerySubmitBtn');
    els.galleryDashGrid = document.getElementById('galleryDashGrid');
    els.dashSearch = document.getElementById('dashSearch');
    els.inboxBadge = document.getElementById('inboxBadge');
    els.customTypePrompt = document.getElementById('customTypePrompt');
    els.customTypePromptText = document.getElementById('customTypePromptText');
    els.customTypeYes = document.getElementById('customTypeYes');
    els.customTypeNo = document.getElementById('customTypeNo');
    els.dashSearchInput = document.getElementById('dashSearchInput');
    els.dashSearchClear = document.getElementById('dashSearchClear');
  }

  /* ---------------- auth ---------------- */
  function showLoginGate() {
    // Belt-and-suspenders: force it with inline styles too, so no stylesheet
    // cache or specificity quirk can ever leave the gate not showing.
    els.loginGate.classList.add('is-open');
    els.loginGate.style.display = 'flex';
    els.dashboardShell.classList.remove('is-authed');
    els.dashboardShell.style.display = 'none';
    closeAllModals();
  }

  // Add a new branch here and the dashboard header badge picks it up
  // automatically — no other change needed on this side.
  const BRANCH_LABELS = { main: 'Main', new_station: 'New Station', left_corner: 'Left Corner' };

  function applyBranchBadge() {
    const branch = Api.getBranch();
    if (!els.branchBadge) return;
    if (!branch) { els.branchBadge.hidden = true; return; }
    els.branchBadge.hidden = false;
    els.branchBadge.textContent = BRANCH_LABELS[branch] || branch;
    els.branchBadge.className = 'branch-badge' + (branch !== 'main' ? ` branch-color-${branch}` : '');
  }

  /* Basic accounts: no per-model Pricing tab (and no uniform-price action). */
  /* Premium features stay visible but labelled. On a Basic account, using one
     sends the user to the billing page instead. The server refuses these too. */
  function goBilling() { window.location.href = './billing.html'; }
  function isBasic() { return Api.getPlan() === 'basic'; }
  function premiumBadge() {
    const b = document.createElement('span');
    b.className = 'premium-badge';
    b.textContent = 'Premium';
    return b;
  }
  function applyPlanVisibility() {
    if (!isBasic()) return;
    const tab = document.querySelector('.dash-tab[data-tab="pricing"]');
    if (tab && !tab.querySelector('.premium-badge')) tab.appendChild(premiumBadge());
    const heading = document.querySelector('#panel-gallery .panel-heading h2');
    if (heading && !heading.querySelector('.premium-badge')) heading.appendChild(premiumBadge());
    const imgLabel = document.querySelector('label[for="imageDrop"]') || document.querySelector('#imagesField label');
    if (imgLabel && !imgLabel.querySelector('.premium-badge')) imgLabel.appendChild(premiumBadge());
    const customOpt = els.typeSelect && els.typeSelect.querySelector('option[value="__custom__"]');
    if (customOpt) customOpt.textContent = 'Custom (Premium)';
    if (els.batchPriceBtn && !els.batchPriceBtn.querySelector('.premium-badge')) els.batchPriceBtn.appendChild(premiumBadge());
  }

  /* Admin-approved custom types join the dropdown for every branch. */
  async function loadCustomTypes() {
    try {
      const { types } = await Api.listCustomTypes();
      els.typeSelect.querySelectorAll('option[data-custom="1"]').forEach(o => o.remove());
      const anchor = els.typeSelect.querySelector('option[value="__custom__"]');
      types.forEach(name => {
        const o = document.createElement('option');
        o.value = name;
        o.textContent = name;
        o.dataset.custom = '1';
        els.typeSelect.insertBefore(o, anchor);
      });
    } catch { /* non-fatal: the built-in list still works */ }
  }

  /* Hide the tabs a branch is not allowed to use (level 'none'). Areas
     set to 'view' stay visible; the server refuses their changes. */
  const TAB_AREA = { stock: 'stock', new: 'new', misc: 'misc', gallery: 'gallery', manage: 'manage', sort: 'sort', add: 'add', pricing: 'pricing', inbox: 'inbox' };
  async function applyBranchPermissions() {
    if (!Api.getBranch() || !/^b_/.test(Api.getBranch())) return;
    try {
      const { levels } = await Api.myPermissions();
      Object.entries(TAB_AREA).forEach(([tab, area]) => {
        const hidden = levels[area] === 'none';
        document.querySelectorAll(`.dash-tab[data-tab="${tab}"]`).forEach(el => { el.hidden = hidden; });
      });
      if (levels[TAB_AREA[state.tab]] === 'none') setActiveTab('stock');
    } catch { /* non-fatal */ }
  }

  function enterDashboard() {
    els.loginGate.classList.remove('is-open');
    els.loginGate.style.display = 'none';
    els.dashboardShell.classList.add('is-authed');
    els.dashboardShell.style.display = 'block';
    applyBranchBadge();
    applyPlanVisibility();
    applyBranchPermissions();
    loadCustomTypes();
    refreshInboxBadge();
    if (!state.badgeTimer) state.badgeTimer = setInterval(refreshInboxBadge, 60000);
    loadConfig();
    setActiveTab('stock');
  }

  function closeAllModals() {
    [els.inquiryModal, els.batchPriceModal, els.thresholdModal].forEach(m => m && m.classList.remove('is-open'));
  }

  function bindLoginForm() {
    els.loginForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      els.loginError.hidden = true;
      const password = els.loginForm.password.value;
      const btn = els.loginForm.querySelector('button[type="submit"]');
      btn.disabled = true;
      try {
        const username = document.getElementById('loginUsername').value.trim();
        const { token, expiresInHours, branch, plan } = await Api.login(username, password);
        Api.setToken(token, expiresInHours);
        Api.setBranch(branch);
        Api.setPlan(plan);
        els.loginForm.reset();
        Toast.success('Welcome back.');
        enterDashboard();
      } catch (err) {
        if (err.gate === 'closed') { window.location.href = './closed.html'; return; }
        els.loginError.textContent = err.message;
        els.loginError.hidden = false;
      } finally {
        btn.disabled = false;
      }
    });
  }

  function bindLogout() {
    els.logoutBtn.addEventListener('click', () => {
      Api.clearToken();
      // A full reload — not a manual class/state reset — is the only way to
      // guarantee every bit of in-memory state (open modals, select-mode,
      // cached lists, whatever a future feature adds) is gone rather than
      // trusting a hand-written reset to catch all of it. init() re-runs
      // from scratch, reads the now-cleared token, and shows the login gate.
      window.location.reload();
    });
  }

  async function loadConfig() {
    try {
      const cfg = await Api.getConfig();
      state.whatsappNumber = cfg.whatsappNumber;
    } catch { /* non-fatal */ }
  }

  /* ---------------- tabs ---------------- */
  function bindDashTabs() {
    els.dashTabs.forEach(tab => {
      tab.addEventListener('click', () => setActiveTab(tab.dataset.tab));
    });
  }

  function setActiveTab(tab) {
    if (!DASH_TABS.includes(tab)) return;
    if (tab === 'pricing' && isBasic()) return goBilling();
    if (state.tab === 'manage' && tab !== 'manage') exitSelectMode();
    if (state.tab === 'sort' && tab !== 'sort') exitSortSelectMode();
    state.tab = tab;

    // Search is per-tab: clear it so a stale filter never carries over
    // onto freshly loaded data on the tab you just switched to.
    els.dashSearchInput.value = '';
    els.dashSearchClear.hidden = true;
    els.dashSearch.hidden = (tab === 'add');

    els.dashTabs.forEach(t => t.setAttribute('aria-current', String(t.dataset.tab === tab)));

    const isBrowse = SECTIONS.includes(tab);
    els.browsePanel.classList.toggle('is-active', isBrowse);
    els.layoutToggle.hidden = !isBrowse;
    document.getElementById('panel-overview').classList.toggle('is-active', tab === 'overview');
    document.getElementById('panel-gallery').classList.toggle('is-active', tab === 'gallery');
    document.getElementById('panel-manage').classList.toggle('is-active', tab === 'manage');
    document.getElementById('panel-sort').classList.toggle('is-active', tab === 'sort');
    document.getElementById('panel-add').classList.toggle('is-active', tab === 'add');
    document.getElementById('panel-pricing').classList.toggle('is-active', tab === 'pricing');
    document.getElementById('panel-inbox').classList.toggle('is-active', tab === 'inbox');

    if (tab === 'overview') {
      loadOverview();
    } else if (isBrowse) {
      updateLayoutButtons();
      loadBrowse(tab);
    } else if (tab === 'gallery') {
      loadGalleryDash();
    } else if (tab === 'manage') {
      loadManage();
    } else if (tab === 'sort') {
      loadSort();
    } else if (tab === 'add') {
      loadModelsForAutocomplete();
    } else if (tab === 'pricing') {
      loadPricing();
    } else if (tab === 'inbox') {
      loadInbox();
    }
  }

  /* ---------------- browse + remove ---------------- */
  function bindLayoutToggle() {
    els.layoutButtons.forEach(btn => {
      btn.addEventListener('click', () => {
        state.layouts[state.tab] = btn.dataset.layout;
        localStorage.setItem('an_layouts', JSON.stringify(state.layouts));
        updateLayoutButtons();
        if (state.currentBrowseItems) dashView(state.tab);
      });
    });
  }

  function updateLayoutButtons() {
    const active = state.layouts[state.tab] || 'grid';
    els.layoutButtons.forEach(btn => btn.setAttribute('aria-pressed', String(btn.dataset.layout === active)));
  }

  async function loadBrowse(section) {
    els.itemsWrap.innerHTML = '<div class="empty-state"><i class="fa-solid fa-spinner fa-spin"></i>Loading…</div>';
    try {
      const { items } = await Api.listBrowse(section);
      state.currentBrowseItems = items;
      if (dashBars.browse) dashBars.browse.setTypes(items);
      if (dashBars.browse && !dashBars.browse.catalogLoaded) {
        Api.listModels().then(r => { dashBars.browse.setCatalog(r.pairs); dashBars.browse.catalogLoaded = true; }).catch(() => {});
      }
      dashView(section);
    } catch (err) {
      els.itemsWrap.innerHTML = `<div class="empty-state"><i class="fa-solid fa-plug-circle-xmark"></i>${escapeText(err.message)}</div>`;
    }
  }

  function renderBrowseItems(items, isFiltered = false) {
    const layout = state.layouts[state.tab] || 'grid';
    els.itemsWrap.className = `items-wrap is-${layout}`;
    els.itemsWrap.innerHTML = '';
    els.sectionCount.textContent = items.length ? `${items.length} item${items.length === 1 ? '' : 's'}` : '';

    if (!items.length) {
      els.itemsWrap.innerHTML = isFiltered
        ? '<div class="empty-state"><i class="fa-solid fa-magnifying-glass"></i>No matches for that search.</div>'
        : '<div class="empty-state"><i class="fa-solid fa-box-open"></i>Nothing listed here yet.</div>';
      return;
    }
    items.forEach(item => els.itemsWrap.appendChild(buildDashCard(item)));
  }

  function bulkTag() {
    const t = document.createElement('span');
    t.className = 'bulk-tag';
    t.textContent = 'Bulk';
    return t;
  }

  function buildDashCard(item) {
    const card = document.createElement('article');
    card.className = 'item-card';

    const announcement = String(item.type || '').trim().toLowerCase() === 'announcement';

    if (!announcement) {
      const threshold = item.low_stock_threshold ?? 5;
      const tag = document.createElement('span');
      tag.className = 'stock-tag' + (item.stock_count <= 0 ? ' is-out' : item.stock_count < threshold ? ' is-low' : '');
      tag.textContent = item.stock_count <= 0 ? 'OUT' : item.stock_count < threshold ? `LOW · ${item.stock_count}` : `${item.stock_count} LEFT`;
      card.appendChild(tag);
    }

    const thumb = document.createElement('div');
    thumb.className = 'item-thumb';
    const firstImage = Array.isArray(item.images) && item.images.length ? item.images[0] : null;
    if (item.is_bulk) card.appendChild(bulkTag());
    if (item.own === false && item.owner_label) {
      const tag = document.createElement('span');
      tag.className = 'owner-tag';
      tag.textContent = `From ${item.owner_label}`;
      card.appendChild(tag);
    }
    thumb.innerHTML = firstImage ? '' : `<i class="fa-solid ${announcement ? 'fa-bullhorn' : (window.StockIcons ? window.StockIcons.iconFor(item) : 'fa-box')}"></i>`;
    if (firstImage) {
      const img = document.createElement('img');
      img.src = firstImage.url;
      img.alt = item.model_name;
      thumb.appendChild(img);
    }
    card.appendChild(thumb);

    const body = document.createElement('div');
    body.className = 'item-body';

    if (announcement) {
      const badge = document.createElement('span');
      badge.className = 'announcement-badge';
      badge.textContent = 'Announcement';
      body.appendChild(badge);
    } else {
      const type = document.createElement('span');
      type.className = 'item-type';
      type.textContent = item.type;
      body.appendChild(type);
    }

    const name = document.createElement('h3');
    name.className = 'item-name';
    name.textContent = item.model_name;
    body.appendChild(name);

    if (!announcement) {
      const price = document.createElement('span');
      price.className = item.price === null ? 'item-price is-unset' : 'item-price';
      price.textContent = WhatsAppOrder.formatPrice(item);
      body.appendChild(price);
    }

    if (item.description) {
      const desc = document.createElement('p');
      desc.className = 'item-desc';
      if (announcement) desc.style.display = 'block';
      desc.textContent = item.description;
      body.appendChild(desc);
    }

    const footer = document.createElement('div');
    footer.className = 'item-footer';

    const removeBtn = document.createElement('button');
    removeBtn.className = 'btn btn-remove';
    removeBtn.innerHTML = '<i class="fa-solid fa-trash"></i>Remove';
    if (item.editable === false) {
      removeBtn.disabled = true;
      removeBtn.className = 'btn btn-ghost';
      removeBtn.innerHTML = '<i class="fa-solid fa-eye"></i>View only';
    }
    let confirming = false;
    let revertHandle = null;
    removeBtn.addEventListener('click', async () => {
      if (!confirming) {
        confirming = true;
        removeBtn.innerHTML = '<i class="fa-solid fa-triangle-exclamation"></i>Confirm remove';
        revertHandle = setTimeout(() => {
          confirming = false;
          removeBtn.innerHTML = '<i class="fa-solid fa-trash"></i>Remove';
        }, 4000);
        return;
      }
      clearTimeout(revertHandle);
      removeBtn.disabled = true;
      try {
        await Api.removeItem(item.id, 'delist');
        Toast.success(`${item.model_name} removed from listings.`);
        loadBrowse(state.tab);
      } catch (err) {
        Toast.error(err.message);
        removeBtn.disabled = false;
        confirming = false;
        removeBtn.innerHTML = '<i class="fa-solid fa-trash"></i>Remove';
      }
    });
    footer.appendChild(removeBtn);

    body.appendChild(footer);
    card.appendChild(body);
    return card;
  }

  /* ---------------- add item ---------------- */
  function bindAddItemForm() {
    els.typeSelect.addEventListener('change', () => applyTypeFieldVisibility());

    els.descInput.addEventListener('input', () => {
      const words = els.descInput.value.trim().split(/\s+/).filter(Boolean).length;
      els.descCount.textContent = `${words}/${MAX_DESC_WORDS} words`;
      els.descCount.style.color = words > MAX_DESC_WORDS ? 'var(--danger)' : '';
    });

    bindModelAutocomplete(els.modelInput, els.modelSuggestions);
    els.modelInput.addEventListener('input', updateMergeBox);
    els.modelInput.addEventListener('change', updateMergeBox);

    els.imageDrop.addEventListener('click', () => {
      if (isBasic()) return goBilling();
      if (els.typeSelect.value !== 'phone') {
        Toast.warning('Images can only be added to phone-type items.');
        return;
      }
      els.imageInput.click();
    });

    els.imageInput.addEventListener('change', handleImageSelection);

    els.addForm.addEventListener('submit', submitAddItem);

    els.batchFinishBtn.addEventListener('click', finishBatch);
    els.batchDiscardBtn.addEventListener('click', discardBatch);
    els.batchCancelEditBtn.addEventListener('click', cancelBatchEdit);
    els.batchList.addEventListener('click', (e) => {
      const btn = e.target.closest('[data-batch-action]');
      if (!btn) return;
      const idx = Number(btn.closest('[data-index]').dataset.index);
      if (btn.dataset.batchAction === 'edit') editBatchItem(idx);
      if (btn.dataset.batchAction === 'remove') removeBatchItem(idx);
    });
  }

  function applyTypeFieldVisibility() {
    refreshModelsForType();
    updateMergeBox();
    if (els.typeSelect.value === '__custom__' && isBasic()) {
      els.typeSelect.value = 'other';
      return goBilling();
    }
    const isCustom = els.typeSelect.value === '__custom__';
    els.customTypeField.hidden = !isCustom;
    if (!isCustom) els.customTypeInput.value = '';

    const isPhone = els.typeSelect.value === 'phone';
    els.imageDrop.classList.toggle('is-disabled', !isPhone);
    if (!isPhone) {
      state.pendingImages = [];
      renderImagePreviews();
    }

    const isAnnouncement = els.typeSelect.value === 'announcement';
    els.stockField.hidden = isAnnouncement;
    els.manualPriceField.hidden = isAnnouncement;
    els.imagesField.hidden = isAnnouncement;
    els.stockInput.required = !isAnnouncement;

    const targetCheckboxes = Array.from(els.addForm.querySelectorAll('input[name="target"]'));
    if (isAnnouncement) {
      targetCheckboxes.forEach(cb => {
        cb.checked = cb.value === 'new';
        cb.disabled = cb.value !== 'new';
      });
      els.announcementTargetHint.hidden = false;
    } else {
      targetCheckboxes.forEach(cb => { cb.disabled = false; });
      els.announcementTargetHint.hidden = true;
    }
  }

  function handleImageSelection(e) {
    const files = Array.from(e.target.files || []);
    e.target.value = '';

    if (state.pendingImages.length + files.length > MAX_IMAGES) {
      Toast.warning(`You can attach up to ${MAX_IMAGES} images.`);
      return;
    }

    files.forEach(file => {
      if (file.size > MAX_IMAGE_BYTES) {
        Toast.error(`${file.name} is ${Math.round(file.size / 1024)}KB — each image must be under 200KB.`);
        return;
      }
      if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
        Toast.error(`${file.name} isn't a supported image type.`);
        return;
      }
      const reader = new FileReader();
      reader.onload = () => {
        const base64 = reader.result.split(',')[1];
        state.pendingImages.push({
          filename: file.name,
          contentType: file.type,
          base64,
          previewUrl: reader.result,
          size: file.size
        });
        renderImagePreviews();
      };
      reader.readAsDataURL(file);
    });
  }

  function renderImagePreviews() {
    els.imagePreviews.innerHTML = '';
    state.pendingImages.forEach((img, idx) => {
      const wrap = document.createElement('div');
      wrap.className = 'image-preview';
      const picture = document.createElement('img');
      picture.src = img.previewUrl;
      wrap.appendChild(picture);
      const removeBtn = document.createElement('button');
      removeBtn.innerHTML = '<i class="fa-solid fa-xmark"></i>';
      removeBtn.type = 'button';
      removeBtn.addEventListener('click', () => {
        state.pendingImages.splice(idx, 1);
        renderImagePreviews();
      });
      wrap.appendChild(removeBtn);
      els.imagePreviews.appendChild(wrap);
    });
  }

  const TYPE_LABELS = {
    phone: 'Phone', screen: 'Screen', screen_protector: 'Screen protector',
    pouch: 'Pouch', engine: 'Engine', sub: 'Sub', other: 'Other', announcement: 'Announcement'
  };

  /* ---- batch: items are held here until "Finish batch" ---- */
  function renderBatch() {
    const n = state.batch.length;
    els.batchIndicator.hidden = n === 0;
    els.batchIndicatorCount.textContent = String(n);
    els.batchIndicatorType.textContent = state.batchType ? (TYPE_LABELS[state.batchType] || state.batchType) : '';
    els.batchFinishBtn.disabled = n === 0;
    els.batchList.hidden = n === 0;
    els.batchList.innerHTML = '';
    state.batch.forEach((entry, idx) => {
      const row = document.createElement('div');
      row.className = 'batch-row' + (state.editingIndex === idx ? ' is-editing' : '');
      row.dataset.index = String(idx);
      const info = document.createElement('div');
      info.className = 'batch-row-info';
      const name = document.createElement('strong');
      name.textContent = entry.model_name;
      const meta = document.createElement('span');
      meta.className = 'batch-row-meta';
      const parts = [];
      if (entry.type !== 'announcement') parts.push(`${entry.stock_count} in stock`);
      if (entry.manual_price !== null) parts.push(`K${Number(entry.manual_price).toFixed(2)}`);
      parts.push(entry.target.map(t => TARGET_LABELS[t] || t).join(', '));
      if (entry.images.length) parts.push(`${entry.images.length} photo${entry.images.length === 1 ? '' : 's'}`);
      meta.textContent = parts.join(' · ');
      info.appendChild(name);
      info.appendChild(meta);
      row.appendChild(info);
      const actions = document.createElement('div');
      actions.className = 'batch-row-actions';
      const editBtn = document.createElement('button');
      editBtn.type = 'button';
      editBtn.className = 'btn btn-ghost';
      editBtn.dataset.batchAction = 'edit';
      editBtn.innerHTML = '<i class="fa-solid fa-pen"></i>Edit';
      const removeBtn = document.createElement('button');
      removeBtn.type = 'button';
      removeBtn.className = 'btn btn-remove';
      removeBtn.dataset.batchAction = 'remove';
      removeBtn.innerHTML = '<i class="fa-solid fa-xmark"></i>Remove';
      actions.appendChild(editBtn);
      actions.appendChild(removeBtn);
      row.appendChild(actions);
      els.batchList.appendChild(row);
    });
    els.batchCancelEditBtn.hidden = state.editingIndex === null;
    els.addItemSubmitBtn.innerHTML = state.editingIndex !== null
      ? '<i class="fa-solid fa-check"></i>Save change to batch'
      : '<i class="fa-solid fa-plus"></i>Add to batch';
  }

  function resetAddFormFields() {
    els.modelInput.value = '';
    if (document.getElementById('mergeExisting')) document.getElementById('mergeExisting').checked = false;
    els.descInput.value = '';
    els.descCount.textContent = `0/${MAX_DESC_WORDS} words`;
    els.stockInput.value = '';
    els.priceInput.value = '';
    els.addForm.querySelectorAll('input[name="target"]').forEach(cb => { cb.checked = false; });
    state.pendingImages = [];
    renderImagePreviews();
    applyTypeFieldVisibility();
  }

  function editBatchItem(idx) {
    const entry = state.batch[idx];
    if (!entry) return;
    state.editingIndex = idx;
    const known = Array.from(els.typeSelect.options).some(o => o.value === entry.type);
    if (known) {
      els.typeSelect.value = entry.type;
      els.customTypeInput.value = '';
    } else {
      els.typeSelect.value = '__custom__';
      els.customTypeInput.value = entry.type;
    }
    applyTypeFieldVisibility();
    els.modelInput.value = entry.model_name;
    if (document.getElementById('mergeExisting')) document.getElementById('mergeExisting').checked = !!entry.merge_existing;
    els.descInput.value = entry.description || '';
    const words = els.descInput.value.trim().split(/\s+/).filter(Boolean).length;
    els.descCount.textContent = `${words}/${MAX_DESC_WORDS} words`;
    els.stockInput.value = entry.type === 'announcement' ? '' : String(entry.stock_count);
    els.priceInput.value = entry.manual_price !== null ? String(entry.manual_price) : '';
    els.addForm.querySelectorAll('input[name="target"]').forEach(cb => {
      if (!cb.disabled) cb.checked = entry.target.includes(cb.value);
    });
    state.pendingImages = entry.images.slice();
    renderImagePreviews();
    renderBatch();
    els.modelInput.focus();
    els.addForm.scrollIntoView({ behavior: 'smooth', block: 'center' });
  }

  function cancelBatchEdit() {
    state.editingIndex = null;
    resetAddFormFields();
    renderBatch();
  }

  function removeBatchItem(idx) {
    state.batch.splice(idx, 1);
    if (state.editingIndex === idx) {
      state.editingIndex = null;
      resetAddFormFields();
    } else if (state.editingIndex !== null && state.editingIndex > idx) {
      state.editingIndex -= 1;
    }
    if (!state.batch.length) state.batchType = null;
    renderBatch();
  }

  function discardBatch() {
    if (!state.batch.length) return;
    state.batch = [];
    state.batchType = null;
    state.editingIndex = null;
    resetAddFormFields();
    renderBatch();
    Toast.info('Batch discarded. Nothing was saved.');
  }

  async function finishBatch() {
    if (!state.batch.length) return;
    if (state.editingIndex !== null) {
      return Toast.warning('Save or cancel the item you are editing before finishing the batch.');
    }
    els.batchFinishBtn.disabled = true;
    let saved = 0;
    try {
      while (state.batch.length) {
        const entry = state.batch[0];
        const uploadedImages = [];
        for (const img of entry.images) {
          const result = await Api.uploadImage(img.filename, img.contentType, img.base64);
          uploadedImages.push({ url: result.url, bucket: result.bucket, path: result.path, size: result.size });
        }
        await Api.addItem({
          type: entry.type,
          model_name: entry.model_name,
          description: entry.description || undefined,
          stock_count: entry.stock_count,
          target: entry.target,
          images: uploadedImages,
          manual_price: entry.manual_price,
          merge_existing: entry.merge_existing
        });
        state.batch.shift();
        saved += 1;
        renderBatch();
      }
      state.batchType = null;
      Toast.success(`Batch saved — ${saved} item${saved === 1 ? '' : 's'} added.`);
      resetAddFormFields();
    } catch (err) {
      Toast.error(`Stopped at "${state.batch[0] ? state.batch[0].model_name : 'item'}": ${err.message}. The remaining items are still in the batch.`);
    } finally {
      renderBatch();
    }
  }

  /* Ask the admin (main account only) whether a new custom type should be
     permanently added to every branch's dropdown. Yes/No, never a popup. */
  function offerCustomType(name) {
    const known = Array.from(els.typeSelect.options).some(o => o.value.toLowerCase() === name.toLowerCase());
    if (known) return;
    els.customTypePromptText.textContent = `Add "${name}" permanently to the item type list for all stores?`;
    els.customTypePrompt.hidden = false;
    els.customTypeYes.onclick = async () => {
      els.customTypeYes.disabled = true;
      try {
        await Api.addCustomType(name);
        Toast.success(`"${name}" added to the type list.`);
        await loadCustomTypes();
      } catch (err) {
        Toast.error(err.message);
      } finally {
        els.customTypeYes.disabled = false;
        els.customTypePrompt.hidden = true;
      }
    };
    els.customTypeNo.onclick = () => { els.customTypePrompt.hidden = true; };
  }

  async function submitAddItem(e) {
    e.preventDefault();

    const usingCustomType = els.typeSelect.value === '__custom__';
    const type = usingCustomType ? els.customTypeInput.value.trim() : els.typeSelect.value;
    const isAnnouncement = type === 'announcement';

    const model_name = els.modelInput.value.trim();
    const description = els.descInput.value.trim();
    const stock_count = isAnnouncement ? 0 : Number(els.stockInput.value);
    const manualPriceRaw = els.priceInput.value.trim();
    const manual_price = isAnnouncement ? null : (manualPriceRaw ? Number(manualPriceRaw) : null);
    const target = isAnnouncement
      ? ['new']
      : Array.from(els.addForm.querySelectorAll('input[name="target"]:checked')).map(cb => cb.value);

    if (!model_name) return Toast.warning('Enter a model/name for the item.');
    if (!type) return Toast.warning('Enter a custom type name, or pick one from the list.');
    if (state.batchType && state.batchType !== type && state.editingIndex === null) {
      return Toast.warning('This batch is for a different type. Finish or discard it before changing type.');
    }
    if (description.split(/\s+/).filter(Boolean).length > MAX_DESC_WORDS) {
      return Toast.warning(`Description must be ${MAX_DESC_WORDS} words or fewer.`);
    }
    if (!isAnnouncement && (!Number.isInteger(stock_count) || stock_count < 0)) {
      return Toast.warning('Stock count must be a whole number of 0 or more.');
    }
    if (target.length === 0) {
      return Toast.warning('Select at least one place to list this item: Stock, New, and/or Misc.');
    }
    if (state.pendingImages.length > 0 && type !== 'phone') {
      return Toast.warning('Images can only be attached to phone-type items.');
    }

    const entry = {
      type,
      model_name,
      description,
      stock_count,
      target,
      manual_price,
      images: state.pendingImages.slice(),
      merge_existing: isAnnouncement ? undefined : !!(document.getElementById('mergeExisting') && document.getElementById('mergeExisting').checked && !document.getElementById('mergeExisting').disabled)
    };

    if (state.editingIndex !== null) {
      state.batch[state.editingIndex] = entry;
      state.editingIndex = null;
      Toast.success('Batch item updated. It will be saved when you finish the batch.');
    } else {
      state.batch.push(entry);
      state.batchType = type;
      Toast.success(`${model_name} added to the batch.`);
      if (usingCustomType && Api.getBranch() === 'main') offerCustomType(type);
    }
    resetAddFormFields();
    renderBatch();
    els.modelInput.focus();
  }

  /* ---------------- model autocomplete ---------------- */
  async function loadModelsForAutocomplete() {
    try {
      const reply = await Api.listModels();
      state.modelPairs = Array.isArray(reply && reply.pairs) ? reply.pairs : [];
      state.models = [];
      refreshModelsForType();
    } catch { /* non-fatal, autocomplete just stays empty */ }
    try {
      // Stock this branch already holds for each model (its own rows only).
      const { items } = await Api.listManageItems();
      state.modelTotals = new Map();
      items.filter(i => i.editable !== false).forEach(i => {
        const key = modelKey(i.type, i.model_name);
        state.modelTotals.set(key, (state.modelTotals.get(key) || 0) + Number(i.stock_count || 0));
      });
    } catch { /* non-fatal: the box stays disabled until totals load */ }
    updateMergeBox();
  }

  /* The checkbox is enabled only when the typed model already has stock here.
     Announcements never use it. */
  function modelKey(type, model) {
    return `${String(type || '').trim().toLowerCase()}|${String(model || '').trim().toLowerCase()}`;
  }

  /* Type first: the model field is locked until a type is chosen, and then
     offers only the models that already sit under that type. A brand-new
     name is still allowed under the chosen type. */
  function refreshModelsForType() {
    const type = els.typeSelect.value;
    if (!type || type === '__custom__') {
      state.models = [];
    } else {
      state.models = Array.from(new Set((state.modelPairs || [])
        .filter(p => String(p.type).toLowerCase() === type.toLowerCase())
        .map(p => p.model))).sort((a, b) => a.localeCompare(b));
    }
    if (els.modelInput) {
      els.modelInput.disabled = !type;
      els.modelInput.placeholder = type ? 'Type a model under this type' : 'Choose a type first';
      if (!type) els.modelInput.value = '';
    }
  }

  function updateMergeBox() {
    const box = document.getElementById('mergeExisting');
    const hint = document.getElementById('mergeHint');
    const field = document.getElementById('mergeField');
    if (!box || !field) return;
    const isAnnouncement = els.typeSelect.value === 'announcement';
    field.hidden = isAnnouncement;
    const key = modelKey(els.typeSelect.value, els.modelInput.value);
    const total = (state.modelTotals && state.modelTotals.get(key)) || 0;
    const enabled = !isAnnouncement && total > 0;
    box.disabled = !enabled;
    if (!enabled) box.checked = false;
    if (!els.typeSelect.value) {
      hint.textContent = 'Choose a type first.';
    } else if (!els.modelInput.value.trim()) {
      hint.textContent = 'Type a model name to see its current stock under this type.';
    } else if (total > 0) {
      hint.textContent = `${els.modelInput.value.trim()} has ${total} in stock here. Tick to add to that total; leave unticked for a separate new item.`;
    } else {
      hint.textContent = 'This model has no stock here yet, so it is added as a new item.';
    }
  }

  function bindModelAutocomplete(input, list) {
    input.addEventListener('input', () => {
      const q = input.value.trim().toLowerCase();
      list.innerHTML = '';
      if (!q) { list.classList.remove('is-open'); return; }
      const matches = state.models.filter(m => m.toLowerCase().includes(q)).slice(0, 8);
      if (!matches.length) { list.classList.remove('is-open'); return; }
      matches.forEach(m => {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.textContent = m;
        btn.addEventListener('click', () => {
          input.value = m;
          list.classList.remove('is-open');
          input.dispatchEvent(new Event('change'));
        });
        list.appendChild(btn);
      });
      list.classList.add('is-open');
    });

    document.addEventListener('click', (e) => {
      if (!list.contains(e.target) && e.target !== input) list.classList.remove('is-open');
    });
  }

  /* ---------------- pricing ---------------- */
  function bindPricingForm() {
    bindModelAutocomplete(els.pricingModel, els.pricingModelSuggestions);

    els.pricingForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      const model_name = els.pricingModel.value.trim();
      const price = Number(els.pricingPrice.value);

      if (!model_name) return Toast.warning('Enter a model name to price.');
      if (isNaN(price) || price < 0) return Toast.warning('Enter a valid price.');

      const btn = els.pricingForm.querySelector('button[type="submit"]');
      btn.disabled = true;
      try {
        await Api.setPricing(model_name, price);
        Toast.success(`Price saved for ${model_name}.`);
        els.pricingForm.reset();
        els.pricingSubmitLabel.textContent = 'Save price';
        state.editingModel = null;
        loadPricing();
        loadModelsForAutocomplete();
      } catch (err) {
        Toast.error(err.message);
      } finally {
        btn.disabled = false;
      }
    });
  }

  let pricingCache = [];

  async function loadPricing() {
    els.pricingTableBody.innerHTML = `<tr><td colspan="3">Loading…</td></tr>`;
    try {
      const { pricing } = await Api.listPricing();
      pricingCache = pricing;
      if (dashBars.pricing) dashBars.pricing.setTypes(pricing);
      dashView('pricing');
    } catch (err) {
      els.pricingTableBody.innerHTML = `<tr><td colspan="3">${escapeText(err.message)}</td></tr>`;
    }
  }

  function renderPricingTable(rows, isFiltered = false) {
    els.pricingTableBody.innerHTML = '';
    if (!rows.length) {
      els.pricingTableBody.innerHTML = isFiltered
        ? '<tr><td colspan="3">No matches for that search.</td></tr>'
        : '<tr><td colspan="3">No model prices set yet.</td></tr>';
      return;
    }
    rows.forEach(row => {
      const tr = document.createElement('tr');

      const modelTd = document.createElement('td');
      modelTd.textContent = row.model_name;
      tr.appendChild(modelTd);

      const priceTd = document.createElement('td');
      priceTd.className = 'price';
      priceTd.textContent = `K${Number(row.price).toFixed(2)}`;
      tr.appendChild(priceTd);

      const actionTd = document.createElement('td');
      const editBtn = document.createElement('button');
      editBtn.className = 'btn btn-ghost';
      editBtn.innerHTML = '<i class="fa-solid fa-pen"></i>Edit';
      editBtn.addEventListener('click', () => {
        els.pricingModel.value = row.model_name;
        els.pricingPrice.value = row.price;
        els.pricingSubmitLabel.textContent = 'Update price';
        els.pricingModel.focus();
      });
      actionTd.appendChild(editBtn);
      tr.appendChild(actionTd);

      els.pricingTableBody.appendChild(tr);
    });
  }

  /* ---------------- inbox ---------------- */
  let inboxSuggestionsCache = [];
  let inboxAlertsCache = [];

  /* ---- unread badge ----
     Counts what arrived since the Inbox was last opened. Low-stock alerts
     count as one notification however many items are low. */
  function seenKey() { return 'an_inbox_seen_' + (Api.getBranch() || 'none'); }
  function markInboxSeen() {
    localStorage.setItem(seenKey(), String(Date.now()));
    if (els.inboxBadge) els.inboxBadge.hidden = true;
  }
  async function refreshInboxBadge() {
    if (!els.inboxBadge || !Api.getToken()) return;
    const since = Number(localStorage.getItem(seenKey()) || 0);
    let count = 0;
    try {
      if (Api.getBranch() === 'main') {
        const [{ requests }, { suggestions, alerts }] = await Promise.all([Api.listSignupRequests(), Api.listSuggestions()]);
        count += requests.filter(r => r.status === 'pending' && Date.parse(r.created_at) > since).length;
        count += suggestions.filter(s => Date.parse(s.created_at) > since).length;
        if (alerts.length) count += 1;
      } else if (/^[mb]_/.test(Api.getBranch() || '')) {
        const { messages } = await Api.listMyMessages();
        count += messages.filter(m => Date.parse(m.created_at) > since).length;
        const { alerts } = await Api.listSuggestions();
        if (alerts.length) count += 1;
      }
    } catch { /* badge is best-effort */ }
    els.inboxBadge.textContent = count > 99 ? '99+' : String(count);
    els.inboxBadge.hidden = count === 0 || state.tab === 'inbox';
  }

  async function loadInbox() {
    markInboxSeen();
    els.inboxList.innerHTML = '<div class="empty-state"><i class="fa-solid fa-spinner fa-spin"></i>Loading…</div>';
    loadSignupRequests();
    loadClientMessages();
    loadSales();
    try {
      const { suggestions, alerts } = await Api.listSuggestions();
      inboxSuggestionsCache = suggestions;
      inboxAlertsCache = alerts;
      renderInbox(suggestions, alerts);
    } catch (err) {
      els.inboxList.innerHTML = `<div class="empty-state">${escapeText(err.message)}</div>`;
    }
  }

  /* Signup requests only exist for the main (admin) dashboard. Other
     branches never see this section. Every value is written with
     textContent so a name typed on the signup form can never run. */
  async function loadSignupRequests() {
    if (Api.getBranch() !== 'main') {
      els.signupSection.hidden = true;
      els.merchantsSection.hidden = true;
      if (els.branchesSection) els.branchesSection.hidden = true;
      return;
    }
    loadMerchants();
    loadBranches();
    try {
      const { requests } = await Api.listSignupRequests();
      renderSignupRequests(requests);
    } catch (err) {
      els.signupSection.hidden = false;
      els.signupList.textContent = err.message;
    }
  }

  async function loadMerchants() {
    els.merchantsSection.hidden = false;
    try {
      const { merchants } = await Api.listMerchants();
      renderMerchants(merchants);
    } catch (err) {
      els.merchantsList.textContent = err.message;
    }
  }

  const selectedMerchantIds = new Set();

  function renderMerchants(merchants) {
    els.merchantsList.innerHTML = '';
    if (!merchants.length) {
      const empty = document.createElement('div');
      empty.className = 'empty-state';
      empty.textContent = 'No client accounts yet.';
      els.merchantsList.appendChild(empty);
      return;
    }
    merchants.forEach(m => {
      const row = document.createElement('div');
      row.className = 'inbox-item merchant-row';
      const pick = document.createElement('input');
      pick.type = 'checkbox';
      pick.className = 'manage-select-checkbox';
      pick.checked = selectedMerchantIds.has(m.id);
      pick.setAttribute('aria-label', `Select ${m.business_name} for a message`);
      pick.addEventListener('change', () => {
        if (pick.checked) selectedMerchantIds.add(m.id); else selectedMerchantIds.delete(m.id);
        updateComposeCount();
      });
      const text = document.createElement('div');
      text.className = 'inbox-text';
      const title = document.createElement('strong');
      title.textContent = `${m.business_name} — ${m.first_name} ${m.last_name}`;
      const meta = document.createElement('div');
      meta.className = 'inbox-meta';
      const renews = m.current_period_end ? ` · renews ${new Date(m.current_period_end).toLocaleDateString()}` : '';
      meta.textContent = `${m.email} · ${m.whatsapp} · ${m.status}${renews}`;
      text.appendChild(title);
      text.appendChild(meta);
      if (m.status === 'closed' && m.fee_owed_cents > 0) {
        const fee = document.createElement('div');
        fee.className = 'merchant-fee';
        fee.textContent = `Activation fee owed: $${(m.fee_owed_cents / 100).toFixed(2)}`;
        text.appendChild(fee);
      }
      const controls = document.createElement('div');
      controls.className = 'merchant-plan-controls';
      const sel = document.createElement('select');
      sel.setAttribute('aria-label', `Plan for ${m.business_name}`);
      [['basic|monthly', 'Basic — monthly'], ['premium|monthly', 'Premium — monthly'], ['premium|yearly', 'Premium — yearly']].forEach(([v, label]) => {
        const o = document.createElement('option');
        o.value = v; o.textContent = label;
        if (v === `${m.plan}|${m.billing}`) o.selected = true;
        sel.appendChild(o);
      });
      const save = document.createElement('button');
      save.type = 'button';
      save.className = 'btn btn-ghost';
      save.textContent = 'Save plan';
      save.addEventListener('click', async () => {
        const [plan, billing] = sel.value.split('|');
        save.disabled = true;
        try {
          await Api.setMerchantPlan(m.id, plan, billing);
          Toast.success(`${m.business_name} is now on ${plan === 'premium' ? 'Premium' : 'Basic'}.`);
          loadMerchants();
        } catch (err) { Toast.error(err.message); save.disabled = false; }
      });
      controls.appendChild(sel);
      controls.appendChild(save);
      controls.appendChild(statusButton(m));
      row.appendChild(pick);
      row.appendChild(text);
      row.appendChild(controls);
      els.merchantsList.appendChild(row);
    });
    updateComposeCount();
  }

  /* Suspend / unsuspend with an explicit yes/no. Reinstating a closed account
     asks the admin to confirm the activation fee has been paid. */
  function statusButton(m) {
    const wrap = document.createElement('span');
    wrap.className = 'status-confirm';
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = m.status === 'active' ? 'btn btn-remove' : 'btn btn-primary';
    btn.textContent = m.status === 'active' ? 'Suspend' : 'Unsuspend';
    // The confirmation lives in its own box, so cancelling only removes the
    // question and the button stays in place for another try.
    let confirmBox = null;
    const closeConfirm = () => {
      if (confirmBox) confirmBox.remove();
      confirmBox = null;
      btn.hidden = false;
    };
    btn.addEventListener('click', () => {
      closeConfirm();
      btn.hidden = true;
      confirmBox = document.createElement('span');
      confirmBox.className = 'confirm-box';
      const question = document.createElement('span');
      question.className = 'confirm-question';
      if (m.status === 'active') {
        question.textContent = `Suspend ${m.business_name}? The 48-day countdown starts now.`;
      } else if (m.status === 'closed') {
        question.textContent = `Reinstate ${m.business_name}? Confirm the $${((m.fee_owed_cents || 0) / 100).toFixed(2)} activation fee has been paid.`;
      } else {
        question.textContent = `Unsuspend ${m.business_name}?`;
      }
      const yes = document.createElement('button');
      yes.type = 'button';
      yes.className = 'btn btn-primary';
      yes.textContent = 'Yes';
      const no = document.createElement('button');
      no.type = 'button';
      no.className = 'btn btn-ghost';
      no.textContent = 'No';
      no.addEventListener('click', closeConfirm);
      yes.addEventListener('click', async () => {
        yes.disabled = true; no.disabled = true;
        try {
          const action = m.status === 'active' ? 'suspend' : 'unsuspend';
          await Api.setMerchantStatus(m.id, action, m.status === 'closed');
          Toast.success(action === 'suspend' ? `${m.business_name} suspended.` : `${m.business_name} is active again.`);
          loadMerchants();
        } catch (err) {
          Toast.error(err.message);
          yes.disabled = false; no.disabled = false;
          closeConfirm();
        }
      });
      confirmBox.appendChild(question);
      confirmBox.appendChild(yes);
      confirmBox.appendChild(no);
      wrap.appendChild(confirmBox);
    });
    wrap.appendChild(btn);
    return wrap;
  }

  /* Admin: message the selected client accounts. */
  function updateComposeCount() {
    if (!els.composeCount) return;
    const n = selectedMerchantIds.size;
    els.composeCount.textContent = `${n} selected`;
    els.composeSend.disabled = n === 0;
  }

  function bindCompose() {
    els.composeSend = document.getElementById('composeSend');
    els.composeCount = document.getElementById('composeCount');
    els.composeText = document.getElementById('composeText');
    if (!els.composeSend) return;
    els.composeSend.addEventListener('click', async () => {
      const body = els.composeText.value.trim();
      if (!body) return Toast.warning('Write a message first.');
      if (selectedMerchantIds.size === 0) return Toast.warning('Select at least one client.');
      els.composeSend.disabled = true;
      try {
        const { sent } = await Api.sendMessage(Array.from(selectedMerchantIds), body);
        Toast.success(`Message sent to ${sent} client${sent === 1 ? '' : 's'}.`);
        els.composeText.value = '';
        selectedMerchantIds.clear();
        loadMerchants();
      } catch (err) {
        Toast.error(err.message);
      } finally {
        updateComposeCount();
      }
    });
  }

  /* Client view: their own messages from All Needs. */
  async function loadClientMessages() {
    els.messagesSection = document.getElementById('messagesSection');
    els.messagesList = document.getElementById('messagesList');
    if (!els.messagesSection) return;
    if (Api.getBranch() === 'main' || !String(Api.getBranch() || '').match(/^[mb]_/)) {
      els.messagesSection.hidden = true;
      return;
    }
    els.messagesSection.hidden = false;
    try {
      const { messages } = await Api.listMyMessages();
      els.messagesList.innerHTML = '';
      if (!messages.length) {
        const empty = document.createElement('div');
        empty.className = 'empty-state';
        empty.textContent = 'No messages from All Needs.';
        els.messagesList.appendChild(empty);
        return;
      }
      const labels = { renewal_due: 'Renewal reminder', expired: 'Subscription expired', admin: 'Message from All Needs', notice: 'Notice' };
      messages.forEach(msg => {
        const row = document.createElement('div');
        row.className = 'inbox-item';
        const text = document.createElement('div');
        text.className = 'inbox-text';
        const kind = document.createElement('strong');
        kind.textContent = labels[msg.kind] || 'Message';
        const body = document.createElement('div');
        body.textContent = msg.body;
        const when = document.createElement('div');
        when.className = 'inbox-meta';
        when.textContent = new Date(msg.created_at).toLocaleString();
        text.appendChild(kind); text.appendChild(body); text.appendChild(when);
        row.appendChild(text);
        els.messagesList.appendChild(row);
      });
    } catch (err) {
      els.messagesList.textContent = err.message;
    }
  }

  /* Approve a pending signup. The password comes back once; it is shown
     in this card only, with a copy button, and is never stored in the
     browser. Written with textContent throughout. */
  function showApprovedPassword(card, result) {
    const box = document.createElement('div');
    box.className = 'approved-box';
    const intro = document.createElement('div');
    intro.textContent = `Account created: ${result.merchant_id}. Copy this password now — it will not be shown again.`;
    const pw = document.createElement('code');
    pw.className = 'approved-password';
    pw.textContent = result.password;
    const copy = document.createElement('button');
    copy.type = 'button';
    copy.className = 'btn btn-ghost';
    copy.innerHTML = '<i class="fa-solid fa-copy"></i>Copy password';
    copy.addEventListener('click', async () => {
      try { await navigator.clipboard.writeText(result.password); copy.textContent = 'Copied'; }
      catch { copy.textContent = 'Copy failed — select and copy manually'; }
    });
    const note = document.createElement('div');
    note.className = 'inbox-meta';
    note.textContent = `Send the login to ${result.email} by email (see EMAIL_DRAFTS.md).`;
    box.appendChild(intro);
    box.appendChild(pw);
    box.appendChild(copy);
    box.appendChild(note);
    card.appendChild(box);
  }

  function renderSignupRequests(requests) {
    els.signupList.innerHTML = '';
    els.signupSection.hidden = false;
    if (!requests.length) {
      const empty = document.createElement('div');
      empty.className = 'empty-state';
      empty.textContent = 'No signup requests in the last 30 days.';
      els.signupList.appendChild(empty);
      return;
    }
    requests.forEach(r => {
      const d = r.data || {};
      const row = document.createElement('div');
      row.className = 'inbox-item is-signup';
      const text = document.createElement('div');
      text.className = 'inbox-text';
      const title = document.createElement('strong');
      title.textContent = `${d.business_name || 'Unnamed business'} — ${d.first_name || ''} ${d.last_name || ''}`.trim();
      const lines = [
        `Plan: ${d.plan === 'premium' ? 'Premium' : 'Basic'} · ${d.billing === 'yearly' ? 'yearly' : 'monthly'}`,
        `Payment: ${d.payment_method === 'airtel' ? 'Airtel Money' : 'MTN Mobile Money'}`,
        `Branches: ${d.branches || 1}${d.connect_branches ? ' (to be connected)' : ''}`,
        `WhatsApp: ${d.whatsapp || '—'} · Email: ${d.email || '—'}`,
        `Reference: ${r.reference} · ${new Date(r.created_at).toLocaleString()}`
      ];
      text.appendChild(title);
      lines.forEach(line => {
        const div = document.createElement('div');
        div.className = 'inbox-meta';
        div.textContent = line;
        text.appendChild(div);
      });
      const isUpgrade = d.kind === 'upgrade';
      if (isUpgrade) {
        title.textContent = `Plan change — ${d.business_name || 'client'}`;
      }
      const nameLabel = document.createElement('label');
      nameLabel.className = 'field-label';
      nameLabel.textContent = 'Login name (business or branch name)';
      const nameInput = document.createElement('input');
      nameInput.type = 'text';
      nameInput.maxLength = 60;
      nameInput.value = d.business_name || '';
      nameInput.setAttribute('aria-label', 'Login name for this account');
      const businessInput = document.createElement('input');
      businessInput.type = 'text';
      businessInput.maxLength = 80;
      businessInput.value = d.business_name || '';
      businessInput.setAttribute('aria-label', 'Business name');
      const fieldsBox = document.createElement('div');
      fieldsBox.className = 'approve-fields';
      fieldsBox.appendChild(nameLabel);
      fieldsBox.appendChild(nameInput);
      fieldsBox.appendChild(businessInput);
      if (!isUpgrade) text.appendChild(fieldsBox);
      const approve = document.createElement('button');
      approve.type = 'button';
      approve.className = 'btn btn-primary';
      approve.innerHTML = isUpgrade ? '<i class="fa-solid fa-arrow-up"></i>Confirm payment and change plan' : '<i class="fa-solid fa-user-check"></i>Create account';
      approve.addEventListener('click', async () => {
        approve.disabled = true;
        try {
          const result = await Api.approveSignup(r.id, nameInput.value.trim(), businessInput.value.trim());
          if (result.upgraded) { approve.remove(); row.appendChild(Object.assign(document.createElement('div'), { className: 'inbox-meta', textContent: `Plan changed to ${result.plan} (${result.billing}).` })); Toast.success('Plan changed.'); loadMerchants(); return; }
          approve.remove();
          showApprovedPassword(row, result);
          Toast.success('Account created. Copy the password before leaving this page.');
          loadMerchants();
        } catch (err) {
          Toast.error(err.message);
          approve.disabled = false;
        }
      });
      if (r.status === 'approved') {
        approve.disabled = true;
        approve.textContent = 'Already approved';
      }
      row.appendChild(text);
      row.appendChild(approve);
      els.signupList.appendChild(row);
    });
  }

  function renderInbox(suggestions, alerts, isFiltered = false) {
    els.inboxList.innerHTML = '';

    if (!suggestions.length && !alerts.length) {
      els.inboxList.innerHTML = isFiltered
        ? '<div class="empty-state"><i class="fa-solid fa-magnifying-glass"></i>No matches for that search.</div>'
        : '<div class="empty-state"><i class="fa-solid fa-inbox"></i>Nothing here yet.</div>';
      return;
    }

    alerts.forEach(alert => {
      const row = document.createElement('div');
      row.className = 'inbox-item is-alert';
      row.innerHTML = `<i class="fa-solid fa-triangle-exclamation inbox-icon"></i>`;
      const text = document.createElement('div');
      text.className = 'inbox-text';
      text.textContent = alert.message;
      row.appendChild(text);
      els.inboxList.appendChild(row);
    });

    suggestions.forEach(s => {
      const row = document.createElement('div');
      row.className = 'inbox-item';
      row.innerHTML = `<i class="fa-solid fa-comment-dots inbox-icon"></i>`;
      const wrap = document.createElement('div');
      wrap.className = 'inbox-text';

      const msg = document.createElement('div');
      msg.textContent = s.message;
      wrap.appendChild(msg);

      if (s.contact) {
        const contact = document.createElement('div');
        contact.className = 'inbox-contact';
        contact.textContent = `Contact: ${s.contact}`;
        wrap.appendChild(contact);
      }

      const meta = document.createElement('div');
      meta.className = 'inbox-meta';
      meta.textContent = new Date(s.created_at).toLocaleString();
      wrap.appendChild(meta);

      row.appendChild(wrap);
      els.inboxList.appendChild(row);
    });
  }

  /* ---------------- manage (stock control) ---------------- */
  const TARGET_LABELS = { stock: 'Stock', new: 'New', misc: 'Misc' };
  let manageItemsCache = [];

  function bindManageTable() {
    // Delegated listeners — rows are rebuilt on every load.
    els.manageTableBody.addEventListener('input', (e) => {
      if (!e.target.matches('.manage-stock-input')) return;
      const row = e.target.closest('tr');
      const original = Number(row.dataset.originalStock);
      const updateBtn = row.querySelector('.manage-update-btn');
      const value = Number(e.target.value);
      updateBtn.disabled = !(Number.isInteger(value) && value >= 0 && value !== original);
    });

    els.manageTableBody.addEventListener('click', async (e) => {
      const checkbox = e.target.closest('.manage-select-checkbox');
      if (checkbox) {
        const id = checkbox.closest('tr').dataset.id;
        if (checkbox.checked) state.selectedManageIds.add(id);
        else state.selectedManageIds.delete(id);
        checkbox.closest('tr').classList.toggle('is-selected', checkbox.checked);
        updateBatchBar();
        return;
      }

      const btn = e.target.closest('.manage-update-btn');
      if (!btn || btn.disabled) return;

      const row = btn.closest('tr');
      const input = row.querySelector('.manage-stock-input');
      const value = Number(input.value);
      const id = row.dataset.id;
      const name = row.dataset.name;

      if (!Number.isInteger(value) || value < 0) {
        Toast.warning('Enter a whole number of 0 or more.');
        return;
      }

      btn.disabled = true;
      btn.textContent = 'Saving…';
      try {
        await Api.updateStock(id, value);
        row.dataset.originalStock = String(value);
        btn.textContent = 'Update';
        Toast.success(value === 0
          ? `${name} set to 0 — pulled from Stock/New/Misc until restocked.`
          : `${name} updated to ${value} in stock.`);
      } catch (err) {
        Toast.error(err.message);
        btn.disabled = false;
        btn.textContent = 'Update';
      }
    });

    els.manageSelectToggle.addEventListener('click', () => {
      if (state.selectMode) exitSelectMode();
      else enterSelectMode();
    });

    els.batchRemoveBtn.addEventListener('click', handleBatchRemove);
    els.batchPriceBtn.addEventListener('click', openBatchPriceModal);
    els.batchPriceCancel.addEventListener('click', () => els.batchPriceModal.classList.remove('is-open'));
    els.batchPriceForm.addEventListener('submit', handleBatchPriceSubmit);
  }

  function enterSelectMode() {
    state.selectMode = true;
    state.selectedManageIds.clear();
    els.manageSelectToggle.innerHTML = '<i class="fa-solid fa-xmark"></i>Cancel';
    els.manageSelectHeadCell.hidden = false;
    dashView('manage');
    updateBatchBar();
  }

  function exitSelectMode() {
    state.selectMode = false;
    state.selectedManageIds.clear();
    if (els.manageSelectToggle) els.manageSelectToggle.innerHTML = '<i class="fa-solid fa-square-check"></i>Select more';
    if (els.manageSelectHeadCell) els.manageSelectHeadCell.hidden = true;
    if (els.manageBatchBar) els.manageBatchBar.hidden = true;
    if (manageItemsCache.length) dashView('manage');
  }

  function updateBatchBar() {
    const count = state.selectedManageIds.size;
    els.manageBatchBar.hidden = count === 0;
    els.manageSelectedCount.textContent = `${count} selected`;
  }

  async function handleBatchRemove() {
    const ids = Array.from(state.selectedManageIds);
    if (!ids.length) return;

    if (els.batchRemoveBtn.dataset.confirming !== 'true') {
      els.batchRemoveBtn.dataset.confirming = 'true';
      els.batchRemoveBtn.innerHTML = '<i class="fa-solid fa-triangle-exclamation"></i>Confirm remove';
      setTimeout(() => {
        if (els.batchRemoveBtn.dataset.confirming === 'true') {
          els.batchRemoveBtn.dataset.confirming = 'false';
          els.batchRemoveBtn.innerHTML = '<i class="fa-solid fa-trash"></i>Remove selected';
        }
      }, 4000);
      return;
    }

    els.batchRemoveBtn.dataset.confirming = 'false';
    els.batchRemoveBtn.disabled = true;
    try {
      await Api.batchRemoveItems(ids);
      Toast.success(`${ids.length} item${ids.length === 1 ? '' : 's'} removed from Stock/New/Misc.`);
      exitSelectMode();
      loadManage();
    } catch (err) {
      Toast.error(err.message);
    } finally {
      els.batchRemoveBtn.disabled = false;
      els.batchRemoveBtn.innerHTML = '<i class="fa-solid fa-trash"></i>Remove selected';
    }
  }

  function openBatchPriceModal() {
    if (isBasic()) return goBilling();
    if (!state.selectedManageIds.size) return;
    const models = selectedModelNames();
    els.batchPriceModalCount.textContent = `Apply one price to ${models.length} model${models.length === 1 ? '' : 's'} across ${state.selectedManageIds.size} selected item${state.selectedManageIds.size === 1 ? '' : 's'}.`;
    els.batchPriceInput.value = '';
    els.batchPriceModal.classList.add('is-open');
    els.batchPriceInput.focus();
  }

  function selectedModelNames() {
    const ids = state.selectedManageIds;
    return Array.from(new Set(manageItemsCache.filter(i => ids.has(i.id)).map(i => i.model_name)));
  }

  async function handleBatchPriceSubmit(e) {
    e.preventDefault();
    const price = Number(els.batchPriceInput.value);
    if (isNaN(price) || price < 0) {
      Toast.warning('Enter a valid price.');
      return;
    }
    const models = selectedModelNames();
    if (!models.length) return;

    const btn = els.batchPriceForm.querySelector('button[type="submit"]');
    btn.disabled = true;
    try {
      await Api.batchSetPricing(models, price);
      Toast.success(`Price set to K${price.toFixed(2)} for ${models.length} model${models.length === 1 ? '' : 's'}.`);
      els.batchPriceModal.classList.remove('is-open');
      exitSelectMode();
      loadManage();
    } catch (err) {
      Toast.error(err.message);
    } finally {
      btn.disabled = false;
    }
  }

  async function loadManage() {
    els.manageTableBody.innerHTML = '<tr><td colspan="5">Loading…</td></tr>';
    try {
      const { items } = await Api.listManageItems();
      manageItemsCache = items;
      if (dashBars.manage) dashBars.manage.setTypes(items);
      dashView('manage');
    } catch (err) {
      els.manageTableBody.innerHTML = `<tr><td colspan="5">${escapeText(err.message)}</td></tr>`;
    }
  }

  function renderManageTable(items, isFiltered = false) {
    els.manageTableBody.innerHTML = '';
    if (!items.length) {
      els.manageTableBody.innerHTML = isFiltered
        ? '<tr><td colspan="5">No matches for that search.</td></tr>'
        : '<tr><td colspan="5">Nothing listed yet — add an item first.</td></tr>';
      return;
    }

    items.forEach(item => {
      const tr = document.createElement('tr');
      tr.dataset.id = item.id;
      tr.dataset.name = item.model_name;
      tr.dataset.originalStock = String(item.stock_count);
      if (state.selectedManageIds.has(item.id)) tr.classList.add('is-selected');

      if (state.selectMode) {
        const selectTd = document.createElement('td');
        const checkbox = document.createElement('input');
        checkbox.type = 'checkbox';
        checkbox.className = 'manage-select-checkbox';
        if (item.editable === false) checkbox.disabled = true;
        checkbox.checked = state.selectedManageIds.has(item.id);
        selectTd.appendChild(checkbox);
        tr.appendChild(selectTd);
      }

      const nameTd = document.createElement('td');
      nameTd.className = 'manage-item-name';
      nameTd.textContent = item.model_name;
      if (item.is_bulk) nameTd.appendChild(bulkTag());
      if (item.own === false && item.owner_label) {
        const tag = document.createElement('span');
        tag.className = 'owner-tag';
        tag.textContent = `From ${item.owner_label}`;
        nameTd.appendChild(tag);
      }
      tr.appendChild(nameTd);

      const typeTd = document.createElement('td');
      typeTd.className = 'manage-item-type';
      typeTd.textContent = item.type;
      tr.appendChild(typeTd);

      const targetTd = document.createElement('td');
      const chips = document.createElement('div');
      chips.className = 'manage-targets';
      (item.target || []).forEach(t => {
        const chip = document.createElement('span');
        chip.className = 'manage-target-chip';
        chip.textContent = TARGET_LABELS[t] || t;
        chips.appendChild(chip);
      });
      targetTd.appendChild(chips);
      tr.appendChild(targetTd);

      const stockTd = document.createElement('td');
      const input = document.createElement('input');
      input.type = 'number';
      input.className = 'manage-stock-input';
      input.min = '0';
      input.step = '1';
      input.value = item.stock_count;
      if (item.editable === false) input.disabled = true;
      stockTd.appendChild(input);
      tr.appendChild(stockTd);

      const actionTd = document.createElement('td');
      const updateBtn = document.createElement('button');
      updateBtn.type = 'button';
      updateBtn.className = 'manage-update-btn';
      updateBtn.textContent = 'Update';
      updateBtn.disabled = true;
      if (item.editable === false) updateBtn.textContent = 'View only';
      actionTd.appendChild(updateBtn);
      tr.appendChild(actionTd);

      els.manageTableBody.appendChild(tr);
    });
  }

  /* ---------------- sort (demand priority) ---------------- */
  const TYPE_LABEL_FALLBACK = (t) => t;
  let sortItemsCache = [];

  function bindSortTable() {
    els.sortTableBody.addEventListener('click', (e) => {
      const checkbox = e.target.closest('.manage-select-checkbox');
      if (!checkbox) return;
      const id = checkbox.closest('tr').dataset.id;
      if (checkbox.checked) state.selectedSortIds.add(id);
      else state.selectedSortIds.delete(id);
      checkbox.closest('tr').classList.toggle('is-selected', checkbox.checked);
      updateSortBatchBar();
    });

    els.sortSelectToggle.addEventListener('click', () => {
      if (state.sortSelectMode) exitSortSelectMode();
      else enterSortSelectMode();
    });

    els.sortProceedBtn.addEventListener('click', openThresholdModal);
    els.thresholdCancel.addEventListener('click', () => els.thresholdModal.classList.remove('is-open'));
    els.thresholdForm.addEventListener('submit', handleThresholdSubmit);
  }

  function enterSortSelectMode() {
    state.sortSelectMode = true;
    state.selectedSortIds.clear();
    els.sortSelectToggle.innerHTML = '<i class="fa-solid fa-xmark"></i>Cancel';
    els.sortSelectHeadCell.hidden = false;
    dashView('sort');
    updateSortBatchBar();
  }

  function exitSortSelectMode() {
    state.sortSelectMode = false;
    state.selectedSortIds.clear();
    if (els.sortSelectToggle) els.sortSelectToggle.innerHTML = '<i class="fa-solid fa-square-check"></i>Select more';
    if (els.sortSelectHeadCell) els.sortSelectHeadCell.hidden = true;
    if (els.sortBatchBar) els.sortBatchBar.hidden = true;
    if (sortItemsCache.length) dashView('sort');
  }

  function updateSortBatchBar() {
    const count = state.selectedSortIds.size;
    els.sortBatchBar.hidden = count === 0;
    els.sortSelectedCount.textContent = `${count} selected`;
  }

  function openThresholdModal() {
    if (!state.selectedSortIds.size) return;
    const ids = state.selectedSortIds;
    const models = Array.from(new Set(sortItemsCache.filter(i => ids.has(i.id)).map(i => i.model_name)));
    els.thresholdModalCount.textContent = `Applies to ${models.length} model${models.length === 1 ? '' : 's'} across ${ids.size} selected item${ids.size === 1 ? '' : 's'}.`;
    els.thresholdInput.value = '';
    els.thresholdModal.classList.add('is-open');
    els.thresholdInput.focus();
  }

  async function handleThresholdSubmit(e) {
    e.preventDefault();
    const threshold = Number(els.thresholdInput.value);
    if (!Number.isInteger(threshold) || threshold < 0) {
      Toast.warning('Enter a whole number of 0 or more.');
      return;
    }
    const ids = state.selectedSortIds;
    const models = Array.from(new Set(sortItemsCache.filter(i => ids.has(i.id)).map(i => i.model_name)));
    if (!models.length) return;

    const btn = els.thresholdForm.querySelector('button[type="submit"]');
    btn.disabled = true;
    try {
      await Api.batchSetThresholds(models, threshold);
      Toast.success(`${models.length} model${models.length === 1 ? '' : 's'} now considered low under ${threshold}.`);
      els.thresholdModal.classList.remove('is-open');
      exitSortSelectMode();
      loadSort();
    } catch (err) {
      Toast.error(err.message);
    } finally {
      btn.disabled = false;
    }
  }

  async function loadSort() {
    els.sortTableBody.innerHTML = '<tr><td colspan="5">Loading…</td></tr>';
    try {
      const { items } = await Api.listSort();
      sortItemsCache = items;
      if (dashBars.sort) dashBars.sort.setTypes(items);
      dashView('sort');
    } catch (err) {
      els.sortTableBody.innerHTML = `<tr><td colspan="5">${escapeText(err.message)}</td></tr>`;
    }
  }

  function renderSortTable(items, isFiltered = false) {
    els.sortTableBody.innerHTML = '';
    if (!items.length) {
      els.sortTableBody.innerHTML = isFiltered
        ? '<tr><td colspan="5">No matches for that search.</td></tr>'
        : '<tr><td colspan="5">Nothing listed yet — add an item first.</td></tr>';
      return;
    }

    items.forEach(item => {
      const tr = document.createElement('tr');
      tr.dataset.id = item.id;
      tr.dataset.name = item.model_name;
      if (state.selectedSortIds.has(item.id)) tr.classList.add('is-selected');

      if (state.sortSelectMode) {
        const selectTd = document.createElement('td');
        const checkbox = document.createElement('input');
        checkbox.type = 'checkbox';
        checkbox.className = 'manage-select-checkbox';
        checkbox.checked = state.selectedSortIds.has(item.id);
        selectTd.appendChild(checkbox);
        tr.appendChild(selectTd);
      }

      const nameTd = document.createElement('td');
      nameTd.className = 'manage-item-name';
      nameTd.textContent = item.model_name;
      if (item.is_bulk) nameTd.appendChild(bulkTag());
      if (item.own === false && item.owner_label) {
        const tag = document.createElement('span');
        tag.className = 'owner-tag';
        tag.textContent = `From ${item.owner_label}`;
        nameTd.appendChild(tag);
      }
      tr.appendChild(nameTd);

      const typeTd = document.createElement('td');
      typeTd.className = 'manage-item-type';
      typeTd.textContent = TYPE_LABEL_FALLBACK(item.type);
      tr.appendChild(typeTd);

      const stockTd = document.createElement('td');
      stockTd.textContent = item.stock_count;
      tr.appendChild(stockTd);

      const thresholdTd = document.createElement('td');
      thresholdTd.className = 'price';
      thresholdTd.textContent = item.low_stock_threshold;
      tr.appendChild(thresholdTd);

      els.sortTableBody.appendChild(tr);
    });
  }

  /* ---------------- create inquiry ---------------- */
  function bindInquiryModal() {
    if (!els.createInquiryBtn) return;

    els.createInquiryBtn.addEventListener('click', () => {
      els.inquiryModal.classList.add('is-open');
      els.inquirySince.focus();
    });

    els.inquiryCancel.addEventListener('click', () => {
      els.inquiryModal.classList.remove('is-open');
    });

    els.inquiryForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      const localValue = els.inquirySince.value;
      if (!localValue) {
        Toast.warning('Choose a start date & time.');
        return;
      }

      const sinceIso = new Date(localValue).toISOString();
      const btn = els.inquiryForm.querySelector('button[type="submit"]');
      btn.disabled = true;
      try {
        const { items } = await Api.exportInquiry(sinceIso);
        if (!items.length) {
          Toast.info('No depleted or low-stock items in that window.');
          return;
        }
        downloadInquiryFile(items);
        els.inquiryModal.classList.remove('is-open');
        els.inquiryForm.reset();
        Toast.success(`Inquiry generated — ${items.length} item${items.length === 1 ? '' : 's'}.`);
      } catch (err) {
        Toast.error(err.message);
      } finally {
        btn.disabled = false;
      }
    });
  }

  function downloadInquiryFile(items) {
    const lines = items.map(i => `${i.model_name}: ${i.stock_count}`);
    const blob = new Blob([lines.join('\n')], { type: 'text/plain' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    const stamp = new Date().toISOString().slice(0, 10);
    a.href = url;
    a.download = `inquiry-${stamp}.txt`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  }

  /* ---------------- gallery ---------------- */
  const GALLERY_MAX_BYTES = 500 * 1024;
  const GALLERY_DESC_MAX_WORDS = 50;
  let galleryPendingImage = null; // { filename, contentType, base64, previewUrl }

  function bindGalleryForm() {
    els.galleryDescription.addEventListener('input', () => {
      const words = els.galleryDescription.value.trim().split(/\s+/).filter(Boolean).length;
      els.galleryDescCount.textContent = `${words}/${GALLERY_DESC_MAX_WORDS} words`;
      els.galleryDescCount.style.color = words > GALLERY_DESC_MAX_WORDS ? 'var(--danger)' : '';
    });

    els.galleryImageDrop.addEventListener('click', () => (isBasic() ? goBilling() : els.galleryImageInput.click()));
    els.galleryImageInput.addEventListener('change', handleGalleryImageSelection);

    els.galleryAddForm.addEventListener('submit', submitGalleryItem);
  }

  function handleGalleryImageSelection(e) {
    const file = (e.target.files || [])[0];
    e.target.value = '';
    if (!file) return;

    if (file.size > GALLERY_MAX_BYTES) {
      Toast.error(`${file.name} is ${Math.round(file.size / 1024)}KB — the image must be under 500KB.`);
      return;
    }
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
      Toast.error(`${file.name} isn't a supported image type.`);
      return;
    }

    const reader = new FileReader();
    reader.onload = () => {
      galleryPendingImage = {
        filename: file.name,
        contentType: file.type,
        base64: reader.result.split(',')[1],
        previewUrl: reader.result
      };
      renderGalleryImagePreview();
    };
    reader.readAsDataURL(file);
  }

  function renderGalleryImagePreview() {
    els.galleryImagePreview.innerHTML = '';
    if (!galleryPendingImage) return;
    const wrap = document.createElement('div');
    wrap.className = 'image-preview';
    const img = document.createElement('img');
    img.src = galleryPendingImage.previewUrl;
    wrap.appendChild(img);
    const removeBtn = document.createElement('button');
    removeBtn.type = 'button';
    removeBtn.title = 'Remove image';
    removeBtn.innerHTML = '<i class="fa-solid fa-xmark"></i>';
    removeBtn.addEventListener('click', () => {
      galleryPendingImage = null;
      renderGalleryImagePreview();
    });
    wrap.appendChild(removeBtn);
    els.galleryImagePreview.appendChild(wrap);
  }

  async function submitGalleryItem(e) {
    e.preventDefault();
    if (isBasic()) return goBilling();

    const model_name = els.galleryModel.value.trim();
    const description = els.galleryDescription.value.trim();
    const priceRaw = els.galleryPrice.value.trim();
    const manual_price = priceRaw ? Number(priceRaw) : null;

    if (!model_name) return Toast.warning('Enter an item/model name.');
    if (description.split(/\s+/).filter(Boolean).length > GALLERY_DESC_MAX_WORDS) {
      return Toast.warning(`Description must be ${GALLERY_DESC_MAX_WORDS} words or fewer.`);
    }
    if (!galleryPendingImage) return Toast.warning('Add an image for this gallery entry.');

    els.gallerySubmitBtn.disabled = true;
    els.gallerySubmitBtn.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i>Adding…';

    try {
      const uploaded = await Api.uploadGalleryImage(galleryPendingImage.filename, galleryPendingImage.contentType, galleryPendingImage.base64);
      await Api.addGalleryItem({
        model_name,
        manual_price,
        description: description || undefined,
        image: { url: uploaded.url, bucket: uploaded.bucket, path: uploaded.path, size: uploaded.size }
      });

      Toast.success(`${model_name} added to the gallery.`);
      els.galleryAddForm.reset();
      els.galleryDescCount.textContent = `0/${GALLERY_DESC_MAX_WORDS} words`;
      galleryPendingImage = null;
      renderGalleryImagePreview();
      loadGalleryDash();
    } catch (err) {
      Toast.error(err.message);
    } finally {
      els.gallerySubmitBtn.disabled = false;
      els.gallerySubmitBtn.innerHTML = '<i class="fa-solid fa-plus"></i>Add to gallery';
    }
  }

  let galleryDashCache = [];

  async function loadGalleryDash() {
    els.galleryDashGrid.innerHTML = '<div class="empty-state"><i class="fa-solid fa-spinner fa-spin"></i>Loading…</div>';
    try {
      const { images } = await Api.listGalleryDashboard();
      galleryDashCache = images;
      renderGalleryDashGrid(images);
    } catch (err) {
      els.galleryDashGrid.innerHTML = `<div class="empty-state">${escapeText(err.message)}</div>`;
    }
  }

  function renderGalleryDashGrid(images, isFiltered = false) {
    els.galleryDashGrid.innerHTML = '';
    if (!images.length) {
      els.galleryDashGrid.innerHTML = isFiltered
        ? '<div class="empty-state"><i class="fa-solid fa-magnifying-glass"></i>No matches for that search.</div>'
        : '<div class="empty-state"><i class="fa-solid fa-images"></i>No photos yet.</div>';
      return;
    }

    images.forEach(entry => {
      const tile = document.createElement('div');
      tile.className = 'gallery-tile';

      const img = document.createElement('img');
      img.src = entry.image.url;
      img.alt = entry.model_name;
      img.loading = 'lazy';
      tile.appendChild(img);

      const caption = document.createElement('div');
      caption.className = 'gallery-caption';
      const name = document.createElement('span');
      name.className = 'gallery-caption-name';
      name.textContent = entry.model_name;
      caption.appendChild(name);
      if (entry.price !== null && entry.price !== undefined) {
        const price = document.createElement('span');
        price.className = 'gallery-caption-price';
        price.textContent = `K${Number(entry.price).toFixed(2)}`;
        caption.appendChild(price);
      }
      tile.appendChild(caption);

      if (entry.source === 'gallery') {
        const removeBtn = document.createElement('button');
        removeBtn.type = 'button';
        removeBtn.className = 'gallery-remove-btn';
        removeBtn.title = 'Remove from gallery';
        removeBtn.setAttribute('aria-label', 'Remove from gallery');
        removeBtn.innerHTML = '<i class="fa-solid fa-trash"></i>';
        removeBtn.addEventListener('click', async (e) => {
          e.stopPropagation();
          removeBtn.disabled = true;
          try {
            await Api.removeGalleryItem(entry.gallery_id);
            Toast.success(`${entry.model_name} removed from the gallery.`);
            loadGalleryDash();
          } catch (err) {
            Toast.error(err.message);
            removeBtn.disabled = false;
          }
        });
        tile.appendChild(removeBtn);
      } else {
        const badge = document.createElement('span');
        badge.className = 'gallery-source-badge';
        badge.title = 'Edit this from the Stock item itself';
        badge.textContent = 'From item';
        tile.appendChild(badge);
      }

      els.galleryDashGrid.appendChild(tile);
    });
  }

  /* ---------------- dashboard-wide search ---------------- */
  // Filters whichever tab is currently open and re-renders it exactly the
  // way that tab normally renders — cards for Stock/New/Misc, table rows
  // for Manage/Sort/Pricing, tiles for Gallery, list items for Inbox.
  // Case-insensitive, exact-phrase (substring) match — not fuzzy.
  function bindDashSearch() {
    els.dashSearchInput.addEventListener('input', () => {
      const q = els.dashSearchInput.value.trim().toLowerCase();
      els.dashSearchClear.hidden = !q;
      applyDashSearch(q);
    });

    els.dashSearchClear.addEventListener('click', () => {
      els.dashSearchInput.value = '';
      els.dashSearchClear.hidden = true;
      applyDashSearch('');
      els.dashSearchInput.focus();
    });
  }

  const dashBars = {};

  /* One place that draws a list tab: search text first, then that tab's filters. */
  function dashView(tab) {
    const q = (els.dashSearchInput ? els.dashSearchInput.value : '').trim().toLowerCase();
    const byName = (items) => (q ? items.filter(i => String(i.model_name || '').toLowerCase().includes(q)) : items);
    if (['stock', 'new', 'misc'].includes(tab)) {
      const src = byName(state.currentBrowseItems || []);
      const shown = StoreFilters.applyFilters(src, dashBars.browse ? dashBars.browse.state : {});
      renderBrowseItems(shown, !!q);
      if (!shown.length && dashBars.browse && dashBars.browse.state.model) {
        const note = document.createElement('div');
        note.className = 'empty-state';
        note.textContent = `${dashBars.browse.state.model} is not in stock right now.`;
        els.itemsWrap.innerHTML = '';
        els.itemsWrap.appendChild(note);
      }
      return;
    }
    if (tab === 'manage') {
      return renderManageTable(StoreFilters.applyFilters(byName(manageItemsCache), dashBars.manage ? dashBars.manage.state : {}), !!q);
    }
    if (tab === 'sort') {
      return renderSortTable(StoreFilters.applyFilters(byName(sortItemsCache), dashBars.sort ? dashBars.sort.state : {}), !!q);
    }
    if (tab === 'pricing') {
      return renderPricingTable(StoreFilters.applyFilters(byName(pricingCache), dashBars.pricing ? dashBars.pricing.state : {}), !!q);
    }
  }

  function bindDashFilters() {
    const make = (id, fields, extra) => {
      const el = document.getElementById(id);
      if (!el) return null;
      return StoreFilters.createBar(el, Object.assign({ fields, onChange: () => dashView(state.tab) }, extra || {}));
    };
    dashBars.browse = make('browseFilters', ['type', 'model', 'price', 'status', 'sort']);
    dashBars.manage = make('manageFilters', ['type', 'model', 'status', 'sort'], { sortKeys: ['name_asc', 'stock_desc', 'stock_asc'] });
    dashBars.sort = make('sortFilters', ['type', 'model', 'status', 'sort'], { sortKeys: ['name_asc', 'stock_desc', 'stock_asc'] });
    dashBars.pricing = make('pricingFilters', ['model', 'price', 'sort'], { sortKeys: ['price_asc', 'price_desc', 'name_asc'] });
  }

  function applyDashSearch(q) {
    // List tabs go through one router that applies the search text and the
    // tab's filters together.
    if (['stock', 'new', 'misc', 'manage', 'sort', 'pricing'].includes(state.tab)) return dashView(state.tab);
    const matches = (text) => String(text || '').toLowerCase().includes(q);
    switch (state.tab) {
      case 'stock':
      case 'new':
      case 'misc': {
        const source = state.currentBrowseItems || [];
        const filtered = q ? source.filter(i => matches(i.model_name)) : source;
        renderBrowseItems(filtered, !!q);
        break;
      }
      case 'manage': {
        const filtered = q ? manageItemsCache.filter(i => matches(i.model_name)) : manageItemsCache;
        renderManageTable(filtered, !!q);
        break;
      }
      case 'sort': {
        const filtered = q ? sortItemsCache.filter(i => matches(i.model_name)) : sortItemsCache;
        renderSortTable(filtered, !!q);
        break;
      }
      case 'pricing': {
        const filtered = q ? pricingCache.filter(p => matches(p.model_name)) : pricingCache;
        renderPricingTable(filtered, !!q);
        break;
      }
      case 'gallery': {
        const filtered = q ? galleryDashCache.filter(g => matches(g.model_name)) : galleryDashCache;
        renderGalleryDashGrid(filtered, !!q);
        break;
      }
      case 'inbox': {
        const filteredSuggestions = q
          ? inboxSuggestionsCache.filter(s => matches(s.message) || matches(s.contact))
          : inboxSuggestionsCache;
        const filteredAlerts = q
          ? inboxAlertsCache.filter(a => matches(a.message))
          : inboxAlertsCache;
        renderInbox(filteredSuggestions, filteredAlerts, !!q);
        break;
      }
      default:
        break;
    }
  }

  /* ---------------- utils ---------------- */
  /* ---------------- global keyboard support ---------------- */
  function bindGlobalKeyboard() {
    document.addEventListener('keydown', (e) => {
      if (e.key !== 'Escape') return;
      if (els.batchPriceModal.classList.contains('is-open')) return els.batchPriceModal.classList.remove('is-open');
      if (els.inquiryModal.classList.contains('is-open')) return els.inquiryModal.classList.remove('is-open');
    });
  }

  function bindLogoFallback() {
    if (!els.logo) return;
    els.logo.addEventListener('error', () => {
      const fallback = document.createElement('div');
      fallback.className = 'hero-logo-fallback';
      fallback.textContent = 'AN';
      els.logo.replaceWith(fallback);
    });
  }

  function escapeText(str) {
    const div = document.createElement('div');
    div.textContent = str;
    return div.innerHTML;
  }

/* ---- Bulk add (one model, one number) ---- */
function bindBulkAdd() {
  if (!els.bulkAddForm) return;
  els.bulkAddForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    const model = els.bulkModel.value.trim();
    const count = Number(els.bulkCount.value);
    if (!model) return Toast.warning('Enter the model name.');
    if (!Number.isInteger(count) || count < 1) return Toast.warning('Enter how many pieces you are adding.');
    els.bulkSubmitBtn.disabled = true;
    try {
      const r = await Api.bulkAdd(model, count);
      const total = r.total;
      Toast.success(r.merged
        ? `${model}: ${r.previous} + ${r.added} = ${total} in stock.`
        : `${model} added with ${total} in stock.`);
      els.bulkModel.value = '';
      els.bulkCount.value = '';
      if (state.tab === 'stock' || state.tab === 'new' || state.tab === 'misc') loadBrowse(state.tab);
    } catch (err) {
      Toast.error(err.message);
    } finally {
      els.bulkSubmitBtn.disabled = false;
    }
  });
}

/* ---- Branches (main/admin): create one under a client, set what it can do ---- */
const AREA_LABELS = { stock: 'Stock', new: 'New', misc: 'Misc', gallery: 'Gallery', manage: 'Manage', sort: 'Sort', add: 'Add item', pricing: 'Pricing', inbox: 'Inbox' };
const LEVEL_LABELS = { none: 'Hidden', view: 'View only', write: 'Full access' };

function bindBranchAdmin() {
  if (!els.branchCreateBtn) return;
  els.branchCreateBtn.addEventListener('click', async () => {
    const merchant_id = els.branchClient.value;
    const name = els.branchName.value.trim();
    if (!merchant_id) return Toast.warning('Choose a client account.');
    if (!name) return Toast.warning('Enter a branch name.');
    els.branchCreateBtn.disabled = true;
    try {
      const result = await Api.createBranch(merchant_id, name);
      els.branchName.value = '';
      Toast.success(`Branch "${result.name}" created.`);
      showBranchPassword(result);
      loadBranches();
    } catch (err) {
      Toast.error(err.message);
    } finally {
      els.branchCreateBtn.disabled = false;
    }
  });
}

function showBranchPassword(result) {
  const box = document.createElement('div');
  box.className = 'approved-box';
  const intro = document.createElement('div');
  intro.textContent = `Branch "${result.name}" created. Copy this password now — it will not be shown again. Staff at this branch all use it.`;
  const pw = document.createElement('code');
  pw.className = 'approved-password';
  pw.textContent = result.password;
  const copy = document.createElement('button');
  copy.type = 'button';
  copy.className = 'btn btn-ghost';
  copy.innerHTML = '<i class="fa-solid fa-copy"></i>Copy password';
  copy.addEventListener('click', async () => {
    try { await navigator.clipboard.writeText(result.password); copy.textContent = 'Copied'; }
    catch { copy.textContent = 'Copy failed — select and copy manually'; }
  });
  box.appendChild(intro); box.appendChild(pw); box.appendChild(copy);
  els.branchesList.prepend(box);
}

async function loadBranches() {
  if (!els.branchesSection) return;
  els.branchesSection.hidden = false;
  try {
    const [{ merchants }, { branches, areas }] = await Promise.all([Api.listMerchants(), Api.listBranches()]);
    els.branchClient.innerHTML = '';
    merchants.filter(m => m.plan === 'premium' && m.status === 'active').forEach(m => {
      const o = document.createElement('option');
      o.value = m.id;
      o.textContent = m.business_name;
      els.branchClient.appendChild(o);
    });
    renderBranches(branches, areas);
  } catch (err) {
    els.branchesList.textContent = err.message;
  }
}

function renderBranches(branches, areas) {
  const list = els.branchesList;
  const keepBox = list.querySelector('.approved-box');
  list.innerHTML = '';
  if (keepBox) list.appendChild(keepBox);
  if (!branches.length) {
    const empty = document.createElement('div');
    empty.className = 'empty-state';
    empty.textContent = 'No branches yet.';
    list.appendChild(empty);
    return;
  }
  branches.forEach(b => {
    const card = document.createElement('div');
    card.className = 'inbox-item branch-card';
    const head = document.createElement('div');
    head.className = 'inbox-text';
    const title = document.createElement('strong');
    title.textContent = b.name;
    const meta = document.createElement('div');
    meta.className = 'inbox-meta';
    meta.textContent = `${b.id} · client ${b.merchant_id}`;
    head.appendChild(title); head.appendChild(meta);
    card.appendChild(head);
    const grid = document.createElement('div');
    grid.className = 'perm-grid';
    areas.forEach(area => {
      const wrap = document.createElement('label');
      wrap.className = 'perm-cell';
      const label = document.createElement('span');
      label.textContent = AREA_LABELS[area] || area;
      const sel = document.createElement('select');
      sel.setAttribute('aria-label', `${AREA_LABELS[area] || area} access for ${b.name}`);
      Object.keys(LEVEL_LABELS).forEach(level => {
        const o = document.createElement('option');
        o.value = level;
        o.textContent = LEVEL_LABELS[level];
        if (b.permissions[area] === level) o.selected = true;
        sel.appendChild(o);
      });
      sel.addEventListener('change', async () => {
        try {
          await Api.setBranchPermissions(b.id, { [area]: sel.value });
          b.permissions[area] = sel.value;
          Toast.success(`${AREA_LABELS[area] || area}: ${LEVEL_LABELS[sel.value]} for ${b.name}.`);
        } catch (err) {
          Toast.error(err.message);
          sel.value = b.permissions[area];
        }
      });
      wrap.appendChild(label);
      wrap.appendChild(sel);
      grid.appendChild(wrap);
    });
    card.appendChild(grid);
    list.appendChild(card);
  });
}


  /* ---------------- Overview ---------------- */
  async function loadOverview() {
    const list = document.getElementById('overviewList');
    const clients = document.getElementById('overviewClients');
    list.innerHTML = '<div class="empty-state"><i class="fa-solid fa-spinner fa-spin"></i>Loading…</div>';
    clients.hidden = true;
    try {
      const { models, clients: clientList } = await Api.listOverview();
      list.innerHTML = '';
      if (!models.length) {
        list.innerHTML = '<div class="empty-state"><i class="fa-solid fa-box-open"></i>No stock yet.</div>';
      }
      models.forEach(m => {
        const card = document.createElement('div');
        card.className = 'overview-card';
        const head = document.createElement('div');
        head.className = 'overview-head';
        const name = document.createElement('strong');
        name.textContent = m.model;
        const total = document.createElement('span');
        total.className = 'overview-total' + (m.out_of_stock ? ' is-out' : '');
        total.textContent = m.out_of_stock ? 'Out of stock' : `${m.total} in stock`;
        head.appendChild(name); head.appendChild(total);
        card.appendChild(head);
        m.breakdown.forEach(b => {
          const row = document.createElement('div');
          row.className = 'overview-row' + (b.editable ? '' : ' is-readonly');
          const label = document.createElement('span');
          label.textContent = b.label + (b.editable ? '' : ' (view only)');
          const count = document.createElement('span');
          count.textContent = String(b.stock);
          row.appendChild(label); row.appendChild(count);
          card.appendChild(row);
        });
        list.appendChild(card);
      });
      if (clientList && clientList.length) {
        clients.hidden = false;
        clients.innerHTML = '';
        const title = document.createElement('h3');
        title.className = 'inbox-section-title';
        title.textContent = 'Client accounts and their branches';
        clients.appendChild(title);
        clientList.forEach(c => {
          const row = document.createElement('div');
          row.className = 'overview-row';
          const label = document.createElement('span');
          label.textContent = c.name;
          const sub = document.createElement('span');
          sub.textContent = c.branches.length ? c.branches.join(', ') : 'No branches';
          row.appendChild(label); row.appendChild(sub);
          clients.appendChild(row);
        });
      }
    } catch (err) {
      list.textContent = err.message;
    }
  }

  /* ---------------- Sales & report ---------------- */
  function todayZambia() {
    return new Date(Date.now() + 2 * 3600 * 1000).toISOString().slice(0, 10);
  }
  function kwacha(n) {
    const v = Number(n);
    return 'K' + (Number.isInteger(v) ? v.toLocaleString('en-US') : v.toFixed(2));
  }
  function setDefaultDates() {
    const from = document.getElementById('reportFrom');
    const to = document.getElementById('reportTo');
    if (from && !from.value) from.value = todayZambia();
    if (to && !to.value) to.value = todayZambia();
  }
  async function loadSales() {
    if (!els.salesSection) return;
    if (!Api.getBranch()) return;
    els.salesSection.hidden = false;
    setDefaultDates();
    await showSales();
  }
  async function showSales() {
    const from = document.getElementById('reportFrom').value;
    const to = document.getElementById('reportTo').value;
    if (!from || !to) return Toast.warning('Choose both dates.');
    els.salesList.innerHTML = '';
    try {
      const { sales } = await Api.listSales(from, to);
      if (!sales.length) {
        const empty = document.createElement('div');
        empty.className = 'empty-state';
        empty.textContent = 'No sales in this period.';
        els.salesList.appendChild(empty);
        return;
      }
      sales.forEach(s => {
        const row = document.createElement('div');
        row.className = 'inbox-item';
        const text = document.createElement('div');
        text.className = 'inbox-text';
        const t = document.createElement('strong');
        t.textContent = `${s.units} × ${s.model_name}`;
        const meta = document.createElement('div');
        meta.className = 'inbox-meta';
        const listed = s.listed_price === null ? 'no listed price' : `listed ${kwacha(s.listed_price)}`;
        meta.textContent = `${kwacha(s.unit_price)} each · ${listed} · ${new Date(s.sold_at).toLocaleString()}`;
        text.appendChild(t); text.appendChild(meta);
        row.appendChild(text);
        els.salesList.appendChild(row);
      });
    } catch (err) {
      els.salesList.textContent = err.message;
    }
  }
  function bindSales() {
    const show = document.getElementById('salesShowBtn');
    const download = document.getElementById('reportDownloadBtn');
    if (!show) return;
    show.addEventListener('click', showSales);
    download.addEventListener('click', async () => {
      const from = document.getElementById('reportFrom').value;
      const to = document.getElementById('reportTo').value;
      if (!from || !to) return Toast.warning('Choose both dates.');
      download.disabled = true;
      try {
        const r = await Api.salesReport(from, to);
        const lines = [
          `All Needs — sales report ${from} to ${to} (Zambia time)`,
          '',
          ...r.lines.map(l => {
            const pct = l.variance_pct === null ? '' : ` · ${l.variance_pct >= 0 ? '+' : ''}${l.variance_pct}%`;
            const listed = l.listed_price === null ? 'no listed price' : `listed ${kwacha(l.listed_price)}`;
            return `${l.units} × ${l.model} — sold ${kwacha(l.unit_price)} each (${listed})${pct}`;
          }),
          '',
          ...r.conclusion,
          '',
          `Sales: ${r.count}`
        ];
        const blob = new Blob([lines.join('\n')], { type: 'text/plain' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `sales-${from}-to-${to}.txt`;
        document.body.appendChild(a); a.click(); a.remove();
        URL.revokeObjectURL(url);
      } catch (err) {
        Toast.error(err.message);
      } finally {
        download.disabled = false;
      }
    });
  }
  document.addEventListener('DOMContentLoaded', bindSales);
})();
