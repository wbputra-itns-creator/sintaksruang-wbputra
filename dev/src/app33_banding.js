/* =====================================================================
 * bagian 33: LEMBAR PERBANDINGAN DENAH (sejak 1.28.0)
 *
 * Alur: denah dianalisis seperti biasa → "Simpan sebagai varian" menyalin hasilnya → denah lain dibuka
 * dan disimpan juga → semua varian disusun dalam satu lembar: kolom = denah, baris = jenis analisis
 * (denah, convex map, J-graph berwarna RA, peta VGA, denah + garis axial, J-graph garis axial).
 *
 * Modul ini hanya MENYALIN dan MENGGAMBAR hasil analisis; nilainya tidak dihitung ulang, kecuali
 * RA dan kedalaman graf garis axial yang memakai Geo.jgraph (rumus sama dengan J-graph ruang):
 *   RA = 2 (MD − 1) / (k − 2)   — Hillier & Hanson (1984) The Social Logic of Space, bab 3.
 *
 * Aturan agar perbandingan sah:
 *   - semua denah digambar dengan SKALA YANG SAMA (satu batang skala);
 *   - rentang warna "sama" memakai min–maks seluruh varian; "per denah" memakai min–maks setiap denah;
 *   - peringatan tampil bila ukuran sel, radius, atau satuan berbeda (Control dan Through Vision
 *     berubah menurut ukuran sel).
 *
 * Varian = objek biasa yang bisa disimpan sebagai JSON (ikut di file proyek: P.variants).
 * ===================================================================== */
var BD = {
  list: [], rev: 0, seq: 1,
  opt: { rows: null, range: 'shared', bands: 10, scheme: 'spectral', note: '', zoom: 1 }
};
var BD_MAX_AX = 60;      // garis axial paling banyak yang masih terbaca sebagai J-graph
var BD_ROWS = [
  { k: 'plan', id: 'Denah', en: 'Plan', on: true },
  { k: 'convex', id: 'Convex map', en: 'Convex map', on: true },
  { k: 'jg', id: 'J-graph ruang, warna RA', en: 'Space J-graph, coloured by RA', on: true },
  { k: 'integ', id: 'Visual Integration [HH]', en: 'Visual Integration [HH]', re: /^Visual Integration \[HH\]/, on: true },
  { k: 'thru', id: 'Through Vision', en: 'Through Vision', re: /^Through vision$/, on: true },
  { k: 'control', id: 'Visual Control', en: 'Visual Control', re: /^Visual Control$/, on: true },
  { k: 'ctrlab', id: 'Visual Controllability', en: 'Visual Controllability', re: /^Visual Controllability$/, on: true },
  { k: 'conn', id: 'Connectivity', en: 'Connectivity', re: /^Connectivity$/ },
  { k: 'md', id: 'Visual Mean Depth', en: 'Visual Mean Depth', re: /^Visual Mean Depth/ },
  { k: 'clust', id: 'Visual Clustering Coefficient', en: 'Visual Clustering Coefficient', re: /^Visual Clustering Coefficient$/ },
  { k: 'isoA', id: 'Isovist Area', en: 'Isovist Area', re: /^Isovist Area$/ },
  { k: 'ax', id: 'Denah dan garis axial', en: 'Plan and axial lines' },
  { k: 'axjg', id: 'J-graph garis axial, warna RA', en: 'Axial line J-graph, coloured by RA' }
];
var bdLetter = i => { let s = ''; i++; while (i > 0) { i--; s = String.fromCharCode(65 + i % 26) + s; i = Math.floor(i / 26); } return s; };
var bdRnd = v => (isFinite(v) ? +v.toPrecision(9) : v === Infinity ? 'inf' : null);
var bdNum = v => (v === 'inf' ? Infinity : v === null || v === undefined ? NaN : +v);
var bdHex = c => '#' + c.map(v => v.toString(16).padStart(2, '0')).join('');

/* ---------- graf garis axial (dipakai lembar perbandingan dan "Dari denah ke J-graph") ---------- */
/** Garis axial yang tampil + hubungannya. Memakai toleransi dan link/unlink yang berlaku. null bila tidak ada garis. */
function bdAxialGraph() {
  const lines = segsByRole('axial'), n = lines.length >> 2; if (!n) return null;
  const tol = S.axial && !S.axial.stale ? S.axial.tol || 0 : Math.max(0, parseFloat(String($('#axTol').value).replace(',', '.')) || 0);
  const G = Geo.axialGraph(lines, tol, resolveLinks(lines)), edges = [];
  for (let i = 0; i < n; i++) for (let p = G.st[i]; p < G.st[i + 1]; p++) if (G.adj[p] > i) edges.push({ a: i, b: G.adj[p] });
  return { lines: Array.from(lines), n, edges, root: 0, tol };
}

