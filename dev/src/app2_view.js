/* =====================================================================
 * bagian 2: tampilan peta, warna, interaksi
 * ===================================================================== */
const cv = $('#map');
const gx = cv.getContext('2d');
let CW = 0, CH = 0, DPR = 1, drawPending = false;
const mouse = { sx: 0, sy: 0, wx: 0, wy: 0, inside: false, snap: null };

function requestDraw() {
  if (drawPending) return;
  drawPending = true;
  requestAnimationFrame(() => { drawPending = false; draw(); });
}
function resize() {
  const r = cv.parentElement.getBoundingClientRect();
  DPR = window.devicePixelRatio || 1; CW = r.width; CH = r.height;
  cv.width = Math.max(1, Math.round(CW * DPR)); cv.height = Math.max(1, Math.round(CH * DPR));
  cv.style.width = CW + 'px'; cv.style.height = CH + 'px';
  requestDraw();
}
const toWX = sx => compareActive() ? ((sx % (CW / 2)) - CW / 4) / S.view.k + S.view.cx : (sx - CW / 2) / S.view.k + S.view.cx;
const toWY = sy => (CH / 2 - sy) / S.view.k + S.view.cy;
function makeT(W, H, view) {
  const k = view.k, cx = view.cx, cy = view.cy;
  return { W, H, k, X: x => (x - cx) * k + W / 2, Y: y => H / 2 - (y - cy) * k, wx0: cx - W / 2 / k, wx1: cx + W / 2 / k, wy0: cy - H / 2 / k, wy1: cy + H / 2 / k };
}
function contentBBox() {
  const arrs = S.layers.filter(l => l.visible).map(l => l.segs);
  if (S.axial) arrs.push(S.axial.lines);
  if (S.seg) arrs.push(S.seg.segs);
  return Geo.bboxOf(arrs);
}
/* lebar satu panel peta: separuh kanvas saat tampilan Bandingkan (berdampingan) aktif (1.21.0) */
function paneW() { return compareActive() ? CW / 2 : CW; }
/* skala "paskan" untuk isi sekarang (dipakai batas zoom); null bila belum ada isi */
function fitK() {
  const bb = contentBBox(); if (!bb) return null;
  const w = Math.max(bb.x1 - bb.x0, 1e-6), h = Math.max(bb.y1 - bb.y0, 1e-6), pad = 60;
  return Math.min((Math.max(paneW(), 2 * pad + 1) - 2 * pad) / w, (Math.max(CH, 2 * pad + 1) - 2 * pad) / h) || 1;
}
function zoomFit() {
  const bb = contentBBox();
  if (!bb) { S.view = { cx: 0, cy: 0, k: 1 }; requestDraw(); return; }
  S.view.k = fitK();
  S.view.cx = (bb.x0 + bb.x1) / 2; S.view.cy = (bb.y0 + bb.y1) / 2;
  requestDraw();
}

/* ---------- pewarnaan ---------- */
function attrStats(vals) {
  let n = 0, sum = 0, sq = 0, mn = Infinity, mx = -Infinity;
  for (let i = 0; i < vals.length; i++) { const v = vals[i]; if (!isFinite(v)) continue; n++; sum += v; sq += v * v; if (v < mn) mn = v; if (v > mx) mx = v; }
  const mean = n ? sum / n : NaN;
  return { n, min: n ? mn : NaN, max: n ? mx : NaN, mean, std: n ? Math.sqrt(Math.max(0, sq / n - mean * mean)) : NaN, total: vals.length };
}
function getStats(M, name) {
  M.statCache = M.statCache || new Map();
  if (!M.statCache.has(name)) M.statCache.set(name, attrStats(M.attrs.get(name)));
  return M.statCache.get(name);
}
/* kembalikan fungsi v -> indeks LUT (0..255) atau -1 untuk tanpa nilai */
function makeColorizer(M, d) {
  const vals = M.attrs.get(d.attr);
  const st = getStats(M, d.attr);
  const sc = Geo.SCHEMES[d.scheme] || Geo.SCHEMES.spectral;
  const lo = d.auto ? st.min : d.min, hi = d.auto ? st.max : d.max;
  let bands = d.mode === 'continuous' ? (sc.bands || 0) : Math.max(2, d.classes | 0);
  let breaks = null, fnIncl = false;
  if (d.mode === 'jenks') {
    M.jenksCache = M.jenksCache || new Map();
    const key = d.attr + '|' + bands + '|' + (M.statCache && M.statCache.has(d.attr) ? 'c' : '');
    if (!M.jenksCache.has(key)) { const arr = []; for (let i = 0; i < vals.length; i++) if (isFinite(vals[i])) arr.push(vals[i]); M.jenksCache.set(key, Geo.Stat.jenks(arr, bands)); }
    const jb = M.jenksCache.get(key);
    breaks = jb.slice(0, -1); fnIncl = true; bands = jb.length || 1;
  } else if (d.mode === 'quantile') {
    const arr = []; for (let i = 0; i < vals.length; i++) if (isFinite(vals[i])) arr.push(vals[i]);
    arr.sort((a, b) => a - b);
    breaks = [];
    for (let c = 1; c < bands; c++) breaks.push(arr[Math.min(arr.length - 1, Math.floor(arr.length * c / bands))]);
  }
  const fn = (v) => {
    if (!isFinite(v)) return -1;
    let t;
    if (breaks) {
      let c = 0; while (c < breaks.length && (fnIncl ? v > breaks[c] : v >= breaks[c])) c++;
      t = bands > 1 ? c / (bands - 1) : 0.5;
    } else {
      t = hi > lo ? (v - lo) / (hi - lo) : 0.5;
      t = t < 0 ? 0 : t > 1 ? 1 : t;
      if (bands) { const c = Math.min(bands - 1, Math.floor(t * bands)); t = bands > 1 ? c / (bands - 1) : 0.5; }
    }
    return Math.round(t * 255);
  };
  fn.lut = Geo.rampLUT(d.scheme, d.invert, 256);
  fn.lo = lo; fn.hi = hi; fn.bands = bands; fn.breaks = breaks;
  return fn;
}
const lutCss = (lut, i) => `rgb(${lut[3 * i]},${lut[3 * i + 1]},${lut[3 * i + 2]})`;
const NAN_COL = '#7d8592';

