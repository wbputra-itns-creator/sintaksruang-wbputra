/* =====================================================================
 * bagian 8: Model kinerja urban (regresi) — pengganti langkah JMP pada
 * tutorial UCL "Urban Performance Model": Fit Y by X, Fit Model,
 * Save Prediction Formula, penerapan ke desain usulan.
 * ===================================================================== */
const TRANSFORMS = {
  none: { label: 'x', name: c => c, f: x => x, inv: v => v },
  ln2: { label: 'ln(x+2)', name: c => `ln(${c}+2)`, f: x => Math.log(x + 2), inv: v => Math.exp(v) - 2 },
  ln1: { label: 'ln(x+1)', name: c => `ln(${c}+1)`, f: x => Math.log(x + 1), inv: v => Math.exp(v) - 1 },
  log10: { label: 'log₁₀(x+1)', name: c => `log10(${c}+1)`, f: x => Math.log10(x + 1), inv: v => Math.pow(10, v) - 1 },
  sqrt: { label: '√x', name: c => `sqrt(${c})`, f: x => Math.sqrt(x), inv: v => v * v }
};
const trOpts = (sel) => Object.entries(TRANSFORMS).map(([k, t]) => `<option value="${k}"${k === sel ? ' selected' : ''}>${t.label}</option>`).join('');
const MD = { last: null, rows: 'valid', ycol: null, ytr: 'ln2', xs: new Map() };
function modelMapName(M) { return M === S.seg ? 'Segmen' : M === S.axial ? 'Axial' : M === S.vga ? 'VGA' : '?'; }
function fmtN(v, d) { if (!isFinite(v)) return '—'; const a = Math.abs(v); return a !== 0 && (a < 1e-4 || a >= 1e7) ? v.toExponential(3) : (+v.toFixed(d === undefined ? 6 : d)).toLocaleString(LOC(), { maximumFractionDigits: d === undefined ? 6 : d }); }
function fmtP(p) { return !isFinite(p) ? '—' : p < 0.0001 ? (LANG === 'en' ? '&lt;0.0001' : '&lt;0,0001') : (+p.toFixed(4)).toLocaleString(LOC(), { minimumFractionDigits: 4 }); }
function guessY(M) {
  const n = M.attrNames;
  return n.find(c => /hourly|per.?jam|pedmov|ped_?mov|pejalan|movement|gerak/i.test(c)) || n.find(c => /count|hitung|_5min|_10min/i.test(c)) || n[0];
}
function modelOpen() {
  const M = activeModel();
  if (!M || S.active === 'plan' || !M.attrNames || M.attrNames.length < 2) { toast('Buka peta hasil analisis (biasanya tab Segmen) yang sudah berisi data pengamatan dan ukuran space syntax. Lihat panel "6 Model kinerja urban".', 'warn', 8000); openStep('stepUpm'); return; }
  if (!MD.ycol || !M.attrs.has(MD.ycol)) MD.ycol = guessY(M);
  if (MD.map !== M) { MD.map = M; MD.xs = new Map(); MD.last = null; }
  const m = $('#modelModal'); m.hidden = false;
  $('#mdMap').textContent = `${modelMapName(M)} · ${fmtInt(modelCount(M))} elemen`;
  $('#mdY').innerHTML = M.attrNames.map(n => `<option value="${escapeHtml(n)}">${escapeHtml(n)}</option>`).join('');
  $('#mdY').value = MD.ycol; $('#mdYtr').innerHTML = trOpts(MD.ytr);
  $$('input[name=mdRows]').forEach(r => r.checked = r.value === MD.rows);
  modelRenderXs(); modelRenderSaved();
  if (MD.last) modelShow(MD.last); else $('#mdOut').innerHTML = '<p class="muted">Pilih Y (data kinerja urban, mis. pergerakan pejalan kaki per jam) dan satu atau beberapa X (ukuran tata ruang, transportasi, guna lahan, desain), lalu klik <b>Fit Y by X</b> (satu X) atau <b>Jalankan model</b>.</p>';
}
function modelClose() { $('#modelModal').hidden = true; }
function modelRenderXs() {
  const M = MD.map, q = ($('#mdXq').value || '').toLowerCase();
  const rows = M.attrNames.filter(n => n !== MD.ycol && (!q || n.toLowerCase().includes(q)));
  $('#mdXs').innerHTML = rows.map(n => {
    const st = MD.xs.get(n), on = !!st;
    return `<div class="mdx${on ? ' on' : ''}"><label class="chk"><input type="checkbox" data-x="${escapeHtml(n)}"${on ? ' checked' : ''}> <span>${escapeHtml(n)}</span></label><button type="button" class="ib sm" data-info="a:${escapeHtml(n)}" aria-label="Penjelasan">i</button><select data-xtr="${escapeHtml(n)}"${on ? '' : ' disabled'}>${trOpts(st ? st.tr : 'none')}</select></div>`;
  }).join('') || '<div class="muted small">Tidak ada kolom yang cocok.</div>';
  $('#mdXcount').textContent = MD.xs.size ? `${MD.xs.size} X dipilih` : 'belum ada X';
}
function modelRows(M, yc) {
  const n = modelCount(M), y = M.attrs.get(yc), out = [];
  const sel = MD.rows === 'sel' ? S.sel : null;
  for (let i = 0; i < n; i++) {
    if (sel && !sel.has(i)) continue;
    const v = y[i];
    if (!isFinite(v)) continue;
    if (MD.rows === 'pos' && !(v > 0)) continue;
    out.push(i);
  }
  return out;
}
function modelBuild(M, yc, ytr, xs) {
  const rows = modelRows(M, yc), Y = M.attrs.get(yc), T = TRANSFORMS[ytr];
  const cols = xs.map(x => ({ ...x, a: M.attrs.get(x.col), t: TRANSFORMS[x.tr] }));
  const X = [], y = [], idx = [];
  let dropped = 0;
  for (const i of rows) {
    const yy = T.f(Y[i]);
    const xr = cols.map(c => c.t.f(c.a[i]));
    if (!isFinite(yy) || xr.some(v => !isFinite(v))) { dropped++; continue; }
    X.push(xr); y.push(yy); idx.push(i);
  }
  return { X, y, idx, dropped, nRows: rows.length };
}
function modelRun(simple) {
  const M = MD.map;
  MD.ycol = $('#mdY').value; MD.ytr = $('#mdYtr').value;
  const xs = Array.from(MD.xs.entries()).filter(([c]) => c !== MD.ycol && M.attrs.has(c)).map(([col, s]) => ({ col, tr: s.tr }));
  if (!xs.length) { toast('Pilih minimal satu variabel X (centang di daftar).', 'warn'); return; }
  if (simple && xs.length > 1) { toast('Fit Y by X memakai satu X. Variabel X pertama yang dicentang yang dipakai; untuk beberapa X klik "Jalankan model".', 'warn', 6000); xs.length = 1; }
  const D = modelBuild(M, MD.ycol, MD.ytr, xs);
  if (D.y.length < xs.length + 3) {
    toast(`Hanya ${D.y.length} baris data yang lengkap (Y dan semua X bernilai). Butuh minimal ${xs.length + 3}. Isi dulu data pengamatan (tahap 5) dan pastikan kolom X dihitung untuk peta ini.`, 'err', 10000);
    return;
  }
  let fit;
  try { fit = Geo.Stat.ols(D.X, D.y); } catch (e) { toast(e.message, 'err', 9000); return; }
  const vif = xs.length > 1 ? Geo.Stat.vif(D.X) : [1];
  MD.last = { simple, y: { col: MD.ycol, tr: MD.ytr }, xs, fit, vif, D, map: M, rowsMode: MD.rows };
  modelShow(MD.last);
  status(`Model: R² = ${fmtN(fit.r2, 3)}, n = ${fit.n}.`);
}
function modelTermName(x) { return TRANSFORMS[x.tr].name(x.col); }
function modelFormula(m, digits) {
  const d = digits || 6, b = m.fit ? m.fit.beta : m.beta;
  let s = `${TRANSFORMS[m.y.tr].name(m.y.col)} = ${(+b[0].toPrecision(d))}`;
  m.xs.forEach((x, j) => { const v = +b[j + 1].toPrecision(d); s += ` ${v < 0 ? '−' : '+'} ${Math.abs(v)}·${modelTermName(x)}`; });
  return s;
}
function modelShow(R) {
  const f = R.fit, k = R.xs.length;
  const sig = (j) => Math.abs(f.t[j]) > 2 && f.p[j] < 0.01;
  const checks = [
    [f.r2 >= 0.5, `R² = ${fmtN(f.r2, 3)} ${f.r2 >= 0.5 ? '≥' : '<'} 0,5 — ${f.r2 >= 0.5 ? 'daya jelaskan model memadai' : 'daya jelaskan terlalu rendah (SOP UCL: R² < 0,5)'}`],
    [R.xs.every((_, j) => sig(j + 1)), R.xs.every((_, j) => sig(j + 1)) ? 'Semua X signifikan (|t| > 2 dan p < 0,01)' : 'Ada X yang tidak signifikan (|t| ≤ 2 atau p ≥ 0,01) — hapus agar model sesederhana mungkin'],
    [k < 2 || R.vif.every(v => v < 5), k < 2 ? 'Satu X — tidak ada multikolinearitas' : R.vif.every(v => v < 5) ? 'VIF semua X < 5 (tidak ada multikolinearitas berat)' : 'Ada VIF ≥ 5: X saling berkorelasi kuat (mis. choice beberapa radius) — pilih salah satu'],
    [f.n >= 10 * (k + 1), tr(`${f.n} observasi untuk ${k + 1} parameter`) + (f.n >= 10 * (k + 1) ? '' : tr(' — sebaiknya ≥ 10 observasi per parameter'))]
  ];
  const ycolName = TRANSFORMS[R.y.tr].name(R.y.col);
  let h = `<h4>Response ${escapeHtml(ycolName)}</h4>
  <div class="mdchecks">${checks.map(([ok, t]) => `<div class="${ok ? 'ok' : 'bad'}">${ok ? '✔' : '✖'} ${escapeHtml(tr(t))}</div>`).join('')}</div>
  <table class="mdt"><tr><th colspan="2">Summary of Fit <button type="button" class="ib" data-info="r2">i</button></th></tr>
    <tr><td>RSquare</td><td>${fmtN(f.r2, 6)}</td></tr><tr><td>RSquare Adj</td><td>${fmtN(f.r2adj, 6)}</td></tr>
    <tr><td>Root Mean Square Error</td><td>${fmtN(f.rmse, 6)}</td></tr><tr><td>Mean of Response</td><td>${fmtN(f.ybar, 6)}</td></tr>
    <tr><td>Observations</td><td>${f.n}${R.D.dropped ? ` <small class="muted">(${R.D.dropped} baris dilewati karena X/Y kosong atau transformasi tidak valid)</small>` : ''}</td></tr></table>
  <table class="mdt"><tr><th colspan="5">Analysis of Variance <button type="button" class="ib" data-info="anova">i</button></th></tr><tr><th>Source</th><th>DF</th><th>Sum of Squares</th><th>Mean Square</th><th>F Ratio</th></tr>
    <tr><td>Model</td><td>${f.dfM}</td><td>${fmtN(f.ssm, 4)}</td><td>${fmtN(f.ssm / f.dfM, 4)}</td><td>${fmtN(f.F, 4)}</td></tr>
    <tr><td>Error</td><td>${f.dfE}</td><td>${fmtN(f.sse, 4)}</td><td>${fmtN(f.sse / f.dfE, 4)}</td><td>Prob &gt; F</td></tr>
    <tr><td>C. Total</td><td>${f.n - 1}</td><td>${fmtN(f.sst, 4)}</td><td></td><td>${fmtP(f.pF)}</td></tr></table>
  <table class="mdt"><tr><th colspan="6">Parameter Estimates <button type="button" class="ib" data-info="tstat">i</button></th></tr><tr><th>Term</th><th>Estimate</th><th>Std Error</th><th>t Ratio</th><th>Prob&gt;|t|</th><th>VIF</th></tr>
    <tr><td>Intercept</td><td>${fmtN(f.beta[0])}</td><td>${fmtN(f.se[0])}</td><td>${fmtN(f.t[0], 2)}</td><td>${fmtP(f.p[0])}</td><td></td></tr>
    ${R.xs.map((x, j) => `<tr class="${sig(j + 1) ? '' : 'nsig'}"><td>${escapeHtml(modelTermName(x))}</td><td>${fmtN(f.beta[j + 1])}</td><td>${fmtN(f.se[j + 1])}</td><td>${fmtN(f.t[j + 1], 2)}</td><td>${fmtP(f.p[j + 1])}</td><td>${k > 1 ? fmtN(R.vif[j], 2) : '—'}</td></tr>`).join('')}
  </table>
  <div class="mdformula"><b>Rumus prediksi</b> <button type="button" class="ib" data-info="pred">i</button><code id="mdFormula">${escapeHtml(modelFormula(R))}</code></div>
  <canvas id="mdPlot" width="520" height="300"></canvas>
  <div class="btnrow">
    ${R.xs.some((_, j) => !sig(j + 1)) && k > 1 ? '<button class="btn sm" id="mdDropNs">Hapus X tidak signifikan &amp; jalankan ulang</button>' : ''}
    <button class="btn sm primary" id="mdSaveCols">Simpan kolom prediksi &amp; residual</button>
    <button class="btn sm" id="mdSaveModel">Simpan model</button>
    <button class="btn sm" id="mdCopy">Salin rumus</button>
    <button class="btn sm" id="mdExport">Ekspor hasil (CSV)</button>
  </div>`;
  $('#mdOut').innerHTML = h;
  modelPlot(R);
  const b = (id, fn) => { const el = $('#' + id); if (el) el.onclick = fn; };
  b('mdDropNs', () => { R.xs.forEach((x, j) => { if (!sig(j + 1)) MD.xs.delete(x.col); }); modelRenderXs(); modelRun(false); });
  b('mdSaveCols', () => modelSaveColumns(R));
  b('mdSaveModel', () => modelSave(R));
  b('mdCopy', () => { const t = modelFormula(R, 10); (navigator.clipboard ? navigator.clipboard.writeText(t) : Promise.reject()).then(() => toast('Rumus disalin.', 'ok'), () => toast('Salin manual: ' + t, 'warn', 10000)); });
  b('mdExport', () => modelExport(R));
}
function modelPlot(R) {
  const c = $('#mdPlot'); if (!c) return;
  const g = c.getContext('2d'), W = c.width, H = c.height, f = R.fit;
  const simple = R.xs.length === 1;
  const xs = simple ? R.D.X.map(r => r[0]) : Array.from(f.fitted), ys = R.D.y;
  g.clearRect(0, 0, W, H); g.fillStyle = '#fff'; g.fillRect(0, 0, W, H);
  const pad = { l: 56, r: 12, t: 22, b: 40 };
  let x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys);
  if (!simple) { x0 = y0 = Math.min(x0, y0); x1 = y1 = Math.max(x1, y1); }
  if (x1 === x0) x1 = x0 + 1; if (y1 === y0) y1 = y0 + 1;
  const X = v => pad.l + (v - x0) / (x1 - x0) * (W - pad.l - pad.r), Y = v => H - pad.b - (v - y0) / (y1 - y0) * (H - pad.t - pad.b);
  g.strokeStyle = '#c9d0db'; g.lineWidth = 1; g.strokeRect(pad.l, pad.t, W - pad.l - pad.r, H - pad.t - pad.b);
  g.fillStyle = '#2f6fe0'; g.globalAlpha = .75;
  for (let i = 0; i < xs.length; i++) { g.beginPath(); g.arc(X(xs[i]), Y(ys[i]), 3, 0, 7); g.fill(); }
  g.globalAlpha = 1; g.strokeStyle = '#e3262a'; g.lineWidth = 2; g.beginPath();
  if (simple) { g.moveTo(X(x0), Y(f.beta[0] + f.beta[1] * x0)); g.lineTo(X(x1), Y(f.beta[0] + f.beta[1] * x1)); }
  else { g.moveTo(X(x0), Y(x0)); g.lineTo(X(x1), Y(x1)); }
  g.stroke();
  g.fillStyle = '#1b2230'; g.font = '12px ' + getComputedStyle(document.body).fontFamily;
  g.fillText(simple ? modelTermName(R.xs[0]) : 'Prediksi', pad.l, H - 10);
  g.save(); g.translate(14, H - pad.b); g.rotate(-Math.PI / 2); g.fillText(simple ? TRANSFORMS[R.y.tr].name(R.y.col) : 'Observasi', 0, 0); g.restore();
  g.fillText(simple ? `R² = ${fmtN(f.r2, 3)} (garis = regresi)` : `R² = ${fmtN(f.r2, 3)} (garis = prediksi sempurna)`, pad.l + 6, pad.t - 6);
  g.fillStyle = '#7b8494'; g.font = '10px ' + getComputedStyle(document.body).fontFamily;
  g.fillText(fmtN(x0, 3), pad.l, H - pad.b + 14); g.fillText(fmtN(x1, 3), W - pad.r - 40, H - pad.b + 14);
  g.fillText(fmtN(y0, 3), 4, H - pad.b); g.fillText(fmtN(y1, 3), 4, pad.t + 8);
}
/* prediksi untuk semua elemen peta M memakai model (beta, xs, y) */
function modelPredict(M, m) {
  const n = modelCount(M), b = m.fit ? m.fit.beta : m.beta;
  const cols = m.xs.map(x => ({ a: M.attrs.get(x.col), t: TRANSFORMS[x.tr] }));
  const missing = m.xs.filter((x, j) => !cols[j].a).map(x => x.col);
  if (missing.length) return { missing };
  const pred = new Float64Array(n);
  for (let i = 0; i < n; i++) {
    let v = b[0];
    for (let j = 0; j < cols.length; j++) v += b[j + 1] * cols[j].t.f(cols[j].a[i]);
    pred[i] = v;
  }
  const back = pred.map(v => TRANSFORMS[m.y.tr].inv(v));
  return { pred, back };
}
function modelSaveColumns(R, M, tag) {
  M = M || R.map;
  const P = modelPredict(M, R);
  if (P.missing) { toast('Kolom X tidak ada di peta ini: ' + P.missing.join(', ') + '. Hitung dulu ukuran tersebut dengan nama kolom yang sama.', 'err', 10000); return false; }
  const yn = TRANSFORMS[R.y.tr].name(R.y.col), suffix = tag ? ' ' + tag : '';
  setAttr(M, `Prediksi ${yn}${suffix}`, P.pred);
  if (R.y.tr !== 'none') setAttr(M, `Prediksi ${R.y.col}${suffix}`, P.back);
  const Y = M.attrs.get(R.y.col);
  if (Y && !tag) {
    const res = new Float64Array(modelCount(M)).fill(NaN), T = TRANSFORMS[R.y.tr];
    for (let i = 0; i < res.length; i++) if (isFinite(Y[i])) res[i] = T.f(Y[i]) - P.pred[i];
    setAttr(M, `Residual ${yn}`, res);
  }
  S.disp[S.active].attr = R.y.tr !== 'none' ? `Prediksi ${R.y.col}${suffix}` : `Prediksi ${yn}${suffix}`;
  refreshAll();
  const nan = P.pred.reduce((c, v) => c + (isFinite(v) ? 0 : 1), 0);
  if (nan) {
    const empty = R.xs.map(x => [x.col, M.attrs.get(x.col).reduce((c, v) => c + (isFinite(v) ? 0 : 1), 0)]).filter(([, c]) => c > 0);
    setTimeout(() => toast(`${fmtInt(nan)} elemen tanpa prediksi karena ada X yang kosong: ${empty.map(([c, k]) => `${c} (${fmtInt(k)} kosong)`).join(', ')}. Untuk memprediksi seluruh area, variabel bentuk kota harus diisi untuk semua segmen (SOP tahap 4–5).`, 'warn', 12000), 400);
  }
  toast(`Kolom prediksi${Y && !tag ? ' dan residual' : ''} disimpan ke peta ${modelMapName(M)} (${fmtInt(modelCount(M))} elemen). Bandingkan dengan observasi lewat Tampilan → Bandingkan berdampingan.`, 'ok', 8000);
  return true;
}
function modelSave(R) {
  const name = `M${S.models.length + 1}: ${TRANSFORMS[R.y.tr].name(R.y.col)} ~ ${R.xs.map(modelTermName).join(' + ')}`;
  S.models.push({ name, y: R.y, xs: R.xs.map(x => ({ col: x.col, tr: x.tr })), beta: Array.from(R.fit.beta), r2: R.fit.r2, r2adj: R.fit.r2adj, n: R.fit.n, created: new Date().toISOString() });
  modelRenderSaved();
  toast(`Model disimpan (${name.split(':')[0]}). Model ikut tersimpan di file proyek dan bisa diterapkan ke desain usulan.`, 'ok', 7000);
}
function modelRenderSaved() {
  const el = $('#mdSaved'); if (!el) return;
  if (!S.models.length) { el.innerHTML = '<div class="muted small">Belum ada model tersimpan.</div>'; return; }
  el.innerHTML = S.models.map((m, i) => `<div class="mdsaved"><div><b>${escapeHtml(m.name.split(':')[0])}</b> <small>R² ${fmtN(m.r2, 3)} · n ${m.n}</small><br><code>${escapeHtml(modelFormula(m, 6))}</code></div>
    <div class="btnrow"><button class="btn sm" data-apply="${i}">Terapkan ke peta aktif</button><button class="btn sm" data-del="${i}">Hapus</button></div></div>`).join('');
  $$('#mdSaved [data-apply]').forEach(b => b.onclick = () => modelApply(+b.dataset.apply));
  $$('#mdSaved [data-del]').forEach(b => b.onclick = () => { S.models.splice(+b.dataset.del, 1); modelRenderSaved(); });
}
async function modelApply(i) {
  const m = S.models[i], M = activeModel();
  if (!M || S.active === 'plan') { toast('Buka peta (mis. tab Segmen) yang ingin diprediksi.', 'warn'); return; }
  const v = await ask('Terapkan model', `Terapkan <b>${escapeHtml(m.name.split(':')[0])}</b> ke peta ${modelMapName(M)} yang aktif?<br><small>Untuk desain usulan: ukuran X (mis. choice, step depth dari stasiun) harus dihitung ulang pada peta usulan dengan <b>nama kolom yang sama</b> — parameter model tidak boleh diubah.</small><div class="row" style="margin-top:8px"><label>Label kolom</label><input type="text" id="mdTag" value="usulan" style="flex:1"></div>`,
    [{ label: 'Batal', value: null }, { label: 'Terapkan', value: 1, kind: 'primary' }]);
  if (!v) return;
  const tag = ($('#mdTag').value || '').trim().replace(/[\[\]]/g, '');
  modelSaveColumns(m, M, tag ? `(${tag})` : '(terapan)');
}
function modelExport(R) {
  const f = R.fit, lines = [['Term', 'Estimate', 'Std Error', 't Ratio', 'Prob>|t|', 'VIF']];
  lines.push(['Intercept', f.beta[0], f.se[0], f.t[0], f.p[0], '']);
  R.xs.forEach((x, j) => lines.push([modelTermName(x), f.beta[j + 1], f.se[j + 1], f.t[j + 1], f.p[j + 1], R.xs.length > 1 ? R.vif[j] : '']));
  lines.push([]); lines.push(['RSquare', f.r2]); lines.push(['RSquare Adj', f.r2adj]); lines.push(['RMSE', f.rmse]); lines.push(['Observations', f.n]); lines.push(['F Ratio', f.F]); lines.push(['Prob > F', f.pF]);
  lines.push([]); lines.push(['Rumus', modelFormula(R, 10)]);
  const q = v => typeof v === 'string' && /[",;\n]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : String(v);
  download(baseName() + '_model.csv', '﻿' + lines.map(r => r.map(q).join(',')).join('\n'), 'text/csv');
}
function modelInit() {
  $('#mdClose').onclick = modelClose;
  $('#modelModal').addEventListener('keydown', e => { if (e.key === 'Escape') modelClose(); });
  $('#mdY').addEventListener('change', () => { MD.ycol = $('#mdY').value; MD.xs.delete(MD.ycol); modelRenderXs(); });
  $('#mdYtr').addEventListener('change', () => { MD.ytr = $('#mdYtr').value; });
  $$('input[name=mdRows]').forEach(r => r.addEventListener('change', () => { MD.rows = r.value; }));
  $('#mdXq').addEventListener('input', modelRenderXs);
  $('#mdXs').addEventListener('change', e => {
    const c = e.target.dataset.x, t = e.target.dataset.xtr;
    if (c !== undefined) { if (e.target.checked) MD.xs.set(c, { tr: MD.xs.get(c)?.tr || (/choice|nach|ch\b/i.test(c) ? 'ln1' : 'none') }); else MD.xs.delete(c); modelRenderXs(); }
    if (t !== undefined && MD.xs.has(t)) MD.xs.get(t).tr = e.target.value;
  });
  $('#mdFitXY').onclick = () => modelRun(true);
  $('#mdFit').onclick = () => modelRun(false);
}
modelInit();