/* ---------- menyalin denah + hasil analisis yang sedang terbuka ---------- */
function bdSnapshot(name) {
  const V = S.vga && S.vga.cellGrid && S.vga.attrNames.length ? S.vga : null, rows = {};
  const other = []; for (const L of S.layers) if (L.visible && L.role !== 'wall' && L.role !== 'axial') for (const v of L.segs) other.push(+v.toPrecision(10));
  const o = { id: Date.now().toString(36) + '-' + BD.seq++, name, file: S.fileName || '', time: new Date().toISOString(), version: APP_VERSION, units: S.units || '',
    walls: Array.from(segsByRole('wall'), v => +v.toPrecision(10)), other: other.length <= 80000 ? other : [] };
  if (V) {
    const run = rpLastRun('vga') || {}, suf = run.radius > 0 ? ' R' + run.radius : '';
    for (const r of BD_ROWS) if (r.re) {
      const c = V.attrNames.filter(n => r.re.test(n)), nm = c.find(n => n.endsWith(suf) && suf) || c.find(n => !/ R\d+$/.test(n)) || c[0];
      if (nm && V.attrs.get(nm).length === V.n) rows[r.k] = { name: nm, v: Array.from(V.attrs.get(nm), bdRnd) };
    }
    o.vga = { s: V.grid.s, w: V.grid.w, h: V.grid.h, x0: V.grid.x0, y0: V.grid.y0, cells: Array.from(V.cellGrid), rows, radius: run.radius > 0 ? run.radius : 'n' };
    if (jgValid() && JG.G) {
      const R = JG.R, G = JG.G, lab = [];
      for (const c of V.cellGrid) lab.push(R.label[c]);
      o.jg = { doorW: JG.doorW, merges: JG.merges.length, splits: JG.splits.length, label: lab, root: JG.root,
        rooms: R.rooms.map((r, i) => ({ name: r.name || String(i + 1), area: bdRnd(r.area), lx: r.lx, ly: r.ly })), edges: R.edges.map(e => ({ a: e.a, b: e.b })),
        doors: Geo.roomContacts(V.grid, V.blocked, R.label).map(d => ({ x: d.x, y: d.y, dx: d.dx, dy: d.dy })),
        convex: Geo.roomConvexity(V.grid, R.label, R.k).map(bdRnd) };
    }
  }
  const A = bdAxialGraph(); if (A) o.ax = A;
  return o;
}
function bdGraph(v, kind) {
  const g = kind === 'ax' ? v.ax : v.jg; if (!g) return null;
  const k = kind === 'ax' ? g.n : g.rooms.length, root = g.root >= 0 ? g.root : -1;
  const G = Geo.jgraph(k, g.edges, root >= 0 ? root : null);
  return { k, G, edges: g.edges, L: root >= 0 ? Geo.jgraphLayout(k, g.edges, G.depth) : null, names: kind === 'ax' ? Array.from({ length: k }, (_, i) => bdLetter(i)) : g.rooms.map(r => r.name) };
}
function bdFreeName(nm) { nm = (nm || '').trim().slice(0, 24); if (!nm) { let i = 0; do nm = bdLetter(i++).toLowerCase(); while (BD.list.some(v => v.name === nm)); return nm; } let s = nm, k = 2; while (BD.list.some(v => v.name === s)) s = nm + ' (' + k++ + ')'; return s; }
function bdSave() {
  if (S.busy) { toast('Masih ada proses berjalan.', 'warn'); return null; }
  if (!S.layers.length) { toast('Buka denah terlebih dahulu.', 'warn'); return null; }
  const v = bdSnapshot(bdFreeName($('#bdName').value));
  if (!v.walls.length && !v.ax) { toast('Belum ada dinding atau garis axial yang bisa disimpan.', 'warn'); return null; }
  BD.list.push(v); BD.rev++; $('#bdName').value = '';
  logRun('variant', { name: v.name, cells: v.vga ? v.vga.cells.length : 0, rooms: v.jg ? v.jg.rooms.length : 0 });
  const miss = []; if (!v.vga) miss.push('VGA'); if (v.vga && !v.vga.rows.thru) miss.push('Through Vision'); if (!v.jg) miss.push('J-graph');
  toast(tr(`Varian "${v.name}" disimpan.`) + (miss.length ? ' ' + tr('Belum dihitung:') + ' ' + miss.join(', ') + '.' : '') + ' ' + tr('Sekarang buka denah berikutnya, lalu simpan juga.'), miss.length ? 'warn' : 'ok', 9000);
  bdUI(); bdRender(); return v;
}
/** Memuat varian dari file proyek; varian yang sudah ada (id sama) tidak digandakan. */
function bdLoad(list) {
  if (!Array.isArray(list)) return;
  const nums = (a, m) => Array.isArray(a) && a.length % m === 0 && a.every(x => isFinite(x));
  for (const v of list) {
    if (!v || typeof v.id !== 'string' || !nums(v.walls, 4) || BD.list.some(o => o.id === v.id)) continue;
    if (v.vga && !(v.vga.s > 0 && nums(v.vga.cells, 1) && v.vga.rows && Object.values(v.vga.rows).every(r => r && Array.isArray(r.v) && r.v.length === v.vga.cells.length))) continue;
    if (v.jg && !(v.vga && Array.isArray(v.jg.rooms) && Array.isArray(v.jg.edges) && nums(v.jg.label, 1) && v.jg.label.length === v.vga.cells.length)) continue;
    if (v.ax && !nums(v.ax.lines, 4)) continue;
    // isi file proyek bisa berasal dari orang lain: angka dipastikan angka, nama dipastikan teks (diamankan lagi saat digambar)
    const int = (x, n) => Number.isInteger(x) && x >= 0 && x < n, eds = (E, n) => Array.isArray(E) && E.every(e => e && int(e.a, n) && int(e.b, n));
    if (v.vga) { const g = v.vga, N = g.w * g.h; if (![g.w, g.h].every(x => Number.isInteger(x) && x > 0) || ![g.x0, g.y0].every(Number.isFinite) || !g.cells.every(c => int(c, N))) continue; g.s = +g.s; for (const r of Object.values(g.rows)) r.name = String(r.name || ''); g.radius = g.radius > 0 ? +g.radius : 'n'; }
    if (v.jg) {
      const J = v.jg, k = J.rooms.length;
      if (!eds(J.edges, k) || !J.label.every(x => x === -1 || int(x, k)) || !J.rooms.every(r => r && Number.isFinite(r.lx) && Number.isFinite(r.ly))) continue;
      J.rooms.forEach(r => { r.name = String(r.name || '').slice(0, 24); }); J.root = int(J.root, k) ? J.root : -1; J.doorW = +J.doorW || 0; J.merges = +J.merges || 0; J.splits = +J.splits || 0;
      J.doors = (Array.isArray(J.doors) ? J.doors : []).filter(d => d && [d.x, d.y, d.dx, d.dy].every(Number.isFinite)); J.convex = Array.isArray(J.convex) ? J.convex : [];
    }
    if (v.ax) { if (v.ax.n !== v.ax.lines.length / 4 || !eds(v.ax.edges, v.ax.n)) continue; v.ax.root = int(v.ax.root, v.ax.n) ? v.ax.root : 0; }
    v.name = String(v.name || '').slice(0, 30); v.other = nums(v.other, 4) ? v.other : [];
    BD.list.push(v);
  }
  BD.rev++; bdUI();
}

