/* =====================================================================
 * J-GRAPH — KEDALAMAN RUANG (Hillier & Hanson, 1984) DARI HASIL VGA
 * Alur:
 *   1. Ruang dikenali otomatis dari isian grid VGA (Geo.detectRooms di geom.js): bukaan yang lebih
 *      sempit dari "lebar pintu maks." menjadi batas ruang. Hasil bisa dikoreksi: gabungkan dua ruang.
 *   2. Pengguna memilih RUANG NOMOR 1 (awal kedalaman) dengan klik di peta.
 *   3. Geo.jgraph menghitung kedalaman, MD, RA, RRA, integrasi [HH], control, dan tipe ruang a/b/c/d.
 *   4. J-graph digambar (Geo.jgraphLayout: ruang 1 di bawah, kedalaman naik ke atas) dan nilai ruang
 *      ditempel ke setiap sel VGA sebagai atribut "J-graph …", sehingga peta bisa diwarnai kedalaman.
 * Koreksi pengguna (ruang 1, gabungan) disimpan sebagai titik koordinat, jadi tetap berlaku bila ruang
 * dikenali ulang dan ikut tersimpan di proyek.
 * ===================================================================== */
var JG = { convex: false, V: null, key: '', ver: -1, root: -1, doorW: 1.2, R0: null, R: null, G: null, L: null, rootPt: null, merges: [], splits: [], names: [], pick: null, mergeA: null, show: true, colorBy: 'depth' };
var JG_ATTRS = ['J-graph Room', 'J-graph Depth', 'J-graph Connectivity', 'J-graph Integration [HH]', 'J-graph Control'];

function jgFillKey(V) {
  let h = 0x811c9dc5; const f = V.filled;
  for (let c = 0; c < f.length; c++) if (f[c]) h = Math.imul(h ^ c, 16777619);
  return [V.grid.s, V.grid.w, V.grid.h, V.grid.x0, V.grid.y0, h >>> 0].join('|');
}
function jgU2() { return S.units === 'meter' ? ' m²' : S.units ? ' ' + S.units + '²' : ''; }
function jgF(v, F) { return v === Infinity ? '∞' : (F || fmt)(v); }
function jgVgaDone() { const V = S.vga; return !!(V && V.attrNames && V.attrNames.some(n => /^Visual|^Isovist/.test(n))); }
function jgName(i) { const r = JG.R && JG.R.rooms[i]; return (r && r.name) || String(i + 1); }
/* beri nama ruang i (kosong = kembali ke nomor) */
function jgSetName(i, nm) {
  const r = JG.R.rooms[i]; nm = String(nm || '').trim().slice(0, 24);
  JG.names = JG.names.filter(([p]) => jgRoomAt(p[0], p[1]) !== i);
  if (nm) { JG.names.push([[r.lx, r.ly], nm]); r.name = nm; } else delete r.name;
  requestDraw(); jgRender();
}
/* hasil J-graph masih cocok dengan grid & isian VGA sekarang? */
function jgValid() {
  if (!JG) return false;   // modul ini dimuat terakhir; fungsi bisa terpanggil sebelum JG diisi
  const V = S.vga; if (!JG.R || !V || JG.V !== V) return false;
  if (JG.ver !== V.version) { if (jgFillKey(V) !== JG.key) return false; JG.ver = V.version; }
  return true;
}
function jgRoomAt(wx, wy, R) {
  R = R || JG.R; const G = JG.V && JG.V.grid; if (!R || !G) return -1;
  const i = Math.floor((wx - G.x0) / G.s), j = Math.floor((wy - G.y0) / G.s);
  if (i < 0 || j < 0 || i >= G.w || j >= G.h) return -1;
  return R.label[j * G.w + i];
}

