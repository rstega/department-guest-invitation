import { createAuthClient } from 'better-auth/react';
import { adminClient, usernameClient } from 'better-auth/client/plugins';

const baseURL =
  import.meta.env.VITE_BACKEND_URL ||
  (typeof window !== 'undefined' ? window.location.origin : 'http://localhost:5000');

export const authClient = createAuthClient({
  baseURL,
  plugins: [usernameClient(), adminClient()],
});

export function hasPermission(permissions, resource, action) {
  if (!permissions || typeof permissions !== 'object') return false;
  const actions = permissions[resource];
  return Array.isArray(actions) && actions.includes(action);
}
