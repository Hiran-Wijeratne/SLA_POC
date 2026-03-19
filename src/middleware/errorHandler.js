const logger = require('../utils/logger');

function errorHandler(err, req, res, _next) {
  // Log full error server-side
  logger.error({
    message: err.message,
    stack: err.stack,
    path: req.path,
    method: req.method,
  });

  // Determine if this is an Axios error from OneMap
  if (err.response) {
    return res.status(502).json({
      error: 'OneMap API error',
      status: err.response.status,
      detail: err.response.data || 'No response body',
    });
  }

  // Circuit breaker open
  if (err.message && err.message.includes('circuit OPEN')) {
    return res.status(503).json({
      error: 'Service temporarily unavailable',
      detail: err.message,
    });
  }

  // Generic error — never leak stack traces to client
  const statusCode = err.statusCode || 500;
  res.status(statusCode).json({
    error: err.message || 'Internal server error',
  });
}

module.exports = errorHandler;
