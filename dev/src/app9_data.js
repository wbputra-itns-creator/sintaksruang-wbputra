/* =====================================================================
 * bagian 9: data kinerja urban — gate pengamatan, lembar pengamatan,
 * tabel data (isi & tempel dari spreadsheet), impor tabel CSV,
 * titik penarik (stasiun/halte/fasilitas) → pilih segmen terdekat.
 * Menggantikan langkah MapInfo/QGIS di tutorial UCL "Urban Performance Model".
 * ===================================================================== */
const GATE_COL = 'Gate_ID';
function lineModel() {
  if (S.active === 'seg' && S.seg) return S.seg;
  if (S.active === 'axial' && S.axial) return S.axial;
  return null;
}
const linesOf = M => M === S.axial ? M.lines : M.segs;

/* ---------- gate ---------- */
function gateClick(wx, wy) {
  let M = lineModel();
  if (!M) { if (S.seg) { setActive('seg'); M = S.seg; } else { toast('Gate dipasang pada peta Segmen. Buat peta segmen dulu (langkah 4 / tahap 1 UPM).', 'warn', 7000); return; } }
  const L = linesOf(M), k = nearestLine(L, wx, wy, 10);
  if (k < 0) { toast('Klik tepat di atas segmen jalan tempat gate (titik hitung) berada.', 'warn'); return; }
  const i = k / 4;
  let g = M.attrs.get(GATE_COL);
  if (!g) { g = new Float64Array(modelCount(M)).fill(NaN); setAttr(M, GATE_COL, g); }
  if (isFinite(g[i])) {
    const id = g[i]; g[i] = NaN; setAttr(M, GATE_COL, g);
    toast(`Gate G${id} dihapus.`, 'ok');
  } else {
    let mx = 0; for (const v of g) if (isFinite(v) && v > mx) mx = v;
    g[i] = mx + 1; setAttr(M, GATE_COL, g);
    status(`Gate G${mx + 1} dipasang pada segmen Ref ${i}. Klik segmen lain untuk gate berikutnya; klik gate yang ada untuk menghapusnya.`);
  }
  refreshAll(); requestDraw();
}
function gateList(M) {
  M = M || lineModel() || S.seg;
  const g = M && M.attrs.get(GATE_COL); if (!g) return [];
  const out = []; for (let i = 0; i < g.length; i++) if (isFinite(g[i])) out.push(i);
  return out.sort((a, b) => g[a] - g[b]);
}
function drawGates(g, T, M) {
  const ga = M.attrs.get(GATE_COL); if (!ga) return;
  const L = linesOf(M), k = T.k;
  g.save(); g.font = '600 11px ' + getComputedStyle(document.body).fontFamily; g.textBaseline = 'middle'; g.textAlign = 'center';
  for (let i = 0; i < ga.length; i++) {
    if (!isFinite(ga[i])) continue;
    const x1 = L[4 * i], y1 = L[4 * i + 1], x2 = L[4 * i + 2], y2 = L[4 * i + 3];
    const mx = T.X((x1 + x2) / 2), my = T.Y((y1 + y2) / 2);
    if (mx < -40 || my < -40 || mx > T.W + 40 || my > T.H + 40) continue;
    let dx = (x2 - x1) * k, dy = -(y2 - y1) * k; const ln = Math.hypot(dx, dy) || 1; dx /= ln; dy /= ln;
    // garis gate tegak lurus jalan
    g.strokeStyle = '#ff2d55'; g.lineWidth = 3;
    g.beginPath(); g.moveTo(mx - dy * 12, my + dx * 12); g.lineTo(mx + dy * 12, my - dx * 12); g.stroke();
    const t = 'G' + ga[i], w = g.measureText(t).width + 8;
    const lx = mx + dy * 22, ly = my - dx * 22;
    g.fillStyle = '#ff2d55'; g.fillRect(lx - w / 2, ly - 8, w, 16);
    g.fillStyle = '#fff'; g.fillText(t, lx, ly);
  }
  g.restore();
}
function drawValueLabels(g, T, M, d) {
  if (!d.labels || !d.attr) return;
  const v = M.attrs.get(d.attr); if (!v) return;
  const isV = M === S.vga, L = isV ? null : linesOf(M);
  const pts = [];
  for (let i = 0; i < v.length; i++) {
    if (!isFinite(v[i])) continue;
    const x = isV ? M.px[i] : (L[4 * i] + L[4 * i + 2]) / 2, y = isV ? M.py[i] : (L[4 * i + 1] + L[4 * i + 3]) / 2;
    const X = T.X(x), Y = T.Y(y);
    if (X < 0 || Y < 0 || X > T.W || Y > T.H) continue;
    pts.push([X, Y, v[i]]);
    if (pts.length > 600) break;
  }
  if (pts.length > 500) return; // terlalu rapat: perbesar peta
  g.save(); g.font = '10.5px ' + getComputedStyle(document.body).fontFamily; g.textAlign = 'center'; g.textBaseline = 'bottom';
  for (const [X, Y, val] of pts) {
    const t = fmt(val);
    g.lineWidth = 3; g.strokeStyle = S.bgDark ? 'rgba(18,21,28,.9)' : 'rgba(255,255,255,.9)'; g.strokeText(t, X, Y - 3);
    g.fillStyle = S.bgDark ? '#f3f5f9' : '#1b2230'; g.fillText(t, X, Y - 3);
  }
  g.restore();
}

