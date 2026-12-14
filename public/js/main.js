/* Storefront logic: section switching, layout toggle, cards, search, suggestions. */
(function () {
  const SECTIONS = ['stock', 'new', 'misc'];
  const ALL_SECTIONS = ['stock', 'new', 'misc', 'gallery'];

  // Add a new branch here and every storefront badge (item cards, the
  // detail dialog, gallery tiles) picks it up automatically — no other
  // change needed on this side. 'main' is the original shop and never
  // gets a badge.
  const BRANCH_LABELS = { new_station: 'New Station', left_corner: 'Left Corner' };
  function branchBadgeLabel(branch) {
    return branch && branch !== 'main' ? (BRANCH_LABELS[branch] || branch) : null;
  }
  const state = {
    section: 'stock',
    layouts: JSON.parse(localStorage.getItem('an_layouts') || '{}'),
    whatsappNumber: '',
    itemsCache: {},
    galleryCache: null
  };

  SECTIONS.forEach(s => { if (!state.layouts[s]) state.layouts[s] = 'grid'; });

  const els = {};

  document.addEventListener('DOMContentLoaded', init);

  async function init() {
    cacheEls();
    bindNav();
    bindLayoutToggle();
    bindSearch();
    bindSuggestionForm();
    bindMiscWarningModal();
    bindLogoFallback();
    bindOrderModal();
    bindDetailModal();
    bindFilters();
    bindLightbox();
    bindGlobalKeyboard();

    try {
      const cfg = await Api.getConfig();
      state.whatsappNumber = cfg.whatsappNumber;
    } catch (err) {
      Toast.error('Could not load store settings. Some features may be limited.');
    }

    setActiveSection('stock', { skipHistory: true });
  }

  function cacheEls() {
    els.navTabs = document.querySelectorAll('.nav-tab');
    els.layoutButtons = document.querySelectorAll('.layout-toggle button');
    els.itemsWrap = document.getElementById('itemsWrap');
    els.sectionCount = document.getElementById('sectionCount');
    els.miscWarning = document.getElementById('miscWarningBanner');
    els.suggestBox = document.getElementById('suggestBox');
    els.suggestForm = document.getElementById('suggestForm');
    els.searchToggle = document.getElementById('searchToggle');
    els.searchOverlay = document.getElementById('searchOverlay');
    els.searchInput = document.getElementById('searchInput');
    els.searchClose = document.getElementById('searchClose');
    els.searchResults = document.getElementById('searchResults');
    els.miscModal = document.getElementById('miscModal');
    els.miscModalOk = document.getElementById('miscModalOk');
    els.logo = document.getElementById('siteLogo');

    els.orderModal = document.getElementById('orderModal');
    els.orderModalItemName = document.getElementById('orderModalItemName');
    els.orderQuantityForm = document.getElementById('orderQuantityForm');
    els.orderQuantityInput = document.getElementById('orderQuantityInput');
    els.orderQuantityHint = document.getElementById('orderQuantityHint');
    els.orderModalCancel = document.getElementById('orderModalCancel');

    els.detailModal = document.getElementById('detailModal');
    els.detailModalClose = document.getElementById('detailModalClose');
    els.detailModalCloseBtn = document.getElementById('detailModalCloseBtn');
    els.detailModalImageWrap = document.getElementById('detailModalImageWrap');
    els.detailModalImage = document.getElementById('detailModalImage');
    els.detailModalThumbs = document.getElementById('detailModalThumbs');
    els.detailModalType = document.getElementById('detailModalType');
    els.detailModalStationBadge = document.getElementById('detailModalStationBadge');
    els.detailModalStationLabel = document.getElementById('detailModalStationLabel');
    els.detailModalName = document.getElementById('detailModalName');
    els.detailModalPrice = document.getElementById('detailModalPrice');
    els.detailModalStock = document.getElementById('detailModalStock');
    els.detailModalDescription = document.getElementById('detailModalDescription');
    els.detailModalPosted = document.getElementById('detailModalPosted');
    els.detailModalOrderBtn = document.getElementById('detailModalOrderBtn');
    els.detailModalThumbBtn = document.getElementById('detailModalThumbBtn');

    els.lightboxModal = document.getElementById('lightboxModal');
    els.lightboxImage = document.getElementById('lightboxImage');
    els.lightboxCaption = document.getElementById('lightboxCaption');
    els.lightboxClose = document.getElementById('lightboxClose');
    els.lightboxDownload = document.getElementById('lightboxDownload');

    els.galleryGrid = document.getElementById('galleryGrid');
    els.storeFilters = document.getElementById('storeFilters');
    els.searchFilters = document.getElementById('searchFilters');
    els.sectionHeadingTitle = document.getElementById('sectionHeadingTitle');
  }

  /* ---------------- nav / sections ---------------- */
  function bindNav() {
    els.navTabs.forEach(tab => {
      tab.addEventListener('click', () => setActiveSection(tab.dataset.section));
    });
  }

  async function setActiveSection(section, opts = {}) {
    if (!ALL_SECTIONS.includes(section)) return;
    state.section = section;

    els.navTabs.forEach(tab => {
      tab.setAttribute('aria-current', String(tab.dataset.section === section));
    });

    const isGallery = section === 'gallery';

    els.itemsWrap.hidden = isGallery;
    if (els.storeFilters) els.storeFilters.hidden = isGallery;
    els.galleryGrid.hidden = !isGallery;
    els.sectionHeadingTitle.textContent = isGallery ? 'Gallery' : 'Available items';

    // Layout toggle (grid/list) doesn't apply to the Gallery's fixed photo grid.
    document.querySelectorAll('.layout-toggle').forEach(el => { el.hidden = isGallery; });

    els.miscWarning.hidden = isGallery || section !== 'misc';
    els.suggestBox.hidden = isGallery || section !== 'misc';
    if (section === 'misc') maybeShowMiscWarning();

    if (isGallery) {
      updateLayoutButtons(); // no-op visually since toggles are hidden, but keeps state consistent
      await loadGallery();
    } else {
      updateLayoutButtons();
      await loadSection(section);
    }
  }

  let storeFilterBar = null;
  let searchFilterBar = null;
  let searchItems = [];

  function renderSection() {
    const items = state.itemsCache[state.section];
    if (!items) return;
    const filtered = StoreFilters.applyFilters(items, storeFilterBar ? storeFilterBar.state : {});
    renderItems(filtered);
    // A chosen model with nothing in stock says so, rather than showing an empty page.
    if (!filtered.length && storeFilterBar && storeFilterBar.state.model) {
      const note = document.createElement('div');
      note.className = 'empty-state';
      note.textContent = `${storeFilterBar.state.model} is not in stock right now.`;
      els.itemsWrap.innerHTML = '';
      els.itemsWrap.appendChild(note);
    }
  }

  async function loadCatalog() {
    if (!storeFilterBar || storeFilterBar.catalogLoaded) return;
    try {
      const { pairs } = await Api.listCatalog();
      storeFilterBar.setCatalog(pairs);
      storeFilterBar.catalogLoaded = true;
    } catch { /* the dropdown falls back to the loaded items */ }
  }

  function renderSearch() {
    renderItems(StoreFilters.applyFilters(searchItems, searchFilterBar ? searchFilterBar.state : {}), els.searchResults, 'grid');
  }

  function bindFilters() {
    if (els.storeFilters) {
      storeFilterBar = StoreFilters.createBar(els.storeFilters, { fields: ['type', 'model', 'price', 'sort'], onChange: () => renderSection() });
    }
    if (els.searchFilters) {
      searchFilterBar = StoreFilters.createBar(els.searchFilters, { fields: ['type', 'model', 'price', 'sort'], onChange: () => renderSearch() });
    }
  }

  async function loadSection(section) {
    renderLoading();
    try {
      const { items } = await Api.listItems(section);
      state.itemsCache[section] = items;
      if (storeFilterBar) storeFilterBar.setTypes(items);
      loadCatalog();
      renderSection();
    } catch (err) {
      renderError(err.message);
    }
  }

  /* ---------------- gallery ---------------- */
  async function loadGallery() {
    els.galleryGrid.innerHTML = '<div class="empty-state"><i class="fa-solid fa-spinner fa-spin"></i>Loading…</div>';
    els.sectionCount.textContent = '';
    try {
      const { images } = await Api.listGallery();
      state.galleryCache = images;
      renderGallery(images);
    } catch (err) {
      els.galleryGrid.innerHTML = `<div class="empty-state"><i class="fa-solid fa-plug-circle-xmark"></i>${escapeText(err.message)}</div>`;
    }
  }

  function renderGallery(images) {
    els.galleryGrid.innerHTML = '';
    els.sectionCount.textContent = images.length ? `${images.length} photo${images.length === 1 ? '' : 's'}` : '';

    if (!images.length) {
      els.galleryGrid.innerHTML = '<div class="empty-state"><i class="fa-solid fa-images"></i>No photos yet.</div>';
      return;
    }

    images.forEach(entry => {
      const tile = document.createElement('button');
      tile.type = 'button';
      tile.className = 'gallery-tile';
      tile.title = `View ${entry.model_name} full screen`;
      tile.setAttribute('aria-label', `View ${entry.model_name} full screen`);

      const img = document.createElement('img');
      img.src = entry.image.url;
      img.alt = entry.model_name;
      img.loading = 'lazy';
      tile.appendChild(img);

      const galleryBranchLabel = branchBadgeLabel(entry.branch);
      if (galleryBranchLabel) {
        const stationBadge = document.createElement('span');
        stationBadge.className = `gallery-station-badge branch-color-${entry.branch}`;
        stationBadge.textContent = galleryBranchLabel;
        tile.appendChild(stationBadge);
      }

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

      tile.addEventListener('click', () => openLightbox(entry.image.url, entry.model_name, entry.price));
      els.galleryGrid.appendChild(tile);
    });
  }

  /* ---------------- lightbox (full-screen image viewer) ---------------- */
  let lightboxState = null;

  function openLightbox(url, name, price) {
    lightboxState = { url, name, price };
    els.lightboxImage.src = url;
    els.lightboxImage.alt = name;
    els.lightboxCaption.textContent = price !== null && price !== undefined ? `${name} — K${Number(price).toFixed(2)}` : name;
    els.lightboxModal.classList.add('is-open');
    els.lightboxClose.focus();
  }

  function closeLightbox() {
    els.lightboxModal.classList.remove('is-open');
    lightboxState = null;
  }

  async function downloadLightboxImage() {
    if (!lightboxState) return;
    const { url, name, price } = lightboxState;

    els.lightboxDownload.disabled = true;
    try {
      const res = await fetch(url);
      if (!res.ok) throw new Error('Download failed');
      const blob = await res.blob();

      const ext = (blob.type.split('/')[1] || 'jpg').replace('jpeg', 'jpg');
      const safeName = name.replace(/[^a-zA-Z0-9 _-]/g, '').trim().replace(/\s+/g, ' ');
      const priceSuffix = price !== null && price !== undefined ? `@${Number(price).toFixed(2)}` : '';
      const filename = `${safeName}${priceSuffix}.${ext}`;

      const blobUrl = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = blobUrl;
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(blobUrl);
    } catch (err) {
      Toast.error('Could not download the image — opening it in a new tab instead.');
      window.open(url, '_blank', 'noopener');
    } finally {
      els.lightboxDownload.disabled = false;
    }
  }

  function bindLightbox() {
    els.lightboxClose.addEventListener('click', closeLightbox);
    els.lightboxDownload.addEventListener('click', downloadLightboxImage);
    els.lightboxModal.addEventListener('click', (e) => {
      if (e.target === els.lightboxModal) closeLightbox();
    });
  }

  /* ---------------- layout toggle ---------------- */
  function bindLayoutToggle() {
    els.layoutButtons.forEach(btn => {
      btn.addEventListener('click', () => {
        state.layouts[state.section] = btn.dataset.layout;
        localStorage.setItem('an_layouts', JSON.stringify(state.layouts));
        updateLayoutButtons();
        const cached = state.itemsCache[state.section];
        if (cached) renderSection();
      });
    });
  }

  function updateLayoutButtons() {
    const active = state.layouts[state.section];
    els.layoutButtons.forEach(btn => {
      btn.setAttribute('aria-pressed', String(btn.dataset.layout === active));
    });
  }

  /* ---------------- rendering ---------------- */
  function renderLoading() {
    els.itemsWrap.innerHTML = '';
    els.itemsWrap.className = 'items-wrap is-grid';
    const p = document.createElement('div');
    p.className = 'empty-state';
    p.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i>Loading items…';
    els.itemsWrap.appendChild(p);
    els.sectionCount.textContent = '';
  }

  function renderError(message) {
    els.itemsWrap.innerHTML = '';
    const p = document.createElement('div');
    p.className = 'empty-state';
    p.innerHTML = `<i class="fa-solid fa-plug-circle-xmark"></i>${escapeText(message || 'Could not load items right now.')}`;
    els.itemsWrap.appendChild(p);
    Toast.error(message || 'Could not load items.');
  }

  function renderItems(items, targetEl = els.itemsWrap, layoutOverride = null) {
    const layout = layoutOverride || state.layouts[state.section] || 'grid';
    targetEl.className = `items-wrap is-${layout}`;
    targetEl.innerHTML = '';

    if (els.sectionCount && targetEl === els.itemsWrap) {
      els.sectionCount.textContent = items.length ? `${items.length} item${items.length === 1 ? '' : 's'}` : '';
    }

    if (!items.length) {
      const empty = document.createElement('div');
      empty.className = 'empty-state';
      empty.innerHTML = '<i class="fa-solid fa-box-open"></i>Nothing listed here yet.';
      targetEl.appendChild(empty);
      return;
    }

    items.forEach(item => targetEl.appendChild(buildItemCard(item, layout)));
  }

  function isAnnouncement(item) {
    return String(item.type || '').trim().toLowerCase() === 'announcement';
  }

  // Storefront cards show availability only. The exact count is shown when
  // someone opens an item to buy it (detail dialog and order quantity).
  function stockTag(item) {
    const tag = document.createElement('span');
    tag.className = 'stock-tag';
    if (Number(item.stock_count) > 0) {
      tag.textContent = 'In stock';
    } else {
      tag.classList.add('is-out');
      tag.textContent = 'Out of stock';
    }
    return tag;
  }

  function buildItemCard(item, layout) {
    const card = document.createElement('article');
    card.className = 'item-card';
    card.tabIndex = 0;
    card.setAttribute('role', 'button');
    card.setAttribute('aria-label', `View details for ${item.model_name}`);

    const announcement = isAnnouncement(item);

    if (!announcement) {
      card.appendChild(stockTag(item));
    }

    const thumb = document.createElement('div');
    thumb.className = 'item-thumb';
    const firstImage = Array.isArray(item.images) && item.images.length ? item.images[0] : null;
    if (firstImage && firstImage.url) {
      const img = document.createElement('img');
      img.src = firstImage.url;
      img.alt = item.model_name;
      img.loading = 'lazy';
      thumb.appendChild(img);
    } else if (announcement) {
      thumb.innerHTML = '<i class="fa-solid fa-bullhorn"></i>';
    } else {
      thumb.innerHTML = `<i class="fa-solid ${window.StockIcons ? window.StockIcons.iconFor(item) : 'fa-box'}"></i>`;
    }
    card.appendChild(thumb);

    const body = document.createElement('div');
    body.className = 'item-body';

    const branchLabel = branchBadgeLabel(item.branch);
    const typeRow = document.createElement('div');
    typeRow.className = 'item-type-row';

    if (announcement) {
      const badge = document.createElement('span');
      badge.className = 'announcement-badge';
      badge.textContent = 'Announcement';
      typeRow.appendChild(badge);
    } else {
      const type = document.createElement('span');
      type.className = 'item-type';
      type.textContent = item.type;
      typeRow.appendChild(type);
      if (item.is_bulk) {
        const b = document.createElement('span');
        b.className = 'bulk-tag';
        b.textContent = 'Bulk';
        typeRow.appendChild(b);
      }
    }
    if (branchLabel) {
      const stationBadge = document.createElement('span');
      stationBadge.className = `station-badge branch-color-${item.branch}`;
      stationBadge.title = `Available at the ${branchLabel} branch`;
      const pin = document.createElement('i');
      pin.className = 'fa-solid fa-location-dot';
      stationBadge.appendChild(pin);
      stationBadge.appendChild(document.createTextNode(branchLabel));
      typeRow.appendChild(stationBadge);
    }
    body.appendChild(typeRow);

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
      if (announcement) desc.style.display = 'block'; // announcements always show their text, not just in list mode
      desc.textContent = item.description;
      body.appendChild(desc);
    }

    if (!announcement) {
      const footer = document.createElement('div');
      footer.className = 'item-footer';

      const orderBtn = document.createElement('button');
      orderBtn.className = 'btn btn-order';
      orderBtn.innerHTML = '<i class="fa-brands fa-whatsapp"></i>Order now';
      orderBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        openOrderModal(item);
      });
      footer.appendChild(orderBtn);

      body.appendChild(footer);
    }

    card.appendChild(body);

    const openDetail = () => openDetailModal(item);
    card.addEventListener('click', openDetail);
    card.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); openDetail(); }
    });

    return card;
  }

  /* ---------------- item / announcement detail modal ---------------- */
  function openDetailModal(item) {
    const announcement = isAnnouncement(item);

    els.detailModalType.textContent = announcement ? 'Announcement' : item.type;
    const detailBranchLabel = branchBadgeLabel(item.branch);
    els.detailModalStationBadge.hidden = !detailBranchLabel;
    if (detailBranchLabel) {
      els.detailModalStationLabel.textContent = detailBranchLabel;
      els.detailModalStationBadge.className = `station-badge branch-color-${item.branch}`;
    }
    els.detailModalName.textContent = item.model_name;
    els.detailModalDescription.textContent = item.description || (announcement ? '' : 'No description provided.');

    if (announcement) {
      els.detailModalPrice.hidden = true;
      els.detailModalStock.hidden = true;
    } else {
      els.detailModalPrice.hidden = false;
      els.detailModalPrice.textContent = WhatsAppOrder.formatPrice(item);
      els.detailModalPrice.className = item.price === null ? 'item-price is-unset' : 'item-price';

      els.detailModalStock.hidden = false;
      const threshold = item.low_stock_threshold ?? 5;
      els.detailModalStock.className = 'stock-tag detail-stock-tag' + (item.stock_count <= 0 ? ' is-out' : item.stock_count < threshold ? ' is-low' : '');
      els.detailModalStock.textContent = item.stock_count <= 0 ? 'Out of stock' : `${item.stock_count} available`;
    }

    if (item.created_at) {
      const d = new Date(item.created_at);
      els.detailModalPosted.hidden = false;
      els.detailModalPosted.textContent = `Posted ${d.toLocaleDateString()}`;
    } else {
      els.detailModalPosted.hidden = true;
    }

    const images = Array.isArray(item.images) ? item.images : [];
    renderDetailImages(images, item.model_name, announcement ? null : item.price);

    els.detailModalOrderBtn.hidden = announcement || item.stock_count <= 0;
    els.detailModalOrderBtn.onclick = () => {
      closeDetailModal();
      openOrderModal(item);
    };

    els.detailModal.classList.add('is-open');
  }

  let detailCurrentImage = null;

  function renderDetailImages(images, altText, price) {
    if (!images.length) {
      els.detailModalImageWrap.hidden = true;
      detailCurrentImage = null;
      return;
    }
    els.detailModalImageWrap.hidden = false;
    els.detailModalImage.src = images[0].url;
    els.detailModalImage.alt = altText;
    detailCurrentImage = images[0].url;

    els.detailModalThumbBtn.onclick = () => {
      if (detailCurrentImage) openLightbox(detailCurrentImage, altText, price);
    };

    els.detailModalThumbs.innerHTML = '';
    if (images.length > 1) {
      images.forEach((img, idx) => {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.title = `Photo ${idx + 1}`;
        if (idx === 0) btn.classList.add('is-active');
        const thumbImg = document.createElement('img');
        thumbImg.src = img.url;
        thumbImg.alt = `${altText} ${idx + 1}`;
        btn.appendChild(thumbImg);
        btn.addEventListener('click', (e) => {
          e.stopPropagation();
          els.detailModalImage.src = img.url;
          detailCurrentImage = img.url;
          els.detailModalThumbs.querySelectorAll('button').forEach(b => b.classList.remove('is-active'));
          btn.classList.add('is-active');
        });
        els.detailModalThumbs.appendChild(btn);
      });
    }
  }

  function closeDetailModal() {
    els.detailModal.classList.remove('is-open');
  }

  function bindDetailModal() {
    els.detailModalClose.addEventListener('click', closeDetailModal);
    els.detailModalCloseBtn.addEventListener('click', closeDetailModal);
    els.detailModal.addEventListener('click', (e) => {
      if (e.target === els.detailModal) closeDetailModal();
    });
  }

  /* ---------------- order quantity modal ---------------- */
  let pendingOrderItem = null;

  function openOrderModal(item) {
    pendingOrderItem = item;
    els.orderModalItemName.textContent = item.model_name;
    els.orderQuantityInput.min = '1';
    els.orderQuantityInput.max = String(item.stock_count);
    els.orderQuantityInput.value = '1';
    els.orderQuantityHint.textContent = `${item.stock_count} in stock — max ${item.stock_count} per order.`;
    els.orderModal.classList.add('is-open');
    els.orderQuantityInput.focus();
  }

  function closeOrderModal() {
    els.orderModal.classList.remove('is-open');
    pendingOrderItem = null;
  }

  function bindOrderModal() {
    els.orderModalCancel.addEventListener('click', closeOrderModal);

    els.orderQuantityForm.addEventListener('submit', (e) => {
      e.preventDefault();
      if (!pendingOrderItem) return;

      const quantity = Number(els.orderQuantityInput.value);
      const max = pendingOrderItem.stock_count;

      if (!Number.isInteger(quantity) || quantity < 1) {
        Toast.warning('Enter a quantity of at least 1.');
        return;
      }
      if (quantity > max) {
        Toast.warning(`Only ${max} left in stock — lower the quantity.`);
        return;
      }

      const link = WhatsAppOrder.orderLink(pendingOrderItem, state.whatsappNumber, quantity);
      if (!link) {
        Toast.error('Ordering is temporarily unavailable. Please try again later.');
        return;
      }
      window.open(link, '_blank', 'noopener');
      closeOrderModal();
    });
  }

  /* ---------------- global keyboard support ---------------- */
  function bindGlobalKeyboard() {
    document.addEventListener('keydown', (e) => {
      if (e.key !== 'Escape') return;
      if (els.lightboxModal.classList.contains('is-open')) return closeLightbox();
      if (els.detailModal.classList.contains('is-open')) return closeDetailModal();
      if (els.orderModal.classList.contains('is-open')) return closeOrderModal();
      if (els.miscModal.classList.contains('is-open')) return els.miscModal.classList.remove('is-open');
      if (els.searchOverlay.classList.contains('is-open')) {
        els.searchOverlay.classList.remove('is-open');
        document.body.style.overflow = '';
      }
    });
  }

  /* ---------------- search ---------------- */
  function bindSearch() {
    let debounceHandle = null;

    els.searchToggle.addEventListener('click', () => {
      els.searchOverlay.classList.add('is-open');
      els.searchInput.value = '';
      els.searchResults.innerHTML = '';
      els.searchInput.focus();
      document.body.style.overflow = 'hidden';
    });

    function closeSearch() {
      els.searchOverlay.classList.remove('is-open');
      document.body.style.overflow = '';
    }

    els.searchClose.addEventListener('click', closeSearch);
    els.searchOverlay.addEventListener('keydown', e => { if (e.key === 'Escape') closeSearch(); });

    els.searchInput.addEventListener('input', () => {
      clearTimeout(debounceHandle);
      const q = els.searchInput.value.trim();
      if (!q) { els.searchResults.innerHTML = ''; return; }
      debounceHandle = setTimeout(() => runSearch(q), 320);
    });
  }

  async function runSearch(q) {
    els.searchResults.innerHTML = '<div class="empty-state"><i class="fa-solid fa-spinner fa-spin"></i>Searching…</div>';
    try {
      const { items } = await Api.searchItems(q);
      searchItems = items;
      if (searchFilterBar) searchFilterBar.setTypes(items);
      renderSearch();
    } catch (err) {
      els.searchResults.innerHTML = '';
      const p = document.createElement('div');
      p.className = 'empty-state';
      p.innerHTML = `<i class="fa-solid fa-magnifying-glass"></i>${escapeText(err.message)}`;
      els.searchResults.appendChild(p);
    }
  }

  /* ---------------- misc warning ---------------- */
  function maybeShowMiscWarning() {
    const key = 'an_misc_warning_count';
    const count = Number(localStorage.getItem(key) || 0);
    if (count >= 2) return;
    els.miscModal.classList.add('is-open');
    localStorage.setItem(key, String(count + 1));
  }

  function bindMiscWarningModal() {
    els.miscModalOk.addEventListener('click', () => {
      els.miscModal.classList.remove('is-open');
    });
  }

  /* ---------------- suggestion box ---------------- */
  function bindSuggestionForm() {
    els.suggestForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      const message = els.suggestForm.message.value.trim();
      const contact = els.suggestForm.contact.value.trim();
      if (!message) {
        Toast.warning('Add a short note about what you\u2019d like to see stocked.');
        return;
      }
      const submitBtn = els.suggestForm.querySelector('button[type="submit"]');
      submitBtn.disabled = true;
      try {
        await Api.addSuggestion(message, contact);
        Toast.success('Thanks — your suggestion has been sent to the merchant.');
        els.suggestForm.reset();
      } catch (err) {
        Toast.error(err.message);
      } finally {
        submitBtn.disabled = false;
      }
    });
  }

  /* ---------------- misc utils ---------------- */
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
})();
