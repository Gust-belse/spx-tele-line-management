/**
 * ============================================================================
 * SPX – TELE LINE MANAGEMENT V3.0 | Module: js/auth.js
 * Developed by Phan Thành Đạt | © 2026 Phan Thành Đạt. All rights reserved.
 * Quản lý phiên đăng nhập (Viewer / Admin Edit / Super Admin) & bảo vệ bản quyền.
 * ============================================================================
 */

window.SPXAuth = (() => {
  const SESSION_KEY = 'spx_v21_session';

  function getSession() {
    try {
      const raw = sessionStorage.getItem(SESSION_KEY);
      if (!raw) return null;
      const s = JSON.parse(raw);
      if (s.expiresAt && Date.now() > Number(s.expiresAt)) {
        clearSession();
        return null;
      }
      return s;
    } catch (_) { return null; }
  }

  function saveSession(data) {
    sessionStorage.setItem(SESSION_KEY, JSON.stringify(data));
  }

  function clearSession() {
    sessionStorage.removeItem(SESSION_KEY);
  }

  function getRole() {
    const s = getSession();
    return s ? String(s.role || 'VIEWER').toUpperCase() : 'VIEWER';
  }

  function canEdit() {
    const r = getRole();
    return r === 'ADMIN_EDIT' || r === 'SUPER_ADMIN';
  }

  function isSuperAdmin() {
    return getRole() === 'SUPER_ADMIN';
  }

  function applyRoleUI() {
    const editable = canEdit();
    const superAdmin = isSuperAdmin();
    document.querySelectorAll('.edit-only').forEach(el => el.classList.toggle('hidden', !editable));
    document.querySelectorAll('.edit-input').forEach(el => { el.disabled = !editable; });
    document.querySelectorAll('.super-only').forEach(el => el.classList.toggle('hidden', !superAdmin));

    const badge = document.getElementById('roleBadge');
    const s = getSession();
    if (badge && s) {
      const labelMap = { SUPER_ADMIN: 'SUPER ADMIN', ADMIN_EDIT: 'ADMIN EDIT', VIEWER: 'VIEWER' };
      badge.textContent = `${labelMap[getRole()] || getRole()} · ${s.username}`;
    }
  }

  function verifyDomCopyright() {
    const footer = document.getElementById('appFooter');
    if (!footer) return false;
    const txt = footer.textContent || '';
    const cfg = window.SPX_CONFIG || {};
    const devBy = cfg.DEVELOPED_BY || 'Developed by Phan Thành Đạt';
    const copyright = cfg.COPYRIGHT || '© 2026 Phan Thành Đạt. All rights reserved.';
    return txt.includes(devBy) && txt.includes(copyright);
  }

  return { getSession, saveSession, clearSession, getRole, canEdit, isSuperAdmin, applyRoleUI, verifyDomCopyright };
})();
