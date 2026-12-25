/**
 * ============================================================================
 * SPX – TELE LINE MANAGEMENT V2.0 | Module: js/api.js
 * Developed by Phan Thành Đạt | © 2026 Phan Thành Đạt. All rights reserved.
 * Giao tiếp API GET/POST với Google Apps Script, kèm timeout & token xác thực.
 * ============================================================================
 */

window.SPXApi = (() => {
  function getBaseUrl() {
    const s = window.SPXAuth.getSession();
    return (s && s.apiUrl) || window.SPX_CONFIG.DEFAULT_API_URL || '';
  }

  function getAuthPayload() {
    const s = window.SPXAuth.getSession();
    if (!s) return {};
    return { authUser: s.user || '', authToken: s.token || '' };
  }

  async function fetchWithTimeout(url, options = {}) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), window.SPX_CONFIG.REQUEST_TIMEOUT_MS);
    try {
      const res = await fetch(url, { ...options, signal: controller.signal });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      return await res.json();
    } finally {
      clearTimeout(timer);
    }
  }

  async function get(params, overrideUrl = '') {
    const base = overrideUrl || getBaseUrl();
    if (!base) throw new Error('Chưa cấu hình URL API (/exec).');
    const auth = getAuthPayload();
    const qs = new URLSearchParams({ ...params, ...auth }).toString();
    return fetchWithTimeout(`${base}?${qs}`, { method: 'GET' });
  }

  async function post(body) {
    const base = getBaseUrl();
    if (!base) throw new Error('Chưa cấu hình URL API (/exec).');
    const auth = getAuthPayload();
    // Dùng text/plain để tránh lỗi CORS preflight với Google Apps Script
    return fetchWithTimeout(base, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify({ ...body, ...auth })
    });
  }

  return { get, post, getBaseUrl };
})();