/* 1. kenali ruang */
function jgRun(quiet) {
  if (S.busy && !quiet) { toast('Masih ada proses berjalan.', 'warn'); return false; }
  if (!jgVgaDone()) { if (!quiet) toast('Jalankan VGA dulu (panel 2). J-graph memakai isian grid VGA.', 'warn', 7000); return false; }
  const dw = quiet ? JG.doorW : readNum('jgDoor', { label: 'Lebar pintu maks.', min: 0, minExclusive: true, example: '1,2' });
  if (dw === null) return false;
  const V = S.vga;
  const t0 = performance.now();
  const walls = Geo.mergeCollinear(segsByRole('wall'), V.grid.s * 1e-6);
  if (JG.V && JG.V !== V) { JG.rootPt = null; JG.merges = []; JG.splits = []; JG.names = []; }   // grid baru: koreksi lama tidak berlaku
  JG.doorW = dw; JG.V = V; JG.key = jgFillKey(V); JG.ver = V.version; JG.pick = null; JG.mergeA = null;
  JG.walls = walls;
  JG.R0 = jgDetect(V, walls, dw);
  jgCompute();
  if (!quiet) {
    S.active = 'vga'; JG.show = true;
    if (JG.G) setAttrDisplay(JG.root >= 0 ? 'J-graph Depth' : 'J-graph Room');
    logRun('jgraph', { k: JG.R.k, edges: JG.R.edges.length, doorW: dw, root: JG.root >= 0, merges: JG.merges.length, ms: Math.round(performance.now() - t0) });
    toast(JG.root >= 0
      ? tr(`${fmtInt(JG.R.k)} ruang dikenali (lebar pintu maks. ${fmt(dw)}${anUnit()}). Ruang nomor 1 tetap seperti pilihan sebelumnya.`)
      : tr(`${fmtInt(JG.R.k)} ruang dikenali (lebar pintu maks. ${fmt(dw)}${anUnit()}). Periksa nomor ruang di peta, lalu klik "Pilih ruang 1" dan klik ruang awal kedalaman.`), 'ok', 9000);
  }
  refreshAll();
  return true;
}
/* gabungan + ruang 1 + penomoran ulang + ukuran */
function jgCompute() {
  const R0 = JG.R0; if (!R0) return;
  const par = Array.from({ length: R0.k }, (_, i) => i);
  const find = (x) => { while (par[x] !== x) { par[x] = par[par[x]]; x = par[x]; } return x; };
  const keep = [];
  for (const [p, q] of JG.merges) {
    const a = jgRoomAt(p[0], p[1], R0), b = jgRoomAt(q[0], q[1], R0);
    if (a < 0 || b < 0) continue;
    keep.push([p, q]);
    const ra = find(a), rb = find(b); if (ra !== rb) par[Math.max(ra, rb)] = Math.min(ra, rb);
  }
  JG.merges = keep;
  const grp = new Int32Array(R0.k), rep = new Map(); let k = 0;
  for (let i = 0; i < R0.k; i++) { const r = find(i); if (!rep.has(r)) rep.set(r, k++); grp[i] = rep.get(r); }
  const rooms = Array.from({ length: k }, () => ({ cells: 0, area: 0, sx: 0, sy: 0, lx: 0, ly: 0, big: -1, parts: 0 }));
  R0.rooms.forEach((r, i) => {
    const g = rooms[grp[i]]; g.cells += r.cells; g.area += r.area; g.sx += r.cx * r.cells; g.sy += r.cy * r.cells; g.parts++;
    if (r.cells > g.big) { g.big = r.cells; g.lx = r.lx; g.ly = r.ly; }
  });
  const em = new Map();
  for (const e of R0.edges) {
    const a = grp[e.a], b = grp[e.b]; if (a === b) continue;
    const key = Math.min(a, b) * k + Math.max(a, b);
    const o = em.get(key); if (o) { o.links += e.links; o.width += e.width; } else em.set(key, { a: Math.min(a, b), b: Math.max(a, b), links: e.links, width: e.width });
  }
  let edges = Array.from(em.values());
  let root = -1;
  if (JG.rootPt) { const r = jgRoomAt(JG.rootPt[0], JG.rootPt[1], R0); if (r >= 0) root = grp[r]; else JG.rootPt = null; }
  // penomoran: ruang 1 = ruang pilihan; berikutnya urut kedalaman, lalu posisi (atas→bawah, kiri→kanan)
  let perm = Array.from({ length: k }, (_, i) => i);
  if (root >= 0) {
    const d0 = Geo.jgraph(k, edges, root).depth;
    const order = perm.slice().sort((a, b) => (d0[a] < 0 ? 1e9 : d0[a]) - (d0[b] < 0 ? 1e9 : d0[b]) || a - b);
    order.forEach((old, i) => { perm[old] = i; });
  }
  const inv = new Int32Array(k); perm.forEach((nw, old) => { inv[nw] = old; });
  const roomsN = Array.from({ length: k }, (_, i) => { const g = rooms[inv[i]]; return { id: i, cells: g.cells, area: g.area, cx: g.sx / g.cells, cy: g.sy / g.cells, lx: g.lx, ly: g.ly, parts: g.parts }; });
  edges = edges.map(e => { const a = perm[e.a], b = perm[e.b]; return { a: Math.min(a, b), b: Math.max(a, b), links: e.links, width: e.width }; }).sort((p, q) => p.a - q.a || p.b - q.b);
  const lab = new Int32Array(R0.label.length).fill(-1);
  for (let c = 0; c < lab.length; c++) { const l = R0.label[c]; if (l >= 0) lab[c] = perm[grp[l]]; }
  // nama ruang disimpan sebagai titik + teks, jadi tetap menempel walau ruang dinomori ulang
  for (const [p, nm] of JG.names) { const r = jgRoomAt(p[0], p[1], { label: lab }); if (r >= 0 && !roomsN[r].name) roomsN[r].name = nm; }
  JG.R = { label: lab, rooms: roomsN, edges, k };
  if (R0.convex) {   // kecembungan ruang akhir (setelah gabungan manual), untuk tabel laporan & validator
    const per = Array.from({ length: k }, () => []);
    for (let c = 0; c < lab.length; c++) if (lab[c] >= 0) per[lab[c]].push(c);
    roomsN.forEach((r, i) => { r.conv = Geo.cellsConvexity(JG.V.grid, per[i]); });
  }
  JG.root = root >= 0 ? 0 : -1;
  JG.G = Geo.jgraph(k, edges, JG.root >= 0 ? 0 : null);
  JG.L = JG.root >= 0 ? Geo.jgraphLayout(k, edges, JG.G.depth) : null;
  jgApplyAttrs();
}
function jgRemoveAttrs(V) {
  if (!V) return;
  for (const n of JG_ATTRS) { V.attrs.delete(n); if (V.statCache) V.statCache.delete(n); if (V.orderCache) V.orderCache.delete(n); }
  V.attrNames = V.attrNames.filter(n => !JG_ATTRS.includes(n)); V.imgKey = null;
  if (JG_ATTRS.includes(S.disp.vga.attr)) S.disp.vga.attr = V.attrNames.find(n => /Visual Integration/.test(n)) || V.attrNames[0] || null;
}
/* nilai ruang → setiap sel VGA (atribut "J-graph …") */
function jgApplyAttrs() {
  const V = S.vga; if (!jgValid() || !jgVgaDone()) return;
  vgaIndex();
  const n = V.n, R = JG.R, G = JG.G;
  const room = new Float64Array(n), dep = new Float64Array(n), con = new Float64Array(n), integ = new Float64Array(n), ctrl = new Float64Array(n);
  for (let f = 0; f < n; f++) {
    const r = R.label[V.cellGrid[f]];
    if (r < 0) { room[f] = dep[f] = con[f] = integ[f] = ctrl[f] = NaN; continue; }
    room[f] = r + 1; dep[f] = G.depth && G.depth[r] >= 0 ? G.depth[r] : NaN;
    con[f] = G.conn[r]; integ[f] = isFinite(G.integ[r]) ? G.integ[r] : NaN; ctrl[f] = G.ctrl[r];
  }
  jgRemoveAttrs(V);
  setAttr(V, 'J-graph Room', room);
  if (G.depth) setAttr(V, 'J-graph Depth', dep);
  setAttr(V, 'J-graph Connectivity', con); setAttr(V, 'J-graph Integration [HH]', integ); setAttr(V, 'J-graph Control', ctrl);
}
/* dipanggil setelah VGA dijalankan ulang (atribut VGA dibuat ulang) */
function jgAfterVGA() {
  if (!JG) return;
  if (JG.R0 && JG.V === S.vga && S.vga && jgFillKey(S.vga) === JG.key) { JG.ver = S.vga.version; jgApplyAttrs(); }
  jgUI();
}
function jgClear(quiet) {
  if (!JG) return;
  if (S.vga) jgRemoveAttrs(S.vga);
  Object.assign(JG, { V: null, key: '', ver: -1, root: -1, R0: null, R: null, G: null, L: null, rootPt: null, merges: [], splits: [], names: [], pick: null, mergeA: null });
  if (!quiet) refreshAll();
}

/* 2. pilih ruang 1 / gabungkan ruang (klik di peta) */
function jgStartPick(kind) {
  if (!jgValid()) { if (!jgRun()) return; }
  JG.pick = kind; JG.mergeA = null;
  if (S.tool !== 'select') setTool('select');
  S.active = 'vga'; JG.show = true;
  $('#hint').textContent = tr(kind === 'root' ? 'Klik ruang yang menjadi RUANG NOMOR 1 (awal kedalaman), mis. ruang masuk. Esc = batal.' : kind === 'split' ? 'Klik titik pertama garis pemisah (di dinding), lalu titik kedua di dinding seberang. Esc = batal.' : 'Klik ruang pertama yang akan digabung, lalu ruang kedua. Esc = batal.');
  status(kind === 'root' ? 'Klik ruang nomor 1 di peta.' : kind === 'split' ? 'Klik dua titik garis pemisah ruang.' : 'Klik dua ruang yang akan digabung.');
  refreshAll();
}
function jgCancelPick() { if (!JG || !JG.pick) return false; JG.pick = null; JG.mergeA = null; setTool(S.tool); status('Pemilihan ruang dibatalkan.'); refreshAll(); return true; }
function jgPickAt(wx, wy) {
  if (!JG.pick) return false;
  if (!jgValid()) { JG.pick = null; refreshAll(); return false; }
  if (JG.pick === 'split') {
    JG.mergeA = [wx, wy]; JG.pick = 'split2'; $('#hint').textContent = tr('Klik titik kedua garis pemisah, di dinding seberang. Esc = batal.');
    refreshAll(); return true;
  }
  if (JG.pick === 'split2') {
    const k0 = JG.R.k; JG.splits.push([JG.mergeA, [wx, wy]]); JG.pick = null; JG.mergeA = null; setTool(S.tool); jgRedetect();
    if (JG.R.k > k0) toast(tr(`Ruang dipisah. Sekarang ada ${JG.R.k} ruang. Kedua sisi garis tetap dianggap berhubungan.`), 'ok', 7000);
    else { JG.splits.pop(); jgRedetect(); toast('Garis itu tidak memisahkan ruang. Tarik dari dinding ke dinding seberangnya, melintasi seluruh lebar ruang.', 'warn', 8000); }
    refreshAll(); return true;
  }
  const r = jgRoomAt(wx, wy);
  if (r < 0) { toast('Klik di dalam ruang yang terisi grid.', 'warn'); return true; }
  if (JG.pick === 'root') {
    JG.rootPt = [wx, wy]; JG.pick = null; setTool(S.tool);
    jgCompute(); setAttrDisplay('J-graph Depth');
    const G = JG.G;
    toast(tr(`Ruang nomor 1 dipilih. Kedalaman maks. ${G.maxDepth}, rata-rata kedalaman dari ruang 1 = ${fmt(G.md[0])}.`) + (G.unreach ? ' ' + tr(`${G.unreach} ruang tidak terjangkau dari ruang 1.`) : '') + ' ' + tr('Klik "Lihat J-graph" untuk grafiknya.'), 'ok', 9000);
    logRun('jgraph', { k: JG.R.k, edges: JG.R.edges.length, doorW: JG.doorW, root: true, merges: JG.merges.length });
  } else if (JG.pick === 'merge') {
    JG.mergeA = [wx, wy]; JG.pick = 'merge2';
    $('#hint').textContent = tr(`Ruang ${r + 1} dipilih. Klik ruang kedua yang akan digabung dengannya. Esc = batal.`);
  } else if (JG.pick === 'merge2') {
    const a = jgRoomAt(JG.mergeA[0], JG.mergeA[1]);
    if (a === r) { toast('Itu ruang yang sama. Klik ruang lain.', 'warn'); return true; }
    JG.merges.push([JG.mergeA, [wx, wy]]); JG.pick = null; JG.mergeA = null; setTool(S.tool);
    jgCompute();
    toast(tr(`Ruang ${a + 1} dan ${r + 1} digabung. Sekarang ada ${JG.R.k} ruang.`), 'ok', 6000);
  }
  refreshAll();
  return true;
}
function jgRedetect() { const V = JG.V; JG.R0 = jgDetect(V, JG.walls, JG.doorW); jgCompute(); }
/* ruang dibatasi pintu (Geo.detectRooms), lalu bila "Ruang konveks" dicentang: partisi cembung otomatis (Geo.convexPartition) */
function jgDetect(V, walls, dw) {
  const R0 = Geo.detectRooms(V.grid, V.blocked, V.filled, walls, dw, JG.splits);
  if (!JG.convex) return R0;
  const s = V.grid.s, minCells = Math.max(4, Math.ceil(Math.pow(dw / 2 / s, 2)));
  return Geo.convexPartition(V.grid, V.blocked, R0, { tau: JG_CONVEX_TAU, minCells });
}
var JG_CONVEX_TAU = 0.93;
function jgSetConvex(on) {
  JG.convex = !!on; const c = $('#jgConvex'); if (c) c.checked = JG.convex;
  if (!jgValid()) { jgUI(); return; }
  const k0 = JG.R.k; jgRedetect(); refreshAll();
  if (JG.convex) toast(tr(`Convex map: ${JG.R0.rooms0} ruang dibagi menjadi ${JG.R.k} ruang cembung dengan ${JG.R0.cuts.length} garis potong (kecembungan ≥ ${fmt(JG_CONVEX_TAU)}). Garis potong = garis biru putus-putus.`), 'ok', 9000);
  else toast(tr(`Kembali ke ruang yang dibatasi pintu: ${JG.R.k} ruang (sebelumnya ${k0}).`), 'ok', 6000);
}
function jgUnsplit() {
  if (!JG.splits.length) { toast('Belum ada ruang yang dipisah.'); return; }
  JG.splits.pop(); jgRedetect(); refreshAll(); toast('Garis pemisah terakhir dihapus.');
}
function jgUnmerge() {
  if (!JG.merges.length) { toast('Belum ada ruang yang digabung.'); return; }
  JG.merges = []; jgCompute(); refreshAll(); toast('Semua gabungan ruang dibatalkan.');
}

