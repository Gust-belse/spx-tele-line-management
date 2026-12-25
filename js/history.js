/**
 * ============================================================================
 * SPX – TELE LINE MANAGEMENT V2.0 | Module: js/history.js
 * Developed by Phan Thành Đạt | © 2026 Phan Thành Đạt. All rights reserved.
 * Truy xuất lịch sử theo tháng/ngày/ca/đội/Tele (Read-only) & so sánh 2 Snapshot.
 * ============================================================================
 */

window.SPXHistory = (() => {
  let cachedSnapshots = [];
  const selectedIds = new Set();

  async function loadSnapshotList() {
    const month = document.getElementById('histMonth').value;
    const date = document.getElementById('histDate').value;
    const shift = document.getElementById('histShift').value;

    try {
      const res = await window.SPXApi.get({
        action: 'history', month, date, shift, summaryOnly: 'true'
      });
      if (!res.ok) throw new Error(res.error || 'Không tải được danh sách lịch sử');
      cachedSnapshots = res.snapshots || [];
      selectedIds.clear();
      updateCompareText();

      const tbody = document.getElementById('histSnapBody');
      if (!cachedSnapshots.length) {
        tbody.innerHTML = '<tr><td colspan="9" class="muted-note">Không có Snapshot nào khớp bộ lọc.</td></tr>';
        return;
      }

      tbody.innerHTML = cachedSnapshots.map(s => `
        <tr>
          <td><input type="checkbox" onchange="SPXHistory.toggleSelect('${s.snapshotId}', this)" /></td>
          <td><code>${s.snapshotId}</code></td>
          <td>${s.savedAt}</td>
          <td>${s.workDate}</td>
          <td>${s.shift}</td>
          <td>${s.source}</td>
          <td>${s.teleCount}</td>
          <td>${s.lineCount}</td>
          <td><button class="btn btn-ghost btn-sm" onclick="SPXHistory.viewDetail('${s.snapshotId}', '${s.month}')">Xem</button></td>
        </tr>
      `).join('');
    } catch (err) {
      window.SPXApp.toast('Lỗi tải lịch sử: ' + err.message, true);
    }
  }

  function toggleSelect(snapId, checkbox) {
    if (checkbox.checked) {
      if (selectedIds.size >= 2) {
        checkbox.checked = false;
        window.SPXApp.toast('Chỉ được chọn tối đa 2 Snapshot để so sánh.', true);
        return;
      }
      selectedIds.add(snapId);
    } else {
      selectedIds.delete(snapId);
    }
    updateCompareText();
  }

  function updateCompareText() {
    const el = document.getElementById('compareSelectionText');
    if (el) {
      el.textContent = selectedIds.size === 2
        ? `Sẵn sàng so sánh: ${[...selectedIds].join(' ↔ ')}`
        : `Đã chọn ${selectedIds.size}/2 Snapshot để so sánh`;
    }
  }

  async function viewDetail(snapshotId, month) {
    try {
      const res = await window.SPXApi.get({ action: 'history', snapshotId, month });
      if (!res.ok) throw new Error(res.error || 'Không tải được chi tiết');

      const teamF = document.getElementById('histTeam').value;
      const teleF = document.getElementById('histTele').value.trim();

      let rows = res.teleHistory || [];
      if (teamF && teamF !== 'Tất cả') rows = rows.filter(r => r.team === teamF);
      if (teleF) rows = rows.filter(r => String(r.line) === teleF.padStart(2, '0'));

      document.getElementById('histDetailCard').classList.remove('hidden');
      document.getElementById('histDetailTitle').textContent = `Chi tiết Snapshot ${snapshotId} (${rows.length} bản ghi)`;
      document.getElementById('histDetailBody').innerHTML = rows.length
        ? rows.map(r => `
          <tr>
            <td>${r.opsId}</td><td>${r.fullName}</td><td>${r.rank}</td><td>${r.team}</td>
            <td>T${r.line}</td><td>${r.position}</td><td>${r.taskSp}</td><td>${r.status}</td>
          </tr>`).join('')
        : '<tr><td colspan="8" class="muted-note">Không có dữ liệu khớp bộ lọc Đội/Tele.</td></tr>';
    } catch (err) {
      window.SPXApp.toast('Lỗi xem chi tiết: ' + err.message, true);
    }
  }

  /**
   * So sánh 2 Snapshot (A vs B) để nhận diện nhân sự Thêm mới / Điều chuyển / Kết thúc.
   */
  async function compareSelected() {
    if (selectedIds.size !== 2) {
      return window.SPXApp.toast('Vui lòng tích chọn đúng 2 Snapshot trước khi so sánh.', true);
    }
    const [idA, idB] = [...selectedIds];
    const snapA = cachedSnapshots.find(s => s.snapshotId === idA);
    const snapB = cachedSnapshots.find(s => s.snapshotId === idB);

    try {
      const [resA, resB] = await Promise.all([
        window.SPXApi.get({ action: 'history', snapshotId: idA, month: snapA.month }),
        window.SPXApi.get({ action: 'history', snapshotId: idB, month: snapB.month })
      ]);

      const mapA = new Map();
      (resA.teleHistory || []).forEach(r => mapA.set(r.opsId, r));
      const mapB = new Map();
      (resB.teleHistory || []).forEach(r => mapB.set(r.opsId, r));

      const diffs = [];
      let added = 0, removed = 0, moved = 0;

      mapB.forEach((b, opsId) => {
        if (!mapA.has(opsId)) {
          added++;
          diffs.push({ type: 'THÊM MỚI', opsId, name: b.fullName, before: '—', after: `T${b.line} · ${b.position} · ${b.taskSp || '-'}` });
        } else {
          const a = mapA.get(opsId);
          const sigA = `${a.line}|${a.team}|${a.position}|${a.taskSp}|${a.status}`;
          const sigB = `${b.line}|${b.team}|${b.position}|${b.taskSp}|${b.status}`;
          if (sigA !== sigB) {
            moved++;
            diffs.push({
              type: 'ĐIỀU CHUYỂN / CẬP NHẬT', opsId, name: b.fullName,
              before: `T${a.line} · ${a.team} · ${a.position} · ${a.taskSp || '-'}`,
              after: `T${b.line} · ${b.team} · ${b.position} · ${b.taskSp || '-'}`
            });
          }
        }
      });

      mapA.forEach((a, opsId) => {
        if (!mapB.has(opsId)) {
          removed++;
          diffs.push({ type: 'KẾT THÚC / RỜI CA', opsId, name: a.fullName, before: `T${a.line} · ${a.position}`, after: '—' });
        }
      });

      document.getElementById('histCompareCard').classList.remove('hidden');
      document.getElementById('histCompareTitle').textContent = `So sánh: ${idA} ➔ ${idB}`;
      document.getElementById('histCompareSummary').innerHTML = `
        <div class="kpi-card ok"><span>Nhân sự thêm mới</span><strong>${added}</strong></div>
        <div class="kpi-card warn"><span>Điều chuyển / Đổi vị trí</span><strong>${moved}</strong></div>
        <div class="kpi-card danger"><span>Kết thúc bố trí</span><strong>${removed}</strong></div>
      `;
      document.getElementById('histCompareBody').innerHTML = diffs.length
        ? diffs.map(d => `
          <tr>
            <td><strong>${d.type}</strong></td><td>${d.opsId}</td><td>${d.name}</td>
            <td>${d.before}</td><td>${d.after}</td>
          </tr>`).join('')
        : '<tr><td colspan="5" class="muted-note">Không có thay đổi nhân sự giữa 2 Snapshot.</td></tr>';
    } catch (err) {
      window.SPXApp.toast('Lỗi so sánh Snapshot: ' + err.message, true);
    }
  }

  return { loadSnapshotList, toggleSelect, viewDetail, compareSelected };
})();