/* ---------- lembar pengamatan (cetak) ---------- */
async function gateSheets() {
  const M = S.seg && S.seg.attrs.has(GATE_COL) ? S.seg : (S.axial && S.axial.attrs.has(GATE_COL) ? S.axial : null);
  const gates = M ? gateList(M) : [];
  if (!gates.length) { toast('Belum ada gate. Pilih alat "Pasang gate" lalu klik segmen-segmen tempat pengamatan (tahap 4).', 'warn', 8000); return; }
  const v = await ask('Lembar pengamatan gate', `<div class="row"><label>Nama area</label><input type="text" id="gsArea" value="${escapeHtml(S.fileName.replace(/\.[^.]+$/, '') || 'Area studi')}" style="flex:1"></div>
    <div class="row"><label>Kategori</label><input type="text" id="gsCat" value="Dewasa, Anak-anak, Lansia, Pesepeda" style="flex:1"></div>
    <div class="row"><label>Durasi hitung</label><select id="gsDur"><option value="5">5 menit per jam</option><option value="10">10 menit per jam</option></select></div>
    <p class="tip small">SOP UCL: hitung pejalan kaki dan pesepeda yang melintasi garis khayal gate, <b>dua arah dicatat terpisah</b>, selebar seluruh ruang jalan, 5 atau 10 menit setiap jam (mis. 07.00–20.00).</p>`,
    [{ label: 'Batal', value: null }, { label: 'Buat lembar', value: 1, kind: 'primary' }]);
  if (!v) return;
  const area = $('#gsArea').value, cats = $('#gsCat').value.split(/[,;]/).map(s => s.trim()).filter(Boolean), dur = +$('#gsDur').value;
  // peta gate (gambar tampilan saat ini)
  let img = '';
  try {
    const W = 1400, H = 900, c = document.createElement('canvas'); c.width = W; c.height = H;
    await preloadBasemap(W, H, { cx: S.view.cx, cy: S.view.cy, k: S.view.k * W / CW });
    renderScene(c.getContext('2d'), W, H, { cx: S.view.cx, cy: S.view.cy, k: S.view.k * W / CW }, true);
    img = c.toDataURL('image/png');
  } catch (e) { img = ''; }
  const ga = M.attrs.get(GATE_COL), e = escapeHtml;
  const hours = []; for (let h = 7; h < 20; h++) hours.push(`${String(h).padStart(2, '0')}–${String(h + 1).padStart(2, '0')}`);
  const sheet = (i) => `<section class="sheet"><h2>Lembar pengamatan gerak — Gate G${ga[i]}</h2>
    <table class="hd"><tr><td>Area: <b>${e(area)}</b></td><td>Tanggal: ……………………</td></tr><tr><td>Pengamat: ……………………</td><td>Cuaca: ……………………</td></tr>
    <tr><td>Periode: …… s/d …… (${dur} menit)</td><td>Gate: <b>G${ga[i]}</b> · segmen Ref ${i}</td></tr></table>
    ${['Arah A → B', 'Arah B → A'].map(dir => `<h3>${dir}</h3><table class="tl"><tr>${cats.map(c => `<th>${e(c)}</th>`).join('')}</tr><tr class="tally">${cats.map(() => '<td></td>').join('')}</tr><tr><td colspan="${cats.length}" class="tot">TOTAL: ${cats.map(c => e(c) + ' ……').join(' · ')}</td></tr></table>`).join('')}
    <p class="note">Gambar garis khayal melintang jalan di lokasi gate. Hitung setiap orang yang melintasi garis, per arah, selama ${dur} menit. Gunakan turus (IIII). Hitungan per jam = jumlah × ${60 / dur}.</p></section>`;
  let html = `<!DOCTYPE html><html lang="id"><head><meta charset="utf-8"><title>Lembar pengamatan — ${e(area)}</title><style>
    body{font:13px system-ui,Segoe UI,Arial,sans-serif;color:#111;margin:18px} h1{font-size:20px;margin:0 0 6px} h2{font-size:16px;margin:0 0 8px;color:#c00} h3{font-size:13px;margin:10px 0 4px}
    table{border-collapse:collapse;width:100%} td,th{border:1px solid #444;padding:5px 6px;text-align:left} .hd td{border:0;padding:3px 0}
    .tally td{height:90px} .tot{font-size:12px} .sheet{page-break-inside:avoid;margin:0 0 26px;padding-bottom:12px;border-bottom:2px dashed #999}
    .sum th,.sum td{font-size:11px;padding:3px;text-align:center} img{max-width:100%;border:1px solid #ccc} .note{font-size:11px;color:#444}
    .bar{position:sticky;top:0;background:#fff;padding:6px 0;margin-bottom:10px} @media print{.bar{display:none}}</style></head><body>
    <div class="bar"><button onclick="print()">🖨 Cetak</button> <small>Dibuat dengan SintaksRuang · ${new Date().toLocaleDateString(LOC())}</small></div>
    <h1>Pengamatan gerak pejalan kaki — ${e(area)}</h1>
    <p>${gates.length} gate · durasi ${dur} menit per jam · kategori: ${cats.map(e).join(', ')}</p>
    ${img ? `<img src="${img}" alt="Peta gate">` : ''}
    <h3>Rekap per gate (isi jumlah ${dur} menit, kedua arah dijumlahkan)</h3>
    <table class="sum"><tr><th>Gate</th><th>Ref</th>${hours.map(h => `<th>${h}</th>`).join('')}</tr>
    ${gates.map(i => `<tr><td>G${ga[i]}</td><td>${i}</td>${hours.map(() => '<td></td>').join('')}</tr>`).join('')}</table>
    <div style="page-break-after:always"></div>
    ${gates.map(sheet).join('')}
    <p class="note">Peta dasar: ${(S.layers.some(l => l.osm) || basemapReady()) && basemapAttribution() ? e(basemapAttribution()) : e(S.fileName || '')}</p></body></html>`;
  html = tr(html);   // EN: terjemahkan seluruh dokumen lembar pengamatan
  const blob = new Blob([html], { type: 'text/html' }), url = URL.createObjectURL(blob);
  const w = window.open(url, '_blank');
  if (!w) { download(baseName() + '_lembar_pengamatan.html', html, 'text/html'); toast('Jendela baru diblokir browser; lembar pengamatan diunduh sebagai file HTML. Buka lalu cetak.', 'warn', 8000); }
  else toast(`Lembar pengamatan untuk ${gates.length} gate dibuka di tab baru. Klik "Cetak".`, 'ok', 6000);
  setTimeout(() => URL.revokeObjectURL(url), 60000);
}
function gateTemplateCSV() {
  const M = S.seg && S.seg.attrs.has(GATE_COL) ? S.seg : null;
  const gates = M ? gateList(M) : [];
  if (!gates.length) { toast('Belum ada gate di peta Segmen.', 'warn'); return; }
  const ga = M.attrs.get(GATE_COL), L = M.segs;
  const geo = !!S.geoRef;
  const head = ['Gate_ID', 'Ref', 'x', 'y'].concat(geo ? ['lat', 'lon'] : []).concat(['Contoh_Dewasa_0910_5min', 'Frontages']);
  const rows = [head.join(',')];
  for (const i of gates) {
    const x = (L[4 * i] + L[4 * i + 2]) / 2, y = (L[4 * i + 1] + L[4 * i + 3]) / 2;
    const r = [ga[i], i, x.toFixed(2), y.toFixed(2)];
    if (geo) { const ll = Geo.localToLonLat(x, y, S.geoRef.origin); r.push(ll[1].toFixed(7), ll[0].toFixed(7)); }
    rows.push(r.concat(['', '']).join(','));
  }
  download(baseName() + '_gate.csv', '﻿' + rows.join('\n'), 'text/csv');
  toast(`Templat CSV ${gates.length} gate diunduh. Isi di Excel/Spreadsheet (satu kolom per jam & kategori, mis. "Barnsbury_Adult_0910_5min"), lalu impor kembali lewat "Impor tabel CSV".`, 'ok', 9000);
}

