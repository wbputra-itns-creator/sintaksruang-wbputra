/* =====================================================================
 * SintaksRuang 1.29 — VGA lengkap seperti depthmapX:
 *   (1) Gabung titik antarlantai ("merge" depthmapX) untuk bangunan bertingkat,
 *   (2) Analisis VGA metrik dan sudut untuk semua sel (VGAMetric, VGAAngular),
 *   (3) Step depth metrik/sudut/visual memakai mesin yang sama (vpSearch di worker.js).
 * Cara depthmapX: semua lantai digambar BERDAMPINGAN dalam satu gambar, setiap lantai
 * diisi, lalu sel tangga/lift di lantai bawah "digabung" dengan sel tangga di lantai atas.
 * Dua sel yang digabung dianggap satu tempat: pindah di antara keduanya = 0 langkah, 0 m, 0°.
 * Validator independen: Val.vgaPath dan Val.vgaMeasures(…, merge) di validate.js.
 * ===================================================================== */
var VM = { pick: null };

/* ---------- gabung lantai ---------- */
function vmCellIdx(wx, wy) {
  const V = S.vga; if (!V || !V.filled) return -1;
  const c = cellAt(wx, wy);
  return c >= 0 && V.filled[c] ? c : -1;
}
function vmCenter(c) { const G = S.vga.grid; return [G.x0 + ((c % G.w) + 0.5) * G.s, G.y0 + (((c / G.w) | 0) + 0.5) * G.s]; }
/* pasangan gabung sebagai larik per sel terisi (indeks VGA) → indeks pasangan, atau null */
function vgaMergeArray(V) {
  const P = S.vgaMerges || [];
  V.mergeInfo = { used: 0, skip: 0 };
  if (!P.length) return null;
  vgaIndex();
  const m = new Int32Array(V.n).fill(-1);
  for (const q of P) {
    const ca = cellAt(q.x1, q.y1), cb = cellAt(q.x2, q.y2);
    const a = ca >= 0 ? V.cellIdx[ca] : -1, b = cb >= 0 ? V.cellIdx[cb] : -1;
    if (a < 0 || b < 0 || a === b || m[a] >= 0 || m[b] >= 0) { V.mergeInfo.skip++; continue; }
    m[a] = b; m[b] = a; V.mergeInfo.used++;
  }
  return V.mergeInfo.used ? m : null;
}
function vmClick(wx, wy) {
  const V = S.vga;
  if (!V || countFilled() < 2) { toast('Isi ruang setiap lantai dulu (alat "Isi ruang"), lalu hubungkan tangga/lift antarlantai.', 'warn', 7000); return; }
  const c = vmCellIdx(wx, wy);
  if (c < 0) { toast('Klik sel yang sudah terisi (titik tangga atau lift di salah satu lantai).', 'warn'); return; }
  const [x, y] = vmCenter(c);
  // klik ujung pasangan yang sudah ada = hapus pasangan itu
  const ex = (S.vgaMerges || []).findIndex(q => cellAt(q.x1, q.y1) === c || cellAt(q.x2, q.y2) === c);
  if (VM.pick == null && ex >= 0) { S.vgaMerges.splice(ex, 1); VM.pick = null; vmChanged('Pasangan gabung dihapus.'); return; }
  if (VM.pick == null) { VM.pick = [x, y, c]; status('Titik pertama dipilih. Klik sel tangga/lift di lantai lain.'); requestDraw(); return; }
  if (VM.pick[2] === c) { VM.pick = null; status('Pilihan dibatalkan.'); requestDraw(); return; }
  if (ex >= 0) { toast('Sel ini sudah digabung dengan sel lain. Satu sel hanya boleh punya satu pasangan (aturan depthmapX).', 'warn', 6000); return; }
  (S.vgaMerges = S.vgaMerges || []).push({ x1: VM.pick[0], y1: VM.pick[1], x2: x, y2: y });
  VM.pick = null;
  vmChanged('Dua sel digabung: berpindah di antara keduanya dianggap 0 langkah (seperti tangga/lift). Jalankan VGA lagi.');
}
function vmChanged(msg) {
  if (S.vga) S.vga.mergeStale = true;
  vmSyncUI(); requestDraw();
  if (msg) toast(msg, 'ok', 6000);
}
function vmClear() {
  if (!S.vgaMerges || !S.vgaMerges.length) { toast('Belum ada pasangan gabung.'); return; }
  S.vgaMerges = []; VM.pick = null; vmChanged('Semua pasangan gabung dihapus.');
}
function vmSyncUI() {
  const el = $('#vmInfo'); if (!el) return;
  const k = (S.vgaMerges || []).length;
  el.textContent = k ? tr(`${k} pasangan gabung`) : '';
}
function vmDraw(g, T, exporting) {
  const P = S.vgaMerges || [];
  if ((!P.length && !VM.pick) || (S.active !== 'vga' && S.active !== 'plan')) return;
  g.save();
  g.lineWidth = 2; g.strokeStyle = '#7c3aed'; g.fillStyle = '#7c3aed';
  for (const q of P) {
    const ax = T.X(q.x1), ay = T.Y(q.y1), bx = T.X(q.x2), by = T.Y(q.y2);
    g.setLineDash([6, 4]); g.beginPath(); g.moveTo(ax, ay); g.lineTo(bx, by); g.stroke(); g.setLineDash([]);
    for (const [x, y] of [[ax, ay], [bx, by]]) { g.beginPath(); g.arc(x, y, 4, 0, Math.PI * 2); g.fill(); }
  }
  if (VM.pick && !exporting) { g.beginPath(); g.arc(T.X(VM.pick[0]), T.Y(VM.pick[1]), 7, 0, Math.PI * 2); g.stroke(); }
  g.restore();
}

