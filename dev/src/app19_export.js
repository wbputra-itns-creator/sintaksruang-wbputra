/* =====================================================================
 * bagian 19: EKSPOR UNTUK PUBLIKASI (sejak 1.11.0)
 *
 * Ketentuan proyek: hasil analisis harus bisa dikutip dalam publikasi
 * ilmiah, jadi setiap file ekspor (CSV, PNG, SVG, scatter) memuat
 * parameter analisis (ukuran grid, radius, jenis analisis, versi aplikasi,
 * sumber denah, pengaturan warna). Modul ini:
 *   - exportParamLines(A)  → daftar baris teks parameter untuk peta A
 *   - exportSVG(opt)       → peta aktif sebagai SVG vektor (seluruh peta)
 *   - scatterExport(kind)  → scatter plot panel kanan sebagai PNG/SVG/CSV
 *
 * Isi file ekspor mengikuti bahasa antarmuka saat tombol diklik (XL).
 * Modul ini hanya MEMBACA hasil analisis; tidak ada rumus analisis di sini.
 * ===================================================================== */
var XL = (id, en) => (typeof LANG !== 'undefined' && LANG === 'en' ? en : id);
var EXP_URL = 'https://sintaksruang.iclass.id';

/* ---------- parameter analisis ---------- */
// Jenis "run" (lihat logRun di app1_core.js) yang relevan untuk setiap peta.
var EXP_RUNS = { vga: ['vga', 'vgaStep', 'agents'], axial: ['axial'], seg: ['seg', 'segStep'] };
var EXP_MAPNAME = { plan: ['Denah', 'Plan'], vga: ['VGA (Visibility Graph Analysis)', 'VGA (Visibility Graph Analysis)'], axial: ['Peta axial', 'Axial map'], seg: ['Peta segmen', 'Segment map'] };

