export class AppError extends Error {
  constructor({ code = 'UNKNOWN_ERROR', message, userMessage, retryable = false, cause = null }) {
    super(message || userMessage || 'Unexpected error');
    this.name = 'AppError';
    this.code = code;
    this.userMessage = userMessage || message || 'Something went wrong. Please try again.';
    this.retryable = retryable;
    this.cause = cause;
  }
}

export function toUserMessage(err, fallback = 'Request failed. Please try again.') {
  if (!err) return fallback;
  if (err instanceof AppError) return err.userMessage;
  if (err.response?.data?.message) return err.response.data.message;
  if (err.code === 'ERR_NETWORK' || err.message === 'Network Error') {
    return 'Cannot reach the server. Check your connection and try again.';
  }
  if (err.message) return err.message;
  return fallback;
}
