// Scheduled every day at 06:00 UTC, which is 08:00 in Zambia. Tells each owner
// who sold something yesterday (and the main account) that the day's sales
// report is ready. The report can be downloaded at any time from the dashboard.
const { getSupabase } = require('./_supabase');
const { notify, notifyMerchant } = require('./_push');
const { zambiaRange, zambiaDate } = require('./_money');

exports.handler = async () => {
  try {
    const supabase = getSupabase();
    const yesterday = zambiaDate(Date.now() - 24 * 3600 * 1000);
    const r = zambiaRange(yesterday, yesterday);
    const { data, error } = await supabase.from('sales').select('branch').gte('sold_at', r.from).lte('sold_at', r.to);
    if (error) throw error;
    const counts = new Map();
    for (const row of data || []) counts.set(row.branch, (counts.get(row.branch) || 0) + 1);
    const total = (data || []).length;
    if (!total) return { statusCode: 200, body: JSON.stringify({ sent: 0 }) };

    const payload = { title: 'Yesterday’s sales report', body: `${yesterday}: ${total} sale${total === 1 ? '' : 's'}. Download the report from your dashboard.`, url: './dashboard.html', tag: 'sales-report' };
    for (const owner of counts.keys()) {
      if (/^m_/.test(owner)) await notifyMerchant(owner, payload);
      else await notify(owner, payload);
    }
    await notify('main', payload);
    return { statusCode: 200, body: JSON.stringify({ sent: counts.size + 1, date: yesterday }) };
  } catch (err) {
    return { statusCode: 500, body: JSON.stringify({ error: err.message }) };
  }
};

exports.config = { schedule: '0 6 * * *' };
