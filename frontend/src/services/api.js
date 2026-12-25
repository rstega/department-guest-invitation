import axios from 'axios';

/**
 * Ensure the configured API base URL always ends with `/api` so calls like
 * `api.get('/me')` do not 404 when `VITE_API_URL` is set to a bare origin.
 */
export function normalizeApiBaseUrl(rawUrl) {
  if (typeof rawUrl !== 'string') return '/api';
  const trimmed = rawUrl.trim().replace(/\/+$/, '');
  if (!trimmed) return '/api';
  if (trimmed === '/api' || trimmed.endsWith('/api')) return trimmed;
  return `${trimmed}/api`;
}

const baseURL = normalizeApiBaseUrl(import.meta.env.VITE_API_URL);

const api = axios.create({
  baseURL,
  withCredentials: true,
  timeout: 15000,
});

export default api;
