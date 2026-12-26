/**
 * ============================================================================
 * SPX – TELE LINE MANAGEMENT V3.0 | Module: js/cache.js
 * Developed by Phan Thành Đạt | © 2026 Phan Thành Đạt. All rights reserved.
 * Tối ưu tốc độ scan Ops ID (< 300ms từ cache) & bảo toàn bản nháp khi mất mạng.
 * ============================================================================
 */

window.SPXCache = (() => {
  const STAFF_KEY = 'spx_v21_staff_cache';
  const DRAFT_KEY = 'spx_v21_draft_assignments';
  const memMap = new Map();

  function loadPersistedStaff() {
    try {
      const raw = localStorage.getItem(STAFF_KEY);
      if (!raw) return;
      const parsed = JSON.parse(raw);
      const now = Date.now();
      const ttl = window.SPX_CONFIG.STAFF_CACHE_TTL_MS;
      Object.entries(parsed).forEach(([k, v]) => {
        if (v && (now - (v.ts || 0)) < ttl) memMap.set(k.toUpperCase(), v.data);
      });
    } catch (_) {}
  }

  function persistStaff() {
    try {
      const obj = {};
      const now = Date.now();
      // Giới hạn tối đa 2500 bản ghi gần nhất trong localStorage để tránh đầy quota
      let count = 0;
      for (const [k, data] of memMap.entries()) {
        if (count++ > 2500) break;
        obj[k] = { ts: now, data };
      }
      localStorage.setItem(STAFF_KEY, JSON.stringify(obj));
    } catch (_) {}
  }

  function getStaff(opsId) {
    if (!opsId) return null;
    return memMap.get(String(opsId).trim().toUpperCase()) || null;
  }

  function putStaff(staffObj) {
    if (!staffObj || !staffObj.opsId) return;
    memMap.set(String(staffObj.opsId).trim().toUpperCase(), {
      opsId: staffObj.opsId,
      fullName: staffObj.fullName || '',
      rank: staffObj.rank || '',
      status: staffObj.status || '',
      exists: true
    });
    persistStaff();
  }

  function putStaffBatch(items) {
    if (!Array.isArray(items) || !items.length) return;
    items.forEach(it => {
      if (it && it.opsId) {
        memMap.set(String(it.opsId).trim().toUpperCase(), {
          opsId: it.opsId, fullName: it.fullName || '', rank: it.rank || '',
          status: it.status || '', exists: true
        });
      }
    });
    persistStaff();
  }

  function clearStaff() {
    memMap.clear();
    localStorage.removeItem(STAFF_KEY);
  }

  function saveDraft(assignments, revision) {
    try {
      localStorage.setItem(DRAFT_KEY, JSON.stringify({
        savedAt: new Date().toISOString(),
        revision: revision || '',
        assignments
      }));
    } catch (_) {}
  }

  function loadDraft() {
    try {
      const raw = localStorage.getItem(DRAFT_KEY);
      return raw ? JSON.parse(raw) : null;
    } catch (_) { return null; }
  }

  function clearDraft() {
    localStorage.removeItem(DRAFT_KEY);
  }

  loadPersistedStaff();
  return { getStaff, putStaff, putStaffBatch, clearStaff, saveDraft, loadDraft, clearDraft };
})();
