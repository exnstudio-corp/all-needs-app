// GET /api/items-overview  (any dashboard login)
// Every model the login can see, with its total stock across those items and a
// breakdown by owner. The owners stay separate in the breakdown:
//   - a branch sees its own items and its siblings' items, each labelled;
//   - a client sees its own items and each of its branches, labelled;
//   - the main account sees the three house branches, and also a list of client
//     accounts and their branches, WITHOUT their stock counts.
const { getSupabase } = require('./_supabase');
const { getBranch } = require('./_auth');
const { visibleScopes, editableScopes, HOUSE_SET } = require('./_ownership');
const { ok, unauthorized, methodNotAllowed, serverError } = require('./_respond');

const HOUSE_LABELS = { main: 'Main', new_station: 'New Station', left_corner: 'Left Corner' };

exports.handler = async (event) => {
  if (event.httpMethod !== 'GET') return methodNotAllowed();
  const branch = getBranch(event);
  if (!branch) return unauthorized();
  try {
    const supabase = getSupabase();
    const visible = await visibleScopes(branch);
    const editable = await editableScopes(branch);
    const { data: items, error } = await supabase.from('items')
      .select('model_name, stock_count, type, branch, target')
      .in('branch', visible).neq('type', 'announcement').not('target', 'eq', '{}');
    if (error) throw error;

    const { data: merchants } = await supabase.from('merchants').select('id, business_name, username');
    const { data: branches } = await supabase.from('branches').select('id, name, merchant_id');
    const merchantName = new Map((merchants || []).map(m => [m.id, m.business_name || m.username || m.id]));
    const branchName = new Map((branches || []).map(b => [b.id, b.name]));

    const labelFor = (owner) => {
      if (HOUSE_SET.includes(owner)) return HOUSE_LABELS[owner];
      if (/^b_/.test(owner)) return branchName.get(owner) || owner;
      if (/^m_/.test(owner)) return owner === branch ? `Own items (${merchantName.get(owner) || owner})` : (merchantName.get(owner) || owner);
      return owner;
    };
    const sectionOrder = (owner) => (owner === branch ? 0 : HOUSE_SET.includes(owner) ? 1 : /^m_/.test(owner) ? 2 : 3);

    const byModel = new Map();
    for (const it of items || []) {
      const key = String(it.model_name).trim().toLowerCase();
      if (!byModel.has(key)) byModel.set(key, { model: it.model_name, total: 0, breakdown: new Map() });
      const entry = byModel.get(key);
      entry.total += Number(it.stock_count || 0);
      const cur = entry.breakdown.get(it.branch) || { owner: it.branch, label: labelFor(it.branch), stock: 0, editable: editable.includes(it.branch) };
      cur.stock += Number(it.stock_count || 0);
      entry.breakdown.set(it.branch, cur);
    }
    const models = Array.from(byModel.values()).map(m => ({
      model: m.model,
      total: m.total,
      out_of_stock: m.total <= 0,
      breakdown: Array.from(m.breakdown.values()).sort((a, b) => sectionOrder(a.owner) - sectionOrder(b.owner) || a.label.localeCompare(b.label))
    })).sort((a, b) => a.model.localeCompare(b.model));

    let clients = null;
    if (branch === 'main') {
      clients = (merchants || []).map(m => ({
        id: m.id,
        name: m.business_name || m.username || m.id,
        branches: (branches || []).filter(b => b.merchant_id === m.id).map(b => b.name)
      }));
    }
    return ok({ models, clients });
  } catch (err) {
    return serverError('Could not load the overview.');
  }
};
