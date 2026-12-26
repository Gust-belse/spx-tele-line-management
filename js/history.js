/**
 * ============================================================================
 * SPX – TELE LINE MANAGEMENT V2.1 | Module: js/history.js
 * Developed by Phan Thành Đạt | © 2026 Phan Thành Đạt. All rights reserved.
 * ============================================================================
 */

window.SPXHistory = (() => {
  let cachedSnapshots = [];
  const selectedIds = new Set();

  function dockLabel(lineCode) {
    return window.SPXApp.getDockNameByCode(lineCode);
  }

  async function loadSnapshotList() {
    const month = document.getElementById('histMonth').value;
    const date = document.getElementById('histDate').value;
    const shift = document.getElementById('histShift').value;
    try {
      const res = await window.SPXApi.get({ action: 'history', month, date, shift, summaryOnly: 'true' });
      if (!res.ok) throw new Error(res.error || 'Không tải được lịch sử');
      cachedSnapshots = res.snapshots || [];
      selectedIds.clear();
      updateCompareText();

      const tbody = document.getElementById('histSnapBody');
      tbody.innerHTML = cachedSnapshots.length
        ? cachedSnapshots.map(s => `
          <tr>
            <td><input type="checkbox" onchange="SPXHistory.toggleSelect('${s.snapshotId}', this)" /></td>
            <td><code>${s.snapshotId}</code></td><td>${s.savedAt}</td><td>${s.workDate}</td>
            <td>${s.shift}</td><td>${s.source}</td><td>${s.teleCount}</td><td>${s.lineCount}</td>
            <td><button class="btn btn-ghost btn-sm" onclick="SPXHistory.viewDetail('${s.snapshotId}', '${s.month}')">Xem</button></td>
          </tr>`).join('')
        : '<tr><td colspan="9" class="muted-note">Không có Snapshot nào khớp điều kiện.</td></tr>';
    } catch (err) {
      window.SPXApp.toast('Lỗi tải lịch sử: ' + err.message, true);
    }
  }

  function toggleSelect(snapId, cb) {
    if (cb.checked) {
      if (selectedIds.size >= 2) {
        cb.checked = false;
        return window.SPXApp.toast('Chỉ được chọn tối đa 2 Snapshot.', true);
      }
      selectedIds.add(snapId);
    } else {
      selectedIds.delete(snapId);
    }
    updateCompareText();
  }

  function updateCompareText() {
    const el = document.getElementById('compareSelectionText');
    if (el) el.textContent = selectedIds.size === 2 ? `So sánh: ${[...selectedIds].join(' ↔ ')}` : `Đã chọn ${selectedIds.size}/2 Snapshot`;
  }

  async function viewDetail(snapshotId, month) {
    try {
      const res = await window.SPXApi.get({ action: 'history', snapshotId, month });
      if (!res.ok) throw new Error(res.error || 'Lỗi tải chi tiết');
      const teamF = document.getElementById('histTeam').value;
      const dockF = (document.getElementById('histDock').value || '').trim().toLowerCase();

      let rows = res.teleHistory || [];
      if (teamF && teamF !== 'Tất cả') rows = rows.filter(r => r.team === teamF);
      if (dockF) rows = rows.filter(r => dockLabel(r.line).toLowerCase().includes(dockF));

      document.getElementById('histDetailCard').classList.remove('hidden');
      document.getElementById('histDetailTitle').textContent = `Chi tiết Snapshot ${snapshotId} (${rows.length} bản ghi)`;
      document.getElementById('histDetailBody').innerHTML = rows.length
        ? rows.map(r => `
          <tr>
            <td>${r.opsId}</td><td>${r.fullName}</td><td>${r.rank}</td><td>${r.team}</td>
            <td>${dockLabel(r.line)}</td><td>${r.position}</td><td>${r.taskSp}</td><td>${r.status}</td>
          </tr>`).join('')
        : '<tr><td colspan="8" class="muted-note">Không có dữ liệu khớp bộ lọc.</td></tr>';
    } catch (err) {
      window.SPXApp.toast('Lỗi xem chi tiết: ' + err.message, true);
    }
  }

  async function compareSelected() {
    if (selectedIds.size !== 2) return window.SPXApp.toast('Chọn đúng 2 Snapshot để so sánh.', true);
    const [idA, idB] = [...selectedIds];
    const snapA = cachedSnapshots.find(s => s.snapshotId === idA);
    const snapB = cachedSnapshots.find(s => s.snapshotId === idB);

    try {
      const [resA, resB] = await Promise.all([
        window.SPXApi.get({ action: 'history', snapshotId: idA, month: snapA.month }),
        window.SPXApi.get({ action: 'history', snapshotId: idB, month: snapB.month })
      ]);
      const mapA = new Map((resA.teleHistory || []).map(r => [r.opsId, r]));
      const mapB = new Map((resB.teleHistory || []).map(r => [r.opsId, r]));
      const diffs = [];
      let added = 0, removed = 0, moved = 0;

      mapB.forEach((b, opsId) => {
        if (!mapA.has(opsId)) {
          added++;
          diffs.push({ type: 'THÊM MỚI', opsId, name: b.fullName, before: '—', after: `${dockLabel(b.line)} · ${b.position}` });
        } else {
          const a = mapA.get(opsId);
          if (`${a.line}|${a.team}|${a.position}|${a.taskSp}` !== `${b.line}|${b.team}|${b.position}|${b.taskSp}`) {
            moved++;
            diffs.push({
              type: 'ĐIỀU CHUYỂN', opsId, name: b.fullName,
              before: `${dockLabel(a.line)} · ${a.team} · ${a.position}`,
              after: `${dockLabel(b.line)} · ${b.team} · ${b.position}`
            });
          }
        }
      });
      mapA.forEach((a, opsId) => {
        if (!mapB.has(opsId)) {
          removed++;
          diffs.push({ type: 'KẾT THÚC', opsId, name: a.fullName, before: `${dockLabel(a.line)} · ${a.position}`, after: '—' });
        }
      });

      document.getElementById('histCompareCard').classList.remove('hidden');
      document.getElementById('histCompareTitle').textContent = `So sánh: ${idA} ➔ ${idB}`;
      document.getElementById('histCompareSummary').innerHTML = `
        <div class="kpi-card ok"><span>Thêm mới</span><strong>${added}</strong></div>
        <div class="kpi-card warn"><span>Điều chuyển</span><strong>${moved}</strong></div>
        <div class="kpi-card danger"><span>Kết thúc</span><strong>${removed}</strong></div>
      `;
      document.getElementById('histCompareBody').innerHTML = diffs.length
        ? diffs.map(d => `<tr><td><strong>${d.type}</strong></td><td>${d.opsId}</td><td>${d.name}</td><td>${d.before}</td><td>${d.after}</td></tr>`).join('')
        : '<tr><td colspan="5" class="muted-note">Không có thay đổi giữa 2 Snapshot.</td></tr>';
    } catch (err) {
      window.SPXApp.toast('Lỗi so sánh: ' + err.message, true);
    }
  }

  return { loadSnapshotList, toggleSelect, viewDetail, compareSelected };
})();
