/**
 * ============================================================================
 * SPX – TELE LINE MANAGEMENT V2.0 | Module: js/report.js
 * Developed by Phan Thành Đạt | © 2026 Phan Thành Đạt. All rights reserved.
 * Tổng hợp Daily Report, sao chép Text/Table, xuất PNG thuần Canvas & Chốt ca.
 * ============================================================================
 */

window.SPXReport = (() => {
  let latestReportText = '';
  let latestReportTsv = '';

  function buildReport(dashData) {
    if (!dashData) return;
    const kpi = dashData.kpi || {};
    const rank = dashData.byRank || {};
    const lines40 = (dashData.lines || []).filter(l => Number(l.lineCode) >= 1 && Number(l.lineCode) <= 40);
    const underLines = lines40.filter(l => l.status === 'Mở' && l.reportHeadcount < l.stdHeadcount);

    const fmtObj = obj => Object.entries(obj || {}).map(([k, v]) => `  - ${k}: ${v}`).join('\n') || '  (Không có)';

    latestReportText = [
      `=== BÁO CÁO NHÂN SỰ SPX – TELE LINE MANAGEMENT V2.0 ===`,
      `Thời gian tổng hợp: ${dashData.generatedAt || ''}`,
      `1. TỔNG QUAN KPI (40 TELE CHUẨN):`,
      `  - Tổng Headcount (Unique): ${kpi.totalHeadcount || 0}`,
      `  - Theo Rank: FTE ${rank.FTE || 0} | BPO ${rank.BPO || 0} | OS ${rank.OS || 0}`,
      `  - Tele Mở: ${lines40.filter(l => l.status === 'Mở').length} | Tele Tắt: ${lines40.filter(l => l.status === 'Tắt').length}`,
      `  - Tele Thiếu nhân sự: ${underLines.length} | Ops ID trùng: ${kpi.duplicateCount || 0}`,
      `2. HEADCOUNT THEO ĐỘI:
${fmtObj(dashData.byTeam)}`,
      `3. HEADCOUNT THEO CA:
${fmtObj(dashData.byShift)}`,
      `4. HEADCOUNT THEO VỊ TRÍ:
${fmtObj(dashData.byPosition)}`,
      `5. HEADCOUNT THEO TASK SP:
${fmtObj(dashData.byTaskSp)}`,
      `6. DANH SÁCH TELE THIẾU NHÂN SỰ:`,
      underLines.length
        ? underLines.map(l => `  - Tele ${l.lineCode} (${l.lineName}): ${l.reportHeadcount}/${l.stdHeadcount} HC`).join('\n')
        : '  - Không có Tele thiếu nhân sự',
      `-------------------------------------------------------`,
      `Developed by Phan Thành Đạt · © 2026 Phan Thành Đạt.`
    ].join('\n');

    latestReportTsv = [
      ['Mã Tele', 'Tên Line', 'Khu vực', 'Trạng thái', 'Định mức', 'Thực tế', 'Tình trạng'].join('\t'),
      ...lines40.map(l => [l.lineCode, l.lineName, l.zone, l.status, l.stdHeadcount, l.reportHeadcount, l.staffStatus].join('\t'))
    ].join('\n');

    const preview = document.getElementById('reportPreview');
    if (preview) preview.textContent = latestReportText;
  }

  async function copyAsText() {
    await navigator.clipboard.writeText(latestReportText);
    window.SPXApp.toast('Đã sao chép báo cáo dạng văn bản.');
  }

  async function copyAsTable() {
    await navigator.clipboard.writeText(latestReportTsv);
    window.SPXApp.toast('Đã sao chép bảng dữ liệu (dán trực tiếp vào Excel / Sheets).');
  }

  /**
   * Xuất báo cáo thành ảnh PNG bằng Canvas thuần (không phụ thuộc thư viện ngoài).
   */
  function exportAsImage() {
    const lines = latestReportText.split('\n');
    const canvas = document.createElement('canvas');
    const lineHeight = 20;
    canvas.width = 920;
    canvas.height = Math.max(420, lines.length * lineHeight + 60);
    const ctx = canvas.getContext('2d');

    ctx.fillStyle = '#060d18';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.strokeStyle = '#22d3ee';
    ctx.lineWidth = 2;
    ctx.strokeRect(10, 10, canvas.width - 20, canvas.height - 20);

    ctx.fillStyle = '#e2f1ff';
    ctx.font = '14px Consolas, monospace';
    lines.forEach((line, idx) => {
      ctx.fillStyle = line.startsWith('===') || /^\d\./.test(line) ? '#67e8f9' : '#e2f1ff';
      ctx.fillText(line, 28, 42 + idx * lineHeight);
    });

    const a = document.createElement('a');
    a.download = `SPX_Daily_Report_${new Date().toISOString().slice(0, 10)}.png`;
    a.href = canvas.toDataURL('image/png');
    a.click();
    window.SPXApp.toast('Đã tải xuống hình ảnh báo cáo PNG.');
  }

  async function submitCloseShift() {
    const special = [...document.querySelectorAll('.cs-spec:checked')].map(c => c.value).join(', ');
    const payload = {
      action: 'closeShift',
      workDate: document.getElementById('csDate').value,
      shift: document.getElementById('csShift').value,
      cotMilestone: document.getElementById('csCot').value,
      specialGoods: special,
      closedBy: document.getElementById('csUser').value.trim(),
      note: document.getElementById('csNote').value.trim()
    };

    try {
      const res = await window.SPXApi.post(payload);
      const box = document.getElementById('csResultBox');
      box.classList.remove('hidden');
      if (res.ok) {
        box.className = 'inline-alert ok';
        box.textContent = `Đã chốt ca ${res.shift} (${res.workDate}) lúc ${res.timestamp} · HC: ${res.summary.totalHeadcount} (FTE ${res.summary.FTE} / BPO ${res.summary.BPO} / OS ${res.summary.OS}) · Người chốt: ${res.closedBy}`;
        window.SPXApp.toast('Chốt ca thành công!');
      } else {
        box.className = 'inline-alert err';
        box.textContent = res.message || res.error || 'Chốt ca thất bại';
        window.SPXApp.toast(box.textContent, true);
      }
    } catch (err) {
      window.SPXApp.toast('Lỗi chốt ca: ' + err.message, true);
    }
  }

  return { buildReport, copyAsText, copyAsTable, exportAsImage, submitCloseShift };
})();
