const dns = require('dns').promises;
const net = require('net');
const axios = require('axios');
const config = require('../config/env');
const { BLOCKED_DOMAINS } = require('../config/blockedDomains');
const { AppError } = require('./errors');

function isPrivateIpv4(ip) {
  const parts = ip.split('.').map((part) => Number.parseInt(part, 10));
  if (parts.length !== 4 || parts.some(Number.isNaN)) {
    return false;
  }

  if (parts[0] === 10 || parts[0] === 127) {
    return true;
  }

  if (parts[0] === 192 && parts[1] === 168) {
    return true;
  }

  return parts[0] === 172 && parts[1] >= 16 && parts[1] <= 31;
}

function isBlockedHostname(hostname) {
  const lower = hostname.toLowerCase();
  return BLOCKED_DOMAINS.includes(lower) || lower.endsWith('.localhost');
}

function assertSafeHostnameSync(hostname) {
  if (isBlockedHostname(hostname)) {
    throw new AppError(403, 'FORBIDDEN_URL', 'Private or blocked URLs are not permitted');
  }

  if (net.isIP(hostname) && isPrivateIp(hostname)) {
    throw new AppError(403, 'FORBIDDEN_URL', 'Private or blocked URLs are not permitted');
  }
}

function isPrivateIp(ip) {
  if (net.isIPv4(ip)) {
    return isPrivateIpv4(ip);
  }

  if (net.isIPv6(ip)) {
    const normalized = ip.toLowerCase();
    return normalized === '::1' || normalized.startsWith('fc') || normalized.startsWith('fd') || normalized.startsWith('fe80');
  }

  return false;
}

async function assertSafeUrl(targetUrl) {
  let parsed;
  try {
    parsed = new URL(targetUrl);
  } catch (error) {
    throw new AppError(400, 'INVALID_URL', 'url must be a valid http or https URL');
  }

  if (!['http:', 'https:'].includes(parsed.protocol)) {
    throw new AppError(400, 'INVALID_URL', 'url must be a valid http or https URL');
  }

  assertSafeHostnameSync(parsed.hostname);

  try {
    const records = await dns.lookup(parsed.hostname, { all: true });
    if (records.some((record) => isPrivateIp(record.address))) {
      throw new AppError(403, 'FORBIDDEN_URL', 'Private or blocked URLs are not permitted');
    }
  } catch (error) {
    if (error instanceof AppError) {
      throw error;
    }
  }

  return parsed;
}

async function fetchUrl(targetUrl) {
  await assertSafeUrl(targetUrl);

  try {
    const response = await axios.get(targetUrl, {
      timeout: config.requestTimeoutMs,
      maxRedirects: 5,
      responseType: 'text',
      beforeRedirect: (options) => {
        assertSafeHostnameSync(options.hostname || '');
      },
      headers: {
        'User-Agent': config.userAgent,
        Accept: 'text/html,application/xhtml+xml'
      },
      validateStatus: () => true
    });

    if (response.status >= 400) {
      const isChallengePage =
        String(response.headers['cf-mitigated'] || '').toLowerCase() === 'challenge' ||
        /attention required|just a moment|captcha|verify you are human/i.test(String(response.data || ''));

      throw new AppError(
        502,
        'FETCH_FAILED',
        isChallengePage
          ? 'Target URL blocked automated access'
          : 'Target URL returned an error',
        {
          status: response.status
        }
      );
    }

    const contentType = response.headers['content-type'] || '';
    if (!contentType.toLowerCase().includes('text/html')) {
      throw new AppError(422, 'UNSUPPORTED_CONTENT_TYPE', 'URL does not point to an HTML page');
    }

    return {
      html: response.data,
      status: response.status,
      headers: response.headers,
      finalUrl: response.request?.res?.responseUrl || targetUrl
    };
  } catch (error) {
    if (error instanceof AppError) {
      throw error;
    }

    if (error.code === 'ECONNABORTED') {
      throw new AppError(408, 'FETCH_TIMEOUT', 'Target URL did not respond within 10 seconds');
    }

    throw new AppError(502, 'FETCH_FAILED', 'Target URL returned an error');
  }
}

module.exports = {
  fetchUrl,
  assertSafeUrl
};
