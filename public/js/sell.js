/* Sell page. A four-step sale: 1 Sell (the item), 2 Model and units,
   3 Price, 4 Confirm. Only items in the signed-in login's jurisdiction are
   listed; the server enforces that again. Text is set with textContent only. */
(function () {
  const STEPS = ['Sell', 'Model and units', 'Price', 'Confirm'];
  let items = [];
  let filterBar = null;
  let step = 0;
  let chosen = null;      // the item being sold
  let units = 1;
  let unitPrice = null;   // typed price per unit

  function money(n) {
    const v = Number(n);
    return 'K' + (Number.isInteger(v) ? v.toLocaleString('en-US') : v.toFixed(2));
  }
  function pct(ideal, actual) {
    if (!ideal) return null;
    return Math.round(((actual - ideal) / ideal) * 1000) / 10;
  }
  const $ = (id) => document.getElementById(id);
  function setError(msg) { const e = $('sellError'); e.textContent = msg || ''; e.hidden = !msg; }

  function renderSteps() {
    const bar = $('sellSteps');
    bar.innerHTML = '';
    STEPS.forEach((label, i) => {
      const s = document.createElement('span');
      s.className = 'sell-step' + (i === step ? ' is-current' : i < step ? ' is-done' : '');
      s.textContent = `${i + 1}. ${label}`;
      bar.appendChild(s);
    });
  }

  function body(...nodes) {
    const b = $('sellBody');
    b.innerHTML = '';
    nodes.forEach(n => b.appendChild(n));
  }
  function para(text, cls) {
    const p = document.createElement('p');
    p.className = cls || 'inbox-meta';
    p.textContent = text;
    return p;
  }

  function show() {
    renderSteps();
    setError('');
    $('sellBack').hidden = step === 0;
    $('sellNext').textContent = step === 3 ? 'Confirm sale' : 'Continue';
    if (step === 0) {
      $('sellTitle').textContent = `Sell ${chosen.model_name}`;
      body(para(`${chosen.stock_count} in stock${chosen.owner_label ? ' · ' + chosen.owner_label : ''}.`),
           para(chosen.price === null ? 'No price listed yet — you will type one.' : `Listed at ${money(chosen.price)} each.`));
    } else if (step === 1) {
      $('sellTitle').textContent = 'Select the model and units sold';
      const sel = document.createElement('select');
      sel.id = 'sellModel';
      sel.setAttribute('aria-label', 'Model');
      items.forEach(i => {
        const o = document.createElement('option');
        o.value = i.id;
        o.textContent = `${i.model_name} (${i.stock_count} left)`;
        if (chosen && i.id === chosen.id) o.selected = true;
        sel.appendChild(o);
      });
      const label = document.createElement('label');
      label.className = 'field-label';
      label.textContent = 'Model';
      label.setAttribute('for', 'sellModel');
      const units_ = document.createElement('input');
      units_.type = 'number';
      units_.id = 'sellUnits';
      units_.min = '1';
      units_.step = '1';
      units_.value = String(units);
      units_.setAttribute('aria-label', 'Units sold');
      const label2 = document.createElement('label');
      label2.className = 'field-label';
      label2.textContent = 'Units sold';
      label2.setAttribute('for', 'sellUnits');
      body(label, sel, label2, units_);
      sel.addEventListener('change', () => { chosen = items.find(i => i.id === sel.value) || chosen; units_.max = chosen.stock_count; });
      units_.max = chosen.stock_count;
    } else if (step === 2) {
      $('sellTitle').textContent = 'Price';
      const price = document.createElement('input');
      price.type = 'number';
      price.id = 'sellPrice';
      price.min = '0';
      price.step = '0.01';
      price.value = unitPrice !== null ? String(unitPrice) : (chosen.price !== null ? String(chosen.price) : '');
      price.setAttribute('aria-label', 'Price per unit');
      const label = document.createElement('label');
      label.className = 'field-label';
      label.setAttribute('for', 'sellPrice');
      label.textContent = 'Price per unit (kwacha)';
      const live = document.createElement('div');
      live.id = 'sellLive';
      live.className = 'sell-live';
      body(label, price, live);
      const update = () => {
        const p = Number(price.value);
        const total = units * p;
        const ideal = chosen.price === null ? null : units * chosen.price;
        const v = pct(ideal, total);
        const parts = [`Total: ${money(total)}`];
        if (ideal !== null) parts.push(`Listed total: ${money(ideal)}`);
        live.textContent = parts.join(' · ');
        if (v !== null) {
          const s = document.createElement('span');
          s.className = v >= 0 ? 'variance-up' : 'variance-down';
          s.textContent = ` ${v >= 0 ? '+' : ''}${v}%`;
          live.appendChild(s);
        }
      };
      price.addEventListener('input', update);
      update();
    } else if (step === 3) {
      $('sellTitle').textContent = 'Confirm the sale';
      const p = unitPrice;
      const total = units * p;
      const ideal = chosen.price === null ? null : units * chosen.price;
      body(para(`${units} × ${chosen.model_name} at ${money(p)} each`, 'sell-summary'),
           para(`Total: ${money(total)}`, 'sell-summary'),
           para(ideal === null ? 'No listed price, so there is no expected total.' : `Expected from the listed price: ${money(ideal)}`));
    }
  }

  function readStep() {
    setError('');
    if (step === 1) {
      const sel = $('sellModel');
      chosen = items.find(i => i.id === sel.value) || chosen;
      const n = Number($('sellUnits').value);
      if (!Number.isInteger(n) || n < 1) return setError('Enter the units sold (1 or more).');
      if (n > chosen.stock_count) return setError(`Only ${chosen.stock_count} left in stock.`);
      units = n;
    }
    if (step === 2) {
      const p = Number($('sellPrice').value);
      if (!Number.isFinite(p) || p < 0 || $('sellPrice').value === '') return setError('Enter the price per unit (zero or more).');
      unitPrice = p;
    }
    return true;
  }

  function openFlow(item) {
    chosen = item;
    units = 1;
    unitPrice = null;
    step = 0;
    $('sellModal').classList.add('is-open');
    show();
  }
  function closeFlow() { $('sellModal').classList.remove('is-open'); }

  function newId() {
    if (window.crypto && crypto.randomUUID) return crypto.randomUUID();
    return 'a-' + Date.now() + '-' + Math.random().toString(16).slice(2);
  }

  async function confirmSale() {
    const btn = $('sellNext');
    btn.disabled = true;
    const clientId = newId();
    const payload = { item_id: chosen.id, units: units, unit_price: unitPrice, model_name: chosen.model_name };
    try {
      const r = await Api.confirmSale(payload.item_id, payload.units, payload.unit_price, clientId);
      closeFlow();
      if (window.Toast) Toast.success(`Sold ${units} × ${chosen.model_name}. ${money(r.total)} recorded.`);
      await load();
    } catch (err) {
      if (err.network && window.Offline) {
        // No connection: keep the sale on the phone. It is recorded when the connection returns.
        await Offline.queueSale(clientId, payload);
        closeFlow();
        if (window.Toast) Toast.warning('No connection. Sale saved on this phone and will be recorded when you are back online.');
        await refreshPending();
        return;
      }
      setError(err.message);
    } finally {
      btn.disabled = false;
    }
  }

  function renderList(filter) {
    const list = $('sellList');
    list.innerHTML = '';
    const q = (filter || '').trim().toLowerCase();
    const byName = q ? items.filter(i => i.model_name.toLowerCase().includes(q)) : items;
    const shown = StoreFilters.applyFilters(byName, filterBar ? filterBar.state : {});
    if (!shown.length) {
      const empty = document.createElement('div');
      empty.className = 'empty-state';
      empty.textContent = q ? 'No matches for that search.' : 'Nothing to sell yet. Items you add with stock appear here.';
      list.appendChild(empty);
      return;
    }
    shown.forEach(item => {
      const card = document.createElement('article');
      card.className = 'item-card';
      const tag = document.createElement('span');
      tag.className = 'stock-tag';
      tag.textContent = `${item.stock_count} left`;
      card.appendChild(tag);
      const owner = document.createElement('span');
      owner.className = 'item-type';
      owner.textContent = item.owner_label ? (item.own === false ? `From ${item.owner_label}` : item.owner_label) : '';
      if (item.own === false) owner.classList.add('owner-tag');
      const name = document.createElement('h3');
      name.className = 'item-name';
      name.textContent = item.model_name;
      const price = document.createElement('span');
      price.className = item.price === null ? 'item-price is-unset' : 'item-price';
      price.textContent = item.price === null ? 'No price listed' : money(item.price) + ' each';
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'btn btn-primary';
      btn.innerHTML = '<i class="fa-solid fa-cash-register"></i>Sell';
      btn.addEventListener('click', () => openFlow(item));
      card.appendChild(owner);
      if (item.is_bulk) { const b = document.createElement('span'); b.className = 'bulk-tag'; b.textContent = 'Bulk'; card.appendChild(b); }
      card.appendChild(name);
      card.appendChild(price);
      card.appendChild(btn);
      list.appendChild(card);
    });
  }

  async function load() {
    try {
      const r = await Api.listSellable();
      items = r.items;
      if (window.Offline) Offline.cacheSet('sellable', items);
      setOffline(false);
    } catch (err) {
      // Offline: use the last stock list saved on this phone.
      const cached = window.Offline ? await Offline.cacheGet('sellable') : null;
      if (!cached) { $('sellList').textContent = err.message; return; }
      items = cached;
      setOffline(true);
    }
    if (filterBar) filterBar.setTypes(items);
    renderList($('sellSearch').value);
  }

  function setOffline(isOffline) {
    const note = $('offlineNote');
    if (note) note.hidden = !isOffline;
  }

  // Sends saved sales once the phone has a connection.
  async function refreshPending() {
    const box = $('pendingNote');
    if (!box || !window.Offline) return;
    const rows = await Offline.listSales();
    const pending = rows.filter(r => r.status === 'pending').length;
    const failed = rows.filter(r => r.status === 'failed');
    box.hidden = rows.length === 0;
    box.textContent = '';
    if (pending) box.textContent += `${pending} sale${pending === 1 ? '' : 's'} waiting to be recorded. `;
    if (failed.length) box.textContent += `${failed.length} sale${failed.length === 1 ? '' : 's'} could not be recorded: ${failed[0].error}`;
  }

  async function syncSales() {
    if (!window.Offline || (window.navigator && navigator.onLine === false)) return refreshPending();
    try {
      await Offline.flush(function (payload, clientId) {
        return Api.confirmSale(payload.item_id, payload.units, payload.unit_price, clientId);
      });
    } catch (err) { /* try again next time */ }
    await refreshPending();
  }

  document.addEventListener('DOMContentLoaded', () => {
    if (!Api.getToken()) { window.location.href = './dashboard.html'; return; }
    $('sellWho').textContent = 'Record a sale from your stock';
    $('sellSearch').addEventListener('input', (e) => renderList(e.target.value));
    filterBar = StoreFilters.createBar($('sellFilters'), { fields: ['type', 'model', 'price', 'sort'], onChange: () => renderList($('sellSearch').value) });
    $('sellBack').addEventListener('click', () => { step = Math.max(0, step - 1); show(); });
    $('sellNext').addEventListener('click', () => {
      if (step === 3) return confirmSale();
      if (readStep() === true) { step += 1; show(); }
    });
    $('sellModal').addEventListener('click', (e) => { if (e.target === $('sellModal')) closeFlow(); });
    document.addEventListener('keydown', (e) => { if (e.key === 'Escape') closeFlow(); });
    load();
    refreshPending();
    syncSales();
    window.addEventListener('online', () => { setOffline(false); load(); syncSales(); });
    window.addEventListener('offline', () => setOffline(true));
    setInterval(syncSales, 60000);
  });
})();