/** Baris-baris parameter untuk peta A (bawaan: peta aktif). Teks polos tanpa HTML. */
function exportParamLines(A, opt) {
  A = A || S.active; opt = opt || {};
  const saved = RP.lang;
  RP.lang = XL('id', 'en');          // rpSettingsText (app12) memakai bahasa laporan → samakan dengan antarmuka
  try {
    const out = [];
    const plain = s => String(s).replace(/<[^>]+>/g, '').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&');
    const mn = EXP_MAPNAME[A] || [A, A];
    out.push(`${APP_NAME} ${APP_VERSION} (build ${APP_BUILD}) · ${EXP_URL}`);
    out.push(XL('Peta: ', 'Map: ') + XL(mn[0], mn[1]));
    out.push(XL('Sumber denah: ', 'Plan source: ') + (S.fileName || XL('(digambar di aplikasi)', '(drawn in the app)')) + (S.units ? XL('; satuan ', '; units ') + S.units : ''));
    const osm = rpLastRun('osm');
    if (osm) out.push('OpenStreetMap: ' + plain(rpSettingsText(osm)));
    if (typeof gobPresent === 'function' && gobPresent()) out.push(XL('Atribusi bangunan: ', 'Building attribution: ') + gobAttr());   // 1.25.0
    if (typeof locLine === 'function' && locLine()) out.push(locLine(XL(false, true)));   // koordinat lokasi (app23)
    // analisis utama terakhir untuk peta ini + step depth / agen yang dijalankan sesudahnya
    const types = EXP_RUNS[A] || [];
    const runs = (S.runs || []).filter(r => types.includes(r.type));
    let iMain = -1; for (let i = runs.length - 1; i >= 0; i--) if (runs[i].type === types[0]) { iMain = i; break; }
    if (iMain >= 0) {
      for (const r of runs.slice(iMain)) {
        out.push(plain(rpRunName(r.type)) + ': ' + plain(rpSettingsText(r)) + XL(' (dijalankan ', ' (run ') + new Date(r.time).toISOString().replace(/\.\d+Z$/, 'Z') + ')');
      }
    } else if (A !== 'plan') out.push(XL('Pengaturan analisis: tidak tercatat (hasil dari versi lama atau impor).', 'Analysis settings: not recorded (older result or import).'));
    // pengaturan tampilan (warna) bila peta berwarna
    const M = activeModel(), d = S.disp[A];
    if (opt.display && M && d && d.attr && M.attrs.has(d.attr)) {
      const col = makeColorizer(M, d), sc = Geo.SCHEMES[d.scheme] || Geo.SCHEMES.spectral;
      const modeN = { continuous: XL('kontinu', 'continuous'), equal: XL('interval sama', 'equal interval'), quantile: XL('kuantil', 'quantile'), jenks: 'natural breaks (Jenks)' }[d.mode] || d.mode;
      out.push(XL('Tampilan: ', 'Display: ') + `${d.attr}; ${XL('warna', 'colour')} ${sc.name}${d.invert ? XL(' (dibalik)', ' (inverted)') : ''}; ${modeN}` +
        (col.bands ? `, ${col.bands} ${XL('kelas', 'classes')}` : '') + `; ${XL('rentang', 'range')} ${num6(col.lo)} – ${num6(col.hi)}${d.auto ? XL(' (otomatis min–maks)', ' (automatic min–max)') : XL(' (manual)', ' (manual)')}`);
    }
    out.push(XL('Rumus mengikuti depthmapX (Turner 2001, 2004; Hillier & Hanson 1984). Diekspor ', 'Formulas follow depthmapX (Turner 2001, 2004; Hillier & Hanson 1984). Exported ') + new Date().toISOString().replace(/\.\d+Z$/, 'Z') + '.');
    return out;
  } finally { RP.lang = saved; }
}
/** Blok komentar CSV: setiap baris diawali "# " (dibaca sebagai komentar oleh pandas comment='#', R comment.char='#'). */
function exportParamCSV(A, opt) {
  return exportParamLines(A, opt).map(l => '# ' + l.replace(/[\r\n]+/g, ' '));
}
/** Pecah teks menjadi baris-baris selebar maxW piksel (canvas measureText). */
function expWrap(g, text, maxW) {
  const words = String(text).split(' '), lines = []; let cur = '';
  for (const w of words) {
    const t = cur ? cur + ' ' + w : w;
    if (cur && g.measureText(t).width > maxW) { lines.push(cur); cur = w; } else cur = t;
  }
  if (cur) lines.push(cur);
  return lines;
}
/** Tambahkan pita parameter di BAWAH gambar peta PNG (tidak menutupi peta). Mengembalikan kanvas baru. */
function exportPNGAddFooter(c, scale) {
  const font = getComputedStyle(document.body).fontFamily;
  const W = c.width, pad = 14 * scale, lh = 15 * scale;
  const m = document.createElement('canvas').getContext('2d');
  m.font = `${11.5 * scale}px ${font}`;
  const lines = [];
  for (const l of exportParamLines(S.active, { display: true })) lines.push(...expWrap(m, l, W - 2 * pad));
  const fh = Math.round(lines.length * lh + 2 * pad);
  const out = document.createElement('canvas'); out.width = W; out.height = c.height + fh;
  const g = out.getContext('2d');
  g.drawImage(c, 0, 0);
  g.fillStyle = '#ffffff'; g.fillRect(0, c.height, W, fh);
  g.fillStyle = '#d6dbe3'; g.fillRect(0, c.height, W, Math.max(1, scale));
  g.font = `${11.5 * scale}px ${font}`; g.textBaseline = 'top'; g.textAlign = 'left'; g.fillStyle = '#1b2230';
  lines.forEach((l, i) => g.fillText(l, pad, c.height + pad + i * lh));
  return out;
}

/* ---------- SVG peta ---------- */
var xmlEsc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
var r2d = v => Math.round(v * 100) / 100;
var lutHex = (lut, i) => '#' + [lut[3 * i], lut[3 * i + 1], lut[3 * i + 2]].map(v => v.toString(16).padStart(2, '0')).join('');

