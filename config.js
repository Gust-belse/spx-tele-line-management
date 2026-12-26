/**
 * ============================================================================
 * SPX – TELE LINE MANAGEMENT V3.0 | Module: js/app.js
 * Developed by Phan Thành Đạt | © 2026 Phan Thành Đạt. All rights reserved.
 * Điều phối trung tâm: Login server-side, 45 Dock, Scan <300ms, Concurrency Lock,
 * Draft khi mất mạng, QR WTS & đo hiệu năng thực tế.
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
    revision: '',
    floorSearch: '',
    currentDockCode: null,
    dirty: false,
    online: true,
    staffPage: 1,
    staffTotalPages: 1,
    staffLoadedOnce: false,
    pendingConfirmCb: null,
    lastScannedStaff: null,
    perf: { scanMs: null, saveMs: null }
  };

  function getState() { return state; }

  function getDockNameByCode(code) {
    const found = state.lines.find(l => l.lineCode === code);
    return (found && found.lineName) ? found.lineName : (code || '—');
  }

  function toast(msg, isErr = false) {
    const box = document.getElementById('toastBox');
    const el = document.createElement('div');
    el.className = 'toast ' + (isErr ? 'err' : 'ok');
    el.textContent = msg;
    box.appendChild(el);
    setTimeout(() => el.remove(), 4500);
  }

  function updatePerfBadge() {
    const el = document.getElementById('perfBadge');
    if (!el) return;
    const s1 = state.perf.scanMs !== null ? `${state.perf.scanMs}ms` : '--';
    const s2 = state.perf.saveMs !== null ? `${state.perf.saveMs}ms` : '--';
    el.textContent = `Scan: ${s1} · Save: ${s2}`;
  }

  function setSyncVisual(mode, text) {
    const el = document.getElementById('syncStateBadge');
    if (!el) return;
    el.className = `sync-badge ${mode}`;
    el.textContent = text;
  }

  function setDirty(flag) {
    state.dirty = flag;
    if (flag) {
      window.SPXCache.saveDraft(state.assignments, state.revision);
      setSyncVisual('dirty', '● Có thay đổi chưa lưu (đã lưu nháp cục bộ)');
    } else {
      window.SPXCache.clearDraft();
      setSyncVisual('saved', '✓ Đã lưu lên Google Sheets');
    }
  }

  function setOnlineStatus(isOnline, detail = '') {
    state.online = isOnline;
    const b = document.getElementById('apiConnBadge');
    if (b) {
      b.className = 'conn-badge ' + (isOnline ? 'ok' : 'err');
      b.textContent = isOnline ? '● API Online' : '● Mất kết nối API';
    }
    if (!isOnline) {
      addBanner('offline-banner', 'err', `Mất kết nối API (${detail}). Dữ liệu đang nhập đã được giữ an toàn cục bộ, chặn ghi đè lên Sheets.`);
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

  function removeBanner(id) { const el = document.getElementById(id); if (el) el.remove(); }

  function fillSelect(id, list, includeAll = false, allLabel = 'Tất cả') {
    const el = document.getElementById(id);
    if (!el) return;
    const opts = includeAll ? [`<option value="Tất cả">${allLabel}</option>`] : [];
    list.forEach(v => opts.push(`<option value="${v}">${v}</option>`));
    el.innerHTML = opts.join('');
  }

  /* ===================== ĐĂNG NHẬP & ĐĂNG XUẤT ===================== */
  async function handleLogin(e) {
    e.preventDefault();
    const username = document.getElementById('loginUsername').value.trim().toUpperCase();
    const password = document.getElementById('loginPassword').value;
    const errEl = document.getElementById('authError');
    const btn = document.getElementById('btnLogin');
    errEl.classList.add('hidden');
    btn.disabled = true;
    btn.textContent = 'Đang xác thực...';

    try {
      const res = await window.SPXApi.post({ action: 'login', username, password }, 0);
      if (!res || !res.ok) throw new Error((res && (res.message || res.error)) || 'Sai tài khoản hoặc mật khẩu');

      window.SPXAuth.saveSession({
        username: res.user.username,
        fullName: res.user.fullName,
        role: res.user.role,
        sessionToken: res.sessionToken,
        expiresAt: res.expiresAt
      });
      enterApp();
    } catch (err) {
      errEl.textContent = err.message;
      errEl.classList.remove('hidden');
    } finally {
      btn.disabled = false;
      btn.textContent = 'Đăng nhập hệ thống';
    }
  }

  async function handleLogout() {
    try { await window.SPXApi.post({ action: 'logout' }, 0); } catch (_) {}
    window.SPXAuth.clearSession();
    location.reload();
  }

  async function enterApp() {
    document.getElementById('authGate').classList.add('hidden');
    document.getElementById('appShell').classList.remove('hidden');
    window.SPXAuth.applyRoleUI();

    const today = new Date().toISOString().slice(0, 10);
    document.getElementById('repDate').value = today;
    document.getElementById('histMonth').value = today.slice(0, 7);

    if (!window.SPXAuth.verifyDomCopyright()) {
      addBanner('cp-dom-warn', 'err', 'CẢNH BÁO BẢN QUYỀN: Phát hiện chỉnh sửa bản quyền giao diện.');
    }
    await loadConfigAndInit();
  }

  /* ===================== TẢI DỮ LIỆU & ĐỒNG BỘ ===================== */
  async function loadConfigAndInit() {
    try {
      const cfg = await window.SPXApi.get({ action: 'config' });
      if (!cfg.ok) throw new Error(cfg.error || 'Lỗi tải CONFIG');
      state.settings = cfg.settings || {};
      state.catalogs = cfg.catalogs || state.catalogs;

      fillSelect('floorShiftFilter', state.catalogs.shifts, true, 'Tất cả ca');
      fillSelect('floorTeamFilter', state.catalogs.teams, true, 'Tất cả đội');
      fillSelect('dashShift', state.catalogs.shifts, true, 'Tất cả ca');
      fillSelect('dashStatus', state.catalogs.assignStatuses, true, 'Tất cả trạng thái');
      fillSelect('histShift', state.catalogs.shifts, true, 'Tất cả ca');
      fillSelect('histTeam', state.catalogs.teams, true, 'Tất cả đội');
      fillSelect('repShift', state.catalogs.shifts, true, 'Tất cả ca');
      fillSelect('assignShift', state.catalogs.shifts, false);
      fillSelect('assignTeam', state.catalogs.teams, false);
      fillSelect('assignPos', state.catalogs.positions, false);
      fillSelect('assignTask', state.catalogs.tasksSp, false);
      fillSelect('drawerDockTeam', ['', ...state.catalogs.teams], false);
      fillSelect('staffRankFilter', state.catalogs.ranks, true, 'Tất cả Rank');
      fillSelect('smRank', state.catalogs.ranks, false);
      fillSelect('smStatus', state.catalogs.staffStatuses, false);

      document.getElementById('cotMilestoneSelect').innerHTML =
        '<option value="">-- Chọn mốc COT --</option>' +
        state.catalogs.cotMilestones.map(v => `<option value="${v}">${v}</option>`).join('');

      const cpOk = cfg.copyrightCheck && cfg.copyrightCheck.valid;
      document.getElementById('aboutCopyrightStatus').textContent = cpOk ? 'HỢP LỆ (Đã xác minh)' : 'CẢNH BÁO SAI LỆCH';

      setOnlineStatus(true);
      await refreshAll(false);

      const draft = window.SPXCache.loadDraft();
      if (draft && Array.isArray(draft.assignments) && window.SPXAuth.canEdit()) {
        addBanner('draft-recover', 'warn',
          `Phát hiện bản nháp chưa lưu từ ${draft.savedAt}. Bấm "Lưu dữ liệu nhân viên" nếu muốn tiếp tục đồng bộ.`);
      }
    } catch (err) {
      setOnlineStatus(false, err.message);
      toast('Lỗi khởi tạo: ' + err.message, true);
    }
  }

  async function refreshAll(notify = false) {
    try {
      let linesRes, assignRes, dashRes;
      const bootRes = await window.SPXApi.get({ action: 'bootstrap' });
      if (bootRes && bootRes.ok && bootRes.lines && bootRes.assignments) {
        linesRes = { ok: true, lines: bootRes.lines };
        assignRes = { ok: true, items: bootRes.assignments, revision: bootRes.revision };
        dashRes = bootRes.dashboard;
      } else {
        [linesRes, assignRes, dashRes] = await Promise.all([
          window.SPXApi.get({ action: 'lines' }),
          window.SPXApi.get({ action: 'assignments' }),
          window.SPXApi.get({ action: 'dashboard' })
        ]);
      }

      state.lines = linesRes.lines || [];
      state.assignments = assignRes.items || [];
      state.revision = assignRes.revision || '';
      state.dashboard = dashRes;

      window.SPXCache.putStaffBatch(state.assignments.filter(a => a.opsId && a.fullName));

      setOnlineStatus(true);
      setDirty(false);
      document.getElementById('lastSyncText').textContent = `Cập nhật: ${(dashRes && dashRes.generatedAt) || new Date().toLocaleTimeString('vi-VN')}`;

      renderFloorAndRightPanel();
      if (dashRes) renderDashboard(dashRes);
      window.SPXReport.buildFromState(state);
      if (state.currentDockCode) renderDockDrawerContent();
      if (notify) toast('Đã đồng bộ dữ liệu mới nhất.');
    } catch (err) {
      setOnlineStatus(false, err.message);
      toast('Mất kết nối API: ' + err.message, true);
    }
  }

  /* ===================== SƠ ĐỒ 45 DOCK & BẢNG ĐỘI BÊN PHẢI ===================== */
  function renderFloorAndRightPanel() {
    const shiftF = document.getElementById('floorShiftFilter').value;
    const teamF = document.getElementById('floorTeamFilter').value;
    state.filteredAssignments = state.assignments.filter(a => {
      if (shiftF !== 'Tất cả' && a.shift !== shiftF) return false;
      if (teamF !== 'Tất cả' && a.team !== teamF) return false;
      return true;
    });
    window.SPXConveyor.render45Docks(state, openDockDrawer);
    renderRightTeamPanel();
  }

  function renderRightTeamPanel() {
    const q = (document.getElementById('teamPanelSearch').value || '').trim().toLowerCase();
    const teams = [...new Set([...state.catalogs.teams, ...state.filteredAssignments.map(a => a.team).filter(Boolean)])];
    const lines45 = state.lines.filter(l => Number(l.lineCode) >= 1 && Number(l.lineCode) <= 45);

    let totalUnique = new Set();
    const cardsHtml = teams.map(team => {
      const teamDocks = lines45.filter(l => l.team === team);
      const teamStaff = state.filteredAssignments.filter(a => a.team === team && a.opsId);
      const uniqueOps = new Set(teamStaff.map(a => a.opsId));
      uniqueOps.forEach(id => totalUnique.add(id));

      const openCount = teamDocks.filter(l => l.status === 'Mở').length;
      const offCount = teamDocks.filter(l => l.status === 'Tắt').length;

      if (q) {
        const match = team.toLowerCase().includes(q) ||
          teamDocks.some(l => (l.lineName || '').toLowerCase().includes(q)) ||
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
            <span>Dock Mở: <strong>${openCount}</strong></span>
            <span>Tắt: <strong>${offCount}</strong></span>
          </div>
          <div class="team-teles">
            ${teamDocks.map(l => `<span class="mini-chip" onclick="SPXApp.openDockDrawer('${l.lineCode}')">${l.lineName}</span>`).join('') || '<span class="muted-note">Chưa gán Dock</span>'}
          </div>
          <ul class="team-staff-ul">
            ${teamStaff.slice(0, 12).map(a => `<li>${a.opsId} – ${a.fullName || '?'} (${getDockNameByCode(a.line)})</li>`).join('') || '<li>Chưa có nhân sự</li>'}
          </ul>
        </div>
      `;
    }).filter(Boolean).join('');

    document.getElementById('rightPanelCount').textContent = `${totalUnique.size} HC`;
    document.getElementById('teamStatsContainer').innerHTML = cardsHtml || '<div class="muted-note">Không có đội phù hợp.</div>';
  }

  /* ===================== DRAWER DOCK, QR WTS & SCAN OPS ID < 300MS ===================== */
  function openDockDrawer(lineCode) {
    state.currentDockCode = lineCode;
    state.lastScannedStaff = null;
    document.getElementById('scanOpsId').value = '';
    document.getElementById('scanLookupBox').textContent = 'Nhập hoặc Scan Ops ID rồi nhấn Enter.';
    document.getElementById('dockDrawerBackdrop').classList.remove('hidden');
    document.getElementById('dockDrawer').classList.remove('hidden');
    renderDockDrawerContent();
  }

  function closeDockDrawer() {
    state.currentDockCode = null;
    document.getElementById('dockDrawerBackdrop').classList.add('hidden');
    document.getElementById('dockDrawer').classList.add('hidden');
  }

  function renderDockDrawerContent() {
    const code = state.currentDockCode;
    const dock = state.lines.find(l => l.lineCode === code);
    if (!dock) return;

    document.getElementById('drawerTitle').textContent = dock.lineName || '(Chưa đặt tên Dock)';
    document.getElementById('drawerSub').textContent = `${dock.zone} · Định mức ${dock.stdHeadcount} HC`;

    const toggleBtn = document.getElementById('drawerToggleDockBtn');
    const isOpen = dock.status === 'Mở';
    toggleBtn.className = `btn btn-sm edit-only ${isOpen ? 'btn-ok' : 'btn-off'}`;
    toggleBtn.textContent = isOpen ? '● Đang MỞ (Nhấn để Tắt)' : '● Đang TẮT (Nhấn để Mở)';

    document.getElementById('drawerDockTeam').value = dock.team || '';
    document.getElementById('drawerDockStd').value = dock.stdHeadcount;
    document.getElementById('drawerDockWts').value = dock.wtsFmsCode || '';
    document.getElementById('drawerDockNote').value = dock.note || '';

    // Render mã QR từ wtsFmsCode
    const qrBox = document.getElementById('drawerQrBox');
    const qrImg = document.getElementById('drawerQrImg');
    const qrLbl = document.getElementById('drawerQrLabel');
    const qrDl  = document.getElementById('drawerQrDownload');
    const wtsCode = (dock.wtsFmsCode || '').trim();
    if (qrBox && qrImg) {
      qrImg.innerHTML = '';
      if (wtsCode && typeof QRCode !== 'undefined') {
        qrBox.classList.remove('hidden');
        qrLbl.textContent = wtsCode;
        new QRCode(qrImg, { text: wtsCode, width: 160, height: 160, correctLevel: QRCode.CorrectLevel.M });
        setTimeout(() => {
          const canvas = qrImg.querySelector('canvas');
          const img = qrImg.querySelector('img');
          qrDl.href = canvas ? canvas.toDataURL('image/png') : (img ? img.src : '#');
          qrDl.download = `${dock.lineName || code}_${wtsCode}.png`;
        }, 100);
      } else {
        qrBox.classList.add('hidden');
      }
    }

    const opsFreq = {};
    state.assignments.forEach(a => { if (a.opsId) opsFreq[a.opsId] = (opsFreq[a.opsId] || 0) + 1; });
    const list = state.assignments.filter(a => a.line === code && a.opsId);
    document.getElementById('drawerStaffCount').textContent = list.length;
    document.getElementById('drawerStaffWarning').classList.toggle('hidden', !(isOpen && list.length < dock.stdHeadcount));

    const editable = window.SPXAuth.canEdit();
    document.getElementById('drawerStaffList').innerHTML = list.length
      ? list.map(a => {
        const isDup = opsFreq[a.opsId] > 1;
        return `
          <div class="staff-item ${isDup ? 'dup' : ''}">
            <div class="staff-item-info">
              <strong>${a.opsId}</strong> · ${a.fullName || '?'} (${a.rank || '-'})
              ${isDup ? '<span class="badge-warn">TRÙNG OPS ID</span>' : ''}<br/>
              <span class="muted-note">${a.shift} · ${a.team} · ${a.position} ${a.taskSp ? '· ' + a.taskSp : ''}</span>
            </div>
            ${editable ? `
              <div class="staff-item-actions">
                <button class="btn btn-ghost btn-sm" onclick="SPXApp.transferStaff('${a.opsId}', '${code}')">Chuyển</button>
                <button class="btn btn-danger-outline btn-sm" onclick="SPXApp.removeStaffFromDock('${a.opsId}', '${code}')">Kết thúc</button>
              </div>` : ''}
          </div>`;
      }).join('')
      : '<div class="muted-note">Chưa có nhân sự tại Dock này.</div>';

    window.SPXAuth.applyRoleUI();
  }

  async function lookupDrawerOpsId() {
    const opsId = document.getElementById('scanOpsId').value.trim();
    const box = document.getElementById('scanLookupBox');
    if (!opsId) return;

    const t0 = performance.now();
    const cached = window.SPXCache.getStaff(opsId);
    if (cached) {
      const elapsed = Math.round(performance.now() - t0);
      state.perf.scanMs = elapsed;
      updatePerfBadge();
      showScanPreview(cached, true, elapsed);
      return;
    }

    box.textContent = 'Đang tra cứu DATA_STAFF...';
    try {
      const res = await window.SPXApi.get({ action: 'lookupStaff', opsId });
      const elapsed = Math.round(performance.now() - t0);
      state.perf.scanMs = elapsed;
      updatePerfBadge();
      if (res.exists) {
        window.SPXCache.putStaff(res);
        showScanPreview(res, false, elapsed);
      } else {
        state.lastScannedStaff = null;
        box.innerHTML = `<span style="color:#f87171">Cảnh báo: Ops ID "${opsId}" không tồn tại trong DATA_STAFF! (${elapsed}ms)</span>`;
      }
    } catch (err) {
      box.textContent = 'Lỗi tra cứu: ' + err.message;
    }
  }

  function showScanPreview(staff, fromCache, elapsedMs) {
    state.lastScannedStaff = staff;
    const box = document.getElementById('scanLookupBox');
    const already = state.assignments.filter(a => a.opsId.toUpperCase() === staff.opsId.toUpperCase());
    box.innerHTML =
      `<strong style="color:#34d399">${staff.fullName}</strong> · Rank: <strong>${staff.rank}</strong> ` +
      `<span class="muted-note">(${fromCache ? 'Cache' : 'API'}: ${elapsedMs}ms)</span>` +
      (already.length ? ` <span class="badge-warn">Đang ở ${already.map(x => getDockNameByCode(x.line)).join(', ')}</span>` : '');
  }

  function addStaffToCurrentDock() {
    if (!state.lastScannedStaff) return toast('Tra cứu Ops ID hợp lệ trước khi bố trí.', true);
    const code = state.currentDockCode;
    if (state.assignments.some(a => a.opsId.toUpperCase() === state.lastScannedStaff.opsId.toUpperCase())) {
      toast(`Cảnh báo: ${state.lastScannedStaff.opsId} đang bị bố trí trùng!`, true);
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
    renderDockDrawerContent();
    window.SPXReport.buildFromState(state);
    document.getElementById('scanOpsId').value = '';
    document.getElementById('scanOpsId').focus();
  }

  function transferStaff(opsId, fromCode) {
    const targetName = prompt(`Nhập tên Dock muốn chuyển ${opsId} tới (VD: Dock 2-2):`);
    if (!targetName) return;
    const found = state.lines.find(l => (l.lineName || '').toLowerCase() === targetName.trim().toLowerCase() || l.lineCode === targetName.trim().padStart(2, '0'));
    if (!found) return toast(`Không tìm thấy Dock "${targetName}" trong LINE_CONFIG.`, true);
    const item = state.assignments.find(a => a.opsId === opsId && a.line === fromCode);
    if (!item) return;
    item.line = found.lineCode;
    setDirty(true);
    renderFloorAndRightPanel();
    renderDockDrawerContent();
    window.SPXReport.buildFromState(state);
  }

  function removeStaffFromDock(opsId, code) {
    state.assignments = state.assignments.filter(a => !(a.opsId === opsId && a.line === code));
    setDirty(true);
    renderFloorAndRightPanel();
    renderDockDrawerContent();
    window.SPXReport.buildFromState(state);
  }

  async function toggleCurrentDockStatus() {
    if (!state.online) return toast('Đang mất kết nối API.', true);
    const dock = state.lines.find(l => l.lineCode === state.currentDockCode);
    if (!dock) return;
    const nextStatus = dock.status === 'Mở' ? 'Tắt' : 'Mở';
    dock.status = nextStatus;
    renderFloorAndRightPanel();
    renderDockDrawerContent();
    await pushDockUpdates([{ lineCode: dock.lineCode, status: nextStatus }]);
  }

  async function saveCurrentDockMeta() {
    if (!state.online) return toast('Đang mất kết nối API.', true);
    const update = {
      lineCode: state.currentDockCode,
      team: document.getElementById('drawerDockTeam').value,
      stdHeadcount: Number(document.getElementById('drawerDockStd').value) || 0,
      wtsFmsCode: document.getElementById('drawerDockWts').value.trim(),
      note: document.getElementById('drawerDockNote').value.trim()
    };
    await pushDockUpdates([update]);
  }

  function confirmBulkToggle(scope, targetStatus) {
    const label = scope === 'ALL' ? 'toàn bộ 45 Dock' : (scope === 'PHASE1' ? '21 Dock Phase 1' : '24 Dock Phase 2');
    openConfirmModal(
      `Xác nhận ${targetStatus} ${label}`,
      `Chuyển trạng thái ${label} sang "${targetStatus}"?`,
      async () => {
        const layout = window.SPX_CONFIG.DOCK_LAYOUT;
        let codes = [];
        if (scope === 'PHASE1') codes = [...layout.PHASE_1_ROW_1, ...layout.PHASE_1_ROW_2];
        else if (scope === 'PHASE2') codes = [...layout.PHASE_2_ROW_3, ...layout.PHASE_2_ROW_4];
        else codes = [...layout.PHASE_1_ROW_1, ...layout.PHASE_1_ROW_2, ...layout.PHASE_2_ROW_3, ...layout.PHASE_2_ROW_4];
        await pushDockUpdates(codes.map(lineCode => ({ lineCode, status: targetStatus })));
      }
    );
  }

  async function pushDockUpdates(updates) {
    setSyncVisual('saving', '⏳ Đang lưu trạng thái Dock...');
    const t0 = performance.now();
    try {
      const res = await window.SPXApi.post({ action: 'updateLines', lines: updates });
      if (!res.ok) throw new Error(res.error || res.message);
      state.perf.saveMs = Math.round(performance.now() - t0);
      updatePerfBadge();
      updates.forEach(u => {
        const target = state.lines.find(l => l.lineCode === u.lineCode);
        if (target) Object.assign(target, u);
      });
      setSyncVisual('saved', `✓ Đã lưu Dock (${state.perf.saveMs}ms)`);
      renderFloorAndRightPanel();
      if (state.currentDockCode) renderDockDrawerContent();
      window.SPXReport.buildFromState(state);
    } catch (err) {
      setSyncVisual('error', '✕ Lưu Dock thất bại');
      toast('Lỗi lưu Dock: ' + err.message, true);
    }
  }

  /* ===================== LƯU DỮ LIỆU NHÂN VIÊN (CHỐNG GHI TRÙNG & XUNG ĐỘT) ===================== */
  async function saveAllStaffAndSnapshot() {
    if (!state.online) return toast('Mất kết nối API — giữ nguyên bản nháp cục bộ.', true);
    setSyncVisual('saving', '⏳ Đang ghi lên Google Sheets...');
    const t0 = performance.now();
    const clientTxId = `TX-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;

    try {
      const res = await window.SPXApi.post({
        action: 'saveAssignments',
        replaceAll: true,
        triggerSnapshot: true,
        expectedRevision: state.revision,
        clientTxId,
        items: state.assignments
      });

      if (res.conflict) {
        setSyncVisual('error', '⚠ Xung đột đồng thời');
        toast('Cảnh báo: Có Admin khác vừa cập nhật dữ liệu trước bạn! Hệ thống đang tải bản mới nhất.', true);
        await refreshAll(false);
        return;
      }
      if (!res.ok) throw new Error(res.error || res.message);

      state.perf.saveMs = Math.round(performance.now() - t0);
      updatePerfBadge();
      if (res.revision) state.revision = res.revision;
      setDirty(false);
      setSyncVisual('saved', `✓ Đã lưu Sheets (${state.perf.saveMs}ms)`);
      toast(`Lưu thành công ${res.savedCount} bản ghi (${state.perf.saveMs}ms) · Snapshot: ${res.snapshot ? res.snapshot.status : 'OK'}`);
    } catch (err) {
      setSyncVisual('error', '✕ Lưu thất bại (đã giữ nháp)');
      toast('Lưu thất bại — dữ liệu đang nhập vẫn được giữ an toàn: ' + err.message, true);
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
      </div>`).join('');
  }

  function renderDashboard(d) {
    const lines45 = (d.lines || []).filter(l => Number(l.lineCode) >= 1 && Number(l.lineCode) <= 45);
    const open45 = lines45.filter(l => l.status === 'Mở').length;
    const closed45 = lines45.filter(l => l.status === 'Tắt').length;
    const under45 = lines45.filter(l => l.status === 'Mở' && l.reportHeadcount < l.stdHeadcount).length;

    document.getElementById('kpiTotal').textContent = d.kpi.totalHeadcount || 0;
    document.getElementById('kpiRankSplit').textContent = `${d.byRank.FTE || 0} / ${d.byRank.BPO || 0} / ${d.byRank.OS || 0}`;
    document.getElementById('kpiOpen').textContent = open45;
    document.getElementById('kpiClosed').textContent = closed45;
    document.getElementById('kpiUnder').textContent = under45;
    document.getElementById('kpiDup').textContent = d.kpi.duplicateCount || 0;

    const p1Hc = lines45.filter(l => Number(l.lineCode) <= 21).reduce((s, l) => s + (l.reportHeadcount || 0), 0);
    const p2Hc = lines45.filter(l => Number(l.lineCode) >= 22).reduce((s, l) => s + (l.reportHeadcount || 0), 0);
    renderBars('dashPhaseBox', { 'Tele Phase 1 (21 Dock)': p1Hc, 'Tele Phase 2 (24 Dock)': p2Hc });
    renderBars('dashTeamBox', d.byTeam);
    renderBars('dashShiftBox', d.byShift);
    renderBars('dashPosBox', d.byPosition);
    renderBars('dashTaskBox', d.byTaskSp);

    document.getElementById('dashDupBox').innerHTML = (d.duplicateOps || []).length
      ? d.duplicateOps.map(x => `<span class="badge-warn">${x.opsId} (${x.occurrences} lần)</span>`).join('')
      : '<span class="muted-note">Không phát hiện Ops ID trùng.</span>';
  }

  /* ===================== DATA STAFF PHÂN TRANG (10.000+ NV) ===================== */
  async function searchStaffPage(page = 1) {
    const q = document.getElementById('staffSearchQuery').value.trim();
    const rank = document.getElementById('staffRankFilter').value;
    try {
      const res = await window.SPXApi.get({
        action: 'searchStaff', q, rank: rank === 'Tất cả' ? '' : rank,
        page, pageSize: window.SPX_CONFIG.STAFF_PAGE_SIZE
      });
      if (!res.ok) throw new Error(res.error || 'Lỗi truy vấn DATA_STAFF');

      state.staffLoadedOnce = true;
      state.staffPage = res.page || 1;
      state.staffTotalPages = res.totalPages || 1;
      window.SPXCache.putStaffBatch(res.items || []);

      document.getElementById('staffTotalBadge').textContent =
        `Tổng kho DATA_STAFF: ${res.totalAll || res.total} nhân viên · Khớp bộ lọc: ${res.total} nhân viên`;

      const editable = window.SPXAuth.canEdit();
      document.getElementById('staffTableBody').innerHTML = (res.items || []).length
        ? res.items.map(s => `
          <tr>
            <td><strong>${s.opsId}</strong></td><td>${s.fullName}</td><td>${s.rank}</td>
            <td>${s.unit || ''}</td><td>${s.status || ''}</td><td>${s.note || ''}</td>
            ${editable ? `<td><button class="btn btn-ghost btn-sm" onclick='SPXApp.openStaffModal(${JSON.stringify(s)})'>Sửa</button></td>` : ''}
          </tr>`).join('')
        : '<tr><td colspan="7" class="muted-note">Không tìm thấy nhân viên phù hợp.</td></tr>';

      document.getElementById('staffPageInfo').textContent = `Trang ${state.staffPage} / ${state.staffTotalPages}`;
      document.getElementById('staffPrevBtn').disabled = state.staffPage <= 1;
      document.getElementById('staffNextBtn').disabled = state.staffPage >= state.staffTotalPages;
    } catch (err) {
      toast('Lỗi tải Data Staff: ' + err.message, true);
    }
  }

  function clearLocalStaffCache() {
    window.SPXCache.clearStaff();
    toast('Đã xóa cache nhân sự cục bộ.');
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
    if (!payload.opsId || !payload.fullName) return toast('Nhập đủ Ops ID và Họ tên.', true);
    try {
      const res = await window.SPXApi.post(payload);
      if (!res.ok) throw new Error(res.error || res.message);
      window.SPXCache.putStaff(payload);
      toast('Đã lưu nhân viên vào DATA_STAFF.');
      closeStaffModal();
      searchStaffPage(state.staffPage);
    } catch (err) {
      toast('Lỗi lưu nhân viên: ' + err.message, true);
    }
  }

  /* ===================== MODAL & SỰ KIỆN ===================== */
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

  function bindEvents() {
    document.getElementById('authForm').addEventListener('submit', handleLogin);
    document.getElementById('btnLogout').addEventListener('click', handleLogout);
    document.getElementById('btnRefreshAll').addEventListener('click', () => refreshAll(true));
    document.getElementById('btnSaveAllStaff').addEventListener('click', saveAllStaffAndSnapshot);

    const gfxSel = document.getElementById('gfxModeSelect');
    const savedGfx = localStorage.getItem('spx_v21_gfx_mode') || 'full';
    gfxSel.value = savedGfx;
    window.SPXConveyor.setGraphicsMode(savedGfx);
    gfxSel.addEventListener('change', e => window.SPXConveyor.setGraphicsMode(e.target.value));

    document.querySelectorAll('.nav-btn').forEach(btn => {
      btn.addEventListener('click', () => {
        document.querySelectorAll('.nav-btn, .view-panel').forEach(el => el.classList.remove('active'));
        btn.classList.add('active');
        const view = btn.dataset.view;
        document.getElementById('view-' + view).classList.add('active');
        if (view === 'staff' && !state.staffLoadedOnce) searchStaffPage(1);
        if (view === 'report') window.SPXReport.refreshReport();
        if (view === 'accounts') { window.SPXAdmin.loadAccounts(); window.SPXAdmin.loadAuditLog(); }
      });
    });

    document.getElementById('floorSearch').addEventListener('input', e => { state.floorSearch = e.target.value.trim(); renderFloorAndRightPanel(); });
    document.getElementById('floorShiftFilter').addEventListener('change', renderFloorAndRightPanel);
    document.getElementById('floorTeamFilter').addEventListener('change', renderFloorAndRightPanel);
    document.getElementById('teamPanelSearch').addEventListener('input', renderRightTeamPanel);
    document.getElementById('scanOpsId').addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); lookupDrawerOpsId(); } });
    document.getElementById('staffSearchQuery').addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); searchStaffPage(1); } });
    document.getElementById('staffPrevBtn').addEventListener('click', () => searchStaffPage(state.staffPage - 1));
    document.getElementById('staffNextBtn').addEventListener('click', () => searchStaffPage(state.staffPage + 1));

    window.SPXConveyor.bindVisibilityOptimization();
  }

  document.addEventListener('DOMContentLoaded', () => {
    bindEvents();
    if (window.SPXAuth.getSession()) enterApp();
  });

  return {
    getState, getDockNameByCode, toast, refreshAll, loadDashboard,
    openDockDrawer, closeDockDrawer, lookupDrawerOpsId, addStaffToCurrentDock,
    transferStaff, removeStaffFromDock, toggleCurrentDockStatus, saveCurrentDockMeta,
    confirmBulkToggle, searchStaffPage, clearLocalStaffCache, openStaffModal, closeStaffModal,
    submitStaffModal, closeConfirmModal
  };
})();