/* ---------- sel dekat dinding (tempat jalur metrik/sudut boleh berbelok) ---------- */
function vgaCorner(V) {
  if (V.cornerV === V.version && V.corner) return V.corner;
  vgaIndex();
  const G = V.grid, n = V.n, corner = new Uint8Array(n);
  for (let f = 0; f < n; f++) {
    const c = V.cellGrid[f], i = c % G.w, j = (c / G.w) | 0;
    let b = V.blocked[c];
    for (let dj = -1; dj <= 1 && !b; dj++) for (let di = -1; di <= 1 && !b; di++) {
      const ni = i + di, nj = j + dj; if (ni >= 0 && nj >= 0 && ni < G.w && nj < G.h && V.blocked[nj * G.w + ni]) b = 1;
    }
    corner[f] = b;
  }
  V.corner = corner; V.cornerV = V.version;
  return corner;
}
/* teks radius seperti depthmapX: > 100 → tanpa desimal; selain itu 2 desimal (4 bila lebar wilayah < 1) */
function vpRadiusText(r) {
  if (!(r > 0)) return '';
  const b = planBBox(), w = b ? b.x1 - b.x0 : 10;
  return ' R' + (r > 100 ? r.toFixed(0) : w < 1 ? r.toFixed(4) : r.toFixed(2));
}
function vpRadius(id) {
  const v = String(($(id) || {}).value || 'n').trim().toLowerCase().replace(',', '.');
  if (!v || v === 'n') return -1;
  const x = parseFloat(v); return isFinite(x) && x > 0 ? x : -1;
}
/* biaya per sel sumber (ms) diukur pada ≤ 6 sel di utas utama */
function vpCostSample(kind) {
  const V = S.vga; if (!V || !V.matrix || V.matrixVersion !== V.version) return null;
  const key = [V.version, kind, (S.vgaMerges || []).length].join('|');
  if (VM.cost && VM.cost.key === key) return VM.cost.ms;
  const c = vpCtx({ n: V.n, w: V.grid.w, W: V.W, cellGrid: V.cellGrid, matrix: V.matrix, corner: vgaCorner(V), merge: vgaMergeArray(V), s: V.grid.s, kind, radius: -1 });
  const k = Math.min(6, V.n), t0 = performance.now(); let done = 0;
  for (let i = 0; i < k; i++) { const f = Math.floor((i + 0.5) * V.n / k); vpSearch(c, [f], () => {}); done++; if (performance.now() - t0 > 500) break; }
  VM.cost = { key, ms: (performance.now() - t0) / done };
  return VM.cost.ms;
}
function vpSeconds(n, kind) {
  const ms = vpCostSample(kind);
  // tanpa matriks: perkiraan kasar dari uji 1.29.0 (galeri 3.896 sel ≈ 9 ms/sel metrik, 6 ms/sel sudut)
  return n * (ms != null ? ms : (kind === 'metric' ? 9 : 6) * Math.pow(n / 3896, 1.5)) / 1000 / workersEff();
}