/* 3. gambar di peta: garis hubungan antarruang + nomor ruang */
function jgDraw(g, T, exporting) {
  if (!JG || !JG.show || S.active !== 'vga' || !jgValid()) return;
  const R = JG.R, G = JG.G;
  const show = JG.pick || JG_ATTRS.includes(S.disp.vga.attr) || exporting === 'jg';
  if (!show) return;
  g.save(); g.lineCap = 'round';
  for (const e of R.edges) {
    const A = R.rooms[e.a], B = R.rooms[e.b];
    g.strokeStyle = 'rgba(20,24,32,.85)'; g.lineWidth = 4; g.beginPath(); g.moveTo(T.X(A.lx), T.Y(A.ly)); g.lineTo(T.X(B.lx), T.Y(B.ly)); g.stroke();
    g.strokeStyle = '#ffffff'; g.lineWidth = 1.6; g.stroke();
  }
  for (const [p, q] of JG.splits) { g.strokeStyle = '#ff7a00'; g.lineWidth = 2; g.setLineDash([6, 4]); g.beginPath(); g.moveTo(T.X(p[0]), T.Y(p[1])); g.lineTo(T.X(q[0]), T.Y(q[1])); g.stroke(); g.setLineDash([]); }
  if (JG.R0 && JG.R0.cuts) for (const c of JG.R0.cuts) { g.strokeStyle = '#2563eb'; g.lineWidth = 2; g.setLineDash([4, 3]); g.beginPath(); g.moveTo(T.X(c[0]), T.Y(c[1])); g.lineTo(T.X(c[2]), T.Y(c[3])); g.stroke(); g.setLineDash([]); }
  if (JG.pick === 'split2' && JG.mergeA) { g.fillStyle = '#ff7a00'; g.beginPath(); g.arc(T.X(JG.mergeA[0]), T.Y(JG.mergeA[1]), 5, 0, Math.PI * 2); g.fill(); }
  const ff = getComputedStyle(document.body).fontFamily;
  const a2 = JG.pick === 'merge2' && JG.mergeA ? jgRoomAt(JG.mergeA[0], JG.mergeA[1]) : -1;
  R.rooms.forEach((r, i) => {
    const x = T.X(r.lx), y = T.Y(r.ly), lab = String(i + 1), nm = r.name, rad = lab.length > 2 ? 13 : 11;
    if (i === JG.root) { g.fillStyle = '#0e7c86'; g.beginPath(); g.arc(x, y, rad + 4, 0, Math.PI * 2); g.fill(); }
    g.fillStyle = i === a2 ? '#ff7a00' : '#ffffff'; g.strokeStyle = '#1b2230'; g.lineWidth = 1.5;
    g.beginPath(); g.arc(x, y, rad, 0, Math.PI * 2); g.fill(); g.stroke();
    g.fillStyle = '#1b2230'; g.font = `700 ${lab.length > 2 ? 10 : 11}px ${ff}`; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText(lab, x, y + 0.5);
    if (nm) { g.font = `600 12px ${ff}`; g.lineWidth = 3; g.strokeStyle = 'rgba(255,255,255,.92)'; g.strokeText(nm, x, y + rad + 11); g.fillText(nm, x, y + rad + 11); }
  });
  g.restore();
}