/* ---------- tabel data (seperti Browse Table / Table Structure) ---------- */
const TB = { rows: 'gates', cols: [], page: 0 };
function tableOpen() {
  const M = activeModel();
  if (!M || S.active === 'plan' || !M.attrNames) { toast('Buka peta Segmen (atau Axial/VGA) untuk mengisi tabel datanya.', 'warn'); return; }
  TB.map = M;
  if (!TB.cols.length || TB.cols.some(c => !M.attrs.has(c))) TB.cols = M.attrNames.filter(n => n === GATE_COL || !/^(T\d+|Angular|Topological|Metric|NAIN|NACH|Connectivity|Axial Line Ref|Added Line|Segment Length|Visual|Isovist|Point|Integration|Choice|Entropy|Relativised|Harmonic|Intensity|Mean Depth|Node Count|Total Depth|RA|RRA|Control|Line Length)/.test(n)).slice(0, 8);
  if (!M.attrs.has(GATE_COL) && TB.rows === 'gates') TB.rows = S.sel.size ? 'sel' : 'all';
  $('#tbRows').value = TB.rows;
  $('#tableModal').hidden = false;
  tableRender();
}
function tableClose() { $('#tableModal').hidden = true; refreshAll(); }
function tableRowIdx() {
  const M = TB.map, n = modelCount(M);
  if (TB.rows === 'gates') return gateList(M);
  if (TB.rows === 'sel') return Array.from(S.sel).sort((a, b) => a - b);
  return Array.from({ length: n }, (_, i) => i);
}
function tableRender() {
  const M = TB.map, idx = tableRowIdx(), per = 300, pages = Math.max(1, Math.ceil(idx.length / per));
  TB.page = Math.min(TB.page, pages - 1);
  const show = idx.slice(TB.page * per, TB.page * per + per);
  $('#tbCols').innerHTML = M.attrNames.map(n => `<label class="tbchip${TB.cols.includes(n) ? ' on' : ''}"><input type="checkbox" value="${escapeHtml(n)}"${TB.cols.includes(n) ? ' checked' : ''}>${escapeHtml(n)}</label>`).join('');
  const ga = M.attrs.get(GATE_COL);
  const head = `<tr><th>Ref</th>${ga ? '<th>Gate</th>' : ''}${TB.cols.map(c => `<th title="${escapeHtml(c)}">${escapeHtml(c)}</th>`).join('')}</tr>`;
  const body = show.map(i => `<tr data-i="${i}"><td class="ref">${i}</td>${ga ? `<td class="ref">${isFinite(ga[i]) ? 'G' + ga[i] : ''}</td>` : ''}${TB.cols.map((c, j) => { const v = M.attrs.get(c)[i]; return `<td><input data-c="${j}" inputmode="decimal" value="${isFinite(v) ? String(+v.toPrecision(10)).replace('.', LANG === 'en' ? '.' : ',') : ''}"></td>`; }).join('')}</tr>`).join('');
  $('#tbGrid').innerHTML = `<table class="tbl">${head}${body}</table>`;
  $('#tbInfo').textContent = `${fmtInt(idx.length)} baris${pages > 1 ? ` · halaman ${TB.page + 1}/${pages}` : ''} · ${TB.cols.length} kolom ditampilkan`;
  $('#tbPrev').disabled = TB.page <= 0; $('#tbNext').disabled = TB.page >= pages - 1;
  if (!idx.length) $('#tbGrid').innerHTML = `<p class="muted">${TB.rows === 'gates' ? 'Belum ada gate. Pasang gate dulu (alat "Pasang gate"), atau tampilkan "Semua elemen".' : TB.rows === 'sel' ? 'Belum ada elemen terpilih.' : 'Peta kosong.'}</p>`;
}
function parseNumID(t) {
  t = String(t).trim();
  if (!t) return NaN;
  if (/^-?\d{1,3}(\.\d{3})+(,\d+)?$/.test(t)) t = t.replace(/\./g, '').replace(',', '.'); // 1.234,5
  else t = t.replace(',', '.');
  const v = Number(t);
  return isFinite(v) ? v : NaN;
}
function tableSetCell(i, j, text) {
  const M = TB.map, c = TB.cols[j]; if (c === undefined) return false;
  const a = M.attrs.get(c), v = parseNumID(text);
  if (String(text).trim() && !isFinite(v)) return false;
  a[i] = v; setAttr(M, c, a);
  return true;
}
function tableInit() {
  $('#tbClose').onclick = tableClose; $('#tbDone').onclick = tableClose;
  $('#tableModal').addEventListener('keydown', e => { if (e.key === 'Escape') tableClose(); });
  $('#tbRows').addEventListener('change', e => { TB.rows = e.target.value; TB.page = 0; tableRender(); });
  $('#tbPrev').onclick = () => { TB.page--; tableRender(); }; $('#tbNext').onclick = () => { TB.page++; tableRender(); };
  $('#tbCols').addEventListener('change', e => { const c = e.target.value; if (e.target.checked) TB.cols.push(c); else TB.cols = TB.cols.filter(x => x !== c); tableRender(); });
  $('#tbGrid').addEventListener('change', e => {
    const inp = e.target; if (!inp.dataset || inp.dataset.c === undefined) return;
    const i = +inp.closest('tr').dataset.i;
    if (!tableSetCell(i, +inp.dataset.c, inp.value)) { inp.classList.add('bad'); toast('Isi dengan angka (koma atau titik desimal).', 'warn'); } else inp.classList.remove('bad');
  });
  $('#tbGrid').addEventListener('keydown', e => {
    const inp = e.target; if (inp.tagName !== 'INPUT') return;
    if (e.key === 'Enter' || e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      const tr = e.key === 'ArrowUp' ? inp.closest('tr').previousElementSibling : inp.closest('tr').nextElementSibling;
      const nx = tr && tr.querySelector(`input[data-c="${inp.dataset.c}"]`); if (nx) { nx.focus(); nx.select(); }
    }
  });
  $('#tbGrid').addEventListener('paste', e => {
    const inp = e.target; if (inp.tagName !== 'INPUT') return;
    const txt = (e.clipboardData || window.clipboardData).getData('text');
    if (!/[\t\n]/.test(txt)) return; // satu nilai: biarkan browser
    e.preventDefault();
    const lines = txt.replace(/\r/g, '').split('\n'); if (lines[lines.length - 1] === '') lines.pop();
    let tr = inp.closest('tr'), c0 = +inp.dataset.c, n = 0, bad = 0;
    for (const ln of lines) {
      if (!tr) break;
      const i = +tr.dataset.i;
      ln.split('\t').forEach((cell, k) => { if (c0 + k < TB.cols.length) { if (tableSetCell(i, c0 + k, cell)) n++; else bad++; } });
      tr = tr.nextElementSibling;
    }
    tableRender();
    toast(`${fmtInt(n)} sel ditempel dari spreadsheet${bad ? `, ${bad} sel bukan angka dilewati` : ''}.`, bad ? 'warn' : 'ok');
  });
  $('#tbAddCol').onclick = async () => {
    const M = TB.map;
    const v = await ask('Kolom baru', `<div class="row"><label>Nama</label><input type="text" id="tbNew" value="Frontages" style="flex:1"></div><p class="tip small">Saran penamaan SOP UCL: <code>Proyek_Kategori_Waktu_count</code>, mis. <code>Barnsbury_Adult_0910_5min</code>. Variabel dummy (0/1), mis. <code>Frontages</code>: 0 = muka bangunan pasif, 1 = aktif.</p>`, [{ label: 'Batal', value: null }, { label: 'Tambah', value: 1, kind: 'primary' }]);
    if (!v) return;
    const nm = $('#tbNew').value.trim(); if (!nm) return;
    if (M.attrs.has(nm)) { toast('Kolom sudah ada.', 'warn'); }
    else setAttr(M, nm, new Float64Array(modelCount(M)).fill(NaN));
    if (!TB.cols.includes(nm)) TB.cols.push(nm);
    tableRender();
  };
  $('#tbHourly').onclick = async () => {
    const M = TB.map, cands = M.attrNames.filter(n => /min|count|hitung/i.test(n));
    const v = await ask('Hitungan → per jam', `<div class="row"><label>Kolom hitungan</label><select id="tbHsrc">${(cands.length ? cands : M.attrNames).map(n => `<option>${escapeHtml(n)}</option>`).join('')}</select></div>
      <div class="row"><label>Durasi (menit)</label><input type="text" id="tbHdur" value="5" inputmode="decimal" style="width:70px"></div>
      <div class="row"><label>Nama kolom baru</label><input type="text" id="tbHname" style="flex:1"></div>
      <p class="tip small">Per jam = hitungan × 60 / durasi. Hitungan 5 menit × 12; 10 menit × 6.</p>`, [{ label: 'Batal', value: null }, { label: 'Hitung', value: 1, kind: 'primary' }]);
    if (!v) return;
    const src = $('#tbHsrc').value, dur = parseNumID($('#tbHdur').value);
    if (!(dur > 0)) { toast('Durasi tidak valid.', 'err'); return; }
    const nm = $('#tbHname').value.trim() || src.replace(/_?\d+\s*min$/i, '') + '_hourly';
    const a = M.attrs.get(src), out = a.map(x => isFinite(x) ? x * 60 / dur : NaN);
    setAttr(M, nm, out); if (!TB.cols.includes(nm)) TB.cols.push(nm);
    tableRender(); toast(`Kolom "${nm}" = ${src} × ${+(60 / dur).toFixed(4)}.`, 'ok');
  };
  $('#tbImport').onclick = () => tableImportDialog();
}

