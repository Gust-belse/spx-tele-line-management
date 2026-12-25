/**
 * ============================================================================
 * SPX – TELE LINE MANAGEMENT V2.0 | Module: js/conveyor3d.js
 * Developed by Phan Thành Đạt | © 2026 Phan Thành Đạt. All rights reserved.
 * Render sơ đồ 40 Tele (4 hàng x 10 Tele), 2 băng chuyền trung tâm về CBS,
 * tối ưu CPU và tự tạm dừng khi tab không hiển thị.
 * ============================================================================
 */

window.SPXConveyor = (() => {
  const TEAM_COLORS = ['#22d3ee', '#34d399', '#a78bfa', '#fbbf24', '#fb7185', '#60a5fa'];

  function getTeamColor(teamName, allTeams) {
    if (!teamName) return '#64748b';
    const idx = Math.max(0, allTeams.indexOf(teamName));
    return TEAM_COLORS[idx % TEAM_COLORS.length];
  }

  /**
   * Tạo kiện hàng 3D nhẹ cho băng chuyền trung tâm (5 kiện/Phase).
   */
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

  /**
   * Cài đặt chế độ đồ họa: full | reduced | off (không ảnh hưởng trạng thái vận hành thật).
   */
  function setGraphicsMode(mode) {
    document.body.classList.remove('gfx-full', 'gfx-reduced', 'gfx-off');
    document.body.classList.add('gfx-' + (mode || 'full'));
    localStorage.setItem('spx_v2_gfx_mode', mode || 'full');
  }

  /**
   * Tự động tạm dừng hiệu ứng 3D khi tab không hiển thị để tiết kiệm CPU.
   */
  function bindVisibilityOptimization() {
    const syncVis = () => {
      document.body.classList.toggle('tab-hidden', document.hidden);
    };
    document.addEventListener('visibilitychange', syncVis);
    syncVis();
  }

  /**
   * Render toàn bộ sơ đồ 40 Tele theo đúng 4 hàng x 10 Tele.
   */
  function render40Tele(state, onSelectTele) {
    initCentralParcels();
    const layout = window.SPX_CONFIG.TELE_LAYOUT;
    const lineMap = {};
    state.lines.forEach(l => { lineMap[l.lineCode] = l; });

    // Gom nhân sự theo từng Tele (đã áp dụng bộ lọc ca/đội trên sơ đồ)
    const staffByTele = {};
    state.filteredAssignments.forEach(a => {
      if (!a.line) return;
      if (!staffByTele[a.line]) staffByTele[a.line] = [];
      staffByTele[a.line].push(a);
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
      const frag = document.createDocumentFragment();

      rowInfo.codes.forEach(code => {
        const line = lineMap[code] || {
          lineCode: code, lineName: `Tele ${code}`, team: '', zone: rIdx < 2 ? 'Tele Phase 1' : 'Tele Phase 2',
          status: 'Tắt', stdHeadcount: Number(state.settings['Số nhân sự tiêu chuẩn mỗi Line']) || 4
        };
        const assigned = staffByTele[code] || [];
        const uniqueOps = new Set(assigned.filter(x => x.opsId).map(x => x.opsId));
        const hc = uniqueOps.size;
        const std = Number(line.stdHeadcount) || 0;
        const isOpen = line.status === 'Mở';
        const isUnder = isOpen && hc < std;

        if (rIdx < 2) { if (isOpen) p1Open++; p1Hc += hc; }
        else { if (isOpen) p2Open++; p2Hc += hc; }

        const matchSearch = query && (
          code.includes(query) ||
          (line.lineName || '').toLowerCase().includes(query) ||
          assigned.some(a =>
            (a.opsId || '').toLowerCase().includes(query) ||
            (a.fullName || '').toLowerCase().includes(query)
          )
        );

        const card = document.createElement('div');
        card.className = [
          'tele-card',
          isOpen ? 'is-open' : 'is-closed',
          isUnder ? 'is-under' : '',
          matchSearch ? 'is-highlight' : ''
        ].filter(Boolean).join(' ');
        card.dataset.lineCode = code;

        const teamColor = getTeamColor(line.team, state.catalogs.teams);
        card.innerHTML = `
          <div class="tele-top">
            <span class="tele-code">T${code}</span>
            <span class="beacon ${isOpen ? 'on' : 'off'}" title="${isOpen ? 'Đang mở' : 'Đang tắt'}"></span>
          </div>
          <div class="tele-dock" title="${line.lineName}">${line.lineName || 'Chưa đặt tên'}</div>
          <div class="tele-hc">
            <span class="${isUnder ? 'hc-warn' : (isOpen ? 'hc-ok' : '')}">${hc}/${std} HC</span>
            <span>${isOpen ? 'MỞ' : 'TẮT'}</span>
          </div>
          <span class="tele-team-tag" style="border-left:3px solid ${teamColor}">${line.team || 'Chưa gán đội'}</span>
          <div class="tele-mini-belt"><div class="tele-mini-parcel"></div></div>
        `;
        card.addEventListener('click', () => onSelectTele(code));
        frag.appendChild(card);
      });

      container.innerHTML = '';
      container.appendChild(frag);
    });

    // Băng chuyền trung tâm chạy khi Phase có ít nhất 1 Tele đang Mở
    const belt1 = document.getElementById('belt-phase-1');
    const belt2 = document.getElementById('belt-phase-2');
    if (belt1) belt1.classList.toggle('running', p1Open > 0);
    if (belt2) belt2.classList.toggle('running', p2Open > 0);

    const p1Meta = document.getElementById('phase1Meta');
    const p2Meta = document.getElementById('phase2Meta');
    if (p1Meta) p1Meta.textContent = `${p1Open}/20 Tele Mở · ${p1Hc} HC · Hướng về CBS`;
    if (p2Meta) p2Meta.textContent = `${p2Open}/20 Tele Mở · ${p2Hc} HC · Hướng về CBS`;
  }

  return { render40Tele, setGraphicsMode, bindVisibilityOptimization, getTeamColor };
})();
