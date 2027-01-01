/* =====================================================================
 * bagian 12: LAPORAN A4 (menu "Laporan")
 * Satu dokumen siap cetak / PDF berisi semua hasil analisis: peta (heatmap
 * VGA, peta axial, peta segmen), statistik & data, rumus, algoritma, scatter,
 * validasi, pembahasan metode untuk karya tulis ilmiah, kesimpulan setiap
 * analisis, dan daftar pustaka. Bahasa laporan: Indonesia atau Inggris.
 * ===================================================================== */
const RP = { lang: 'id', fig: 0, tab: 0, eq: 0, sec: 0, sub: 0, busy: false, html: '' };
const RL = (id, en) => (RP.lang === 'en' ? en : id);
const rpLoc = () => (RP.lang === 'en' ? 'en-GB' : 'id-ID');
function rpN(v, d) {
  if (v === null || v === undefined || !isFinite(v)) return '–';
  d = d === undefined ? 3 : d;
  const a = Math.abs(v);
  if (a !== 0 && (a < Math.pow(10, -d) || a >= 1e7)) { const s = v.toExponential(2); return RP.lang === 'en' ? s : s.replace('.', ','); }
  return v.toLocaleString(rpLoc(), { maximumFractionDigits: d, minimumFractionDigits: 0 });
}
const rpInt = v => (isFinite(v) ? Math.round(v).toLocaleString(rpLoc()) : '–');
function rpP(p) { if (!isFinite(p)) return '–'; return p < 0.0001 ? '&lt; ' + rpN(0.0001, 4) : rpN(p, 4); }
const rpE = s => escapeHtml(String(s));

/* ---------- statistik ---------- */
function rpStats(vals) {
  const a = []; for (let i = 0; i < vals.length; i++) if (isFinite(vals[i])) a.push(vals[i]);
  const n = a.length; if (!n) return { n: 0, total: vals.length };
  const s = Float64Array.from(a).sort();
  let sum = 0; for (const v of s) sum += v;
  const mean = sum / n; let sq = 0; for (const v of s) sq += (v - mean) * (v - mean);
  const q = f => { const pos = (n - 1) * f, lo = Math.floor(pos), hi = Math.ceil(pos); return s[lo] + (s[hi] - s[lo]) * (pos - lo); };
  return { n, total: vals.length, min: s[0], max: s[n - 1], mean, sd: n > 1 ? Math.sqrt(sq / (n - 1)) : 0, median: q(0.5), q1: q(0.25), q3: q(0.75) };
}
function rpCorr(x, y) {
  let n = 0, sx = 0, sy = 0, sxx = 0, syy = 0, sxy = 0;
  for (let i = 0; i < x.length; i++) { const a = x[i], b = y[i]; if (!isFinite(a) || !isFinite(b)) continue; n++; sx += a; sy += b; sxx += a * a; syy += b * b; sxy += a * b; }
  if (n < 3) return { n, r: NaN, r2: NaN };
  const cov = sxy - sx * sy / n, vx = sxx - sx * sx / n, vy = syy - sy * sy / n;
  const r = vx > 0 && vy > 0 ? cov / Math.sqrt(vx * vy) : NaN;
  const slope = vx > 0 ? cov / vx : NaN, icpt = (sy - slope * sx) / n;
  const t = isFinite(r) && Math.abs(r) < 1 ? r * Math.sqrt((n - 2) / (1 - r * r)) : Infinity;
  return { n, r, r2: r * r, slope, icpt, p: isFinite(t) ? Geo.Stat.pT2(t, n - 2) : 0 };
}
function rpStrength(r2) {
  if (!isFinite(r2)) return RL('tidak dapat dihitung', 'not computable');
  return r2 >= 0.5 ? RL('kuat', 'strong') : r2 >= 0.25 ? RL('sedang', 'moderate') : r2 >= 0.1 ? RL('lemah', 'weak') : RL('sangat lemah', 'very weak');
}

/* ---------- unsur dokumen ---------- */
function rpH1(t) { RP.sec++; RP.sub = 0; return `<h1 id="s${RP.sec}">${RP.sec}. ${t}</h1>`; }
function rpH2(t) { RP.sub++; return `<h2>${RP.sec}.${RP.sub} ${t}</h2>`; }
function rpEq(html, note) { RP.eq++; return `<div class="eq"><span class="eqb">${html}</span><span class="eqn">(${RP.eq})</span></div>${note ? `<p class="eqnote">${note}</p>` : ''}`; }
function rpFig(inner, cap) { RP.fig++; return `<figure>${inner}<figcaption><b>${RL('Gambar', 'Figure')} ${RP.fig}.</b> ${cap}</figcaption></figure>`; }
function rpTable(head, rows, cap, opt) {
  opt = opt || {};
  RP.tab++;
  const num = opt.num || [];
  const th = head.map((h, j) => `<th${num.includes(j) ? ' class="n"' : ''}>${h}</th>`).join('');
  const tb = rows.map(r => '<tr>' + r.map((c, j) => `<td${num.includes(j) ? ' class="n"' : ''}>${c}</td>`).join('') + '</tr>').join('');
  return `<table class="${opt.cls || ''}"><caption><b>${RL('Tabel', 'Table')} ${RP.tab}.</b> ${cap}</caption><thead><tr>${th}</tr></thead><tbody>${tb}</tbody></table>`;
}
const rpCite = (k) => `<span class="cite">${k}</span>`;

/* ---------- peta (gambar) ---------- */
const RP_MAPNAME = () => ({ vga: RL('VGA', 'VGA'), axial: RL('axial', 'axial'), seg: RL('segmen', 'segment') });
function rpMapOf(key) { return key === 'vga' ? S.vga : key === 'axial' ? S.axial : key === 'seg' ? S.seg : null; }
function rpElemXY(key, M) {
  const n = key === 'vga' ? M.n : M.N !== undefined ? M.N : (M.lines ? M.lines.length / 4 : 0);
  const X = new Float64Array(n), Y = new Float64Array(n);
  if (key === 'vga') { for (let i = 0; i < n; i++) { X[i] = M.px[i]; Y[i] = M.py[i]; } }
  else { const L = key === 'axial' ? M.lines : M.segs; for (let i = 0; i < n; i++) { X[i] = (L[4 * i] + L[4 * i + 2]) / 2; Y[i] = (L[4 * i + 1] + L[4 * i + 3]) / 2; } }
  return { n, X, Y };
}
async function rpMapImage(key, attr, W) {
  W = W || 1500;
  const bb = contentBBox(); if (!bb) return null;
  const bw = Math.max(bb.x1 - bb.x0, 1e-6), bh = Math.max(bb.y1 - bb.y0, 1e-6);
  const H = Math.round(Math.min(W * 1.05, Math.max(W * 0.45, W * bh / bw + 220)));
  const pad = 40, padB = 190;
  const k = Math.min((W - 2 * pad) / bw, (H - pad - padB) / bh);
  const view = { cx: (bb.x0 + bb.x1) / 2, cy: (bb.y0 + bb.y1) / 2 - padB / 2 / k + pad / 2 / k, k };
  const save = { active: S.active, attr: S.disp[key].attr, cmp: S.compare.on, dark: S.bgDark, sel: new Set(S.sel), psel: new Set(S.planSel), iso: S.iso, sup: IA ? IA.suppress : false };
  try {
    if (IA) IA.suppress = true;   // jalur animasi isovist tidak ikut di peta laporan VGA/axial/segmen
    S.active = key; S.disp[key].attr = attr; S.compare.on = false; S.bgDark = false; S.sel.clear(); S.planSel.clear(); S.iso = null;
    if (S.geoRef && S.basemap.on) await preloadBasemap(W, H, view);
    const c = document.createElement('canvas'); c.width = W; c.height = H;
    const g = c.getContext('2d');
    renderScene(g, W, H, view, true);
    const font = getComputedStyle(document.body).fontFamily;
    // legenda
    const lw = Math.min(620, W * 0.45), lh = 150, x = 20, y = H - lh - 20;
    g.fillStyle = 'rgba(255,255,255,.95)'; roundRect(g, x, y, lw, lh, 12); g.fill();
    g.strokeStyle = 'rgba(0,0,0,.12)'; g.lineWidth = 1; g.stroke();
    g.fillStyle = '#1b2230'; g.font = `600 24px ${font}`; g.textBaseline = 'top'; g.textAlign = 'left';
    g.fillText(attr, x + 18, y + 14);
    g.save(); g.translate(x + 14, y + 58); g.scale(2, 2); drawLegend(g, (lw - 28) / 2, 46); g.restore();
    // skala
    const target = 220 / k, len = niceNum(target), px = len * k, sx = W - px - 40, sy = H - 40;
    g.fillStyle = 'rgba(255,255,255,.95)'; roundRect(g, sx - 16, sy - 40, px + 32, 62, 10); g.fill();
    g.fillStyle = '#1b2230'; g.fillRect(sx, sy, px, 8); g.fillStyle = '#fff'; g.fillRect(sx + px / 2, sy + 1.5, px / 2 - 1.5, 5);
    g.fillStyle = '#1b2230'; g.font = `20px ${font}`; g.textAlign = 'center'; g.textBaseline = 'bottom';
    g.fillText(rpN(len, 2) + (S.units ? ' ' + S.units : ''), sx + px / 2, sy - 6);
    // arah utara (hanya bila denah bergeoreferensi: OSM/GeoJSON)
    if (S.geoRef) {
      const nx = W - 46, ny = 40;
      g.fillStyle = 'rgba(255,255,255,.95)'; g.beginPath(); g.arc(nx, ny + 14, 30, 0, 2 * Math.PI); g.fill();
      g.fillStyle = '#1b2230'; g.beginPath(); g.moveTo(nx, ny - 8); g.lineTo(nx + 11, ny + 26); g.lineTo(nx, ny + 18); g.lineTo(nx - 11, ny + 26); g.closePath(); g.fill();
      g.font = `600 16px ${font}`; g.textAlign = 'center'; g.textBaseline = 'top'; g.fillText(RL('U', 'N'), nx, ny + 28);
    }
    return { url: c.toDataURL('image/png'), w: W, h: H };
  } finally {
    S.active = save.active; S.disp[key].attr = save.attr; S.compare.on = save.cmp; S.bgDark = save.dark; S.iso = save.iso; if (IA) IA.suppress = save.sup;
    S.sel.clear(); save.sel.forEach(v => S.sel.add(v)); S.planSel.clear(); save.psel.forEach(v => S.planSel.add(v));
  }
}
async function rpMapFig(key, attr, cap) {
  const im = await rpMapImage(key, attr);
  if (!im) return '';
  return rpFig(`<img class="map" src="${im.url}" alt="${rpE(attr)}">`, cap);
}

/* ---------- scatter (SVG vektor, tajam saat dicetak) ---------- */
function rpTicks(lo, hi, n) {
  const span = hi - lo || Math.abs(hi) || 1, step0 = span / Math.max(1, n);
  const mag = Math.pow(10, Math.floor(Math.log10(step0))), f = step0 / mag;
  const step = (f < 1.5 ? 1 : f < 3 ? 2 : f < 7 ? 5 : 10) * mag;
  const out = []; for (let v = Math.ceil(lo / step) * step; v <= hi + step * 1e-9; v += step) out.push(+v.toPrecision(12));
  return out;
}
function rpScatter(x, y, o) {
  o = o || {};
  const W = o.w || 560, H = o.h || 360, L = 62, R = 14, T = 14, B = 46;
  const idx = []; for (let i = 0; i < x.length; i++) if (isFinite(x[i]) && isFinite(y[i])) idx.push(i);
  if (idx.length < 3) return '';
  let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
  for (const i of idx) { if (x[i] < x0) x0 = x[i]; if (x[i] > x1) x1 = x[i]; if (y[i] < y0) y0 = y[i]; if (y[i] > y1) y1 = y[i]; }
  if (o.square) { x0 = y0 = Math.min(x0, y0); x1 = y1 = Math.max(x1, y1); }
  const px0 = (x1 - x0) * 0.04 || 1, py0 = (y1 - y0) * 0.04 || 1; x0 -= px0; x1 += px0; y0 -= py0; y1 += py0;
  const X = v => L + (v - x0) / (x1 - x0) * (W - L - R), Y = v => H - B - (v - y0) / (y1 - y0) * (H - T - B);
  const step = Math.max(1, Math.ceil(idx.length / (o.maxPts || 3000)));
  const r = idx.length > 1500 ? 1.4 : idx.length > 300 ? 2 : 3;
  let pts = '';
  for (let k = 0; k < idx.length; k += step) { const i = idx[k]; pts += `<circle cx="${X(x[i]).toFixed(1)}" cy="${Y(y[i]).toFixed(1)}" r="${r}"/>`; }
  let ax = `<rect x="${L}" y="${T}" width="${W - L - R}" height="${H - T - B}" fill="none" stroke="#9aa3b2"/>`;
  for (const t of rpTicks(x0, x1, 6)) { if (t < x0 || t > x1) continue; ax += `<line x1="${X(t)}" x2="${X(t)}" y1="${H - B}" y2="${H - B + 5}" stroke="#9aa3b2"/><text x="${X(t)}" y="${H - B + 18}" text-anchor="middle">${rpN(t, 3)}</text>`; }
  for (const t of rpTicks(y0, y1, 5)) { if (t < y0 || t > y1) continue; ax += `<line x1="${L - 5}" x2="${L}" y1="${Y(t)}" y2="${Y(t)}" stroke="#9aa3b2"/><text x="${L - 8}" y="${Y(t) + 4}" text-anchor="end">${rpN(t, 3)}</text>`; }
  ax += `<text x="${(L + W - R) / 2}" y="${H - 8}" text-anchor="middle" class="al">${rpE(o.xl || '')}</text>`;
  ax += `<text transform="translate(14 ${(T + H - B) / 2}) rotate(-90)" text-anchor="middle" class="al">${rpE(o.yl || '')}</text>`;
  let line = '';
  const c = o.fit === false ? null : rpCorr(idx.map(i => x[i]), idx.map(i => y[i]));
  if (o.identity) line += `<line x1="${X(Math.max(x0, y0))}" y1="${Y(Math.max(x0, y0))}" x2="${X(Math.min(x1, y1))}" y2="${Y(Math.min(x1, y1))}" stroke="#7b8494" stroke-dasharray="5 4"/>`;
  if (o.zero) line += `<line x1="${L}" x2="${W - R}" y1="${Y(0)}" y2="${Y(0)}" stroke="#7b8494" stroke-dasharray="5 4"/>`;
  if (c && isFinite(c.slope) && !o.identity) line += `<line x1="${X(x0)}" y1="${Y(c.icpt + c.slope * x0)}" x2="${X(x1)}" y2="${Y(c.icpt + c.slope * x1)}" stroke="#c0392b" stroke-width="1.6"/>`;
  const lab = c && isFinite(c.r2) ? `<text x="${L + 10}" y="${T + 18}" class="r2">R² = ${rpN(c.r2, 3)} · n = ${rpInt(c.n)}${step > 1 ? ' · ' + RL('ditampilkan', 'shown') + ' ' + rpInt(Math.ceil(idx.length / step)) : ''}</text>` : '';
  return `<svg class="sc" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" xmlns="http://www.w3.org/2000/svg"><style>text{font:11px sans-serif;fill:#3b4252}.al{font-size:12px;fill:#1b2230}.r2{font-size:12px;font-weight:600;fill:#c0392b}circle{fill:#2f6fe0;fill-opacity:.55}</style>${ax}<g>${pts}</g>${line}${lab}</svg>`;
}

/* ---------- pemilihan kolom kunci ---------- */
const rpHas = (M, n) => M && M.attrs && M.attrs.has(n);
const rpFind = (M, re) => (M && M.attrNames ? M.attrNames.find(n => re.test(n)) : undefined);
const rpAll = (M, re) => (M && M.attrNames ? M.attrNames.filter(n => re.test(n)) : []);
function rpKeys(key, M) {
  const K = {};
  if (key === 'vga') {
    K.integG = rpHas(M, 'Visual Integration [HH]') ? 'Visual Integration [HH]' : rpFind(M, /^Visual Integration \[HH\]/);
    K.integL = rpFind(M, /^Visual Integration \[HH\] R\d/);
    if (K.integL === K.integG) K.integL = undefined;
    K.conn = rpHas(M, 'Connectivity') ? 'Connectivity' : undefined;
    K.clust = rpHas(M, 'Visual Clustering Coefficient') ? 'Visual Clustering Coefficient' : undefined;
    K.area = rpHas(M, 'Isovist Area') ? 'Isovist Area' : undefined;
    K.gate = rpHas(M, 'Gate Counts') ? 'Gate Counts' : undefined;
    K.steps = ['Visual Step Depth', 'Metric Step Shortest-Path Length', 'Angular Step Depth'].filter(n => rpHas(M, n));
    K.main = K.integG || K.conn || K.area || M.attrNames[0];
  } else if (key === 'axial') {
    K.integG = rpHas(M, 'Integration [HH]') ? 'Integration [HH]' : rpFind(M, /^Integration \[HH\]/);
    K.integL = rpFind(M, /^Integration \[HH\] R\d/);
    if (K.integL === K.integG) K.integL = undefined;
    K.conn = rpHas(M, 'Connectivity') ? 'Connectivity' : undefined;
    K.choice = rpHas(M, 'Choice') ? 'Choice' : rpFind(M, /^Choice/);
    K.main = K.integG || K.conn || M.attrNames[0];
  } else {
    K.nach = rpAll(M, /^NACH( |$)/); K.nain = rpAll(M, /^NAIN( |$)/);
    K.nachG = K.nach.includes('NACH') ? 'NACH' : undefined;
    K.nainG = K.nain.includes('NAIN') ? 'NAIN' : undefined;
    K.intG = rpFind(M, /^T\d+ Integration$/) || rpFind(M, /^(Angular|Topological|Metric) Mean Depth$/);
    K.intL = rpFind(M, /^T\d+ Integration R/);
    K.choiceG = rpFind(M, /^T\d+ Choice$/) || rpFind(M, /^(Topological|Metric) Choice$/);
    K.conn = rpHas(M, 'Connectivity') ? 'Connectivity' : undefined;
    K.steps = (S.runs || []).filter(r => r.type === 'segStep' && rpHas(M, r.col)).map(r => r.col).filter((v, i, a) => a.indexOf(v) === i);
    K.pred = rpAll(M, /^Prediksi /);
    K.main = K.nachG || K.nainG || K.intG || K.choiceG || M.attrNames[0];
  }
  return K;
}
/* kolom pengamatan (data lapangan) yang bisa dipakai untuk validasi eksternal */
function rpObserved(M) {
  return M.attrNames.filter(n => /(_hourly|_5min|_10min|_15min)$|count|pedmov|pejalan|observ|hitung/i.test(n) && !/Node Count|Gate Counts|^Gate_ID$|^Prediksi|^Residual|^T\d+ |^(NACH|NAIN)( |$)|Total Nodes|Step Depth/i.test(n))
    .sort((a, b) => (/_hourly$/.test(b) ? 1 : 0) - (/_hourly$/.test(a) ? 1 : 0))
    .filter(n => { const v = M.attrs.get(n); let c = 0, mn = Infinity, mx = -Infinity; for (let i = 0; i < v.length; i++) if (isFinite(v[i])) { c++; if (v[i] < mn) mn = v[i]; if (v[i] > mx) mx = v[i]; } return c >= 8 && mx > mn; });
}
function rpLastRun(type) {
  // layer analisis yang sudah dihapus tidak dilaporkan lagi
  const need = { vga: S.vga, axial: S.axial, seg: S.seg, agents: S.vga };
  if (type in need && !need[type]) return null;
  const r = (S.runs || []).filter(x => x.type === type); return r.length ? r[r.length - 1] : null;
}
function rpRadii(list, type) { return (list || []).map(r => (r > 0 ? (type === 'metric' ? rpN(r, 0) + ' m' : type === 'angular' ? rpN(r, 2) : 'R' + r) : 'n')).join(', '); }

