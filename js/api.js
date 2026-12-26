/**
 * ============================================================================
 * SPX – TELE LINE MANAGEMENT V3.0 | Module: js/api.js
 * Developed by Phan Thành Đạt | © 2026 Phan Thành Đạt. All rights reserved.
 * Tự động kết nối API_URL, gửi Session Token, tự thử lại khi lỗi mạng & đo ms.
 * ============================================================================
 */

window.SPXApi = (() => {
  function getApiUrl() {
    const url = (window.SPX_CONFIG.API_URL || '').trim();
    if (!url || url.includes('THAY_URL_EXEC')) {
      throw new Error('Chưa dán URL Web App (/exec) vào file config.js.');
    }
    return url;
  }

  function getSessionToken() {
    const s = window.SPXAuth.getSession();
    return s ? (s.sessionToken || '') : '';
  }

  async function requestWithRetry(url, options, retries = window.SPX_CONFIG.MAX_RETRIES) {
    let lastErr;
    for (let attempt = 0; attempt <= retries; attempt++) {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), window.SPX_CONFIG.REQUEST_TIMEOUT_MS);
      try {
        const res = await fetch(url, { ...options, signal: controller.signal });
        clearTimeout(timer);
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const json = await res.json();
        if (json && json.authExpired) {
          window.SPXAuth.clearSession();
          location.reload();
          throw new Error('Phiên đăng nhập đã hết hạn.');
        }
        return json;
      } catch (err) {
        clearTimeout(timer);
        lastErr = err;
        if (attempt < retries) {
          await new Promise(r => setTimeout(r, window.SPX_CONFIG.RETRY_DELAY_MS * (attempt + 1)));
        }
      }
    }
    throw lastErr;
  }

  async function get(params) {
    const base = getApiUrl();
    const qs = new URLSearchParams({ ...params, sessionToken: getSessionToken() }).toString();
    return requestWithRetry(`${base}?${qs}`, { method: 'GET' });
  }

  async function post(body, retries = window.SPX_CONFIG.MAX_RETRIES) {
    const base = getApiUrl();
    return requestWithRetry(base, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify({ ...body, sessionToken: getSessionToken() })
    }, retries);
  }

  function getBaseWts() {
    return get({ action: 'getBaseWts' });
  }

  function saveBaseWtsItem(payload) {
    return post({ ...payload, action: 'saveBaseWtsItem' });
  }

  function batchImportBaseWts(items) {
    return post({ action: 'batchImportBaseWts', items });
  }

  return { get, post, getApiUrl, getBaseWts, saveBaseWtsItem, batchImportBaseWts };
})();