/* ---------- gambar ---------- */
function draw() {
  gx.setTransform(DPR, 0, 0, DPR, 0, 0);
  renderScene(gx, CW, CH, S.view, false);
}
function compareActive() {
  const A = S.active; if (!S.compare || !S.compare.on || A === 'plan') return false;
  const M = activeModel(); return !!(M && S.compare.attr2 && M.attrs && M.attrs.has(S.compare.attr2) && S.disp[A].attr);
}
function renderScene(g, W, H, view, exporting) {
  if (!compareActive()) { renderPane(g, W, H, view, exporting); drawOsmAttribution(g, W, H); return; }
  const hw = Math.floor(W / 2), d = S.disp[S.active], a1 = d.attr;
  for (let p = 0; p < 2; p++) {
    g.save(); g.beginPath(); g.rect(p * hw, 0, hw, H); g.clip(); g.translate(p * hw, 0);
    if (p === 1) d.attr = S.compare.attr2;
    try { renderPane(g, hw, H, view, exporting); paneTitle(g, hw, d.attr, exporting); } finally { d.attr = a1; }
    g.restore();
  }
  g.fillStyle = S.bgDark ? '#3a4150' : '#c9d0db'; g.fillRect(hw - 1, 0, 2, H);
  drawOsmAttribution(g, W, H);
}
function paneTitle(g, W, name, exporting) {
  const sc = exporting ? 2 : 1;
  g.save(); g.font = `600 ${12 * sc}px ` + getComputedStyle(document.body).fontFamily;
  const w = g.measureText(name).width + 16 * sc;
  /* di layar: di bawah tab Denah/VGA/Axial/Segmen agar tidak tertutup */
  const y0 = exporting ? 8 * sc : 52;
  g.fillStyle = 'rgba(255,255,255,.92)'; g.fillRect(8 * sc, y0, w, 22 * sc);
  g.fillStyle = '#1b2230'; g.textBaseline = 'middle'; g.fillText(name, 16 * sc, y0 + 11 * sc);
  g.restore();
}
function renderPane(g, W, H, view, exporting) {
  const T = makeT(W, H, view);
  const dark = S.bgDark;
  g.fillStyle = dark ? '#12151c' : '#ffffff';
  g.fillRect(0, 0, W, H);
  drawBasemap(g, T, exporting);
  const A = S.active;
  if (A === 'vga' && S.vga) drawVGA(g, T, exporting);
  if (A === 'plan') drawLayers(g, T, 'plan');
  else if (A === 'vga') drawLayers(g, T, 'over');
  else drawLayers(g, T, 'under');
  if (A === 'axial' && S.axial) drawLines(g, T, S.axial, 'axial');
  if (A === 'seg' && S.seg) drawLines(g, T, S.seg, 'seg');
  { const Mv = A === 'seg' ? S.seg : A === 'axial' ? S.axial : A === 'vga' ? S.vga : null;
    if (Mv && Mv.attrs) { drawValueLabels(g, T, Mv, S.disp[A]); if (A !== 'vga') drawGates(g, T, Mv); } }
  if (S.iso && !S.isoHide) drawIso(g, T);
  if (typeof jgDraw === 'function') jgDraw(g, T, exporting);
  if (typeof drawIsoPath === 'function') drawIsoPath(g, T, exporting);
  drawLinks(g, T);
  if (typeof netDraw === 'function') netDraw(g, T, exporting);
  if (typeof scDraw === 'function') scDraw(g, T, exporting);
  if (typeof exDraw === 'function') exDraw(g, T);   // cincin kedalaman "Jelaskan nilai ini" (app24)
  if (typeof vmDraw === 'function') vmDraw(g, T, exporting);   // pasangan gabung antarlantai (app35)
  drawSelection(g, T);
  if (S.agents && A === 'vga') drawAgents(g, T);
  if (!exporting) { drawDraft(g, T); drawRubber(g); }
}
function fgColor() { return S.bgDark ? '#e6ebf2' : '#1b2230'; }
function layerStroke(L) {
  if (L.color === LAYER_COLORS[0] || L.color === '#e8eef7') return fgColor();
  return L.color;
}
function strokeSegs(g, T, segs, cull) {
  g.beginPath();
  const { wx0, wx1, wy0, wy1 } = T;
  for (let k = 0; k < segs.length; k += 4) {
    const a = segs[k], b = segs[k + 1], c = segs[k + 2], d = segs[k + 3];
    if (cull && ((a < wx0 && c < wx0) || (a > wx1 && c > wx1) || (b < wy0 && d < wy0) || (b > wy1 && d > wy1))) continue;
    g.moveTo(T.X(a), T.Y(b)); g.lineTo(T.X(c), T.Y(d));
  }
  g.stroke();
}
function drawLayers(g, T, mode) {
  g.lineCap = 'round';
  for (const L of S.layers) {
    if (!L.visible) continue;
    if (mode !== 'plan' && L.role !== 'wall') continue;
    if (mode === 'plan') {
      g.globalAlpha = L.role === 'ignore' ? 0.3 : 1;
      g.strokeStyle = layerStroke(L);
      g.lineWidth = L.role === 'axial' ? (L.added ? 2.6 : 1.6) : 1.2;
      if (typeof drawPathHalo === 'function' && L.role === 'axial') { drawPathHalo(g, T, L); g.globalAlpha = 1; }
    } else {
      g.globalAlpha = mode === 'over' ? 0.95 : 0.25;
      g.strokeStyle = fgColor();
      g.lineWidth = mode === 'over' ? 1.3 : 1;
    }
    strokeSegs(g, T, L.segs, true);
  }
  g.globalAlpha = 1;
}
function drawVGA(g, T) {
  const V = S.vga, G = V.grid;
  const img = vgaImage();
  g.imageSmoothingEnabled = false;
  const x = T.X(G.x0), y = T.Y(G.y0 + G.h * G.s);
  g.drawImage(img, x, y, G.w * G.s * T.k, G.h * G.s * T.k);
  // garis grid saat diperbesar
  const px = G.s * T.k;
  if (px >= 9 && !S.disp.vga.attr) {
    g.strokeStyle = S.bgDark ? 'rgba(255,255,255,.08)' : 'rgba(0,0,0,.08)';
    g.lineWidth = 1; g.beginPath();
    const i0 = Math.max(0, Math.floor((T.wx0 - G.x0) / G.s)), i1 = Math.min(G.w, Math.ceil((T.wx1 - G.x0) / G.s));
    const j0 = Math.max(0, Math.floor((T.wy0 - G.y0) / G.s)), j1 = Math.min(G.h, Math.ceil((T.wy1 - G.y0) / G.s));
    for (let i = i0; i <= i1; i++) { const X = Math.round(T.X(G.x0 + i * G.s)) + .5; g.moveTo(X, T.Y(G.y0 + j0 * G.s)); g.lineTo(X, T.Y(G.y0 + j1 * G.s)); }
    for (let j = j0; j <= j1; j++) { const Y = Math.round(T.Y(G.y0 + j * G.s)) + .5; g.moveTo(T.X(G.x0 + i0 * G.s), Y); g.lineTo(T.X(G.x0 + i1 * G.s), Y); }
    g.stroke();
  }
}
function vgaImage() {
  const V = S.vga, d = S.disp.vga, G = V.grid;
  const key = [V.version, d.attr, d.scheme, d.mode, d.classes, d.auto, d.min, d.max, d.invert, S.bgDark, d.hideNaN].join('|');
  if (!V.imgKey) V.imgCache = new Map(); // setAttr mengosongkan imgKey → buang cache
  V.imgCache = V.imgCache || new Map();
  if (V.imgCache.has(key)) { V.imgKey = key; return V.imgCache.get(key); }
  V.img = document.createElement('canvas'); V.img.width = G.w; V.img.height = G.h;
  const c2 = V.img.getContext('2d');
  const id = c2.createImageData(G.w, G.h), px = id.data;
  const vals = d.attr && V.attrs.get(d.attr);
  const col = vals ? makeColorizer(V, d) : null;
  const nan = [125, 133, 146];
  for (let j = 0; j < G.h; j++) {
    const row = (G.h - 1 - j) * G.w;
    for (let i = 0; i < G.w; i++) {
      const c = j * G.w + i, o = 4 * (row + i);
      if (V.filled[c]) {
        if (col) {
          const f = V.cellIdx ? V.cellIdx[c] : -1;
          const li = f >= 0 ? col(vals[f]) : -1;
          if (li < 0) { px[o] = nan[0]; px[o + 1] = nan[1]; px[o + 2] = nan[2]; px[o + 3] = d.hideNaN ? 0 : 255; }
          else { px[o] = col.lut[3 * li]; px[o + 1] = col.lut[3 * li + 1]; px[o + 2] = col.lut[3 * li + 2]; px[o + 3] = 255; }
        } else { px[o] = 46; px[o + 1] = 150; px[o + 2] = 160; px[o + 3] = 200; }
      } else if (V.blocked[c] && !col) { px[o] = 230; px[o + 1] = 80; px[o + 2] = 80; px[o + 3] = 55; }
    }
  }
  c2.putImageData(id, 0, 0);
  V.imgKey = key;
  if (V.imgCache.size > 3) V.imgCache.delete(V.imgCache.keys().next().value);
  V.imgCache.set(key, V.img);
  return V.img;
}
function lineOrder(M, attr) {
  M.orderCache = M.orderCache || new Map();
  if (!M.orderCache.has(attr)) {
    const v = M.attrs.get(attr), n = v.length;
    const idx = Array.from({ length: n }, (_, i) => i);
    idx.sort((a, b) => (isFinite(v[a]) ? v[a] : -Infinity) - (isFinite(v[b]) ? v[b] : -Infinity));
    M.orderCache.set(attr, Int32Array.from(idx));
  }
  return M.orderCache.get(attr);
}
function drawLines(g, T, M, kind) {
  const d = S.disp[kind], L = kind === 'axial' ? M.lines : M.segs;
  const vals = d.attr && M.attrs.get(d.attr);
  g.lineCap = 'round';
  g.lineWidth = d.lw;
  if (!vals) { g.strokeStyle = S.bgDark ? '#f0f3f8' : '#1b2230'; strokeSegs(g, T, L, true); return; }
  const col = makeColorizer(M, d), order = lineOrder(M, d.attr);
  let curI = -2;
  g.beginPath();
  for (let q = 0; q < order.length; q++) {
    const i = order[q], li = col(vals[i]);
    if (li < 0 && d.hideNaN) continue;
    if (li !== curI) {
      if (curI !== -2) g.stroke();
      g.beginPath(); curI = li;
      g.strokeStyle = li < 0 ? NAN_COL : lutCss(col.lut, li);
    }
    g.moveTo(T.X(L[4 * i]), T.Y(L[4 * i + 1])); g.lineTo(T.X(L[4 * i + 2]), T.Y(L[4 * i + 3]));
  }
  g.stroke();
}
function drawIso(g, T) {
  const I = S.iso;
  g.beginPath();
  I.pts.forEach((p, i) => i ? g.lineTo(T.X(p[0]), T.Y(p[1])) : g.moveTo(T.X(p[0]), T.Y(p[1])));
  g.closePath();
  g.fillStyle = 'rgba(255,179,64,.28)'; g.fill();
  g.strokeStyle = '#ffb340'; g.lineWidth = 1.5; g.stroke();
  g.fillStyle = '#ff7a00';
  g.beginPath(); g.arc(T.X(I.px), T.Y(I.py), 5, 0, 7); g.fill();
  g.strokeStyle = '#fff'; g.lineWidth = 1.5; g.stroke();
  // centroid (drift)
  g.strokeStyle = '#ffb340'; g.setLineDash([4, 3]);
  g.beginPath(); g.moveTo(T.X(I.px), T.Y(I.py)); g.lineTo(T.X(I.centroid[0]), T.Y(I.centroid[1])); g.stroke(); g.setLineDash([]);
}
function drawSelection(g, T) {
  const A = S.active;
  g.strokeStyle = '#ff8a00'; g.fillStyle = 'rgba(255,138,0,.9)';
  if (A === 'plan' && S.planSel.size) {
    g.lineWidth = 4; g.beginPath();
    for (const key of S.planSel) {
      const [id, k] = key.split(':').map(Number); const L = S.layers.find(l => l.id === id);
      if (!L) continue;
      g.moveTo(T.X(L.segs[k]), T.Y(L.segs[k + 1])); g.lineTo(T.X(L.segs[k + 2]), T.Y(L.segs[k + 3]));
    }
    g.stroke();
  }
  if (!S.sel.size) return;
  if (A === 'vga' && S.vga && S.vga.cellGrid) {
    const G = S.vga.grid, s = G.s * T.k;
    g.lineWidth = Math.max(1, Math.min(2, s / 6));
    for (const f of S.sel) {
      const c = S.vga.cellGrid[f], i = c % G.w, j = (c / G.w) | 0;
      const x = T.X(G.x0 + i * G.s), y = T.Y(G.y0 + (j + 1) * G.s);
      if (s < 4) g.fillRect(x, y, Math.max(2, s), Math.max(2, s)); else g.strokeRect(x + .5, y + .5, s - 1, s - 1);
    }
  } else if ((A === 'axial' && S.axial) || (A === 'seg' && S.seg)) {
    const Ls = A === 'axial' ? S.axial.lines : S.seg.segs;
    g.lineWidth = S.disp[A].lw + 4; g.globalAlpha = .9; g.beginPath();
    for (const i of S.sel) { g.moveTo(T.X(Ls[4 * i]), T.Y(Ls[4 * i + 1])); g.lineTo(T.X(Ls[4 * i + 2]), T.Y(Ls[4 * i + 3])); }
    g.stroke(); g.globalAlpha = 1;
  }
}
function drawDraft(g, T) {
  if (typeof drawPathDraft === 'function') drawPathDraft(g, T);   // garis sirkulasi tambahan (app21_sirkulasi.js)
  if (S.draft && S.draft.kind !== 'path' && S.draft.pts.length) {
    const p = S.draft.pts;
    g.strokeStyle = S.draft.kind === 'wall' ? '#4cc9f0' : '#ff6b6b'; g.lineWidth = 2; g.setLineDash([6, 4]);
    g.beginPath(); g.moveTo(T.X(p[p.length - 1][0]), T.Y(p[p.length - 1][1]));
    const m = draftPoint(); g.lineTo(T.X(m[0]), T.Y(m[1])); g.stroke(); g.setLineDash([]);
    const len = Math.hypot(m[0] - p[p.length - 1][0], m[1] - p[p.length - 1][1]);
    g.fillStyle = S.bgDark ? '#fff' : '#000'; g.font = '11px ' + getComputedStyle(document.body).fontFamily;
    g.fillText(fmt(len) + (S.units ? ' ' + S.units : ''), T.X(m[0]) + 10, T.Y(m[1]) - 10);
  }
  if (mouse.snap && (S.tool === 'drawWall' || S.tool === 'drawAxial')) {
    g.strokeStyle = '#ffd166'; g.lineWidth = 2;
    g.strokeRect(T.X(mouse.snap[0]) - 5, T.Y(mouse.snap[1]) - 5, 10, 10);
  }
}
let rubber = null;
function drawRubber(g) {
  if (!rubber) return;
  g.strokeStyle = '#ff8a00'; g.setLineDash([5, 4]); g.lineWidth = 1.2;
  g.strokeRect(Math.min(rubber.x0, rubber.x1), Math.min(rubber.y0, rubber.y1), Math.abs(rubber.x1 - rubber.x0), Math.abs(rubber.y1 - rubber.y0));
  g.setLineDash([]);
}