/* ---------- lokasi kualitatif ---------- */
function rpWhere(cx, cy, bb) {
  const fx = (cx - bb.x0) / ((bb.x1 - bb.x0) || 1), fy = (cy - bb.y0) / ((bb.y1 - bb.y0) || 1);
  const h = fx < 1 / 3 ? 'W' : fx > 2 / 3 ? 'E' : 'C', v = fy < 1 / 3 ? 'S' : fy > 2 / 3 ? 'N' : 'C';
  const geo = !!S.geoRef;
  const T = geo
    ? { CC: RL('bagian tengah', 'central part'), NC: RL('bagian utara', 'northern part'), SC: RL('bagian selatan', 'southern part'), CE: RL('bagian timur', 'eastern part'), CW: RL('bagian barat', 'western part'), NE: RL('bagian timur laut', 'north-eastern part'), NW: RL('bagian barat laut', 'north-western part'), SE: RL('bagian tenggara', 'south-eastern part'), SW: RL('bagian barat daya', 'south-western part') }
    : { CC: RL('bagian tengah', 'central part'), NC: RL('bagian atas', 'upper part'), SC: RL('bagian bawah', 'lower part'), CE: RL('bagian kanan', 'right-hand part'), CW: RL('bagian kiri', 'left-hand part'), NE: RL('bagian kanan atas', 'upper-right part'), NW: RL('bagian kiri atas', 'upper-left part'), SE: RL('bagian kanan bawah', 'lower-right part'), SW: RL('bagian kiri bawah', 'lower-left part') };
  return T[v + h] || T.CC;
}
function rpTopShare(key, M, col, frac) {
  const v = M.attrs.get(col); if (!v) return null;
  const E = rpElemXY(key, M), idx = [];
  for (let i = 0; i < v.length; i++) if (isFinite(v[i])) idx.push(i);
  if (idx.length < 5) return null;
  idx.sort((a, b) => v[b] - v[a]);
  const top = idx.slice(0, Math.max(1, Math.round(idx.length * (frac || 0.1))));
  let cx = 0, cy = 0; for (const i of top) { cx += E.X[i]; cy += E.Y[i]; } cx /= top.length; cy /= top.length;
  let bx0 = Infinity, bx1 = -Infinity, by0 = Infinity, by1 = -Infinity;
  for (const i of idx) { if (E.X[i] < bx0) bx0 = E.X[i]; if (E.X[i] > bx1) bx1 = E.X[i]; if (E.Y[i] < by0) by0 = E.Y[i]; if (E.Y[i] > by1) by1 = E.Y[i]; }
  return { top, cx, cy, where: rpWhere(cx, cy, { x0: bx0, x1: bx1, y0: by0, y1: by1 }), first: top.slice(0, 5) };
}
/* efek tepi: rata-rata ukuran global di pita 10% dekat batas dibanding bagian inti */
function rpEdge(key, M, col) {
  const v = M.attrs.get(col); if (!v) return null;
  const E = rpElemXY(key, M);
  let bx0 = Infinity, bx1 = -Infinity, by0 = Infinity, by1 = -Infinity;
  for (let i = 0; i < E.n; i++) { if (!isFinite(v[i])) continue; if (E.X[i] < bx0) bx0 = E.X[i]; if (E.X[i] > bx1) bx1 = E.X[i]; if (E.Y[i] < by0) by0 = E.Y[i]; if (E.Y[i] > by1) by1 = E.Y[i]; }
  const mx = (bx1 - bx0) * 0.1, my = (by1 - by0) * 0.1;
  let se = 0, ne = 0, sc = 0, nc = 0;
  for (let i = 0; i < E.n; i++) {
    if (!isFinite(v[i])) continue;
    const edge = E.X[i] < bx0 + mx || E.X[i] > bx1 - mx || E.Y[i] < by0 + my || E.Y[i] > by1 - my;
    if (edge) { se += v[i]; ne++; } else { sc += v[i]; nc++; }
  }
  if (!ne || !nc) return null;
  return { edge: se / ne, core: sc / nc, ratio: (se / ne) / (sc / nc), ne, nc };
}

/* ---------- tabel statistik & data ---------- */
function rpStatTable(M, cols, cap) {
  const rows = cols.filter(c => M.attrs.has(c)).map(c => { const s = rpStats(M.attrs.get(c)); return [rpE(c), rpInt(s.n), rpN(s.min), rpN(s.mean), rpN(s.median), rpN(s.max), rpN(s.sd)]; });
  if (!rows.length) return '';
  return rpTable([RL('Kolom', 'Column'), 'N', 'Min', RL('Rata-rata', 'Mean'), 'Median', RL('Maks', 'Max'), RL('Simp. baku', 'SD')], rows, cap, { num: [1, 2, 3, 4, 5, 6], cls: 'small' });
}
function rpDataTable(key, M, sortCol, cols, limit, cap) {
  const v = M.attrs.get(sortCol); if (!v) return '';
  const E = rpElemXY(key, M), idx = [];
  for (let i = 0; i < E.n; i++) if (isFinite(v[i])) idx.push(i);
  idx.sort((a, b) => v[b] - v[a]);
  const take = idx.slice(0, limit);
  cols = cols.filter(c => M.attrs.has(c)).slice(0, 6);
  const head = ['Ref', 'x', 'y'].concat(cols.map(rpE));
  const rows = take.map(i => [String(i), rpN(E.X[i], 2), rpN(E.Y[i], 2)].concat(cols.map(c => rpN(M.attrs.get(c)[i], 4))));
  return rpTable(head, rows, cap + ' ' + RL(`Diurutkan menurut ${rpE(sortCol)} (tertinggi); ${rpInt(take.length)} dari ${rpInt(idx.length)} elemen. Data lengkap: menu File → Ekspor → Tabel atribut (CSV).`, `Sorted by ${rpE(sortCol)} (highest first); ${rpInt(take.length)} of ${rpInt(idx.length)} elements. Full data: File → Export → Attribute table (CSV).`), { num: head.map((_, j) => j), cls: 'small data' });
}

/* ---------- rumus ---------- */
const RPF = {
  depth: () => rpEq('<i>TD<sub>i</sub></i> = Σ<sub><i>j</i></sub> <i>d<sub>ij</sub></i>, &nbsp; <i>MD<sub>i</sub></i> = <i>TD<sub>i</sub></i> / (<i>k</i> − 1)',
    RL('<i>d<sub>ij</sub></i> = kedalaman (jumlah langkah) terpendek dari <i>i</i> ke <i>j</i>; <i>k</i> = jumlah simpul yang terjangkau dalam radius (Node Count).', '<i>d<sub>ij</sub></i> = shortest depth (number of steps) from <i>i</i> to <i>j</i>; <i>k</i> = number of nodes reached within the radius (Node Count).')),
  integ: () => rpEq('<i>RA<sub>i</sub></i> = 2(<i>MD<sub>i</sub></i> − 1) / (<i>k</i> − 2), &nbsp; <i>D<sub>k</sub></i> = 2{<i>k</i>[log<sub>2</sub>((<i>k</i>+2)/3) − 1] + 1} / [(<i>k</i>−1)(<i>k</i>−2)], &nbsp; <i>Integration</i>[HH]<sub><i>i</i></sub> = <i>D<sub>k</sub></i> / <i>RA<sub>i</sub></i>',
    RL('Integrasi Hillier & Hanson (1984): kebalikan dari kedalaman relatif yang dinormalisasi terhadap graf berlian (<i>D-value</i>). Nilai tinggi = mudah dijangkau dari seluruh sistem.', 'Hillier & Hanson (1984) integration: the inverse of relative asymmetry normalised by the diamond-shaped graph (<i>D-value</i>). High values = easily reached from the whole system.')),
  entropy: () => rpEq('<i>E<sub>i</sub></i> = − Σ<sub><i>d</i></sub> <i>p<sub>d</sub></i> log<sub>2</sub> <i>p<sub>d</sub></i>',
    RL('<i>p<sub>d</sub></i> = proporsi simpul pada kedalaman <i>d</i> dari <i>i</i> (Turner, 2001).', '<i>p<sub>d</sub></i> = proportion of nodes at depth <i>d</i> from <i>i</i> (Turner, 2001).')),
  conn: (vga) => rpEq('<i>k<sub>i</sub></i> = |<i>N</i>(<i>i</i>)|', vga
    ? RL('Connectivity VGA = jumlah sel yang terlihat dari sel <i>i</i>; sebanding dengan luas isovist (Turner dkk., 2001).', 'VGA connectivity = number of cells visible from cell <i>i</i>; proportional to isovist area (Turner et al., 2001).')
    : RL('Connectivity = jumlah garis/segmen yang langsung tersambung.', 'Connectivity = number of directly connected lines/segments.')),
  clust: () => rpEq('<i>C<sub>i</sub></i> = |<i>E</i>(<i>N<sub>i</sub></i>)| / [<i>k<sub>i</sub></i>(<i>k<sub>i</sub></i> − 1)]',
    RL('Koefisien klaster (Watts & Strogatz, 1998): proporsi pasangan sel dalam isovist <i>i</i> yang juga saling melihat. Rendah di persimpangan & titik keputusan.', 'Clustering coefficient (Watts & Strogatz, 1998): proportion of cell pairs in the isovist of <i>i</i> that are also mutually visible. Low at junctions and decision points.')),
  control: () => rpEq('<i>ctrl<sub>i</sub></i> = Σ<sub><i>j</i>∈<i>N</i>(<i>i</i>)</sub> 1/<i>k<sub>j</sub></i>, &nbsp; <i>ctrlb<sub>i</sub></i> = <i>k<sub>i</sub></i> / |<i>N</i><sub>≤2</sub>(<i>i</i>)|',
    RL('Control dan Controllability (Hillier & Hanson, 1984; Turner, 2001).', 'Control and controllability (Hillier & Hanson, 1984; Turner, 2001).')),
  thru: () => rpEq('<i>TV<sub>c</sub></i> = Σ<sub>(<i>i</i>,<i>j</i>)</sub> [<i>c</i> ∈ <i>g</i>(<i>i</i>,<i>j</i>)]',
    RL('Through Vision (depthmapX, <code>VGAThroughVision</code>): berapa kali garis pandang <i>g</i> antara dua sel yang saling terlihat melewati sel <i>c</i>. Setiap pasangan dihitung dua arah, sel ujung tidak dihitung, dan garis yang tepat diagonal dilewati seperti di depthmapX. Nilainya bergantung pada jumlah sel, jadi ukuran sel harus sama bila denah dibandingkan.', 'Through Vision (depthmapX, <code>VGAThroughVision</code>): how many times the sight lines <i>g</i> between two mutually visible cells pass through cell <i>c</i>. Each pair counts in both directions, end cells are not counted, and exactly diagonal lines are skipped as in depthmapX. Values depend on the number of cells, so plans must use the same cell size to be compared.')),
  iso: () => rpEq('<i>A</i>, &nbsp; <i>P</i>, &nbsp; <i>Compactness</i> = 4π<i>A</i> / <i>P</i><sup>2</sup>, &nbsp; <i>Drift</i> = ‖<i>c</i><sub>isovist</sub> − <i>x<sub>i</sub></i>‖',
    RL('Properti isovist (Benedikt, 1979): luas, keliling, kekompakan, dan jarak titik ke pusat massa isovist; <i>Occlusivity</i> = panjang tepi isovist yang bukan dinding (ruang tersembunyi).', 'Isovist properties (Benedikt, 1979): area, perimeter, compactness and the distance from the point to the isovist centroid; <i>Occlusivity</i> = length of non-wall isovist edges (hidden space).')),
  choice: () => rpEq('<i>CH<sub>i</sub></i> = Σ<sub><i>s</i>≠<i>i</i>≠<i>t</i></sub> σ<sub><i>st</i></sub>(<i>i</i>) / σ<sub><i>st</i></sub>',
    RL('Choice (betweenness; Freeman, 1977): seberapa sering elemen <i>i</i> dilalui rute terpendek antara semua pasangan asal–tujuan <i>s</i>, <i>t</i>.', 'Choice (betweenness; Freeman, 1977): how often element <i>i</i> lies on shortest routes between all origin–destination pairs <i>s</i>, <i>t</i>.')),
  angular: () => rpEq('<i>w<sub>ij</sub></i> = θ<sub><i>ij</i></sub> / 90°, &nbsp; <i>TD<sub>i</sub></i><sup>θ</sup> = Σ<sub><i>j</i></sub> min<sub>rute</sub> Σ <i>w</i>',
    RL('Jarak sudut (Turner, 2007): biaya berpindah segmen = besar sudut belok (90° = 1). Analisis tulip membulatkan sudut ke <i>B</i> kotak (bin).', 'Angular distance (Turner, 2007): the cost of moving between segments = turning angle (90° = 1). Tulip analysis rounds angles to <i>B</i> bins.')),
  nach: () => rpEq('<i>NACH</i> = log(<i>CH</i> + 1) / log(<i>TD</i> + 3), &nbsp; <i>NAIN</i> = <i>NC</i><sup>1,2</sup> / (<i>TD</i> + 2)'.replace('1,2', RP.lang === 'en' ? '1.2' : '1,2'),
    RL('Normalisasi Hillier, Yang & Turner (2012): memungkinkan perbandingan antarsistem yang ukurannya berbeda.', 'Normalisation by Hillier, Yang & Turner (2012): allows comparison between systems of different size.')),
  r2: () => rpEq('<i>R</i><sup>2</sup> = <i>r</i><sup>2</sup><sub><i>xy</i></sub>, &nbsp; <i>r<sub>xy</sub></i> = cov(<i>x</i>, <i>y</i>) / (<i>s<sub>x</sub></i> <i>s<sub>y</sub></i>)',
    RL('Intelligibility = <i>R</i><sup>2</sup> antara Connectivity dan integrasi global; synergy = <i>R</i><sup>2</sup> antara integrasi lokal dan global (Hillier, 1996).', 'Intelligibility = <i>R</i><sup>2</sup> between connectivity and global integration; synergy = <i>R</i><sup>2</sup> between local and global integration (Hillier, 1996).')),
  ols: () => rpEq('<i>y</i> = <i>Xβ</i> + <i>ε</i>, &nbsp; <i>β̂</i> = (<i>X</i><sup>T</sup><i>X</i>)<sup>−1</sup><i>X</i><sup>T</sup><i>y</i> = <i>R</i><sup>−1</sup><i>Q</i><sup>T</sup><i>y</i>, &nbsp; <i>t<sub>j</sub></i> = <i>β̂<sub>j</sub></i> / SE(<i>β̂<sub>j</sub></i>)',
    RL('Regresi kuadrat terkecil biasa (OLS) dengan dekomposisi QR Householder; nilai p dari distribusi <i>t</i> dan <i>F</i>.', 'Ordinary least squares (OLS) via Householder QR decomposition; p-values from the <i>t</i> and <i>F</i> distributions.')),
  fit: () => rpEq('<i>R</i><sup>2</sup> = 1 − <i>SSE</i>/<i>SST</i>, &nbsp; <i>R</i><sup>2</sup><sub>adj</sub> = 1 − (1 − <i>R</i><sup>2</sup>)(<i>n</i> − 1)/(<i>n</i> − <i>p</i>), &nbsp; <i>F</i> = (<i>SSM</i>/(<i>p</i>−1)) / (<i>SSE</i>/(<i>n</i>−<i>p</i>)), &nbsp; <i>VIF<sub>j</sub></i> = 1/(1 − <i>R</i><sup>2</sup><sub><i>j</i></sub>)'),
  valid: () => rpEq('<i>PRESS</i> = Σ<sub><i>i</i></sub> [<i>e<sub>i</sub></i> / (1 − <i>h<sub>ii</sub></i>)]<sup>2</sup>, &nbsp; <i>R</i><sup>2</sup><sub>pred</sub> = 1 − <i>PRESS</i>/<i>SST</i>, &nbsp; <i>JB</i> = (<i>n</i>/6)[<i>S</i><sup>2</sup> + (<i>K</i> − 3)<sup>2</sup>/4], &nbsp; <i>BP</i> = <i>n R</i><sup>2</sup><sub>aux</sub>, &nbsp; <i>D<sub>i</sub></i> = <i>e<sub>i</sub></i><sup>2</sup><i>h<sub>ii</sub></i> / [<i>p</i>·<i>MSE</i>(1 − <i>h<sub>ii</sub></i>)<sup>2</sup>]',
    RL('Validasi silang leave-one-out (PRESS) tanpa menghitung ulang model; uji normalitas residual Jarque–Bera; uji heteroskedastisitas Breusch–Pagan (versi Koenker); jarak Cook untuk pengamatan berpengaruh.', 'Leave-one-out cross-validation (PRESS) without refitting; Jarque–Bera test for residual normality; Breusch–Pagan (Koenker) test for heteroscedasticity; Cook\'s distance for influential observations.'))
};

