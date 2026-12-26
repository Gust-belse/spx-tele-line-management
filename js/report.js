/**
 * ============================================================================
 * SPX – TELE LINE MANAGEMENT V2.1 | Module: js/report.js
 * Developed by Phan Thành Đạt | © 2026 Phan Thành Đạt. All rights reserved.
 * DAILY REPORT UNLOAD 3 khối (Headcount vị trí, Time cắt COT, Task SP) +
 * Duy nhất 1 nút "Copy hình ảnh báo cáo" (Canvas Retina sắc nét, fallback PNG).
 * ============================================================================
 */

window.SPXReport = (() => {
  let currentReportModel = null;
  let cotState = {
    milestone: '',
    items: {
      'CBS Phase 1': { checked: false, time: '' },
      'High-Value': { checked: false, time: '' },
      'Xá Tròn Lăn': { checked: false, time: '' },
      'Bao nhỏ': { checked: false, time: '' }
    }
  };

  function nowVnTime() {
    return new Intl.DateTimeFormat('vi-VN', {
      timeZone: 'Asia/Ho_Chi_Minh',
      hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false
    }).format(new Date());
  }

  function nowVnFull() {
    const d = new Date();
    const parts = new Intl.DateTimeFormat('en-GB', {
      timeZone: 'Asia/Ho_Chi_Minh',
      year: 'numeric', month: '2-digit', day: '2-digit',
      hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false
    }).formatToParts(d).reduce((a, p) => (a[p.type] = p.value, a), {});
    return `${parts.year}-${parts.month}-${parts.day} ${parts.hour}:${parts.minute}:${parts.second}`;
  }

  async function refreshReport() {
    const date = document.getElementById('repDate').value;
    const shift = document.getElementById('repShift').value;
    try {
      const cotRes = await window.SPXApi.get({ action: 'getCotStatus', workDate: date, shift });
      if (cotRes && cotRes.ok && cotRes.cot) {
        cotState.milestone = cotRes.cot.milestone || '';
        window.SPX_CONFIG.COT_ITEMS.forEach(name => {
          const it = (cotRes.cot.items && cotRes.cot.items[name]) || {};
          cotState.items[name] = { checked: Boolean(it.checked), time: it.time || '' };
        });
      }
    } catch (_) {}
    buildFromState(window.SPXApp.getState());
  }

  function buildFromState(appState) {
    const date = document.getElementById('repDate').value || new Date().toISOString().slice(0, 10);
    const shift = document.getElementById('repShift').value || 'Tất cả';

    // Lọc nhân sự theo ca đang chọn
    const rows = (appState.assignments || []).filter(a => {
      if (!a.opsId) return false;
      if (shift && shift !== 'Tất cả' && a.shift !== shift) return false;
      return true;
    });

    // Unique nhân sự cho KPI tổng & đội xả
    const uniqueByOps = new Map();
    rows.forEach(r => { if (!uniqueByOps.has(r.opsId)) uniqueByOps.set(r.opsId, r); });
    const uniqueList = [...uniqueByOps.values()];

    // Tổng số Dock đang chạy: tính theo số Dock riêng biệt có trạng thái Mở (trong 40 Dock)
    const lines40 = (appState.lines || []).filter(l => Number(l.lineCode) >= 1 && Number(l.lineCode) <= 40);
    const runningDocks = new Set(lines40.filter(l => l.status === 'Mở').map(l => l.lineCode)).size;

    // Tổng đội xả: số nhân sự thuộc đội Quét Inbounb / đội xả chính (hoặc toàn bộ nhân sự đang gắn Dock)
    const unloadTeamCount = uniqueList.filter(r => r.line && Number(r.line) >= 1 && Number(r.line) <= 40).length;

    // Khối 1: Tổng hợp vị trí từ CONFIG (gộp Quét chính + Xuống tải -> Scan & xuống tải)
    const rawPositions = (appState.catalogs && appState.catalogs.positions) || [];
    const groupedPositions = [];
    let addedScanUnload = false;
    rawPositions.forEach(p => {
      if (p === 'Quét chính' || p === 'Xuống tải') {
        if (!addedScanUnload) { groupedPositions.push('Scan & xuống tải'); addedScanUnload = true; }
      } else {
        groupedPositions.push(p);
      }
    });
    if (!addedScanUnload) groupedPositions.unshift('Scan & xuống tải');

    const posStats = {};
    groupedPositions.forEach(p => { posStats[p] = { FTE: 0, BPO: 0, OS: 0, total: 0 }; });

    uniqueList.forEach(r => {
      let posKey = (r.position === 'Quét chính' || r.position === 'Xuống tải')
        ? 'Scan & xuống tải'
        : (r.position || 'Khác');
      if (!posStats[posKey]) posStats[posKey] = { FTE: 0, BPO: 0, OS: 0, total: 0 };
      const rk = (r.rank || '').toUpperCase();
      if (rk === 'FTE' || rk === 'BPO' || rk === 'OS') posStats[posKey][rk]++;
      posStats[posKey].total++;
    });

    let sumFte = 0, sumBpo = 0, sumOs = 0, sumAll = 0;
    const posRows = Object.entries(posStats).map(([pos, c]) => {
      sumFte += c.FTE; sumBpo += c.BPO; sumOs += c.OS; sumAll += c.total;
      return { pos, ...c };
    });

    // Khối 3: Task SP theo ca đang chọn
    const taskSpRows = uniqueList
      .filter(r => r.taskSp && r.taskSp !== 'Không có')
      .map(r => ({ opsId: r.opsId, fullName: r.fullName || '', taskSp: r.taskSp }));

    currentReportModel = {
      title: 'DAILY REPORT UNLOAD – SPX TELE LINE MANAGEMENT V2.1',
      workDate: date,
      shift,
      generatedAt: nowVnFull(),
      totalHc: uniqueList.length,
      unloadTeamCount,
      runningDocks,
      posRows,
      totals: { FTE: sumFte, BPO: sumBpo, OS: sumOs, total: sumAll },
      cot: cotState,
      taskSpRows
    };

    renderReportDom();
  }

  function renderReportDom() {
    if (!currentReportModel) return;
    const m = currentReportModel;

    document.getElementById('repTotalHc').textContent = m.totalHc;
    document.getElementById('repTeamUnload').textContent = m.unloadTeamCount;
    document.getElementById('repRunningDocks').textContent = m.runningDocks;

    document.getElementById('repPosTableBody').innerHTML = m.posRows.map(r => `
      <tr>
        <td>${r.pos}</td><td>${r.FTE}</td><td>${r.BPO}</td><td>${r.OS}</td><td><strong>${r.total}</strong></td>
      </tr>
    `).join('');
    document.getElementById('repSumFte').textContent = m.totals.FTE;
    document.getElementById('repSumBpo').textContent = m.totals.BPO;
    document.getElementById('repSumOs').textContent = m.totals.OS;
    document.getElementById('repSumAll').textContent = m.totals.total;

    // Khối 2: COT
    const sel = document.getElementById('cotMilestoneSelect');
    if (sel) sel.value = cotState.milestone || '';
    const editable = window.SPXAuth.canEdit();
    document.getElementById('cotTableBody').innerHTML = window.SPX_CONFIG.COT_ITEMS.map(name => {
      const it = cotState.items[name] || { checked: false, time: '' };
      return `
        <tr>
          <td><strong>${name}</strong></td>
          <td><input type="checkbox" ${it.checked ? 'checked' : ''} ${editable ? '' : 'disabled'}
              onchange="SPXReport.toggleCotItem('${name}', this.checked)" /></td>
          <td><code>${it.time || '—'}</code></td>
        </tr>
      `;
    }).join('');

    // Khối 3: Task SP
    document.getElementById('repTotalSpBadge').textContent = `Total SP: ${m.taskSpRows.length}`;
    document.getElementById('repTotalSpCell').innerHTML = `<strong>${m.taskSpRows.length}</strong>`;
    document.getElementById('repTaskSpBody').innerHTML = m.taskSpRows.length
      ? m.taskSpRows.map(r => `<tr><td>${r.opsId}</td><td>${r.fullName}</td><td>${r.taskSp}</td></tr>`).join('')
      : '<tr><td colspan="3" class="muted-note">Chưa có nhân sự Task SP trong ca này</td></tr>';
  }

  function toggleCotItem(name, checked) {
    cotState.items[name] = {
      checked: Boolean(checked),
      time: checked ? nowVnTime() : ''
    };
    renderReportDom();
  }

  async function saveCotData() {
    cotState.milestone = document.getElementById('cotMilestoneSelect').value || '';
    const payload = {
      action: 'saveCotStatus',
      workDate: document.getElementById('repDate').value,
      shift: document.getElementById('repShift').value,
      milestone: cotState.milestone,
      items: cotState.items
    };
    try {
      const res = await window.SPXApi.post(payload);
      if (!res.ok) throw new Error(res.error || res.message);
      window.SPXApp.toast('Đã lưu Time cắt COT lên Google Sheets.');
    } catch (err) {
      window.SPXApp.toast('Lỗi lưu COT: ' + err.message, true);
    }
  }

  async function submitCloseShift() {
    const special = window.SPX_CONFIG.COT_ITEMS
      .filter(k => cotState.items[k] && cotState.items[k].checked)
      .join(', ');
    const sess = window.SPXAuth.getSession();
    const payload = {
      action: 'closeShift',
      workDate: document.getElementById('repDate').value,
      shift: document.getElementById('repShift').value,
      cotMilestone: document.getElementById('cotMilestoneSelect').value || '',
      specialGoods: special,
      closedBy: sess ? `${sess.username} (${sess.fullName || ''})` : '',
      note: document.getElementById('csNote').value.trim()
    };
    try {
      const res = await window.SPXApi.post(payload);
      const box = document.getElementById('csResultBox');
      box.classList.remove('hidden');
      if (res.ok) {
        box.className = 'inline-alert ok';
        box.textContent = `Đã chốt ca ${res.shift} (${res.workDate}) lúc ${res.timestamp} · HC: ${res.summary.totalHeadcount}`;
        window.SPXApp.toast('Chốt ca thành công!');
      } else {
        box.className = 'inline-alert err';
        box.textContent = res.message || res.error || 'Chốt ca thất bại';
      }
    } catch (err) {
      window.SPXApp.toast('Lỗi chốt ca: ' + err.message, true);
    }
  }

  /**
   * Vẽ toàn bộ 3 khối thành 1 hình ảnh duy nhất bằng Canvas 2x sắc nét (KHÔNG chứa nút thừa).
   */
  function renderReportCanvas() {
    const m = currentReportModel;
    const scale = 2;
    const W = 1560;
    const pad = 28;
    const colGap = 20;
    const colW = Math.floor((W - pad * 2 - colGap * 2) / 3);
    const rowH = 28;

    const h1 = 150 + (m.posRows.length + 2) * rowH;
    const h2 = 150 + (window.SPX_CONFIG.COT_ITEMS.length + 3) * rowH;
    const h3 = 120 + (Math.max(1, m.taskSpRows.length) + 2) * rowH;
    const H = Math.max(520, 128 + Math.max(h1, h2, h3) + 56);

    const canvas = document.createElement('canvas');
    canvas.width = W * scale;
    canvas.height = H * scale;
    const ctx = canvas.getContext('2d');
    ctx.scale(scale, scale);

    // Nền tối công nghiệp xanh cyan
    ctx.fillStyle = '#060d18';
    ctx.fillRect(0, 0, W, H);
    ctx.strokeStyle = '#22d3ee';
    ctx.lineWidth = 2;
    ctx.strokeRect(10, 10, W - 20, H - 20);

    // Header báo cáo
    ctx.fillStyle = '#67e8f9';
    ctx.font = 'bold 22px Segoe UI, sans-serif';
    ctx.fillText(m.title, pad, 48);
    ctx.fillStyle = '#cbd5e1';
    ctx.font = '14px Segoe UI, sans-serif';
    ctx.fillText(`Ngày: ${m.workDate}   |   Ca làm việc: ${m.shift}   |   Thời gian báo cáo: ${m.generatedAt}`, pad, 74);

    ctx.strokeStyle = 'rgba(34,211,238,0.35)';
    ctx.beginPath(); ctx.moveTo(pad, 90); ctx.lineTo(W - pad, 90); ctx.stroke();

    const drawBox = (x, y, w, h, title) => {
      ctx.fillStyle = '#0b1628';
      ctx.fillRect(x, y, w, h);
      ctx.strokeStyle = 'rgba(34,211,238,0.45)';
      ctx.lineWidth = 1.2;
      ctx.strokeRect(x, y, w, h);
      ctx.fillStyle = '#102542';
      ctx.fillRect(x, y, w, 36);
      ctx.fillStyle = '#67e8f9';
      ctx.font = 'bold 14px Segoe UI, sans-serif';
      ctx.fillText(title, x + 14, y + 23);
    };

    const topY = 108;
    const bodyH = H - topY - 52;

    // KHỐI 1: HEADCOUNT THEO VỊ TRÍ
    const x1 = pad;
    drawBox(x1, topY, colW, bodyH, '1. HEADCOUNT THEO VỊ TRÍ');
    ctx.fillStyle = '#e2f1ff';
    ctx.font = 'bold 13px Segoe UI, sans-serif';
    ctx.fillText(`Tổng HC: ${m.totalHc}   |   Đội xả: ${m.unloadTeamCount}   |   Dock đang chạy: ${m.runningDocks}`, x1 + 14, topY + 60);

    let y = topY + 86;
    ctx.fillStyle = '#67e8f9';
    ctx.font = 'bold 12.5px Segoe UI, sans-serif';
    ctx.fillText('Vị trí làm việc', x1 + 14, y);
    ctx.fillText('FTE', x1 + 260, y);
    ctx.fillText('BPO', x1 + 315, y);
    ctx.fillText('OS', x1 + 370, y);
    ctx.fillText('Tổng', x1 + 420, y);
    y += 10;

    ctx.font = '12.5px Segoe UI, sans-serif';
    m.posRows.forEach(r => {
      y += rowH;
      ctx.strokeStyle = 'rgba(34,211,238,0.12)';
      ctx.beginPath(); ctx.moveTo(x1 + 10, y - 18); ctx.lineTo(x1 + colW - 10, y - 18); ctx.stroke();
      ctx.fillStyle = '#e2f1ff';
      ctx.fillText(r.pos.slice(0, 30), x1 + 14, y);
      ctx.fillText(String(r.FTE), x1 + 265, y);
      ctx.fillText(String(r.BPO), x1 + 320, y);
      ctx.fillText(String(r.OS), x1 + 372, y);
      ctx.fillStyle = '#67e8f9';
      ctx.fillText(String(r.total), x1 + 425, y);
    });
    y += rowH + 4;
    ctx.fillStyle = 'rgba(34,211,238,0.14)';
    ctx.fillRect(x1 + 8, y - 18, colW - 16, 26);
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 13px Segoe UI, sans-serif';
    ctx.fillText('TỔNG CỘNG', x1 + 14, y);
    ctx.fillText(String(m.totals.FTE), x1 + 265, y);
    ctx.fillText(String(m.totals.BPO), x1 + 320, y);
    ctx.fillText(String(m.totals.OS), x1 + 372, y);
    ctx.fillText(String(m.totals.total), x1 + 425, y);

    // KHỐI 2: TIME CẮT COT
    const x2 = x1 + colW + colGap;
    drawBox(x2, topY, colW, bodyH, '2. TIME CẮT COT');
    ctx.fillStyle = '#cbd5e1';
    ctx.font = '13px Segoe UI, sans-serif';
    ctx.fillText(`Mốc Tele cắt COT: ${m.cot.milestone || 'Chưa chọn'}`, x2 + 14, topY + 62);

    let y2 = topY + 96;
    ctx.fillStyle = '#67e8f9';
    ctx.font = 'bold 12.5px Segoe UI, sans-serif';
    ctx.fillText('Hạng mục', x2 + 14, y2);
    ctx.fillText('Trạng thái', x2 + 210, y2);
    ctx.fillText('Giờ xác nhận', x2 + 340, y2);
    y2 += 10;

    ctx.font = '13px Segoe UI, sans-serif';
    window.SPX_CONFIG.COT_ITEMS.forEach(name => {
      y2 += rowH + 6;
      const it = m.cot.items[name] || { checked: false, time: '' };
      ctx.fillStyle = '#e2f1ff';
      ctx.fillText(name, x2 + 14, y2);
      ctx.fillStyle = it.checked ? '#34d399' : '#94a3b8';
      ctx.fillText(it.checked ? '✓ Hoàn thành' : '○ Chưa chốt', x2 + 210, y2);
      ctx.fillStyle = '#fde68a';
      ctx.fillText(it.time || '—', x2 + 340, y2);
    });

    // KHỐI 3: TASK SP
    const x3 = x2 + colW + colGap;
    drawBox(x3, topY, colW, bodyH, `3. TASK SP (Total SP: ${m.taskSpRows.length})`);
    let y3 = topY + 62;
    ctx.fillStyle = '#67e8f9';
    ctx.font = 'bold 12.5px Segoe UI, sans-serif';
    ctx.fillText('Ops ID', x3 + 14, y3);
    ctx.fillText('Họ và tên', x3 + 115, y3);
    ctx.fillText('Task SP', x3 + 335, y3);
    y3 += 10;

    ctx.font = '12.5px Segoe UI, sans-serif';
    if (!m.taskSpRows.length) {
      y3 += rowH;
      ctx.fillStyle = '#8aa5c4';
      ctx.fillText('Không có nhân sự Task SP trong ca đang chọn.', x3 + 14, y3);
    } else {
      m.taskSpRows.forEach(r => {
        y3 += rowH;
        ctx.fillStyle = '#e2f1ff';
        ctx.fillText(r.opsId, x3 + 14, y3);
        ctx.fillText((r.fullName || '').slice(0, 25), x3 + 115, y3);
        ctx.fillStyle = '#67e8f9';
        ctx.fillText(r.taskSp, x3 + 335, y3);
      });
    }

    // Footer bản quyền cố định
    ctx.fillStyle = '#8aa5c4';
    ctx.font = '12px Segoe UI, sans-serif';
    ctx.fillText(`${window.SPX_CONFIG.DEVELOPED_BY} · ${window.SPX_CONFIG.COPYRIGHT}`, pad, H - 22);

    return canvas;
  }

  /**
   * Duy nhất 1 nút "Copy hình ảnh báo cáo" - tự fallback tải PNG nếu trình duyệt không hỗ trợ Clipboard ảnh.
   */
  async function copyReportImage() {
    if (!currentReportModel) return;
    const canvas = renderReportCanvas();
    const blob = await new Promise(resolve => canvas.toBlob(resolve, 'image/png'));
    const filename = `SPX_Daily_Report_Unload_${currentReportModel.workDate}.png`;

    try {
      if (navigator.clipboard && window.ClipboardItem) {
        await navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })]);
        window.SPXApp.toast('Đã copy hình ảnh báo cáo (3 khối hoàn chỉnh) vào Clipboard!');
        return;
      }
      throw new Error('ClipboardItem không được hỗ trợ');
    } catch (_) {
      const a = document.createElement('a');
      a.download = filename;
      a.href = URL.createObjectURL(blob);
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 2000);
      window.SPXApp.toast('Trình duyệt không hỗ trợ copy ảnh trực tiếp — đã tự động tải file PNG.');
    }
  }

  return { refreshReport, buildFromState, toggleCotItem, saveCotData, submitCloseShift, copyReportImage };
})();