/* ---------- tab peta ---------- */
function setActive(m) {
  if (m !== 'plan' && !S.layers.length) { toast('Buka denah terlebih dahulu (tombol "Buka file" atau menu "Contoh").'); return; }
  if (m === 'vga' && !S.vga && !ensureGrid()) return;
  if ((m === 'axial' && !S.axial) || (m === 'seg' && !S.seg)) { toast(m === 'axial' ? 'Belum ada peta Axial. Klik "Jalankan analisis axial" di panel kiri (langkah 3).' : 'Belum ada peta Segmen. Klik "Jalankan analisis segmen" di panel kiri (langkah 4).', 'warn'); openStep(m === 'axial' ? 'stepAxial' : 'stepSeg'); return; }
  if (m === 'vga' && S.active !== 'vga' && !countFilled()) setTimeout(() => toast('Peta VGA: grid sudah siap. Klik "Isi ruang" lalu klik di dalam denah.'), 0);
  if (S.active !== m) { S.sel.clear(); }
  S.active = m;
  refreshAll();
}

/* ---------- alat ---------- */
const HINTS = {
  select: 'Klik elemen untuk melihat nilai · Shift+klik menambah · Shift+seret untuk pilih area · seret untuk menggeser · roda mouse untuk zoom',
  pan: 'Seret untuk menggeser peta · roda mouse untuk zoom',
  fill: 'Klik di DALAM ruang untuk mengisi sel grid. Klik beberapa ruang terpisah bila perlu.',
  isovist: 'Klik titik mana pun untuk melihat isovist (bidang pandang) dari titik itu.',
  isopath: 'Klik titik AWAL, lalu titik-titik JELAJAH. Klik ganda atau Enter = titik AKHIR · Backspace = hapus titik terakhir · Esc = batal.',
  drawWall: 'Klik untuk menambah titik dinding · klik ganda / Enter untuk selesai · Shift = kunci 45°',
  drawAxial: 'Klik titik awal lalu titik akhir garis axial · Shift = kunci 45° · garis harus saling bersentuhan/berpotongan',
  drawPath: 'Garis sirkulasi: klik titik demi titik mengikuti jalan/gang · ● = menempel di ujung jalan, ◆ = menempel di badan jalan · klik ganda/Enter = selesai · Backspace = hapus titik · Esc = batal',
  gate: 'Pasang gate: klik segmen jalan tempat pengamatan (titik hitung). Nomor G1, G2, … diberikan otomatis. Klik gate yang ada untuk menghapusnya.',
  allline: 'All-line map: klik satu titik di ruang terbuka (di dalam denah) sebagai benih. Garis dibuat melalui semua pasangan sudut dinding yang saling terlihat. Esc = batal.',
  vmerge: 'Hubungkan lantai: klik sel tangga/lift di satu lantai, lalu sel tangga/lift di lantai lain. Klik ujung pasangan yang ada untuk menghapusnya. Esc = batal.',
  link: 'Link/Unlink: klik garis axial pertama, lalu garis kedua. Berpotongan → unlink (lingkaran merah); tidak berpotongan → link (garis hijau). Ulangi pada pasangan yang sama untuk membatalkan. Esc = batal.'
};
function setTool(t) {
  const prevTool = S.tool;
  if (S.draft && t !== S.tool) finishDraft();
  if (prevTool === 'isopath' && t !== 'isopath' && typeof IA !== 'undefined' && IA.building) iaFinish(true);
  if (t === 'isopath' && (typeof iaReady !== 'function' || !iaReady())) t = 'select';
  if (t === 'isopath' && S.active !== 'plan' && S.active !== 'vga') setActive(S.vga ? 'vga' : 'plan');
  if (t === 'drawPath' && !S.layers.some(L => L.role === 'axial')) { toast('Garis sirkulasi ditambahkan pada jaringan jalan yang sudah ada. Sisipkan peta OSM atau buka DXF jalan terlebih dahulu.', 'warn', 8000); t = 'select'; }
  if (t !== 'select' && t !== 'pan' && !S.layers.length && t !== 'drawWall' && t !== 'drawAxial' && t !== 'gate') { toast('Buka denah terlebih dahulu (tombol "Buka file" atau menu "Contoh").'); t = 'select'; }
  S.tool = t;
  if (t === 'fill') { if (!ensureGrid()) { S.tool = 'select'; } else { if (S.active !== 'vga') setActive('vga'); openStep('stepVGA'); } }
  if ((t === 'drawWall' || t === 'drawAxial' || t === 'drawPath') && S.active !== 'plan') setActive('plan');
  if (t !== 'drawPath' && prevTool === 'drawPath') mouse.snap = null;
  if (t === 'link' && prevTool !== 'link') { S.linkPick = null; if (S.active === 'vga') setActive(S.axial ? 'axial' : 'plan'); openStep('stepAxial'); }
  if (t !== 'link') S.linkPick = null;
  if (t === 'vmerge' && prevTool !== 'vmerge') { if (!S.vga || countFilled() < 2) { toast('Isi ruang setiap lantai dulu (alat "Isi ruang"), lalu hubungkan tangga/lift antarlantai.', 'warn', 7000); S.tool = 'select'; } else { VM.pick = null; if (S.active !== 'vga') setActive('vga'); openStep('stepVGA'); } }
  if (t !== 'vmerge' && typeof VM !== 'undefined') VM.pick = null;
  if (t === 'gate' && prevTool !== 'gate') { if (!S.seg) { toast('Gate dipasang pada peta Segmen. Buat peta segmen dulu (tahap 1 UPM).', 'warn', 7000); S.tool = 'select'; } else if (S.active !== 'seg' && S.active !== 'axial') setActive('seg'); }
  $$('[data-tool]').forEach(b => b.classList.toggle('on', b.dataset.tool === S.tool));
  $('#hint').textContent = HINTS[S.tool] || '';
  cv.style.cursor = S.tool === 'pan' ? 'grab' : (S.tool === 'select' ? 'default' : 'crosshair');
  requestDraw();
}