/* ---------- analisis VGA metrik / sudut (dipanggil runVGA) ---------- */
async function runVgaPath(V, kind, radius, label) {
  const N = V.n, G = V.grid;
  const keys = kind === 'metric' ? ['mspa', 'mspl', 'msld', 'mnc', 'mpd'] : ['amd', 'atd', 'anc'];
  const R = {}; keys.forEach(k => R[k] = new Float64Array(N));
  setProgress(0, label);
  await Pool.run('vpath', { matrix: V.matrix, n: N, W: V.W, w: G.w, cellGrid: V.cellGrid, corner: vgaCorner(V), merge: vgaMergeArray(V), s: G.s, kind, radius }, N, {
    maxWorkers: matrixWorkers(V),
    onResult: (a, b, res) => keys.forEach(k => R[k].set(res[k], a)),
    onProgress: p => setProgress(p, label)
  });
  const rt = vpRadiusText(radius);
  if (kind === 'metric') {
    setAttr(V, 'Metric Mean Shortest-Path Angle' + rt, R.mspa);
    setAttr(V, 'Metric Mean Shortest-Path Distance' + rt, R.mspl);
    setAttr(V, 'Metric Mean Straight-Line Distance' + rt, R.msld);
    setAttr(V, 'Metric Node Count' + rt, R.mnc);
    setAttr(V, 'Metric Mean Penn Distance' + rt, R.mpd);
    return 'Metric Mean Shortest-Path Distance' + rt;
  }
  setAttr(V, 'Angular Mean Depth' + rt, R.amd);
  setAttr(V, 'Angular Total Depth' + rt, R.atd);
  setAttr(V, 'Angular Node Count' + rt, R.anc);
  return 'Angular Mean Depth' + rt;
}