/* ---------- gambar J-graph ringkas (simpul bernama) ---------- */
/* o: { shape: 'dot' | 'box', col(i) → warna hex, rowH, ids } → { svg, w, h } */
function bdGraphSVG(D, o) {
  const { G, L, edges, names, k } = D, rowH = o.rowH || 46, r = 9;
  const maxRow = Math.max(1, ...L.rows.map(q => q.length), L.unreach.length), long = Math.max(...names.map(n => n.length));
  const step = o.shape === 'box' ? Math.max(40, long * 8 + 24) : Math.max(56, long * 7 + 42);
  const w = Math.max(120, maxRow * step + 40), nR = L.rows.length + (L.unreach.length ? 1 : 0), h = (nR - 1) * rowH + 44;
  const X = i => 26 + L.pos[i] * (w - 26), Y = i => h - 20 - (G.depth[i] >= 0 ? G.depth[i] : L.rows.length) * rowH;
  let s = '';
  for (let d = 0; d < L.rows.length; d++) { const y = h - 20 - d * rowH; s += `<line x1="18" x2="${w}" y1="${y}" y2="${y}" stroke="#d5dae2"/><text x="12" y="${y + 4}" font-size="11" text-anchor="end" fill="#3b4252">${d}</text>`; }
  for (const e of edges) {
    const x1 = X(e.a), y1 = Y(e.a), x2 = X(e.b), y2 = Y(e.b), id = o.ids ? ` data-e="${e.a}-${e.b}"` : '';
    s += Math.abs(y1 - y2) < 1 ? `<path${id} d="M${r2d(x1)} ${r2d(y1)}Q${r2d((x1 + x2) / 2)} ${r2d(y1 - Math.min(rowH * 0.7, 10 + Math.abs(x2 - x1) / 3))} ${r2d(x2)} ${r2d(y2)}" fill="none" stroke="#1b2230" stroke-width="1.3"/>`
      : `<line${id} x1="${r2d(x1)}" y1="${r2d(y1)}" x2="${r2d(x2)}" y2="${r2d(y2)}" stroke="#1b2230" stroke-width="1.3"/>`;
  }
  for (let i = 0; i < k; i++) {
    const x = X(i), y = Y(i), c = o.col(i), id = o.ids ? ` data-n="${i}"` : '';
    if (o.shape === 'box') {
      const bw = Math.max(26, names[i].length * 8 + 12), n = parseInt(c.slice(1), 16), lum = 0.299 * (n >> 16) + 0.587 * ((n >> 8) & 255) + 0.114 * (n & 255);
      s += `<g${id}><rect x="${r2d(x - bw / 2)}" y="${r2d(y - 11)}" width="${bw}" height="22" fill="${c}" stroke="#1b2230"/><text x="${r2d(x)}" y="${r2d(y + 4.5)}" font-size="13" font-weight="700" text-anchor="middle" fill="${lum > 140 ? '#1b2230' : '#ffffff'}">${xmlEsc(names[i])}</text></g>`;
    } else s += `<g${id}><circle cx="${r2d(x)}" cy="${r2d(y)}" r="${r}" fill="${c}" stroke="#1b2230" stroke-width="1.1"/><text x="${r2d(x + 11)}" y="${r2d(y + 15)}" font-size="11.5" fill="#1b2230" stroke="#ffffff" stroke-width="3" paint-order="stroke">${xmlEsc(names[i])}</text></g>`;
  }
  return { svg: s, w, h };
}

