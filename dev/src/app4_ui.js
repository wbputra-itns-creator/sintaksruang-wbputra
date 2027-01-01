/* =====================================================================
 * bagian 4: panel, legenda, scatter, ekspor, proyek, contoh, panduan
 * ===================================================================== */
function activeModel() {
  const A = S.active;
  return A === 'vga' ? S.vga : A === 'axial' ? S.axial : A === 'seg' ? S.seg : null;
}
function openStep(id) { const el = document.getElementById(id); if (el) el.open = true; }

function refreshAll() {
  $('#empty').style.display = S.layers.length ? 'none' : '';
  $('#hint').style.visibility = S.layers.length ? '' : 'hidden';
  $('#stage').classList.toggle('light', !S.bgDark);
  refreshTabs(); refreshLayers(); refreshInfo(); refreshDisplay(); refreshSelection();
  if (typeof anRefresh === 'function') anRefresh();
  if (typeof jgUI === 'function') jgUI();
  if (typeof pathSyncUI === 'function') pathSyncUI();
  requestDraw();
  if (typeof conclRefresh === 'function' && !S.busy) setTimeout(conclRefresh, 0);
}
function refreshTabs() {
  $$('#mapTabs button').forEach(b => {
    const m = b.dataset.map;
    b.classList.toggle('on', m === S.active);
    b.classList.toggle('dim', (m === 'vga' && !S.layers.length) || (m === 'axial' && !S.axial) || (m === 'seg' && !S.seg));
    const stale = (m === 'axial' && S.axial && S.axial.stale) || (m === 'seg' && S.seg && S.seg.stale);
    b.innerHTML = { plan: 'Denah', vga: 'VGA', axial: 'Axial', seg: 'Segmen' }[m] + (stale ? '<span class="dot" title="Garis berubah — jalankan ulang analisis"></span>' : '');
  });
}
function refreshLayers() {
  const box = $('#layerList');
  box.innerHTML = '';
  for (const L of S.layers) {
    const row = document.createElement('div');
    row.className = 'layer' + (L.visible ? '' : ' off');
    row.dataset.id = L.id;
    row.innerHTML = `<input type="checkbox" ${L.visible ? 'checked' : ''} title="Tampilkan / sembunyikan">
      <span class="sw" style="background:${L.color}"></span>
      <span class="nm" title="${escapeHtml(L.name + (layerClassText(L) ? '\n' + layerClassText(L) : ''))}">${escapeHtml(L.name)}<small>${(L.segs.length / 4).toLocaleString(LOC())} garis</small>${layerClassShort(L) ? `<small class="cls">${escapeHtml(layerClassShort(L))}</small>` : ''}</span>
      <span><select title="Peran layer">${['wall', 'axial', 'ignore'].map(r => `<option value="${r}" ${r === L.role ? 'selected' : ''}>${ROLE_LABEL[r]}</option>`).join('')}</select>
      <button class="del" title="Hapus layer">×</button></span>`;
    box.appendChild(row);
  }
}
/* kelas jalan layer (OSM atau garis sirkulasi tambahan), untuk daftar layer (sejak 1.23.0) */
function layerClassText(L) {
  if (L.added && typeof pathKindText === 'function') return pathKindText(L.added);
  const c = Geo.layerClass(L); return c && typeof roadClassText === 'function' ? roadClassText(c) : '';
}
function layerClassShort(L) {
  if (L.added && typeof PATH_KINDS !== 'undefined' && PATH_KINDS[L.added] && PATH_KINDS[L.added].width) return tr(PATH_KINDS[L.added].label) + ' ± ' + PATH_KINDS[L.added].width + ' m';
  const C = Geo.roadClass(Geo.layerClass(L)); return C ? tr(C.label) + ' ± ' + C.width + ' m' : '';
}
function escapeHtml(s) { return String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])); }
$('#layerList').addEventListener('change', (e) => {
  const row = e.target.closest('.layer'); if (!row) return;
  const L = S.layers.find(l => l.id === +row.dataset.id); if (!L) return;
  const before = L.role;
  if (e.target.type === 'checkbox') { L.visible = e.target.checked; status(`Layer "${L.name}" ${L.visible ? 'ditampilkan' : 'disembunyikan (tidak ikut dianalisis)'}.`); }
  if (e.target.tagName === 'SELECT') { L.role = e.target.value; status(`Peran layer "${L.name}": ${ROLE_LABEL[L.role]}.`); }
  if (L.added && typeof pathRefreshSplits === 'function') pathRefreshSplits();   // garis sirkulasi tambahan: pasang/lepas titik belah
  if (before === 'wall' || L.role === 'wall') geometryChanged('wall');
  if (before === 'axial' || L.role === 'axial') geometryChanged('axial');
  refreshAll();
});
$('#layerList').addEventListener('click', (e) => {
  if (!e.target.classList.contains('del')) return;
  const row = e.target.closest('.layer'); const L = S.layers.find(l => l.id === +row.dataset.id);
  if (!L) return;
  ask('Hapus layer', `Hapus layer <b>${escapeHtml(L.name)}</b> (${fmtInt(L.segs.length / 4)} garis)? Tindakan ini tidak bisa dibatalkan.`, [{ label: 'Batal', value: null }, { label: 'Hapus layer', value: 'del', kind: 'primary' }]).then(v => {
    if (!v) { toast('Layer tidak dihapus.'); return; }
    S.layers = S.layers.filter(l => l !== L); S.planSel.clear();
    geometryChanged(L.role); refreshAll();
    toast(`Layer "${L.name}" dihapus.`);
  });
});
function refreshInfo() {
  const bb = planBBox();
  const u = S.units ? ' ' + S.units : '';
  if (bb) {
    const nWall = S.layers.filter(l => l.visible && l.role === 'wall').reduce((s, l) => s + l.segs.length / 4, 0);
    const nAx = S.layers.filter(l => l.visible && l.role === 'axial').reduce((s, l) => s + l.segs.length / 4, 0);
    $('#planInfo').innerHTML = `${S.fileName ? '<b>' + escapeHtml(S.fileName) + '</b><br>' : ''}Ukuran: <b>${fmt(bb.x1 - bb.x0)} × ${fmt(bb.y1 - bb.y0)}</b>${u}${S.units ? '' : ' <small>(satuan tidak diketahui)</small>'}<br>Dinding: <b>${nWall.toLocaleString(LOC())}</b> garis · Axial: <b>${nAx.toLocaleString(LOC())}</b> garis`;
    { const lc = linkCounts(); $('#axialInfo').innerHTML = (nAx ? `<b>${nAx.toLocaleString(LOC())}</b> garis dari layer berperan <em>Axial / As jalan</em>.` : 'Belum ada garis axial. Atur peran layer atau gambar garis axial.') + (lc.u || lc.l ? `<br><b>${lc.u}</b> unlink · <b>${lc.l}</b> link manual` : ''); }
  } else {
    $('#planInfo').innerHTML = '<span>Belum ada denah.</span>';
    $('#axialInfo').innerHTML = '';
  }
  $('#gridUnit').textContent = S.units || 'satuan';
  $('#segMergeUnit').textContent = S.units === 'meter' ? 'm' : S.units || 'satuan';
  const V = S.vga;
  if (V) {
    const n = countFilled();
    $('#gridInfo').innerHTML = `Grid <b>${V.grid.w} × ${V.grid.h}</b> · sel <b>${fmt(V.grid.s)}</b>${u}<br>Terisi: <b>${n.toLocaleString(LOC())}</b> sel${V.matrix && V.matrixVersion === V.version ? ' · graf siap' : ''}${n > 25000 ? '<br><span style="color:var(--warn)">Banyak sel — perhitungan akan lama.</span>' : ''}`;
  } else $('#gridInfo').innerHTML = '';
  $('#segSrc').dispatchEvent(new Event('sync'));
}
/* ---------- panel tampilan ---------- */
function refreshDisplay() {
  const M = activeModel(), d = S.disp[S.active];
  const sel = $('#attrSel');
  sel.innerHTML = '';
  if (!M || !M.attrNames.length) {
    sel.innerHTML = `<option value="">${S.active === 'plan' ? '— (denah tidak berwarna) —' : S.active === 'vga' ? '— jalankan VGA —' : '—'}</option>`;
    sel.disabled = true;
  } else {
    sel.disabled = false;
    for (const nm of M.attrNames) { const o = document.createElement('option'); o.value = nm; o.textContent = nm; sel.appendChild(o); }
    if (!d.attr || !M.attrs.has(d.attr)) d.attr = M.attrNames[0];
    sel.value = d.attr;
  }
  $('#schemeSel').value = d.scheme; $('#invertChk').checked = d.invert; $('#modeSel').value = d.mode; $('#classN').value = String(d.classes);
  $('#classN').disabled = d.mode === 'continuous';
  $('#rangeAuto').checked = d.auto; $('#rangeMin').disabled = d.auto; $('#rangeMax').disabled = d.auto;
  $('#lineW').value = d.lw; $('#lwRow').style.display = (S.active === 'axial' || S.active === 'seg') ? '' : 'none';
  $('#lblChk').checked = !!d.labels; $('#hideNanChk').checked = !!d.hideNaN;
  { const cs = $('#cmpAttr'), names = M && M.attrNames && S.active !== 'plan' ? M.attrNames : [];
    cs.innerHTML = names.map(n => `<option value="${escapeHtml(n)}">${escapeHtml(n)}</option>`).join('');
    if (S.compare.attr2 && names.includes(S.compare.attr2)) cs.value = S.compare.attr2; else if (names.length) { S.compare.attr2 = names[Math.min(1, names.length - 1)]; cs.value = S.compare.attr2; }
    $('#cmpChk').checked = S.compare.on && names.length > 0; $('#cmpChk').disabled = !names.length; cs.disabled = !(S.compare.on && names.length); }
  if (M && d.attr && M.attrs.has(d.attr)) {
    const st = getStats(M, d.attr);
    if (d.auto) { d.min = st.min; d.max = st.max; }
    $('#rangeMin').value = isFinite(d.min) ? fmtDec(d.min) : '';
    $('#rangeMax').value = isFinite(d.max) ? fmtDec(d.max) : '';
    $('#stats').innerHTML = `<span>N</span><b>${st.n.toLocaleString(LOC())}</b><span>Rata-rata</span><b>${fmt(st.mean)}</b>
      <span>Min</span><b>${fmt(st.min)}</b><span>Simp. baku</span><b>${fmt(st.std)}</b><span>Maks</span><b>${fmt(st.max)}</b><span>Tanpa nilai</span><b>${(st.total - st.n).toLocaleString(LOC())}</b>`;
  } else { $('#stats').innerHTML = ''; $('#rangeMin').value = ''; $('#rangeMax').value = ''; }
  if (M && M.intel && S.active === 'axial' && isFinite(M.intel.r2)) $('#stats').innerHTML += `<span>Intelligibility (R²)</span><b>${fmt(M.intel.r2, 3)}</b>`;
  drawLegend(); refreshScatterSelects(); drawScatter();
  requestDraw();
}
function drawLegend(ctxArg, W, H) {
  const c = ctxArg ? null : $('#legend');
  const g = ctxArg || c.getContext('2d');
  const dpr = ctxArg ? 1 : (window.devicePixelRatio || 1);
  if (!ctxArg) {
    const w = c.clientWidth || 260; c.width = w * dpr; c.height = 62 * dpr; g.setTransform(dpr, 0, 0, dpr, 0, 0); W = w; H = 62;
    g.clearRect(0, 0, W, H);
  }
  const M = activeModel(), d = S.disp[S.active];
  if (!M || !d.attr || !M.attrs.has(d.attr)) {
    if (!ctxArg) { g.fillStyle = '#8b93a3'; g.font = '12px ' + getComputedStyle(document.body).fontFamily; g.fillText(S.active === 'plan' ? 'Denah: warna mengikuti layer.' : 'Belum ada atribut.', 2, 20); }
    return;
  }
  const col = makeColorizer(M, d);
  const x0 = 4, x1 = W - 4, y0 = 6, bh = 16;
  if (col.bands) {
    const n = col.bands;
    for (let k = 0; k < n; k++) { const li = Math.round(n > 1 ? k / (n - 1) * 255 : 128); g.fillStyle = lutCss(col.lut, li); g.fillRect(x0 + (x1 - x0) * k / n, y0, (x1 - x0) / n + 0.5, bh); }
  } else {
    for (let x = x0; x <= x1; x++) { const li = Math.round((x - x0) / (x1 - x0) * 255); g.fillStyle = lutCss(col.lut, li); g.fillRect(x, y0, 1.5, bh); }
  }
  g.strokeStyle = 'rgba(0,0,0,.2)'; g.strokeRect(x0 + .5, y0 + .5, x1 - x0, bh);
  g.fillStyle = ctxArg ? '#1b2230' : '#3b4252';
  g.font = '11px ' + getComputedStyle(document.body).fontFamily;
  g.textBaseline = 'top';
  let lo = col.lo, hi = col.hi;
  if (col.breaks) {
    const vals = M.attrs.get(d.attr); const st = getStats(M, d.attr); lo = st.min; hi = st.max;
    const labs = [lo, ...col.breaks, hi]; const n = col.bands;
    g.textAlign = 'center';
    for (let k = 0; k <= n; k += Math.max(1, Math.ceil(n / 4))) g.fillText(fmt(labs[k]), Math.max(x0 + 14, Math.min(x1 - 14, x0 + (x1 - x0) * k / n)), y0 + bh + 4);
    void vals;
  } else {
    g.textAlign = 'left'; g.fillText(fmt(lo), x0, y0 + bh + 4);
    g.textAlign = 'right'; g.fillText(fmt(hi), x1, y0 + bh + 4);
    g.textAlign = 'center'; g.fillText(fmt((lo + hi) / 2), (x0 + x1) / 2, y0 + bh + 4);
  }
  g.textAlign = 'left';
  const st = getStats(M, d.attr);
  if (st.total > st.n) { g.fillStyle = NAN_COL; g.fillRect(x0, y0 + bh + 22, 10, 10); g.fillStyle = '#6b7385'; g.fillText('tanpa nilai / tak terhingga', x0 + 15, y0 + bh + 21); }
}
function bindDisplay() {
  const upd = (f) => (e) => { f(S.disp[S.active], e); if (S.vga) S.vga.imgKey = null; refreshDisplay(); };
  $('#attrSel').addEventListener('change', upd((d, e) => d.attr = e.target.value));
  $('#lblChk').addEventListener('change', upd((d, e) => d.labels = e.target.checked));
  $('#hideNanChk').addEventListener('change', upd((d, e) => d.hideNaN = e.target.checked));
  $('#cmpChk').addEventListener('change', e => { S.compare.on = e.target.checked; refreshDisplay(); requestDraw(); status(S.compare.on ? 'Tampilan berdampingan: kiri = atribut terpilih, kanan = ' + S.compare.attr2 + '. Klik di peta tetap berfungsi pada kedua sisi.' : 'Tampilan berdampingan dimatikan.'); });
  $('#cmpAttr').addEventListener('change', e => { S.compare.attr2 = e.target.value; requestDraw(); });
  $('#schemeSel').addEventListener('change', upd((d, e) => d.scheme = e.target.value));
  $('#invertChk').addEventListener('change', upd((d, e) => d.invert = e.target.checked));
  $('#modeSel').addEventListener('change', upd((d, e) => d.mode = e.target.value));
  $('#classN').addEventListener('change', upd((d) => { const v = readNum('classN', { label: 'Jumlah kelas', min: 2, max: 20, int: true, example: '7' }); if (v !== null) d.classes = v; }));
  $('#rangeAuto').addEventListener('change', upd((d, e) => d.auto = e.target.checked));
  $('#rangeMin').addEventListener('change', upd((d) => { const v = readNum('rangeMin', { label: 'Rentang minimum', example: '0,5' }); if (v !== null) d.min = v; }));
  $('#rangeMax').addEventListener('change', upd((d) => { const v = readNum('rangeMax', { label: 'Rentang maksimum', example: '2,5' }); if (v !== null) d.max = v; }));
  $('#lineW').addEventListener('input', upd((d, e) => d.lw = parseFloat(e.target.value)));
  const ss = $('#schemeSel');
  for (const [k, v] of Object.entries(Geo.SCHEMES)) { const o = document.createElement('option'); o.value = k; o.textContent = v.name; ss.appendChild(o); }
}
/* ---------- info seleksi ---------- */
function refreshSelection() {
  const box = $('#selInfo');
  let html = '';
  if (S.iso) {
    const I = S.iso, u = S.units ? ' ' + S.units : '';
    html += `<b>Isovist</b> di (${fmt(I.px, 2)}, ${fmt(I.py, 2)})<table>
      <tr><td>Luas</td><td>${fmt(I.area)}${u ? u + '²' : ''}</td></tr><tr><td>Keliling</td><td>${fmt(I.perimeter)}${u}</td></tr>
      <tr><td>Kekompakan (4πA/P²)</td><td>${fmt(I.compactness, 3)}</td></tr><tr><td>Oklusivitas</td><td>${fmt(I.occlusivity)}${u}</td></tr>
      <tr><td>Radial maks / min</td><td>${fmt(I.maxRadial)} / ${fmt(I.minRadial)}</td></tr><tr><td>Drift</td><td>${fmt(I.drift)}${u}</td></tr></table><br>`;
  }
  const A = S.active;
  if (A === 'plan' && S.planSel.size && typeof pathSelPanel === 'function') html += pathSelPanel();   // jenis garis, pindah layer, peran (app21)
  else if (A === 'plan') {
    if (S.planSel.size === 1) {
      const [id, k] = Array.from(S.planSel)[0].split(':').map(Number); const L = S.layers.find(l => l.id === id);
      if (L) html += `<b>Garis</b> di layer <em>${escapeHtml(L.name)}</em><br>Panjang: <b>${fmt(Math.hypot(L.segs[k + 2] - L.segs[k], L.segs[k + 3] - L.segs[k + 1]))}</b><br><small>Tekan Delete untuk menghapus.</small>`;
    } else if (S.planSel.size) html += `<b>${S.planSel.size}</b> garis terpilih.<br><small>Tekan Delete untuk menghapus.</small>`;
  } else {
    const M = activeModel();
    if (M && S.sel.size && M.attrNames.length) {
      const ids = Array.from(S.sel);
      const cur = S.disp[A].attr;
      const label = A === 'vga' ? 'sel' : A === 'axial' ? 'garis' : 'segmen';
      if (ids.length === 1) html += `<b>${label[0].toUpperCase() + label.slice(1)} #${ids[0]}</b>` + (typeof exButton === 'function' ? exButton(A) : '') + '<table>';
      else html += `<b>${ids.length}</b> ${label} terpilih — rata-rata:<table>`;
      for (const nm of M.attrNames) {
        const v = M.attrs.get(nm);
        let val;
        if (ids.length === 1) val = v[ids[0]];
        else { let s = 0, c = 0; for (const i of ids) if (isFinite(v[i])) { s += v[i]; c++; } val = c ? s / c : NaN; }
        html += `<tr class="${nm === cur ? 'cur' : ''}"><td>${escapeHtml(nm)} <button type="button" class="ib sm" data-info="a:${escapeHtml(nm)}" aria-label="${escapeHtml(tr('Penjelasan'))}">i</button></td><td>${fmt(val)}</td></tr>`;
      }
      html += '</table>';
    } else if (S.sel.size) html += `<b>${S.sel.size}</b> elemen terpilih.`;
  }
  if (typeof exSync === 'function') exSync();   // panel "Jelaskan nilai ini" ditutup bila pilihan berubah (app24)
  box.innerHTML = html || '<span class="muted">Klik elemen di peta untuk melihat nilainya. Gunakan alat <b>Isovist</b> untuk bidang pandang.</span>';
  requestDraw();
}
/* ---------- scatter ---------- */
const scatterSel = { vga: {}, axial: {}, seg: {} };
function setScatterDefaults(m) {
  const M = m === 'vga' ? S.vga : m === 'axial' ? S.axial : S.seg; if (!M) return;
  const names = M.attrNames;
  const x = names.includes('Connectivity') ? 'Connectivity' : names[0];
  const y = names.find(n => n.startsWith('Integration [HH]')) || names.find(n => n.startsWith('Visual Integration')) || names.find(n => n.startsWith('NAIN')) || names[1] || names[0];
  scatterSel[m] = { x, y };
}
function refreshScatterSelects() {
  const M = activeModel(), A = S.active;
  for (const id of ['scX', 'scY']) {
    const s = $('#' + id); s.innerHTML = '';
    if (!M || !M.attrNames.length) { s.innerHTML = '<option>—</option>'; s.disabled = true; continue; }
    s.disabled = false;
    for (const nm of M.attrNames) { const o = document.createElement('option'); o.value = nm; o.textContent = nm; s.appendChild(o); }
  }
  if (M && M.attrNames.length) {
    const sc = scatterSel[A] || (scatterSel[A] = {});
    if (!sc.x || !M.attrs.has(sc.x)) setScatterDefaults(A);
    $('#scX').value = scatterSel[A].x; $('#scY').value = scatterSel[A].y;
  }
}
function drawScatter() {
  const c = $('#scatter'), dpr = window.devicePixelRatio || 1;
  const W = c.clientWidth || 260, H = 210;
  c.width = W * dpr; c.height = H * dpr;
  const g = c.getContext('2d'); g.setTransform(dpr, 0, 0, dpr, 0, 0);
  g.clearRect(0, 0, W, H);
  const M = activeModel(), sc = scatterSel[S.active];
  $('#r2').textContent = '';
  if (!M || !sc || !M.attrs.has(sc.x) || !M.attrs.has(sc.y)) { g.fillStyle = '#8b93a3'; g.font = '12px ' + getComputedStyle(document.body).fontFamily; g.fillText('Jalankan analisis untuk melihat scatter plot.', 4, 20); return; }
  const X = M.attrs.get(sc.x), Y = M.attrs.get(sc.y);
  const sx = getStats(M, sc.x), sy = getStats(M, sc.y);
  const L = 34, R = 8, T = 8, B = 26;
  const px = v => L + (v - sx.min) / ((sx.max - sx.min) || 1) * (W - L - R);
  const py = v => H - B - (v - sy.min) / ((sy.max - sy.min) || 1) * (H - T - B);
  g.strokeStyle = '#d6dbe3'; g.strokeRect(L + .5, T + .5, W - L - R, H - T - B);
  const d = S.disp[S.active];
  const col = d.attr && M.attrs.has(d.attr) ? makeColorizer(M, d) : null, cv = col ? M.attrs.get(d.attr) : null;
  const n = X.length, stepN = Math.max(1, Math.floor(n / 15000));
  for (let i = 0; i < n; i += stepN) {
    const a = X[i], b = Y[i]; if (!isFinite(a) || !isFinite(b)) continue;
    const li = col ? col(cv[i]) : -1;
    g.fillStyle = li >= 0 ? lutCss(col.lut, li) : '#4a6fa5';
    g.globalAlpha = S.sel.has(i) ? 1 : 0.7;
    g.fillRect(px(a) - 1.5, py(b) - 1.5, 3, 3);
  }
  g.globalAlpha = 1;
  if (S.sel.size && S.sel.size < 200) {
    g.strokeStyle = '#ff8a00'; g.lineWidth = 1.5;
    for (const i of S.sel) if (isFinite(X[i]) && isFinite(Y[i])) { g.beginPath(); g.arc(px(X[i]), py(Y[i]), 4, 0, 7); g.stroke(); }
  }
  const r = pearsonR2(X, Y);
  if (isFinite(r.r2)) {
    g.strokeStyle = '#1b2230'; g.lineWidth = 1.2; g.setLineDash([4, 3]);
    g.beginPath(); g.moveTo(px(sx.min), py(r.slope * sx.min + r.icpt)); g.lineTo(px(sx.max), py(r.slope * sx.max + r.icpt)); g.stroke(); g.setLineDash([]);
    $('#r2').textContent = 'R² = ' + fmt(r.r2, 3);
  }
  g.fillStyle = '#6b7385'; g.font = '10px ' + getComputedStyle(document.body).fontFamily;
  g.textAlign = 'left'; g.fillText(fmt(sx.min), L, H - B + 4 + 8);
  g.textAlign = 'right'; g.fillText(fmt(sx.max), W - R, H - B + 12);
  g.textAlign = 'center'; g.fillText(sc.x, (L + W - R) / 2, H - 4);
  g.save(); g.translate(10, (T + H - B) / 2); g.rotate(-Math.PI / 2); g.fillText(sc.y, 0, 0); g.restore();
  g.textAlign = 'right'; g.fillText(fmt(sy.max), L - 3, T + 8); g.fillText(fmt(sy.min), L - 3, H - B);
  g.textAlign = 'left';
}
$('#scX').addEventListener('change', e => { (scatterSel[S.active] = scatterSel[S.active] || {}).x = e.target.value; drawScatter(); });
$('#scY').addEventListener('change', e => { (scatterSel[S.active] = scatterSel[S.active] || {}).y = e.target.value; drawScatter(); });

