// Scheduled function (see netlify.toml) — runs daily and permanently
// deletes suggestions older than 3 weeks. suggestions-list.js already
// hides anything past that age defensively, so this just keeps the table
// itself tidy even if a run is ever missed.
const { getSupabase } = require('./_supabase');

const MAX_AGE_DAYS = 21;

exports.handler = async () => {
  try {
    const supabase = getSupabase();
    const cutoff = new Date(Date.now() - MAX_AGE_DAYS * 24 * 60 * 60 * 1000).toISOString();

    const { error, count } = await supabase
      .from('suggestions')
      .delete({ count: 'exact' })
      .lt('created_at', cutoff);

    if (error) throw error;

    return { statusCode: 200, body: JSON.stringify({ deleted: count || 0 }) };
  } catch (err) {
    return { statusCode: 500, body: JSON.stringify({ error: err.message }) };
  }
};

// Netlify Scheduled Functions: run once a day.
exports.config = { schedule: '@daily' };
