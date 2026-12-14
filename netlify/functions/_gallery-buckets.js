// Gallery-image bucket pool: gallery-images-1..20, separate from the
// item-image pool per the brief ("uses their own buckets 1 to 20").
const { makeBucketPool } = require('./_bucket-pool');

const pool = makeBucketPool({
  prefix: 'gallery-images-',
  count: 20,
  maxBytes: 45 * 1024 * 1024, // 45MB/bucket -> ~900MB across 20
  usageTable: 'gallery_bucket_usage'
});

module.exports = {
  pickBucket: pool.pickBucket,
  recordUsage: pool.recordUsage,
  bucketName: pool.bucketName,
  BUCKET_COUNT: pool.count,
  MAX_BUCKET_BYTES: pool.maxBytes
};