/* =====================================================================
 * EKSPOR
 * ===================================================================== */
function download(name, data, mime) {
  const blob = data instanceof Blob ? data : new Blob([data], { type: mime || 'text/plain' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob); a.download = name;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 4000);
}
function baseName() {
  const b = (S.fileName || 'sintaksruang').replace(/\.[^.]+$/, '').replace(/[^\w\- ]+/g, '').trim() || 'sintaksruang';
  return b + '_' + S.active;
}
async function exportPNG(opt) {
  opt = opt || {};
  let fname = baseName() + '.png';
  const ok = await withBusy('Membuat gambar PNG', async () => {
  const scale = 2, W = Math.round(CW * scale), H = Math.round(CH * scale);
  await preloadBasemap(W, H, { cx: S.view.cx, cy: S.view.cy, k: S.view.k * scale });
  const c = document.createElement('canvas'); c.width = W; c.height = H;
  const g = c.getContext('2d');
  renderScene(g, W, H, { cx: S.view.cx, cy: S.view.cy, k: S.view.k * scale }, true);
  const M = activeModel(), d = S.disp[S.active];
  const font = getComputedStyle(document.body).fontFamily;
  // legenda
  if (M && d.attr) {
    const lw = 560, lh = 150, x = 24, y = H - lh - 24;
    g.fillStyle = 'rgba(255,255,255,.94)'; roundRect(g, x, y, lw, lh, 14); g.fill();
    g.fillStyle = '#1b2230'; g.font = `600 26px ${font}`; g.textBaseline = 'top';
    g.fillText(d.attr, x + 20, y + 16);
    g.save(); g.translate(x + 16, y + 60); g.scale(2, 2); drawLegend(g, (lw - 32) / 2, 50); g.restore();
  }
  // skala
  const k = S.view.k * scale, target = 220 / k, len = niceNum(target), px = len * k;
  const sx = W - px - 40, sy = H - 46;
  g.fillStyle = 'rgba(255,255,255,.94)'; roundRect(g, sx - 16, sy - 40, px + 32, 66, 10); g.fill();
  g.fillStyle = '#1b2230'; g.fillRect(sx, sy, px, 8);
  g.fillStyle = '#fff'; g.fillRect(sx + px / 2, sy + 1.5, px / 2 - 1.5, 5);
  g.fillStyle = '#1b2230'; g.font = `22px ${font}`; g.textAlign = 'center'; g.textBaseline = 'bottom';
  g.fillText(fmt(len) + (S.units ? ' ' + S.units : ''), sx + px / 2, sy - 6);
  g.textAlign = 'right'; g.textBaseline = 'top'; g.font = `18px ${font}`;
  g.fillStyle = S.bgDark ? 'rgba(255,255,255,.6)' : 'rgba(0,0,0,.5)';
  g.fillText(`${APP_NAME} · ${({ plan: 'Denah', vga: 'VGA', axial: 'Axial', seg: 'Segmen' })[S.active]} · ${new Date().toLocaleDateString(LOC())}`, W - 20, 16);
  // parameter analisis di pita bawah (ketentuan: hasil ekspor bisa dikutip) — lihat app19_export.js
  const cOut = !opt.noParams && typeof exportPNGAddFooter === 'function' ? exportPNGAddFooter(c, scale) : c;
  const blob = await new Promise((res, rej) => cOut.toBlob(b => b ? res(b) : rej(new Error('Gambar gagal dibuat (ukuran kanvas terlalu besar?).')), 'image/png'));
  download(fname, blob);
  });
  if (ok) toast('Gambar diunduh: ' + fname, 'ok');
}
function roundRect(g, x, y, w, h, r) { g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r); g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath(); }
const num6 = v => (isFinite(v) ? +(+v).toPrecision(8) : '');
async function exportCSV(opt) {
  opt = opt || {};
  const M = activeModel(), A = S.active;
  if (!M || !M.attrNames.length) { toast('Peta aktif (' + ({ plan: 'Denah', vga: 'VGA', axial: 'Axial', seg: 'Segmen' })[A] + ') belum punya atribut. Buka tab hasil analisis atau jalankan analisis dulu.', 'warn'); return; }
  let nrows = 0;
  const ok = await withBusy('Menyiapkan CSV', async () => {
  const names = M.attrNames;
  // baris komentar '# …' berisi parameter analisis (app19_export.js); opt.plain = tabel saja
  const rows = opt.plain || typeof exportParamCSV !== 'function' ? [] : exportParamCSV(A, { display: false });
  const q = s => /[",;\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
  if (A === 'vga') {
    rows.push(['Ref', 'x', 'y', ...names].map(q).join(','));
    for (const f of opt.rows || Array.from({ length: S.vga.n }, (_, i) => i)) rows.push([f, num6(S.vga.px[f]), num6(S.vga.py[f]), ...names.map(n => num6(M.attrs.get(n)[f]))].join(','));
  } else {
    const L = A === 'axial' ? M.lines : M.segs, N = L.length / 4;
    rows.push(['Ref', 'x1', 'y1', 'x2', 'y2', ...names].map(q).join(','));
    for (const i of opt.rows || Array.from({ length: N }, (_, k) => k)) rows.push([i, num6(L[4 * i]), num6(L[4 * i + 1]), num6(L[4 * i + 2]), num6(L[4 * i + 3]), ...names.map(n => num6(M.attrs.get(n)[i]))].join(','));
  }
  nrows = rows.filter(r => r[0] !== '#').length - 1;
  download(baseName() + (opt.suffix || '') + '.csv', '\ufeff' + rows.join('\n'), 'text/csv');
  });
  if (ok) toast(`CSV diunduh: ${baseName()}${opt.suffix || ''}.csv (${fmtInt(nrows)} baris, ${M.attrNames.length} atribut).`, 'ok');
}
async function exportGeoJSON() {
  const A = S.active, M = activeModel(), feats = [];
  if (A === 'vga' && (!M || !M.cellGrid)) { toast('Jalankan VGA dulu sebelum mengekspor peta VGA.', 'warn'); return; }
  const ok = await withBusy('Menyiapkan GeoJSON', async () => {
  const props = (i) => { const p = { ref: i }; if (M) for (const n of M.attrNames) { const v = M.attrs.get(n)[i]; p[n] = isFinite(v) ? v : null; } return p; };
  if (A === 'plan') {
    for (const L of S.layers) for (let k = 0; k < L.segs.length; k += 4) feats.push({ type: 'Feature', properties: { layer: L.name, role: L.role }, geometry: { type: 'LineString', coordinates: [[L.segs[k], L.segs[k + 1]], [L.segs[k + 2], L.segs[k + 3]]] } });
  } else if (A === 'vga') {
    const G = M.grid, h = G.s / 2;
    for (let f = 0; f < M.n; f++) { const x = M.px[f], y = M.py[f]; feats.push({ type: 'Feature', properties: props(f), geometry: { type: 'Polygon', coordinates: [[[x - h, y - h], [x + h, y - h], [x + h, y + h], [x - h, y + h], [x - h, y - h]]] } }); }
  } else if (M) {
    const L = A === 'axial' ? M.lines : M.segs;
    for (let i = 0; i < L.length / 4; i++) feats.push({ type: 'Feature', properties: props(i), geometry: { type: 'LineString', coordinates: [[L[4 * i], L[4 * i + 1]], [L[4 * i + 2], L[4 * i + 3]]] } });
  }
  download(baseName() + '.geojson', JSON.stringify({ type: 'FeatureCollection', name: baseName(), features: feats }), 'application/geo+json');
  });
  if (ok) toast(`GeoJSON diunduh: ${baseName()}.geojson (${fmtInt(feats.length)} fitur).`, 'ok');
}
function exportDXF() {
  if (!S.layers.length) { toast('Belum ada garis.'); return; }
  const list = S.layers.map(L => ({ name: L.name.replace(/[<>\/\\":;?*|=`]/g, '_'), segs: L.segs, color: L.role === 'axial' ? 1 : L.role === 'ignore' ? 8 : 7 }));
  // garis peta segmen apa adanya (termasuk hasil penggabungan potongan), agar bisa diperiksa ulang di depthmapX
  if (S.seg) list.push({ name: 'PETA_SEGMEN', segs: S.seg.segs, color: 3 });
  download(baseName().replace(/_\w+$/, '') + '_garis.dxf', Geo.writeDXF(list), 'application/dxf');
  toast(S.seg ? tr(`DXF diunduh (${S.layers.length} layer + layer PETA_SEGMEN berisi ${fmtInt(S.seg.N)} segmen).`) : `DXF diunduh (${S.layers.length} layer).`, 'ok');
}

/* =====================================================================
 * PROYEK
 * ===================================================================== */
function packAttrs(M) { const o = {}; const names = M === S.vga && typeof JG_ATTRS !== 'undefined' ? M.attrNames.filter(n => !JG_ATTRS.includes(n)) : M.attrNames; for (const n of names) o[n] = Array.from(M.attrs.get(n), v => isFinite(v) ? +v.toPrecision(9) : null); return { names, values: o }; }
function unpackAttrs(M, a) { M.attrs = new Map(); M.attrNames = []; if (!a) return; for (const n of a.names) setAttr(M, n, Float64Array.from(a.values[n], v => v === null ? NaN : v)); }
/** Objek proyek lengkap (dipakai Simpan proyek dan simpan otomatis app25). */
function projectObject() {
  const P = { app: PROJECT_ID, version: APP_VERSION, saved: new Date().toISOString(), fileName: S.fileName, units: S.units, view: S.view, disp: S.disp, active: S.active, bgDark: S.bgDark,
    layers: S.layers.map(L => ({ name: L.name, role: L.role, visible: L.visible, color: L.color, osm: !!L.osm, level: L.level || 0, cls: L.cls || undefined, added: L.added || undefined, addedSrc: L.addedSrc || undefined, addedTime: L.addedTime || undefined, splitPts: L.splitPts && L.splitPts.length ? L.splitPts : undefined, segs: L.segs.map(v => +v.toPrecision(12)) })),
    geoRef: S.geoRef, osmW: S.osmW && S.osmW.size ? [...S.osmW] : undefined, loc: S.locManual || undefined, basemap: S.basemap, models: S.models, compare: S.compare, runs: S.runs || [],
    osmX: S.osmX || undefined, p3: S.p3 || undefined };   // Presentasi 3D (app32)
  if (S.isoPath) P.isoPath = { pts: S.isoPath.pts.map(p => [+p[0].toPrecision(12), +p[1].toPrecision(12)]), speed: S.isoPath.speed };
  if (S.vga) {
    const V = S.vga, cells = [];
    for (let c = 0; c < V.filled.length; c++) if (V.filled[c]) cells.push(c);
    P.vga = { s: V.grid.s, seeds: V.seeds, cells, attrs: V.cellGrid ? packAttrs(V) : null };
    // J-graph disimpan sebagai pengaturan (dihitung ulang saat dibuka): lebar pintu, titik ruang 1, gabungan manual
    if (typeof jgValid === 'function' && jgValid()) P.jgraph = { doorW: JG.doorW, root: JG.rootPt, merges: JG.merges, splits: JG.splits, names: JG.names, convex: JG.convex || undefined };
  }
  if (S.vgaMerges && S.vgaMerges.length) P.vgaMerges = S.vgaMerges;   // gabung titik antarlantai (app35)
  if (typeof BD !== 'undefined' && BD.list.length) P.variants = BD.list;   // varian lembar perbandingan (app33)
  if (S.links.length) P.links = S.links;
  if (S.axial) P.axial = { lines: Array.from(S.axial.lines), tol: S.axial.tol, attrs: packAttrs(S.axial), intel: S.axial.intel, sig: S.axial.sig, stale: !!S.axial.stale };
  if (S.seg) P.seg = { segs: Array.from(S.seg.segs), parent: Array.from(S.seg.parent), tol: S.seg.tol, src: S.seg.src, stub: S.seg.stub, split: S.seg.split, merge: S.seg.merge != null ? S.seg.merge : null, mergeInfo: S.seg.mergeInfo || null, attrs: packAttrs(S.seg), sig: S.seg.sig, stale: !!S.seg.stale };
  return P;
}
async function saveProject() {
  if (!S.layers.length) { toast('Belum ada yang bisa disimpan. Buka denah atau contoh terlebih dahulu.'); return; }
  let fname = baseName().replace(/_\w+$/, '') + '.srproj.json';
  const ok = await withBusy('Menyimpan proyek', async () => {
  const P = projectObject();
  const txt = JSON.stringify(P);
  download(fname, txt, 'application/json');
  });
  if (ok) toast(`Proyek disimpan sebagai ${fname}. Buka lagi lewat "Buka file".`, 'ok', 6000);
}
async function loadProject(P) {
  if (!P || P.app !== PROJECT_ID) { toast('Bukan file proyek ' + APP_NAME + '.', 'err'); return; }
  const ok = await withBusy('Memuat proyek', async () => {
  resetAll();
  for (const L of P.layers || []) { const nl = addLayer(L.name, L.segs, L.role, L.color); nl.visible = L.visible !== false; if (L.osm) nl.osm = true; if (L.level) nl.level = L.level; if (L.cls && Geo.roadClass(L.cls)) nl.cls = L.cls;
    if (L.added && typeof PATH_KINDS !== 'undefined' && PATH_KINDS[L.added]) { nl.added = L.added; nl.addedSrc = Array.isArray(L.addedSrc) ? L.addedSrc.map(String) : []; nl.addedTime = String(L.addedTime || '');
      nl.splitPts = Array.isArray(L.splitPts) ? L.splitPts.filter(p => Array.isArray(p) && p.length === 2 && p.every(v => isFinite(+v))).map(p => [+p[0], +p[1]]) : []; } }
  if (P.geoRef && Array.isArray(P.geoRef.origin) && P.geoRef.origin.length === 2 && P.geoRef.origin.every(isFinite)) S.geoRef = { origin: P.geoRef.origin.map(Number), source: String(P.geoRef.source || '') };
  if (P.loc && isFinite(+P.loc.lat) && isFinite(+P.loc.lon) && Math.abs(+P.loc.lat) <= 90 && Math.abs(+P.loc.lon) <= 180) S.locManual = { lat: +P.loc.lat, lon: +P.loc.lon };   // koordinat lokasi manual (app23)
  if (P.basemap) { S.basemap.on = !!P.basemap.on && !!S.geoRef; const op = +P.basemap.opacity; S.basemap.opacity = op >= 0.05 && op <= 1 ? op : 0.6; $('#basemapOp').value = S.basemap.opacity;
    S.basemap.src = typeof BASEMAPS !== 'undefined' && BASEMAPS[P.basemap.src] ? P.basemap.src : 'osm'; }
  if (typeof pathSyncUI === 'function') pathSyncUI();
  syncBasemapUI();
  S.runs = Array.isArray(P.runs) ? P.runs.filter(r => r && typeof r.type === 'string').slice(-200) : [];
  if (P.isoPath && Array.isArray(P.isoPath.pts) && P.isoPath.pts.length >= 2 && P.isoPath.pts.every(p => Array.isArray(p) && p.length === 2 && p.every(v => isFinite(+v)))) {
    S.isoPath = { pts: P.isoPath.pts.map(p => [+p[0], +p[1]]), speed: +P.isoPath.speed > 0 ? +P.isoPath.speed : 1.4 };
    const sp = $('#iaSpeed'); if (sp && [...sp.options].some(o => +o.value === S.isoPath.speed)) sp.value = String(S.isoPath.speed);
  }
  if (Array.isArray(P.models)) S.models = P.models.filter(m => m && m.y && Array.isArray(m.xs) && Array.isArray(m.beta) && m.beta.length === m.xs.length + 1 && TRANSFORMS[m.y.tr] && m.xs.every(x => TRANSFORMS[x.tr]));
  if (P.compare && typeof P.compare.attr2 === 'string') { S.compare.on = !!P.compare.on; S.compare.attr2 = P.compare.attr2; }
  S.fileName = P.fileName || ''; S.units = P.units || ''; S.bgDark = P.bgDark !== false;
  if (P.disp) for (const k of Object.keys(S.disp)) Object.assign(S.disp[k], P.disp[k] || {});
  if (P.vga) {
    setNum('gridSize', P.vga.s); gridUserSet = true;
    const V = makeVGA(P.vga.s, []);
    if (V) {
      for (const c of P.vga.cells) V.filled[c] = 1;
      V.seeds = P.vga.seeds || [];
      if (P.vga.attrs) { vgaIndex(); unpackAttrs(V, P.vga.attrs); }
    }
  }
  S.osmW = new Map(Array.isArray(P.osmW) ? P.osmW.filter(e => Array.isArray(e) && typeof e[0] === 'string' && +e[1] > 0).map(e => [e[0], +e[1]]) : []);
  S.osmX = p3CtxFromProject(P.osmX); S.p3 = p3FromProject(P.p3);
  S.vgaMerges = Array.isArray(P.vgaMerges) ? P.vgaMerges.filter(q => q && [q.x1, q.y1, q.x2, q.y2].every(v => isFinite(+v))).map(q => ({ x1: +q.x1, y1: +q.y1, x2: +q.x2, y2: +q.y2 })) : [];
  S.links = Array.isArray(P.links) ? P.links.filter(l => l && (l.type === 'unlink' || l.type === 'link') && typeof l.a === 'string' && typeof l.b === 'string').map(l => ({ type: l.type, a: l.a, b: l.b, x: +l.x || 0, y: +l.y || 0 })) : [];
  if (P.axial) {
    const lines = Float64Array.from(P.axial.lines), G = Geo.axialGraph(lines, P.axial.tol || 0, resolveLinks(lines));
    S.axial = { lines, st: G.st, adj: G.adj, N: lines.length / 4, tol: P.axial.tol || 0, stale: !!P.axial.stale, intel: P.axial.intel, sig: P.axial.sig || null };
    unpackAttrs(S.axial, P.axial.attrs);
  }
  if (P.seg) {
    const segs = Float64Array.from(P.seg.segs), bb = Geo.bboxOf([segs]);
    const jt = Math.max(P.seg.tol || 0, 1e-7 * (bb ? Math.hypot(bb.x1 - bb.x0, bb.y1 - bb.y0) : 1));
    const lnSeg = segsByRole('axial'), unl = P.seg.src === 'axial' || P.seg.src === 'centre' ? resolveLinks(lnSeg).unlinks : null;
    S.seg = Object.assign(Geo.segmentGraph(segs, Int32Array.from(P.seg.parent), jt, unl && unl.size ? unl : null), { stale: !!P.seg.stale, src: P.seg.src, tol: P.seg.tol, stub: P.seg.stub || 0, split: P.seg.split !== false, merge: P.seg.merge != null ? P.seg.merge : null, mergeInfo: P.seg.mergeInfo || null, sig: P.seg.sig || null });
    unpackAttrs(S.seg, P.seg.attrs);
  }
  for (const m of ['vga', 'axial', 'seg']) setScatterDefaults(m);
  S.active = P.active && (P.active === 'plan' || (P.active === 'vga' && S.vga) || (P.active === 'axial' && S.axial) || (P.active === 'seg' && S.seg)) ? P.active : 'plan';
  if (S.isoPath && typeof iaPrepare === 'function') iaPrepare();
  if (P.jgraph && typeof jgRun === 'function' && S.vga) {
    const pt = (p) => Array.isArray(p) && p.length === 2 && p.every(v => isFinite(+v)) ? [+p[0], +p[1]] : null;
    JG.doorW = +P.jgraph.doorW > 0 ? +P.jgraph.doorW : 1.2; setNum('jgDoor', JG.doorW);
    JG.rootPt = pt(P.jgraph.root); JG.merges = Array.isArray(P.jgraph.merges) ? P.jgraph.merges.map(m => Array.isArray(m) ? [pt(m[0]), pt(m[1])] : null).filter(m => m && m[0] && m[1]) : [];
    JG.splits = Array.isArray(P.jgraph.splits) ? P.jgraph.splits.map(m => Array.isArray(m) ? [pt(m[0]), pt(m[1])] : null).filter(m => m && m[0] && m[1]) : [];
    JG.names = Array.isArray(P.jgraph.names) ? P.jgraph.names.map(m => Array.isArray(m) && pt(m[0]) && typeof m[1] === 'string' ? [pt(m[0]), m[1].slice(0, 24)] : null).filter(Boolean) : [];
    JG.convex = !!P.jgraph.convex; if ($('#jgConvex')) $('#jgConvex').checked = JG.convex;
    JG.V = S.vga;   // koreksi di atas milik grid ini
    const keepAttr = S.disp.vga.attr; jgRun(true); if (keepAttr && S.vga.attrs.has(keepAttr)) S.disp.vga.attr = keepAttr;
  }
  if (typeof bdLoad === 'function') bdLoad(P.variants);
  if (P.view) S.view = P.view; else zoomFit();
  if (S.vga) setNum('gridSize', S.vga.grid.s);
  });
  if (ok) toast('Proyek dimuat' + (S.fileName ? ': ' + S.fileName : '') + '.', 'ok');
}

/* =====================================================================
 * CONTOH
 * ===================================================================== */
function sampleGallery() {
  const w = [];
  const L = (...a) => w.push(...a);
  // dinding luar (pintu masuk 3 m di bawah tengah)
  L(0, 0, 18.5, 0, 21.5, 0, 40, 0, 40, 0, 40, 24, 40, 24, 0, 24, 0, 24, 0, 0);
  // galeri kiri-bawah & kanan-bawah
  L(14, 0, 14, 4, 14, 5.5, 14, 10, 26, 0, 26, 4, 26, 5.5, 26, 10);
  L(0, 10, 6, 10, 7.5, 10, 14, 10, 26, 10, 32.5, 10, 34, 10, 40, 10);
  // koridor & galeri atas
  L(0, 14, 3, 14, 4.5, 14, 14, 14, 26, 14, 35.5, 14, 37, 14, 40, 14);
  L(14, 14, 14, 19, 14, 20.5, 14, 24, 26, 14, 26, 17, 26, 18.5, 26, 24);
  L(0, 19, 9, 19);
  // dinding bebas & kolom di atrium
  L(30, 3, 30, 7, 36, 3, 36, 7, 4, 3, 10, 3);
  for (const [cx, cy] of [[18, 5], [22, 5], [18, 19], [22, 19]]) L(cx - .3, cy - .3, cx + .3, cy - .3, cx + .3, cy - .3, cx + .3, cy + .3, cx + .3, cy + .3, cx - .3, cy + .3, cx - .3, cy + .3, cx - .3, cy - .3);
  // perabot (diabaikan)
  const f = [];
  for (const [x, y] of [[3, 6], [9, 6], [31, 20], [35, 20]]) f.push(x, y, x + 2, y, x + 2, y, x + 2, y + 1, x + 2, y + 1, x, y + 1, x, y + 1, x, y);
  // pelataran depan tertutup (batas tapak) agar isian tidak bocor lewat pintu masuk
  const t = [12, 0, 12, -7, 12, -7, 28, -7, 28, -7, 28, 0];
  return { layers: new Map([['DINDING', { name: 'DINDING', segs: w }], ['BATAS_TAPAK', { name: 'BATAS_TAPAK', segs: t }], ['PERABOT', { name: 'PERABOT', segs: f }]]), units: 6 };
}
function sampleTown() {
  const a = [
    [0, 100, 300, 112], [20, 180, 280, 200], [40, 30, 60, 260], [130, 10, 140, 280], [220, 20, 205, 270], [10, 20, 135, 125], [140, 140, 290, 260],
    [35, 60, 135, 54], [126, 61, 224, 73], [55, 140, 137, 150], [136, 240, 210, 234], [205, 150, 295, 145], [95, 104, 100, 192], [170, 105, 175, 196],
    [0, 230, 62, 225], [55, 240, 138, 262], [249, 115, 258, 36], [254, 44, 300, 50], [100, 185, 93, 258], [176, 185, 181, 225], [15, 62, 48, 74], [200, 212, 285, 232],
    [98, 62, 90, 0], [261, 140, 270, 205], [128, 119, 176, 125]
  ];
  return { layers: new Map([['AXIAL', { name: 'AXIAL', segs: a.flat() }]]), units: 6 };
}
/* denah kantor kecil (18 × 12 m) + 6 garis axial untuk belajar J-graph. A memotong B dan C; B–D, D–E, E–F. */
function sampleOffice() {
  const w = [], R = (x1, y1, x2, y2) => w.push(x1, y1, x2, y1, x2, y1, x2, y2, x2, y2, x1, y2, x1, y2, x1, y1);
  R(0, 0, 18, 12); R(0.3, 0.3, 17.7, 11.7);          // dinding luar
  R(0.3, 5.2, 4, 5.5); R(5.5, 5.2, 17.7, 5.5);       // dinding tengah dengan bukaan 1,5 m
  R(12.2, 7.6, 12.5, 11.7);                          // sekat ruang rapat
  R(5.5, 2.2, 5.8, 5.2); R(11.2, 0.3, 11.5, 3.4);    // sekat ruang kerja bawah
  const a = [0.8, 11, 17.2, 5.9,   10.4, 11.3, 1, 0.9,   12.7, 5.9, 17.2, 11.2,   0.8, 2.6, 10.8, 0.8,   8, 0.7, 12.6, 5,   10.6, 4.9, 17.2, 0.9];
  return { layers: new Map([['DINDING', { name: 'DINDING', segs: w, role: 'wall' }], ['AXIAL', { name: 'AXIAL', segs: a, role: 'axial' }]]) };
}
async function loadSample(kind) {
  if (S.busy) { toast('Masih ada proses berjalan.', 'warn'); return; }
  const res = kind === 'gallery' ? sampleGallery() : kind === 'office' ? sampleOffice() : sampleTown();
  if (S.layers.length) {
    const v = await ask('Buka contoh', 'Denah dan hasil analisis yang sekarang akan diganti dengan contoh. Simpan proyek dulu bila masih diperlukan.', [{ label: 'Batal', value: null }, { label: 'Ganti dengan contoh', value: 'ok', kind: 'primary' }]);
    if (!v) { toast('Contoh tidak dibuka.'); return; }
  }
  resetAll();
  for (const l of res.layers.values()) addLayer(l.name, l.segs, l.role);
  S.units = 'meter'; S.fileName = kind === 'gallery' ? 'Contoh – denah galeri' : kind === 'office' ? 'Contoh – denah kantor' : 'Contoh – jaringan jalan';
  if (kind !== 'town') { setNum('gridSize', kind === 'office' ? 0.25 : 0.5); gridUserSet = true; }
  zoomFit(); refreshAll();
  if (kind === 'gallery') {
    openStep('stepVGA');
    toast('Contoh dimuat. Langkah berikut: klik "Isi ruang", klik di dalam bangunan, lalu "Jalankan VGA".', 'ok', 7000);
  } else if (kind === 'office') {
    openStep('stepAxial');
    toast('Contoh dimuat: denah kantor dengan 6 garis axial. Buka menu Analisis → Dari denah ke J-graph.', 'ok', 7000);
  } else {
    openStep('stepAxial'); openStep('stepSeg');
    $('#segRadii').value = 'n,150,300';
    toast('Contoh dimuat. Klik "Jalankan analisis axial" atau "Jalankan analisis segmen".', 'ok', 6000);
  }
}

/* =====================================================================
 * PANDUAN
 * ===================================================================== */
const HELP = {
  mulai: `<h3>Alur kerja singkat</h3>
  <ol>
    <li><b>Mulai di sini</b>: di layar sambutan (atau <em>Bantuan → Mulai di sini</em>) pilih analisis yang ingin dilakukan — VGA, isovist, axial, segmen, atau UPM. Aplikasi menjelaskan gambar yang dibutuhkan, lalu kartu <em>Tujuan Anda</em> di panel kiri menandai setiap langkah (✔ = selesai, ▶ = sekarang).</li>
    <li><b>Siapkan denah</b> di CAD: simpan sebagai <b>DXF</b> (ASCII). Pisahkan layer dinding, garis axial, dan perabot. Lihat tab <em>Menyiapkan DXF</em>.</li>
    <li><b>Buka file</b> (atau seret ke panel kiri). Periksa ukuran & satuan; bila denah dalam milimeter, gunakan <em>Skala koordinat → mm → meter</em>.</li>
    <li>Tidak punya DXF? Klik <b>🗺 Sisipkan peta dari OpenStreetMap</b> (atau <em>File → Sisipkan peta dari OpenStreetMap</em>): cari tempat (atau klik peta) sebagai titik pusat, atur lebar area (kotak 50–2.000 m), lalu jalan, bangunan, dan sungai diunduh sebagai layer dalam meter, lengkap dengan peta latar. Butuh koneksi internet.</li>
    <li><b>Atur peran layer</b>: <em>Dinding</em> (menghalangi pandangan), <em>Axial / As jalan</em> (untuk analisis axial & segmen), <em>Abaikan</em>.</li>
    <li><b>VGA</b>: tentukan ukuran sel (umumnya 0,5–1 m untuk bangunan), klik <em>Isi ruang</em>, klik di dalam ruang-ruang yang ingin dianalisis, lalu <em>Jalankan VGA</em>.</li>
    <li><b>Axial / Segmen</b>: klik tombol jalankan. Peta hasil muncul di tab <em>Axial</em> atau <em>Segmen</em>.</li>
    <li>Pilih <b>atribut</b> di panel kanan, atur warna/kelas, lalu <b>Ekspor</b> PNG (dengan legenda & skala) atau CSV untuk diolah di Excel/SPSS.</li>
    <li><b>Simpan proyek</b> untuk melanjutkan nanti (file <code>.srproj.json</code>).</li>
  </ol>
  <h3>Belajar sambil mengerjakan</h3>
  <ul>
    <li><b style="color:#ff7a00">Sorotan oranye</b> berdenyut = ikon tahap dan tombol yang perlu diklik berikutnya. Tahap yang selesai berubah menjadi <b style="color:#22a559">✔ hijau</b>. Matikan/nyalakan lewat <em>Bantuan → Sorot langkah berikutnya</em>.</li>
    <li>Tombol <span class="ib" style="display:inline-flex">i</span> di setiap bagian berisi penjelasan konsep (mis. arti radius <b>n</b>, <b>R3</b>, <b>R800 metric</b>). Tombol (i) di sebelah <em>Atribut</em> menjelaskan atribut yang sedang tampil.</li>
    <li>Arahkan kursor ke tombol/isian untuk melihat <b>tooltip SOP</b>.</li>
    <li><em>Bantuan → Pemandu</em> menyorot setiap langkah tutorial UCL satu per satu.</li>
  </ul>
  <h3>Baris menu</h3>
  <p>Semua fitur juga tersedia di baris menu atas: <b>File</b> (buka, contoh, simpan, ekspor, skala), <b>Edit</b> (batalkan, pilih, hapus, gambar, peran layer), <b>Tampilan</b> (zoom, panel, warna, layer), <b>Peta</b> (Denah/VGA/Axial/Segmen dan atribut), <b>Atribut</b> (tambah/ubah/hapus kolom, rumus, pilih dengan kueri), <b>Alat</b>, <b>Analisis</b> (VGA, isovist, axial, segmen, agen), <b>Laporan</b> (laporan A4 dan kesimpulan), dan <b>Bantuan</b>. Tombol <b>ID | EN</b> di kanan atas mengganti bahasa antarmuka. Menu bisa dibuka dengan <kbd>F10</kbd> lalu dijelajahi dengan tombol panah. Item yang redup belum bisa dipakai; bila diklik, aplikasi menjelaskan langkah yang perlu dilakukan lebih dulu.</p>
  <h3>Tips</h3>
  <ul>
    <li>Navigasi: roda mouse = zoom, seret = geser, tombol <em>Paskan</em> (Z) untuk melihat seluruh denah.</li>
    <li>Semua perhitungan berjalan di komputer Anda memakai beberapa inti CPU sekaligus. Tidak ada data yang diunggah.</li>
    <li>Bila isian VGA "bocor" ke luar bangunan, ada celah di dinding luar. Perbaiki dengan alat <em>Gambar dinding</em> lalu isi ulang.</li>
    <li>Hasil telah diuji langsung terhadap depthmapXcli resmi: VGA, axial, dan segmen (termasuk Choice) memberikan angka yang sama; isovist sama untuk ±98% sel (beda hanya pada sel yang tepat segaris dengan ujung dinding).</li>
  </ul>`,
  vga: `<h3>Visibility Graph Analysis (VGA)</h3>
  <p>Ruang dipecah menjadi grid sel. Dua sel saling terhubung bila garis lurus antara pusat keduanya tidak memotong dinding. Graf visibilitas ini kemudian dianalisis seperti graf space syntax.</p>
  <ol>
    <li><b>Ukuran sel</b>: makin kecil makin teliti tetapi jumlah sel naik kuadratik. Untuk rumah/gedung: 0,3–0,6 m; untuk ruang kota: 1–3 m.</li>
    <li><b>Isi ruang</b>: klik di dalam ruang. Isian menyebar ke semua sel yang terjangkau tanpa menembus dinding. Sel yang dilewati dinding (merah samar) tidak diisi.</li>
    <li><b>Jalankan VGA</b>: aplikasi membangun graf visibilitas lalu menghitung ukuran yang dicentang.</li>
    <li><b>Step depth</b>: pilih satu/lebih sel (klik atau Shift+seret) lalu klik <em>Visual step depth</em> atau <em>Metric step depth</em>.</li>
    <li><b>Agen</b>: simulasi pergerakan (gate count) memakai graf visibilitas yang sama.</li>
  </ol>
  <p>Radius VGA dalam satuan langkah visual; <code>n</code> berarti seluruh graf (global). Radius 3 memberi integrasi lokal.</p>
  <h3>Ukuran sel &amp; lama perhitungan</h3>
  <p>Beban VGA naik sangat cepat: sel 2× lebih kecil berarti 4× lebih banyak sel, memori 16× dan waktu hingga 64× lebih besar. Contoh: denah galeri 40 × 31 m dengan sel 0,1 m berisi ± 105.000 sel (± 1,4 GB, berjam-jam), sedangkan sel 0,3 m hanya ± 11.000 sel (belasan detik).</p>
  <p>Sebelum mulai, aplikasi memperkirakan memori dan waktu. Bila terlalu berat, muncul pilihan untuk memakai ukuran sel yang disarankan. Selama perhitungan, pop-up menampilkan tahap, persentase, dan perkiraan sisa waktu; tombol <em>Batal</em> bisa dipakai kapan saja. Angka desimal boleh ditulis dengan koma (0,5) atau titik (0.5).</p>`,
  axial: `<h3>Analisis axial</h3>
  <p>Setiap garis axial adalah simpul graf; dua garis terhubung bila saling berpotongan atau bersentuhan. Gambar garis axial sebagai garis lurus terpanjang dan tersedikit yang menembus seluruh ruang terbuka (biasanya di CAD, layer tersendiri).</p>
  <ul>
    <li><b>Toleransi sambungan</b>: jarak maksimum agar dua garis yang hampir bersentuhan dianggap terhubung. Biarkan 0 bila garis sudah digambar saling memotong.</li>
    <li><b>Radius</b>: <code>n</code> = global, <code>3</code> = lokal (paling umum). Bisa beberapa sekaligus, mis. <code>n,3,5</code>.</li>
    <li><b>Intelligibility</b> = R² antara Connectivity dan Integration [HH] global; tampil di statistik dan scatter plot.</li>
    <li>Peringatan "terpecah menjadi beberapa kelompok" berarti ada garis yang tidak tersambung ke jaringan.</li>
    <li><b>Link / Unlink</b> (seperti alat <em>Join</em> depthmapX): klik dua garis. Bila berpotongan → <em>unlink</em> (jalan layang, terowongan; lingkaran merah). Bila tidak → <em>link</em> (tangga/lift antar lantai; garis hijau). Klik pasangan yang sama lagi untuk membatalkan.</li>
    <li><b>Samakan dengan depthmapX 0.8.0</b>: rilis Windows 0.8.0 mengisi <em>Integration [P-value]</em> dengan nilai [HH] dan memakai kedalaman maksimum berbeda untuk <em>RA [Penn]</em>. Bawaan aplikasi mengikuti kode sumber terbaru; centang opsi ini bila ingin angka persis sama dengan program desktop 0.8.0.</li>
  </ul>`,
  segmen: `<h3>Analisis segmen</h3>
  <p>Garis axial dipotong di setiap persimpangan menjadi segmen. Jarak antar-segmen diukur dari <b>besar sudut belokan</b> (90° = 1, 180° = 2). Empat jenis analisis sama dengan dialog <em>Segment Analysis</em> depthmapX:</p>
  <ul>
    <li><b>Tulip (cepat)</b> — sudut dibulatkan ke sejumlah bin (4–1024; 1024 ≈ sudut penuh). Kolom: <code>T1024 Choice</code>, <code>Integration</code>, <code>Node Count</code>, <code>Total Depth</code>, plus NAIN &amp; NACH. Radius bisa <em>metrik</em>, <em>langkah segmen</em>, atau <em>sudut</em>. Opsi <em>ukuran berbobot</em> menambah kolom <code>[Segment Length Wgt]</code> (atau kolom lain sebagai bobot).</li>
    <li><b>Sudut penuh (lambat)</b> — sudut tanpa pembulatan: <code>Angular Mean Depth</code>, <code>Angular Node Count</code>, <code>Angular Total Depth</code>. Radius dalam satuan sudut (mis. <code>n,1,2</code>).</li>
    <li><b>Topologis</b> — kedalaman = jumlah pergantian garis axial; <b>Metrik</b> — kedalaman = jarak jalan. Keduanya juga menghitung Choice dan versi berbobot panjang segmen [SLW].</li>
  </ul>
  <ul>
    <li><b>Sumber</b>: <em>Garis axial</em> (dipotong di perpotongan) atau <em>As jalan</em> (garis tengah jalan dari GIS/OSM — sambungan di ujung garis).</li>
    <li><b>Hapus stub</b>: bawaan depthmapX tidak dicentang; tutorial UCL mencentangnya dengan 40%.</li>
    <li><b>Unlink</b> yang dibuat di langkah Axial ikut berlaku: garis tidak dipotong dan tidak disambung di titik itu.</li>
    <li>Peta segmen dipakai ulang selama garis &amp; pengaturan pemotongan sama, sehingga kolom dari analisis sebelumnya dan kolom buatan Anda tetap ada (seperti depthmapX).</li>
    <li><b>NAIN</b> dan <b>NACH</b> (Hillier, Yang &amp; Turner 2012) dibuat otomatis; bisa juga dihitung sendiri lewat <em>Atribut → Tambah kolom</em>.</li>
  </ul>`,
  tutorial: `<h3>Tutorial UCL "Urban spatial analysis" di SintaksRuang</h3>
  <table><tr><th>Langkah depthmapX</th><th>Di SintaksRuang</th></tr>
    <tr><td>1–2. Buka depthmapX, File → New</td><td>Buka aplikasi (atau <em>File → Proyek baru</em>).</td></tr>
    <tr><td>3. Map → Import → file DXF</td><td><em>File → Buka file…</em> (atau seret file DXF ke panel kiri).</td></tr>
    <tr><td>4. Map → Convert Drawing Map → Axial Map</td><td>Di panel <b>1 Denah &amp; layer</b>, ubah peran layer garis menjadi <em>Axial / As jalan</em>.</td></tr>
    <tr><td>5. Unlink: alat unlink, pilih garis 1 lalu garis 2</td><td>Panel <b>3 Axial</b> → <em>✂ Pilih 2 garis</em> (atau <em>Alat → Link / Unlink</em>), klik dua garis yang berpotongan. Muncul lingkaran merah.</td></tr>
    <tr><td>6. Map → Convert Active Map → Segment Map, centang <em>Remove axial stubs less than 40%</em></td><td>Panel <b>4 Segmen</b>: Sumber <em>Garis axial</em>, centang <em>Hapus stub &lt; 40%</em>.</td></tr>
    <tr><td>8. Tools → Segment → Run Angular Segment Analysis</td><td>Panel <b>4 Segmen</b>, tombol <em>Jalankan analisis segmen</em>.</td></tr>
    <tr><td>9. Tulip Analysis, Include choice</td><td>Jenis analisis <em>Tulip</em>, bins 1024, centang <em>Hitung Choice</em>.</td></tr>
    <tr><td>10. Radius Type: Metric; radius <code>400,800,1200,2000,5000,10000,n</code></td><td>Jenis radius <em>Metrik</em>, ketik radius yang sama.</td></tr>
    <tr><td>11. Attributes → Add Column (NAChRN)</td><td><em>Atribut → Tambah kolom…</em> (atau tombol <em>＋ Kolom</em> di panel kanan), beri nama.</td></tr>
    <tr><td>12. Attributes → Edit Column, rumus normalised choice</td><td>Isi rumus <code>log(value("T1024 Choice")+1)/log(value("T1024 Total Depth")+3)</code>. Kolom <b>NACH</b> juga sudah dibuat otomatis.</td></tr>
    <tr><td>13. Peta segmen hasil</td><td>Tab <b>Segmen</b>; pilih atribut di panel kanan; ekspor PNG/CSV.</td></tr>
  </table>
  <h3>Tutorial UCL "Building spatial analysis" (VGA)</h3>
  <table><tr><th>Langkah depthmapX</th><th>Di SintaksRuang</th></tr>
    <tr><td>3. Map → Import DXF</td><td><em>File → Buka file…</em>; peran layer dinding = <em>Dinding</em>, perabot = <em>Abaikan</em>.</td></tr>
    <tr><td>3. Tools → Visibility → Set Grid</td><td>Panel <b>2 VGA</b>: isi ukuran sel (mis. 0,5 m) → <em>Terapkan</em>. Coba beberapa ukuran.</td></tr>
    <tr><td>4. Fill: alat isi, klik di ruang</td><td>Alat <em>Isi ruang</em> (F), klik di setiap ruang yang dianalisis.</td></tr>
    <tr><td>5. Tools → Visibility → Make Visibility Graph</td><td>Otomatis saat analisis dijalankan.</td></tr>
    <tr><td>6–7. Run Visibility Graph Analysis, centang global measures (radius n)</td><td>Centang <em>Global</em> (radius n), opsional <em>Lokal</em> &amp; isovist, lalu <em>Jalankan VGA</em>.</td></tr>
    <tr><td>8. Peta VGA berwarna integrasi</td><td>Atribut <em>Visual Integration [HH]</em> tampil otomatis.</td></tr>
  </table>
  <p class="muted">Semua angka telah dicocokkan dengan depthmapXcli resmi. Rincian ada di file <code>docs/KESESUAIAN_DEPTHMAPX.md</code> di repo.</p>`,
  upm: `<h3>Model kinerja urban (Urban Performance Model)</h3>
  <p>Model regresi berganda yang dipakai Space Syntax untuk menjelaskan, memodelkan, mengestimasi, dan memvisualkan kinerja kota (mis. pergerakan pejalan kaki). Faktor yang umum berpengaruh:</p>
  <table><tr><th>Kelompok</th><th>Variabel</th><th>Di SintaksRuang</th></tr>
    <tr><td>Kinerja kota (Y)</td><td>Pergerakan pejalan kaki/kendaraan, variabel sosial-ekonomi</td><td>Gate + tabel data / impor CSV</td></tr>
    <tr><td>Aksesibilitas tata ruang</td><td>Angular choice &amp; integration</td><td>Segmen tulip multi-radius, NACH/NAIN</td></tr>
    <tr><td>Aksesibilitas transportasi</td><td>Jarak jalan ke simpul transportasi</td><td>Metric Step Depth dari stasiun/halte (OSM/impor titik/manual)</td></tr>
    <tr><td>Daya tarik guna lahan</td><td>Luas lantai guna lahan aktif/non-aktif, dummy guna lahan aktif</td><td>Kolom data (tabel/impor CSV), Metric Step Depth dari penarik</td></tr>
    <tr><td>Desain kota</td><td>Kualitas muka bangunan (dummy), lebar trotoar</td><td>Kolom data, "Isi nilai untuk terpilih"</td></tr>
  </table>
  <h3>10 tahap (panel kiri "6 Model kinerja urban")</h3>
  <ol>
    <li><b>Buat peta segmen</b> — peta axial (atau OSM) → segmen, stub 40%, unlink jalan layang.</li>
    <li><b>Ukuran tata ruang</b> — Tulip 1024 + choice, radius metrik 400,800,1200,2000,5000,10000,n; NACH otomatis.</li>
    <li><b>Ukuran transportasi/guna lahan</b> — pilih segmen pintu stasiun → <em>Jarak jalan dari pilihan</em>, nama mis. <code>PT_metric_step_depth</code>; ulangi untuk penarik lain.</li>
    <li><b>Pengumpulan data</b> — area studi ±2000 m; gate di jalan 1200–2000 m dari tapak; 07.00–20.00; 5/10 menit per jam; dua arah terpisah. Alat <em>Pasang gate</em> + <em>Cetak lembar pengamatan</em>.</li>
    <li><b>Entri data</b> — kolom <code>Proyek_Kategori_Waktu_5min</code>, lalu <code>…_hourly</code> = hitungan × 60/durasi (5 menit × 12; 10 menit × 6). Dummy <code>Frontages</code> 0/1.</li>
    <li><b>Tabel</b> — pilih gate dengan pergerakan &gt; 0; ekspor CSV bila perlu.</li>
    <li><b>Visualisasi data</b> — Natural breaks 8 kelas, biru → merah, tebal 3, label nilai; NACH dengan gaya sama; berdampingan.</li>
    <li><b>Konstruksi model</b> — <em>Fit Y by X</em> lalu <em>Fit Model</em>; Y = ln(pedmov + 2).</li>
    <li><b>Estimasi</b> — simpan kolom prediksi &amp; model; untuk desain usulan hitung ulang X dengan nama kolom sama, lalu <em>Terapkan model</em>.</li>
    <li><b>Visualisasi model</b> — observasi vs prediksi berdampingan; ekspor PNG.</li>
  </ol>
  <h3>Membaca hasil regresi (setara JMP)</h3>
  <ul>
    <li><b>RSquare</b> (0–1): daya jelaskan model. SOP UCL: <b>R² &lt; 0,5 = terlalu rendah</b>.</li>
    <li><b>t Ratio</b> &gt; 2 atau &lt; −2 dan <b>Prob&gt;|t|</b> &lt; 0,01: X signifikan. Hapus X yang tidak signifikan; pakai model sesederhana mungkin.</li>
    <li><b>VIF</b> ≥ 5: X saling berkorelasi kuat (mis. choice R800 dan R1200) — pakai salah satu.</li>
    <li>Rumus prediksi, mis. <code>ln(pedmov+2) = 0,1319 + 0,3587·ln(NACH+1)</code>. Kolom <em>Prediksi pedmov</em> sudah dikembalikan ke satuan asli (exp(…) − 2).</li>
    <li>Desain usulan memakai <b>parameter model yang sama</b>; hanya nilai X yang dihitung ulang.</li>
  </ul>
  <p class="muted">Sumber: UCL Space Syntax, <em>Draft – Urban Performance Model Tutorial</em> (spacesyntax.online). Langkah MapInfo, QGIS, dan JMP di tutorial asli sudah digantikan fitur SintaksRuang.</p>`,
  ukuran: `<h3>Kamus ukuran</h3>
  <table>
    <tr><th>Ukuran</th><th>Arti</th><th>Rumus</th></tr>
    <tr><td>Connectivity</td><td>Jumlah elemen yang terhubung langsung (terlihat langsung / berpotongan).</td><td>k = derajat simpul</td></tr>
    <tr><td>Total / Mean Depth</td><td>Jumlah / rata-rata langkah terpendek ke semua elemen lain dalam radius.</td><td><span class="formula">MD = TD / (NC − 1)</span></td></tr>
    <tr><td>Integration [HH]</td><td>Kedekatan relatif suatu elemen ke semua elemen lain (Hillier &amp; Hanson). Tinggi = mudah dijangkau.</td><td><span class="formula">RA = 2(MD−1)/(k−2); RRA = RA/D<sub>k</sub>; I = 1/RRA</span><br><small>D<sub>k</sub> = 2{k[log₂((k+2)/3) − 1] + 1} / [(k−1)(k−2)]</small></td></tr>
    <tr><td>Node Count</td><td>Jumlah elemen yang terjangkau dalam radius (termasuk diri sendiri).</td><td>NC</td></tr>
    <tr><td>Entropy</td><td>Ketidakmerataan sebaran kedalaman.</td><td><span class="formula">−Σ p<sub>d</sub> log₂ p<sub>d</sub></span></td></tr>
    <tr><td>Choice</td><td>Seberapa sering elemen dilewati rute terpendek antar semua pasangan (pergerakan "lewat").</td><td>pasangan berurutan (A→B dan B→A), seperti depthmapX. Mode <em>seperti depthmapX</em> memakai satu jalur per pasangan; mode <em>eksak</em> membagi rata antar jalur setara.</td></tr>
    <tr><td>Control</td><td>Seberapa besar elemen "menguasai" tetangganya.</td><td><span class="formula">Σ 1/k<sub>tetangga</sub></span></td></tr>
    <tr><td>Visual Clustering Coefficient</td><td>Proporsi pasangan tetangga yang juga saling melihat — tinggi di ruang cembung, rendah di persimpangan.</td><td>eksak</td></tr>
    <tr><td>Controllability</td><td>Rasio elemen terhubung langsung terhadap elemen dalam 2 langkah.</td><td>VGA: k / |gabungan tetangga para tetangga|; axial: n₁/(n₁+n₂)</td></tr>
    <tr><td>Integration [P-value], [Tekl]</td><td>Varian normalisasi integrasi (nilai-P Hillier & Hanson; Teklenburg dkk.).</td><td><span class="formula">P: RA/P<sub>k</sub>, P<sub>k</sub> = 2(k − log₂k − 1)/[(k−1)(k−2)]</span><br><span class="formula">Tekl: ln(½(k−2)) / ln(TD − k + 1)</span></td></tr>
    <tr><td>Relativised Entropy, Harmonic Mean Depth, Intensity</td><td>Ukuran sebaran kedalaman tambahan seperti di depthmapX.</td><td>rumus Turner (2001)</td></tr>
    <tr><td>Point First / Second Moment</td><td>Jumlah jarak / kuadrat jarak ke semua sel yang terlihat.</td><td>Σd, Σd²</td></tr>
    <tr><td>Isovist Area, Perimeter, Compactness, Occlusivity, Drift Angle/Magnitude, Max/Min Radial</td><td>Bentuk bidang pandang eksak dari tiap sel.</td><td><span class="formula">kekompakan = 4πA/P²</span></td></tr>
    <tr><td>T1024 Integration</td><td>Integrasi sudut (segmen).</td><td><span class="formula">NC² / TD</span></td></tr>
    <tr><td>NAIN</td><td>Normalised angular integration.</td><td><span class="formula">NC<sup>1,2</sup> / (TD + 2)</span></td></tr>
    <tr><td>NACH</td><td>Normalised angular choice.</td><td><span class="formula">log(CH + 1) / log(TD + 3)</span></td></tr>
    <tr><td>Gate Counts</td><td>Jumlah agen simulasi yang melewati sel.</td><td>—</td></tr>
  </table>
  <h3>Rujukan</h3>
  <ul>
    <li>Hillier, B. &amp; Hanson, J. (1984). <em>The Social Logic of Space</em>. Cambridge University Press.</li>
    <li>Turner, A., Doxa, M., O'Sullivan, D. &amp; Penn, A. (2001). From isovists to visibility graphs. <em>Environment and Planning B</em>, 28(1).</li>
    <li>Turner, A. (2001). Angular analysis. <em>Proceedings, 3rd International Space Syntax Symposium</em>, Atlanta.</li>
    <li>Hillier, B., Yang, T. &amp; Turner, A. (2012). Normalising least angle choice in Depthmap. <em>Journal of Space Syntax</em>, 3(2).</li>
  </ul>`,
  dxf: `<h3>Menyiapkan file DXF</h3>
  <ul>
    <li>Simpan sebagai <b>DXF ASCII</b> (AutoCAD: <em>Save As → AutoCAD 2010/2013 DXF</em> atau R12). DWG tidak bisa dibaca langsung.</li>
    <li>Gunakan layer terpisah: <code>DINDING</code>, <code>AXIAL</code> (atau <code>AS_JALAN</code>), <code>PERABOT</code>, <code>TEKS</code>. Aplikasi menebak peran dari nama layer; Anda bisa mengubahnya.</li>
    <li>Didukung: LINE, LWPOLYLINE/POLYLINE (termasuk busur bulge), ARC, CIRCLE, ELLIPSE, SPLINE (perkiraan), BLOCK/INSERT (termasuk bersarang). Diabaikan: TEXT, HATCH, DIMENSION.</li>
    <li>Gambar di <b>model space</b>, 2D (Z = 0). Satuan bebas, tetapi sebaiknya meter; bila mm, gunakan <em>Skala koordinat</em>.</li>
    <li>Pastikan dinding luar <b>tertutup</b> (tanpa celah), kecuali pintu yang memang ingin dianalisis sebagai bukaan. Pintu/jendela tertutup sebaiknya digambar sebagai garis di layer dinding.</li>
    <li>Garis axial harus <b>saling memotong</b> sedikit di persimpangan. Bila garis hanya hampir bersentuhan, naikkan <em>Toleransi sambungan</em>.</li>
    <li>Data jalan dari QGIS/OSM: ekspor sebagai <b>GeoJSON</b> (koordinat lintang/bujur diproyeksikan otomatis ke meter) lalu gunakan sumber <em>As jalan</em> pada analisis segmen.</li>
    <li>Format teks juga didukung: tiap baris <code>x1,y1,x2,y2</code>.</li>
  </ul>`,
  pintasan: `<h3>Pintasan papan ketik</h3>
  <table>
    <tr><td><kbd>V</kbd></td><td>Pilih</td><td><kbd>H</kbd> / tahan <kbd>Spasi</kbd></td><td>Geser peta</td></tr>
    <tr><td><kbd>F</kbd></td><td>Isi ruang (VGA)</td><td><kbd>I</kbd></td><td>Isovist</td></tr>
    <tr><td><kbd>J</kbd></td><td>Jalur animasi isovist</td><td><kbd>Backspace</kbd></td><td>Hapus titik jalur terakhir</td></tr>
    <tr><td><kbd>W</kbd></td><td>Gambar dinding</td><td><kbd>A</kbd></td><td>Gambar garis axial</td></tr>
    <tr><td><kbd>Z</kbd></td><td>Paskan ke layar</td><td><kbd>+</kbd> / <kbd>−</kbd></td><td>Zoom</td></tr>
    <tr><td><kbd>Shift</kbd>+klik</td><td>Tambah ke pilihan</td><td><kbd>Shift</kbd>+seret</td><td>Pilih area</td></tr>
    <tr><td><kbd>Delete</kbd></td><td>Hapus garis terpilih (denah)</td><td><kbd>Ctrl</kbd>+<kbd>Z</kbd></td><td>Batalkan</td></tr>
    <tr><td><kbd>Esc</kbd></td><td>Batal gambar / kosongkan pilihan</td><td><kbd>Ctrl</kbd>+<kbd>S</kbd></td><td>Simpan proyek</td></tr>
    <tr><td><kbd>Ctrl</kbd>+<kbd>O</kbd></td><td>Buka file</td><td><kbd>Ctrl</kbd>+<kbd>A</kbd></td><td>Pilih semua di peta aktif</td></tr>
    <tr><td><kbd>1</kbd>–<kbd>4</kbd></td><td>Tab Denah / VGA / Axial / Segmen</td><td><kbd>[</kbd> / <kbd>]</kbd></td><td>Atribut sebelumnya / berikutnya</td></tr>
    <tr><td><kbd>F10</kbd></td><td>Buka baris menu (lalu tombol panah)</td><td><kbd>F1</kbd></td><td>Panduan</td></tr>
  </table>
  <p>Di Mac, gunakan <kbd>⌘</kbd> sebagai pengganti <kbd>Ctrl</kbd>.</p>`
};
let HELP_CUR = 'mulai';
function showHelp(tab) {
  HELP_CUR = tab;
  $('#helpModal').hidden = false;
  $$('#helpTabs button').forEach(b => b.classList.toggle('on', b.dataset.h === tab));
  const h = HELP[tab];   // isi tab boleh berupa teks atau fungsi (mis. halaman validasi, app26)
  $('#helpBody').innerHTML = typeof h === 'function' ? h() : (h || '');
  $('#helpModal').classList.toggle('vbwide', tab === 'validasi');
  if (tab === 'validasi' && typeof VB !== 'undefined') VB.bind();
  if (tab === 'riset' && typeof RS !== 'undefined') RS.bind();
}

/* =====================================================================
 * INISIALISASI
 * ===================================================================== */
function init() {
  bindDisplay();
  $('#btnOpen').onclick = () => openFileDialog();
  $('#emptyOpen').onclick = () => openFileDialog();
  $('#dropZone').onclick = () => openFileDialog();
  $('#btnExportPng').onclick = () => S.layers.length ? exportPNG() : toast('Belum ada peta untuk diekspor. Buka denah atau contoh terlebih dahulu.');
  $('#fileInput').onchange = (e) => { const f = e.target.files[0]; if (f) openFile(f); e.target.value = ''; };
  const dz = document.body;
  dz.addEventListener('dragover', e => { e.preventDefault(); $('#dropZone').classList.add('over'); });
  dz.addEventListener('dragleave', e => { if (e.target === dz || !dz.contains(e.relatedTarget)) $('#dropZone').classList.remove('over'); });
  dz.addEventListener('drop', e => { e.preventDefault(); $('#dropZone').classList.remove('over'); const f = e.dataTransfer.files[0]; S.importMode = null; if (f) openFile(f); });
  // dropdown
  $$('[data-dd]').forEach(b => b.addEventListener('click', (e) => {
    e.stopPropagation();
    const m = document.getElementById(b.dataset.dd), was = m.classList.contains('open');
    $$('.ddmenu').forEach(x => x.classList.remove('open'));
    if (!was) m.classList.add('open');
  }));
  document.addEventListener('click', () => $$('.ddmenu').forEach(x => x.classList.remove('open')));
  $$('[data-sample]').forEach(b => b.addEventListener('click', () => loadSample(b.dataset.sample)));
  $$('[data-export]').forEach(b => b.addEventListener('click', () => {
    const t = b.dataset.export;
    if (!S.layers.length) { toast('Belum ada yang bisa diekspor.'); return; }
    if (t === 'png') exportPNG(); else if (t === 'svg') exportSVG(); else if (t === 'csv') exportCSV(); else if (t === 'geojson') exportGeoJSON(); else exportDXF();
  }));
  $('#btnSave').onclick = saveProject;
  $('#btnHelp').onclick = () => showHelp('mulai');
  $('#helpClose').onclick = () => $('#helpModal').hidden = true;
  $('#helpModal').addEventListener('click', e => { if (e.target.id === 'helpModal') $('#helpModal').hidden = true; });
  $$('#helpTabs button').forEach(b => b.onclick = () => showHelp(b.dataset.h));
  $$('[data-tool]').forEach(b => b.addEventListener('click', () => setTool(b.dataset.tool)));
  $$('#mapTabs button').forEach(b => b.addEventListener('click', () => setActive(b.dataset.map)));
  $('#btnFit').onclick = () => { if (!S.layers.length) { toast('Belum ada denah untuk ditampilkan.'); return; } zoomFit(); };
  $('#btnBg').onclick = () => { S.bgDark = !S.bgDark; if (S.vga) S.vga.imgKey = null; refreshAll(); status('Latar peta: ' + (S.bgDark ? 'gelap' : 'terang') + '.'); };
  $('#btnClearIso').onclick = () => { if (!S.iso) { toast('Tidak ada isovist untuk dihapus. Gunakan alat Isovist (I) lalu klik di peta.'); return; } S.iso = null; refreshSelection(); status('Isovist dihapus.'); };
  $('#btnScale').onclick = () => applyScale(parseFloat($('#scaleSel').value));
  $('#gridSize').addEventListener('input', () => { gridUserSet = true; });
  $('#btnGrid').onclick = () => {
    if (S.busy) { toast('Masih ada proses berjalan.', 'warn'); return; }
    if (!S.layers.length) { toast('Buka denah terlebih dahulu.'); return; }
    const s = readNum('gridSize', { label: 'Ukuran sel grid', min: 0, minExclusive: true, example: '0,5' });
    if (s === null) return;
    if (S.vga && Math.abs(S.vga.grid.s - s) < 1e-12) { toast(`Ukuran sel sudah ${fmtDec(s)} ${unitLabel()} — tidak ada perubahan.`); return; }
    changeGrid(s);
  };
  $('#gridSize').addEventListener('keydown', (e) => { if (e.key === 'Enter') $('#btnGrid').click(); });
  $('#btnClearFill').onclick = clearFill;
  $('#btnRunVGA').onclick = runVGA;
  $('#btnVisStep').onclick = () => vgaStepDepth('visual');
  $('#btnMetStep').onclick = () => vgaStepDepth('metric');
  $('#btnRunAxial').onclick = runAxial;
  $('#btnAxStep').onclick = axialStepDepth;
  $('#btnRunSeg').onclick = runSeg;
  $('#btnSegStep').onclick = () => segStepDepth('angular');
  $('#btnLinkTool').onclick = () => setTool('link');
  $('#btnLinkClear').onclick = clearLinks;
  $('#segType').addEventListener('change', () => { syncSegType(); const t = $('#segType').value; if (t === 'angular') $('#segRadii').value = 'n,1,2'; else if (t !== 'tulip') $('#segRadii').value = 'n'; else $('#segRadType').dispatchEvent(new Event('change')); status('Jenis analisis segmen: ' + SEG_TYPES[t] + '.'); });
  $('#segWeighted').addEventListener('change', () => { $('#segWeightBy').disabled = !$('#segWeighted').checked; refreshSegWeightOptions(); });
  $('#segWeightBy').addEventListener('focus', refreshSegWeightOptions);
  syncSegType();
  $('#btnColAdd').onclick = attrAdd; $('#btnColEdit').onclick = attrEdit; $('#btnColRen').onclick = attrRename; $('#btnColDel').onclick = attrRemove; $('#btnQuery').onclick = attrQuery;
  $('#btnSegTopo').onclick = () => segStepDepth('topological');
  $('#btnSegMet').onclick = () => segStepDepth('metric');
  $('#btnAngStep').onclick = () => vgaStepDepth('angular');
  $('#btnAgents').onclick = startAgents;
  $('#btnAgentsStop').onclick = () => { if (!S.agents) { toast('Tidak ada simulasi agen yang berjalan.'); return; } stopAgents(); };
  $('#agentStop').onclick = () => stopAgents();
  $('#btnCancel').onclick = () => { if (S.busy) Pool.cancel(); if (S.agents) stopAgents(); };
  $('#ldCancel').onclick = () => { $('#ldCancel').disabled = true; $('#ldCancel').textContent = 'Membatalkan…'; Pool.cancel(); };
  const syncSeg = () => { const ax = $('#segSrc').value === 'axial'; $('#stubRow').hidden = !ax; $('#splitRow').hidden = ax; $('#mergeRow').hidden = ax; $('#segMerge').disabled = !$('#segMergeOn').checked; };
  $('#segStubOn').addEventListener('change', () => { $('#segStub').disabled = !$('#segStubOn').checked; status($('#segStubOn').checked ? 'Stub axial yang lebih pendek dari ' + $('#segStub').value + '% akan dihapus.' : 'Stub axial tidak dihapus (bawaan depthmapX).'); });
  $('#segRadType').addEventListener('change', () => { const t = $('#segRadType').value; $('#segRadii').value = t === 'metric' ? 'n,400,800,1200' : t === 'steps' ? 'n,3,5' : 'n,1,2'; status('Jenis radius segmen: ' + ({ metric: 'metrik', steps: 'langkah (topologis)', angular: 'sudut' })[t] + '.'); });
  $('#segSrc').addEventListener('change', syncSeg); $('#segSrc').addEventListener('sync', syncSeg); syncSeg();
  $('#segMergeOn').addEventListener('change', () => { syncSeg(); status($('#segMergeOn').checked ? 'Potongan as jalan yang bersambung lurus (tanpa persimpangan) akan digabung menjadi satu segmen.' : 'Potongan as jalan tidak digabung (sama dengan depthmapX tanpa perapian).'); });
  window.addEventListener('resize', () => { resize(); drawLegend(); drawScatter(); });
  new ResizeObserver(() => resize()).observe($('#stage'));
  syncCoresLabel();
  $('#appName').textContent = APP_NAME;
  resize(); setTool('select'); refreshAll();
  window.addEventListener('beforeunload', (e) => { if (S.layers.length && S.undo.length) { e.preventDefault(); e.returnValue = ''; } });
}
init();
/* label jumlah worker di bilah status (dipanggil ulang saat bahasa diganti) */
function syncCoresLabel() { const el = $('#cores'); if (el) el.textContent = Pool.size + ' worker' + (CAN_SHARE ? tr(' · memori bersama') : ''); }
