const config = require('../config/env');
const { AppError } = require('../services/errors');

function buildRapidApiIdentity(req) {
  const rapidUser = req.header('X-RapidAPI-User') || req.header('X-Rapidapi-User');
  const rapidSubscription =
    req.header('X-RapidAPI-Subscription') || req.header('X-Rapidapi-Subscription');
  const identity = rapidUser || rapidSubscription || req.ip || 'unknown';
  return `rapidapi:${identity}`;
}

function authMiddleware(req, res, next) {
  const rapidProxySecret =
    req.header('X-RapidAPI-Proxy-Secret') || req.header('X-Rapidapi-Proxy-Secret');
  if (config.rapidApiProxySecret && rapidProxySecret === config.rapidApiProxySecret) {
    req.apiKey = buildRapidApiIdentity(req);
    return next();
  }

  const apiKey = req.header('X-API-Key');
  if (config.validApiKeys.length > 0 && apiKey && config.validApiKeys.includes(apiKey)) {
    req.apiKey = apiKey;
    return next();
  }

  if (config.rapidApiProxySecret) {
    return next(
      new AppError(403, 'INVALID_API_KEY', 'A valid X-API-Key or RapidAPI proxy secret is required')
    );
  }

  if (config.validApiKeys.length === 0) {
    return next(
      new AppError(
        500,
        'INTERNAL_ERROR',
        'No authentication method is configured. Set VALID_API_KEYS or RAPIDAPI_PROXY_SECRET'
      )
    );
  }

  if (!apiKey || !config.validApiKeys.includes(apiKey)) {
    return next(new AppError(403, 'INVALID_API_KEY', 'A valid X-API-Key header is required'));
  }

  req.apiKey = apiKey;
  return next();
}

module.exports = authMiddleware;
