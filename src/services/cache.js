const crypto = require('crypto');
const NodeCache = require('node-cache');
const config = require('../config/env');

const cache = new NodeCache({
  stdTTL: config.cacheTtlSeconds,
  useClones: false
});

function createCacheKey(url) {
  return crypto.createHash('sha256').update(url).digest('hex');
}

function get(url) {
  return cache.get(createCacheKey(url)) || null;
}

function set(url, value) {
  cache.set(createCacheKey(url), value);
}

module.exports = {
  createCacheKey,
  get,
  set
};
