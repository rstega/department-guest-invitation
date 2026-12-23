class AppError extends Error {
  constructor({ statusCode = 500, code = 'INTERNAL_ERROR', message, userMessage, retryable = false, details = null }) {
    super(message || userMessage || 'Unexpected error');
    this.name = 'AppError';
    this.statusCode = statusCode;
    this.code = code;
    this.userMessage = userMessage || message || 'Something went wrong.';
    this.retryable = retryable;
    this.details = details;
  }
}

function errorHandler(err, req, res, _next) {
  if (err instanceof AppError) {
    return res.status(err.statusCode).json({
      code: err.code,
      message: err.userMessage,
      retryable: err.retryable,
      ...(err.details ? { details: err.details } : {}),
    });
  }

  if (err?.name === 'ZodError') {
    return res.status(400).json({
      code: 'VALIDATION_ERROR',
      message: err.issues?.[0]?.message || 'Invalid request input',
      details: err.issues?.map((i) => ({ path: i.path.join('.'), message: i.message })),
      retryable: false,
    });
  }

  if (err?.code === 11000) {
    return res.status(409).json({
      code: 'DUPLICATE_RECORD',
      message: 'A record with that unique value already exists.',
      retryable: false,
    });
  }

  console.error('[API Error]', {
    method: req.method,
    path: req.originalUrl,
    message: err?.message,
  });

  return res.status(500).json({
    code: 'INTERNAL_ERROR',
    message: 'An unexpected server error occurred. Please try again.',
    retryable: true,
  });
}

module.exports = { AppError, errorHandler };