/* ---------- J-graph (SVG) ---------- */
function jgColor(d, maxD) {
  const lut = Geo.rampLUT(S.disp.vga.scheme || 'spectral', !!S.disp.vga.invert, 256);
  const t = maxD > 0 ? d / maxD : 0, i = Math.round(t * 255) * 3;
  return [lut[i], lut[i + 1], lut[i + 2]];
}
/* pewarnaan simpul: 'depth' (kedalaman), 'ra' (RA; dibalik: merah = RA kecil = terintegrasi), 'integ' (Integration [HH]) */
function jgNodeColors(G, by, lut0) {
  const lut = lut0 || Geo.rampLUT(S.disp.vga.scheme || 'spectral', !!S.disp.vga.invert, 256);
  const v = by === 'ra' ? G.ra : by === 'integ' ? G.integ : G.depth, F = Array.from(v).filter(x => isFinite(x) && x >= 0);
  const lo = by === 'depth' ? 0 : Math.min(...F), hi = Math.max(...F);
  return { lo, hi, col: i => { const x = v[i]; if (!(x >= 0)) return [220, 224, 230]; let t = x === Infinity ? 1 : hi > lo ? (x - lo) / (hi - lo) : by === 'depth' ? 0 : 1; if (by === 'ra') t = hi > lo ? 1 - t : 1; const k = 3 * Math.round(Math.max(0, Math.min(1, t)) * 255); return [lut[k], lut[k + 1], lut[k + 2]]; } };
}
function jgSVG(by) {
  by = by || JG.colorBy;
  const R = JG.R, G = JG.G, L = JG.L; if (!R || !G || !L) return '';
  const rows = L.rows, nRow = rows.length + (L.unreach.length ? 1 : 0);
  const maxW = Math.max(1, L.unreach.length, ...rows.map(r => r.length));
  const W = Math.max(460, Math.min(1600, maxW * 52 + 110)), rowH = 78, padT = 34, padB = 40;
  const H = padT + padB + Math.max(1, nRow - 1) * rowH;
  const X = (i) => 80 + L.pos[i] * (W - 110);
  const Y = (i) => H - padB - (G.depth[i] >= 0 ? G.depth[i] : rows.length) * rowH;
  const NC = jgNodeColors(G, by);
  let s = '';
  // garis bantu & label kedalaman
  for (let d = 0; d < rows.length; d++) {
    const y = H - padB - d * rowH;
    s += `<line x1="56" x2="${W - 16}" y1="${y}" y2="${y}" stroke="#e3e7ee" stroke-dasharray="3 4"/><text x="40" y="${y + 4}" text-anchor="end" class="lv">${d}</text>`;
  }
  if (L.unreach.length) { const y = H - padB - rows.length * rowH; s += `<text x="40" y="${y + 4}" text-anchor="end" class="lv">–</text>`; }
  s += `<text x="16" y="${padT - 14}" class="cap">${escapeHtml(tr('kedalaman'))}</text>`;
  // sisi
  for (const e of R.edges) {
    const x1 = X(e.a), y1 = Y(e.a), x2 = X(e.b), y2 = Y(e.b);
    if (Math.abs(y1 - y2) < 1) { const mx = (x1 + x2) / 2, my = y1 - Math.min(40, Math.abs(x2 - x1) / 3); s += `<path d="M${x1},${y1} Q${mx},${my} ${x2},${y2}" fill="none" stroke="#3b4252" stroke-width="1.6"/>`; }
    else s += `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="#3b4252" stroke-width="1.6"/>`;
  }
  // simpul
  for (let i = 0; i < R.k; i++) {
    const x = X(i), y = Y(i), d = G.depth[i];
    const [r, g, b] = NC.col(i);
    const lum = 0.299 * r + 0.587 * g + 0.114 * b, tc = lum > 150 ? '#1b2230' : '#ffffff';
    if (i === JG.root) s += `<circle cx="${x}" cy="${y}" r="21" fill="none" stroke="#0e7c86" stroke-width="3"/>`;
    s += `<circle cx="${x}" cy="${y}" r="16" fill="rgb(${r},${g},${b})" stroke="#1b2230" stroke-width="1.2"${d < 0 ? ' stroke-dasharray="3 2"' : ''}/>`;
    s += `<text x="${x}" y="${y + 4}" text-anchor="middle" class="nd" fill="${tc}">${i + 1}</text>`;
    s += `<text x="${x + 19}" y="${y - 12}" class="ty">${G.type[i]}</text>`;
    if (R.rooms[i].name) s += `<text x="${x + 20}" y="${y + 15}" class="nm">${escapeHtml(R.rooms[i].name)}</text>`;
  }
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" font-family="Helvetica, Arial, sans-serif"><style>.lv{font-size:12px;fill:#6b7280}.cap{font-size:11px;fill:#6b7280}.nd{font-size:13px;font-weight:700}.nm{font-size:12px;font-weight:600;fill:#1b2230;stroke:#fff;stroke-width:3px;paint-order:stroke}.ty{font-size:10px;fill:#6b7280;font-style:italic}</style><rect width="${W}" height="${H}" fill="#ffffff"/>${s}</svg>`;
}
/* rata-rata atribut VGA per ruang (untuk dibandingkan dengan ukuran J-graph) */
function jgRoomMeans(attr) {
  const V = S.vga; if (!V || !V.attrs.has(attr) || !jgValid()) return null;
  vgaIndex();
  const a = V.attrs.get(attr), sum = new Float64Array(JG.R.k), cnt = new Int32Array(JG.R.k);
  for (let f = 0; f < V.n; f++) { const r = JG.R.label[V.cellGrid[f]]; const v = a[f]; if (r >= 0 && isFinite(v)) { sum[r] += v; cnt[r]++; } }
  return Array.from(sum, (s, i) => cnt[i] ? s / cnt[i] : NaN);
}
function jgVisAttr() { const V = S.vga; return V && V.attrNames.find(n => /^Visual Integration \[HH\]/.test(n)) || null; }
function jgPearson(x, y) {
  const P = []; for (let i = 0; i < x.length; i++) if (isFinite(x[i]) && isFinite(y[i])) P.push([x[i], y[i]]);
  if (P.length < 3) return null;
  const mx = P.reduce((a, p) => a + p[0], 0) / P.length, my = P.reduce((a, p) => a + p[1], 0) / P.length;
  let sxy = 0, sxx = 0, syy = 0; for (const [a, b] of P) { sxy += (a - mx) * (b - my); sxx += (a - mx) ** 2; syy += (b - my) ** 2; }
  return sxx > 0 && syy > 0 ? { r: sxy / Math.sqrt(sxx * syy), n: P.length } : null;
}
/* ringkasan + kesimpulan (dipakai dialog, kartu kesimpulan, dan laporan) */
function jgSummary(fm) {
  if (!jgValid() || !JG.G) return null;
  const F = fm || fmt;
  const R = JG.R, G = JG.G, u2 = jgU2();
  const va = jgVisAttr(), vm = va ? jgRoomMeans(va) : null, cor = vm ? jgPearson(Array.from(G.integ), vm) : null;
  const fin = (arr) => Array.from(arr).map((v, i) => [v, i]).filter(p => p[0] === Infinity || isFinite(p[0]));
  const hi = fin(G.integ).sort((a, b) => b[0] - a[0]), deep = G.depth ? Array.from(G.depth).map((d, i) => [d, i]).filter(p => p[0] === G.maxDepth).map(p => p[1] + 1) : [];
  // kalimat sumber berbahasa Indonesia; diterjemahkan di tempat pemakaian (tr untuk layar, trEN untuk laporan EN)
  const C = [];
  if (G.depth) {
    C.push(`Ruang 1 (luas ${F(R.rooms[0].area)}${u2}) dipakai sebagai awal kedalaman. Dari ${R.k} ruang, kedalaman maksimum ${G.maxDepth} langkah dengan rata-rata kedalaman dari ruang 1 = ${F(G.md[0])} (RA = ${F(G.ra[0])}).`);
    if (deep.length && G.maxDepth > 0) C.push(`Ruang terdalam (paling jauh/privat dari ruang 1): ruang ${deep.join(', ')} pada kedalaman ${G.maxDepth}.`);
    if (G.unreach) C.push(`${G.unreach} ruang tidak terjangkau dari ruang 1 (tidak ada bukaan yang menghubungkan; periksa isian grid atau lebar pintu maks.).`);
  }
  if (hi.length >= 2 && hi[0][0] !== hi[hi.length - 1][0]) {
    const top = hi.filter(p => p[0] === hi[0][0]).map(p => p[1] + 1), bot = hi.filter(p => p[0] === hi[hi.length - 1][0]).map(p => p[1] + 1);
    C.push(`Ruang paling terintegrasi: ruang ${top.join(', ')} (Integration [HH] = ${jgF(hi[0][0], F)}); paling tersegregasi: ruang ${bot.join(', ')} (${jgF(hi[hi.length - 1][0], F)}).`);
  }
  C.push(G.rings === 0
    ? `Konfigurasi berbentuk pohon (tidak ada cincin): antara dua ruang hanya ada satu rute. Tipe ruang: a = ${G.types.a} (ujung buntu), b = ${G.types.b} (dilewati menuju ruang lain).`
    : `Ada ${G.rings} cincin (pilihan rute). Tipe ruang: a = ${G.types.a}, b = ${G.types.b}, c = ${G.types.c}, d = ${G.types.d}; ruang c/d berada di cincin sehingga bisa dilalui dari lebih dari satu arah.`);
  if (cor) {
    const judg = Math.abs(cor.r) >= 0.7 ? 'Kedua ukuran sejalan: ruang yang mudah dicapai juga mudah terlihat.' : Math.abs(cor.r) >= 0.4 ? 'Keduanya cukup sejalan; ada ruang yang mudah dicapai tetapi tidak mudah terlihat (atau sebaliknya).' : 'Keduanya kurang sejalan: aksesibilitas (J-graph) dan visibilitas (VGA) memberi gambaran yang berbeda.';
    C.push(`Integrasi J-graph per ruang dibandingkan dengan rata-rata ${va} per ruang: r = ${F(cor.r)} (n = ${cor.n} ruang). ${judg}`);
  }
  C.push(JG.merges.length
    ? `Hasil bergantung pada pembagian ruang otomatis (lebar pintu maks. ${F(JG.doorW)}${anUnit()}, ${JG.merges.length} gabungan manual); periksa nomor ruang di peta.`
    : `Hasil bergantung pada pembagian ruang otomatis (lebar pintu maks. ${F(JG.doorW)}${anUnit()}); periksa nomor ruang di peta.`);
  return { R, G, vm, va, cor, concl: C };
}