/* ---------- kesimpulan otomatis (juga dipakai kartu "Kesimpulan" di panel kanan) ---------- */
function rpConclusions(key) {
  const M = rpMapOf(key); if (!M || !M.attrNames || !M.attrNames.length) return [];
  const K = rpKeys(key, M), out = [];
  const st = c => rpStats(M.attrs.get(c));
  if (key === 'vga') {
    if (K.integG) {
      const s = st(K.integG), t = rpTopShare(key, M, K.integG);
      out.push(RL(`Integrasi visual global berkisar ${rpN(s.min)}–${rpN(s.max)} (rata-rata ${rpN(s.mean)}) pada ${rpInt(s.n)} sel.`, `Global visual integration ranges from ${rpN(s.min)} to ${rpN(s.max)} (mean ${rpN(s.mean)}) over ${rpInt(s.n)} cells.`) +
        (t ? ' ' + RL(`Sel paling terintegrasi (10% teratas) terkumpul di ${t.where} denah, sekitar koordinat (${rpN(t.cx, 1)}; ${rpN(t.cy, 1)}): ruang ini paling mudah terlihat dari mana-mana dan berpotensi menjadi ruang paling ramai.`, `The most integrated cells (top 10%) cluster in the ${t.where} of the plan, around (${rpN(t.cx, 1)}; ${rpN(t.cy, 1)}): these spaces are the most visible from everywhere and are likely to be the busiest.`) : ''));
    }
    if (K.conn && K.integG) {
      const c = rpCorr(M.attrs.get(K.conn), M.attrs.get(K.integG));
      out.push(RL(`Hubungan Connectivity–integrasi global (intelligibility) R² = ${rpN(c.r2)} (${rpStrength(c.r2)}): ${c.r2 >= 0.5 ? 'struktur keseluruhan cukup mudah dipahami dari apa yang terlihat setempat' : 'apa yang terlihat setempat kurang mencerminkan struktur keseluruhan, sehingga orientasi lebih sulit'}.`,
        `The connectivity–global integration relationship (intelligibility) is R² = ${rpN(c.r2)} (${rpStrength(c.r2)}): ${c.r2 >= 0.5 ? 'the global structure can be grasped fairly well from local views' : 'local views reflect the global structure poorly, making orientation harder'}.`));
    }
    if (K.clust) { const s = st(K.clust); out.push(RL(`Koefisien klaster rata-rata ${rpN(s.mean)}; nilai rendah menandai persimpangan dan titik keputusan arah, nilai tinggi menandai ruang cembung yang tertutup.`, `Mean clustering coefficient is ${rpN(s.mean)}; low values mark junctions and decision points, high values mark enclosed convex spaces.`)); }
    if (K.gate && K.integG) {
      const c = rpCorr(M.attrs.get(K.integG), M.attrs.get(K.gate));
      out.push(RL(`Simulasi agen: Gate Counts berkorelasi ${rpStrength(c.r2)} dengan integrasi visual (R² = ${rpN(c.r2)}), ${c.r2 >= 0.25 ? 'mendukung bahwa konfigurasi visual memengaruhi pergerakan' : 'sehingga faktor lain (titik asal, umur agen) perlu ditinjau'}.`,
        `Agent simulation: Gate Counts correlate ${rpStrength(c.r2)}ly with visual integration (R² = ${rpN(c.r2)}), ${c.r2 >= 0.25 ? 'supporting the effect of visual configuration on movement' : 'so other factors (release points, agent lifetime) should be reviewed'}.`));
    }
    if (!out.length && K.area) { const s = st(K.area); out.push(RL(`Luas isovist rata-rata ${rpN(s.mean)} ${S.units ? S.units + '²' : ''} (maks ${rpN(s.max)}).`, `Mean isovist area is ${rpN(s.mean)} ${S.units ? S.units + '²' : ''} (max ${rpN(s.max)}).`)); }
  } else if (key === 'axial') {
    if (K.integG) {
      const s = st(K.integG), t = rpTopShare(key, M, K.integG);
      out.push(RL(`Integrasi global [HH] berkisar ${rpN(s.min)}–${rpN(s.max)} (rata-rata ${rpN(s.mean)}) pada ${rpInt(s.n)} garis.`, `Global integration [HH] ranges from ${rpN(s.min)} to ${rpN(s.max)} (mean ${rpN(s.mean)}) over ${rpInt(s.n)} lines.`) +
        (t ? ' ' + RL(`Inti integrasi (10% garis teratas, mis. Ref ${t.first.join(', ')}) berada di ${t.where} jaringan: garis-garis ini paling dangkal dari seluruh sistem dan berpotensi menjadi koridor utama.`, `The integration core (top 10% of lines, e.g. Ref ${t.first.join(', ')}) lies in the ${t.where} of the network: these lines are the shallowest from the whole system and likely main corridors.`) : ''));
    }
    if (K.conn && K.integG) { const c = rpCorr(M.attrs.get(K.conn), M.attrs.get(K.integG)); out.push(RL(`Intelligibility R² = ${rpN(c.r2)} (${rpStrength(c.r2)}); nilai ≥ 0,5 sering ditafsirkan sebagai sistem yang mudah dipahami.`, `Intelligibility R² = ${rpN(c.r2)} (${rpStrength(c.r2)}); values ≥ 0.5 are often read as an intelligible system.`)); }
    if (K.integL && K.integG) { const c = rpCorr(M.attrs.get(K.integL), M.attrs.get(K.integG)); out.push(RL(`Synergy (integrasi ${K.integL.replace('Integration [HH] ', '')} vs global) R² = ${rpN(c.r2)} (${rpStrength(c.r2)}): ${c.r2 >= 0.5 ? 'struktur lokal selaras dengan struktur kota' : 'struktur lokal cenderung terlepas dari struktur global'}.`, `Synergy (${K.integL.replace('Integration [HH] ', '')} vs global integration) R² = ${rpN(c.r2)} (${rpStrength(c.r2)}): ${c.r2 >= 0.5 ? 'the local structure is aligned with the global structure' : 'the local structure tends to be detached from the global one'}.`)); }
    if (M.components > 1) out.push(RL(`Peringatan: peta axial terpecah menjadi ${M.components} kelompok yang tidak tersambung; nilai global antar-kelompok tidak sebanding.`, `Warning: the axial map is split into ${M.components} disconnected groups; global values are not comparable between groups.`));
  } else {
    if (K.nachG) {
      const s = st(K.nachG), t = rpTopShare(key, M, K.nachG);
      out.push(RL(`NACH global berkisar ${rpN(s.min)}–${rpN(s.max)} (rata-rata ${rpN(s.mean)}) pada ${rpInt(s.n)} segmen.`, `Global NACH ranges from ${rpN(s.min)} to ${rpN(s.max)} (mean ${rpN(s.mean)}) over ${rpInt(s.n)} segments.`) +
        (t ? ' ' + RL(`Segmen dengan NACH tertinggi (10% teratas) membentuk jaringan "latar depan" (foreground network) yang terkonsentrasi di ${t.where} area: rute utama yang paling mungkin dilalui pergerakan lintas kawasan.`, `Segments with the highest NACH (top 10%) form the foreground network concentrated in the ${t.where} of the area: the main routes most likely to carry through-movement.`) : ''));
    }
    const nachR = (K.nach || []).filter(n => n !== 'NACH');
    if (nachR.length) {
      const means = nachR.map(n => [n, st(n).mean]).filter(x => isFinite(x[1]));
      if (means.length) { const best = means.reduce((a, b) => (b[1] > a[1] ? b : a)); out.push(RL(`Rata-rata NACH tertinggi pada radius ${best[0].replace('NACH ', '')} (${rpN(best[1])}): pada skala ini jaringan paling "efisien" untuk pergerakan menerus.`, `Mean NACH peaks at radius ${best[0].replace('NACH ', '')} (${rpN(best[1])}): at this scale the network is most efficient for through-movement.`)); }
    }
    if (K.nainG && !K.nachG) { const s = st(K.nainG); out.push(RL(`NAIN global rata-rata ${rpN(s.mean)} (maks ${rpN(s.max)}).`, `Mean global NAIN is ${rpN(s.mean)} (max ${rpN(s.max)}).`)); }
    const obs = rpObserved(M);
    if (obs.length) {
      const y = M.attrs.get(obs[0]), ly = Array.from(y, v => (isFinite(v) ? Math.log(v + 2) : NaN));
      const cand = (K.nach || []).concat(K.nain || []).map(n => [n, rpCorr(M.attrs.get(n), ly)]).filter(x => isFinite(x[1].r2));
      if (cand.length) { const b = cand.reduce((a, c) => (c[1].r2 > a[1].r2 ? c : a)); out.push(RL(`Validasi dengan data pengamatan "${obs[0]}": ukuran yang paling menjelaskan pergerakan adalah ${b[0]} (R² = ${rpN(b[1].r2)}, ${rpStrength(b[1].r2)}, n = ${b[1].n}).`, `Validation against observed data "${obs[0]}": the measure that best explains movement is ${b[0]} (R² = ${rpN(b[1].r2)}, ${rpStrength(b[1].r2)}, n = ${b[1].n}).`)); }
    }
    if (!out.length && K.main) { const s = st(K.main); out.push(RL(`${K.main}: rata-rata ${rpN(s.mean)}, rentang ${rpN(s.min)}–${rpN(s.max)}.`, `${K.main}: mean ${rpN(s.mean)}, range ${rpN(s.min)}–${rpN(s.max)}.`)); }
  }
  return out;
}
function rpModelConclusion(R, d) {
  const f = R.fit, out = [];
  const names = R.xs.map(x => TRANSFORMS[x.tr].name(x.col));
  const sig = names.filter((n, j) => Math.abs(f.t[j + 1]) > 2 && f.p[j + 1] < 0.01), weak = names.filter((n, j) => !(Math.abs(f.t[j + 1]) > 2 && f.p[j + 1] < 0.01));
  out.push(RL(`Model menjelaskan ${rpN(f.r2 * 100, 1)}% variasi ${TRANSFORMS[R.y.tr].name(R.y.col)} (R² = ${rpN(f.r2)}, R² adj = ${rpN(f.r2adj)}, F = ${rpN(f.F, 2)}, p ${f.pF < 0.0001 ? '< 0,0001' : '= ' + rpN(f.pF, 4)}, n = ${f.n}).`,
    `The model explains ${rpN(f.r2 * 100, 1)}% of the variance in ${TRANSFORMS[R.y.tr].name(R.y.col)} (R² = ${rpN(f.r2)}, adjusted R² = ${rpN(f.r2adj)}, F = ${rpN(f.F, 2)}, p ${f.pF < 0.0001 ? '< 0.0001' : '= ' + rpN(f.pF, 4)}, n = ${f.n}).`));
  if (sig.length) out.push(RL(`Variabel yang signifikan (|t| > 2, p < 0,01): ${sig.map((n) => { const j = names.indexOf(n); return `${n} (${f.beta[j + 1] >= 0 ? 'positif' : 'negatif'}, β = ${rpN(f.beta[j + 1], 4)})`; }).join('; ')}.`,
    `Significant variables (|t| > 2, p < 0.01): ${sig.map((n) => { const j = names.indexOf(n); return `${n} (${f.beta[j + 1] >= 0 ? 'positive' : 'negative'}, β = ${rpN(f.beta[j + 1], 4)})`; }).join('; ')}.`));
  if (weak.length) out.push(RL(`Variabel yang belum memenuhi kriteria dan sebaiknya ditinjau/dihapus: ${weak.join(', ')}.`, `Variables not meeting the criteria that should be reviewed or removed: ${weak.join(', ')}.`));
  if (d) {
    out.push(RL(`Validasi silang leave-one-out: R² prediksi = ${rpN(d.r2pred)} ${isFinite(d.r2pred) && d.r2pred >= f.r2 - 0.15 ? '(dekat dengan R² — model stabil, tidak bergantung pada satu-dua gate)' : '(jauh di bawah R² — model mungkin terlalu menyesuaikan data / overfitting)'}.`,
      `Leave-one-out cross-validation: predicted R² = ${rpN(d.r2pred)} ${isFinite(d.r2pred) && d.r2pred >= f.r2 - 0.15 ? '(close to R² — the model is stable and not driven by one or two gates)' : '(well below R² — the model may be overfitted)'}.`));
    out.push(RL(`Residual ${d.jbP >= 0.05 ? 'tidak menyimpang nyata dari normal' : 'menyimpang dari normal'} (Jarque–Bera p = ${rpN(d.jbP, 3)})${isFinite(d.bpP) ? ` dan ${d.bpP >= 0.05 ? 'tidak menunjukkan heteroskedastisitas' : 'menunjukkan heteroskedastisitas'} (Breusch–Pagan p = ${rpN(d.bpP, 3)})` : ''}.`,
      `Residuals ${d.jbP >= 0.05 ? 'do not depart significantly from normality' : 'depart from normality'} (Jarque–Bera p = ${rpN(d.jbP, 3)})${isFinite(d.bpP) ? ` and ${d.bpP >= 0.05 ? 'show no heteroscedasticity' : 'show heteroscedasticity'} (Breusch–Pagan p = ${rpN(d.bpP, 3)})` : ''}.`));
  }
  const ok = f.r2 >= 0.5 && !weak.length;
  out.push(ok ? RL('Model memenuhi kriteria SOP UCL dan layak dipakai untuk memprediksi pergerakan pada desain usulan dengan ukuran yang dihitung dengan cara yang sama.', 'The model meets the UCL SOP criteria and can be used to predict movement for proposed designs whose measures are computed in the same way.')
    : RL('Model belum sepenuhnya memenuhi kriteria SOP UCL (R² ≥ 0,5 dan semua X signifikan); tambahkan data/variabel atau sederhanakan model sebelum dipakai untuk prediksi.', 'The model does not yet fully meet the UCL SOP criteria (R² ≥ 0.5 and all X significant); add data/variables or simplify the model before using it for prediction.'));
  return out;
}