/* ---------- pemilihan ---------- */
function nearestLine(arr, wx, wy, maxPx) {
  let best = -1, bd = maxPx / S.view.k;
  for (let k = 0; k < arr.length; k += 4) {
    const d = Geo.ptSegDist(wx, wy, arr[k], arr[k + 1], arr[k + 2], arr[k + 3])[0];
    if (d < bd) { bd = d; best = k; }
  }
  return best;
}
function cellAt(wx, wy) {
  const V = S.vga; if (!V) return -1;
  const G = V.grid, i = Math.floor((wx - G.x0) / G.s), j = Math.floor((wy - G.y0) / G.s);
  if (i < 0 || j < 0 || i >= G.w || j >= G.h) return -1;
  return j * G.w + i;
}
function pickAt(wx, wy, add) {
  const A = S.active;
  if (!add) { S.sel.clear(); S.planSel.clear(); }
  if (A === 'plan') {
    let best = null, bd = 7 / S.view.k;
    for (const L of S.layers) {
      if (!L.visible) continue;
      for (let k = 0; k < L.segs.length; k += 4) {
        const d = Geo.ptSegDist(wx, wy, L.segs[k], L.segs[k + 1], L.segs[k + 2], L.segs[k + 3])[0];
        if (d < bd) { bd = d; best = L.id + ':' + k; }
      }
    }
    if (best) { if (S.planSel.has(best)) S.planSel.delete(best); else S.planSel.add(best); }
    else status('Tidak ada garis di titik itu. Klik tepat pada garis untuk memilihnya.');
  } else if (A === 'vga' && S.vga && S.vga.cellIdx) {
    const c = cellAt(wx, wy); const f = c >= 0 ? S.vga.cellIdx[c] : -1;
    if (f >= 0) { if (S.sel.has(f)) S.sel.delete(f); else S.sel.add(f); }
    else status('Titik itu bukan sel VGA yang terisi.');
  } else if (A === 'vga' && S.vga && !S.vga.cellIdx) {
    status('Jalankan VGA dulu agar sel bisa dipilih dan nilainya terlihat.');
  } else if ((A === 'axial' && S.axial) || (A === 'seg' && S.seg)) {
    const arr = A === 'axial' ? S.axial.lines : S.seg.segs;
    const k = nearestLine(arr, wx, wy, 7);
    if (k >= 0) { const i = k / 4; if (S.sel.has(i)) S.sel.delete(i); else S.sel.add(i); }
    else status('Tidak ada garis di titik itu.');
  }
  refreshSelection();
}
function rectSelect(x0, y0, x1, y1) {
  const a = Math.min(x0, x1), b = Math.max(x0, x1), c = Math.min(y0, y1), d = Math.max(y0, y1);
  const A = S.active;
  if (A === 'vga' && S.vga && S.vga.cellGrid) {
    const G = S.vga.grid;
    S.vga.cellGrid.forEach((cc, f) => {
      const x = G.x0 + ((cc % G.w) + .5) * G.s, y = G.y0 + (((cc / G.w) | 0) + .5) * G.s;
      if (x >= a && x <= b && y >= c && y <= d) S.sel.add(f);
    });
  } else if (A === 'plan') {
    for (const L of S.layers) if (L.visible) for (let k = 0; k < L.segs.length; k += 4) {
      const s = L.segs;
      if (Math.min(s[k], s[k + 2]) >= a && Math.max(s[k], s[k + 2]) <= b && Math.min(s[k + 1], s[k + 3]) >= c && Math.max(s[k + 1], s[k + 3]) <= d) S.planSel.add(L.id + ':' + k);
    }
  } else {
    const M = A === 'axial' ? S.axial : S.seg; if (!M) return;
    const arr = A === 'axial' ? M.lines : M.segs;
    for (let k = 0; k < arr.length; k += 4) {
      const mx = (arr[k] + arr[k + 2]) / 2, my = (arr[k + 1] + arr[k + 3]) / 2;
      if (mx >= a && mx <= b && my >= c && my <= d) S.sel.add(k / 4);
    }
  }
  refreshSelection();
}
function deleteSelectedPlan() {
  if (!S.planSel.size) { toast('Belum ada garis terpilih. Dengan alat Pilih (V), klik garis di tab Denah, lalu tekan Delete.'); return; }
  const byLayer = new Map();
  for (const key of S.planSel) { const [id, k] = key.split(':').map(Number); if (!byLayer.has(id)) byLayer.set(id, []); byLayer.get(id).push(k); }
  const rec = [];
  let roles = new Set();
  for (const [id, ks] of byLayer) {
    const L = S.layers.find(l => l.id === id); if (!L) continue;
    ks.sort((a, b) => b - a);
    for (const k of ks) { rec.push({ id, k, seg: L.segs.slice(k, k + 4) }); L.segs.splice(k, 4); }
    roles.add(L.role);
  }
  S.undo.push({ type: 'del', rec });
  S.planSel.clear();
  roles.forEach(r => geometryChanged(r));
  toast(rec.length + ' garis dihapus. Ctrl+Z untuk membatalkan.');
  refreshAll();
}
function undo() {
  const u = S.undo.pop(); if (!u) { toast('Tidak ada yang bisa dibatalkan.'); return; }
  if (u.type === 'path') { if (typeof pathUndo === 'function') pathUndo(u); toast('Garis sirkulasi terakhir dibatalkan.'); refreshAll(); return; }
  if (u.type === 'relayer') { if (typeof pathUndo === 'function') pathUndo(u); toast('Perubahan jenis/layer garis dibatalkan.'); refreshAll(); return; }
  if (u.type === 'osmext') { if (typeof osmExtendUndo === 'function') osmExtendUndo(u); toast('Pelengkapan peta OSM dibatalkan; garis baru dihapus, gambar lama tetap.'); refreshAll(); return; }
  if (u.type === 'selconn') { if (typeof scUndo === 'function') scUndo(u); toast('Garis sambungan kelompok dibatalkan.'); refreshAll(); return; }
  if (u.type === 'netfix') { if (typeof netUndo === 'function') netUndo(u); toast('Perapian jaringan dibatalkan; layer asli dikembalikan.'); refreshAll(); return; }
  toast(u.type === 'add' ? 'Garis terakhir yang digambar dibatalkan.' : 'Penghapusan dibatalkan; garis dikembalikan.');
  if (u.type === 'add') {
    const L = S.layers.find(l => l.id === u.id); if (L) { L.segs.splice(L.segs.length - 4 * u.n, 4 * u.n); geometryChanged(L.role); }
  } else if (u.type === 'del') {
    for (let q = u.rec.length - 1; q >= 0; q--) { const r = u.rec[q]; const L = S.layers.find(l => l.id === r.id); if (L) { L.segs.splice(r.k, 0, ...r.seg); geometryChanged(L.role); } }
  }
  refreshAll();
}

