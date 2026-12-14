/* Shared filters for storefront, dashboard and sell. Pure logic first
   (applyFilters, used and tested directly), then a small bar builder. All
   text is set with textContent. Fields are only offered where they make sense
   for that page: the storefront never shows exact stock counts. */
(function () {
  const SORTS = {
    default: { label: 'Featured' },
    price_asc: { label: 'Price: low to high' },
    price_desc: { label: 'Price: high to low' },
    name_asc: { label: 'Name: A to Z' },
    stock_desc: { label: 'Most in stock' },
    stock_asc: { label: 'Least in stock' }
  };

  function isLow(item) {
    const threshold = item.low_stock_threshold != null ? item.low_stock_threshold : 5;
    return Number(item.stock_count) > 0 && Number(item.stock_count) < threshold;
  }

  // Filter state: { type, min, max, status: all|in|low|out, sort }
  function applyFilters(items, state) {
    const s = Object.assign({ type: '', model: '', min: '', max: '', status: 'all', sort: 'default' }, state || {});
    const minV = s.min === '' || s.min == null ? null : Number(s.min);
    const maxV = s.max === '' || s.max == null ? null : Number(s.max);
    let out = items.filter(item => {
      if (s.type && String(item.type || '').toLowerCase() !== String(s.type).toLowerCase()) return false;
      if (s.model && String(item.model_name || '').trim().toLowerCase() !== String(s.model).trim().toLowerCase()) return false;
      if (minV !== null || maxV !== null) {
        if (item.price === null || item.price === undefined) return false;
        if (minV !== null && Number(item.price) < minV) return false;
        if (maxV !== null && Number(item.price) > maxV) return false;
      }
      const stock = Number(item.stock_count || 0);
      if (s.status === 'in' && !(stock > 0)) return false;
      if (s.status === 'out' && stock > 0) return false;
      if (s.status === 'low' && !isLow(item)) return false;
      return true;
    });
    const priceOf = (i) => (i.price === null || i.price === undefined ? null : Number(i.price));
    const cmpNullLast = (a, b, dir) => {
      if (a === null && b === null) return 0;
      if (a === null) return 1;
      if (b === null) return -1;
      return dir * (a - b);
    };
    switch (s.sort) {
      case 'price_asc': out = out.slice().sort((a, b) => cmpNullLast(priceOf(a), priceOf(b), 1)); break;
      case 'price_desc': out = out.slice().sort((a, b) => cmpNullLast(priceOf(a), priceOf(b), -1)); break;
      case 'name_asc': out = out.slice().sort((a, b) => String(a.model_name).localeCompare(String(b.model_name))); break;
      case 'stock_desc': out = out.slice().sort((a, b) => Number(b.stock_count || 0) - Number(a.stock_count || 0)); break;
      case 'stock_asc': out = out.slice().sort((a, b) => Number(a.stock_count || 0) - Number(b.stock_count || 0)); break;
      default: break;
    }
    return out;
  }

  function modelsIn(items) {
    return Array.from(new Set(items.map(i => String(i.model_name || '').trim()).filter(Boolean)))
      .sort((a, b) => a.localeCompare(b));
  }

  function typesIn(items) {
    return Array.from(new Set(items.map(i => String(i.type || '').trim()).filter(Boolean)))
      .sort((a, b) => a.localeCompare(b));
  }

  // Builds a filter bar into `container`. `options`:
  //   fields: array of 'type' | 'price' | 'status' | 'sort'
  //   statusLabels: optional override for the status choices
  //   onChange(state)
  function createBar(container, options) {
    const fields = options.fields || ['type', 'price', 'sort'];
    const state = { type: '', model: '', min: '', max: '', status: 'all', sort: 'default' };
    container.classList.add('filter-bar');
    container.innerHTML = '';
    const make = (tag, attrs, text) => {
      const el = document.createElement(tag);
      Object.entries(attrs || {}).forEach(([k, v]) => { if (k === 'class') el.className = v; else el.setAttribute(k, v); });
      if (text !== undefined) el.textContent = text;
      return el;
    };
    const emit = () => options.onChange && options.onChange({ ...state });

    const selects = {};
    if (fields.includes('model')) {
      const wrap = make('label', { class: 'filter-field' });
      wrap.appendChild(make('span', { class: 'filter-label' }, 'Model'));
      const sel = make('select', { id: 'filterModel', 'aria-label': 'Filter by model' });
      sel.appendChild(make('option', { value: '' }, 'Choose a type first'));
      sel.disabled = true;
      sel.addEventListener('change', () => { state.model = sel.value; emit(); });
      wrap.appendChild(sel); container.appendChild(wrap);
      selects.model = sel;
    }
    if (fields.includes('type')) {
      const wrap = make('label', { class: 'filter-field' });
      wrap.appendChild(make('span', { class: 'filter-label' }, 'Type'));
      const sel = make('select', { id: 'filterType', 'aria-label': 'Filter by type' });
      sel.appendChild(make('option', { value: '' }, 'All types'));
      sel.addEventListener('change', () => { state.type = sel.value; rebuildModels(); state.model = ''; emit(); });
      wrap.appendChild(sel); container.appendChild(wrap);
      selects.type = sel;
    }
    if (fields.includes('price')) {
      const wrap = make('div', { class: 'filter-field filter-price' });
      wrap.appendChild(make('span', { class: 'filter-label' }, 'Price (K)'));
      const min = make('input', { type: 'number', min: '0', placeholder: 'Min', 'aria-label': 'Minimum price', inputmode: 'numeric' });
      const max = make('input', { type: 'number', min: '0', placeholder: 'Max', 'aria-label': 'Maximum price', inputmode: 'numeric' });
      min.addEventListener('input', () => { state.min = min.value; emit(); });
      max.addEventListener('input', () => { state.max = max.value; emit(); });
      wrap.appendChild(min); wrap.appendChild(make('span', { class: 'filter-dash' }, '–')); wrap.appendChild(max);
      container.appendChild(wrap);
    }
    if (fields.includes('status')) {
      const wrap = make('label', { class: 'filter-field' });
      wrap.appendChild(make('span', { class: 'filter-label' }, 'Stock'));
      const sel = make('select', { 'aria-label': 'Filter by stock level' });
      const labels = Object.assign({ all: 'All', in: 'In stock', low: 'Low stock', out: 'Out of stock' }, options.statusLabels || {});
      Object.entries(labels).forEach(([v, t]) => sel.appendChild(make('option', { value: v }, t)));
      sel.addEventListener('change', () => { state.status = sel.value; emit(); });
      wrap.appendChild(sel); container.appendChild(wrap);
    }
    if (fields.includes('sort')) {
      const wrap = make('label', { class: 'filter-field' });
      wrap.appendChild(make('span', { class: 'filter-label' }, 'Sort'));
      const sel = make('select', { 'aria-label': 'Sort order' });
      Object.entries(SORTS).filter(([v]) => v === 'default' || !options.sortKeys || options.sortKeys.includes(v))
        .forEach(([v, o]) => sel.appendChild(make('option', { value: v }, o.label)));
      sel.addEventListener('change', () => { state.sort = sel.value; emit(); });
      wrap.appendChild(sel); container.appendChild(wrap);
    }
    const reset = make('button', { type: 'button', class: 'btn btn-ghost filter-reset' });
    reset.textContent = 'Clear filters';
    reset.addEventListener('click', () => {
      Object.assign(state, { type: '', model: '', min: '', max: '', status: 'all', sort: 'default' });
      container.querySelectorAll('select').forEach(s => { s.selectedIndex = 0; });
      container.querySelectorAll('input').forEach(i => { i.value = ''; });
      if (selects.type) selects.type.value = '';
      if (selects.model) selects.model.value = '';
      emit();
    });
    container.appendChild(reset);

    // Models offered follow the chosen type: type first, then model.
    let knownItems = [];
    let catalogPairs = null;
    function rebuildModels() {
      if (!selects.model) return;
      // Type first: no type chosen means no model list at all.
      selects.model.disabled = !state.type;
      if (!state.type) {
        selects.model.innerHTML = '';
        selects.model.appendChild(make('option', { value: '' }, 'Choose a type first'));
        state.model = '';
        selects.model.value = '';
        return;
      }
      // With a catalog: every specific model of this type, in stock or not.
      // Without one: the models present in the loaded items.
      const names = catalogPairs
        ? Array.from(new Set(catalogPairs
            .filter(p => String(p.type).toLowerCase() === String(state.type).toLowerCase())
            .map(p => p.model))).sort((a, b) => a.localeCompare(b))
        : modelsIn(state.type
            ? knownItems.filter(i => String(i.type || '').toLowerCase() === String(state.type).toLowerCase())
            : knownItems);
      const keep = state.model;
      selects.model.innerHTML = '';
      selects.model.appendChild(make('option', { value: '' }, 'All models'));
      names.forEach(m => selects.model.appendChild(make('option', { value: m }, m)));
      if (keep && !names.some(m => m.toLowerCase() === keep.toLowerCase())) state.model = '';
      selects.model.value = state.model;
    }

    return {
      state,
      setCatalog(pairs) {
        catalogPairs = Array.isArray(pairs) ? pairs : null;
        rebuildModels();
      },
      setTypes(items) {
        knownItems = items || [];
        if (selects.type) {
          const keep = state.type;
          selects.type.innerHTML = '';
          selects.type.appendChild(make('option', { value: '' }, 'All types'));
          typesIn(items).forEach(t => selects.type.appendChild(make('option', { value: t }, t)));
          if (keep && !typesIn(items).includes(keep)) state.type = '';
          selects.type.value = state.type;
        }
        rebuildModels();
      }
    };
  }

  window.StoreFilters = { applyFilters, createBar, typesIn, SORTS };
})();
