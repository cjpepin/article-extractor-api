class AppError extends Error {
  constructor(statusCode, error, message, details = {}) {
    super(message);
    this.name = 'AppError';
    this.statusCode = statusCode;
    this.error = error;
    this.details = details;
  }
}

function buildErrorBody(appError) {
  return {
    success: false,
    error: appError.error,
    message: appError.message,
    ...appError.details
  };
}

module.exports = {
  AppError,
  buildErrorBody
};
