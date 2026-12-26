/**
 * ============================================================================
 * SPX – TELE LINE MANAGEMENT V3.0 | Module: js/admin.js
 * Developed by Phan Thành Đạt | © 2026 Phan Thành Đạt. All rights reserved.
 * Quản trị tài khoản đa Super Admin: Tạo tài khoản, phân quyền, khóa, reset pass,
 * bảo vệ Super Admin cuối cùng & xem nhật ký AUTH_AUDIT_LOG.
 * ============================================================================
 */

window.SPXAdmin = (() => {
  async function loadAccounts() {
    if (!window.SPXAuth.isSuperAdmin()) return;
    try {
      const res = await window.SPXApi.get({ action: 'listUsers' });
      if (!res.ok) throw new Error(res.error || res.message);
      const tbody = document.getElementById('accTableBody');
      tbody.innerHTML = (res.users || []).map(u => `
        <tr>
          <td><strong>${u.username}</strong></td>
          <td>${u.fullName}</td>
          <td>
            <select onchange="SPXAdmin.changeRole('${u.username}', this.value)">
              <option value="VIEWER" ${u.role === 'VIEWER' ? 'selected' : ''}>VIEWER</option>
              <option value="ADMIN_EDIT" ${u.role === 'ADMIN_EDIT' ? 'selected' : ''}>ADMIN_EDIT</option>
              <option value="SUPER_ADMIN" ${u.role === 'SUPER_ADMIN' ? 'selected' : ''}>SUPER_ADMIN</option>
            </select>
          </td>
          <td><span class="badge-${u.status === 'ACTIVE' ? 'cyan' : 'warn'}">${u.status}</span></td>
          <td>
            <button class="btn btn-ghost btn-sm" onclick="SPXAdmin.toggleLock('${u.username}', '${u.status === 'ACTIVE' ? 'LOCKED' : 'ACTIVE'}')">
              ${u.status === 'ACTIVE' ? 'Khóa' : 'Mở khóa'}
            </button>
            <button class="btn btn-ghost btn-sm" onclick="SPXAdmin.resetPassword('${u.username}')">Đặt lại MK</button>
          </td>
        </tr>
      `).join('');
    } catch (err) {
      window.SPXApp.toast('Lỗi tải danh sách tài khoản: ' + err.message, true);
    }
  }

  async function createAccount() {
    const username = document.getElementById('accNewUser').value.trim().toUpperCase();
    const fullName = document.getElementById('accNewName').value.trim();
    const role = document.getElementById('accNewRole').value;
    const password = document.getElementById('accNewPass').value;

    if (!/^(SPXVN|OPS)[A-Z0-9._-]{2,}$/.test(username)) {
      return window.SPXApp.toast('Tài khoản phải bắt đầu bằng SPXVN... hoặc OPS...', true);
    }
    if (!fullName || password.length < 8) {
      return window.SPXApp.toast('Vui lòng nhập Họ tên và mật khẩu tối thiểu 8 ký tự.', true);
    }
    try {
      const res = await window.SPXApi.post({ action: 'createUser', username, fullName, role, password }, 0);
      if (!res.ok) throw new Error(res.error || res.message);
      window.SPXApp.toast(`Đã tạo tài khoản ${username} (${role}).`);
      document.getElementById('accNewUser').value = '';
      document.getElementById('accNewName').value = '';
      document.getElementById('accNewPass').value = '';
      loadAccounts();
      loadAuditLog();
    } catch (err) {
      window.SPXApp.toast('Lỗi tạo tài khoản: ' + err.message, true);
    }
  }

  async function changeRole(username, role) {
    try {
      const res = await window.SPXApi.post({ action: 'updateUserRole', username, role }, 0);
      if (!res.ok) throw new Error(res.error || res.message);
      window.SPXApp.toast(`Đã đổi quyền ${username} → ${role}`);
      loadAccounts();
      loadAuditLog();
    } catch (err) {
      window.SPXApp.toast(err.message, true);
      loadAccounts();
    }
  }

  async function toggleLock(username, status) {
    try {
      const res = await window.SPXApi.post({ action: 'setUserStatus', username, status }, 0);
      if (!res.ok) throw new Error(res.error || res.message);
      window.SPXApp.toast(`Đã chuyển ${username} sang ${status}`);
      loadAccounts();
      loadAuditLog();
    } catch (err) {
      window.SPXApp.toast(err.message, true);
    }
  }

  async function resetPassword(username) {
    const newPassword = prompt(`Nhập mật khẩu mới (tối thiểu 8 ký tự) cho ${username}:`);
    if (!newPassword) return;
    if (newPassword.length < 8) return window.SPXApp.toast('Mật khẩu phải tối thiểu 8 ký tự.', true);
    try {
      const res = await window.SPXApi.post({ action: 'resetUserPassword', username, newPassword }, 0);
      if (!res.ok) throw new Error(res.error || res.message);
      window.SPXApp.toast(`Đã đặt lại mật khẩu cho ${username}.`);
      loadAuditLog();
    } catch (err) {
      window.SPXApp.toast(err.message, true);
    }
  }

  async function loadAuditLog() {
    if (!window.SPXAuth.isSuperAdmin()) return;
    try {
      const res = await window.SPXApi.get({ action: 'listAuthAudit', limit: 60 });
      if (!res.ok) throw new Error(res.error || res.message);
      document.getElementById('accAuditBody').innerHTML = (res.logs || []).map(l => `
        <tr>
          <td>${l.timestamp}</td><td>${l.actor}</td><td><strong>${l.action}</strong></td>
          <td>${l.target}</td><td>${l.detail}</td>
        </tr>
      `).join('') || '<tr><td colspan="5" class="muted-note">Chưa có nhật ký.</td></tr>';
    } catch (err) {
      window.SPXApp.toast('Lỗi tải nhật ký: ' + err.message, true);
    }
  }

  return { loadAccounts, createAccount, changeRole, toggleLock, resetPassword, loadAuditLog };
})();