/* ---------- step depth (dari sel terpilih) dengan mesin yang sama ---------- */
function vpStepDepth(V, kind, roots) {
  const G = V.grid, n = V.n, s = G.s;
  const c = vpCtx({ n, w: G.w, W: V.W, cellGrid: V.cellGrid, matrix: V.matrix, corner: vgaCorner(V), merge: vgaMergeArray(V), s, kind, radius: -1 });
  const len = new Float64Array(n).fill(NaN), ang = new Float64Array(n).fill(NaN), sl = roots.length === 1 ? new Float64Array(n).fill(NaN) : null;
  const r0 = roots[0];
  vpSearch(c, roots, (u, here) => {
    if (kind === 'metric') {
      len[u] = Math.fround(s * here);
      if (sl) { const dx = c.gi[u] - c.gi[r0], dy = c.gj[u] - c.gj[r0]; sl[u] = Math.fround(s * Math.sqrt(dx * dx + dy * dy)); }
    }
    ang[u] = c.cum[u];
  });
  return { len, ang, sl };
}
/* visual step depth dengan pasangan gabung (VGAVisualGlobalDepth depthmapX) */
function vpVisualStep(V, roots) {
  const n = V.n, W = V.W, M = V.matrix, merge = vgaMergeArray(V);
  const dep = new Float64Array(n).fill(NaN), st = new Uint8Array(n);   // 0 belum, 1 terlihat, 2 selesai
  let level = roots.slice(); roots.forEach(f => st[f] = 1);
  let d = 0;
  while (level.length) {
    const next = [];
    const unseen = (u) => {
      const b = u * W;
      for (let w = 0; w < W; w++) {
        let bits = M[b + w];
        while (bits) { const t = bits & -bits; const v = (w << 5) + 31 - Math.clz32(t); bits ^= t; if (st[v] === 0) { st[v] = 1; next.push(v); } }
      }
    };
    for (let q = level.length - 1; q >= 0; q--) {
      const u = level[q];
      if (st[u] === 2) continue;
      dep[u] = d; unseen(u); st[u] = 2;
      const p = merge ? merge[u] : -1;
      if (p >= 0 && st[p] !== 2) { dep[p] = d; unseen(p); st[p] = 2; }
    }
    level = next; d++;
  }
  return dep;
}

/* ---------- penjelasan untuk laporan ---------- */
function vpReportMethods(V) {
  const names = V && V.attrNames ? V.attrNames : [];
  const hasM = names.some(k => /^Metric Mean Shortest-Path Distance/.test(k)), hasA = names.some(k => /^Angular Mean Depth/.test(k));
  const mg = (S.vgaMerges || []).length;
  let h = '';
  if (hasM || hasA) h += `<p>${RL(
    'Analisis VGA metrik dan sudut mengikuti VGAMetric dan VGAAngular depthmapX: dari setiap sel dijalankan algoritma Dijkstra pada graf visibilitas. Jalur hanya boleh berbelok di titik asal atau di sel yang berada di/di sebelah sel terhalang dinding (aturan depthmapX: jalur terpendek berbelok di sudut dinding). Pada analisis metrik, bobot hubungan = jarak lurus antarpusat sel, dan sudut belok dijumlahkan sepanjang jalur terpendek (90° = 1). Pada analisis sudut, bobot hubungan = sudut belok. Nilai seri dipecah menurut urutan piksel (kolom, lalu baris), dan jarak disimpan dalam bilangan pecahan 32-bit, sama seperti depthmapX.',
    'Metric and angular VGA follow depthmapX VGAMetric and VGAAngular: Dijkstra\'s algorithm runs on the visibility graph from every cell. A path may turn only at the origin or at cells on or next to a wall-blocked cell (the depthmapX rule that shortest paths turn at wall corners). In metric analysis the link weight is the straight distance between cell centres, and turning angles are summed along the shortest path (90° = 1). In angular analysis the link weight is the turning angle. Ties are broken by pixel order (column, then row), and distances are stored as 32-bit floats, as in depthmapX.')}</p>`;
  if (mg) h += `<p>${RL(
    `Bangunan bertingkat: ${mg} pasangan sel tangga/lift digabung (alat "merge" depthmapX). Semua lantai digambar berdampingan; dua sel yang digabung dianggap satu tempat (berpindah = 0 langkah, 0 m, 0°). Hanya ukuran global, metrik, sudut, dan step depth yang terpengaruh; ukuran lokal, isovist, dan Through Vision tidak.`,
    `Multi-storey building: ${mg} pairs of stair/lift cells were merged (the depthmapX "merge" tool). All floors are drawn side by side; two merged cells count as one place (moving between them = 0 steps, 0 m, 0°). Only global, metric, angular and step-depth measures are affected; local measures, isovists and Through Vision are not.`)}</p>`;
  return h;
}

/* tombol */
(function vmInit() {
  const b = $('#btnVMergeClear'); if (b) b.onclick = vmClear;
  vmSyncUI();
})();