/* ---------- susunan lembar ---------- */
function bdRowsOn() {
  const has = k => BD.list.some(v => k === 'plan' ? v.walls.length : k === 'convex' ? v.jg : k === 'jg' ? v.jg : k === 'ax' || k === 'axjg' ? v.ax : v.vga && v.vga.rows[k]);
  if (BD.opt.rows) return BD_ROWS.filter(r => BD.opt.rows.includes(r.k));
  const onlyAx = !BD.list.some(v => v.vga);
  return BD_ROWS.filter(r => has(r.k) && (r.on || (onlyAx && (r.k === 'ax' || r.k === 'axjg'))));
}
function bdBox(v) {
  const B = Geo.bboxOf([v.walls, v.ax ? v.ax.lines : []].filter(a => a.length)); if (B) return B;
  const g = v.vga; return g ? { x0: g.x0, y0: g.y0, x1: g.x0 + g.w * g.s, y1: g.y0 + g.h * g.s } : { x0: 0, y0: 0, x1: 1, y1: 1 };
}
function bdWarnings() {
  const L = BD.list, W = [], uniq = f => [...new Set(L.filter(v => v.vga).map(f))];
  const S1 = uniq(v => v.vga.s), R1 = uniq(v => String(v.vga.radius)), U = [...new Set(L.map(v => v.units))];
  if (S1.length > 1) W.push(XL(`Ukuran sel berbeda (${S1.map(s => fmt(s)).join('; ')}). Connectivity, Control, dan Through Vision tidak bisa dibandingkan langsung.`, `Cell sizes differ (${S1.map(s => fmt(s)).join('; ')}). Connectivity, Control and Through Vision are not directly comparable.`));
  if (R1.length > 1) W.push(XL(`Radius VGA berbeda (${R1.join('; ')}).`, `VGA radii differ (${R1.join('; ')}).`));
  if (U.length > 1) W.push(XL('Satuan denah berbeda, jadi skala gambarnya tidak sama.', 'Plan units differ, so the drawing scales are not the same.'));
  for (const v of L) if (v.jg) { const c = v.jg.rooms.filter((r, i) => bdNum(v.jg.convex[i]) < 0.93).map(r => r.name); if (c.length) W.push(XL(`Denah ${v.name}: ruang ${c.join(', ')} belum cembung. Untuk convex map yang ketat, centang "Ruang konveks" di panel J-graph atau pisahkan dengan "Pisahkan ruang".`, `Plan ${v.name}: space ${c.join(', ')} is not convex. For a strict convex map, tick "Convex spaces" in the J-graph panel or divide it with "Split room".`)); }
  return W;
}
/** Lembar sebagai SVG. { noParams: true } = tanpa baris parameter di bawah. */
function bdSVG(opt) {
  opt = opt || {};
  const VS = BD.list; if (!VS.length) return '';
  const O = BD.opt, rows = bdRowsOn(), lut = Geo.rampLUT(O.scheme, false, 256), bands = +O.bands || 0;
  const colT = t => { t = Math.max(0, Math.min(1, t)); if (bands) t = Math.min(bands - 1, Math.floor(t * bands)) / (bands - 1); const k = 3 * Math.round(t * 255); return [lut[k], lut[k + 1], lut[k + 2]]; };
  const boxes = VS.map(bdBox), W0 = Math.max(...boxes.map(b => b.x1 - b.x0)) || 1, H0 = Math.max(...boxes.map(b => b.y1 - b.y0)) || 1;
  const K = Math.min(230 / W0, 260 / H0);                     // piksel per satuan gambar, sama untuk semua denah
  const gr = {}; for (const kind of ['jg', 'ax']) gr[kind] = VS.map(v => { const D = v[kind === 'ax' ? 'ax' : 'jg'] && !(kind === 'ax' && v.ax.n > BD_MAX_AX) ? bdGraph(v, kind) : null; return D; });
  const rng = (lists, inv) => { const all = [].concat(...lists).filter(isFinite); return all.length ? { lo: all.reduce((a, b) => Math.min(a, b)), hi: all.reduce((a, b) => Math.max(a, b)), inv } : null; };
  const range = {}; // baris → [rentang per varian]
  for (const r of rows) {
    const per = r.re ? VS.map(v => v.vga && v.vga.rows[r.k] ? v.vga.rows[r.k].v.map(bdNum) : []) : r.k === 'jg' || r.k === 'axjg' ? gr[r.k === 'jg' ? 'jg' : 'ax'].map(D => D ? Array.from(D.G.ra) : []) : null;
    if (per) { const inv = !r.re, all = rng(per, inv); range[r.k] = O.range === 'shared' ? VS.map((_, i) => per[i].length ? all : null) : per.map(p => rng([p], inv)); }
  }
  const tOf = (x, R) => { let t = x === Infinity ? 1 : R.hi > R.lo ? (x - R.lo) / (R.hi - R.lo) : 0.5; return R.inv ? 1 - t : t; };
  const gsvg = {}; for (const [rk, kind] of [['jg', 'jg'], ['axjg', 'ax']]) if (range[rk]) gsvg[rk] = gr[kind].map((D, i) => D && D.L ? bdGraphSVG(D, { shape: kind === 'ax' ? 'box' : 'dot', col: q => range[rk][i] && isFinite(D.G.ra[q]) ? bdHex(colT(tOf(D.G.ra[q], range[rk][i]))) : '#dce0e6' }) : null);
  const cw = VS.map((v, i) => Math.max((boxes[i].x1 - boxes[i].x0) * K, 130, ...Object.values(gsvg).map(a => a[i] ? a[i].w : 0)) + 36);
  const lw = 132, head = 40, X0 = []; { let x = lw; for (const w of cw) { X0.push(x); x += w; } }
  const W = Math.round(lw + cw.reduce((a, b) => a + b, 0) + 14), out = []; let y = head;
  const legend = (x, yy, w, R, id) => { const n = bands || 40; let s = ''; for (let i = 0; i < n; i++) { const t = (i + 0.5) / n, c = bdHex(colT(R.inv ? 1 - t : t)); s += `<rect x="${r2d(x + w * i / n)}" y="${yy}" width="${r2d(w / n + 0.4)}" height="7" fill="${c}"/>`; }
    return s + `<text x="${x}" y="${yy + 18}" font-size="10" fill="#3b4252">${xmlEsc(fmt(R.lo))}</text><text x="${r2d(x + w)}" y="${yy + 18}" font-size="10" text-anchor="end" fill="#3b4252">${xmlEsc(fmt(R.hi))}</text>`; };
  VS.forEach((v, i) => out.push(`<text x="${r2d(X0[i] + cw[i] / 2)}" y="26" font-size="17" font-weight="700" text-anchor="middle">${xmlEsc(v.name)}</text>`));
  for (const r of rows) {
    const isG = r.k === 'jg' || r.k === 'axjg', hh = isG ? Math.max(60, ...(gsvg[r.k] || []).map(g => g ? g.h : 0)) : H0 * K;
    const perLeg = O.range !== 'shared' && range[r.k], rh = hh + (perLeg ? 26 : 0) + 30, words = XL(r.id, r.en).split(' '), L = [''];
    for (const w of words) { if ((L[L.length - 1] + ' ' + w).length > 17 && L[L.length - 1]) L.push(w); else L[L.length - 1] = (L[L.length - 1] + ' ' + w).trim(); }
    const ly = y + 24;
    L.forEach((t, i) => out.push(`<text x="10" y="${r2d(ly + i * 16)}" font-size="13" font-weight="600" fill="#1b2230">${xmlEsc(t)}</text>`));
    if (range[r.k] && O.range === 'shared') { const R = range[r.k].find(Boolean); if (R) out.push(legend(10, ly + L.length * 16 - 2, 104, R)); }
    if (isG) out.push(`<text x="10" y="${r2d(ly + L.length * 16 + (O.range === 'shared' ? 34 : 6))}" font-size="10" fill="#3b4252">${XL('merah = RA kecil', 'red = low RA')}</text>`);
    VS.forEach((v, i) => {
      const bx = boxes[i], pw = (bx.x1 - bx.x0) * K, ph = (bx.y1 - bx.y0) * K, ox = X0[i] + (cw[i] - pw) / 2, oy = y + 12 + (hh - ph) / 2, R = range[r.k] && range[r.k][i];
      const PX = a => r2d(ox + (a - bx.x0) * K), PY = b => r2d(oy + (bx.y1 - b) * K), none = t => out.push(`<text x="${r2d(X0[i] + cw[i] / 2)}" y="${r2d(y + 12 + hh / 2)}" font-size="12" text-anchor="middle" fill="#8a92a0">${xmlEsc(t)}</text>`);
      const path = (seg, st) => { if (!seg.length) return; let d = ''; for (let q = 0; q < seg.length; q += 4) d += `M${PX(seg[q])} ${PY(seg[q + 1])}L${PX(seg[q + 2])} ${PY(seg[q + 3])}`; out.push(`<path d="${d}" fill="none" ${st}/>`); };
      const label = (x, yy, t, st) => out.push(`<text x="${x}" y="${yy}" font-size="12" text-anchor="middle" fill="#1b2230" stroke="#ffffff" stroke-width="3" paint-order="stroke" ${st || ''}>${xmlEsc(t)}</text>`);
      const WALL = 'stroke="#111722" stroke-width="1.5" stroke-linecap="square"';
      if (isG) {
        const g = gsvg[r.k][i];
        if (g) out.push(`<g transform="translate(${r2d(X0[i] + (cw[i] - g.w) / 2)} ${r2d(y + 12 + hh - g.h)})">${g.svg}</g>`);
        else none(r.k === 'axjg' ? (v.ax ? XL(`${v.ax.n} garis: terlalu banyak untuk digambar`, `${v.ax.n} lines: too many to draw`) : XL('tidak ada garis axial', 'no axial lines')) : v.jg ? XL('ruang 1 belum dipilih', 'room 1 not chosen') : XL('ruang belum dikenali', 'rooms not detected'));
      } else if (r.k === 'plan' || r.k === 'ax') {
        path(v.other, 'stroke="#b4bbc6" stroke-width="0.7"'); path(v.walls, WALL);
        if (r.k === 'plan') { if (v.jg) v.jg.rooms.forEach(q => label(PX(q.lx), r2d(PY(q.ly) + 4), q.name)); }
        else if (v.ax) { path(v.ax.lines, 'stroke="#c0272d" stroke-width="1.6"'); if (v.ax.n <= BD_MAX_AX) for (let q = 0; q < v.ax.n; q++) { const p = bdLabelAt(v.ax.lines, q, 10 / K, v.walls); label(PX(p[0]), r2d(PY(p[1]) + 4), bdLetter(q), 'font-weight="700"'); } }
        else none(XL('tidak ada garis axial', 'no axial lines'));
      } else if (r.k === 'convex') {
        if (!v.jg) { none(XL('ruang belum dikenali', 'rooms not detected')); }
        else {
          const g = v.vga, lab = new Int32Array(g.w * g.h).fill(-1); g.cells.forEach((c, q) => { lab[c] = v.jg.label[q]; });
          path([].concat(...Geo.roomOutlines(g, lab)), 'stroke="#3b4252" stroke-width="0.9" stroke-linecap="square"');
          const m = Math.max(5 / K, g.s); path([].concat(...v.jg.doors.map(d => [d.x - d.dx * m, d.y - d.dy * m, d.x + d.dx * m, d.y + d.dy * m])), 'stroke="#000000" stroke-width="3.4"');
          v.jg.rooms.forEach(q => label(PX(q.lx), r2d(PY(q.ly) + 4), q.name));
        }
      } else {
        const A = v.vga && v.vga.rows[r.k];
        if (!A || !R) none(XL('belum dihitung', 'not computed'));
        else {
          const im = bdImage(v.vga, A.v, x => colT(tOf(x, R)));
          out.push(`<image x="${PX(im.x0)}" y="${PY(im.y1)}" width="${r2d((im.x1 - im.x0) * K)}" height="${r2d((im.y1 - im.y0) * K)}" preserveAspectRatio="none" style="image-rendering:pixelated" href="${im.url}"/>`);
          path(v.walls, 'stroke="#111722" stroke-width="1" stroke-linecap="square"');
        }
      }
      if (perLeg && R) out.push(legend(r2d(X0[i] + cw[i] / 2 - 55), r2d(y + hh + 18), 110, R));
    });
    y += rh;
  }
  y = Math.round(y);
  for (let i = 1; i < VS.length; i++) out.push(`<line x1="${r2d(X0[i])}" y1="10" x2="${r2d(X0[i])}" y2="${y - 6}" stroke="#7d8592" stroke-width="0.8"/>`);
  // batang skala + keterangan
  const len = niceNum(110 / K), px = len * K; y += 16;
  out.push(`<text x="10" y="${y - 4}" font-size="11">${xmlEsc(XL('Skala', 'Scale'))}</text><rect x="${lw}" y="${y - 10}" width="${r2d(px)}" height="6" fill="#1b2230"/><rect x="${r2d(lw + px / 2)}" y="${y - 9}" width="${r2d(px / 2 - 1)}" height="4" fill="#ffffff"/><text x="${r2d(lw + px + 8)}" y="${y - 4}" font-size="11">${xmlEsc(fmt(len) + (VS[0].units ? ' ' + VS[0].units : ''))}</text>`);
  y += 12;
  const put = (t, fs, fill) => { const max = Math.max(40, Math.floor((W - 20) / (fs * 0.53))); let s = String(t); while (s) { let c = s.length <= max ? s.length : s.lastIndexOf(' ', max); if (c < 20) c = Math.min(max, s.length); y += fs + 4; out.push(`<text x="10" y="${y}" font-size="${fs}" fill="${fill}">${xmlEsc(s.slice(0, c))}</text>`); s = s.slice(c).trim(); } };
  if (O.note.trim()) put(O.note.trim(), 12.5, '#1b2230');
  const params = bdParams(); if (!opt.noParams) { y += 4; for (const p of params) put(p, 10.5, '#3b4252'); }
  const H = Math.round(y + 14);
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" font-family="Arial, Helvetica, sans-serif" fill="#1b2230"><title>${xmlEsc(XL('Lembar perbandingan denah', 'Plan comparison sheet'))}</title><desc>${params.map(xmlEsc).join('\n')}</desc><rect width="${W}" height="${H}" fill="#ffffff"/>${out.join('\n')}</svg>`;
}
/* posisi huruf garis axial: dicoba 13 titik di sepanjang garis, di kedua sisi; dipakai yang paling jauh dari garis lain
   dan dari dinding. off = jarak huruf dari garisnya (satuan gambar). */