/* ---------- dialog J-graph ---------- */
function jgOpen() {
  if (!jgVgaDone() || !jgValid()) { if (!jgRun()) return; }
  if (JG.root < 0) { toast('Pilih ruang nomor 1 dulu: klik "Pilih ruang 1", lalu klik ruang awal kedalaman di peta.', 'warn', 7000); jgStartPick('root'); return; }
  $('#jgModal').hidden = false; jgRender();
}
function jgRender() {
  const m = $('#jgModal'); if (!m || m.hidden) return;
  const sm = jgSummary(); if (!sm) { m.hidden = true; return; }
  const { R, G, vm, va } = sm, u = anUnit(), u2 = jgU2();
  I18N.raw = true;
  try {
    $('#jgFig').innerHTML = jgSVG();
    const kv = [
      [tr('Jumlah ruang (k)'), fmtInt(R.k)], [tr('Hubungan (pintu/bukaan)'), fmtInt(G.E)], [tr('Cincin (E − k + C)'), fmtInt(G.rings)],
      [tr('Kedalaman maks. dari ruang 1'), fmtInt(G.maxDepth)], [tr('Rata-rata kedalaman dari ruang 1 (MD)'), fmt(G.md[0])],
      ['RA / RRA ' + tr('ruang 1'), `${fmt(G.ra[0])} / ${fmt(G.rra[0])}`], [tr('Integration [HH] ruang 1'), jgF(G.integ[0])],
      [tr('Tipe ruang a / b / c / d'), `${G.types.a} / ${G.types.b} / ${G.types.c} / ${G.types.d}`],
      [tr('Lebar pintu maks.'), fmt(JG.doorW) + u]
    ];
    $('#jgSum').innerHTML = kv.map(([k, v]) => `<div><span>${escapeHtml(k)}</span><b>${escapeHtml(v)}</b></div>`).join('');
    const head = [tr('Ruang'), tr('Luas') + u2, tr('Kedalaman'), 'Conn', 'MD', 'RA', 'RRA', 'Integration [HH]', 'Control', tr('Tipe')].concat(vm ? [tr('Rata-rata') + ' ' + va] : []);
    const rows = R.rooms.map((r, i) => [i + 1 + (r.name ? ' · ' + r.name : ''), fmt(r.area), G.depth[i] >= 0 ? G.depth[i] : '–', G.conn[i], fmt(G.md[i]), fmt(G.ra[i]), fmt(G.rra[i]), jgF(G.integ[i]), fmt(G.ctrl[i]), G.type[i]].concat(vm ? [fmt(vm[i])] : []));
    $('#jgTab').innerHTML = `<table><thead><tr>${head.map(h => `<th>${escapeHtml(String(h))}</th>`).join('')}</tr></thead><tbody>${rows.map(r => `<tr>${r.map(c => `<td>${escapeHtml(String(c))}</td>`).join('')}</tr>`).join('')}</tbody></table>`;
    $('#jgConcl').innerHTML = '<ul>' + sm.concl.map(c => `<li>${escapeHtml(tr(c))}</li>`).join('') + '</ul>';
  } finally { I18N.raw = false; }
}
async function jgPNG() {
  const svg = jgSVG(); if (!svg) return;
  const url = URL.createObjectURL(new Blob([svg], { type: 'image/svg+xml' }));
  try {
    const img = new Image();
    await new Promise((res, rej) => { img.onload = res; img.onerror = () => rej(new Error('SVG')); img.src = url; });
    const c = document.createElement('canvas'); c.width = img.width * 2; c.height = img.height * 2;
    const g = c.getContext('2d'); g.scale(2, 2); g.drawImage(img, 0, 0);
    const blob = await new Promise(res => c.toBlob(res, 'image/png'));
    download(baseName() + '_jgraph.png', blob, 'image/png'); toast('J-graph diunduh (PNG).', 'ok');
  } catch (e) { toast('Gagal membuat PNG: ' + e.message, 'err'); } finally { URL.revokeObjectURL(url); }
}
function jgSVGDownload() { const svg = jgSVG(); if (svg) { download(baseName() + '_jgraph.svg', svg, 'image/svg+xml'); toast('J-graph diunduh (SVG).', 'ok'); } }
function jgCSV() {
  const sm = jgSummary(); if (!sm) { toast('Kenali ruang dan pilih ruang 1 dulu.', 'warn'); return; }
  const { R, G, vm, va } = sm, q = (v) => isFinite(v) ? String(+v.toFixed(6)) : '';
  const V = S.vga, extra = ['Visual Integration [HH]', 'Connectivity', 'Isovist Area'].map(n => V.attrNames.find(m => m.startsWith(n))).filter(Boolean);
  const means = extra.map(n => jgRoomMeans(n));
  let s = ['room', 'area', 'cells', 'label_x', 'label_y', 'depth_from_room1', 'connectivity', 'total_depth', 'mean_depth', 'RA', 'RRA', 'integration_HH', 'control', 'type'].concat(extra.map(n => 'mean ' + n), 'name').join(',') + '\n';
  R.rooms.forEach((r, i) => { s += [i + 1, q(r.area), r.cells, q(r.lx), q(r.ly), G.depth[i] >= 0 ? G.depth[i] : '', G.conn[i], G.td[i], q(G.md[i]), q(G.ra[i]), q(G.rra[i]), G.integ[i] === Infinity ? 'inf' : q(G.integ[i]), q(G.ctrl[i]), G.type[i]].concat(means.map(m => q(m[i])), r.name || '').map(v => /,|"/.test(String(v)) ? `"${String(v).replace(/"/g, '""')}"` : v).join(',') + '\n'; });
  s += '\nroom_a,room_b,contact_links,contact_width\n';
  for (const e of R.edges) s += [e.a + 1, e.b + 1, e.links, q(e.width)].join(',') + '\n';
  download(baseName() + '_jgraph.csv', s, 'text/csv');
  toast(tr(`CSV J-graph diunduh: ${R.k} ruang dan ${R.edges.length} hubungan.`), 'ok');
}

/* ---------- panel 2: kotak J-graph + saran langkah berikutnya ---------- */
function jgUI() {
  const box = $('#jgBox'); if (!box || !JG) return;
  const vdone = jgVgaDone(), ok = vdone && jgValid();
  $('#vgaNext').hidden = !vdone;
  $('#jgDetect').disabled = !vdone || S.busy;
  for (const id of ['jgPickRoot', 'jgMerge', 'jgSplit', 'jgOpen', 'jgCsv']) $('#' + id).disabled = !ok || S.busy;
  $('#jgUnmerge').disabled = !ok || !JG.merges.length;
  $('#jgUnsplit').disabled = !ok || !JG.splits.length;
  $('#jgSplit').classList.toggle('on', JG.pick === 'split' || JG.pick === 'split2');
  jgNamesUI(ok);
  $('#jgPickRoot').classList.toggle('on', JG.pick === 'root');
  $('#jgMerge').classList.toggle('on', JG.pick === 'merge' || JG.pick === 'merge2');
  const sel = $('#jgRootSel');
  const want = ok ? JG.R.rooms.map((r, i) => `${i}|${fmt(r.area)}`).join(',') + '|' + JG.root : '';
  if (sel.dataset.sig !== want) {
    sel.dataset.sig = want;
    I18N.raw = true;
    try {
      sel.innerHTML = `<option value="">${escapeHtml(tr('— pilih —'))}</option>` + (ok ? JG.R.rooms.map((r, i) => `<option value="${i}">${escapeHtml(tr(`Ruang ${i + 1}`))} · ${fmt(r.area)}${jgU2()}</option>`).join('') : '');
    } finally { I18N.raw = false; }
    sel.value = ok && JG.root >= 0 ? '0' : '';
  }
  sel.disabled = !ok;
  let info = '';
  if (!vdone) info = tr('Jalankan VGA dulu. J-graph memakai isian grid VGA.');
  else if (!ok) info = JG.R0 ? tr('Isian grid berubah — klik "Kenali ruang" lagi.') : tr('Belum ada ruang. Klik "Kenali ruang".');
  else info = (JG.R0 && JG.R0.convex ? tr(`convex map: ${JG.R.k} ruang cembung (dari ${JG.R0.rooms0} ruang)`) : tr(`${JG.R.k} ruang`)) + ' · ' + tr(`${JG.R.edges.length} hubungan`) + ' · ' + (JG.root >= 0 ? tr(`kedalaman maks. ${JG.G.maxDepth}`) : tr('ruang 1 belum dipilih')) + (JG.merges.length ? ' · ' + tr(`${JG.merges.length} gabungan`) : '');
  I18N.raw = true; try { $('#jgInfo').textContent = info; } finally { I18N.raw = false; }
}
/* daftar nama ruang di panel 2 (maks. 80 ruang) */
function jgNamesUI(ok) {
  const box = $('#jgNames'); if (!box) return;
  $('#jgNamesBox').hidden = !ok;
  const sig = ok ? JG.R.rooms.map(r => fmt(r.area) + (r.name || '')).join('|') : '';
  if (box.dataset.sig === sig || box.contains(document.activeElement)) return;
  box.dataset.sig = sig; I18N.raw = true;
  try { box.innerHTML = ok ? JG.R.rooms.slice(0, 80).map((r, i) => `<label><b>${i + 1}</b><input type="text" maxlength="24" data-room="${i}" value="${escapeHtml(r.name || '')}" placeholder="${escapeHtml(tr('nama ruang'))}"><small>${fmt(r.area)}${jgU2()}</small></label>`).join('') : ''; } finally { I18N.raw = false; }
}
function jgRerender() { const s = $('#jgRootSel'); if (s) s.dataset.sig = ''; jgUI(); jgRender(); }
function jgInit() {
  if (!$('#jgBox')) return;
  $('#jgDetect').onclick = () => jgRun();
  $('#jgPickRoot').onclick = () => JG.pick === 'root' ? jgCancelPick() : jgStartPick('root');
  $('#jgMerge').onclick = () => (JG.pick === 'merge' || JG.pick === 'merge2') ? jgCancelPick() : jgStartPick('merge');
  $('#jgUnmerge').onclick = jgUnmerge;
  $('#jgSplit').onclick = () => (JG.pick === 'split' || JG.pick === 'split2') ? jgCancelPick() : jgStartPick('split');
  $('#jgUnsplit').onclick = jgUnsplit;
  $('#jgConvex').onchange = e => jgSetConvex(e.target.checked);
  $('#jgNames').addEventListener('change', e => { const i = e.target.dataset.room; if (i != null && jgValid()) jgSetName(+i, e.target.value); });
  $('#jgColorBy').onchange = e => { JG.colorBy = e.target.value; jgRender(); };
  $('#jgOpen').onclick = jgOpen;
  $('#jgCsv').onclick = jgCSV;
  $('#jgRootSel').onchange = (e) => {
    const v = e.target.value; if (v === '' || !jgValid()) return;
    const r = JG.R.rooms[+v]; JG.rootPt = [r.lx, r.ly]; jgCompute(); setAttrDisplay('J-graph Depth'); refreshAll();
    toast(tr(`Ruang ${+v + 1} menjadi ruang nomor 1. Ruang lain dinomori ulang menurut kedalaman.`), 'ok', 6000);
  };
  $('#jgClose').onclick = () => { $('#jgModal').hidden = true; };
  $('#jgPng').onclick = jgPNG; $('#jgSvg').onclick = jgSVGDownload; $('#jgCsv2').onclick = jgCSV;
  // saran langkah berikutnya setelah VGA
  $('#nxIso').onclick = () => { setTool('isovist'); S.active = 'vga'; refreshAll(); toast('Alat Isovist aktif: klik satu titik di dalam ruang (mis. pintu masuk atau sel berwarna merah) untuk melihat bidang pandangnya.', 'ok', 8000); };
  $('#nxPath').onclick = () => { $('#iaBox').scrollIntoView({ block: 'nearest', behavior: 'smooth' }); if (typeof iaBegin === 'function') iaBegin(); };
  $('#nxJg').onclick = () => { $('#jgBox').scrollIntoView({ block: 'nearest', behavior: 'smooth' }); jgRun(); };
  jgUI();
}
jgInit();

/* ---------- penjelasan (i) ---------- */
INFO.jgraph = ['J-graph — kedalaman ruang', `<p><b>Singkatnya:</b> J-graph (<i>justified graph</i>, Hillier &amp; Hanson 1984) menggambar ruang-ruang sebagai lingkaran dan pintu sebagai garis. <b>Ruang nomor 1</b> diletakkan paling bawah; setiap baris ke atas berarti <b>satu pintu lebih dalam</b>. Bangunan "dangkal" melebar ke samping; bangunan "dalam" menjulang ke atas.</p>
<p><b>Langkah di aplikasi</b></p>
<ol><li><b>Kenali ruang.</b> Aplikasi membagi isian grid VGA menjadi ruang-ruang. Bukaan yang lebih sempit dari <b>lebar pintu maks.</b> menjadi batas ruang; bukaan yang lebih lebar dianggap bagian ruang yang sama. Nomor ruang muncul di peta.</li>
<li><b>Periksa dan koreksi.</b> Bila dua ruang seharusnya satu, klik <i>Gabungkan dua ruang</i>. Bila ruang belum terpisah, kecilkan lebar pintu maks. (atau gambar garis dinding pemisah).</li>
<li><b>Pilih ruang 1</b> (awal kedalaman), biasanya ruang masuk. Ruang lain dinomori ulang menurut kedalamannya.</li>
<li><b>Lihat J-graph</b>: gambar, tabel ukuran, dan kesimpulan. Peta bisa diwarnai atribut <i>J-graph Depth</i> (kedalaman dari ruang 1).</li></ol>
<p><b>Cara ruang dikenali</b> (kode <code>Geo.detectRooms</code> di <code>geom.js</code>):</p>
<ol><li>Untuk setiap sel terisi dihitung <b>jarak bebas</b> = jarak ke dinding terdekat (atau ke tepi isian).</li>
<li>Sel dengan jarak bebas &gt; ½ lebar pintu maks. menjadi <b>sel inti</b>. Di pintu yang sempit tidak ada sel inti, sehingga inti ruang di kedua sisi pintu terpisah.</li>
<li>Setiap kelompok sel inti yang tersambung = satu ruang. Sel lain (dekat dinding dan di pintu) diberi nomor inti terdekat menurut langkah grid.</li>
<li>Dua ruang <b>berhubungan</b> bila ada sel bertetangga (tidak terhalang dinding) dengan nomor berbeda.</li></ol>
<p><b>Ukuran per ruang</b> (k = jumlah ruang, d<sub>ij</sub> = jumlah langkah pintu terpendek):</p>
<ul><li><b>Kedalaman</b> = d dari ruang 1.</li>
<li><b>MD</b> = Σ<sub>j</sub> d<sub>ij</sub> / (k − 1); <b>RA</b> = 2(MD − 1)/(k − 2); <b>RRA</b> = RA / D<sub>k</sub>, D<sub>k</sub> = 2{k[log₂((k+2)/3) − 1] + 1}/((k − 1)(k − 2)); <b>Integration [HH]</b> = 1/RRA (sama dengan rumus VGA).</li>
<li><b>Control</b> = Σ 1/(jumlah tetangga setiap tetangga).</li>
<li><b>Tipe ruang</b> (Hillier 1996): <b>a</b> = satu pintu (ujung buntu); <b>b</b> = dilewati menuju ruang lain tetapi tidak di cincin; <b>c</b> = di satu cincin; <b>d</b> = di lebih dari satu cincin. Cincin dicari dengan komponen dwi-terhubung (Tarjan).</li>
<li><b>Cincin</b> bangunan = E − k + C (E = hubungan, C = kelompok yang terpisah).</li></ul>
<p><b>Validasi:</b> uji otomatis memeriksa 3 ruang berpintu 1 m, bukaan lebar yang menyatu, serta MD, RA, RRA, integrasi, control, dan tipe pada graf yang bisa dihitung tangan. Tabel CSV memuat semua nilai per ruang dan setiap hubungan. Bila VGA sudah dihitung, integrasi J-graph dibandingkan dengan rata-rata Visual Integration per ruang (korelasi r).</p>
<p><b>Catatan:</b> depthmapX tidak membuat J-graph otomatis; di sana ruang (convex space) digambar manual. Hasil di sini bergantung pada lebar pintu maks. dan koreksi Anda, jadi sebutkan keduanya di laporan.</p>`];
INFO.jgDoor = ['Lebar pintu maks.', `<p>Bukaan di antara dinding yang lebarnya <b>sama atau lebih kecil</b> dari angka ini dianggap <b>pintu</b>, yaitu batas antara dua ruang. Bukaan yang lebih lebar dianggap bagian dari ruang yang sama.</p>
<ul><li>Pintu rumah/kantor biasa: 0,8–1,2 m → isi <b>1,2</b>.</li>
<li>Angka ini harus <b>lebih kecil dari lebar koridor tersempit</b>. Bila tidak, koridor ikut "hilang" dan dibagi ke ruang-ruang di sampingnya.</li>
<li>Ruang yang lebih sempit dari angka ini (mis. lemari) digabung ke ruang terdekat.</li></ul>
<p>Coba beberapa nilai lalu lihat nomor ruang di peta. Tidak ada nilai yang benar untuk semua denah.</p>`];
ATTR_INFO.unshift(
  [/^J-graph Room$/, 'Nomor ruang hasil pengenalan ruang otomatis (J-graph). Ruang 1 = ruang awal kedalaman yang Anda pilih.'],
  [/^J-graph Depth$/, 'Kedalaman ruang dari ruang 1: jumlah pintu terpendek yang harus dilewati dari ruang 1 (Hillier &amp; Hanson 1984). 0 = ruang 1.'],
  [/^J-graph Connectivity$/, 'Jumlah ruang tetangga yang terhubung langsung lewat pintu/bukaan.'],
  [/^J-graph Integration \[HH\]$/, 'Integrasi ruang dalam J-graph = 1/RRA (Hillier &amp; Hanson 1984). Makin tinggi, makin dekat (sedikit pintu) ke semua ruang lain.'],
  [/^J-graph Control$/, 'Control value ruang = Σ 1/(jumlah tetangga setiap tetangga). Lebih dari 1 = ruang "menguasai" tetangganya.']
);

/* ---------- bagian laporan A4 ---------- */
async function rpSecJgraph(o) {
  if (!jgVgaDone() || !jgValid() || !JG.G || JG.root < 0) return '';
  const sm = jgSummary(v => rpN(v, 3)); if (!sm) return '';
  const { R, G, vm, va, cor } = sm, u = S.units ? ' ' + S.units : '', u2 = jgU2();
  const tc = (c) => RP.lang === 'en' ? trEN(c) : c;
  let h = rpH1(RL('J-graph: kedalaman ruang', 'J-graph: spatial depth'));
  if (o.formula) {
    h += rpH2(RL('Metode, algoritma, dan rumus', 'Method, algorithms and formulas'));
    const mg = JG.merges.length;
    h += `<p>${RL(`Ruang dikenali otomatis dari isian grid VGA (ukuran sel ${rpN(S.vga.grid.s, 3)}${u}). Untuk setiap sel dihitung jarak bebas ke dinding terdekat; sel yang jarak bebasnya lebih dari setengah lebar pintu maksimum (w = ${rpN(JG.doorW, 2)}${u}) menjadi sel inti. Kelompok sel inti yang tersambung membentuk inti ruang, sehingga bukaan selebar w atau kurang memisahkan dua ruang, sedangkan bukaan yang lebih lebar menyatukannya. Sel lainnya diberi nomor inti terdekat menurut langkah grid (BFS). Dua ruang berhubungan bila ada sel bertetangga, yang tidak terhalang dinding, dengan nomor berbeda.${mg ? ` Sebanyak ${mg} pasangan ruang digabung secara manual oleh pengguna.` : ''} Ruang nomor 1 dipilih pengguna sebagai awal kedalaman; graf kemudian disusun bertingkat menurut kedalaman (justified graph; Hillier & Hanson, 1984).`,
      `Spaces were identified automatically from the VGA grid fill (cell size ${rpN(S.vga.grid.s, 3)}${u}). For every cell the clearance to the nearest wall was computed; cells whose clearance exceeds half the maximum door width (w = ${rpN(JG.doorW, 2)}${u}) are core cells. Connected groups of core cells form room cores, so an opening of width w or less separates two rooms, while a wider opening joins them. The remaining cells take the number of the nearest core in grid steps (BFS). Two rooms are connected when neighbouring cells that are not blocked by a wall carry different numbers.${mg ? ` ${mg} pairs of rooms were merged manually by the user.` : ''} Room number 1 was chosen by the user as the origin of depth; the graph is then justified by depth (Hillier & Hanson, 1984).`)}</p>`;
    if (JG.R0 && JG.R0.convex) {
      const cv = R.rooms.map(r => r.conv).filter(v => isFinite(v));
      h += `<p>${RL(`<b>Convex map.</b> Ruang di atas dibagi lagi menjadi ruang cembung dengan heuristik "paling sedikit dan paling gemuk" (Hillier & Hanson, 1984, bab 3): ruang dengan kecembungan (luas sel ÷ luas selubung cembung) di bawah ${rpN(JG.R0.tau, 3)} dipotong dari sudut cekungnya; dari semua calon potongan dipilih yang menghasilkan ruang cembung terluas, lalu diulang pada setiap bagian. ${rpInt(JG.R0.rooms0)} ruang menjadi ${rpInt(JG.R0.k)} ruang cembung dengan ${rpInt(JG.R0.cuts.length)} garis potong; kecembungan terkecil ${rpN(Math.min(...cv), 3)}. Mencari convex map yang benar-benar minimal adalah masalah NP-hard, jadi hasil ini dapat berbeda dari gambar tangan; periksa garis potong (biru putus-putus) dan koreksi dengan "Pisahkan ruang" atau "Gabungkan dua ruang" bila perlu.`,
        `<b>Convex map.</b> The spaces above were further divided into convex spaces with the "fewest and fattest" heuristic (Hillier & Hanson, 1984, ch. 3): spaces whose convexity (cell area ÷ convex hull area) is below ${rpN(JG.R0.tau, 3)} were cut from their concave corners; of all candidate cuts the one giving the largest convex space was chosen, and the step repeated on every part. ${rpInt(JG.R0.rooms0)} spaces became ${rpInt(JG.R0.k)} convex spaces with ${rpInt(JG.R0.cuts.length)} cut lines; minimum convexity ${rpN(Math.min(...cv), 3)}. Finding a truly minimal convex map is NP-hard, so this result may differ from a hand drawing; check the cut lines (dashed blue) and correct them with "Split room" or "Merge two rooms" if needed.`)}</p>`;
    }
    h += rpEq('MD<sub>i</sub> = Σ<sub>j</sub> d<sub>ij</sub> / (k − 1)', RL('kedalaman rata-rata; d<sub>ij</sub> = jumlah langkah pintu terpendek, k = jumlah ruang', 'mean depth; d<sub>ij</sub> = shortest number of door steps, k = number of rooms'));
    h += rpEq('RA<sub>i</sub> = 2(MD<sub>i</sub> − 1) / (k − 2), &nbsp; RRA<sub>i</sub> = RA<sub>i</sub> / D<sub>k</sub>, &nbsp; Integration [HH] = 1 / RRA<sub>i</sub>', RL('asimetri relatif, asimetri relatif riil, dan integrasi', 'relative asymmetry, real relative asymmetry and integration'));
    h += rpEq('D<sub>k</sub> = 2{k[log<sub>2</sub>((k + 2) / 3) − 1] + 1} / ((k − 1)(k − 2))', RL('nilai intan (diamond value) untuk normalisasi', 'diamond value used for normalisation'));
    h += rpEq('CV<sub>i</sub> = Σ<sub>j ∈ N(i)</sub> 1 / conn<sub>j</sub>', RL('nilai kontrol; N(i) = ruang tetangga', 'control value; N(i) = neighbouring rooms'));
    h += `<p>${RL('Tipe ruang mengikuti Hillier (1996): a = satu hubungan (ujung buntu); b = lebih dari satu hubungan tetapi tidak berada di cincin; c = tepat di satu cincin; d = di lebih dari satu cincin. Cincin dikenali dengan komponen dwi-terhubung (Tarjan, 1972); jumlah cincin = E − k + C (E = jumlah hubungan, C = jumlah kelompok terpisah).',
      'Space types follow Hillier (1996): a = one connection (dead end); b = more than one connection but not on a ring; c = on exactly one ring; d = on more than one ring. Rings were found with biconnected components (Tarjan, 1972); number of rings = E − k + C (E = connections, C = separate groups).')}</p>`;
  }
  if (o.maps) {
    h += rpH2(RL('Hasil', 'Results'));
    h += rpFig(`<div class="jgsvg">${jgSVG('depth')}</div>`, RL(`J-graph dari ruang 1 (bawah, lingkaran tebal). Setiap baris ke atas = satu pintu lebih dalam; huruf kecil = tipe ruang; warna = kedalaman.`, `J-graph from room 1 (bottom, thick circle). Each row upwards = one door deeper; small letters = space type; colour = depth.`));
    h += await rpMapFig('vga', 'J-graph Depth', RL('Kedalaman ruang dari ruang 1 di denah (atribut J-graph Depth), dengan nomor ruang dan garis hubungan antarruang.', 'Spatial depth from room 1 on the plan (attribute J-graph Depth), with room numbers and connections between rooms.'));
  }
  if (o.stats) {
    const rows = [
      [RL('Jumlah ruang (k)', 'Number of rooms (k)'), rpInt(R.k)], [RL('Hubungan (E)', 'Connections (E)'), rpInt(G.E)], [RL('Cincin', 'Rings'), rpInt(G.rings)],
      [RL('Kedalaman maksimum dari ruang 1', 'Maximum depth from room 1'), rpInt(G.maxDepth)], [RL('Rata-rata kedalaman dari ruang 1 (MD)', 'Mean depth from room 1 (MD)'), rpN(G.md[0], 3)],
      ['RA / RRA ' + RL('ruang 1', 'room 1'), rpN(G.ra[0], 3) + ' / ' + rpN(G.rra[0], 3)], [RL('Tipe ruang a / b / c / d', 'Space types a / b / c / d'), `${G.types.a} / ${G.types.b} / ${G.types.c} / ${G.types.d}`],
      [RL('Lebar pintu maksimum', 'Maximum door width'), rpN(JG.doorW, 2) + u]
    ];
    h += rpTable([RL('Ukuran', 'Measure'), RL('Nilai', 'Value')], rows, RL('Ringkasan J-graph.', 'J-graph summary.'));
    const head = [RL('Ruang', 'Room'), RL('Luas', 'Area') + u2, RL('Kedalaman', 'Depth'), 'Conn', 'MD', 'RA', 'RRA', 'Int. [HH]', 'CV', RL('Tipe', 'Type')].concat(vm ? [RL('Rata-rata', 'Mean') + ' ' + va] : []);
    const lim = Math.min(R.k, 60);
    const body = R.rooms.slice(0, lim).map((r, i) => [rpInt(i + 1), rpN(r.area, 1), G.depth[i] >= 0 ? rpInt(G.depth[i]) : '–', rpInt(G.conn[i]), rpN(G.md[i], 3), rpN(G.ra[i], 3), rpN(G.rra[i], 3), jgF(G.integ[i], v => rpN(v, 3)), rpN(G.ctrl[i], 3), G.type[i]].concat(vm ? [rpN(vm[i], 3)] : []));
    h += rpTable(head, body, RL(`Ukuran setiap ruang${R.k > lim ? ` (${lim} dari ${R.k} ruang; data lengkap: tombol CSV di panel 2)` : ''}.`, `Measures of every room${R.k > lim ? ` (${lim} of ${R.k} rooms; full data: CSV button in panel 2)` : ''}.`));
  }
  if (o.valid) {
    h += rpH2(RL('Validasi', 'Validation'));
    h += `<ul><li>${RL('Uji otomatis (dev/test/algo.test.js): tiga ruang berpintu 1 m dikenali sebagai tiga ruang dengan dua hubungan; bukaan 3 m menyatukan ruang bila lebar pintu maksimum 1,2 m dan memisahkannya bila 3,5 m; MD, RA, RRA, integrasi, control, dan tipe a/b/c/d dicocokkan dengan perhitungan tangan pada lintasan, bintang, cincin, dua cincin, dan graf lengkap K4.', 'Automated tests (dev/test/algo.test.js): three rooms with 1 m doors are recognised as three rooms with two connections; a 3 m opening joins rooms at a 1.2 m maximum door width and separates them at 3.5 m; MD, RA, RRA, integration, control and the a/b/c/d types are checked against hand calculations on a path, a star, a ring, two rings and the complete graph K4.')}</li>
      <li>${RL('Dapat diperiksa ulang: tabel CSV memuat nilai setiap ruang dan setiap hubungan (pasangan ruang dan lebar kontak), sehingga kedalaman dan rumus dapat dihitung ulang di lembar kerja.', 'Re-checkable: the CSV table lists every room and every connection (room pair and contact width), so depth and formulas can be recomputed in a spreadsheet.')}</li>
      <li>${RL(`Kepekaan: pembagian ruang bergantung pada lebar pintu maksimum (${rpN(JG.doorW, 2)}${u})${JG.merges.length ? ' dan gabungan manual' : ''}. Nomor ruang dan garis hubungan pada peta di atas memperlihatkan pembagian yang dipakai.`, `Sensitivity: the room division depends on the maximum door width (${rpN(JG.doorW, 2)}${u})${JG.merges.length ? ' and on manual merges' : ''}. The room numbers and connection lines on the map above show the division used.`)}</li>
      ${cor ? `<li>${RL(`Pembanding: korelasi integrasi J-graph dengan rata-rata ${va} per ruang r = ${rpN(cor.r, 3)} (n = ${cor.n}).`, `Comparison: correlation of J-graph integration with the mean ${va} per room r = ${rpN(cor.r, 3)} (n = ${cor.n}).`)}</li>` : ''}</ul>`;
  }
  if (o.concl) {
    h += rpH2(RL('Kesimpulan', 'Conclusions'));
    h += '<ul class="concl">' + sm.concl.map(c => `<li>${rpE(tc(c))}</li>`).join('') + '</ul>';
  }
  h += rpValSection('jg', o);
  return h;
}
