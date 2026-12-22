import axios from 'axios';

/**
 * Token-based API client.
 * - Attaches `Authorization: Bearer <JWT>` to every request
 * - On 401 (expired/invalid token) clears the session and goes to /login
 */
const client = axios.create({ baseURL: '/api', timeout: 15000 });

client.interceptors.request.use((config) => {
  const token = localStorage.getItem('token');
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
    // Secondary channel: survives proxies that strip the Authorization header
    config.headers['X-Access-Token'] = token;
  }
  return config;
});

client.interceptors.response.use(
  (res) => res,
  async (error) => {
    const status = error.response?.status;
    const payload = error.response?.data;
    const cfg = error.config || {};
    const url = cfg.url || '';
    const isAuthCall = url.includes('/auth/login') || url.includes('/auth/register');
    const token = localStorage.getItem('token');

    // 401 "Authentication required" means the token never arrived
    // (a proxy dropped the headers) — retry once with it in the query string.
    if (
      status === 401 &&
      payload?.error === 'Authentication required' &&
      token &&
      !isAuthCall &&
      !cfg.__retriedWithQuery
    ) {
      cfg.__retriedWithQuery = true;
      cfg.params = { ...(cfg.params || {}), access_token: token };
      return client(cfg);
    }

    if (status === 401 && !isAuthCall) {
      localStorage.removeItem('token');
      localStorage.removeItem('user');
      if (!window.location.pathname.startsWith('/login')) {
        window.location.href = '/login';
      }
    }
    return Promise.reject(error);
  }
);

export default client;
