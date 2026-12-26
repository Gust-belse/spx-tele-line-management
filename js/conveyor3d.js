/**
 * ============================================================================
 * SPX – TELE LINE MANAGEMENT V3.0 | Module: js/conveyor3d.js
 * Developed by Phan Thành Đạt | © 2026 Phan Thành Đạt. All rights reserved.
 * Render 45 Dock (Phase 1: 21 Dock [10+11], Phase 2: 24 Dock [12+12]), bỏ mã T01/T02 khỏi giao diện, hiển thị
 * trực tiếp tên Dock từ Google Sheets (LINE_CONFIG), 2 băng chuyền về CBS.
 * ============================================================================
 */

window.SPXConveyor = (() => {
  const TEAM_COLORS = ['#22d3ee', '#34d399', '#a78bfa', '#fbbf24', '#fb7185', '#60a5fa'];

  function getTeamColor(teamName, allTeams) {
    if (!teamName) return '#64748b';
    const idx = Math.max(0, allTeams.indexOf(teamName));
    return TEAM_COLORS[idx % TEAM_COLORS.length];
  }

  function initCentralParcels() {
    ['parcels-phase-1', 'parcels-phase-2'].forEach(containerId => {
      const box = document.getElementById(containerId);
      if (!box || box.childElementCount > 0) return;
      const frag = document.createDocumentFragment();
      for (let i = 0; i < 6; i++) {
        const p = document.createElement('div');
        p.className = 'parcel-3d';
        p.style.animationDelay = `${(i * 0.7).toFixed(2)}s`;
        frag.appendChild(p);
      }
      box.appendChild(frag);
    });
  }

  function setGraphicsMode(mode) {
    document.body.classList.remove('gfx-full', 'gfx-reduced', 'gfx-off');
    document.body.classList.add('gfx-' + (mode || 'full'));
    localStorage.setItem('spx_v21_gfx_mode', mode || 'full');
  }

  function bindVisibilityOptimization() {
    const syncVis = () => document.body.classList.toggle('tab-hidden', document.hidden);
    document.addEventListener('visibilitychange', syncVis);
    syncVis();
  }

  function render45Docks(state, onSelectDock) {
    initCentralParcels();
    const layout = window.SPX_CONFIG.DOCK_LAYOUT;
    const lineMap = {};
    state.lines.forEach(l => { lineMap[l.lineCode] = l; });

    const staffByLine = {};
    state.filteredAssignments.forEach(a => {
      if (!a.line) return;
      if (!staffByLine[a.line]) staffByLine[a.line] = [];
      staffByLine[a.line].push(a);
    });

    const query = (state.floorSearch || '').toLowerCase();
    const rowsDef = [
      { id: 'row-1', codes: layout.PHASE_1_ROW_1 },
      { id: 'row-2', codes: layout.PHASE_1_ROW_2 },
      { id: 'row-3', codes: layout.PHASE_2_ROW_3 },
      { id: 'row-4', codes: layout.PHASE_2_ROW_4 }
    ];

    let p1Open = 0, p1Hc = 0, p2Open = 0, p2Hc = 0;

    rowsDef.forEach((rowInfo, rIdx) => {
      const container = document.getElementById(rowInfo.id);
      if (!container) return;
      container.style.setProperty('--n', rowInfo.codes.length);
      const frag = document.createDocumentFragment();

      rowInfo.codes.forEach(code => {
        // Không tự suy đoán tên Dock: lấy nguyên tên từ LINE_CONFIG trên Google Sheets
        const dock = lineMap[code] || {
          lineCode: code,
          lineName: '(Chưa cấu hình Dock)',
          team: '',
          zone: rIdx < 2 ? 'Tele Phase 1' : 'Tele Phase 2',
          status: 'Tắt',
          stdHeadcount: Number(state.settings['Số nhân sự tiêu chuẩn mỗi Line']) || 4
        };
        const displayName = dock.lineName || '(Chưa đặt tên Dock)';
        const assigned = staffByLine[code] || [];
        const uniqueOps = new Set(assigned.filter(x => x.opsId).map(x => x.opsId));
        const hc = uniqueOps.size;
        const std = Number(dock.stdHeadcount) || 0;
        const isOpen = dock.status === 'Mở';
        const isUnder = isOpen && hc < std;

        if (rIdx < 2) { if (isOpen) p1Open++; p1Hc += hc; }
        else { if (isOpen) p2Open++; p2Hc += hc; }

        const matchSearch = query && (
          displayName.toLowerCase().includes(query) ||
          assigned.some(a =>
            (a.opsId || '').toLowerCase().includes(query) ||
            (a.fullName || '').toLowerCase().includes(query)
          )
        );

        const card = document.createElement('div');
        card.className = [
          'dock-card',
          isOpen ? 'is-open' : 'is-closed',
          isUnder ? 'is-under' : '',
          matchSearch ? 'is-highlight' : ''
        ].filter(Boolean).join(' ');
        card.dataset.lineCode = code;

        const teamColor = getTeamColor(dock.team, state.catalogs.teams);
        card.innerHTML = `
          <div class="dock-top">
            <span class="dock-title" title="${displayName}">${displayName}</span>
            <span class="beacon ${isOpen ? 'on' : 'off'}" title="${isOpen ? 'Dock đang mở' : 'Dock đang tắt'}"></span>
          </div>
          <div class="dock-hc">
            <span class="${isUnder ? 'hc-warn' : (isOpen ? 'hc-ok' : '')}">${hc}/${std} HC</span>
            <span>${isOpen ? 'MỞ' : 'TẮT'}</span>
          </div>
          <span class="dock-team-tag" style="border-left:3px solid ${teamColor}">${dock.team || 'Chưa gán đội'}</span>
          <div class="dock-mini-belt"><div class="dock-mini-parcel"></div></div>
        `;
        card.addEventListener('click', () => onSelectDock(code));
        frag.appendChild(card);
      });

      container.innerHTML = '';
      container.appendChild(frag);
    });

    const belt1 = document.getElementById('belt-phase-1');
    const belt2 = document.getElementById('belt-phase-2');
    if (belt1) belt1.classList.toggle('running', p1Open > 0);
    if (belt2) belt2.classList.toggle('running', p2Open > 0);

    const p1Meta = document.getElementById('phase1Meta');
    const p2Meta = document.getElementById('phase2Meta');
    if (p1Meta) p1Meta.textContent = `${p1Open}/21 Dock Mở · ${p1Hc} HC · Hướng về CBS`;
    if (p2Meta) p2Meta.textContent = `${p2Open}/24 Dock Mở · ${p2Hc} HC · Hướng về CBS`;
  }

  return { render45Docks, render40Docks: render45Docks, setGraphicsMode, bindVisibilityOptimization, getTeamColor };
})();
