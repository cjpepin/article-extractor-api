const express = require('express');
const config = require('./config/env');
const authMiddleware = require('./middleware/auth');
const { minuteLimiter, dayLimiter } = require('./middleware/rateLimit');
const extractRoute = require('./routes/extract');
const { AppError, buildErrorBody } = require('./services/errors');
const logger = require('./services/logger');

const app = express();

app.disable('x-powered-by');
app.set('trust proxy', config.trustProxy);
app.use(express.json({ limit: '1mb' }));

app.get('/', (req, res) => {
  res.json({
    success: true,
    service: 'article-extractor-api'
  });
});

app.get('/health', (req, res) => {
  res.json({ success: true });
});

app.use(authMiddleware);
app.use(minuteLimiter);
app.use(dayLimiter);
app.use(extractRoute);

app.use((req, res, next) => {
  next(new AppError(404, 'NOT_FOUND', 'Route not found'));
});

app.use((error, req, res, next) => {
  if (error instanceof SyntaxError && error.status === 400 && 'body' in error) {
    return res.status(400).json({
      success: false,
      error: 'INVALID_JSON',
      message: 'Request body must be valid JSON'
    });
  }

  const appError =
    error instanceof AppError
      ? error
      : new AppError(500, 'INTERNAL_ERROR', error.message || 'Unexpected server error');

  if (appError.statusCode >= 500) {
    logger.error('request_failed', {
      error: appError.error,
      message: appError.message,
      stack: error.stack
    });
  }

  res.status(appError.statusCode).json(buildErrorBody(appError));
});

app.listen(config.port, config.host, () => {
  logger.info('server_started', {
    port: config.port,
    host: config.host
  });
});