function bdLabelAt(L, i, off, walls) {
  const a = L.slice(4 * i, 4 * i + 4), dx = a[2] - a[0], dy = a[3] - a[1], n = Math.hypot(dx, dy) || 1; let best = -1, P = [a[0], a[1]];
  const far = (A, x, y, skip, m) => { for (let q = 0; q < A.length; q += 4) if (q !== skip) { const d = ptSegDist(x, y, A[q], A[q + 1], A[q + 2], A[q + 3])[0]; if (d < m) m = d; } return m; };
  for (let k = 0; k <= 12; k++) for (const sd of [1, -1]) {
    const f = 0.08 + 0.07 * k, x = a[0] + f * dx - sd * off * dy / n, y = a[1] + f * dy + sd * off * dx / n;
    const m = Math.min(far(L, x, y, 4 * i, 2.2 * off), walls && walls.length <= 8000 ? far(walls, x, y, -1, 2.2 * off) : 9 * off) - Math.abs(f - 0.3) * off * 0.05;
    if (m > best + 1e-9) { best = m; P = [x, y]; }
  }
  return P;
}
/* peta sel → PNG kecil (3 piksel per sel, tepi tajam) */
function bdImage(g, v, col) {
  let i0 = g.w, i1 = -1, j0 = g.h, j1 = -1;
  for (const c of g.cells) { const i = c % g.w, j = (c / g.w) | 0; if (i < i0) i0 = i; if (i > i1) i1 = i; if (j < j0) j0 = j; if (j > j1) j1 = j; }
  const w = i1 - i0 + 1, h = j1 - j0 + 1, f = w * h > 250000 ? 1 : 3, a = document.createElement('canvas'); a.width = w; a.height = h;
  const x = a.getContext('2d'), D = x.createImageData(w, h);
  g.cells.forEach((c, q) => { const p = 4 * ((j1 - ((c / g.w) | 0)) * w + (c % g.w) - i0), t = bdNum(v[q]), k = t === t ? col(t) : [200, 204, 210]; D.data[p] = k[0]; D.data[p + 1] = k[1]; D.data[p + 2] = k[2]; D.data[p + 3] = 255; });
  x.putImageData(D, 0, 0);
  const b = document.createElement('canvas'); b.width = w * f; b.height = h * f; const y = b.getContext('2d'); y.imageSmoothingEnabled = false; y.drawImage(a, 0, 0, w * f, h * f);
  return { url: b.toDataURL('image/png'), x0: g.x0 + i0 * g.s, x1: g.x0 + (i1 + 1) * g.s, y0: g.y0 + j0 * g.s, y1: g.y0 + (j1 + 1) * g.s };
}
function bdParams() {
  const O = BD.opt, P = [`${APP_NAME} ${APP_VERSION} · ${EXP_URL}`];
  for (const v of BD.list) P.push(XL('Denah ', 'Plan ') + v.name + ': ' + [v.file, v.vga && XL(`sel ${fmt(v.vga.s)} ${v.units}, ${fmtInt(v.vga.cells.length)} sel, radius ${v.vga.radius}`, `cell ${fmt(v.vga.s)} ${v.units}, ${fmtInt(v.vga.cells.length)} cells, radius ${v.vga.radius}`),
    v.jg && XL(`${v.jg.rooms.length} ruang (lebar pintu maks. ${fmt(v.jg.doorW)}; ${v.jg.merges} gabungan, ${v.jg.splits} pemisah manual)`, `${v.jg.rooms.length} spaces (max. door width ${fmt(v.jg.doorW)}; ${v.jg.merges} manual merges, ${v.jg.splits} splits)`), v.ax && XL(`${v.ax.n} garis axial, akar ${bdLetter(v.ax.root)}`, `${v.ax.n} axial lines, root ${bdLetter(v.ax.root)}`)].filter(Boolean).join('; '));
  P.push(XL('Warna: ', 'Colour: ') + (O.range === 'shared' ? XL('rentang sama untuk semua denah', 'one range for all plans') : XL('rentang min–maks setiap denah (warna tidak bisa dibandingkan antardenah)', 'min–max range per plan (colours not comparable between plans)')) + '; ' + (+O.bands ? O.bands + XL(' kelas interval sama', ' equal intervals') : XL('kontinu', 'continuous')) + '. ' + XL('Semua denah berskala sama. RA kecil = terintegrasi (Hillier & Hanson 1984).', 'All plans share one scale. Low RA = integrated (Hillier & Hanson 1984).'));
  return P.concat(bdWarnings().map(w => XL('Catatan: ', 'Note: ') + w));
}

