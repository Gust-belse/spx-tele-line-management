/**
 * ============================================================================
 * SPX – TELE LINE MANAGEMENT V2.0 | Module: js/auth.js
 * Developed by Phan Thành Đạt | © 2026 Phan Thành Đạt. All rights reserved.
 * Quản lý phiên xác thực (sessionStorage) & kiểm tra toàn vẹn bản quyền DOM.
 * ============================================================================
 */

window.SPXAuth = (() => {
  const SESSION_KEY = 'spx_v2_session';

  function getSession() {
    try {
      const raw = sessionStorage.getItem(SESSION_KEY);
      return raw ? JSON.parse(raw) : null;
    } catch (_) {
      return null;
    }
  }

  function saveSession(data) {
    sessionStorage.setItem(SESSION_KEY, JSON.stringify(data));
  }

  function clearSession() {
    sessionStorage.removeItem(SESSION_KEY);
  }

  function isAdmin() {
    const s = getSession();
    return Boolean(s && String(s.role || '').toUpperCase() === 'ADMIN');
  }

  /**
   * Áp dụng ẩn/khóa UI theo vai trò (lớp kiểm tra chính vẫn nằm tại API server).
   */
  function applyRoleUI() {
    const admin = isAdmin();
    document.querySelectorAll('.admin-only').forEach(el => {
      el.classList.toggle('hidden', !admin);
    });
    document.querySelectorAll('.admin-input').forEach(el => {
      el.disabled = !admin;
    });
    const badge = document.getElementById('roleBadge');
    if (badge) {
      const s = getSession();
      badge.textContent = admin ? `ADMIN · ${s.user}` : `VIEWER · ${s ? s.user : ''}`;
    }
  }

  /**
   * Kiểm tra toàn vẹn bản quyền bắt buộc trên DOM (không cho phép ẩn/xóa).
   */
  function verifyDomCopyright() {
    const footer = document.getElementById('appFooter');
    if (!footer) return false;
    const txt = footer.textContent || '';
    return (
      txt.includes(window.SPX_CONFIG.SYSTEM_NAME) &&
      txt.includes(window.SPX_CONFIG.DEVELOPED_BY) &&
      txt.includes(window.SPX_CONFIG.COPYRIGHT)
    );
  }

  return { getSession, saveSession, clearSession, isAdmin, applyRoleUI, verifyDomCopyright };
})();