/* ---------- impor tabel CSV (join) ---------- */
function parseCSVText(text) {
  text = text.replace(/^﻿/, '');
  // lewati baris komentar '# …' di awal (parameter analisis dari ekspor CSV SintaksRuang)
  text = text.replace(/^(?:[ \t]*#[^\n]*(?:\r?\n|$))+/, '');
  const first = text.split(/\r?\n/, 1)[0];
  const delim = (first.match(/\t/g) || []).length ? '\t' : (first.match(/;/g) || []).length > (first.match(/,/g) || []).length ? ';' : ',';
  const rows = []; let row = [], cur = '', q = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (q) { if (ch === '"') { if (text[i + 1] === '"') { cur += '"'; i++; } else q = false; } else cur += ch; continue; }
    if (ch === '"') q = true;
    else if (ch === delim) { row.push(cur); cur = ''; }
    else if (ch === '\n') { row.push(cur); rows.push(row); row = []; cur = ''; }
    else if (ch !== '\r') cur += ch;
  }
  if (cur || row.length) { row.push(cur); rows.push(row); }
  const head = (rows.shift() || []).map(h => h.trim());
  return { head, rows: rows.filter(r => r.some(c => c.trim() !== '')), delim };
}
function tableImportDialog() {
  if (!activeModel() || S.active === 'plan') { toast('Buka peta Segmen dulu (data ditempelkan ke segmen).', 'warn'); return; }
  const inp = $('#tableFile'); inp.value = ''; inp.click();
}
async function tableImportFile(file) {
  const M = activeModel(); if (!M || S.active === 'plan') return;
  const P = parseCSVText(await file.text());
  if (!P.head.length || !P.rows.length) { toast('CSV kosong atau tidak terbaca.', 'err'); return; }
  const H = P.head, low = H.map(h => h.toLowerCase());
  const has = (re) => low.findIndex(h => re.test(h));
  const iGate = has(/^gate(_?id|_?no)?$/), iRef = has(/^ref$|^id$|^segment_?id$/), iX = has(/^x$/), iY = has(/^y$/), iLat = has(/^lat(itude)?$|^lintang$/), iLon = has(/^lon(g|gitude)?$|^bujur$/);
  const keys = [];
  if (iGate >= 0 && M.attrs.has(GATE_COL)) keys.push(['gate', `${H[iGate]} → Gate_ID gate di peta`]);
  if (iRef >= 0) keys.push(['ref', `${H[iRef]} → Ref (nomor segmen)`]);
  if (iX >= 0 && iY >= 0) keys.push(['xy', `${H[iX]}, ${H[iY]} → segmen terdekat`]);
  if (iLat >= 0 && iLon >= 0 && S.geoRef) keys.push(['ll', `${H[iLat]}, ${H[iLon]} → segmen terdekat (lintang/bujur)`]);
  if (!keys.length) { toast('CSV perlu kolom kunci: Gate_ID (bila gate sudah dipasang), Ref, x & y, atau lat & lon.', 'err', 9000); return; }
  const used = new Set([iGate, iRef, iX, iY, iLat, iLon]);
  const numCols = H.map((h, j) => j).filter(j => !used.has(j) && P.rows.filter(r => isFinite(parseNumID(r[j] || ''))).length > 0);
  if (!numCols.length) { toast('Tidak ada kolom angka untuk diimpor.', 'err'); return; }
  const v = await ask('Impor tabel CSV ke peta', `<p>${fmtInt(P.rows.length)} baris, ${H.length} kolom.</p>
    <div class="row"><label>Kunci</label><select id="tiKey">${keys.map(([k, l]) => `<option value="${k}">${escapeHtml(l)}</option>`).join('')}</select></div>
    <div class="row"><label>Jarak maks</label><input type="text" id="tiMax" value="30" inputmode="decimal" style="width:70px"><span class="unit">m (untuk kunci koordinat)</span></div>
    <div class="tbchips">${numCols.map(j => `<label class="tbchip on"><input type="checkbox" class="tiCol" value="${j}" checked>${escapeHtml(H[j])}</label>`).join('')}</div>
    <p class="tip small">Kolom dengan nama yang sama akan ditimpa. Sel kosong = tanpa nilai.</p>`,
    [{ label: 'Batal', value: null }, { label: 'Impor', value: 1, kind: 'primary' }]);
  if (!v) return;
  const key = $('#tiKey').value, maxD = parseNumID($('#tiMax').value) || 30;
  const cols = $$('.tiCol').filter(c => c.checked).map(c => +c.value);
  const n = modelCount(M), isV = M === S.vga, L = isV ? null : linesOf(M);
  const gateIdx = new Map(); if (key === 'gate') { const ga = M.attrs.get(GATE_COL); for (let i = 0; i < n; i++) if (isFinite(ga[i])) gateIdx.set(ga[i], i); }
  const nearest = (x, y) => {
    if (isV) { const c = cellAt(x, y); return c >= 0 && M.cellIdx ? M.cellIdx[c] : -1; }
    let best = -1, bd = maxD; for (let i = 0; i < n; i++) { const d = Geo.ptSegDist(x, y, L[4 * i], L[4 * i + 1], L[4 * i + 2], L[4 * i + 3])[0]; if (d < bd) { bd = d; best = i; } } return best;
  };
  const target = P.rows.map(r => {
    if (key === 'gate') { const g = parseNumID(String(r[iGate]).replace(/^G/i, '')); return gateIdx.has(g) ? gateIdx.get(g) : -1; }
    if (key === 'ref') { const i = parseNumID(r[iRef]); return Number.isInteger(i) && i >= 0 && i < n ? i : -1; }
    if (key === 'xy') return nearest(parseNumID(r[iX]), parseNumID(r[iY]));
    const p = Geo.lonLatToLocal(parseNumID(r[iLon]), parseNumID(r[iLat]), S.geoRef.origin); return nearest(p[0], p[1]);
  });
  const matched = target.filter(t => t >= 0).length;
  for (const j of cols) {
    const name = H[j] || 'Kolom ' + (j + 1);
    const a = M.attrs.has(name) ? Float64Array.from(M.attrs.get(name)) : new Float64Array(n).fill(NaN);
    P.rows.forEach((r, k) => { if (target[k] >= 0) a[target[k]] = parseNumID(r[j] || ''); });
    setAttr(M, name, a);
  }
  S.disp[S.active].attr = H[cols[0]];
  refreshAll(); if (!$('#tableModal').hidden) tableRender();
  toast(`Impor selesai: ${cols.length} kolom, ${matched} dari ${P.rows.length} baris cocok dengan elemen peta.` + (matched < P.rows.length ? ' Baris yang tidak cocok dilewati (periksa kunci/jarak).' : ''), matched < P.rows.length ? 'warn' : 'ok', 9000);
}

/* ---------- titik penarik → pilih segmen terdekat ---------- */
function selectNearestSegments(points, maxD, add) {
  const M = S.seg; if (!M) return 0;
  if (!add) S.sel.clear();
  const L = M.segs, n = M.N; let c = 0;
  for (const [x, y] of points) {
    let best = -1, bd = maxD;
    for (let i = 0; i < n; i++) { const d = Geo.ptSegDist(x, y, L[4 * i], L[4 * i + 1], L[4 * i + 2], L[4 * i + 3])[0]; if (d < bd) { bd = d; best = i; } }
    if (best >= 0 && !S.sel.has(best)) { S.sel.add(best); c++; }
  }
  S.active = 'seg'; refreshSelection(); requestDraw();
  return c;
}
async function pointsImportFile(file) {
  if (!S.seg) { toast('Buat peta segmen dulu.', 'warn'); return; }
  const text = await file.text(); let pts = [];
  if (/\.(geo)?json$/i.test(file.name)) {
    const js = JSON.parse(text), feats = js.type === 'FeatureCollection' ? js.features : [js];
    for (const f of feats) { const g = f && f.geometry; if (g && g.type === 'Point') pts.push(g.coordinates); if (g && g.type === 'MultiPoint') pts.push(...g.coordinates); }
    const geo = pts.length && pts.every(p => Math.abs(p[0]) <= 180 && Math.abs(p[1]) <= 90);
    if (geo) { if (!S.geoRef) { toast('Titik berupa lintang/bujur, tetapi denah tidak punya posisi geografis. Pakai denah dari "Sisipkan peta OSM".', 'err', 9000); return; } pts = pts.map(p => Geo.lonLatToLocal(p[0], p[1], S.geoRef.origin)); }
  } else {
    const P = parseCSVText(text), low = P.head.map(h => h.toLowerCase());
    const ix = low.indexOf('x'), iy = low.indexOf('y'), ila = low.findIndex(h => /^lat/.test(h)), ilo = low.findIndex(h => /^lon/.test(h));
    if (ix >= 0 && iy >= 0) pts = P.rows.map(r => [parseNumID(r[ix]), parseNumID(r[iy])]);
    else if (ila >= 0 && ilo >= 0 && S.geoRef) pts = P.rows.map(r => Geo.lonLatToLocal(parseNumID(r[ilo]), parseNumID(r[ila]), S.geoRef.origin));
    else { toast('CSV titik perlu kolom x,y (meter, sama dengan denah) atau lat,lon (bila denah dari OSM).', 'err', 9000); return; }
  }
  pts = pts.filter(p => isFinite(p[0]) && isFinite(p[1]));
  const c = selectNearestSegments(pts, 80, false);
  toast(`${c} segmen terdekat dari ${pts.length} titik dipilih (jarak maks 80 m). Lanjutkan: "Jarak jalan dari pilihan".`, c ? 'ok' : 'warn', 8000);
}
async function osmStopsSelect() {
  if (!S.seg) { toast('Buat peta segmen dulu.', 'warn'); return; }
  if (!S.geoRef) { toast('Ambil halte/stasiun dari OSM hanya untuk denah yang disisipkan dari OpenStreetMap (punya posisi geografis).', 'warn', 8000); return; }
  const v = await ask('Titik transportasi dari OSM', `<label class="chk"><input type="checkbox" id="stRail" checked> Stasiun kereta/MRT/LRT</label><label class="chk"><input type="checkbox" id="stBus"> Halte bus / BRT</label><p class="tip small">Segmen terdekat dari setiap titik (≤ 80 m) akan dipilih sebagai asal "Jarak jalan dari pilihan" (Metric Step Depth).</p>`,
    [{ label: 'Batal', value: null }, { label: 'Ambil', value: 1, kind: 'primary' }]);
  if (!v) return;
  const rail = $('#stRail').checked, bus = $('#stBus').checked; if (!rail && !bus) return;
  const bb = planBBox(), o = S.geoRef.origin, a = Geo.localToLonLat(bb.x0, bb.y0, o), b = Geo.localToLonLat(bb.x1, bb.y1, o);
  const B = `(${a[1].toFixed(7)},${a[0].toFixed(7)},${b[1].toFixed(7)},${b[0].toFixed(7)})`;
  const q = ['[out:json][timeout:60];', '('];
  if (rail) q.push(`node["railway"~"^(station|halt|subway_entrance)$"]${B};`, `node["public_transport"="station"]${B};`);
  if (bus) q.push(`node["highway"="bus_stop"]${B};`, `node["public_transport"="platform"]["bus"="yes"]${B};`);
  q.push(');', 'out;');
  let pts = [];
  const ok = await withBusy('Mengambil titik transportasi dari OSM', async () => {
    const js = await osmFetchOverpass(q.join('\n'));
    pts = (js.elements || []).filter(e => isFinite(e.lat)).map(e => Geo.lonLatToLocal(e.lon, e.lat, o));
  });
  if (!ok) return;
  if (!pts.length) { toast('Tidak ada stasiun/halte di area denah menurut OSM.', 'warn'); return; }
  const c = selectNearestSegments(pts, 80, false);
  if (!c) { toast(`${pts.length} titik dari OSM ditemukan, tetapi Tidak ada segmen dalam jarak 80 m darinya. Periksa apakah jalan di sekitar stasiun ikut tergambar, atau pilih segmen asal secara manual (klik).`, 'warn', 10000); return; }
  toast(`${pts.length} titik dari OSM → ${c} segmen dipilih. Lanjutkan: "Jarak jalan dari pilihan", beri nama mis. PT_metric_step_depth.`, 'ok', 9000);
}
async function catchmentFromSelection() {
  if (!S.seg) { toast('Buat peta segmen dulu.', 'warn'); return; }
  if (S.active !== 'seg') setActive('seg');
  if (!S.sel.size) { toast('Pilih dulu segmen asal (mis. pintu keluar stasiun): klik segmen, Shift+klik untuk beberapa, atau impor titik/ambil dari OSM.', 'warn', 8000); setTool('select'); return; }
  const v = await ask('Jarak jalan dari pilihan (Metric Step Depth)', `<div class="row"><label>Nama kolom</label><input type="text" id="ccName" value="PT_metric_step_depth" style="flex:1"></div>
    <div class="row"><label>Jenis</label><select id="ccKind"><option value="metric">Metric Step Depth (jarak jalan, m)</option><option value="angular">Angular Step Depth</option><option value="topological">Topological Step Depth</option></select></div>
    <p class="tip small">${S.sel.size} segmen asal. SOP UCL: satu kolom per jenis penarik (stasiun, pusat belanja, sekolah …), diberi nama jelas.</p>`,
    [{ label: 'Batal', value: null }, { label: 'Hitung', value: 1, kind: 'primary' }]);
  if (!v) return;
  const nm = $('#ccName').value.trim() || 'Metric Step Depth';
  segStepDepth($('#ccKind').value, nm);
}
function dataInit() {
  $('#tableFile').addEventListener('change', e => { const f = e.target.files[0]; if (f) tableImportFile(f).catch(err => handleError(err, 'Impor tabel')); });
  $('#pointsFile').addEventListener('change', e => { const f = e.target.files[0]; if (f) pointsImportFile(f).catch(err => handleError(err, 'Impor titik')); });
  tableInit();
}
dataInit();