/* ---------- ekspor ---------- */
function bdCSV() {
  const q = s => (/[",;\n]/.test(String(s)) ? '"' + String(s).replace(/"/g, '""') + '"' : s), n6 = v => (v === Infinity ? 'inf' : isFinite(v) ? String(+(+v).toPrecision(9)) : '');
  const R = bdParams().map(l => '# ' + l); R.push('plan,measure,cell_size,radius,n,mean,min,max,sd');
  for (const v of BD.list) if (v.vga) for (const [, r] of Object.entries(v.vga.rows)) {
    const a = r.v.map(bdNum).filter(isFinite), n = a.length; if (!n) continue;
    let s = 0, lo = Infinity, hi = -Infinity; for (const x of a) { s += x; if (x < lo) lo = x; if (x > hi) hi = x; }
    const m = s / n; let d = 0; for (const x of a) d += (x - m) * (x - m);
    R.push([q(v.name), q(r.name), v.vga.s, v.vga.radius, n, n6(m), n6(lo), n6(hi), n6(n > 1 ? Math.sqrt(d / (n - 1)) : NaN)].join(','));
  }
  R.push('', 'plan,graph,node,area,depth,connectivity,mean_depth,RA,RRA,integration_HH,control');
  for (const v of BD.list) for (const kind of ['jg', 'ax']) { const D = bdGraph(v, kind); if (!D) continue; const G = D.G;
    for (let i = 0; i < D.k; i++) R.push([q(v.name), kind === 'ax' ? 'axial line' : 'space', q(D.names[i]), kind === 'ax' ? '' : n6(bdNum(v.jg.rooms[i].area)), G.depth && G.depth[i] >= 0 ? G.depth[i] : '', G.conn[i], n6(G.md[i]), n6(G.ra[i]), n6(G.rra[i]), n6(G.integ[i]), n6(G.ctrl[i])].join(',')); }
  return '\ufeff' + R.join('\n') + '\n';
}
async function bdExport(kind) {
  if (!BD.list.length) { toast('Belum ada varian. Simpan denah sebagai varian dulu.', 'warn'); return; }
  const f = 'perbandingan_' + BD.list.map(v => v.name.replace(/[^\w-]+/g, '')).filter(Boolean).slice(0, 6).join('-') + '.' + kind;
  try { download(f, kind === 'csv' ? bdCSV() : kind === 'svg' ? '<?xml version="1.0" encoding="UTF-8"?>\n' + bdSVG() : await svgToPNG(bdSVG(), 3), kind === 'csv' ? 'text/csv' : kind === 'svg' ? 'image/svg+xml' : 'image/png'); toast(tr('Gambar diunduh: ') + f, 'ok'); } catch (e) { toast('Gagal mengekspor: ' + e.message, 'err'); }
}

/* ---------- dialog ---------- */
function bdUI() {
  if (!$('#bdInfo')) return;
  I18N.raw = true; try { $('#bdInfo').textContent = BD.list.length ? tr(`${BD.list.length} varian tersimpan`) + ': ' + BD.list.map(v => v.name).join(', ') : tr('Belum ada varian. Jalankan VGA dan kenali ruang, lalu simpan.'); } finally { I18N.raw = false; }
  $('#bdShow').disabled = !BD.list.length;
}
function bdOpen() { if (!BD.list.length) { toast('Belum ada varian. Jalankan analisis, lalu klik "Simpan sebagai varian" di panel 2.', 'warn', 7000); openStep('stepVGA'); return; } document.querySelectorAll('.toast').forEach(t => t.remove());   /* pesan lama menutupi judul dialog */ $('#bdModal').hidden = false; bdRender(true); }
function bdRender(side) {
  const m = $('#bdModal'); if (!m || m.hidden) return;
  if (!BD.list.length) { m.hidden = true; return; }
  const O = BD.opt, on = new Set(bdRowsOn().map(r => r.k)), E = escapeHtml, T = t => E(tr(t));
  I18N.raw = true;
  try {
    if (side !== false) $('#bdSide').innerHTML = `<div><h4>${T('Denah (kolom)')}</h4>${BD.list.map((v, i) => `<div class="bdvar" data-i="${i}"><div class="row"><input type="text" maxlength="24" data-a="name" value="${E(v.name)}" aria-label="${T('Nama varian')}"><button class="btn sm" data-a="up" title="${T('Geser ke kiri')}" ${i ? '' : 'disabled'}>◀</button><button class="btn sm" data-a="dn" title="${T('Geser ke kanan')}" ${i < BD.list.length - 1 ? '' : 'disabled'}>▶</button><button class="btn sm" data-a="del" title="${T('Hapus varian')}">✕</button></div><small>${E(v.file || '–')}${v.vga ? ` · ${T('sel')} ${fmt(v.vga.s)} · ${fmtInt(v.vga.cells.length)}` : ''}</small>
      ${v.ax && v.ax.n <= BD_MAX_AX ? `<div class="row"><small>${T('Akar J-graph garis')}</small><select data-a="root">${Array.from({ length: v.ax.n }, (_, q) => `<option value="${q}" ${q === v.ax.root ? 'selected' : ''}>${bdLetter(q)}</option>`).join('')}</select></div>` : ''}</div>`).join('')}</div>
      <div><h4>${T('Baris')}</h4><div class="bdrows">${BD_ROWS.map(r => `<label class="chk"><input type="checkbox" data-row="${r.k}" ${on.has(r.k) ? 'checked' : ''}> ${E(XL(r.id, r.en))}</label>`).join('')}</div></div>
      <div><h4>${T('Warna')}</h4><div class="row"><select id="bdRange"><option value="shared">${T('Rentang sama untuk semua denah')}</option><option value="each">${T('Rentang per denah')}</option></select></div>
      <div class="row"><select id="bdBands"><option value="10">${T('10 kelas')}</option><option value="0">${T('Kontinu')}</option></select><select id="bdScheme">${Object.entries(Geo.SCHEMES).filter(([k]) => k !== 'axman').map(([k, s]) => `<option value="${k}">${E(tr(s.name))}</option>`).join('')}</select></div></div>
      <div><h4>${T('Keterangan di bawah gambar')}</h4><input type="text" id="bdNote" style="width:100%" maxlength="300" placeholder="${T('mis. H = hall; K = dapur; L = ruang keluarga')}" value="${E(O.note)}"></div>
      <div id="bdWarn"></div>
      <div class="btnrow"><button class="btn sm accent" data-x="png">⬇ PNG</button><button class="btn sm" data-x="svg">⬇ SVG</button><button class="btn sm" data-x="csv">📄 CSV</button></div>`;
    if (side !== false) { $('#bdRange').value = O.range; $('#bdBands').value = String(O.bands); $('#bdScheme').value = O.scheme; }
    const w = bdWarnings(); $('#bdWarn').innerHTML = w.length ? `<div class="bdwarn">${w.map(E).join('<br>')}</div>` : '';
    $('#bdFig').innerHTML = bdSVG();
  } finally { I18N.raw = false; }
}
(function bdInit() {
  if (!$('#bdModal')) return;
  $('#bdSave').onclick = bdSave; $('#bdShow').onclick = bdOpen; $('#bdClose').onclick = () => { $('#bdModal').hidden = true; };
  $('#bdModal').addEventListener('keydown', e => { if (e.key === 'Escape') { e.stopPropagation(); $('#bdModal').hidden = true; } });
  const side = $('#bdSide');
  side.addEventListener('click', async e => {
    const x = e.target.closest('[data-x]'); if (x) { bdExport(x.dataset.x); return; }
    const b = e.target.closest('button[data-a]'); if (!b) return; const i = +b.closest('.bdvar').dataset.i, L = BD.list, a = b.dataset.a;
    if (a === 'del') { const nm = L[i].name; if (!(await ask('Hapus varian', tr(`Varian "${escapeHtml(nm)}" akan dihapus dari lembar. Denah aslinya tidak berubah.`), [{ label: 'Batal', value: null }, { label: 'Hapus', value: 'ok', kind: 'primary' }]))) return; L.splice(i, 1); }
    else { const j = a === 'up' ? i - 1 : i + 1; if (j < 0 || j >= L.length) return; [L[i], L[j]] = [L[j], L[i]]; }
    BD.rev++; bdUI(); bdRender();
  });
  side.addEventListener('change', e => {
    const t = e.target, O = BD.opt;
    if (t.dataset.row) { const on = new Set(bdRowsOn().map(r => r.k)); if (t.checked) on.add(t.dataset.row); else on.delete(t.dataset.row); O.rows = [...on]; }
    else if (t.dataset.a) { const v = BD.list[+t.closest('.bdvar').dataset.i]; if (t.dataset.a === 'name') { const n = t.value.trim(); if (n) v.name = n; else t.value = v.name; } else if (t.dataset.a === 'root') v.ax.root = +t.value; BD.rev++; bdUI(); }
    else if (t.id === 'bdRange') O.range = t.value; else if (t.id === 'bdBands') O.bands = +t.value; else if (t.id === 'bdScheme') O.scheme = t.value; else if (t.id === 'bdNote') O.note = t.value;
    bdRender(false);
  });
  bdUI();
})();
INFO.bdSheet = ['Lembar perbandingan denah', `<p><b>Singkatnya:</b> beberapa denah disandingkan dalam satu gambar. Kolom = denah, baris = jenis analisis.</p>
<ol><li>Buka denah pertama, isi ruang, centang <b>Through Vision</b>, lalu jalankan VGA.</li><li>Klik <b>Kenali ruang</b>, beri nama ruang, dan pilih ruang nomor 1.</li><li>Isi nama varian, klik <b>Simpan sebagai varian</b>.</li><li>Buka denah berikutnya dan ulangi. Varian yang sudah disimpan tidak hilang.</li><li>Klik <b>Buka lembar perbandingan</b>.</li></ol>
<p><b>Supaya perbandingannya sah:</b> pakai ukuran sel dan radius yang sama untuk semua denah. Semua denah digambar dengan skala yang sama.</p>
<p><b>Convex map</b> dibuat dari ruang yang dikenali otomatis. Ruang berbentuk L belum cembung; pisahkan dengan <b>Pisahkan ruang</b> bila perlu. Tanda hitam tebal = pintu atau bukaan.</p>
<p><b>RA</b> (Relative Asymmetry) = 2(MD − 1)/(k − 2). RA kecil = ruang terintegrasi, karena itu warnanya merah (Hillier &amp; Hanson 1984).</p>
<p>Varian ikut tersimpan di file proyek. Tidak ada denah yang dikirim ke server.</p>`];
