const path = require('path');
const dotenv = require('dotenv');

dotenv.config({ path: path.resolve(process.cwd(), '.env') });

function parseApiKeys(raw) {
  return (raw || '')
    .split(',')
    .map((key) => key.trim())
    .filter(Boolean);
}

function parseBoolean(raw, defaultValue) {
  if (typeof raw === 'undefined') {
    return defaultValue;
  }

  return String(raw).trim().toLowerCase() === 'true';
}

const config = {
  port: Number.parseInt(process.env.PORT || '3000', 10),
  host: process.env.HOST || '0.0.0.0',
  trustProxy: parseBoolean(process.env.TRUST_PROXY, true),
  openAiApiKey: process.env.OPENAI_API_KEY || '',
  validApiKeys: parseApiKeys(process.env.VALID_API_KEYS),
  rapidApiProxySecret: (process.env.RAPIDAPI_PROXY_SECRET || '').trim(),
  cacheTtlSeconds: Number.parseInt(process.env.CACHE_TTL_SECONDS || '21600', 10),
  requestTimeoutMs: Number.parseInt(process.env.REQUEST_TIMEOUT_MS || '10000', 10),
  userAgent:
    process.env.USER_AGENT ||
    'Mozilla/5.0 (compatible; ArticleExtractorBot/1.0; +https://yourdomain.com/bot)'
};

module.exports = config;