/** Kotak batas seluruh isi peta aktif (garis tampil + grid VGA). */
function expBBox() {
  let bb = contentBBox();
  if (S.active === 'vga' && S.vga) {
    const G = S.vga.grid, g = { x0: G.x0, y0: G.y0, x1: G.x0 + G.w * G.s, y1: G.y0 + G.h * G.s };
    bb = bb ? { x0: Math.min(bb.x0, g.x0), y0: Math.min(bb.y0, g.y0), x1: Math.max(bb.x1, g.x1), y1: Math.max(bb.y1, g.y1) } : g;
  }
  return bb;
}
/** Bangun teks SVG peta aktif. opt.params=false → tanpa blok parameter. Mengembalikan string. */
function buildMapSVG(opt) {
  opt = opt || {};
  const A = S.active, M = activeModel(), d = S.disp[A];
  const bb = expBBox(); if (!bb) return null;
  const mapW = 1400, pad = 30;
  const bw = (bb.x1 - bb.x0) || 1, bh = (bb.y1 - bb.y0) || 1;
  const k = (mapW - 2 * pad) / bw, mapH = Math.round(bh * k + 2 * pad);
  const X = x => r2d((x - bb.x0) * k + pad), Y = y => r2d(pad + (bb.y1 - y) * k);
  const hasAttr = !!(M && d && d.attr && M.attrs.has(d.attr));
  const col = hasAttr ? makeColorizer(M, d) : null;
  const body = [];
  // 1) sel VGA: sel bertetangga dalam satu baris dengan warna sama digabung jadi satu persegi
  if (A === 'vga' && S.vga) {
    const V = S.vga, G = V.grid, vals = hasAttr ? M.attrs.get(d.attr) : null, byCol = new Map();
    const cs = G.s * k;
    const add = (c, i0, i1, j) => {
      if (!byCol.has(c)) byCol.set(c, []);
      byCol.get(c).push(`M${X(G.x0 + i0 * G.s)} ${Y(G.y0 + (j + 1) * G.s)}h${r2d((i1 - i0) * cs)}v${r2d(cs)}h${r2d(-(i1 - i0) * cs)}z`);
    };
    for (let j = 0; j < G.h; j++) {
      let run = null, i0 = 0;
      for (let i = 0; i <= G.w; i++) {
        let c = null;
        if (i < G.w) {
          const ci = j * G.w + i;
          if (V.filled[ci]) {
            if (col) { const f = V.cellIdx ? V.cellIdx[ci] : -1, li = f >= 0 ? col(vals[f]) : -1; c = li >= 0 ? lutHex(col.lut, li) : (d.hideNaN ? null : NAN_COL); }
            else c = '#2e96a0';
          }
        }
        if (c !== run) { if (run) add(run, i0, i, j); run = c; i0 = i; }
      }
    }
    body.push('<g id="vga-cells" stroke="none" shape-rendering="crispEdges">');
    for (const [c, p] of byCol) body.push(`<path fill="${c}" d="${p.join('')}"/>`);
    body.push('</g>');
  }
  // 2) garis denah
  const segPath = segs => { const o = []; for (let i = 0; i < segs.length; i += 4) o.push(`M${X(segs[i])} ${Y(segs[i + 1])}L${X(segs[i + 2])} ${Y(segs[i + 3])}`); return o.join(''); };
  body.push('<g id="denah" fill="none" stroke-linecap="round">');
  for (const L of S.layers) {
    if (!L.visible || !L.segs.length) continue;
    if (A !== 'plan' && L.role !== 'wall') continue;
    let stroke = '#1b2230', op = 1, w = 1.2;
    if (A === 'plan') { stroke = (L.color === LAYER_COLORS[0] || L.color === '#e8eef7') ? '#1b2230' : L.color; op = L.role === 'ignore' ? 0.3 : 1; w = L.role === 'axial' ? 1.6 : 1.2; }
    else if (A === 'vga') { op = 0.95; w = 1.3; } else { op = 0.25; w = 1; }
    body.push(`<path data-layer="${xmlEsc(L.name)}" stroke="${xmlEsc(stroke)}" stroke-opacity="${op}" stroke-width="${w}" d="${segPath(L.segs)}"/>`);
  }
  body.push('</g>');
  // 3) garis axial / segmen berwarna (urut nilai: nilai tinggi digambar paling atas, seperti di layar)
  if ((A === 'axial' && S.axial) || (A === 'seg' && S.seg)) {
    const Lr = A === 'axial' ? M.lines : M.segs, lw = d.lw || 2;
    body.push(`<g id="${A === 'axial' ? 'axial' : 'segmen'}" fill="none" stroke-linecap="round" stroke-width="${lw}">`);
    if (!hasAttr) body.push(`<path stroke="#1b2230" d="${segPath(Lr)}"/>`);
    else {
      const vals = M.attrs.get(d.attr), order = lineOrder(M, d.attr);
      let cur = null, buf = [];
      const flush = () => { if (buf.length) body.push(`<path stroke="${cur}" d="${buf.join('')}"/>`); buf = []; };
      for (let q = 0; q < order.length; q++) {
        const i = order[q], li = col(vals[i]);
        if (li < 0 && d.hideNaN) continue;
        const c = li < 0 ? NAN_COL : lutHex(col.lut, li);
        if (c !== cur) { flush(); cur = c; }
        buf.push(`M${X(Lr[4 * i])} ${Y(Lr[4 * i + 1])}L${X(Lr[4 * i + 2])} ${Y(Lr[4 * i + 3])}`);
      }
      flush();
    }
    body.push('</g>');
  }
  // 4) kaki: judul, legenda, skala, parameter
  const params = opt.params === false ? [] : exportParamLines(A, { display: true });
  const foot = [], fy = mapH + 10, fs = 13;
  const title = (hasAttr ? d.attr + ' — ' : '') + XL((EXP_MAPNAME[A] || [A])[0], (EXP_MAPNAME[A] || [A, A])[1]);
  foot.push(`<text x="${pad}" y="${fy + 18}" font-size="17" font-weight="600">${xmlEsc(title)}</text>`);
  let ly = fy + 34;
  if (hasAttr) {
    const lx = pad, lwid = 420, lh = 16, n = col.bands;
    if (n) {
      for (let c = 0; c < n; c++) { const li = Math.round(n > 1 ? c / (n - 1) * 255 : 128); foot.push(`<rect x="${r2d(lx + lwid * c / n)}" y="${ly}" width="${r2d(lwid / n + 0.4)}" height="${lh}" fill="${lutHex(col.lut, li)}"/>`); }
    } else {
      foot.push('<defs><linearGradient id="lg">' + Array.from({ length: 17 }, (_, s) => `<stop offset="${r2d(s / 16)}" stop-color="${lutHex(col.lut, Math.round(s / 16 * 255))}"/>`).join('') + '</linearGradient></defs>');
      foot.push(`<rect x="${lx}" y="${ly}" width="${lwid}" height="${lh}" fill="url(#lg)"/>`);
    }
    foot.push(`<rect x="${lx}" y="${ly}" width="${lwid}" height="${lh}" fill="none" stroke="#00000033"/>`);
    const labs = [];
    if (col.breaks) { const st = getStats(M, d.attr), all = [st.min, ...col.breaks, st.max]; for (let c = 0; c <= n; c += Math.max(1, Math.ceil(n / 4))) labs.push([lx + lwid * c / n, all[c]]); }
    else labs.push([lx, col.lo], [lx + lwid / 2, (col.lo + col.hi) / 2], [lx + lwid, col.hi]);
    labs.forEach(([x, v], i) => foot.push(`<text x="${r2d(x)}" y="${ly + lh + 14}" font-size="12" text-anchor="${i === 0 && x <= lx + 1 ? 'start' : x >= lx + lwid - 1 ? 'end' : 'middle'}">${xmlEsc(fmt(v))}</text>`));
    const st = getStats(M, d.attr);
    if (st.total > st.n && !d.hideNaN) foot.push(`<rect x="${lx + lwid + 20}" y="${ly + 3}" width="10" height="10" fill="${NAN_COL}"/><text x="${lx + lwid + 35}" y="${ly + 12}" font-size="12">${xmlEsc(XL('tanpa nilai / tak terhingga', 'no value / infinite'))}</text>`);
    ly += lh + 36;
  }
  // skala
  const len = niceNum(200 / k), px = len * k, sx = mapW - pad - px, sy = fy + 30;
  foot.push(`<rect x="${r2d(sx)}" y="${sy}" width="${r2d(px)}" height="6" fill="#1b2230"/><rect x="${r2d(sx + px / 2)}" y="${sy + 1.2}" width="${r2d(px / 2 - 1.2)}" height="3.6" fill="#fff"/>`);
  foot.push(`<text x="${r2d(sx + px / 2)}" y="${sy - 6}" font-size="12" text-anchor="middle">${xmlEsc(fmt(len) + (S.units ? ' ' + S.units : ''))}</text>`);
  // parameter (dipecah per ±150 karakter)
  const pl = [];
  for (const l of params) { let s = l; while (s.length > 150) { let cut = s.lastIndexOf(' ', 150); if (cut < 60) cut = 150; pl.push(s.slice(0, cut)); s = s.slice(cut).trim(); } pl.push(s); }
  pl.forEach((l, i) => foot.push(`<text x="${pad}" y="${ly + 4 + i * (fs + 4)}" font-size="${fs - 1}" fill="#3b4252">${xmlEsc(l)}</text>`));
  const H = Math.round(ly + pl.length * (fs + 4) + 16);
  const desc = params.map(xmlEsc).join('\n');
  return `<?xml version="1.0" encoding="UTF-8"?>\n<svg xmlns="http://www.w3.org/2000/svg" width="${mapW}" height="${H}" viewBox="0 0 ${mapW} ${H}" font-family="Arial, Helvetica, sans-serif" fill="#1b2230">\n` +
    `<title>${xmlEsc(title)}</title>\n<desc>${desc}</desc>\n<rect width="${mapW}" height="${H}" fill="#ffffff"/>\n` +
    body.join('\n') + '\n' + `<line x1="0" y1="${mapH}" x2="${mapW}" y2="${mapH}" stroke="#d6dbe3"/>\n` + foot.join('\n') + '\n</svg>\n';
}
async function exportSVG(opt) {
  opt = opt || {};
  if (!S.layers.length && !activeModel()) { toast('Belum ada peta untuk diekspor. Buka denah atau contoh terlebih dahulu.'); return; }
  const fname = baseName() + '.svg';
  let size = 0;
  const ok = await withBusy('Membuat gambar SVG', async () => {
    const svg = buildMapSVG(opt);
    if (!svg) throw new Error(tr('Peta kosong.'));
    size = svg.length;
    download(fname, svg, 'image/svg+xml');
  });
  if (ok) toast(tr('Gambar diunduh: ') + fname + ` (${fmt(size / 1024, 0)} KB)`, 'ok');
}