/* ---------- bagian-bagian laporan ---------- */
function rpSettingsText(r) {
  if (!r) return '–';
  const t = r.type;
  if (t === 'vga') {
    const f = r.fast || {}, fi = [f.cull && RL('penyisihan dinding tersembunyi', 'hidden-wall culling'), f.wasm && RL('kernel WebAssembly SIMD', 'WebAssembly SIMD kernel')].filter(Boolean);
    const fx = fi.length ? RL(`; percepatan: ${fi.join(' + ')} (hasil identik dengan cara lama)`, `; acceleration: ${fi.join(' + ')} (results identical to the plain method)`) : '';
    return RL(`grid ${rpN(r.grid, 3)} ${r.units || ''}, ${rpInt(r.cells)} sel; ukuran ${[r.global && 'global', r.local && 'lokal', r.thru && 'Through Vision', r.iso && 'isovist'].filter(Boolean).join(', ')}; radius ${r.radius > 0 ? r.radius : 'n'}`,
      `grid ${rpN(r.grid, 3)} ${r.units || ''}, ${rpInt(r.cells)} cells; measures ${[r.global && 'global', r.local && 'local', r.thru && 'Through Vision', r.iso && 'isovist'].filter(Boolean).join(', ')}; radius ${r.radius > 0 ? r.radius : 'n'}`)
      + (r.metric ? RL(`; metrik radius ${r.radM > 0 ? rpN(r.radM, 3) + ' m' : 'n'}`, `; metric radius ${r.radM > 0 ? rpN(r.radM, 3) + ' m' : 'n'}`) : '')
      + (r.angular ? RL(`; sudut radius ${r.radA > 0 ? rpN(r.radA, 3) : 'n'}`, `; angular radius ${r.radA > 0 ? rpN(r.radA, 3) : 'n'}`) : '')
      + (r.mergeUsed ? RL(`; ${rpInt(r.mergeUsed)} pasangan gabung lantai`, `; ${rpInt(r.mergeUsed)} floor-merge pairs`) : '') + fx;
  }
  if (t === 'axial') return RL(`${rpInt(r.lines)} garis; radius ${rpRadii(r.radii, 'steps')}; toleransi ${rpN(r.tol, 3)}; choice ${r.choice ? (r.mode === 'official' ? 'seperti depthmapX' : 'eksak') : 'tidak'}; unlink ${r.unlinks || 0}, link ${r.links || 0}`,
    `${rpInt(r.lines)} lines; radius ${rpRadii(r.radii, 'steps')}; tolerance ${rpN(r.tol, 3)}; choice ${r.choice ? (r.mode === 'official' ? 'depthmapX-style' : 'exact') : 'off'}; unlinks ${r.unlinks || 0}, links ${r.links || 0}`);
  if (t === 'seg') {
    const an = { tulip: RL(`tulip ${r.bins} bin`, `tulip ${r.bins} bins`), angular: RL('sudut penuh', 'full angular'), topological: RL('topologis', 'topological'), metric: RL('metrik', 'metric') }[r.at] || r.at;
    return RL(`${an}; ${rpInt(r.N)} segmen dari ${r.src === 'axial' ? 'garis axial' + (r.stub ? `, stub < ${rpN(r.stub * 100, 0)}% dihapus` : '') : 'as jalan' + (r.merge != null ? `, potongan segaris digabung (simpangan maks. ${rpN(r.merge)}${r.pieces ? `; ${rpInt(r.pieces)} potongan → ${rpInt(r.N)} segmen` : ''})` : '')}; radius ${({ metric: 'metrik', steps: 'langkah', angular: 'sudut' })[r.rtype] || ''} ${rpRadii(r.radii, r.rtype)}; choice ${r.choice ? (r.mode === 'official' ? 'seperti depthmapX' : 'eksak') : 'tidak'}${r.weighted ? `; bobot ${r.wName}` : ''}; unlink ${r.unlinks || 0}`,
      `${an}; ${rpInt(r.N)} segments from ${r.src === 'axial' ? 'axial lines' + (r.stub ? `, stubs < ${rpN(r.stub * 100, 0)}% removed` : '') : 'road-centre lines' + (r.merge != null ? `, collinear pieces merged (max. deviation ${rpN(r.merge)}${r.pieces ? `; ${rpInt(r.pieces)} pieces → ${rpInt(r.N)} segments` : ''})` : '')}; ${r.rtype} radius ${rpRadii(r.radii, r.rtype)}; choice ${r.choice ? (r.mode === 'official' ? 'depthmapX-style' : 'exact') : 'off'}${r.weighted ? `; weight ${r.wName}` : ''}; unlinks ${r.unlinks || 0}`);
  }
  if (t === 'agents') return RL(`${rpInt(r.steps)} langkah; laju ${rpN(r.rate, 3)}; umur ${rpInt(r.life)}; belok tiap ${r.turn} langkah; medan pandang ${r.fov} bin`, `${rpInt(r.steps)} steps; release rate ${rpN(r.rate, 3)}; lifetime ${rpInt(r.life)}; turn every ${r.turn} steps; field of view ${r.fov} bins`);
  if (t === 'vgaStep' || t === 'segStep') return RL(`${r.kind}; ${rpInt(r.origins)} titik asal → ${r.col}`, `${r.kind}; ${rpInt(r.origins)} origins → ${r.col}`);
  if (t === 'osm') return RL(`pusat ${rpN(r.center[1], 6)}, ${rpN(r.center[0], 6)}; kotak ${rpInt(r.width)} × ${rpInt(r.width)} m${r.tiles > 1 ? `; diunduh bertahap ${r.tiles} petak ±${rpInt(r.tileM)} m` : ''}; data ${(r.cats || []).join(', ')}; server ${(r.servers || []).join(', ')}`, `centre ${rpN(r.center[1], 6)}, ${rpN(r.center[0], 6)}; box ${rpInt(r.width)} × ${rpInt(r.width)} m${r.tiles > 1 ? `; downloaded in ${r.tiles} tiles of ±${rpInt(r.tileM)} m` : ''}; data ${(r.cats || []).join(', ')}; servers ${(r.servers || []).join(', ')}`) + (r.gob ? RL(`; Google Open Buildings: ${rpInt(r.gob.n)} bangunan, confidence ≥ ${rpN(r.gob.minConf, 2)}${r.gob.mode === 'fill' ? `, hanya di tempat tanpa bangunan OSM (${rpInt(r.gob.dropped)} dibuang)` : ''}, berkas ${r.gob.iso}`, `; Google Open Buildings: ${rpInt(r.gob.n)} buildings, confidence ≥ ${rpN(r.gob.minConf, 2)}${r.gob.mode === 'fill' ? `, only where no OSM building exists (${rpInt(r.gob.dropped)} removed)` : ''}, file ${r.gob.iso}`) : '');
  if (t === 'netcheck') return RL(`model ${r.model === 'node' ? 'as jalan' : 'axial'}; jarak cari celah ${rpN(r.snap)}; ${rpInt(r.N)} garis, ${rpInt(r.comps)} kelompok; temuan ${Object.entries(r.counts || {}).map(([k, v]) => k + ' ' + v).join(', ') || '0'}; status ${r.status}${r.ack ? ' (analisis tetap dijalankan)' : ''}`, `${r.model === 'node' ? 'road-centre' : 'axial'} model; gap distance ${rpN(r.snap)}; ${rpInt(r.N)} lines, ${rpInt(r.comps)} components; issues ${Object.entries(r.counts || {}).map(([k, v]) => k + ' ' + v).join(', ') || '0'}; status ${r.status}${r.ack ? ' (analysis run anyway)' : ''}`);
  if (t === 'netfix') return RL(`model ${r.model === 'node' ? 'as jalan' : 'axial'}; jarak cari celah ${rpN(r.snap)}; perubahan ${Object.entries(r.changes || {}).map(([k, v]) => k + ' ' + v).join(', ') || '0'}; kelompok ${rpInt(r.before.comps)} → ${rpInt(r.after.comps)}; status ${r.before.status} → ${r.after.status}`, `${r.model === 'node' ? 'road-centre' : 'axial'} model; gap distance ${rpN(r.snap)}; changes ${Object.entries(r.changes || {}).map(([k, v]) => k + ' ' + v).join(', ') || '0'}; components ${rpInt(r.before.comps)} → ${rpInt(r.after.comps)}; status ${r.before.status} → ${r.after.status}`);
  if (t === 'import') return RL(`${r.file}: ${r.layers} layer, ${rpInt(r.lines)} garis`, `${r.file}: ${r.layers} layers, ${rpInt(r.lines)} lines`);
  if (t === 'present3d') return `${r.file}; ${r.size} px; ${[r.vga, r.line].filter(Boolean).join(', ')}`;
  if (t === 'isoPath') return RL(`${rpInt(r.points)} titik, panjang ${rpN(r.length, 2)}; kecepatan ${rpN(r.speed, 2)}/dtk; ${rpInt(r.frames)} bingkai; keluaran ${r.output}${r.gifFrames ? ` (${rpInt(r.gifFrames)} bingkai GIF, ${r.width} × ${r.height} px)` : ''}`, `${rpInt(r.points)} points, length ${rpN(r.length, 2)}; speed ${rpN(r.speed, 2)}/s; ${rpInt(r.frames)} frames; output ${r.output}${r.gifFrames ? ` (${rpInt(r.gifFrames)} GIF frames, ${r.width} × ${r.height} px)` : ''}`);
  return '';
}
function rpRunName(t) {
  return ({ isoPath: RL('Animasi isovist (jalur)', 'Isovist animation (path)'), vga: RL('VGA', 'VGA'), vgaStep: RL('Step depth (VGA)', 'Step depth (VGA)'), axial: RL('Analisis axial', 'Axial analysis'), seg: RL('Analisis segmen', 'Segment analysis'), segStep: RL('Step depth (segmen)', 'Step depth (segment)'), agents: RL('Simulasi agen', 'Agent simulation'), osm: RL('Data OpenStreetMap', 'OpenStreetMap data'), import: RL('Impor file', 'File import'), netcheck: RL('Periksa jaringan', 'Network check'), netfix: RL('Rapikan jaringan', 'Network repair'), present3d: RL('Gambar presentasi 3D', '3D presentation picture') })[t] || t;
}
function rpSecIntro(o) {
  let h = rpH1(RL('Pendahuluan dan data', 'Introduction and data'));
  const maps = ['vga', 'axial', 'seg'].filter(k => rpMapOf(k) && rpMapOf(k).attrNames && rpMapOf(k).attrNames.length);
  h += `<p>${RL(`Laporan ini memuat hasil analisis <i>space syntax</i> yang dihitung dengan ${APP_NAME} ${APP_VERSION}, aplikasi web sumber terbuka yang menerapkan algoritma depthmapX. Analisis yang tercakup: ${maps.map(k => ({ vga: 'Visibility Graph Analysis (VGA)', axial: 'analisis axial', seg: 'analisis segmen' })[k]).join(', ') || '—'}${MD.last ? ', serta model regresi kinerja urban' : ''}. Setiap bagian memuat rumus, algoritma, peta, statistik, validasi, dan kesimpulan.`,
    `This report presents space syntax results computed with ${APP_NAME} ${APP_VERSION}, an open-source web application implementing the depthmapX algorithms. Analyses covered: ${maps.map(k => ({ vga: 'Visibility Graph Analysis (VGA)', axial: 'axial analysis', seg: 'segment analysis' })[k]).join(', ') || '—'}${MD.last ? ', plus an urban performance regression model' : ''}. Each section gives the formulas, algorithms, maps, statistics, validation and conclusions.`)}</p>`;
  h += rpH2(RL('Data dan pra-pemrosesan', 'Data and pre-processing'));
  const bb = planBBox(), osm = rpLastRun('osm'), imp = (S.runs || []).filter(r => r.type === 'import');
  const roles = { wall: 0, axial: 0, ignore: 0 }; for (const L of S.layers) roles[L.role] = (roles[L.role] || 0) + L.segs.length / 4;
  h += `<p>${osm ? RL(`Data jalan dan bangunan diambil dari OpenStreetMap (© kontributor OpenStreetMap, lisensi ODbL) pada kotak ${rpInt(osm.width)} × ${rpInt(osm.width)} m yang berpusat di lintang ${rpN(osm.center[1], 6)}, bujur ${rpN(osm.center[0], 6)}, pada ${new Date(osm.time).toLocaleDateString(rpLoc())}${osm.tiles > 1 ? `, diunduh bertahap dalam ${osm.tiles} petak ±${rpInt(osm.tileM)} m yang digabung tanpa duplikasi (elemen OSM yang sama hanya disimpan sekali)` : ''}. Koordinat diproyeksikan ke meter dengan proyeksi ekuirektangular lokal yang berpusat di titik tersebut.`,
    `Street and building data were extracted from OpenStreetMap (© OpenStreetMap contributors, ODbL) for a ${rpInt(osm.width)} × ${rpInt(osm.width)} m box centred at latitude ${rpN(osm.center[1], 6)}, longitude ${rpN(osm.center[0], 6)}, on ${new Date(osm.time).toLocaleDateString(rpLoc())}${osm.tiles > 1 ? `, downloaded in ${osm.tiles} tiles of ±${rpInt(osm.tileM)} m merged without duplicates (identical OSM elements kept once)` : ''}. Coordinates were projected to metres using a local equirectangular projection centred on that point.`)
    : RL(`Denah berasal dari file ${rpE(S.fileName || '(digambar di aplikasi)')}.`, `The plan comes from the file ${rpE(S.fileName || '(drawn in the application)')}.`)} ${bb ? RL(`Luas cakupan ${rpN(bb.x1 - bb.x0, 1)} × ${rpN(bb.y1 - bb.y0, 1)} ${S.units || 'satuan'}`, `The extent is ${rpN(bb.x1 - bb.x0, 1)} × ${rpN(bb.y1 - bb.y0, 1)} ${S.units || 'units'}`) : ''}; ${RL(`${S.layers.length} layer: ${rpInt(roles.wall)} garis dinding (penghalang), ${rpInt(roles.axial)} garis axial/as jalan, ${rpInt(roles.ignore)} garis diabaikan.`, `${S.layers.length} layers: ${rpInt(roles.wall)} wall lines (barriers), ${rpInt(roles.axial)} axial/road-centre lines, ${rpInt(roles.ignore)} ignored lines.`)}${typeof pathReportText === 'function' && pathReportText() ? ' ' + pathReportText() : ''}</p>`;
  if (osm && osm.gob && typeof gobSourceText === 'function') h += `<p>${RL(gobSourceText(osm.gob, false), gobSourceText(osm.gob, true))}</p>`;   // 1.25.0
  if (typeof locReportSection === 'function') h += locReportSection();   // koordinat lokasi penelitian (app23)
  const runs = (S.runs || []).filter(r => r.type !== 'import' || imp.length);
  if (runs.length) {
    const last = {}; runs.forEach(r => { last[r.type + (r.col || '')] = r; });
    h += rpTable([RL('Analisis', 'Analysis'), RL('Pengaturan', 'Settings'), RL('Waktu', 'Time')], Object.values(last).map(r => [rpRunName(r.type), rpSettingsText(r), new Date(r.time).toLocaleString(rpLoc(), { dateStyle: 'short', timeStyle: 'short' })]),
      RL('Ringkasan analisis yang dijalankan dan pengaturannya (riwayat lengkap di Lampiran C).', 'Summary of the analyses run and their settings (full log in Appendix C).'), { cls: 'small' });
  }
  return h;
}
async function rpSecMap(key, o) {
  const M = rpMapOf(key); if (!M || !M.attrNames || !M.attrNames.length) return '';
  const K = rpKeys(key, M), run = rpLastRun(key);
  const title = { vga: RL('Visibility Graph Analysis (VGA)', 'Visibility Graph Analysis (VGA)'), axial: RL('Analisis axial', 'Axial analysis'), seg: RL('Analisis segmen', 'Segment analysis') }[key];
  let h = rpH1(title);
  // metode & algoritma
  if (o.formula) {
    h += rpH2(RL('Metode, algoritma, dan rumus', 'Method, algorithms and formulas'));
    if (key === 'vga') {
      h += `<p>${RL(`Ruang terbuka diisi grid titik berjarak ${run ? rpN(run.grid, 3) + ' ' + (run.units || '') : 'sama'}. Setiap sel menjadi simpul graf; dua sel dihubungkan bila garis pandang antara pusatnya tidak terhalang dinding (uji perpotongan segmen terhadap semua garis berperan "Dinding"). Graf visibilitas disimpan sebagai matriks bit, lalu kedalaman dari setiap sel dihitung dengan <i>breadth-first search</i> hibrid (top-down/bottom-up) yang dijalankan paralel di beberapa Web Worker. Metode mengikuti Turner, Doxa, O'Sullivan & Penn (2001) dan implementasi depthmapX (Turner, 2001).`,
        `Open space was filled with a grid of points at ${run ? rpN(run.grid, 3) + ' ' + (run.units || '') : 'regular'} spacing. Each cell becomes a graph node; two cells are linked when the line of sight between their centres is not blocked by any wall (segment-intersection test against all lines with the "Wall" role). The visibility graph is stored as a bit matrix and depths from every cell are computed with a hybrid top-down/bottom-up breadth-first search run in parallel Web Workers. The method follows Turner, Doxa, O'Sullivan & Penn (2001) and the depthmapX implementation (Turner, 2001).`)}</p>`;
      h += RPF.conn(true) + RPF.depth() + RPF.integ() + RPF.entropy();
      if (K.clust) h += RPF.clust() + RPF.control();
      if (M.attrNames.includes('Through vision')) h += RPF.thru();
      if (K.area) h += RPF.iso();
      if (typeof vpReportMethods === 'function') h += vpReportMethods(M);   // VGA metrik/sudut + gabung lantai (1.29)
      if (K.gate) h += `<p>${RL('Simulasi agen mengikuti aturan "standard" depthmapX (Turner & Penn, 2002): agen dilepas pada laju tertentu, memilih tujuan acak di dalam medan pandangnya, berjalan beberapa langkah lalu memilih lagi; <i>Gate Counts</i> = jumlah agen yang melintasi setiap sel.', 'The agent simulation follows the depthmapX "standard" rule (Turner & Penn, 2002): agents are released at a given rate, choose a random destination within their field of view, walk a few steps and choose again; <i>Gate Counts</i> = number of agents crossing each cell.')}</p>`;
    } else if (key === 'axial') {
      h += `<p>${RL('Peta axial (garis pandang terpanjang dan paling sedikit yang menutup semua ruang cembung; Hillier & Hanson, 1984) diubah menjadi graf: setiap garis = simpul, dua garis yang berpotongan (dengan toleransi sambungan) = sisi. Unlink memutus perpotongan yang bukan sambungan nyata (jalan layang/terowongan), link menambah sambungan. Kedalaman dihitung dengan <i>breadth-first search</i> dari setiap garis; Choice dihitung dengan penelusuran rute terpendek seperti depthmapX (pemilihan acak <i>pafrand</i> ditiru) atau secara eksak (Brandes, 2001).', 'The axial map (the fewest and longest lines of sight covering all convex spaces; Hillier & Hanson, 1984) is converted to a graph: each line = node, two intersecting lines (within the connection tolerance) = edge. Unlinks remove intersections that are not real connections (bridges/tunnels); links add connections. Depths are computed by breadth-first search from every line; Choice is computed by shortest-route tracing as in depthmapX (its <i>pafrand</i> random choice is reproduced) or exactly (Brandes, 2001).')}</p>`;
      h += RPF.conn(false) + RPF.depth() + RPF.integ() + RPF.entropy() + RPF.choice() + RPF.r2();
      if (typeof alReportMethods === 'function') h += alReportMethods();   // all-line / fewest-line map (1.29)
    } else {
      h += `<p>${RL(`Garis ${run && run.src === 'centre' ? 'tengah jalan' : 'axial'} dipecah di setiap perpotongan menjadi segmen${run && run.stub ? `, dan ujung pendek (stub) < ${rpN(run.stub * 100, 0)}% panjang garis dihapus` : ''}${run && run.src === 'centre' && run.merge != null ? `. Sebelumnya, potongan as jalan yang bersambung lurus di titik sambung semu (tepat dua ujung bertemu, tanpa persimpangan) digabung dan disederhanakan dengan algoritma Douglas–Peucker (Douglas & Peucker, 1973) dengan simpangan maksimum ${rpN(run.merge)}: setiap titik asli berjarak paling jauh ${rpN(run.merge)} dari segmen gabungan, sedangkan persimpangan dan ujung buntu tidak diubah${run.pieces ? ` (${rpInt(run.pieces)} potongan menjadi ${rpInt(run.N)} segmen)` : ''}` : ''}. Graf segmen dibentuk dengan bobot sudut antarsegmen (Turner, 2007). Untuk setiap segmen dijalankan algoritma rute terpendek (Dijkstra dengan antrean ember/bin seperti analisis <i>tulip</i> depthmapX) dalam radius ${run ? ({ metric: 'metrik', steps: 'langkah', angular: 'sudut' })[run.rtype] + ' ' + rpRadii(run.radii, run.rtype) : '—'}; Choice dihitung dengan menelusuri kembali rute terpendek. Hasilnya dinormalisasi menjadi NACH dan NAIN (Hillier, Yang & Turner, 2012).`,
        `${run && run.src === 'centre' ? 'Road-centre' : 'Axial'} lines were split at every intersection into segments${run && run.stub ? `, and stubs shorter than ${rpN(run.stub * 100, 0)}% of the line were removed` : ''}${run && run.src === 'centre' && run.merge != null ? `. Beforehand, road-centre pieces that continue straight through a pseudo-node (exactly two line ends meeting, no junction) were merged and simplified with the Douglas–Peucker algorithm (Douglas & Peucker, 1973) with a maximum deviation of ${rpN(run.merge)}: every original vertex lies within ${rpN(run.merge)} of the merged segments, while junctions and dead ends are unchanged${run.pieces ? ` (${rpInt(run.pieces)} pieces became ${rpInt(run.N)} segments)` : ''}` : ''}. A segment graph weighted by the angle between segments was built (Turner, 2007). For every segment a shortest-path algorithm (Dijkstra with a bucket/bin queue as in depthmapX tulip analysis) was run within a ${run ? run.rtype + ' radius of ' + rpRadii(run.radii, run.rtype) : '—'}; Choice was computed by tracing back the shortest routes. Results were normalised into NACH and NAIN (Hillier, Yang & Turner, 2012).`)}</p>`;
      h += RPF.angular() + RPF.depth() + RPF.choice() + RPF.nach();
    }
  }
  // hasil
  h += rpH2(RL('Hasil', 'Results'));
  const mapCols = [];
  const add = c => { if (c && M.attrs.has(c) && !mapCols.includes(c)) mapCols.push(c); };
  if (key === 'vga') { add(K.integG); add(K.integL); add(K.clust); add(K.area); add(K.gate); (K.steps || []).forEach(add); }
  else if (key === 'axial') { add(K.integG); add(K.integL); add(K.choice); add(K.conn); }
  else { add(K.nachG); add(K.nainG); const loc = (K.nach || []).filter(n => n !== 'NACH'); add(loc[Math.floor((loc.length - 1) / 2)]); add(K.choiceG); (K.steps || []).forEach(add); (K.pred || []).forEach(add); }
  add(S.disp[key].attr);
  if (o.maps) {
    for (const c of mapCols.slice(0, 7)) {
      const kind = key === 'vga' ? RL('Peta panas (heatmap) VGA', 'VGA heat map') : key === 'axial' ? RL('Peta axial', 'Axial map') : RL('Peta segmen', 'Segment map');
      h += await rpMapFig(key, c, `${kind}: <b>${rpE(c)}</b>. ${RL('Merah = tinggi, biru = rendah', 'Red = high, blue = low')} (${RL('skema', 'scheme')} ${rpE(S.disp[key].scheme)}, ${RL('kelas', 'classes')} ${rpE(S.disp[key].mode)}).`);
    }
  }
  if (o.stats) {
    const cols = M.attrNames.filter(c => !/^(Gate_ID|Axial Line Ref)$/.test(c)).slice(0, 45);
    h += rpStatTable(M, cols, RL(`Statistik deskriptif kolom hasil ${RP_MAPNAME()[key]}.`, `Descriptive statistics of the ${RP_MAPNAME()[key]} result columns.`));
  }
  // scatter
  const pairs = [];
  if (K.conn && (K.integG || K.nainG)) pairs.push([K.conn, K.integG || K.nainG, RL('Intelligibility: Connectivity terhadap integrasi global.', 'Intelligibility: connectivity against global integration.')]);
  if (key !== 'seg' && K.integL && K.integG) pairs.push([K.integL, K.integG, RL('Synergy: integrasi lokal terhadap integrasi global.', 'Synergy: local against global integration.')]);
  if (key === 'seg') {
    const loc = (K.nain || []).filter(n => n !== 'NAIN');
    if (loc.length && K.nainG) pairs.push([loc[0], K.nainG, RL('Synergy segmen: NAIN lokal terhadap NAIN global.', 'Segment synergy: local NAIN against global NAIN.')]);
    if (K.nachG && K.nainG) pairs.push([K.nainG, K.nachG, RL('NAIN (potensi dituju) terhadap NACH (potensi dilewati).', 'NAIN (to-movement) against NACH (through-movement).')]);
  }
  if (key === 'vga' && K.gate && K.integG) pairs.push([K.integG, K.gate, RL('Validasi simulasi agen: integrasi visual terhadap Gate Counts.', 'Agent validation: visual integration against Gate Counts.')]);
  for (const [a, b, cap] of pairs) h += rpFig(rpScatter(M.attrs.get(a), M.attrs.get(b), { xl: a, yl: b }), cap);
  // validasi
  if (o.valid) {
    h += rpH2(RL('Validasi', 'Validation'));
    const vr = [];
    if (K.conn && (K.integG || K.nainG)) { const c = rpCorr(M.attrs.get(K.conn), M.attrs.get(K.integG || K.nainG)); vr.push([RL('Intelligibility (internal)', 'Intelligibility (internal)'), `${rpE(K.conn)} ~ ${rpE(K.integG || K.nainG)}`, rpN(c.r2), rpInt(c.n), rpStrength(c.r2)]); }
    if (key !== 'seg' && K.integL && K.integG) { const c = rpCorr(M.attrs.get(K.integL), M.attrs.get(K.integG)); vr.push([RL('Synergy (internal)', 'Synergy (internal)'), `${rpE(K.integL)} ~ ${rpE(K.integG)}`, rpN(c.r2), rpInt(c.n), rpStrength(c.r2)]); }
    if (key === 'vga' && K.gate && K.integG) { const c = rpCorr(M.attrs.get(K.integG), M.attrs.get(K.gate)); vr.push([RL('Simulasi agen (eksternal-simulasi)', 'Agent simulation (simulated external)'), `Gate Counts ~ ${rpE(K.integG)}`, rpN(c.r2), rpInt(c.n), rpStrength(c.r2)]); }
    const obs = key === 'vga' ? [] : rpObserved(M);
    if (obs.length) {
      const ob = obs[0], ly = Array.from(M.attrs.get(ob), v => (isFinite(v) ? Math.log(v + 2) : NaN));
      const cands = key === 'seg' ? (K.nach || []).concat(K.nain || []) : [K.integG, K.integL, K.choice, K.conn].filter(Boolean);
      const res = cands.map(c0 => [c0, rpCorr(M.attrs.get(c0), ly)]).filter(x => isFinite(x[1].r2)).sort((a, b) => b[1].r2 - a[1].r2);
      res.slice(0, 8).forEach(([c0, c], j) => vr.push([RL('Data pengamatan (eksternal)', 'Observed data (external)') + (j === 0 ? ' ★' : ''), `ln(${rpE(ob)}+2) ~ ${rpE(c0)}`, rpN(c.r2), rpInt(c.n), rpStrength(c.r2) + (c.p < 0.01 ? ' · p < ' + rpN(0.01, 2) : '')]));
      if (res.length > 8) vr.push(['', RL(`… ${res.length - 8} ukuran lain dengan R² lebih rendah`, `… ${res.length - 8} other measures with lower R²`), '', '', '']);
    }
    const eg = rpEdge(key, M, K.integG || K.nainG || K.main);
    if (eg) vr.push([RL('Efek tepi (kekokohan)', 'Edge effect (robustness)'), RL(`${rpE(K.integG || K.nainG || K.main)}: pita 10% tepi / inti`, `${rpE(K.integG || K.nainG || K.main)}: 10% edge band / core`), rpN(eg.ratio), `${rpInt(eg.ne)} / ${rpInt(eg.nc)}`, eg.ratio < 0.85 ? RL('nilai tepi tertekan — pakai area penyangga', 'edge values depressed — use a buffer area') : RL('efek tepi kecil', 'small edge effect')]);
    const ic = key === 'vga' && S.vga && S.vga.isoCheck;
    if (ic && K.area) vr.push([RL('Isovist cepat vs lengkap (internal)', 'Fast vs full isovist (internal)'),
      ic.fast ? RL(`Metode cepat; ${ic.n} sel contoh dihitung ulang dengan sinar ke semua ujung dinding; selisih relatif maks.`, `Fast method; ${ic.n} sample cells recomputed with rays to every wall end; max relative difference`)
        : RL(`Denah kecil: dihitung langsung dengan metode lengkap; ${ic.n} sel contoh dicek ulang`, `Small plan: computed directly with the full method; ${ic.n} sample cells re-checked`),
      ic.maxRel.toExponential(1), rpInt(ic.n), ic.ok ? RL('sama (≤ 10⁻⁴)', 'identical (≤ 10⁻⁴)') : RL(`berbeda pada ${ic.worst} — periksa denah`, `differs in ${ic.worst} — check the plan`)]);
    if (vr.length) h += rpTable([RL('Uji', 'Test'), RL('Hubungan', 'Relationship'), 'R² / ' + RL('rasio', 'ratio'), 'n', RL('Tafsiran', 'Interpretation')], vr, RL('Ringkasan validasi (★ = ukuran yang paling menjelaskan data pengamatan). Kekuatan R²: ≥ 0,5 kuat; 0,25–0,5 sedang; 0,1–0,25 lemah (ambang praktis).', 'Validation summary (★ = measure that best explains the observed data). R² strength: ≥ 0.5 strong; 0.25–0.5 moderate; 0.1–0.25 weak (practical thresholds).'), { num: [2, 3], cls: 'small' });
    h += `<p>${RL('Kesesuaian numerik algoritma dengan perangkat lunak acuan telah diverifikasi: hasil ' + (key === 'vga' ? 'VGA (connectivity, integrasi, kedalaman, entropi, klaster, control) identik 100% dengan depthmapX 0.8.0 pada data uji, dan properti isovist identik pada 97–99,9% sel (selisih hanya pada sinar yang menyerempet ujung dinding).' : key === 'axial' ? 'axial (connectivity, integrasi, choice, entropi, RA/RRA) identik 100% dengan depthmapX 0.8.0 pada data uji.' : 'segmen (tulip 8–1024 bin, sudut penuh, topologis, metrik, berbobot, step depth) identik dengan depthmapXcli 0.8.0 pada data uji 66 dan 834 segmen.'),
      'Numerical agreement with the reference software has been verified: ' + (key === 'vga' ? 'VGA results (connectivity, integration, depth, entropy, clustering, control) are 100% identical to depthmapX 0.8.0 on test data, and isovist properties are identical for 97–99.9% of cells (differences only for rays grazing wall ends).' : key === 'axial' ? 'axial results (connectivity, integration, choice, entropy, RA/RRA) are 100% identical to depthmapX 0.8.0 on test data.' : 'segment results (tulip 8–1024 bins, full angular, topological, metric, weighted, step depth) are identical to depthmapXcli 0.8.0 on test data of 66 and 834 segments.'))}</p>`;
  }
  h += rpValSection(key, o);
  if (key === 'axial' && RP.val && RP.val.allline) h += rpValSection('allline', o);
  if (key === 'vga' && RP.val && RP.val.agents) h += rpValSection('agents', o);
  // data
  if (o.data) {
    const cols = key === 'vga' ? [K.conn, K.integG, K.integL, K.clust, K.area, K.gate] : key === 'axial' ? [K.conn, K.integG, K.integL, K.choice] : [K.conn, K.nachG, K.nainG, ...(K.nach || []).filter(n => n !== 'NACH').slice(0, 2), K.choiceG];
    h += rpDataTable(key, M, K.main, cols.filter(Boolean), Math.min(o.rows, 25), RL(`Data hasil ${RP_MAPNAME()[key]} (cuplikan).`, `${RP_MAPNAME()[key]} result data (excerpt).`));
  }
  if (o.concl) {
    h += rpH2(RL('Kesimpulan', 'Conclusions'));
    const cs = rpConclusions(key);
    h += cs.length ? '<ul class="concl">' + cs.map(c => `<li>${c}</li>`).join('') + '</ul>' : `<p>${RL('Belum ada hasil yang cukup untuk disimpulkan.', 'Not enough results to draw conclusions.')}</p>`;
  }
  return h;
}
function rpSecModel(o) {
  const R = MD.last;
  if (!R && !S.models.length) return '';
  let h = rpH1(RL('Model kinerja urban (regresi)', 'Urban performance model (regression)'));
  if (o.formula) {
    h += rpH2(RL('Metode', 'Method'));
    h += `<p>${RL('Mengikuti tutorial <i>Urban Performance Model</i> UCL Space Syntax: pergerakan teramati di gate (Y, per jam, ditransformasi ln(Y+2)) dimodelkan sebagai fungsi linear dari ukuran tata ruang (mis. NACH), jarak jalan ke transportasi umum (Metric Step Depth), dan variabel guna lahan/desain (Hillier dkk., 1993; Penn dkk., 1998). Kriteria SOP: setiap X |t| > 2 dan p < 0,01; R² ≥ 0,5.', 'Following the UCL Space Syntax <i>Urban Performance Model</i> tutorial, observed gate movement (Y, hourly, transformed ln(Y+2)) is modelled as a linear function of spatial measures (e.g. NACH), walking distance to public transport (Metric Step Depth) and land-use/design variables (Hillier et al., 1993; Penn et al., 1998). SOP criteria: each X |t| > 2 and p < 0.01; R² ≥ 0.5.')}</p>`;
    h += RPF.ols() + RPF.fit() + RPF.valid();
  }
  if (R) {
    const f = R.fit, names = ['Intercept'].concat(R.xs.map(x => TRANSFORMS[x.tr].name(x.col)));
    let d = null; try { d = Geo.Stat.diagnostics(R.D.X, R.D.y, f); } catch (e) { d = null; }
    h += rpH2(RL('Hasil model', 'Model results'));
    h += `<div class="eq"><span class="eqb">${rpE(modelFormula(R, 6))}</span><span class="eqn"></span></div>`;
    h += rpTable([RL('Ukuran', 'Measure'), RL('Nilai', 'Value')], [
      ['RSquare', rpN(f.r2, 4)], ['RSquare Adj', rpN(f.r2adj, 4)], ['Root Mean Square Error', rpN(f.rmse, 4)], [RL('Rata-rata respons', 'Mean of Response'), rpN(f.ybar, 4)], [RL('Observasi', 'Observations'), rpInt(f.n)],
      ['F Ratio', rpN(f.F, 3)], ['Prob > F', rpP(f.pF)]], RL('Ringkasan kecocokan model (Summary of Fit).', 'Summary of fit.'), { num: [1], cls: 'small narrow' });
    const vif = R.vif || [];
    h += rpTable(['Term', 'Estimate', 'Std Error', 't Ratio', 'Prob>|t|', 'VIF'], names.map((n, j) => [rpE(n), rpN(f.beta[j], 6), rpN(f.se[j], 6), rpN(f.t[j], 3), rpP(f.p[j]), j ? rpN(vif[j - 1], 2) : '']), RL('Estimasi parameter (Parameter Estimates).', 'Parameter estimates.'), { num: [1, 2, 3, 4, 5], cls: 'small' });
    h += rpFig(rpScatter(Array.from(f.fitted), R.D.y, { xl: RL('Prediksi', 'Predicted') + ' ' + TRANSFORMS[R.y.tr].name(R.y.col), yl: RL('Aktual', 'Actual') + ' ' + TRANSFORMS[R.y.tr].name(R.y.col), identity: true, square: true }), RL('Actual by Predicted (garis putus = prediksi sempurna).', 'Actual by predicted (dashed line = perfect prediction).'));
    h += rpFig(rpScatter(Array.from(f.fitted), Array.from(f.resid), { xl: RL('Prediksi', 'Predicted'), yl: 'Residual', fit: false, zero: true }), RL('Residual terhadap prediksi (pola acak di sekitar nol = asumsi linier & varians konstan terpenuhi).', 'Residuals against predicted values (a random band around zero = linearity and constant variance hold).'));
    if (o.valid && d) {
      h += rpH2(RL('Validasi model', 'Model validation'));
      h += rpTable([RL('Uji', 'Test'), RL('Statistik', 'Statistic'), 'p', RL('Tafsiran', 'Interpretation')], [
        [RL('Validasi silang leave-one-out', 'Leave-one-out cross-validation'), `PRESS = ${rpN(d.press, 3)}; R²<sub>pred</sub> = ${rpN(d.r2pred, 3)}`, '', isFinite(d.r2pred) && d.r2pred >= f.r2 - 0.15 ? RL('stabil', 'stable') : RL('kemungkinan overfitting', 'possible overfitting')],
        [RL('Normalitas residual (Jarque–Bera)', 'Residual normality (Jarque–Bera)'), `JB = ${rpN(d.jb, 3)}; ${RL('kemencengan', 'skewness')} ${rpN(d.skew, 3)}; ${RL('keruncingan', 'kurtosis')} ${rpN(d.kurt, 3)}`, rpP(d.jbP), d.jbP >= 0.05 ? RL('normal', 'normal') : RL('tidak normal', 'non-normal')],
        [RL('Heteroskedastisitas (Breusch–Pagan)', 'Heteroscedasticity (Breusch–Pagan)'), `BP = ${rpN(d.bp, 3)}`, rpP(d.bpP), !isFinite(d.bpP) ? '–' : d.bpP >= 0.05 ? RL('varians konstan', 'constant variance') : RL('varians tidak konstan', 'non-constant variance')],
        [RL('Multikolinearitas', 'Multicollinearity'), `VIF maks = ${rpN(Math.max(1, ...(R.vif || [1])), 2)}`, '', Math.max(1, ...(R.vif || [1])) < 5 ? RL('aman (< 5)', 'acceptable (< 5)') : RL('tinggi (≥ 5)', 'high (≥ 5)')],
        [RL('Pengamatan berpengaruh (Cook)', 'Influential observations (Cook)'), `D maks = ${rpN(d.cookMax, 3)}; ${d.cookN} ${RL('gate', 'gates')} D > 4/n`, '', d.cookMax > 1 ? RL('ada gate sangat berpengaruh — periksa', 'very influential gate — check') : RL('tidak ada yang dominan', 'none dominant')],
        [RL('Data per parameter', 'Data per parameter'), `${f.n} / ${f.beta.length} = ${rpN(f.n / f.beta.length, 1)}`, '', f.n / f.beta.length >= 10 ? RL('cukup (≥ 10)', 'sufficient (≥ 10)') : RL('kurang (< 10)', 'insufficient (< 10)')]
      ], RL('Diagnostik dan validasi model regresi.', 'Regression diagnostics and validation.'), { cls: 'small' });
    }
    if (o.concl) { h += rpH2(RL('Kesimpulan', 'Conclusions')); h += '<ul class="concl">' + rpModelConclusion(R, d).map(c => `<li>${c}</li>`).join('') + '</ul>'; }
  }
  if (R) h += rpValSection('model', o);
  if (S.models.length) {
    h += rpTable([RL('Model', 'Model'), RL('Rumus', 'Formula'), 'R²', 'n'], S.models.map(m => [rpE(m.name.split(':')[0]), `<code>${rpE(modelFormula(m, 6))}</code>`, rpN(m.r2, 3), rpInt(m.n)]), RL('Model tersimpan (dapat diterapkan pada desain usulan).', 'Saved models (applicable to proposed designs).'), { num: [2, 3], cls: 'small' });
  }
  return h;
}
function rpSecMethods(o) {
  const vga = rpLastRun('vga'), ax = rpLastRun('axial'), sg = rpLastRun('seg'), ag = rpLastRun('agents'), osm = rpLastRun('osm');
  const R = MD.last;
  let h = rpH1(RL('Pembahasan metode (untuk karya tulis ilmiah)', 'Methods (for scientific publications)'));
  h += `<p class="note">${RL('Teks berikut disusun dari pengaturan analisis yang benar-benar dipakai dan dapat disalin/disunting untuk bagian Metode artikel jurnal. Periksa dan sesuaikan dengan konteks penelitian Anda.', 'The text below is generated from the analysis settings actually used and can be copied/edited for the Methods section of a journal article. Check and adapt it to your research context.')}</p>`;
  h += rpH2(RL('Data dan representasi spasial', 'Data and spatial representation'));
  let p = osm ? RL(`Data jaringan jalan dan bangunan diperoleh dari OpenStreetMap (OpenStreetMap contributors, ${new Date(osm.time).getFullYear()}) untuk area ${rpInt(osm.width)} × ${rpInt(osm.width)} m yang berpusat di ${rpN(osm.center[1], 5)}°, ${rpN(osm.center[0], 5)}°. Geometri diproyeksikan ke sistem metrik lokal dan dipotong pada batas area.`, `Street-network and building data were obtained from OpenStreetMap (OpenStreetMap contributors, ${new Date(osm.time).getFullYear()}) for a ${rpInt(osm.width)} × ${rpInt(osm.width)} m area centred at ${rpN(osm.center[1], 5)}°, ${rpN(osm.center[0], 5)}°. Geometries were projected to a local metric system and clipped to the area boundary.`)
    : RL('Denah digital (DXF/GeoJSON) dipakai sebagai dasar; setiap layer diberi peran sebagai penghalang (dinding), garis axial/as jalan, atau diabaikan.', 'A digital plan (DXF/GeoJSON) was used as the base; each layer was assigned the role of barrier (wall), axial/road-centre line, or ignored.');
  if (osm && osm.gob) p += ' ' + RL(`Karena bangunan OSM di area ini belum lengkap, jejak bangunan dilengkapi dengan Google Open Buildings v3 (Sirko dkk., 2021; VIDA, 2024): ${rpInt(osm.gob.n)} bangunan dengan skor <i>confidence</i> ≥ ${rpN(osm.gob.minConf, 2)}${osm.gob.mode === 'fill' ? ', hanya di lokasi yang belum memiliki bangunan OSM (bangunan Google dibuang bila titik beratnya berada di dalam bangunan OSM atau sebaliknya)' : ''}.`, `Because OSM building coverage in this area is incomplete, building footprints were supplemented with Google Open Buildings v3 (Sirko et al., 2021; VIDA, 2024): ${rpInt(osm.gob.n)} buildings with a confidence score ≥ ${rpN(osm.gob.minConf, 2)}${osm.gob.mode === 'fill' ? ', only where no OSM building existed (a Google building was removed when its centroid lay inside an OSM building or vice versa)' : ''}.`);
  if (typeof locMethodText === 'function' && locMethodText()) p += ' ' + locMethodText();
  if (vga) p += ' ' + RL(`Untuk analisis visibilitas, ruang terbuka direpresentasikan dengan grid ${rpN(vga.grid, 3)} ${vga.units || ''} (${rpInt(vga.cells)} sel), resolusi yang mendekati skala tubuh manusia sebagaimana disarankan Turner dkk. (2001).`, `For visibility analysis, open space was represented by a ${rpN(vga.grid, 3)} ${vga.units || ''} grid (${rpInt(vga.cells)} cells), a resolution close to human scale as recommended by Turner et al. (2001).`);
  if (ax) p += ' ' + RL(`Jaringan direpresentasikan sebagai peta axial berisi ${rpInt(ax.lines)} garis (Hillier & Hanson, 1984)${ax.unlinks ? `, dengan ${ax.unlinks} unlink untuk persilangan tidak sebidang` : ''}.`, `The network was represented as an axial map of ${rpInt(ax.lines)} lines (Hillier & Hanson, 1984)${ax.unlinks ? `, with ${ax.unlinks} unlinks for grade-separated crossings` : ''}.`);
  if (sg) p += ' ' + RL(`Peta segmen (${rpInt(sg.N)} segmen) dibentuk dari ${sg.src === 'axial' ? 'peta axial dengan penghapusan stub ' + rpN(sg.stub * 100, 0) + '%' : 'garis tengah jalan (Turner, 2007)' + (sg.merge != null ? `; potongan segaris digabung dengan Douglas–Peucker, simpangan maks. ${rpN(sg.merge)}` : '')}.`, `A segment map (${rpInt(sg.N)} segments) was derived from ${sg.src === 'axial' ? 'the axial map with ' + rpN(sg.stub * 100, 0) + '% stub removal' : 'road-centre lines (Turner, 2007)' + (sg.merge != null ? `; collinear pieces were merged with Douglas–Peucker, max. deviation ${rpN(sg.merge)}` : '')}.`);
  if (typeof pathReportText === 'function' && pathReportText()) p += ' ' + pathReportText();
  h += `<p>${p}</p>`;
  h += rpH2(RL('Ukuran konfigurasi dan radius', 'Configurational measures and radii'));
  p = '';
  if (vga) p += RL(`VGA menghasilkan connectivity, integrasi visual [HH]${vga.radius > 0 ? ` global dan radius ${vga.radius}` : ' global'}${vga.local ? ', koefisien klaster, control, controllability' : ''}${vga.iso ? ', serta properti isovist (Benedikt, 1979)' : ''}. `, `VGA produced connectivity, visual integration [HH]${vga.radius > 0 ? ` at global and radius-${vga.radius} scales` : ' (global)'}${vga.local ? ', clustering coefficient, control and controllability' : ''}${vga.iso ? ', and isovist properties (Benedikt, 1979)' : ''}. `);
  if (ax) p += RL(`Analisis axial menghitung integrasi [HH] dan choice pada radius ${rpRadii(ax.radii, 'steps')}, dengan R3 sebagai ukuran lokal pejalan kaki yang lazim. `, `Axial analysis computed integration [HH] and choice at radii ${rpRadii(ax.radii, 'steps')}, R3 being the customary local pedestrian measure. `);
  if (sg) p += RL(`Analisis segmen ${sg.at === 'tulip' ? `tulip ${sg.bins} bin` : sg.at} dijalankan pada radius ${({ metric: 'metrik', steps: 'langkah', angular: 'sudut' })[sg.rtype]} ${rpRadii(sg.radii, sg.rtype)}; ukuran choice dan integrasi dinormalisasi menjadi NACH dan NAIN (Hillier, Yang & Turner, 2012) agar dapat dibandingkan antarradius dan antarkota. Radius 400–800 m mewakili jangkauan jalan kaki lokal, sedangkan radius ≥ 2 km dan n mewakili struktur kota.`,
    `${sg.at === 'tulip' ? `Tulip (${sg.bins}-bin)` : sg.at} segment analysis was run at ${sg.rtype} radii ${rpRadii(sg.radii, sg.rtype)}; choice and integration were normalised into NACH and NAIN (Hillier, Yang & Turner, 2012) to allow comparison across radii and cities. Radii of 400–800 m represent local walking catchments, whereas radii ≥ 2 km and n represent city-scale structure.`);
  if (ag) p += ' ' + RL(`Pergerakan disimulasikan dengan model agen berbasis visibilitas (Turner & Penn, 2002) selama ${rpInt(ag.steps)} langkah waktu.`, `Movement was simulated with a visibility-based agent model (Turner & Penn, 2002) over ${rpInt(ag.steps)} time steps.`);
  h += `<p>${p || '—'}</p>`;
  h += rpH2(RL('Perangkat lunak dan algoritma', 'Software and algorithms'));
  h += `<p>${RL(`Semua perhitungan dilakukan dengan ${APP_NAME} versi ${APP_VERSION} (aplikasi web sumber terbuka, lisensi GPL-3.0) yang menerapkan ulang algoritma depthmapX (depthmapX development team; Turner, 2001) dalam JavaScript dan menjalankannya paralel di peramban. Kedalaman graf dihitung dengan <i>breadth-first search</i> (VGA, axial) dan algoritma Dijkstra dengan antrean bin (segmen sudut/tulip); choice dihitung dengan penelusuran rute terpendek. Kesesuaian numerik dengan depthmapX 0.8.0 telah diverifikasi pada data uji (hasil identik untuk ukuran utama).`,
    `All computations were performed with ${APP_NAME} version ${APP_VERSION} (an open-source web application, GPL-3.0) that re-implements the depthmapX algorithms (depthmapX development team; Turner, 2001) in JavaScript and runs them in parallel in the browser. Graph depths are computed by breadth-first search (VGA, axial) and by Dijkstra's algorithm with a bin queue (angular/tulip segment analysis); choice is computed by shortest-route tracing. Numerical agreement with depthmapX 0.8.0 was verified on test data (identical results for the main measures).`)}</p>`;
  if (R) {
    h += rpH2(RL('Pengamatan dan pemodelan statistik', 'Observation and statistical modelling'));
    const f = R.fit;
    h += `<p>${RL(`Pergerakan pejalan kaki diamati di ${f.n} gate (garis pengamatan melintang jalan) dan diubah menjadi hitungan per jam. Variabel respons ${rpE(TRANSFORMS[R.y.tr].name(R.y.col))} dimodelkan dengan regresi linear berganda (OLS) terhadap ${R.xs.map(x => rpE(TRANSFORMS[x.tr].name(x.col))).join(', ')}. Variabel dipertahankan bila |t| > 2 dan p < 0,01; multikolinearitas diperiksa dengan VIF.`,
      `Pedestrian movement was observed at ${f.n} gates (observation lines across streets) and converted to hourly counts. The response ${rpE(TRANSFORMS[R.y.tr].name(R.y.col))} was modelled by multiple linear regression (OLS) on ${R.xs.map(x => rpE(TRANSFORMS[x.tr].name(x.col))).join(', ')}. Variables were retained if |t| > 2 and p < 0.01; multicollinearity was checked with VIF.`)}</p>`;
  }
  h += rpH2(RL('Metode validasi', 'Validation methods'));
  h += `<ol class="small">
    <li>${RL('<b>Validasi internal (sifat konfigurasi):</b> intelligibility (R² Connectivity–integrasi global) dan synergy (R² integrasi lokal–global) (Hillier, 1996).', '<b>Internal validation (configurational properties):</b> intelligibility (R² connectivity–global integration) and synergy (R² local–global integration) (Hillier, 1996).')}</li>
    <li>${RL('<b>Validasi eksternal:</b> korelasi ukuran konfigurasi dengan pergerakan teramati (gate count, ln(Y+2)) pada beberapa radius untuk memilih skala yang paling menjelaskan pergerakan (Hillier dkk., 1993; Penn dkk., 1998); pada VGA, korelasi dengan Gate Counts simulasi agen (Turner & Penn, 2002).', '<b>External validation:</b> correlation of configurational measures with observed movement (gate counts, ln(Y+2)) at several radii to select the scale that best explains movement (Hillier et al., 1993; Penn et al., 1998); for VGA, correlation with agent-simulated Gate Counts (Turner & Penn, 2002).')}</li>
    <li>${RL('<b>Kekokohan:</b> pemeriksaan efek tepi (rasio nilai di pita 10% tepi terhadap inti; gunakan area penyangga ±1–2 km), sensitivitas radius, dan—untuk VGA—sensitivitas ukuran grid (ulangi pada dua resolusi).', '<b>Robustness:</b> edge-effect check (ratio of values in the 10% edge band to the core; use a buffer of ±1–2 km), radius sensitivity and—for VGA—grid-size sensitivity (repeat at two resolutions).')}</li>
    ${R ? `<li>${RL('<b>Validasi model regresi:</b> validasi silang leave-one-out (PRESS, R² prediksi), normalitas residual (Jarque–Bera), heteroskedastisitas (Breusch–Pagan), multikolinearitas (VIF < 5), pengamatan berpengaruh (jarak Cook), dan ≥ 10 observasi per parameter.', '<b>Regression model validation:</b> leave-one-out cross-validation (PRESS, predicted R²), residual normality (Jarque–Bera), heteroscedasticity (Breusch–Pagan), multicollinearity (VIF < 5), influential observations (Cook\'s distance) and ≥ 10 observations per parameter.')}</li>` : ''}
    <li>${RL('<b>Verifikasi perangkat lunak:</b> kesesuaian numerik dengan depthmapX 0.8.0 pada data uji yang sama.', '<b>Software verification:</b> numerical agreement with depthmapX 0.8.0 on the same test data.')}</li></ol>`;
  h += rpH2(RL('Keterbatasan', 'Limitations'));
  h += `<p>${RL('Ukuran space syntax menggambarkan potensi yang ditimbulkan konfigurasi ruang, bukan pergerakan aktual; pengaruh guna lahan, kepadatan, iklim, dan budaya perlu dimasukkan sebagai variabel terpisah. Hasil peka terhadap batas area (efek tepi), kelengkapan data (data OSM bergantung pada pemeta sukarelawan), cara menggambar garis axial, dan resolusi grid VGA.', 'Space syntax measures describe the potential generated by spatial configuration, not actual movement; land use, density, climate and culture must be included as separate variables. Results are sensitive to the study boundary (edge effects), data completeness (OSM depends on volunteer mappers), how axial lines are drawn, and the VGA grid resolution.')}</p>`;
  return h;
}
function rpSecConclusion() {
  let h = rpH1(RL('Kesimpulan umum', 'General conclusions'));
  const items = [];
  for (const k of ['vga', 'axial', 'seg']) { const c = rpConclusions(k); if (c.length) items.push(`<li><b>${({ vga: 'VGA', axial: RL('Axial', 'Axial'), seg: RL('Segmen', 'Segment') })[k]}:</b> ${c[0]}${c[1] ? ' ' + c[1] : ''}</li>`); }
  if (S.isoPath && IA.frames) { const c = rpIsoConclusions(iaSummary(1500)); if (c.length) items.push(`<li><b>${RL('Animasi isovist', 'Isovist animation')}:</b> ${c[0]} ${c[1] || ''}</li>`); }
  if (MD.last) { let d = null; try { d = Geo.Stat.diagnostics(MD.last.D.X, MD.last.D.y, MD.last.fit); } catch (e) { d = null; } const c = rpModelConclusion(MD.last, d); items.push(`<li><b>${RL('Model', 'Model')}:</b> ${c[0]} ${c[c.length - 1]}</li>`); }
  h += items.length ? `<ul class="concl">${items.join('')}</ul>` : `<p>${RL('Belum ada analisis yang dijalankan.', 'No analysis has been run yet.')}</p>`;
  h += `<p class="note">${RL('Kesimpulan ini dihasilkan otomatis dari statistik hasil analisis. Periksa dan lengkapi dengan pengamatan lapangan serta konteks tapak sebelum dipakai dalam laporan akhir.', 'These conclusions are generated automatically from the result statistics. Check and complement them with field observation and site context before using them in a final report.')}</p>`;
  return h;
}
function rpSecRefs() {
  const y = new Date().getFullYear();
  const refs = [
    `Cullen, G. (1961). <i>Townscape</i>. London: Architectural Press.`,
    `Benedikt, M. L. (1979). To take hold of space: isovists and isovist fields. <i>Environment and Planning B</i>, 6(1), 47–65.`,
    `Douglas, D. H., & Peucker, T. K. (1973). Algorithms for the reduction of the number of points required to represent a digitized line or its caricature. <i>Cartographica</i>, 10(2), 112–122.`,
    `Brandes, U. (2001). A faster algorithm for betweenness centrality. <i>Journal of Mathematical Sociology</i>, 25(2), 163–177.`,
    `depthmapX development team. depthmapX (${RL('Versi', 'Version')} 0.8.0) [${RL('Perangkat lunak komputer', 'Computer software')}]. https://github.com/SpaceGroupUCL/depthmapX`,
    `Freeman, L. C. (1977). A set of measures of centrality based on betweenness. <i>Sociometry</i>, 40(1), 35–41.`,
    `Hillier, B. (1996). <i>Space is the Machine</i>. Cambridge University Press.`,
    `Tarjan, R. (1972). Depth-first search and linear graph algorithms. <i>SIAM Journal on Computing</i>, 1(2), 146–160.`,
    `Hillier, B., & Hanson, J. (1984). <i>The Social Logic of Space</i>. Cambridge University Press.`,
    `Hillier, B., Penn, A., Hanson, J., Grajewski, T., & Xu, J. (1993). Natural movement: or, configuration and attraction in urban pedestrian movement. <i>Environment and Planning B</i>, 20(1), 29–66.`,
    `Hillier, B., Yang, T., & Turner, A. (2012). Normalising least angle choice in Depthmap and how it opens up new perspectives on the global and local analysis of city space. <i>Journal of Space Syntax</i>, 3(2), 155–193.`,
    `OpenStreetMap contributors. (${y}). <i>OpenStreetMap</i> [${RL('Data set', 'Data set')}; ODbL]. https://www.openstreetmap.org`,
    `Penn, A., Hillier, B., Banister, D., & Xu, J. (1998). Configurational modelling of urban movement networks. <i>Environment and Planning B</i>, 25(1), 59–84.`,
    `${APP_NAME} (${y}). ${APP_NAME} (${RL('Versi', 'Version')} ${APP_VERSION}) [${RL('Perangkat lunak komputer', 'Computer software')}; GPL-3.0]. https://sintaksruang.iclass.id`,
    `Turner, A. (2001). Depthmap: a program to perform visibility graph analysis. <i>Proceedings of the 3rd International Space Syntax Symposium</i>, Atlanta.`,
    `Turner, A. (2007). From axial to road-centre lines: a new representation for space syntax and a new model of route choice for transport network analysis. <i>Environment and Planning B</i>, 34(3), 539–555.`,
    `Turner, A., Doxa, M., O'Sullivan, D., & Penn, A. (2001). From isovists to visibility graphs: a methodology for the analysis of architectural space. <i>Environment and Planning B</i>, 28(1), 103–121.`,
    `Turner, A., & Penn, A. (2002). Encoding natural movement as an agent-based system: an investigation into human pedestrian behaviour in the built environment. <i>Environment and Planning B</i>, 29(4), 473–490.`,
    `Watts, D. J., & Strogatz, S. H. (1998). Collective dynamics of 'small-world' networks. <i>Nature</i>, 393, 440–442.`
  ];
  { const er = typeof pathReportRef === 'function' ? pathReportRef() : null; if (er) refs.splice(refs.findIndex(r => r.startsWith('Freeman')), 0, er); }
  // 1.25.0: bangunan Google Open Buildings → rujukan dataset Google + salinan VIDA (urut abjad)
  { const og = rpLastRun('osm'); if (og && og.gob) {
    refs.push(`Sirko, W., Kashubin, S., Ritter, M., Annkah, A., Bouchareb, Y. S. E., Dauphin, Y., Keysers, D., Neumann, M., Cisse, M., & Quinn, J. (2021). Continental-scale building detection from high resolution satellite imagery. <i>arXiv</i>, 2107.12283. ${RL('Data set', 'Data set')} Google Open Buildings v3 (CC BY 4.0): https://sites.research.google/open-buildings/`,
      `VIDA. (2024). <i>Google-Microsoft Open Buildings — combined by VIDA</i> (${RL('Versi', 'Version')} 2.0) [${RL('Data set', 'Data set')}; ODbL]. Source Cooperative. https://source.coop/vida/google-microsoft-open-buildings`);
    refs.sort((a, b) => a.replace(/<[^>]+>/g, '').localeCompare(b.replace(/<[^>]+>/g, '')));
  } }
  return rpH1(RL('Daftar pustaka', 'References')) + `<ol class="refs">${refs.map(r => `<li>${r}</li>`).join('')}</ol>`;
}
function rpSecAppendix(o) {
  let h = `<h1 class="app">${RL('Lampiran', 'Appendices')}</h1>`;
  const sv = RP.sec; RP.sec = 0;
  for (const key of ['vga', 'axial', 'seg']) {
    const M = rpMapOf(key); if (!M || !M.attrNames || !M.attrNames.length) continue;
    const K = rpKeys(key, M);
    h += `<h2>A. ${RL('Data hasil', 'Result data')} — ${({ vga: 'VGA', axial: 'Axial', seg: RL('Segmen', 'Segment') })[key]}</h2>`;
    const cols = M.attrNames.filter(c => !/^(Gate_ID|Axial Line Ref)$/.test(c) && c !== K.main).slice(0, 5);
    h += rpDataTable(key, M, K.main, [K.main].concat(cols), o.rows, RL('Data per elemen.', 'Per-element data.'));
  }
  h += `<h2>B. ${RL('Kamus kolom', 'Column glossary')}</h2>`;
  const base = c => c.replace(/ R\d+(?:[.,]\d+)?(?: (?:metric|step))?(?= \[|$)/, '').replace(/ \[[^\]]*Wgt\]/, ' [… Wgt]');
  const groups = new Map();
  for (const key of ['vga', 'axial', 'seg']) { const M = rpMapOf(key); if (!M || !M.attrNames) continue; for (const c of M.attrNames) { const b = base(c); if (!groups.has(b)) groups.set(b, { ex: c, rad: new Set() }); const m = c.match(/ (R\d+(?:[.,]\d+)?(?: (?:metric|step))?)(?= \[|$)/); if (m) groups.get(b).rad.add(m[1]); } }
  const rows = [...groups].map(([b, g]) => [rpE(b) + (g.rad.size ? `<br><small>+ ${[...g.rad].slice(0, 8).map(rpE).join(', ')}${g.rad.size > 8 ? ' …' : ''}</small>` : ''), rpE(rpAttrText(b === g.ex || !g.rad.size ? g.ex : b))]);
  h += `<p class="small">${RL('Akhiran radius: tanpa akhiran = global (n); R3 = 3 langkah (axial/VGA); R800 metric = 800 m jarak jalan; R3 step = 3 langkah segmen; R1.00 = 1 belokan siku (radius sudut).', 'Radius suffixes: none = global (n); R3 = 3 steps (axial/VGA); R800 metric = 800 m walking distance; R3 step = 3 segment steps; R1.00 = one right-angle turn (angular radius).')}</p>`;
  if (rows.length) h += rpTable([RL('Kolom', 'Column'), RL('Arti', 'Meaning')], rows.slice(0, 120), RL('Arti setiap kolom hasil.', 'Meaning of every result column.'), { cls: 'small gloss' });
  if ((S.runs || []).length) {
    h += `<h2>C. ${RL('Riwayat analisis', 'Analysis log')}</h2>`;
    h += rpTable(['#', RL('Analisis', 'Analysis'), RL('Pengaturan', 'Settings'), RL('Waktu', 'Time')], S.runs.map((r, i) => [String(i + 1), rpRunName(r.type), rpSettingsText(r), new Date(r.time).toLocaleString(rpLoc(), { dateStyle: 'short', timeStyle: 'medium' })]), RL('Semua analisis yang dijalankan pada proyek ini (untuk keterulangan).', 'All analyses run in this project (for reproducibility).'), { cls: 'small' });
  }
  h += rpSecValAppendix(o);
  RP.sec = sv;
  return h;
}
/* teks arti kolom (dari penjelasan (i)); bahasa mengikuti laporan */
function rpAttrText(c) {
  let html = '';
  try { html = attrInfoDesc(c, RP.lang); } catch (e) { html = ''; }
  const d = document.createElement('div'); d.innerHTML = html;
  const t = (d.textContent || '').replace(/\s+/g, ' ').trim();
  return t.length > 260 ? t.slice(0, 257).replace(/\s+\S*$/, '') + '…' : t;
}

/* ---------- dokumen ---------- */
const RP_CSS = `@page{size:A4;margin:18mm 16mm 20mm 18mm}
.vok{color:#0a7d32;font-weight:600}.vbad{color:#c0262d;font-weight:700}.vexp{color:#8a5a00;font-weight:600}
table.vtab td,table.vtab th,table.vdata td,table.vdata th{font-size:7.2pt;padding:2px 3px}table.vtab td.n,table.vdata td.n{white-space:nowrap}
ol.worked{font-size:9.5pt}ol.worked li{margin:2px 0}h3{font-size:10.5pt;margin:12px 0 4px}
*{box-sizing:border-box}
html{background:#e9ecf1}
body{font:10.5pt/1.5 "Segoe UI",Roboto,"Helvetica Neue",Arial,sans-serif;color:#1b2230;margin:0}
.page{background:#fff;width:210mm;min-height:297mm;margin:12px auto;padding:18mm 16mm 20mm 18mm;box-shadow:0 2px 12px rgba(0,0,0,.15)}
.edit-note{position:sticky;top:0;z-index:5;background:#fff7e6;border-bottom:1px solid #f5c26b;color:#7a4b00;font-size:9.5pt;padding:6px 12px;text-align:center}
h1{font-size:15pt;margin:20pt 0 8pt;padding-bottom:3pt;border-bottom:1.5pt solid #1b2230;page-break-after:avoid;break-after:avoid}
h1.sec-break{page-break-before:always;break-before:page}
h2{font-size:12pt;margin:14pt 0 6pt;page-break-after:avoid;break-after:avoid}
p{margin:0 0 7pt;text-align:justify}
.cover{text-align:center;padding:40mm 0 20mm}
.cover h1{border:0;font-size:22pt;margin:0 0 6mm}
.cover .sub{font-size:12pt;color:#3b4252}
.cover .meta{margin-top:18mm;font-size:11pt;line-height:1.8}
.cover .soft{margin-top:30mm;font-size:9pt;color:#6b7383}
figure{margin:8pt 0 12pt;text-align:center;page-break-inside:avoid;break-inside:avoid}
figure img.map{max-width:100%;max-height:150mm;border:1px solid #d6dbe3}
figure svg.sc{max-width:100%;height:auto}
.jgsvg svg{max-width:100%;height:auto;display:block;margin:0 auto}
figcaption{font-size:9pt;color:#3b4252;margin-top:4pt;text-align:left}
table{border-collapse:collapse;width:100%;margin:6pt 0 12pt;font-size:9pt;page-break-inside:auto}
table.narrow{width:60%}
caption{caption-side:top;text-align:left;font-size:9pt;color:#3b4252;padding-bottom:3pt}
th,td{border-bottom:1px solid #d6dbe3;padding:2.5pt 5pt;vertical-align:top;text-align:left}
th{background:#f1f3f7;font-weight:600;border-bottom:1.2pt solid #9aa3b2}
td.n,th.n{text-align:right;font-variant-numeric:tabular-nums}
tr{page-break-inside:avoid;break-inside:avoid}
table.data td,table.data th{font-size:8pt;padding:1.5pt 4pt}
table.gloss td:first-child{white-space:nowrap;font-weight:600}
.eq{display:flex;align-items:center;justify-content:space-between;gap:10pt;background:#f6f8fb;border-left:3pt solid #2f6fe0;padding:5pt 9pt;margin:6pt 0 2pt;font-family:"Cambria Math","Times New Roman",serif;font-size:11pt;page-break-inside:avoid}
.eqn{color:#6b7383;font-family:inherit;font-size:9.5pt}
.eqnote{font-size:9pt;color:#3b4252;margin:0 0 8pt 12pt}
.note{background:#f6f8fb;border-radius:4pt;padding:5pt 8pt;font-size:9pt;color:#3b4252}
ul.concl li{margin-bottom:4pt}
ol.refs li{margin-bottom:4pt;font-size:9.5pt}
code{font:8.5pt Consolas,monospace;word-break:break-word}
.toc{font-size:10pt}
.toc a{color:#1b2230;text-decoration:none}
.foot{font-size:8pt;color:#6b7383;border-top:1px solid #d6dbe3;margin-top:16pt;padding-top:4pt}
@media print{html{background:#fff}.page{box-shadow:none;margin:0;padding:0;width:auto;min-height:0}.edit-note{display:none}[contenteditable]{outline:none}}`;
function rpOpts() {
  const g = id => { const e = $('#' + id); return e ? e.checked : true; };
  return { maps: g('rpSecMaps'), stats: g('rpSecStats'), formula: g('rpSecFormula'), valid: g('rpSecValid'), recheck: g('rpSecRecheck'), method: g('rpSecMethod'), concl: g('rpSecConcl'), refs: g('rpSecRef'), data: g('rpSecData'), log: !!($('#rpSecLog') && $('#rpSecLog').checked), locMulti: g('rpSecLocMulti'), sat: g('rpSecSat'), rows: parseInt(($('#rpRows') || { value: 50 }).value, 10) || 50, valK: valK() };
}
function rpMeta() {
  const v = id => (($('#' + id) || {}).value || '').trim();
  return { title: v('rpTitle'), author: v('rpAuthor'), inst: v('rpInst'), site: v('rpSite') };
}
async function reportBuild(opt, meta, lang) {
  RP.lang = lang || RP.lang || 'id';
  RP.fig = RP.tab = RP.eq = RP.sec = RP.sub = 0;
  opt = Object.assign({ maps: true, stats: true, formula: true, valid: true, recheck: true, method: true, concl: true, refs: true, data: true, rows: 50, valK: 30 }, opt || {});
  // validasi independen dihitung lebih dulu (tersimpan per hasil analisis; mengganti bahasa tidak menghitung ulang)
  RP.val = opt.recheck ? await valRunAll(opt.valK) : null;
  RP.locImg = typeof locMapImage === 'function' ? await locMapImage() : null;   // peta lokasi (app23_lokasi.js)
  // 1.20.0: peta lokasi bertingkat (pulau → provinsi → lokasi) dan citra satelit; bisa dimatikan di dialog Laporan
  RP.locMulti = opt.locMulti !== false && typeof locMultiImage === 'function' ? await locMultiImage() : null;
  RP.satImg = opt.sat !== false && typeof locSatImage === 'function' ? await locSatImage() : null;
  meta = meta || {};
  const date = new Date().toLocaleDateString(rpLoc(), { day: 'numeric', month: 'long', year: 'numeric' });
  const title = meta.title || RL('Laporan Analisis Space Syntax', 'Space Syntax Analysis Report');
  const locTxt = typeof locLine === 'function' ? locLine(RP.lang === 'en') : '';
  let body = `<section class="cover"><h1>${rpE(title)}</h1><div class="sub">${meta.site ? rpE(meta.site) + '<br>' : ''}${locTxt ? `<small>${rpE(locTxt)}</small><br>` : ''}${RL('Analisis konfigurasi ruang dengan metode space syntax', 'Spatial configuration analysis using space syntax')}</div>
    <div class="meta">${meta.author ? `<b>${rpE(meta.author)}</b><br>` : ''}${meta.inst ? rpE(meta.inst) + '<br>' : ''}${date}</div>
    <div class="soft">${RL('Disusun dengan', 'Prepared with')} ${APP_NAME} ${APP_VERSION} · ${RL('algoritma depthmapX', 'depthmapX algorithms')} · https://sintaksruang.iclass.id</div></section>`;
  const parts = [];
  parts.push(rpSecIntro(opt));
  { const s = typeof rpSecNet === 'function' ? rpSecNet(opt) : ''; if (s) parts.push(s); }
  for (const k of ['vga', 'axial', 'seg']) { const s = await rpSecMap(k, opt); if (s) parts.push(s); await nextPaint(); }
  { const s = await rpSecIsoPath(opt); if (s) parts.push(s); }
  { const s = typeof rpSecJgraph === 'function' ? await rpSecJgraph(opt) : ''; if (s) parts.push(s); }
  const m = rpSecModel(opt); if (m) parts.push(m);
  { const v = rpSecValSummary(opt); if (v) parts.push(v); }
  if (opt.method) parts.push(rpSecMethods(opt));
  if (opt.concl) parts.push(rpSecConclusion());
  if (opt.refs) parts.push(rpSecRefs());
  if (opt.data) parts.push(rpSecAppendix(opt));
  else if (opt.recheck && RP.val) parts.push(`<h1 class="app">${RL('Lampiran', 'Appendices')}</h1>` + rpSecValAppendix(opt));
  if (opt.log && typeof ALOG !== 'undefined') { const s = ALOG.reportSection(); if (s) parts.push(s); }   // lampiran log eksekusi (app22_log.js)
  // daftar isi
  const toc = [];
  const all = parts.join('');
  all.replace(/<h1 id="s(\d+)">([\s\S]*?)<\/h1>/g, (mm, n, t) => { toc.push(`<li><a href="#s${n}">${t}</a></li>`); return mm; });
  body += `<section><h1 class="sec-break">${RL('Daftar isi', 'Contents')}</h1><ol class="toc" style="list-style:none;padding-left:0">${toc.join('')}</ol></section>`;
  body += all.replace(/<h1 id="s1">/, '<h1 id="s1" class="sec-break">');
  body += `<div class="foot">${RL(`Dibuat ${new Date().toLocaleString(rpLoc())} dengan ${APP_NAME} ${APP_VERSION}. Peta OSM © kontributor OpenStreetMap (ODbL).${typeof gobPresent === 'function' && gobPresent() ? ' Bangunan Google Open Buildings © Google (CC BY 4.0), via VIDA/Source Cooperative (ODbL).' : ''}`, `Generated ${new Date().toLocaleString(rpLoc())} with ${APP_NAME} ${APP_VERSION}. OSM maps © OpenStreetMap contributors (ODbL).${typeof gobPresent === 'function' && gobPresent() ? ' Google Open Buildings © Google (CC BY 4.0), via VIDA/Source Cooperative (ODbL).' : ''}`)}</div>`;
  return `<!DOCTYPE html><html lang="${RP.lang}"><head><meta charset="utf-8"><title>${rpE(title)}</title><style>${RP_CSS}</style></head><body><div class="edit-note">${RL('Pratinjau A4 — teks dapat diedit langsung (klik lalu ketik) sebelum dicetak. Gunakan "Cetak / PDF" dan pilih ukuran kertas A4.', 'A4 preview — text can be edited directly (click and type) before printing. Use "Print / PDF" and choose A4 paper.')}</div><div class="page" contenteditable="true" spellcheck="false">${body}</div></body></html>`;
}

/* ---------- grafik garis (SVG) ---------- */
function rpLine(x, series, o) {
  o = o || {};
  const W = o.w || 560, H = o.h || 240, L = 62, R = 14, T = 16, B = 46;
  let x0 = Infinity, x1 = -Infinity, y0 = o.y0 !== undefined ? o.y0 : Infinity, y1 = -Infinity;
  for (const v of x) { if (v < x0) x0 = v; if (v > x1) x1 = v; }
  for (const [ys] of series) for (const v of ys) if (isFinite(v)) { if (v < y0) y0 = v; if (v > y1) y1 = v; }
  if (!isFinite(x0) || !isFinite(y0) || x1 <= x0) return '';
  if (y1 <= y0) y1 = y0 + 1;
  const X = v => L + (v - x0) / (x1 - x0) * (W - L - R), Y = v => H - B - (v - y0) / (y1 - y0) * (H - T - B);
  let ax = `<rect x="${L}" y="${T}" width="${W - L - R}" height="${H - T - B}" fill="none" stroke="#9aa3b2"/>`;
  for (const t of rpTicks(x0, x1, 6)) { if (t < x0 || t > x1) continue; ax += `<line x1="${X(t)}" x2="${X(t)}" y1="${H - B}" y2="${H - B + 5}" stroke="#9aa3b2"/><text x="${X(t)}" y="${H - B + 18}" text-anchor="middle">${rpN(t, 3)}</text>`; }
  for (const t of rpTicks(y0, y1, 4)) { if (t < y0 || t > y1) continue; ax += `<line x1="${L - 5}" x2="${W - R}" y1="${Y(t)}" y2="${Y(t)}" stroke="#e3e7ee"/><text x="${L - 8}" y="${Y(t) + 4}" text-anchor="end">${rpN(t, 3)}</text>`; }
  ax += `<text x="${(L + W - R) / 2}" y="${H - 8}" text-anchor="middle" class="al">${rpE(o.xl || '')}</text>`;
  ax += `<text transform="translate(14 ${(T + H - B) / 2}) rotate(-90)" text-anchor="middle" class="al">${rpE(o.yl || '')}</text>`;
  let lines = '';
  for (const [ys, , col] of series) {
    let d = ''; for (let i = 0; i < x.length; i++) if (isFinite(ys[i])) d += (d ? 'L' : 'M') + X(x[i]).toFixed(1) + ' ' + Y(ys[i]).toFixed(1);
    lines += `<path d="${d}" fill="none" stroke="${col || '#0e7c86'}" stroke-width="1.8"/>`;
  }
  for (const [mx, col] of o.marks || []) lines += `<line x1="${X(mx)}" x2="${X(mx)}" y1="${T}" y2="${H - B}" stroke="${col}" stroke-dasharray="4 3"/>`;
  return `<svg class="sc" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" xmlns="http://www.w3.org/2000/svg"><style>text{font:11px sans-serif;fill:#3b4252}.al{font-size:12px;fill:#1b2230}</style>${ax}${lines}</svg>`;
}
/* ---------- animasi isovist sepanjang jalur ---------- */
function rpIsoConclusions(sm) {
  if (!sm) return [];
  const R = sm.rows, u = S.units ? ' ' + S.units : '', u2 = S.units ? ' ' + S.units + '²' : '';
  const A = R.map(r => r.area), mean = A.reduce((a, b) => a + b, 0) / A.length;
  let iMax = 0, iMin = 0, iJump = 1, jump = 0;
  A.forEach((a, i) => { if (a > A[iMax]) iMax = i; if (a < A[iMin]) iMin = i; if (i && Math.abs(a - A[i - 1]) > jump) { jump = Math.abs(a - A[i - 1]); iJump = i; } });
  const C = R.map(r => r.compactness).filter(isFinite), cm = C.reduce((a, b) => a + b, 0) / Math.max(1, C.length);
  const O = R.map(r => r.occlusivity), om = O.reduce((a, b) => a + b, 0) / O.length;
  const out = [];
  out.push(RL(`Sepanjang jalur ${rpN(sm.len, 1)}${u} (${sm.pts} titik), luas bidang pandang berkisar ${rpN(A[iMin], 1)}–${rpN(A[iMax], 1)}${u2} (rata-rata ${rpN(mean, 1)}${u2}).`,
    `Along the ${rpN(sm.len, 1)}${u} path (${sm.pts} points), the visible area ranges from ${rpN(A[iMin], 1)} to ${rpN(A[iMax], 1)}${u2} (mean ${rpN(mean, 1)}${u2}).`));
  out.push(RL(`Pandangan paling terbuka berada di jarak ${rpN(R[iMax].d, 1)}${u} dari titik awal (luas ${rpN(A[iMax], 1)}${u2}); paling tertutup di jarak ${rpN(R[iMin].d, 1)}${u} (luas ${rpN(A[iMin], 1)}${u2}).`,
    `The view is most open at ${rpN(R[iMax].d, 1)}${u} from the start (area ${rpN(A[iMax], 1)}${u2}) and most enclosed at ${rpN(R[iMin].d, 1)}${u} (area ${rpN(A[iMin], 1)}${u2}).`));
  if (A.length > 2 && jump > 0) out.push(RL(`Perubahan terbesar antar-bingkai terjadi di jarak ±${rpN(R[iJump].d, 1)}${u}: luas isovist ${A[iJump] > A[iJump - 1] ? 'bertambah' : 'berkurang'} ${rpN(jump, 1)}${u2} dalam satu langkah — biasanya saat melewati pintu, ambang, atau sudut, ketika pandangan tiba-tiba ${A[iJump] > A[iJump - 1] ? 'terbuka' : 'tertutup'}.`,
    `The largest change between frames occurs at ±${rpN(R[iJump].d, 1)}${u}: the isovist area ${A[iJump] > A[iJump - 1] ? 'grows' : 'shrinks'} by ${rpN(jump, 1)}${u2} in one step — typically when passing a door, threshold or corner, where the view suddenly ${A[iJump] > A[iJump - 1] ? 'opens up' : 'closes'}.`));
  out.push(RL(`Kekompakan rata-rata ${rpN(cm, 2)} (${cm >= 0.6 ? 'bidang pandang cenderung bundar dan terbuka' : cm >= 0.3 ? 'bentuk bidang pandang sedang' : 'bidang pandang memanjang/bercabang, khas koridor dan persimpangan'}); oklusivitas rata-rata ${rpN(om, 1)}${u} — makin tinggi, makin banyak tepi tersembunyi yang mengundang penjelajahan.`,
    `Mean compactness is ${rpN(cm, 2)} (${cm >= 0.6 ? 'the field of view tends to be round and open' : cm >= 0.3 ? 'a medium field-of-view shape' : 'an elongated/branching field of view, typical of corridors and junctions'}); mean occlusivity is ${rpN(om, 1)}${u} — the higher, the more hidden edges that invite exploration.`));
  if (sm.cross.length) out.push(RL(`Perhatian: ${sm.cross.length} ruas jalur menembus dinding; periksa kembali titik jalur agar mengikuti pintu.`, `Note: ${sm.cross.length} path leg(s) pass through walls; check the path points so that they follow the doors.`));
  return out;
}
async function rpSecIsoPath(o) {
  const sm = typeof iaSummary === 'function' ? iaSummary(1500) : null;
  if (!sm) return '';
  const R = sm.rows, u = S.units ? ' ' + S.units : '', u2 = S.units ? ' ' + S.units + '²' : '';
  let h = rpH1(RL('Animasi isovist sepanjang jalur', 'Isovist animation along a path'));
  if (o.formula) {
    h += rpH2(RL('Metode, algoritma, dan rumus', 'Method, algorithms and formulas'));
    h += `<p>${RL(`Jalur jelajah terdiri atas ${sm.pts} titik (titik awal, ${sm.pts - 2} titik jelajah, dan titik akhir) dengan panjang L = ${rpN(sm.len, 2)}${u}. Pengamat bergerak dengan kecepatan v = ${rpN(sm.speed, 2)}${u}/detik. Animasi memakai 10 bingkai per detik, sehingga jarak antar-bingkai Δ = v/10 = ${rpN(sm.dl, 3)}${u} dan jumlah bingkai ${rpInt(sm.n)}. Posisi bingkai ke-k diperoleh dengan interpolasi linear pada ruas jalur.`,
      `The exploration path consists of ${sm.pts} points (a start point, ${sm.pts - 2} exploration points and an end point) with length L = ${rpN(sm.len, 2)}${u}. The observer moves at speed v = ${rpN(sm.speed, 2)}${u}/s. The animation uses 10 frames per second, so the spacing between frames is Δ = v/10 = ${rpN(sm.dl, 3)}${u}, giving ${rpInt(sm.n)} frames. The position of frame k is found by linear interpolation along the path legs.`)}</p>`;
    h += rpEq('d<sub>k</sub> = min(k · Δ, L), &nbsp; Δ = v / 10', RL('jarak bingkai ke-k dari titik awal', 'distance of frame k from the start'));
    h += `<p>${RL('Isovist setiap bingkai dihitung secara eksak (Benedikt, 1979; Turner dkk., 2001): sinar ditembakkan dari titik pengamat ke setiap ujung dinding dengan sudut a − ε, a, dan a + ε (ε = 10⁻⁶ rad), lalu titik tumbukan terdekat diurutkan menurut sudut menjadi poligon isovist. Fungsi yang dipakai sama dengan alat isovist titik dan properti isovist per sel VGA.',
      'The isovist of every frame is computed exactly (Benedikt, 1979; Turner et al., 2001): rays are cast from the observer to every wall end at angles a − ε, a and a + ε (ε = 10⁻⁶ rad), and the nearest hit points, sorted by angle, form the isovist polygon. The same function is used by the point isovist tool and the per-cell VGA isovist properties.')}</p>`;
    h += rpEq('A = ½ |Σ (x<sub>i</sub> y<sub>i+1</sub> − x<sub>i+1</sub> y<sub>i</sub>)|', RL('luas isovist (rumus shoelace)', 'isovist area (shoelace formula)'));
    h += rpEq('C = 4πA / P²', RL('kekompakan; P = keliling, 1 = lingkaran', 'compactness; P = perimeter, 1 = circle'));
    h += rpEq('drift = |g − p|, &nbsp; g = (1 / 6A) Σ (x<sub>i</sub> + x<sub>i+1</sub>, y<sub>i</sub> + y<sub>i+1</sub>)(x<sub>i</sub> y<sub>i+1</sub> − x<sub>i+1</sub> y<sub>i</sub>)', RL('jarak dari pengamat p ke titik berat g', 'distance from the observer p to the centroid g'));
    h += `<p>${RL('Oklusivitas = total panjang tepi poligon yang tidak berimpit dengan dinding (tepi "radial" di balik sudut). Radial maks = jarak simpul terjauh; radial min = jarak terdekat ke tepi poligon.', 'Occlusivity = the total length of polygon edges that do not lie on walls (the "radial" edges behind corners). Max radial = distance to the farthest vertex; min radial = the shortest distance to the polygon edge.')}</p>`;
  }
  let iMax = 0; R.forEach((r, i) => { if (r.area > R[iMax].area) iMax = i; });
  if (o.maps) {
    h += rpH2(RL('Hasil', 'Results'));
    const im = typeof iaStill === 'function' ? iaStill(1500, [[0, '#22a559'], [R[iMax].k, '#ff7a00'], [R[R.length - 1].k, '#e5484d']]) : null;
    if (im) h += rpFig(`<img class="map" src="${im.url}" alt="isovist">`, RL(`Jalur jelajah dan isovist di titik awal (hijau), di tempat bidang pandang terluas (oranye, jarak ${rpN(R[iMax].d, 1)}${u}), dan di titik akhir (merah).`, `Exploration path with the isovists at the start (green), at the widest view (orange, distance ${rpN(R[iMax].d, 1)}${u}) and at the end point (red).`));
    const xs = R.map(r => r.d);
    h += rpFig(rpLine(xs, [[R.map(r => r.area), '', '#0e7c86']], { y0: 0, xl: RL('Jarak dari titik awal', 'Distance from the start') + u, yl: RL('Luas isovist', 'Isovist area') + u2, marks: [[R[iMax].d, '#ff7a00']] }), RL('Luas isovist sepanjang jalur.', 'Isovist area along the path.'));
    h += rpFig(rpLine(xs, [[R.map(r => r.occlusivity), '', '#c2410c']], { y0: 0, xl: RL('Jarak dari titik awal', 'Distance from the start') + u, yl: RL('Oklusivitas', 'Occlusivity') + u }), RL('Oklusivitas (panjang tepi tersembunyi) sepanjang jalur.', 'Occlusivity (length of hidden edges) along the path.'));
  }
  if (o.stats) {
    const meas = [['area', 'Isovist Area'], ['perimeter', 'Isovist Perimeter'], ['compactness', 'Isovist Compactness'], ['occlusivity', 'Isovist Occlusivity'], ['maxRadial', 'Isovist Max Radial'], ['minRadial', 'Isovist Min Radial'], ['drift', 'Isovist Drift Magnitude']];
    const rows = meas.map(([k, n]) => { const v = R.map(r => r[k]).filter(isFinite); let mi = 0, ma = 0; v.forEach((x, i) => { if (x < v[mi]) mi = i; if (x > v[ma]) ma = i; }); const mean = v.reduce((a, b) => a + b, 0) / v.length; return [n, rpN(v[mi], 3), rpN(mean, 3), rpN(v[ma], 3), rpN(R[ma].d, 2)]; });
    h += rpTable([RL('Ukuran', 'Measure'), 'Min', RL('Rata-rata', 'Mean'), RL('Maks', 'Max'), RL('Jarak saat maks', 'Distance at max') + u], rows, RL(`Statistik ukuran isovist pada ${rpInt(R.length)} bingkai${sm.step > 1 ? RL(` (setiap ${sm.step} bingkai)`, '') : ''}.`, `Isovist measure statistics over ${rpInt(R.length)} frames${sm.step > 1 ? ` (every ${sm.step}th frame)` : ''}.`));
  }
  if (o.data) {
    const m = Math.max(1, Math.ceil(R.length / Math.min(o.rows || 25, 25)));
    const rows = []; for (let i = 0; i < R.length; i += m) { const r = R[i]; rows.push([rpInt(r.k), rpN(r.d, 2), rpN(r.px, 3), rpN(r.py, 3), rpN(r.area, 3), rpN(r.perimeter, 3), rpN(r.compactness, 3), rpN(r.occlusivity, 3)]); }
    h += rpTable([RL('Bingkai', 'Frame'), RL('Jarak', 'Distance'), 'x', 'y', 'Area', 'Perimeter', 'Compactness', 'Occlusivity'], rows, RL('Cuplikan data per bingkai (data lengkap: tombol "Data CSV" di panel 2).', 'Per-frame data excerpt (full data: the "CSV data" button in panel 2).'), { cls: 'small' });
  }
  if (o.valid) {
    h += rpH2(RL('Validasi', 'Validation'));
    h += `<ul><li>${RL('Konsistensi algoritma: uji otomatis membuktikan kedelapan ukuran isovist dari alat isovist titik identik dengan properti isovist per sel VGA (selisih < 10⁻¹²), dan radial min sama dengan jarak terdekat ke tepi poligon yang dihitung brute force.', 'Algorithm consistency: automated tests show that all eight isovist measures of the point tool are identical to the per-cell VGA isovist properties (difference < 10⁻¹²), and that the min radial equals the brute-force shortest distance to the polygon edge.')}</li>
      <li>${RL('Dapat diperiksa ulang: ambil baris mana pun dari data CSV, pilih alat Isovist, klik di koordinat x, y tersebut → nilai luas, keliling, dan lainnya sama persis.', 'Re-checkable: take any row of the CSV data, choose the Isovist tool and click at those x, y coordinates → the area, perimeter and other values are exactly the same.')}</li>
      <li>${RL('Kekokohan terhadap kecepatan: posisi bingkai ditentukan oleh jarak di sepanjang jalur, sehingga mengubah kecepatan hanya menambah/mengurangi kerapatan bingkai, tanpa mengubah bentuk kurva luas.', 'Robustness to speed: frame positions depend on the distance along the path, so changing the speed only changes how densely frames are sampled, not the shape of the area curve.')}</li>` +
      (sm.cross.length ? `<li>${RL(`Ruas yang menembus dinding: ${sm.cross.map(i => (i + 1) + '–' + (i + 2)).join(', ')} (ditandai merah di peta).`, `Legs passing through walls: ${sm.cross.map(i => (i + 1) + '–' + (i + 2)).join(', ')} (marked red on the map).`)}</li>` : `<li>${RL('Tidak ada ruas jalur yang menembus dinding.', 'No path leg passes through a wall.')}</li>`) + '</ul>';
  }
  if (o.concl) {
    h += rpH2(RL('Kesimpulan', 'Conclusions'));
    h += '<ul class="concl">' + rpIsoConclusions(sm).map(c => `<li>${c}</li>`).join('') + '</ul>';
  }
  h += rpValSection('isoPath', o);
  return h;
}

/* ---------- jendela laporan ---------- */
function reportAvailable() { return ['vga', 'axial', 'seg'].some(k => { const M = rpMapOf(k); return M && M.attrNames && M.attrNames.length; }) || !!MD.last || !!(S.isoPath && IA.frames); }
async function reportOpen() {
  if (S.busy) { toast('Masih ada proses berjalan.', 'warn'); return; }
  if (!reportAvailable()) { toast('Belum ada hasil analisis untuk dilaporkan. Jalankan VGA, analisis axial, atau analisis segmen dulu.', 'warn', 7000); return; }
  const m = $('#reportModal'); m.hidden = false;
  if (typeof locSyncUI === 'function') locSyncUI();   // koordinat lokasi (app23)
  let saved = {}; try { saved = JSON.parse(localStorage.getItem('sr_report') || '{}'); } catch (e) { saved = {}; }
  for (const k of ['rpTitle', 'rpAuthor', 'rpInst', 'rpSite']) if ($('#' + k) && !$('#' + k).value && saved[k]) $('#' + k).value = saved[k];
  if (!$('#rpLang').dataset.set) { $('#rpLang').value = typeof LANG !== 'undefined' ? LANG : 'id'; }
  await reportRefresh();
}
function reportClose() { $('#reportModal').hidden = true; }
async function reportRefresh() {
  if (RP.busy) return;
  RP.busy = true;
  try {
    const meta = rpMeta();
    try { localStorage.setItem('sr_report', JSON.stringify({ rpTitle: meta.title, rpAuthor: meta.author, rpInst: meta.inst, rpSite: meta.site })); } catch (e) { /* abaikan */ }
    let html = '';
    const ok = await withBusy('Menyusun laporan', async (prog) => {
      prog(null, 'Menggambar peta, scatter, dan tabel…');
      html = await reportBuild(rpOpts(), meta, $('#rpLang').value);
    });
    if (!ok) return;
    RP.html = html;
    $('#rpFrame').srcdoc = html;
  } finally { RP.busy = false; }
}
function reportCurrentHTML() {
  const f = $('#rpFrame');
  try { const d = f.contentDocument; if (d && d.documentElement && d.body && d.body.innerHTML.length > 100) return '<!DOCTYPE html>\n' + d.documentElement.outerHTML; } catch (e) { /* abaikan */ }
  return RP.html;
}
function reportPrint() {
  const f = $('#rpFrame');
  if (!RP.html) { toast('Pratinjau belum siap.', 'warn'); return; }
  try { f.contentWindow.focus(); f.contentWindow.print(); }
  catch (e) { toast('Pencetakan diblokir browser. Gunakan "Unduh HTML", buka file tersebut, lalu cetak (Ctrl+P).', 'warn', 9000); }
}
function reportDownload() {
  const html = reportCurrentHTML();
  if (!html) { toast('Pratinjau belum siap.', 'warn'); return; }
  download(baseName() + '_laporan.html', new Blob([html], { type: 'text/html' }));
  toast('Laporan diunduh (HTML). Buka di browser lalu cetak/simpan sebagai PDF (A4).', 'ok', 7000);
}
async function reportQuickDownload() {
  if (!reportAvailable()) { toast('Belum ada hasil analisis untuk dilaporkan.', 'warn'); return; }
  let html = '';
  const ok = await withBusy('Menyusun laporan', async () => { html = await reportBuild(rpOpts(), rpMeta(), ($('#rpLang') && $('#rpLang').value) || (typeof LANG !== 'undefined' ? LANG : 'id')); });
  if (!ok) return;
  RP.html = html;
  download(baseName() + '_laporan.html', new Blob([html], { type: 'text/html' }));
  toast('Laporan diunduh (HTML). Buka di browser lalu cetak/simpan sebagai PDF (A4).', 'ok', 7000);
}

/* ---------- kartu "Kesimpulan" di panel kanan ---------- */
let conclSig = '';
function conclRefresh() {
  const box = $('#conclBody'); if (!box) return;
  const A = S.active, M = rpMapOf(A);
  const isoReady = !!(S.isoPath && IA.frames && IA.cache.size >= IA.frames.length);
  const jgReady = A === 'vga' && typeof jgValid === 'function' && jgVgaDone() && jgValid() && JG.root >= 0;
  const sig = [A, M ? M.attrNames.length : 0, M && M.version, S.runs ? S.runs.length : 0, typeof LANG !== 'undefined' ? LANG : 'id', isoReady ? IA.frames.length + ':' + IA.len : 0, jgReady ? JG.R.k + ':' + JG.merges.length + ':' + JG.G.md[0] : 0].join('|');
  if (sig === conclSig) return;
  conclSig = sig;
  const lang0 = RP.lang; RP.lang = typeof LANG !== 'undefined' ? LANG : 'id';
  try {
    const cs = A === 'plan' ? [] : rpConclusions(A);
    if (isoReady && (A === 'plan' || A === 'vga')) cs.push(...rpIsoConclusions(iaSummary(1500)).slice(1, 3).map(c => '<b>' + RL('Jalur isovist', 'Isovist path') + ':</b> ' + c));
    if (jgReady) { const jsm = jgSummary(); if (jsm) cs.push(...jsm.concl.slice(0, 2).map(c => '<b>J-graph:</b> ' + escapeHtml(tr(c)))); }
    box.innerHTML = cs.length ? '<ul>' + cs.slice(0, (isoReady ? 6 : 4) + (jgReady ? 2 : 0)).map(c => `<li>${c}</li>`).join('') + '</ul>'
      : `<span class="muted">${RL('Jalankan analisis lalu buka tab hasilnya (VGA, Axial, Segmen) untuk melihat kesimpulan otomatis.', 'Run an analysis and open its result tab (VGA, Axial, Segment) to see automatic conclusions.')}</span>`;
  } catch (e) { box.innerHTML = ''; console.warn(e); }
  finally { RP.lang = lang0; }
}
function reportInit() {
  $('#rpClose').onclick = reportClose;
  $('#rpRefresh').onclick = reportRefresh;
  $('#rpPrint').onclick = reportPrint;
  $('#rpHtml').onclick = reportDownload;
  $('#rpLang').addEventListener('change', () => { $('#rpLang').dataset.set = '1'; reportRefresh(); });
  $$('#reportModal .rpsecs input, #rpRows, #rpValK').forEach(e => e.addEventListener('change', reportRefresh));
  $('#rpValCsv').onclick = valDownloadCSV;
  $('#reportModal').addEventListener('keydown', e => { if (e.key === 'Escape') reportClose(); });
  $('#btnReport').onclick = reportOpen;
  setInterval(() => { if (!S.busy) conclRefresh(); }, 1500);
  conclRefresh();
}
reportInit();