/* ---------- menggambar ---------- */
function snapPoint(wx, wy) {
  let best = null, bd = 9 / S.view.k;
  for (const L of S.layers) {
    if (!L.visible) continue;
    for (let k = 0; k < L.segs.length; k += 2) {
      const d = Math.hypot(L.segs[k] - wx, L.segs[k + 1] - wy);
      if (d < bd) { bd = d; best = [L.segs[k], L.segs[k + 1]]; }
    }
  }
  return best;
}
function draftPoint(shift) {
  let p = mouse.snap ? mouse.snap.slice() : [mouse.wx, mouse.wy];
  const D = S.draft;
  if (D && D.pts.length && (shift !== undefined ? shift : mouse.shift) && !mouse.snap) {
    const q = D.pts[D.pts.length - 1], dx = p[0] - q[0], dy = p[1] - q[1];
    const a = Math.round(Math.atan2(dy, dx) / (Math.PI / 4)) * (Math.PI / 4), r = Math.hypot(dx, dy);
    p = [q[0] + r * Math.cos(a), q[1] + r * Math.sin(a)];
  }
  return p;
}
function drawLayer(kind) {
  const name = kind === 'wall' ? 'Gambar – dinding' : 'Gambar – axial';
  return layerByName(name) || addLayer(name, [], kind === 'wall' ? 'wall' : 'axial', kind === 'wall' ? '#4cc9f0' : '#ff6b6b');
}
function draftClick() {
  const kind = S.tool === 'drawWall' ? 'wall' : 'axial';
  const p = draftPoint();
  if (!S.draft) S.draft = { kind, pts: [] };
  const D = S.draft;
  if (D.pts.length) {
    const q = D.pts[D.pts.length - 1];
    if (Math.hypot(p[0] - q[0], p[1] - q[1]) * S.view.k < 2) return;
    const L = drawLayer(kind);
    L.segs.push(q[0], q[1], p[0], p[1]);
    S.undo.push({ type: 'add', id: L.id, n: 1 });
    geometryChanged(kind);
    if (kind === 'axial') { S.draft = null; refreshAll(); status(`Garis axial ditambahkan (total ${L.segs.length / 4} di layer "${L.name}"). Klik lagi untuk garis berikutnya.`); return; }
    status(`Dinding ditambahkan (total ${L.segs.length / 4} ruas). Klik titik berikutnya, klik ganda/Enter untuk selesai.`);
  } else status(kind === 'wall' ? 'Titik awal dinding dipilih. Klik titik berikutnya.' : 'Titik awal garis axial dipilih. Klik titik akhirnya.');
  D.pts.push(p);
  refreshAll();
}
function finishDraft() {
  if (S.draft && S.draft.kind === 'path' && typeof pathCommit === 'function') { pathCommit(); return; }
  if (S.draft) status('Gambar selesai.'); S.draft = null; requestDraw();
}

