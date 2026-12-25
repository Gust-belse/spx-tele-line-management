/**
 * ============================================================================
 * SPX – TELE LINE MANAGEMENT V2.0 | Module: js/app.js
 * Developed by Phan Thành Đạt | © 2026 Phan Thành Đạt. All rights reserved.
 * Điều phối toàn bộ ứng dụng: Xác thực, Sơ đồ 40 Tele, Bố trí nhân sự,
 * Bảng đội bên phải, Dashboard, Data Staff phân trang & Đồng bộ chống trùng.
 * ============================================================================
 */

window.SPXApp = (() => {
  const state = {
    settings: {},
    catalogs: { ranks: [], teams: [], shifts: [], positions: [], tasksSp: [], lineStatuses: [], staffStatuses: [], assignStatuses: [], cotMilestones: [] },
    lines: [],
    assignments: [],
    filteredAssignments: [],
    dashboard: null,
    floorSearch: '',
    currentTeleCode: null,
    dirty: false,
    online: true,
    staffPage: 1,
    staffTotalPages: 1,
    pendingConfirmCb: null,
    lastScannedStaff: null
  };

  function toast(msg, isErr = false) {
    const box = document.getElementById('toastBox');
    const el = document.createElement('div');
    el.className = 'toast ' + (isErr ? 'err' : 'ok');
    el.textContent = msg;
    box.appendChild(el);
    setTimeout(() => el.remove(), 4500);
  }

  function setDirty(flag) {
    state.dirty = flag;
    const badge = document.getElementById('dirtyBadge');
    if (badge) badge.classList.toggle('hidden', !flag);
  }

  function setOnlineStatus(isOnline, detail = '') {
    state.online = isOnline;
    const b = document.getElementById('apiConnBadge');
    if (b) {
      b.className = 'conn-badge ' + (isOnline ? 'ok' : 'err');
      b.textContent = isOnline ? '● API Online' : '● Mất kết nối API';
    }
    if (!isOnline) {
      addBanner('offline-banner', 'err', `Mất kết nối API (${detail}). Hệ thống tạm khóa ghi đè để bảo vệ dữ liệu thật.`);
    } else {
      removeBanner('offline-banner');
    }
  }

  function addBanner(id, type, text) {
    const stack = document.getElementById('systemBannerStack');
    if (!stack || document.getElementById(id)) return;
    const div = document.createElement('div');
    div.id = id;
    div.className = `sys-banner ${type}`;
    div.innerHTML = `<span>${text}</span><button class="btn btn-ghost btn-sm" onclick="this.parentElement.remove()">Ẩn</button>`;
    stack.appendChild(div);
  }

  function removeBanner(id) {
    const el = document.getElementById(id);
    if (el) el.remove();
  }

  function fillSelect(id, list, includeAll = false, allLabel = 'Tất cả') {
    const el = document.getElementById(id);
    if (!el) return;
    const opts = includeAll ? [`<option value="Tất cả">${allLabel}</option>`] : [];
    list.forEach(v => opts.push(`<option value="${v}">${v}</option>`));
    el.innerHTML = opts.join('');
  }

  /* ===================== XÁC THỰC & KHỞI TẠO ===================== */
  function bindEvents() {
    document.getElementById('authForm').addEventListener('submit', handleLogin);
    document.getElementById('btnLogout').addEventListener('click', () => {
      window.SPXAuth.clearSession();
      location.reload();
    });
    document.getElementById('btnRefreshAll').addEventListener('click', () => refreshAll(true));
    document.getElementById('btnSaveAllStaff').addEventListener('click', saveAllStaffAndSnapshot);

    const gfxSel = document.getElementById('gfxModeSelect');
    const savedGfx = localStorage.getItem('spx_v2_gfx_mode') || 'full';
    gfxSel.value = savedGfx;
    window.SPXConveyor.setGraphicsMode(savedGfx);
    gfxSel.addEventListener('change', e => window.SPXConveyor.setGraphicsMode(e.target.value));

    document.querySelectorAll('.nav-btn').forEach(btn => {
      btn.addEventListener('click', () => {
        document.querySelectorAll('.nav-btn, .view-panel').forEach(el => el.classList.remove('active'));
        btn.classList.add('active');
        document.getElementById('view-' + btn.dataset.view).classList.add('active');
      });
    });

    document.getElementById('floorSearch').addEventListener('input', e => {
      state.floorSearch = e.target.value.trim();
      renderFloorAndRightPanel();
    });
    document.getElementById('floorShiftFilter').addEventListener('change', renderFloorAndRightPanel);
    document.getElementById('floorTeamFilter').addEventListener('change', renderFloorAndRightPanel);
    document.getElementById('teamPanelSearch').addEventListener('input', renderRightTeamPanel);

    document.getElementById('scanOpsId').addEventListener('keydown', e => {
      if (e.key === 'Enter') { e.preventDefault(); lookupDrawerOpsId(); }
    });

    document.getElementById('staffPrevBtn').addEventListener('click', () => searchStaffPage(state.staffPage - 1));
    document.getElementById('staffNextBtn').addEventListener('click', () => searchStaffPage(state.staffPage + 1));

    window.SPXConveyor.bindVisibilityOptimization();
  }

  async function handleLogin(e) {
    e.preventDefault();
    const apiUrl = document.getElementById('authApiUrl').value.trim();
    const user = document.getElementById('authUser').value.trim();
    const token = document.getElementById('authToken').value.trim();
    const errEl = document.getElementById('authError');
    errEl.classList.add('hidden');

    try {
      // 1. Thử xác thực qua endpoint authCheck (nếu MAN đã kích hoạt module 06_AuthAndStaffApi.gs)
      let role = 'VIEWER';
      let verifiedByServer = false;
      const health = await window.SPXApi.get({ action: 'health', authUser: user, authToken: token }, apiUrl);
      if (!health || !health.ok) throw new Error((health && health.error) || 'API không phản hồi hợp lệ');

      if (health.auth && health.auth.enforced) {
        if (!health.auth.authenticated) {
          throw new Error(health.auth.message || 'Xác thực thất bại tại API. Vui lòng kiểm tra mã truy cập.');
        }
        role = health.auth.role || 'VIEWER';
        verifiedByServer = true;
      } else {
        // Khi Chương 2 chưa cài patch RBAC server-side -> chỉ cho phép vào chế độ VIEWER để tránh lộ quyền ghi công khai
        role = token ? 'ADMIN' : 'VIEWER';
        verifiedByServer = false;
      }

      window.SPXAuth.saveSession({ apiUrl, user, token, role, verifiedByServer });
      enterApp();
    } catch (err) {
      errEl.textContent = 'Không thể đăng nhập: ' + err.message;
      errEl.classList.remove('hidden');
    }
  }

  async function enterApp() {
    document.getElementById('authGate').classList.add('hidden');
    document.getElementById('appShell').classList.remove('hidden');
    window.SPXAuth.applyRoleUI();

    const today = new Date().toISOString().slice(0, 10);
    document.getElementById('csDate').value = today;
    document.getElementById('histMonth').value = today.slice(0, 7);
    const sess = window.SPXAuth.getSession();
    if (sess && sess.user) document.getElementById('csUser').value = sess.user;

    if (sess && !sess.verifiedByServer) {
      addBanner('auth-warn', 'warn',
        'Cảnh báo bảo mật: API Chương 2 hiện chưa bật kiểm tra quyền Admin/Viewer ở phía server. Hãy triển khai gas_patch_optional/06_AuthAndStaffApi.gs sau khi MAN phê duyệt trước khi công khai.');
    }

    if (!window.SPXAuth.verifyDomCopyright()) {
      addBanner('cp-dom-warn', 'err', 'CẢNH BÁO BẢN QUYỀN: Phát hiện chỉnh sửa thông tin bản quyền giao diện.');
    }

    await loadConfigAndInit();
  }

  async function loadConfigAndInit() {
    try {
      const cfg = await window.SPXApi.get({ action: 'config' });
      if (!cfg.ok) throw new Error(cfg.error || 'Lỗi đọc CONFIG');
      state.settings = cfg.settings || {};
      state.catalogs = cfg.catalogs || state.catalogs;

      fillSelect('floorShiftFilter', state.catalogs.shifts, true, 'Tất cả ca');
      fillSelect('floorTeamFilter', state.catalogs.teams, true, 'Tất cả đội');
      fillSelect('dashShift', state.catalogs.shifts, true, 'Tất cả ca');
      fillSelect('dashStatus', state.catalogs.assignStatuses, true, 'Tất cả trạng thái');
      fillSelect('histShift', state.catalogs.shifts, true, 'Tất cả ca');
      fillSelect('histTeam', state.catalogs.teams, true, 'Tất cả đội');
      fillSelect('csShift', state.catalogs.shifts, false);
      fillSelect('assignShift', state.catalogs.shifts, false);
      fillSelect('assignTeam', state.catalogs.teams, false);
      fillSelect('assignPos', state.catalogs.positions, false);
      fillSelect('assignTask', state.catalogs.tasksSp, false);
      fillSelect('drawerLineTeam', ['', ...state.catalogs.teams], false);
      fillSelect('staffRankFilter', state.catalogs.ranks, true, 'Tất cả Rank');
      fillSelect('smRank', state.catalogs.ranks, false);
      fillSelect('smStatus', state.catalogs.staffStatuses, false);

      document.getElementById('csCot').innerHTML =
        '<option value="">-- Không chọn --</option>' +
        state.catalogs.cotMilestones.map(v => `<option value="${v}">${v}</option>`).join('');

      const cpOk = cfg.copyrightCheck && cfg.copyrightCheck.valid;
      document.getElementById('aboutCopyrightStatus').textContent = cpOk ? 'HỢP LỆ (Đã xác minh)' : 'CẢNH BÁO SAI LỆCH';
      if (!cpOk) {
        addBanner('cp-api-warn', 'err', 'CẢNH BÁO BẢN QUYỀN TỪ DATABASE: ' + (cfg.copyrightCheck.alerts || []).join(' '));
      }

      setOnlineStatus(true);
      await refreshAll(false);
    } catch (err) {
      setOnlineStatus(false, err.message);
      toast('Lỗi tải cấu hình: ' + err.message, true);
    }
  }

  async function refreshAll(notify = false) {
    try {
      const [linesRes, assignRes, dashRes] = await Promise.all([
        window.SPXApi.get({ action: 'lines' }),
        window.SPXApi.get({ action: 'assignments' }),
        window.SPXApi.get({
          action: 'dashboard',
          date: document.getElementById('dashDate').value,
          shift: document.getElementById('dashShift').value,
          status: document.getElementById('dashStatus').value
        })
      ]);
      if (!linesRes.ok || !assignRes.ok || !dashRes.ok) throw new Error('API trả về lỗi khi tải dữ liệu');

      state.lines = linesRes.lines || [];
      state.assignments = assignRes.items || [];
      state.dashboard = dashRes;

      // Đối chiếu bắt buộc 40 Tele vs 45 Line thực tế từ Database (KHÔNG tự xóa)
      checkLineDiscrepancy();

      setOnlineStatus(true);
      setDirty(false);
      document.getElementById('lastSyncText').textContent = `Cập nhật: ${dashRes.generatedAt || new Date().toLocaleTimeString('vi-VN')}`;

      renderFloorAndRightPanel();
      renderDashboard(dashRes);
      window.SPXReport.buildReport(dashRes);
      if (state.currentTeleCode) renderTeleDrawerContent();
      if (notify) toast('Đã đồng bộ dữ liệu mới nhất từ Database.');
    } catch (err) {
      setOnlineStatus(false, err.message);
      toast('Mất kết nối API: ' + err.message, true);
    }
  }

  function checkLineDiscrepancy() {
    const required = window.SPX_CONFIG.TELE_LAYOUT.TOTAL_REQUIRED_TELE;
    const totalDb = state.lines.length;
    const extra = state.lines.filter(l => Number(l.lineCode) > required);
    const line21 = state.lines.find(l => l.lineCode === '21');

    if (totalDb !== required || (line21 && line21.zone === 'Tele Phase 1')) {
      const notes = [];
      if (totalDb !== required) {
        notes.push(`Database LINE_CONFIG hiện có ${totalDb} Line (dư ${extra.length} Line: ${extra.map(x => x.lineCode).join(', ')}) so với cấu trúc 40 Tele chuẩn.`);
      }
      if (line21 && line21.zone === 'Tele Phase 1') {
        notes.push(`Line 21 đang ghi "Tele Phase 1" trên Sheet nhưng thuộc Hàng 3 (Phase 2) trên sơ đồ 40 Tele.`);
      }
      addBanner('line-discrepancy-banner', 'warn',
        `BÁO CÁO SAI LỆCH CHO MAN: ${notes.join(' ')} Hệ thống giữ nguyên dữ liệu gốc (không tự xóa) và hiển thị đúng 40 Tele (01–40).`);
    }
  }

  /* ===================== SƠ ĐỒ 40 TELE & BẢNG ĐỘI BÊN PHẢI ===================== */
  function renderFloorAndRightPanel() {
    const shiftF = document.getElementById('floorShiftFilter').value;
    const teamF = document.getElementById('floorTeamFilter').value;

    state.filteredAssignments = state.assignments.filter(a => {
      if (shiftF !== 'Tất cả' && a.shift !== shiftF) return false;
      if (teamF !== 'Tất cả' && a.team !== teamF) return false;
      return true;
    });

    window.SPXConveyor.render40Tele(state, openTeleDrawer);
    renderRightTeamPanel();
  }

  function renderRightTeamPanel() {
    const q = (document.getElementById('teamPanelSearch').value || '').trim().toLowerCase();
    const teams = [...new Set([...state.catalogs.teams, ...state.filteredAssignments.map(a => a.team).filter(Boolean)])];
    const lines40 = state.lines.filter(l => Number(l.lineCode) >= 1 && Number(l.lineCode) <= 40);

    let totalUnique = new Set();
    const cardsHtml = teams.map(team => {
      const teamLines = lines40.filter(l => l.team === team);
      const teamStaff = state.filteredAssignments.filter(a => a.team === team && a.opsId);
      const uniqueOps = new Set(teamStaff.map(a => a.opsId));
      uniqueOps.forEach(id => totalUnique.add(id));

      const openCount = teamLines.filter(l => l.status === 'Mở').length;
      const offCount = teamLines.filter(l => l.status === 'Tắt').length;

      if (q) {
        const match = team.toLowerCase().includes(q) ||
          teamLines.some(l => l.lineCode.includes(q)) ||
          teamStaff.some(a => (a.opsId || '').toLowerCase().includes(q) || (a.fullName || '').toLowerCase().includes(q));
        if (!match) return '';
      }

      const color = window.SPXConveyor.getTeamColor(team, teams);
      return `
        <div class="team-card" style="border-left-color:${color}">
          <div class="team-card-head">
            <span class="team-name" style="color:${color}">${team}</span>
            <span class="badge-cyan">${uniqueOps.size} HC</span>
          </div>
          <div class="team-meta">
            <span>Mở: <strong>${openCount}</strong></span>
            <span>Tắt: <strong>${offCount}</strong></span>
            <span>Tele gán: <strong>${teamLines.length}</strong></span>
          </div>
          <div class="team-teles">
            ${teamLines.map(l => `<span class="mini-chip" onclick="SPXApp.openTeleDrawer('${l.lineCode}')">T${l.lineCode}</span>`).join('') || '<span class="muted-note">Chưa gán Tele</span>'}
          </div>
          <ul class="team-staff-ul">
            ${teamStaff.slice(0, 12).map(a => `<li>${a.opsId} – ${a.fullName || '?'} (T${a.line || '-'})</li>`).join('') || '<li>Chưa có nhân sự</li>'}
          </ul>
        </div>
      `;
    }).filter(Boolean).join('');

    document.getElementById('rightPanelCount').textContent = `${totalUnique.size} HC`;
    document.getElementById('teamStatsContainer').innerHTML = cardsHtml || '<div class="muted-note">Không có đội phù hợp bộ lọc.</div>';
  }

  /* ===================== DRAWER CHỈNH SỬA NHANH 1 TELE ===================== */
  function openTeleDrawer(lineCode) {
    state.currentTeleCode = lineCode;
    state.lastScannedStaff = null;
    document.getElementById('scanOpsId').value = '';
    document.getElementById('scanLookupBox').textContent = 'Nhập hoặc Scan Ops ID rồi nhấn Enter để tra cứu.';
    document.getElementById('teleDrawerBackdrop').classList.remove('hidden');
    document.getElementById('teleDrawer').classList.remove('hidden');
    renderTeleDrawerContent();
  }

  function closeTeleDrawer() {
    state.currentTeleCode = null;
    document.getElementById('teleDrawerBackdrop').classList.add('hidden');
    document.getElementById('teleDrawer').classList.add('hidden');
  }

  function renderTeleDrawerContent() {
    const code = state.currentTeleCode;
    const line = state.lines.find(l => l.lineCode === code);
    if (!line) return;

    document.getElementById('drawerTitle').textContent = `Tele ${line.lineCode} · ${line.lineName}`;
    document.getElementById('drawerSub').textContent = `${line.zone} · Định mức ${line.stdHeadcount} HC`;

    const toggleBtn = document.getElementById('drawerToggleLineBtn');
    const isOpen = line.status === 'Mở';
    toggleBtn.className = `btn btn-sm admin-only ${isOpen ? 'btn-ok' : 'btn-off'}`;
    toggleBtn.textContent = isOpen ? '● Đang MỞ (Nhấn để Tắt)' : '● Đang TẮT (Nhấn để Mở)';

    document.getElementById('drawerLineTeam').value = line.team || '';
    document.getElementById('drawerLineStd').value = line.stdHeadcount;
    document.getElementById('drawerLineWts').value = line.wtsFmsCode || '';
    document.getElementById('drawerLineNote').value = line.note || '';

    // Đếm Ops ID trùng trên toàn sàn
    const opsFreq = {};
    state.assignments.forEach(a => { if (a.opsId) opsFreq[a.opsId] = (opsFreq[a.opsId] || 0) + 1; });

    const list = state.assignments.filter(a => a.line === code && a.opsId);
    document.getElementById('drawerStaffCount').textContent = list.length;
    document.getElementById('drawerStaffWarning').classList.toggle('hidden', !(isOpen && list.length < line.stdHeadcount));

    const isAdmin = window.SPXAuth.isAdmin();
    document.getElementById('drawerStaffList').innerHTML = list.length
      ? list.map(a => {
        const isDup = opsFreq[a.opsId] > 1;
        return `
          <div class="staff-item ${isDup ? 'dup' : ''}">
            <div class="staff-item-info">
              <strong>${a.opsId}</strong> · ${a.fullName || 'Chưa rõ tên'} (${a.rank || '-'})
              ${isDup ? '<span class="badge-warn">TRÙNG OPS ID</span>' : ''}<br/>
              <span class="muted-note">${a.shift} · ${a.team} · ${a.position} ${a.taskSp ? '· ' + a.taskSp : ''}</span>
            </div>
            ${isAdmin ? `
              <div class="staff-item-actions">
                <button class="btn btn-ghost btn-sm" onclick="SPXApp.transferStaff('${a.opsId}', '${code}')">Chuyển</button>
                <button class="btn btn-danger-outline btn-sm" onclick="SPXApp.removeStaffFromTele('${a.opsId}', '${code}')">Kết thúc</button>
              </div>` : ''}
          </div>`;
      }).join('')
      : '<div class="muted-note">Chưa có nhân sự nào được bố trí tại Tele này.</div>';

    window.SPXAuth.applyRoleUI();
  }

  async function lookupDrawerOpsId() {
    const opsId = document.getElementById('scanOpsId').value.trim();
    const box = document.getElementById('scanLookupBox');
    if (!opsId) return;
    box.textContent = 'Đang tra cứu Ops ID trong DATA_STAFF...';
    try {
      const res = await window.SPXApi.get({ action: 'lookupStaff', opsId });
      if (res.exists) {
        state.lastScannedStaff = res;
        const already = state.assignments.filter(a => a.opsId.toUpperCase() === res.opsId.toUpperCase());
        box.innerHTML = `<strong style="color:#34d399">${res.fullName}</strong> · Rank: <strong>${res.rank}</strong>` +
          (already.length ? ` <span class="badge-warn">Đang ở Tele ${already.map(x => x.line).join(', ')}</span>` : '');
      } else {
        state.lastScannedStaff = null;
        box.innerHTML = `<span style="color:#f87171">Cảnh báo: Ops ID "${opsId}" không tồn tại trong DATA_STAFF!</span>`;
      }
    } catch (err) {
      box.textContent = 'Lỗi tra cứu: ' + err.message;
    }
  }

  function addStaffToCurrentTele() {
    if (!state.lastScannedStaff) {
      return toast('Vui lòng tra cứu Ops ID hợp lệ trong DATA_STAFF trước khi bố trí.', true);
    }
    const code = state.currentTeleCode;
    const dup = state.assignments.some(a => a.opsId.toUpperCase() === state.lastScannedStaff.opsId.toUpperCase());
    if (dup) {
      toast(`Cảnh báo: ${state.lastScannedStaff.opsId} đang xuất hiện ở vị trí khác (trùng nhân sự).`, true);
    }

    state.assignments.push({
      workDate: new Date().toISOString().slice(0, 10),
      shift: document.getElementById('assignShift').value,
      opsId: state.lastScannedStaff.opsId,
      fullName: state.lastScannedStaff.fullName,
      rank: state.lastScannedStaff.rank,
      team: document.getElementById('assignTeam').value,
      line: code,
      position: document.getElementById('assignPos').value,
      taskSp: document.getElementById('assignTask').value,
      startTime: '', endTime: '',
      status: state.catalogs.assignStatuses[0] || 'Đang làm',
      note: ''
    });

    setDirty(true);
    renderFloorAndRightPanel();
    renderTeleDrawerContent();
    toast(`Đã thêm ${state.lastScannedStaff.opsId} vào Tele ${code} (nhấn "Lưu dữ liệu nhân viên" để ghi Database).`);
  }

  function transferStaff(opsId, fromCode) {
    const toCode = prompt(`Điều chuyển ${opsId} từ Tele ${fromCode} sang mã Tele mới (01-40):`);
    if (!toCode) return;
    const norm = toCode.trim().padStart(2, '0');
    const item = state.assignments.find(a => a.opsId === opsId && a.line === fromCode);
    if (!item) return;
    item.line = norm;
    setDirty(true);
    renderFloorAndRightPanel();
    renderTeleDrawerContent();
    toast(`Đã điều chuyển ${opsId} sang Tele ${norm} (chưa lưu Database).`);
  }

  function removeStaffFromTele(opsId, code) {
    state.assignments = state.assignments.filter(a => !(a.opsId === opsId && a.line === code));
    setDirty(true);
    renderFloorAndRightPanel();
    renderTeleDrawerContent();
    toast(`Đã kết thúc bố trí ${opsId} khỏi Tele ${code} (chưa lưu Database).`);
  }

  async function toggleCurrentTeleStatus() {
    if (!state.online) return toast('Đang mất kết nối API, không thể ghi dữ liệu.', true);
    const line = state.lines.find(l => l.lineCode === state.currentTeleCode);
    if (!line) return;
    const nextStatus = line.status === 'Mở' ? 'Tắt' : 'Mở';
    await pushLineUpdates([{ lineCode: line.lineCode, status: nextStatus }]);
  }

  async function saveCurrentLineMeta() {
    if (!state.online) return toast('Đang mất kết nối API, không thể ghi dữ liệu.', true);
    await pushLineUpdates([{
      lineCode: state.currentTeleCode,
      team: document.getElementById('drawerLineTeam').value,
      stdHeadcount: Number(document.getElementById('drawerLineStd').value) || 0,
      wtsFmsCode: document.getElementById('drawerLineWts').value.trim(),
      note: document.getElementById('drawerLineNote').value.trim()
    }]);
  }

  function confirmBulkToggle(scope, targetStatus) {
    const label = scope === 'ALL' ? 'toàn bộ 40 Tele' : (scope === 'PHASE1' ? 'Tele Phase 1 (01–20)' : 'Tele Phase 2 (21–40)');
    openConfirmModal(
      `Xác nhận ${targetStatus} ${label}`,
      `Bạn có chắc chắn muốn chuyển trạng thái ${label} sang "${targetStatus}" không?`,
      async () => {
        const layout = window.SPX_CONFIG.TELE_LAYOUT;
        let codes = [];
        if (scope === 'PHASE1') codes = [...layout.PHASE_1_ROW_1, ...layout.PHASE_1_ROW_2];
        else if (scope === 'PHASE2') codes = [...layout.PHASE_2_ROW_3, ...layout.PHASE_2_ROW_4];
        else codes = [...layout.PHASE_1_ROW_1, ...layout.PHASE_1_ROW_2, ...layout.PHASE_2_ROW_3, ...layout.PHASE_2_ROW_4];
        await pushLineUpdates(codes.map(lineCode => ({ lineCode, status: targetStatus })));
      }
    );
  }

  async function pushLineUpdates(updates) {
    try {
      const res = await window.SPXApi.post({ action: 'updateLines', lines: updates });
      if (!res.ok) throw new Error(res.error || res.message);
      toast(`Đã cập nhật ${res.updatedCount} Tele lên Database.`);
      await refreshAll(false);
    } catch (err) {
      toast('Lỗi cập nhật Tele: ' + err.message, true);
    }
  }

  /* ===================== LƯU DỮ LIỆU NHÂN VIÊN & SNAPSHOT ===================== */
  async function saveAllStaffAndSnapshot() {
    if (!state.online) {
      return toast('Mất kết nối API: Hệ thống chặn ghi đè để bảo vệ dữ liệu thật.', true);
    }
    try {
      const res = await window.SPXApi.post({
        action: 'saveAssignments',
        replaceAll: true,
        triggerSnapshot: true,
        items: state.assignments
      });
      if (!res.ok) throw new Error(res.error || res.message);
      setDirty(false);
      const snapStatus = res.snapshot ? res.snapshot.status : 'N/A';
      toast(`Đã lưu ${res.savedCount} bản ghi nhân sự · Snapshot: ${snapStatus}`);
      await refreshAll(false);
    } catch (err) {
      toast('Lỗi lưu dữ liệu nhân viên: ' + err.message, true);
    }
  }

  /* ===================== DASHBOARD ===================== */
  async function loadDashboard() {
    try {
      const d = await window.SPXApi.get({
        action: 'dashboard',
        date: document.getElementById('dashDate').value,
        shift: document.getElementById('dashShift').value,
        status: document.getElementById('dashStatus').value
      });
      if (!d.ok) throw new Error(d.error);
      state.dashboard = d;
      renderDashboard(d);
      window.SPXReport.buildReport(d);
    } catch (err) {
      toast('Lỗi lọc Dashboard: ' + err.message, true);
    }
  }

  function renderBars(containerId, mapObj) {
    const box = document.getElementById(containerId);
    const entries = Object.entries(mapObj || {});
    if (!entries.length) { box.innerHTML = '<span class="muted-note">Chưa có dữ liệu</span>'; return; }
    const max = Math.max(1, ...entries.map(([, v]) => Number(v) || 0));
    box.innerHTML = entries.map(([k, v]) => `
      <div class="stat-bar-row">
        <div class="stat-bar-top"><span>${k}</span><strong>${v}</strong></div>
        <div class="stat-track"><div class="stat-fill" style="width:${Math.round((v / max) * 100)}%"></div></div>
      </div>
    `).join('');
  }

  function renderDashboard(d) {
    const lines40 = (d.lines || []).filter(l => Number(l.lineCode) >= 1 && Number(l.lineCode) <= 40);
    const open40 = lines40.filter(l => l.status === 'Mở').length;
    const closed40 = lines40.filter(l => l.status === 'Tắt').length;
    const under40 = lines40.filter(l => l.status === 'Mở' && l.reportHeadcount < l.stdHeadcount).length;

    document.getElementById('kpiTotal').textContent = d.kpi.totalHeadcount || 0;
    document.getElementById('kpiRankSplit').textContent = `${d.byRank.FTE || 0} / ${d.byRank.BPO || 0} / ${d.byRank.OS || 0}`;
    document.getElementById('kpiOpen').textContent = open40;
    document.getElementById('kpiClosed').textContent = closed40;
    document.getElementById('kpiUnder').textContent = under40;
    document.getElementById('kpiDup').textContent = d.kpi.duplicateCount || 0;

    // Phân bổ theo Phase (tính theo 40 Tele chuẩn: 01-20 Phase 1, 21-40 Phase 2)
    const p1Hc = lines40.filter(l => Number(l.lineCode) <= 20).reduce((s, l) => s + (l.reportHeadcount || 0), 0);
    const p2Hc = lines40.filter(l => Number(l.lineCode) >= 21).reduce((s, l) => s + (l.reportHeadcount || 0), 0);
    renderBars('dashPhaseBox', { 'Tele Phase 1 (01–20)': p1Hc, 'Tele Phase 2 (21–40)': p2Hc });
    renderBars('dashTeamBox', d.byTeam);
    renderBars('dashShiftBox', d.byShift);
    renderBars('dashPosBox', d.byPosition);
    renderBars('dashTaskBox', d.byTaskSp);

    const dupBox = document.getElementById('dashDupBox');
    dupBox.innerHTML = (d.duplicateOps || []).length
      ? d.duplicateOps.map(x => `<span class="badge-warn">${x.opsId} (${x.occurrences} lần)</span>`).join('')
      : '<span class="muted-note">Không phát hiện Ops ID trùng.</span>';
  }

  /* ===================== DATA STAFF (PHÂN TRANG 10.000+ NV) ===================== */
  async function searchStaffPage(page = 1) {
    const q = document.getElementById('staffSearchQuery').value.trim();
    const rank = document.getElementById('staffRankFilter').value;
    const tbody = document.getElementById('staffTableBody');

    try {
      // Ưu tiên gọi API searchStaff phân trang (khi đã bật patch 06_AuthAndStaffApi.gs)
      const res = await window.SPXApi.get({
        action: 'searchStaff', q, rank: rank === 'Tất cả' ? '' : rank,
        page, pageSize: window.SPX_CONFIG.STAFF_PAGE_SIZE
      });

      if (res.ok && Array.isArray(res.items)) {
        state.staffPage = res.page || 1;
        state.staffTotalPages = res.totalPages || 1;
        renderStaffRows(res.items);
        document.getElementById('staffPageInfo').textContent = `Trang ${state.staffPage} / ${state.staffTotalPages} (Tổng ${res.total} NV khớp)`;
        document.getElementById('staffPrevBtn').disabled = state.staffPage <= 1;
        document.getElementById('staffNextBtn').disabled = state.staffPage >= state.staffTotalPages;
        return;
      }

      // Fallback sang lookupStaff của Chương 2 nếu chưa kích hoạt searchStaff
      if (!q) {
        tbody.innerHTML = '<tr><td colspan="7" class="muted-note">Nhập chính xác Ops ID để tra cứu (hoặc cài thêm patch searchStaff để tìm theo Họ tên & phân trang).</td></tr>';
        return;
      }
      const single = await window.SPXApi.get({ action: 'lookupStaff', opsId: q });
      renderStaffRows(single.exists ? [single] : []);
      document.getElementById('staffPageInfo').textContent = single.exists ? '1 kết quả (Tra cứu Ops ID)' : 'Không tìm thấy';
    } catch (err) {
      toast('Lỗi tìm kiếm Data Staff: ' + err.message, true);
    }
  }

  function renderStaffRows(items) {
    const isAdmin = window.SPXAuth.isAdmin();
    const tbody = document.getElementById('staffTableBody');
    tbody.innerHTML = items.length
      ? items.map(s => `
        <tr>
          <td><strong>${s.opsId}</strong></td><td>${s.fullName}</td><td>${s.rank}</td>
          <td>${s.unit || ''}</td><td>${s.status || ''}</td><td>${s.note || ''}</td>
          ${isAdmin ? `<td><button class="btn btn-ghost btn-sm" onclick='SPXApp.openStaffModal(${JSON.stringify(s)})'>Sửa</button></td>` : ''}
        </tr>`).join('')
      : '<tr><td colspan="7" class="muted-note">Không tìm thấy nhân viên phù hợp.</td></tr>';
  }

  function openStaffModal(staff = null) {
    document.getElementById('smOpsId').value = staff ? staff.opsId : '';
    document.getElementById('smFullName').value = staff ? staff.fullName : '';
    document.getElementById('smRank').value = staff ? staff.rank : (state.catalogs.ranks[0] || 'FTE');
    document.getElementById('smUnit').value = staff ? (staff.unit || '') : '';
    document.getElementById('smStatus').value = staff ? (staff.status || '') : (state.catalogs.staffStatuses[0] || 'Đang làm việc');
    document.getElementById('smNote').value = staff ? (staff.note || '') : '';
    document.getElementById('staffModal').classList.remove('hidden');
  }

  function closeStaffModal() { document.getElementById('staffModal').classList.add('hidden'); }

  async function submitStaffModal() {
    const payload = {
      action: 'upsertStaff',
      opsId: document.getElementById('smOpsId').value.trim(),
      fullName: document.getElementById('smFullName').value.trim(),
      rank: document.getElementById('smRank').value,
      unit: document.getElementById('smUnit').value.trim(),
      status: document.getElementById('smStatus').value,
      note: document.getElementById('smNote').value.trim()
    };
    if (!payload.opsId || !payload.fullName) return toast('Vui lòng nhập đủ Ops ID và Họ và tên.', true);
    try {
      const res = await window.SPXApi.post(payload);
      if (!res.ok) throw new Error(res.error || res.message);
      toast('Đã cập nhật DATA_STAFF thành công.');
      closeStaffModal();
      searchStaffPage(state.staffPage);
    } catch (err) {
      toast('Lỗi lưu nhân viên (cần kích hoạt patch upsertStaff trên GAS): ' + err.message, true);
    }
  }

  /* ===================== MODAL XÁC NHẬN ===================== */
  function openConfirmModal(title, message, onOk) {
    document.getElementById('confirmTitle').textContent = title;
    document.getElementById('confirmMessage').textContent = message;
    state.pendingConfirmCb = onOk;
    document.getElementById('confirmModal').classList.remove('hidden');
    document.getElementById('confirmOkBtn').onclick = async () => {
      closeConfirmModal();
      if (state.pendingConfirmCb) await state.pendingConfirmCb();
    };
  }
  function closeConfirmModal() { document.getElementById('confirmModal').classList.add('hidden'); }

  /* ===================== KHỞI CHẠY ===================== */
  function boot() {
    bindEvents();
    const defaultUrl = window.SPX_CONFIG.DEFAULT_API_URL;
    if (defaultUrl) document.getElementById('authApiUrl').value = defaultUrl;

    const sess = window.SPXAuth.getSession();
    if (sess && sess.apiUrl && sess.user) {
      enterApp();
    }
  }

  document.addEventListener('DOMContentLoaded', boot);

  return {
    toast, refreshAll, loadDashboard, openTeleDrawer, closeTeleDrawer,
    lookupDrawerOpsId, addStaffToCurrentTele, transferStaff, removeStaffFromTele,
    toggleCurrentTeleStatus, saveCurrentLineMeta, confirmBulkToggle,
    searchStaffPage, openStaffModal, closeStaffModal, submitStaffModal, closeConfirmModal
  };
})();