/* ---------- scatter plot: ekspor ---------- */
/** Ambil data scatter yang sedang tampil di panel kanan. null bila belum ada. */
function scatterData() {
  const M = activeModel(), sc = scatterSel[S.active];
  if (!M || !sc || !M.attrs.has(sc.x) || !M.attrs.has(sc.y)) return null;
  return { M, xn: sc.x, yn: sc.y, X: M.attrs.get(sc.x), Y: M.attrs.get(sc.y), r: pearsonR2(M.attrs.get(sc.x), M.attrs.get(sc.y)) };
}
/** Angka "rapi" untuk sumbu (Heckbert 1990, Nice numbers for graph labels). */
function niceTicks(lo, hi, n) {
  if (!(hi > lo)) return [lo];
  const step = niceNum((hi - lo) / n), t0 = Math.ceil(lo / step) * step, out = [];
  for (let v = t0; v <= hi + step * 1e-9; v += step) out.push(Math.abs(v) < step * 1e-9 ? 0 : v);
  return out;
}
/** SVG scatter siap publikasi: semua titik (maks. 60.000, lebih dari itu diambil berselang), garis regresi, R², n, persamaan. */
function buildScatterSVG() {
  const D = scatterData(); if (!D) return null;
  const W = 760, Hp = 560, L = 78, R = 24, T = 48, B = 64;
  const sx = getStats(D.M, D.xn), sy = getStats(D.M, D.yn);
  const xr = (sx.max - sx.min) || 1, yr = (sy.max - sy.min) || 1;
  const x0 = sx.min - xr * 0.03, x1 = sx.max + xr * 0.03, y0 = sy.min - yr * 0.03, y1 = sy.max + yr * 0.03;
  const PX = v => r2d(L + (v - x0) / (x1 - x0) * (W - L - R)), PY = v => r2d(Hp - B - (v - y0) / (y1 - y0) * (Hp - T - B));
  const o = [];
  o.push(`<rect x="${L}" y="${T}" width="${W - L - R}" height="${Hp - T - B}" fill="none" stroke="#9aa3b2"/>`);
  for (const v of niceTicks(x0, x1, 6)) o.push(`<line x1="${PX(v)}" y1="${Hp - B}" x2="${PX(v)}" y2="${Hp - B + 5}" stroke="#6b7385"/><text x="${PX(v)}" y="${Hp - B + 19}" font-size="12" text-anchor="middle">${xmlEsc(fmt(v))}</text>`);
  for (const v of niceTicks(y0, y1, 6)) o.push(`<line x1="${L - 5}" y1="${PY(v)}" x2="${L}" y2="${PY(v)}" stroke="#6b7385"/><text x="${L - 8}" y="${r2d(PY(v) + 4)}" font-size="12" text-anchor="end">${xmlEsc(fmt(v))}</text>`);
  o.push(`<text x="${(L + W - R) / 2}" y="${Hp - 18}" font-size="14" text-anchor="middle">${xmlEsc(D.xn)}</text>`);
  o.push(`<text transform="translate(20 ${(T + Hp - B) / 2}) rotate(-90)" font-size="14" text-anchor="middle">${xmlEsc(D.yn)}</text>`);
  const d = S.disp[S.active], col = d.attr && D.M.attrs.has(d.attr) ? makeColorizer(D.M, d) : null, cv = col ? D.M.attrs.get(d.attr) : null;
  const n = D.X.length, step = Math.max(1, Math.ceil(n / 60000)), byCol = new Map();
  for (let i = 0; i < n; i += step) {
    const a = D.X[i], b = D.Y[i]; if (!isFinite(a) || !isFinite(b)) continue;
    const li = col ? col(cv[i]) : -1, c = li >= 0 ? lutHex(col.lut, li) : '#4a6fa5';
    if (!byCol.has(c)) byCol.set(c, []);
    byCol.get(c).push(`M${PX(a)} ${PY(b)}h0`);
  }
  o.push('<g stroke-linecap="round" stroke-width="5.5" stroke-opacity="0.8">');
  for (const [c, p] of byCol) o.push(`<path stroke="${c}" d="${p.join('')}"/>`);
  o.push('</g>');
  const r = D.r;
  if (isFinite(r.r2)) {
    o.push(`<line x1="${PX(sx.min)}" y1="${PY(r.slope * sx.min + r.icpt)}" x2="${PX(sx.max)}" y2="${PY(r.slope * sx.max + r.icpt)}" stroke="#1b2230" stroke-width="1.5" stroke-dasharray="6 4"/>`);
  }
  const head = `${D.yn} ~ ${D.xn}`;
  const stat = isFinite(r.r2) ? `R² = ${fmt(r.r2, 4)} · r = ${fmt(r.r, 4)} · n = ${fmtInt(r.n)} · y = ${fmt(r.icpt, 4)} ${r.slope < 0 ? '−' : '+'} ${fmt(Math.abs(r.slope), 4)}·x` : `n = ${fmtInt(r.n)}`;
  o.push(`<text x="${L}" y="22" font-size="15" font-weight="600">${xmlEsc(head)}</text><text x="${L}" y="40" font-size="12.5">${xmlEsc(stat)}${step > 1 ? xmlEsc(XL(` · digambar 1 dari ${step} titik`, ` · 1 in ${step} points drawn`)) : ''}</text>`);
  const params = exportParamLines(S.active, { display: !!col });
  const pl = [];
  for (const l of params) { let s = l; while (s.length > 110) { let cut = s.lastIndexOf(' ', 110); if (cut < 40) cut = 110; pl.push(s.slice(0, cut)); s = s.slice(cut).trim(); } pl.push(s); }
  const H = Hp + 8 + pl.length * 15;
  pl.forEach((l, i) => o.push(`<text x="12" y="${Hp + 10 + i * 15}" font-size="11" fill="#3b4252">${xmlEsc(l)}</text>`));
  return `<?xml version="1.0" encoding="UTF-8"?>\n<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" font-family="Arial, Helvetica, sans-serif" fill="#1b2230">\n` +
    `<title>${xmlEsc(head)}</title>\n<desc>${xmlEsc(stat + '\n' + params.join('\n'))}</desc>\n<rect width="${W}" height="${H}" fill="#ffffff"/>\n` + o.join('\n') + '\n</svg>\n';
}
/** CSV scatter: baris komentar parameter + statistik, lalu Ref, koordinat, X, Y. */
function buildScatterCSV() {
  const D = scatterData(); if (!D) return null;
  const r = D.r, A = S.active, rows = exportParamCSV(A);
  rows.push(`# Scatter: Y = ${D.yn}; X = ${D.xn}; n = ${r.n}` + (isFinite(r.r2) ? `; R2 = ${num6(r.r2)}; r = ${num6(r.r)}; ${XL('kemiringan', 'slope')} b = ${num6(r.slope)}; ${XL('konstanta', 'intercept')} a = ${num6(r.icpt)} (Y = a + b*X, OLS)` : ''));
  const q = s => /[",;\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
  if (A === 'vga') {
    rows.push(['Ref', 'x', 'y', D.xn, D.yn].map(q).join(','));
    for (let i = 0; i < D.X.length; i++) rows.push([i, num6(S.vga.px[i]), num6(S.vga.py[i]), num6(D.X[i]), num6(D.Y[i])].join(','));
  } else {
    const Lr = A === 'axial' ? D.M.lines : D.M.segs;
    rows.push(['Ref', 'x1', 'y1', 'x2', 'y2', D.xn, D.yn].map(q).join(','));
    for (let i = 0; i < D.X.length; i++) rows.push([i, num6(Lr[4 * i]), num6(Lr[4 * i + 1]), num6(Lr[4 * i + 2]), num6(Lr[4 * i + 3]), num6(D.X[i]), num6(D.Y[i])].join(','));
  }
  return '\ufeff' + rows.join('\n') + '\n';
}
/** Ubah SVG menjadi PNG (2×) lewat <img> + canvas; tidak memakai sumber luar. */
function svgToPNG(svg, scale) {
  return new Promise((res, rej) => {
    const url = URL.createObjectURL(new Blob([svg], { type: 'image/svg+xml' })), img = new Image();
    img.onload = () => {
      const c = document.createElement('canvas'); c.width = Math.round(img.width * scale); c.height = Math.round(img.height * scale);
      const g = c.getContext('2d'); g.scale(scale, scale); g.drawImage(img, 0, 0);
      URL.revokeObjectURL(url);
      c.toBlob(b => b ? res(b) : rej(new Error(tr('Gambar gagal dibuat (ukuran kanvas terlalu besar?).'))), 'image/png');
    };
    img.onerror = () => { URL.revokeObjectURL(url); rej(new Error(tr('Gambar gagal dibuat.'))); };
    img.src = url;
  });
}
async function scatterExport(kind) {
  if (!scatterData()) { toast('Belum ada scatter plot. Jalankan analisis lalu pilih atribut X dan Y.', 'warn'); return; }
  const D = scatterData(), safe = s => s.replace(/[^\w\-]+/g, '_').replace(/_+/g, '_').replace(/^_|_$/g, '');
  const fname = baseName() + '_scatter_' + safe(D.yn) + '_vs_' + safe(D.xn) + '.' + kind;
  const ok = await withBusy('Menyiapkan scatter plot', async () => {
    if (kind === 'csv') download(fname, buildScatterCSV(), 'text/csv');
    else if (kind === 'svg') download(fname, buildScatterSVG(), 'image/svg+xml');
    else download(fname, await svgToPNG(buildScatterSVG(), 2));
  });
  if (ok) toast(tr('Scatter plot diunduh: ') + fname, 'ok');
}
(function expInit() {
  const b = n => document.getElementById(n);
  if (b('scPng')) b('scPng').onclick = () => scatterExport('png');
  if (b('scSvg')) b('scSvg').onclick = () => scatterExport('svg');
  if (b('scCsv')) b('scCsv').onclick = () => scatterExport('csv');
})();