/* ---------- event kanvas ---------- */
const ptrs = new Map();
let drag = null, spaceDown = false;
cv.addEventListener('pointerdown', (e) => {
  cv.setPointerCapture(e.pointerId);
  ptrs.set(e.pointerId, { x: e.offsetX, y: e.offsetY });
  if (ptrs.size === 2) { drag = { pinch: true, ...pinchInfo() }; return; }
  // titik jalur isovist: seret untuk memindah, klik kanan untuk menghapus
  if (!spaceDown && (e.button === 0 || e.button === 2) && typeof iaPointAt === 'function') {
    const hp = iaPointAt(toWX(e.offsetX), toWY(e.offsetY));
    if (hp >= 0) {
      if (e.button === 2) { iaDeletePoint(hp); drag = null; return; }
      iaDragStart(hp); drag = { isoPt: hp, x0: e.offsetX, y0: e.offsetY, x: e.offsetX, y: e.offsetY, moved: false, button: 0 }; return;
    }
  }
  const panMode = e.button === 1 || e.button === 2 || S.tool === 'pan' || spaceDown;
  drag = { x0: e.offsetX, y0: e.offsetY, x: e.offsetX, y: e.offsetY, moved: false, pan: panMode, button: e.button, shift: e.shiftKey, rect: S.tool === 'select' && e.shiftKey && e.button === 0 };
  if (panMode) cv.style.cursor = 'grabbing';
});
function pinchInfo() {
  const [a, b] = Array.from(ptrs.values());
  return { d: Math.hypot(a.x - b.x, a.y - b.y), mx: (a.x + b.x) / 2, my: (a.y + b.y) / 2 };
}
cv.addEventListener('pointermove', (e) => {
  mouse.sx = e.offsetX; mouse.sy = e.offsetY; mouse.wx = toWX(e.offsetX); mouse.wy = toWY(e.offsetY); mouse.shift = e.shiftKey; mouse.inside = true;
  if (S.tool === 'isopath' && typeof IA !== 'undefined' && IA.building) requestDraw();
  if (ptrs.has(e.pointerId)) ptrs.set(e.pointerId, { x: e.offsetX, y: e.offsetY });
  if (drag && drag.pinch && ptrs.size === 2) {
    const p = pinchInfo();
    const f = p.d / drag.d;
    zoomAt(drag.mx, drag.my, f);
    S.view.cx -= (p.mx - drag.mx) / S.view.k; S.view.cy += (p.my - drag.my) / S.view.k;
    Object.assign(drag, p); requestDraw(); return;
  }
  updateCoords();
  if (S.tool === 'drawWall' || S.tool === 'drawAxial') { mouse.snap = snapPoint(mouse.wx, mouse.wy); requestDraw(); }
  else if (S.tool === 'drawPath' && !(drag && drag.moved)) { mouse.snap = pathSnap(mouse.wx, mouse.wy); requestDraw(); }
  if (drag && drag.isoPt != null) { if (Math.hypot(e.offsetX - drag.x0, e.offsetY - drag.y0) > 3) { drag.moved = true; iaDragMove(mouse.wx, mouse.wy); } return; }
  if (!drag && typeof iaHoverAt === 'function' && (IA.hover >= 0 || (S.isoPath && !IA.building))) iaHoverAt(mouse.wx, mouse.wy);
  if (!drag) return;
  const dx = e.offsetX - drag.x, dy = e.offsetY - drag.y;
  if (Math.hypot(e.offsetX - drag.x0, e.offsetY - drag.y0) > 4) drag.moved = true;
  if (drag.rect && drag.moved) { rubber = { x0: drag.x0, y0: drag.y0, x1: e.offsetX, y1: e.offsetY }; requestDraw(); }
  else if ((drag.pan || S.tool === 'select' || S.tool === 'isovist' || S.tool === 'isopath' || S.tool === 'fill' || S.tool === 'drawPath') && drag.moved) {
    S.view.cx -= dx / S.view.k; S.view.cy += dy / S.view.k; requestDraw();
    cv.style.cursor = 'grabbing';
  }
  drag.x = e.offsetX; drag.y = e.offsetY;
});
cv.addEventListener('pointerup', (e) => {
  ptrs.delete(e.pointerId);
  if (!drag) return;
  if (drag.pinch) { if (ptrs.size === 0) drag = null; return; }
  const d = drag; drag = null;
  if (d.isoPt != null) { iaDragEnd(); IA.hover = -1; iaHoverAt(toWX(e.offsetX), toWY(e.offsetY)); return; }
  setTool(S.tool); // kembalikan kursor
  if (d.rect && d.moved) {
    if (!e.shiftKey && !d.shift) { S.sel.clear(); S.planSel.clear(); }
    rectSelect(toWX(d.x0), toWY(d.y0), toWX(e.offsetX), toWY(e.offsetY));
    rubber = null; requestDraw(); return;
  }
  rubber = null;
  if (d.moved || d.button !== 0 || d.pan) { if (d.button === 2 && S.draft && !(d.moved && S.draft.kind === 'path')) finishDraft(); return; }
  const wx = toWX(e.offsetX), wy = toWY(e.offsetY);
  if (typeof JG !== 'undefined' && JG && JG.pick && jgPickAt(wx, wy)) return;   // pilih ruang 1 / gabungkan ruang (J-graph)
  switch (S.tool) {
    case 'select': pickAt(wx, wy, e.shiftKey || e.ctrlKey || e.metaKey); if (typeof scAfterPick === 'function') scAfterPick(e); break;
    case 'fill': fillAt(wx, wy); break;
    case 'isovist': isovistAt(wx, wy); break;
    case 'isopath': iaClick(wx, wy); break;
    case 'drawWall': case 'drawAxial': draftClick(); break;
    case 'drawPath': pathClick(); break;
    case 'link': linkClick(wx, wy); break;
    case 'vmerge': vmClick(wx, wy); break;
    case 'allline': alClick(wx, wy); break;
    case 'gate': gateClick(wx, wy); break;
  }
});
cv.addEventListener('pointercancel', (e) => { ptrs.delete(e.pointerId); drag = null; rubber = null; });
cv.addEventListener('dblclick', (e) => {
  if (S.draft) { finishDraft(); return; }
  if (S.tool === 'isopath' && IA.building) { iaFinish(); return; }
  if (typeof iaInsertAt === 'function' && S.isoPath && iaPointAt(toWX(e.offsetX), toWY(e.offsetY)) < 0) iaInsertAt(toWX(e.offsetX), toWY(e.offsetY));   // klik ganda pada garis jalur = sisipkan titik
});
cv.addEventListener('contextmenu', (e) => e.preventDefault());
cv.addEventListener('pointerleave', () => { $('#coords').textContent = 'x: –, y: –'; mouse.inside = false; if (S.tool === 'isopath') requestDraw(); });
/* zoom dengan titik di bawah kursor tetap di tempat.
   1.21.0: (1) pada tampilan Bandingkan, titik pusat dihitung terhadap panel tempat kursor berada (sebelumnya
   terhadap tengah seluruh kanvas, sehingga peta melompat keluar layar); (2) zoom dibatasi 1/20 sampai 20.000 ×
   skala "paskan", agar gambar tidak mengecil menjadi titik/hilang. */
