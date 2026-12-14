// Item-image bucket pool: item-images-1..15, 45MB/bucket cap.
// (kept as its own file/name for backward compatibility with upload-image.js)
const { makeBucketPool } = require('./_bucket-pool');

const pool = makeBucketPool({
  prefix: 'item-images-',
  count: 15,
  maxBytes: 45 * 1024 * 1024, // 45MB/bucket -> ~675MB across 15, safely under free-tier storage
  usageTable: 'bucket_usage'
});

module.exports = {
  pickBucket: pool.pickBucket,
  recordUsage: pool.recordUsage,
  bucketName: pool.bucketName,
  BUCKET_COUNT: pool.count,
  MAX_BUCKET_BYTES: pool.maxBytes
};
