// Generic rotating-bucket-pool factory. Given a prefix/count/table, returns
// { pickBucket, recordUsage } that spread uploads across N Supabase Storage
// buckets, spilling into the next one once a bucket nears its cap. Used to
// build both the item-image pool (15 buckets) and the gallery pool (20).
const { getSupabase } = require('./_supabase');

function makeBucketPool({ prefix, count, maxBytes, usageTable }) {
  function bucketName(n) {
    return `${prefix}${n}`;
  }

  async function pickBucket(fileSize) {
    const supabase = getSupabase();
    const { data, error } = await supabase
      .from(usageTable)
      .select('bucket_name, used_bytes');

    if (error) throw error;

    const usage = new Map(data.map(row => [row.bucket_name, row.used_bytes]));

    for (let n = 1; n <= count; n++) {
      const name = bucketName(n);
      const used = usage.get(name) || 0;
      if (used + fileSize <= maxBytes) {
        return name;
      }
    }
    return null; // every bucket in the pool is full
  }

  async function recordUsage(bucket, deltaBytes) {
    const supabase = getSupabase();
    const { data, error: readError } = await supabase
      .from(usageTable)
      .select('used_bytes')
      .eq('bucket_name', bucket)
      .single();

    if (readError) throw readError;

    const nextUsed = Math.max(0, (data.used_bytes || 0) + deltaBytes);
    const { error: writeError } = await supabase
      .from(usageTable)
      .update({ used_bytes: nextUsed })
      .eq('bucket_name', bucket);

    if (writeError) throw writeError;
  }

  return { pickBucket, recordUsage, bucketName, count, maxBytes };
}

module.exports = { makeBucketPool };