const ZOOM_OUT_MAX = 20, ZOOM_IN_MAX = 20000;
function zoomAt(sx, sy, f) {
  const wx = toWX(sx), wy = toWY(sy), kf = fitK();
  let k = S.view.k * f;
  if (kf) k = Math.max(kf / ZOOM_OUT_MAX, Math.min(kf * ZOOM_IN_MAX, k));
  S.view.k = Math.max(1e-9, Math.min(1e9, k));
  const pw = paneW(), px = compareActive() ? sx % pw : sx;
  S.view.cx = wx - (px - pw / 2) / S.view.k; S.view.cy = wy - (CH / 2 - sy) / S.view.k;
}
/* roda mouse & cubit trackpad (browser mengirim cubit sebagai 'wheel' + ctrlKey).
   Laju per kejadian dibatasi: satu takik roda ≈ ×1,16; cubit mengikuti jari; gulir inersia trackpad
   (deltaY besar beruntun) tidak lagi melempar zoom terlalu jauh. */
function wheelFactor(e) {
  let dy = e.deltaMode === 1 ? e.deltaY * 33 : e.deltaMode === 2 ? e.deltaY * 400 : e.deltaY;
  if (e.ctrlKey) dy = Math.max(-25, Math.min(25, dy)) * 4;   // cubit: delta kecil → dibuat setara gulir halus
  else dy = Math.max(-100, Math.min(100, dy));
  return Math.exp(-dy * 0.0015);
}
cv.addEventListener('wheel', (e) => {
  e.preventDefault();
  zoomAt(e.offsetX, e.offsetY, wheelFactor(e));
  requestDraw();
}, { passive: false });
/* Safari (macOS) mengirim cubit trackpad sebagai gesture*, bukan wheel+ctrlKey */
let gestS = null;
cv.addEventListener('gesturestart', (e) => { e.preventDefault(); gestS = 1; });
cv.addEventListener('gesturechange', (e) => {
  e.preventDefault(); if (gestS === null || !(e.scale > 0)) return;
  const r = cv.getBoundingClientRect(), f = Math.max(0.8, Math.min(1.25, e.scale / gestS));
  zoomAt(e.clientX - r.left, e.clientY - r.top, f); gestS = e.scale; requestDraw();
});
cv.addEventListener('gestureend', (e) => { e.preventDefault(); gestS = null; });
function updateCoords() {
  let t = 'x: ' + fmt(mouse.wx, 2) + ', y: ' + fmt(mouse.wy, 2);
  if (S.active === 'vga' && S.vga && S.vga.cellIdx && S.disp.vga.attr) {
    const c = cellAt(mouse.wx, mouse.wy), f = c >= 0 ? S.vga.cellIdx[c] : -1;
    if (f >= 0) t += '  ·  ' + S.disp.vga.attr + ': ' + fmt(S.vga.attrs.get(S.disp.vga.attr)[f]);
  }
  $('#coords').textContent = t;
}
window.addEventListener('keydown', (e) => {
  const tag = (e.target.tagName || '').toLowerCase();
  if (tag === 'input' || tag === 'select' || tag === 'textarea') return;
  if (e.key === ' ') { spaceDown = true; cv.style.cursor = 'grab'; e.preventDefault(); return; }
  if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') { e.preventDefault(); undo(); return; }
  if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') { e.preventDefault(); saveProject(); return; }
  if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'p') { e.preventDefault(); reportOpen(); return; }
  if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'o') { e.preventDefault(); openFileDialog(); return; }
  if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'a') { e.preventDefault(); selectAll(); return; }
  if (e.key === 'F1') { e.preventDefault(); showHelp('mulai'); return; }
  if (e.ctrlKey || e.metaKey || e.altKey) return;
  switch (e.key) {
    case 'Escape': if (IA.building) { iaCancel(); break; } if (typeof jgCancelPick === 'function' && jgCancelPick()) break; if (S.linkPick != null) { S.linkPick = null; status('Pilihan garis dibatalkan.'); requestDraw(); break; } if (typeof pathCancel === 'function' && pathCancel()) break; if (S.draft) finishDraft(); else { S.sel.clear(); S.planSel.clear(); refreshSelection(); } if (!$('#helpModal').hidden) $('#helpModal').hidden = true; break;
    case 'Enter': if (S.draft) finishDraft(); else if (IA.building) iaFinish(); break;
    case 'Delete': case 'Backspace': if (IA.building) { iaUndo(); break; } if (e.key === 'Backspace' && typeof pathBackspace === 'function' && pathBackspace()) break; if (IA.hover >= 0 && S.isoPath && !IA.drag) { iaDeletePoint(IA.hover); break; } if (S.active === 'plan') deleteSelectedPlan(); else toast('Menghapus garis hanya bisa di tab Denah.'); break;
    case 'v': case 'V': setTool('select'); break;
    case 'h': case 'H': setTool('pan'); break;
    case 'f': case 'F': setTool('fill'); break;
    case 'i': case 'I': setTool('isovist'); break;
    case 'j': case 'J': setTool('isopath'); break;
    case 'w': case 'W': setTool('drawWall'); break;
    case 'a': case 'A': setTool('drawAxial'); break;
    case 'g': case 'G': setTool('drawPath'); break;
    case 'z': case 'Z': $('#btnFit').click(); break;
    case '1': setActive('plan'); break;
    case '2': setActive('vga'); break;
    case '3': setActive('axial'); break;
    case '4': setActive('seg'); break;
    case ']': stepAttr(1); break;
    case '[': stepAttr(-1); break;
    case '+': case '=': zoomAt(paneW() / 2, CH / 2, 1.25); requestDraw(); break;
    case '-': zoomAt(paneW() / 2, CH / 2, 0.8); requestDraw(); break;
  }
});
window.addEventListener('keyup', (e) => { if (e.key === ' ') { spaceDown = false; setTool(S.tool); } });
