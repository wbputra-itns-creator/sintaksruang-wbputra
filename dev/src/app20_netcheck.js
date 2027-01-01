/* =====================================================================
 * app20_netcheck.js — PERIKSA & RAPIKAN JARINGAN GARIS (sejak 1.11.0)
 * Antarmuka untuk Geo.netCheck / Geo.netRepair (netcheck.js):
 *   - panel mengambang #netPanel (peta tetap terlihat): status kesiapan, ringkasan, daftar temuan
 *     (klik = zoom ke lokasi), kelompok terpisah (klik = berpendar oranye, tampilan tetap; klik ganda = zoom), pilihan perapian, pratinjau, terapkan, CSV;
 *   - penanda di peta (netDraw, dipanggil dari renderPane);
 *   - pemeriksaan otomatis sebelum analisis axial/segmen (netGuard) dan setelah sisip OSM;
 *   - Undo (Ctrl+Z) mengembalikan layer asli;
 *   - bab "Kesiapan data jaringan" di laporan (rpSecNet), dengan verifikasi brute force (Val.netTopo).
 * Data asli tidak ditimpa: hasil perapian = layer baru "… (rapi)", layer asli diberi peran Abaikan.
 * ===================================================================== */
var NET = { R: null, D: null, sig: '', model: 'axial', prev: null, prevSig: '', sel: -1, csel: -1, glowRaf: 0, glowT: 0, skip: new Set(), ack: '', from: 'axial', open: false };

const NET_TYPES = {
  gap: { c: '#f08c00', t: 'Celah: ujung garis hampir menyentuh garis lain' },
  cross: { c: '#d6336c', t: 'Persilangan tanpa titik sambung' },
  bridge: { c: '#9c36b5', t: 'Jembatan/terowongan dianggap tersambung' },
  dup: { c: '#e03131', t: 'Garis ganda' },
  overlap: { c: '#e8590c', t: 'Garis tumpang tindih' },
  tiny: { c: '#795548', t: 'Garis sepanjang ≈ 0' }
};
const NET_HOW = { extend: 'diperpanjang searah garis', snap: 'disambung ke titik terdekat', trim: 'kebablasan, dipangkas di perpotongan', onLine: 'menempel di tengah garis tanpa titik sambung' };
const NET_COMP_COLORS = ['#e8590c', '#7048e8', '#0ca678', '#d6336c', '#1c7ed6', '#f59f00', '#37b24d', '#ae3ec9'];

/* ---------- data: garis berperan Axial / As jalan (urutan = segsByRole('axial')) ---------- */
function netCollect() {
  const segs = [], lev = [], lid = [];
  for (const L of S.layers) {
    if (!L.visible || L.role !== 'axial') continue;
    const lv = Geo.layerLevel(L);
    for (let k = 0; k + 3 < L.segs.length; k += 4) { segs.push(L.segs[k], L.segs[k + 1], L.segs[k + 2], L.segs[k + 3]); lev.push(lv); lid.push(L.id); }
  }
  return { segs: new Float64Array(segs), lev: Int8Array.from(lev), lid };
}
function netIsOsm() { return S.layers.some(L => L.osm && L.role === 'axial' && L.visible); }
/* model sambungan yang dipakai analisis yang akan dijalankan */
function netModelFor(kind) {
  if (kind === 'seg') return $('#segSrc').value === 'centre' && !$('#segSplit').checked ? 'node' : 'axial';
  if (kind === 'axial') return 'axial';
  return $('#segSrc').value === 'centre' ? 'node' : 'axial';
}
/* jarak cari celah bawaan: OSM 5 m (ketelitian posisi OSM beberapa meter); denah CAD 2% median panjang garis */
function netDefaultSnap(segs) {
  if (netIsOsm() || S.geoRef) return 5;
  const n = segs.length >> 2; if (!n) return 0;
  const L = []; for (let i = 0; i < n; i++) L.push(Math.hypot(segs[4 * i + 2] - segs[4 * i], segs[4 * i + 3] - segs[4 * i + 1]));
  L.sort((a, b) => a - b);
  const v = 0.02 * L[n >> 1]; if (!(v > 0)) return 0;
  const p = Math.pow(10, Math.floor(Math.log10(v))); return Math.round(v / p) * p;
}
function netSnap(segs) {
  const el = $('#netSnap');
  if (el && el.dataset.user === '1') { const v = parseFloat(String(el.value).replace(',', '.')); if (isFinite(v) && v >= 0) return v; }
  const v = netDefaultSnap(segs);
  if (el) el.value = fmtDec(v);
  return v;
}
function netTol() { const v = parseFloat(String($('#axTol').value).replace(',', '.')); return isFinite(v) && v > 0 ? v : 0; }
/* batas kotak unduhan OSM terakhir (koordinat lokal) — ujung buntu di batas ini = terpotong batas area */
function netBox() {
  const r = (S.runs || []).filter(x => x.type === 'osm').pop();
  if (!r || !S.geoRef || !Array.isArray(r.center)) return null;
  const c = Geo.lonLatToLocal(r.center[0], r.center[1], S.geoRef.origin), h = r.width / 2;
  return [c[0] - h, c[1] - h, c[0] + h, c[1] + h];
}
function netOpts(D, model, snap) {
  const LK = resolveLinks(D.segs);
  return { model, tol: netTol(), snap, level: D.lev, unlinks: LK.unlinks, links: LK.links, box: netBox() };
}
function netSummary(R) {
  return { model: R.model, N: R.N, snap: R.snap, tol: R.tol, comps: R.comps.length, frag: R.fragShare || 0, counts: Object.assign({}, R.counts), dead: R.dead.total, edge: R.dead.edge, pseudo: R.pseudoRatio || 0, status: R.status, freeEnds: R.freeEnds };
}
function netSigNow(D, model, snap) { return geomSig(D.segs, [model, snap, netTol(), linkSignature(), Array.from(D.lev).join('')]); }

/* ---------- jalankan pemeriksaan ---------- */
function netRunCheck(quiet) {
  const D = netCollect();
  if (!D.segs.length) { if (!quiet) toast('Belum ada garis berperan "Axial / As jalan". Ubah peran layer di panel kiri.', 'warn', 7000); NET.R = null; netRender(); return null; }
  NET.model = $('#netModel').value;
  netSyncEps();
  const snap = netSnap(D.segs);
  const t0 = performance.now();
  const R = Geo.netCheck(D.segs, netOpts(D, NET.model, snap));
  R.ms = performance.now() - t0;
  NET.R = R; NET.D = D; NET.sig = netSigNow(D, NET.model, snap); NET.prev = null; NET.sel = -1; NET.csel = -1;
  NET.skip = new Set([...NET.skip].filter(k => R.issues.some(o => o.key === k)));
  netMergeProbe();
  if (!quiet) logRun('netcheck', Object.assign(netSummary(R), { ms: Math.round(R.ms) }));
  netRender(); requestDraw();
  return R;
}
function netStale() { if (!NET.R) return true; const D = netCollect(); return netSigNow(D, NET.model, NET.R.snap) !== NET.sig; }

const NET_EPS_LADDER = [1, 2, 3, 5, 10];
function netMergeEps() { const v = parseFloat(String($('#netMergeEps').value).replace(',', '.')); return isFinite(v) && v >= 0 ? v : 1; }
/* simpangan bawaan untuk garis TANPA kelas jalan: data bermeter (OSM / bergeoreferensi) pada model Axial = 3 m,
   model As jalan dan denah CAD = 1 satuan. Garis berkelas jalan memakai tabel kelas (netClsEps). */
function netDefaultEps(model) { return (netIsOsm() || S.geoRef) && model === 'axial' ? 3 : 1; }
function netSyncEps() { const el = $('#netMergeEps'); if (el && el.dataset.user !== '1') el.value = fmtDec(netDefaultEps($('#netModel').value)); }

/* ---------- kelas jalan & simpangan per kelas (sejak 1.23.0) ----------
   Kunci kelas: kelas OSM (Geo.ROAD_CLASSES, mis. 'lingkungan') atau 'k:<jenis>' untuk garis sirkulasi tambahan (PATH_KINDS).
   Nilai bawaan = perkiraan setengah lebar tipikal; pengguna bisa mengubahnya (disimpan di perangkat, sr_cls_eps). */
function netClsInfo(key) {
  if (key.startsWith('k:')) { const K = typeof PATH_KINDS !== 'undefined' && PATH_KINDS[key.slice(2)]; return K && K.eps ? { key, label: tr('Tambahan – ') + tr(K.label), osm: K.osm || '', width: K.width || '', eps: K.eps, color: K.color } : null; }
  const C = Geo.roadClass(key); return C ? { key, label: tr(C.label), osm: C.osm, width: C.width, eps: C.eps, color: C.color } : null;
}
function netLayerClsKey(L) { const c = Geo.layerClass(L); if (c) return c; if (L.added && typeof PATH_KINDS !== 'undefined' && PATH_KINDS[L.added] && PATH_KINDS[L.added].eps) return 'k:' + L.added; return ''; }
function netClsUser() { if (!NET.clsUser) { try { NET.clsUser = JSON.parse(localStorage.getItem('sr_cls_eps') || '{}') || {}; } catch (e) { NET.clsUser = {}; } } return NET.clsUser; }
function netClsEps(key) { const u = netClsUser()[key]; if (isFinite(u) && u >= 0) return +u; const I = netClsInfo(key); return I ? I.eps : NaN; }
function netSetClsEps(key, v) { const U = netClsUser(); if (isFinite(v) && v >= 0) U[key] = v; else delete U[key]; try { localStorage.setItem('sr_cls_eps', JSON.stringify(U)); } catch (e) { /* abaikan */ } }
/* simpangan per garis: lebar terukur OSM / 2  >  kelas jalan  >  nilai umum (−1) */
function netLineEps(D) {
  const n = D.segs.length >> 2, eps = new Float64Array(n).fill(-1), src = new Array(n).fill('');
  let any = false;
  const keyOfLid = new Map(); for (const L of S.layers) keyOfLid.set(L.id, netLayerClsKey(L));
  for (let i = 0; i < n; i++) {
    const w = S.osmW && S.osmW.size ? S.osmW.get(lineKey(D.segs, i)) : 0;
    if (w > 0) { eps[i] = w / 2; src[i] = 'w'; any = true; continue; }
    const k = keyOfLid.get(D.lid[i]) || '';
    if (k) { const e = netClsEps(k); if (isFinite(e)) { eps[i] = e; src[i] = k; any = true; } }
  }
  return { eps, src, any };
}

/* ---------- saran gabung titik semu (penanda oranye) ----------
   Titik semu = simpul tempat tepat 2 ujung garis bertemu tanpa garis lain (jalan berkelok yang dipotong-potong).
   Untuk setiap titik semu dihitung apakah titik itu hilang bila potongan segaris digabung (Geo.mergeChains,
   Douglas–Peucker, sama dengan perapian). Titik oranye penuh = ikut digabung; lingkaran oranye kosong = belokan
   nyata (menyimpang lebih dari simpangan maks.), tetap menjadi batas garis. */
function netMergeProbe() {
  NET.mp = null;
  const R = NET.R, D = NET.D;
  if (!R || !D || !R.N || R.N > 60000 || !R.pseudo) return null;
  const segs = D.segs, N = segs.length >> 2, jt = R.jt;
  const parent = new Int32Array(N); for (let i = 0; i < N; i++) parent[i] = i;
  const fixed = new Set(); for (let i = 0; i < N; i++) if (D.lev[i]) fixed.add(i);
  const { nodes } = Geo.endpointNodes(segs, jt);
  const E = [];
  for (const nd of nodes) {
    if (nd.ends.length !== 2) continue;
    const a = nd.ends[0] >> 1, b = nd.ends[1] >> 1;
    if (a === b || fixed.has(a) || fixed.has(b)) continue;
    E.push(nd.ends[0], nd.ends[1]);
  }
  const eps = netMergeEps(), LE = netLineEps(D);
  const arr = LE.any ? Float64Array.from(LE.eps, v => v >= 0 ? v : eps) : null;
  const ladder = LE.any ? null : NET_EPS_LADDER.map(e => ({ eps: e, n: Geo.mergeChains(segs, parent, jt, e, fixed).joined }));
  const r = Geo.mergeChains(segs, parent, jt, arr || eps, fixed);
  const ends = new Set(); for (let k = 0; k < r.segs.length; k += 2) ends.add(r.segs[k] + ',' + r.segs[k + 1]);
  const px = e => segs[4 * (e >> 1) + 2 * (e & 1)], py = e => segs[4 * (e >> 1) + 2 * (e & 1) + 1];
  const m = E.length >> 1, xs = new Float64Array(m), ys = new Float64Array(m), on = new Uint8Array(m);
  let n = 0;
  const byC = new Map(), bend = [];
  for (let j = 0; j < m; j++) {
    const e1 = E[2 * j], e2 = E[2 * j + 1];
    xs[j] = px(e1); ys[j] = py(e1);
    on[j] = !ends.has(px(e1) + ',' + py(e1)) && !ends.has(px(e2) + ',' + py(e2)) ? 1 : 0;
    n += on[j];
    // per kelas jalan (atau "lebar OSM" / "tanpa kelas"): aturan sama, hanya simpangannya yang berbeda
    const k = LE.src[e1 >> 1] || '', o = byC.get(k) || { total: 0, n: 0, lines: 0 }; o.total++; o.n += on[j]; byC.set(k, o);
    if (!on[j]) {
      const ax = px(e1 ^ 1), ay = py(e1 ^ 1), bx = px(e2 ^ 1), by = py(e2 ^ 1), L = Math.hypot(bx - ax, by - ay);
      if (L > 0) bend.push(Math.abs((bx - ax) * (ys[j] - ay) - (by - ay) * (xs[j] - ax)) / L);
    }
  }
  // kelas yang ada di data (walau tanpa titik semu) tetap ditampilkan di tabel
  for (let i = 0; i < N; i++) { const k = LE.src[i] || ''; const o = byC.get(k) || { total: 0, n: 0, lines: 0 }; o.lines++; byC.set(k, o); }
  bend.sort((a, b) => a - b);
  NET.mp = { eps, xs, ys, on, n, total: m, joined: r.joined, lines: r.parent.length, ladder, byC, cls: LE.any, bendMed: bend.length ? bend[bend.length >> 1] : NaN };
  return NET.mp;
}
/* tampilkan saran oranye: bila kotak "Gabungkan" dicentang, atau data as jalan dipakai untuk model Axial */
/* belokan nyata (titik semu yang TIDAK digabung) tidak ditandai secara bawaan (sejak 1.25.1): titik itu tetap
   tersambung ujung ke ujung, bukan masalah. Bisa ditampilkan abu-abu lewat centang (sr_net_bends = on). */
function netShowBends() { try { return localStorage.getItem('sr_net_bends') === 'on'; } catch (e) { return false; } }
function netMergeShow() { return !!(NET.mp && NET.R && ($('#netFixMerge').checked || NET.R.reasons.some(r => r.code === 'centre'))); }
/* tabel kelas jalan: padanan OSM, lebar tipikal (perkiraan), simpangan (bisa diubah), jumlah titik semu digabung */
function netClsTableHTML(M) {
  const u = S.units || 'satuan';
  const order = [...Geo.ROAD_CLASSES.map(c => c.k), ...(typeof PATH_KINDS !== 'undefined' ? Object.keys(PATH_KINDS).map(k => 'k:' + k) : []), 'w', ''];
  const rows = [...M.byC].sort((a, b) => order.indexOf(a[0]) - order.indexOf(b[0])).map(([k, o]) => {
    const cnt = `${fmtInt(o.n)} / ${fmtInt(o.total)}`;
    if (k === 'w') return `<tr><td colspan="2"><b>${tr('Lebar terukur dari OSM')}</b> <small>(${tr('tag width')}; ${fmtInt(o.lines)} ${tr('garis')})</small></td><td>${tr('½ lebar')}</td><td>${cnt}</td></tr>`;
    if (!k) return `<tr><td colspan="2"><b>${tr('Garis tanpa kelas jalan')}</b> <small>(${fmtInt(o.lines)} ${tr('garis')})</small></td><td>${fmtDec(M.eps)} ${escapeHtml(u)}</td><td>${cnt}</td></tr>`;
    const I = netClsInfo(k); if (!I) return '';
    const v = netClsEps(k), def = Math.abs(v - I.eps) < 1e-9;
    return `<tr><td><span class="netdot" style="background:${I.color}"></span><b>${escapeHtml(I.label)}</b>${I.osm ? `<br><small>OSM: ${escapeHtml(I.osm)}</small>` : ''}</td><td><small>± ${escapeHtml(I.width)} m</small></td><td><input type="text" inputmode="decimal" class="netclseps" data-cls="${escapeHtml(k)}" value="${fmtDec(v)}" title="${escapeHtml(tr('Simpangan maks. untuk kelas ini (bawaan') + ' ' + fmtDec(I.eps) + ' m)')}"${def ? '' : ' style="font-weight:600"'}></td><td>${cnt}</td></tr>`;
  }).join('');
  return `<table class="kvt netcls"><tr><th>${tr('Kelas jalan')}</th><th>${tr('Lebar tipikal*')}</th><th>${tr('Simpangan')}</th><th>${tr('Digabung')}</th></tr>${rows}</table>
    <p class="small">${tr('* Perkiraan aplikasi, bukan data OSM: tag highway di OSM menyatakan fungsi jalan, bukan lebarnya, dan padanan dengan fungsi jalan Indonesia juga perkiraan. Simpangan bawaan = sekitar setengah lebar tipikal. Ubah angkanya bila lebar jalan di lokasi Anda berbeda (mis. jalan 12 m → 6 m). Bila jalan punya tag width di OSM, setengah lebar terukur itu yang dipakai. Nilai yang dipakai tercatat di laporan.')}</p>`;
}
function netMergeHintHTML() {
  const M = NET.mp; if (!M) return '';
  const u = S.units || 'satuan', on = $('#netFixMerge').checked;
  const head = on
    ? `<b>${tr('Saran (oranye di peta)')}:</b> ${fmtInt(M.n)} ${tr('dari')} ${fmtInt(M.total)} ${tr('titik semu ikut digabung')} (${fmtInt(NET.R.N)} → ${fmtInt(M.lines)} ${tr('garis')}).`
    : `<b>${tr('Saran (oranye di peta)')}:</b> ${tr(`${fmtInt(M.n)} dari ${fmtInt(M.total)} titik semu bisa digabung. Centang "Gabungkan potongan segaris" lalu klik Terapkan untuk meluruskannya.`)}`;
  const kept = M.total - M.n;
  const bend = kept && isFinite(M.bendMed) ? `<p>${tr(`${fmtInt(kept)} titik semu tetap karena belokan jalan di sekitarnya lebih besar dari simpangan maks. (besar belokan setempat, nilai tengah: ${fmtDec(+M.bendMed.toPrecision(2))} ${u}).`)}</p>` : '';
  let body = '';
  if (M.cls) body = netClsTableHTML(M);
  else {
    const lad = M.ladder.map(o => `<button type="button" class="btn tiny${Math.abs(o.eps - M.eps) < 1e-9 ? ' on' : ''}" data-eps="${o.eps}">${fmtDec(o.eps)} ${escapeHtml(u)} → ${fmtInt(o.n)}</button>`).join(' ');
    body = `<p>${tr('Coba nilai (jumlah titik semu yang digabung):')}</p><div class="netlad">${lad}</div>
      <p>${tr('Nilai yang dianjurkan untuk analisis axial: sekitar setengah lebar jalan, yaitu 2–3 m untuk jalan lingkungan/gang dan 4–5 m untuk jalan besar. Dengan nilai ini garis lurus hasil gabungan tetap berada di dalam badan jalan. Nilai lebih besar meluruskan tikungan yang sebenarnya menghalangi pandangan. Untuk analisis segmen cukup 1 m supaya bentuk jalan tidak berubah.')}</p>`;
  }
  const none = M.n === 0 && M.total > 0
    ? `<p class="netok">✔ ${tr(`Tidak ada lagi titik semu yang bisa digabung dengan simpangan ini. Sisa ${fmtInt(M.total)} titik semu adalah belokan jalan yang tetap tersambung ujung ke ujung: bukan celah dan tidak perlu diperbaiki.`)}</p>` : '';
  const legend = `<p>${tr('Titik oranye = titik semu yang bisa digabung (saran). Belokan nyata tidak ditandai karena garisnya tetap tersambung.')}</p>`
    + `<label class="chk small"><input type="checkbox" id="netShowBends"${netShowBends() ? ' checked' : ''}> ${tr('Tampilkan juga belokan nyata (lingkaran abu-abu kecil)')}</label>`;
  /* tombol langsung di kotak saran: centang "Gabungkan" sering tergulir ke luar layar panel (1.29.1) */
  const now = !on && M.n > 0 ? `<p><button type="button" class="btn sm primary" id="netMergeNow">✔ ${tr('Centang & gabungkan sekarang')}</button></p>` : '';
  return `${none}<p>${head}</p>${now}${legend}${body}${bend}`;
}


/* ---------- panel ---------- */
function netOpen(from, R) {
  NET.from = from || NET.from || 'axial';
  const p = $('#netPanel'); p.hidden = false; NET.open = true;
  if (p.classList.contains('folded')) netPanelFold(false);   // dibuka lewat tombol "Periksa jaringan" → tampilkan isinya
  $('#netModel').value = netModelFor(NET.from);
  netSyncFixOpts();
  if (R && !netStale()) { NET.R = R; netRender(); requestDraw(); return; }
  netRunCheck(false);
}
function netClose() { $('#netPanel').hidden = true; NET.open = false; NET.prev = null; netCompSelect(-1); requestDraw(); }
function netSyncFixOpts() {
  const node = $('#netModel').value === 'node';
  $('#netFixCrossRow').hidden = !node; $('#netFixBridgeRow').hidden = node;
}
function netStatusHTML(R) {
  if (!R) return '';
  const st = { ok: ['ok', '✔ Siap dianalisis'], note: ['note', '⚠ Siap, dengan catatan'], bad: ['bad', '✖ Belum siap dianalisis'], empty: ['bad', '✖ Tidak ada garis'] }[R.status];
  const pct = v => fmtDec(Math.round(v * 1000) / 10) + '%';
  const li = R.reasons.map(r => {
    if (r.code === 'issues') return `<li class="bad">${fmtInt(r.n)} masalah gambar yang bisa dirapikan otomatis (daftar di bawah).</li>`;
    if (r.code === 'comps') return `<li class="${r.level}">Jaringan terpecah menjadi ${fmtInt(r.n)} kelompok yang tidak saling tersambung; ${pct(r.share)} panjang garis berada di luar kelompok utama. ${r.level === 'bad' ? 'Nilai global (mis. Integration Rn, NACH) antar-kelompok tidak sebanding.' : 'Kelompok kecil ini biasanya potongan di tepi area.'}</li>`;
    if (r.code === 'centre') {
      const M = NET.mp, u = S.units || 'satuan';
      let t = `${pct(r.share)} sambungan berupa titik semu (potongan jalan berkelok): ini data <b>as jalan</b>, bukan garis axial. Untuk data seperti ini pakai analisis <b>Segmen</b> (sumber "As jalan"), atau centang "Gabungkan potongan segaris" sebelum analisis axial.`;
      if (M && M.total) t += ' ' + (M.n
        ? tr(`${fmtInt(M.n)} dari ${fmtInt(M.total)} titik semu masih bisa diluruskan dengan simpangan ${fmtDec(M.eps)} ${u} (titik oranye di peta).`)
        : tr(`Semua ${fmtInt(M.total)} titik semu yang tersisa adalah belokan nyata (menyimpang lebih dari ${fmtDec(M.eps)} ${u}). Pada peta axial ini wajar: setiap belokan jalan menjadi garis axial baru, sama seperti bila digambar tangan. Garis-garisnya tetap tersambung ujung ke ujung.`));
      return `<li class="${M && M.total && !M.n ? 'info' : 'note'}">${t}</li>`;
    }
    if (r.code === 'edge') return `<li class="info">${fmtInt(r.n)} ujung buntu berada di batas area unduhan (efek tepi, bukan salah gambar).</li>`;
    if (r.code === 'empty') return '<li class="bad">Belum ada garis berperan Axial / As jalan.</li>';
    return '';
  }).join('');
  return `<div class="netbadge ${st[0]}">${tr(st[1])}</div>${li ? `<ul class="netreasons">${li}</ul>` : '<p class="small">Tidak ada celah, persilangan tanpa simpul, garis ganda, maupun kelompok terpisah.</p>'}`;
}
function netSummaryHTML(R) {
  const c = R.counts, u = S.units || 'satuan';
  const rows = [
    ['Garis diperiksa', fmtInt(R.N)],
    ['Model sambungan', tr(R.model === 'node' ? 'As jalan — tersambung di titik simpul' : 'Axial — tersambung bila bersilangan')],
    ['Jarak cari celah', fmtDec(R.snap) + ' ' + u],
    ['Kelompok (komponen)', fmtInt(R.comps.length)],
    ['Ujung buntu (bukan celah)', fmtInt(R.dead.total) + (R.dead.edge ? ` (${fmtInt(R.dead.edge)} ${tr('di batas area')})` : '')]
  ];
  for (const k of Object.keys(NET_TYPES)) if (c[k]) rows.push([NET_TYPES[k].t, fmtInt(c[k])]);
  return `<table class="kvt">${rows.map(r => `<tr><td>${tr(r[0])}</td><td>${escapeHtml(r[1])}</td></tr>`).join('')}</table><p class="muted small">Waktu periksa ${fmtDec(Math.round(R.ms || 0))} md.</p>`;
}
function netIssueText(o) {
  const u = S.units ? ' ' + S.units : '';
  if (o.type === 'gap') return `${o.d > 0 ? fmtDec(+o.d.toPrecision(3)) + u : tr('menempel')} · ${tr(NET_HOW[o.how] || '')}${o.comp ? tr(' · menghubungkan kelompok terpisah') : ''}`;
  if (o.type === 'dup') return tr('panjang') + ` ${fmtDec(+o.d.toPrecision(3))}${u}`;
  if (o.type === 'overlap') return tr('garis pendek') + ` ${fmtDec(+o.d.toPrecision(3))}${u}`;
  if (o.type === 'tiny') return tr('panjang') + ` ${fmtDec(+o.d.toPrecision(2))}${u}`;
  if (o.type === 'cross') return tr('jalan selevel bersilangan tanpa simpul');
  if (o.type === 'bridge') return tr('perlu unlink');
  return '';
}
function netListHTML(R) {
  if (!R.issues.length && R.comps.length < 2) return '';
  let h = '';
  const MAX = 150;
  for (const k of Object.keys(NET_TYPES)) {
    const arr = R.issues.map((o, i) => [o, i]).filter(([o]) => o.type === k);
    if (!arr.length) continue;
    h += `<h5><span class="netdot" style="background:${NET_TYPES[k].c}"></span>${tr(NET_TYPES[k].t)} (${fmtInt(arr.length)})</h5><ol class="netlist">`;
    for (const [o, i] of arr.slice(0, MAX)) h += `<li data-i="${i}" class="${NET.sel === i ? 'sel' : ''}"><input type="checkbox" data-k="${escapeHtml(o.key)}" ${NET.skip.has(o.key) ? '' : 'checked'} title="Centang = ikut dirapikan"><span>${escapeHtml(netIssueText(o))}</span></li>`;
    h += '</ol>';
    if (arr.length > MAX) h += `<p class="muted small">… dan ${fmtInt(arr.length - MAX)} lainnya (tetap ikut dirapikan bila jenisnya dicentang di bawah).</p>`;
  }
  if (R.comps.length > 1) {
    const u = S.units ? ' ' + S.units : '';
    h += `<h5>${tr('Kelompok terpisah')} (${fmtInt(R.comps.length)})</h5><ol class="netlist comps">`;
    R.comps.slice(0, 60).forEach((c, k) => {
      const col = k ? NET_COMP_COLORS[(k - 1) % NET_COMP_COLORS.length] : '#2f6fe0';
      h += `<li data-c="${k}" class="${NET.csel === k ? 'sel' : ''}" title="${tr('Klik = garis kelompok ini berpendar oranye (tampilan peta tetap). Klik lagi = matikan. Klik ganda = perbesar ke kelompok.')}"><span class="netdot" style="background:${col}"></span><span>${k ? tr('Kelompok') + ' ' + (k + 1) : tr('Kelompok utama')}: ${fmtInt(c.n)} ${tr('garis')}, ${fmtDec(+c.len.toPrecision(3))}${u}${k ? (c.gap ? tr(' · jarak ke utama') + ` ${fmtDec(+c.gap.d.toPrecision(3))}${u}` : tr(' · jauh dari kelompok utama')) : ''}</span></li>`;
    });
    h += '</ol>';
    if (R.comps.length > 60) h += `<p class="muted small">… dan ${fmtInt(R.comps.length - 60)} kelompok lainnya.</p>`;
  }
  return h;
}
function netRender() {
  if (!$('#netPanel') || $('#netPanel').hidden) return;
  const R = NET.R;
  $('#netStatus').innerHTML = R ? netStatusHTML(R) : '<p class="muted small">Klik "Periksa" untuk memeriksa garis Axial / As jalan.</p>';
  $('#netSummary').innerHTML = R && R.N ? netSummaryHTML(R) : '';
  $('#netList').innerHTML = R && R.N ? netListHTML(R) : '';
  $('#netFix').hidden = !(R && R.N);
  $('#netPrevInfo').innerHTML = NET.prev ? netPrevHTML(NET.prev) : '';
  const mh = $('#netMergeHint'); if (mh) { const h = R && R.N && NET.mp && $('#netModel').value === 'axial' || ($('#netFixMerge').checked && NET.mp) ? netMergeHintHTML() : ''; mh.innerHTML = h; mh.hidden = !h; }
  $('#netApply').disabled = !(R && R.N);
  $('#netUndo').hidden = !S.undo.some(u => u.type === 'netfix');
}

/* ---------- pilihan perapian ---------- */
function netChoices() {
  const g = id => $('#' + id).checked;
  let merge = -1;
  let LE = null, clsEps;
  if (g('netFixMerge')) {
    merge = netMergeEps();
    if (NET.D) { LE = netLineEps(NET.D); if (LE.any) { clsEps = {}; LE.src.forEach(k => { if (k && clsEps[k] === undefined) clsEps[k] = k === 'w' ? 'width/2' : netClsEps(k); }); } else LE = null; }
  }
  const ch = { tiny: g('netFixTiny'), dup: g('netFixDup'), overlap: g('netFixDup'), gap: g('netFixGap'), cross: g('netFixCross'), bridge: g('netFixBridge'), comps: $('#netComps').value, merge, clsEps, skip: new Set(NET.skip) };
  // larik simpangan per garis: tidak ikut JSON/log (bisa puluhan ribu angka); tabel per kelas (clsEps) yang dicatat
  if (LE) Object.defineProperty(ch, 'mergeEps', { value: LE.eps, enumerable: false });
  return ch;
}
function netRepairNow() {
  if (!NET.R || netStale()) netRunCheck(true);
  const R = NET.R; if (!R || !R.N) return null;
  const ch = netChoices();
  const t0 = performance.now();
  const P = Geo.netRepair(NET.D.segs, netOpts(NET.D, NET.model, R.snap), ch);
  P.ms = performance.now() - t0; P.ch = ch;
  // garis asli yang tidak muncul utuh lagi di hasil (diganti/diluruskan/dipotong/dihapus) → oranye di pratinjau
  const outK = new Set(); for (let i = 0; i < P.segs.length / 4; i++) outK.add(lineKey(P.segs, i));
  const ends = new Set(); for (let k = 0; k < P.segs.length; k += 2) ends.add(P.segs[k] + ',' + P.segs[k + 1]);
  P.gone = []; for (let i = 0; i < NET.D.segs.length / 4; i++) if (!outK.has(lineKey(NET.D.segs, i))) P.gone.push(i);
  P.goneNodes = [];
  if (NET.mp && ch.merge >= 0) for (let j = 0; j < NET.mp.total; j++) if (!ends.has(NET.mp.xs[j] + ',' + NET.mp.ys[j])) P.goneNodes.push(j);
  NET.prev = P; NET.prevSig = NET.sig + JSON.stringify(Object.assign({}, ch, { skip: [...ch.skip] }));
  return P;
}
function netChangeCounts(P) { const c = {}; for (const x of P.changes) c[x.type] = (c[x.type] || 0) + (x.type === 'merge' ? x.n : 1); return c; }
const NET_CH_TXT = { tiny: 'garis ≈ 0 dihapus', dup: 'garis ganda dihapus', overlap: 'garis tumpang tindih dipangkas', gap: 'celah disambung', cross: 'persilangan diberi titik sambung', bridge: 'jembatan/terowongan di-unlink', compLinked: 'kelompok disambung (garis baru)', compRemoved: 'kelompok kecil dihapus', merge: 'potongan segaris digabung' };
function netPrevHTML(P) {
  const c = netChangeCounts(P), A = P.after;
  const items = Object.keys(c).map(k => `<li>${fmtInt(c[k])} ${tr(NET_CH_TXT[k] || k)}</li>`).join('') || `<li>${tr('Tidak ada yang perlu diubah.')}</li>`;
  const st = tr({ ok: 'Siap dianalisis', note: 'Siap, dengan catatan', bad: 'Belum siap' }[A.status] || A.status);
  return `<div class="netprev"><b>Pratinjau</b> (${tr('garis hijau = hasil; oranye = garis asli yang diganti, mis. potongan berkelok yang diluruskan; titik oranye = titik semu yang hilang; merah = dihapus/dipindah')}):<ul>${items}</ul>
    <p>Setelah dirapikan: <b>${st}</b> · ${fmtInt(A.N)} garis · ${fmtInt(A.comps.length)} kelompok${Object.keys(A.counts).length ? ' · sisa temuan ' + Object.entries(A.counts).map(([k, v]) => tr(NET_TYPES[k].t).split(':')[0].toLowerCase() + ' ' + fmtInt(v)).join(', ') : ''}.</p></div>`;
}
function netPreview() {
  const P = netRepairNow(); if (!P) return;
  netRender(); requestDraw();
  const nCh = Object.values(netChangeCounts(P)).reduce((a, b) => a + b, 0);
  toast(`Pratinjau: ${fmtInt(nCh)} perubahan. Periksa di peta, lalu klik "Terapkan".`, 'ok', 6000);
}
/* tulis hasil ke layer baru; layer asli → Abaikan + disembunyikan (bisa dikembalikan dengan Ctrl+Z) */
/* Terapkan ditekan tanpa centang gabung, padahal ada titik semu yang bisa digabung → tawarkan langsung */
async function netAskMerge(M) {
  const kept = M.total - M.n;
  const v = await ask(tr('Gabungkan potongan segaris?'),
    `<p>${tr(`Belum ada perbaikan yang dipilih, jadi peta belum berubah. Masih ada ${fmtInt(M.n)} dari ${fmtInt(M.total)} titik semu (titik oranye di peta) yang bisa digabung, tetapi pilihan "Gabungkan potongan segaris" belum dicentang.`)}</p>`
    + (kept > 0 ? `<p>${tr(`Sisa ${fmtInt(kept)} titik semu adalah belokan jalan yang tetap tersambung, bukan celah.`)}</p>` : '')
    + `<p>${tr('Centang pilihan itu dan gabungkan sekarang? Hasilnya bisa dibatalkan dengan "Batalkan perapian" atau Ctrl+Z.')}</p>`,
    [{ label: tr('Batal'), value: null }, { label: tr('Centang & gabungkan'), value: 'merge', kind: 'primary' }]);
  if (v !== 'merge') return;
  const cb = $('#netFixMerge'); cb.checked = true; cb.onchange && cb.onchange();
  netApply();
}

function netApply() {
  if (S.busy) { toast('Masih ada proses berjalan.', 'warn'); return; }
  const tApply = performance.now();   // durasi untuk log aplikasi
  const ch = netChoices();
  const want = NET.sig + JSON.stringify(Object.assign({}, ch, { skip: [...ch.skip] }));
  const P = NET.prev && NET.prevSig === want && !netStale() ? NET.prev : netRepairNow();
  if (!P) return;
  if (!P.changes.length) {
    const M = NET.mp, cb = $('#netFixMerge');
    /* centang "Gabungkan potongan segaris" mati padahal masih ada saran oranye: jangan bilang "tidak ada yang perlu dirapikan" */
    if (M && M.n > 0 && cb && !cb.checked && $('#netModel').value === 'axial') { netAskMerge(M); return; }
    const kept = M ? M.total - (cb && cb.checked ? M.n : 0) : 0;
    toast(tr('Tidak ada yang perlu dirapikan dengan pilihan ini.') + (kept > 0 ? ' ' + tr(`Sisa ${fmtInt(kept)} titik semu adalah belokan jalan yang tetap tersambung, bukan celah.`) : ''), 'ok', 9000);
    return;
  }
  const D = NET.D;
  const before = S.layers.map(L => ({ id: L.id, role: L.role, visible: L.visible }));
  const linksBefore = S.links.slice();
  const oldKeys = new Set(); for (let i = 0; i < D.segs.length / 4; i++) oldKeys.add(lineKey(D.segs, i));
  const byLid = new Map(), conn = [];
  for (let k = 0; k < P.src.length; k++) {
    const q = [P.segs[4 * k], P.segs[4 * k + 1], P.segs[4 * k + 2], P.segs[4 * k + 3]];
    if (P.src[k] < 0) { conn.push(...q); continue; }
    const lid = D.lid[P.src[k]]; if (!byLid.has(lid)) byLid.set(lid, []); byLid.get(lid).push(...q);
  }
  const added = [], srcLayers = [...new Set(D.lid)].map(id => S.layers.find(l => l.id === id));
  for (const L of srcLayers) {
    const segs = byLid.get(L.id) || [];
    if (segs.length) {
      const N = addLayer(L.name.replace(/ \(rapi\)$/, '') + ' (rapi)', segs, 'axial', L.color);
      if (L.osm) N.osm = true; if (Geo.layerLevel(L)) N.level = Geo.layerLevel(L);
      if (Geo.layerClass(L)) N.cls = Geo.layerClass(L);
      if (L.added) { N.added = L.added; N.addedSrc = L.addedSrc; N.addedTime = L.addedTime; N.splitPts = L.splitPts; }   // garis sirkulasi tambahan (app21) tetap ditandai
      // urutan layer: tepat setelah layer asal
      S.layers.splice(S.layers.indexOf(N), 1); S.layers.splice(S.layers.indexOf(L) + 1, 0, N);
      added.push(N.id);
    }
    L.role = 'ignore'; L.visible = false;
  }
  // lebar terukur OSM (tag width) ikut ke garis hasil
  if (S.osmW && S.osmW.size) for (let k = 0; k < P.src.length; k++) { if (P.src[k] < 0) continue; const w = S.osmW.get(lineKey(D.segs, P.src[k])); if (w) S.osmW.set(lineKey(P.segs, k), w); }
  if (conn.length) { const N = addLayer('SAMBUNGAN (rapi)', conn, 'axial', '#20c997'); added.push(N.id); }
  // link/unlink: yang merujuk garis lama diganti dengan hasil perapian (pada potongan yang tepat)
  S.links = S.links.filter(l => !(oldKeys.has(l.a) || oldKeys.has(l.b)));
  for (const [p, q, x, y] of P.unlinks) S.links.push({ type: 'unlink', a: lineKey(P.segs, p), b: lineKey(P.segs, q), x, y });
  for (const [p, q] of P.links) S.links.push({ type: 'link', a: lineKey(P.segs, p), b: lineKey(P.segs, q) });
  S.undo.push({ type: 'netfix', before, added, linksBefore });
  const cc = netChangeCounts(P);
  logRun('netfix', { model: P.before.model, snap: P.before.snap, tol: P.before.tol, choices: Object.assign({}, P.ch, { skip: P.ch.skip.size }), changes: cc, before: netSummary(P.before), after: netSummary(P.after), mergeInfo: P.mergeInfo || null, ms: Math.round(performance.now() - tApply) });
  geometryChanged('axial', true);
  NET.prev = null;
  netRunCheck(true);
  refreshAll();
  toast(`Jaringan dirapikan: ${Object.keys(cc).map(k => fmtInt(cc[k]) + ' ' + tr(NET_CH_TXT[k])).join(', ')}. Layer asli disembunyikan (peran Abaikan); Ctrl+Z untuk membatalkan.`, 'ok', 12000);
}
function netUndo(u) {
  for (const id of u.added) { const k = S.layers.findIndex(l => l.id === id); if (k >= 0) S.layers.splice(k, 1); }
  for (const b of u.before) { const L = S.layers.find(l => l.id === b.id); if (L) { L.role = b.role; L.visible = b.visible; } }
  S.links = u.linksBefore.slice();
  geometryChanged('axial', true);
  if (NET.open) netRunCheck(true);
}

/* ---------- navigasi ke temuan ---------- */
function netZoomTo(x0, y0, x1, y1) {
  const w = Math.max(x1 - x0, 1e-9), h = Math.max(y1 - y0, 1e-9);
  const minW = NET.R ? Math.max(NET.R.snap * 12, NET.R.diag / 200) : 40;
  const W = Math.max(w * 1.3, minW), H = Math.max(h * 1.3, minW);
  S.view.cx = (x0 + x1) / 2; S.view.cy = (y0 + y1) / 2;
  S.view.k = Math.min((CW - 420) / W, (CH - 80) / H) || S.view.k;
  if (S.active === 'vga') setActive('plan');
  requestDraw();
}
/* Kelompok terpisah: pilih tanpa mengubah tampilan peta; garisnya berpendar oranye terus-menerus
   sampai dipilih kelompok lain, diklik lagi, atau panel ditutup. */
function netCompSelect(k) {
  NET.csel = (NET.R && k >= 0 && k < NET.R.comps.length) ? k : -1;
  $$('#netList li[data-c]').forEach(li => li.classList.toggle('sel', +li.dataset.c === NET.csel));
  if (NET.csel >= 0) {
    const c = NET.R.comps[NET.csel];
    status(`${NET.csel ? tr('Kelompok') + ' ' + (NET.csel + 1) : tr('Kelompok utama')}: ${fmtInt(c.n)} ${tr('garis')} — ${tr('garisnya berpendar oranye; perbesar peta untuk memeriksa sambungannya.')}`);
    netGlowStart();
  } else netGlowStop();
  requestDraw();
}
function netGlowStart() {
  if (NET.glowRaf) return;
  let last = 0;
  const step = (t) => {
    if (NET.csel < 0 || !NET.open) { NET.glowRaf = 0; requestDraw(); return; }
    NET.glowRaf = requestAnimationFrame(step);
    if (t - last < 40) return; /* sekitar 25 gambar per detik cukup untuk denyut halus */
    last = t; NET.glowT = t; requestDraw();
  };
  NET.glowRaf = requestAnimationFrame(step);
}
function netGlowStop() { if (NET.glowRaf) cancelAnimationFrame(NET.glowRaf); NET.glowRaf = 0; }
function netGlowDraw(g, T) {
  const R = NET.R, s = NET.D.segs, c = NET.csel;
  const a = 0.5 + 0.5 * Math.sin((NET.glowT || performance.now()) / 1000 * 2 * Math.PI / 1.2);
  g.beginPath();
  for (let i = 0; i < R.N; i++) if (R.comp[i] === c) { g.moveTo(T.X(s[4 * i]), T.Y(s[4 * i + 1])); g.lineTo(T.X(s[4 * i + 2]), T.Y(s[4 * i + 3])); }
  g.strokeStyle = '#ff8c00';
  g.globalAlpha = 0.18 + 0.3 * a; g.lineWidth = 12 + 10 * a; g.stroke();
  g.globalAlpha = 0.45 + 0.35 * a; g.lineWidth = 6 + 3 * a; g.stroke();
  g.globalAlpha = 1; g.strokeStyle = '#ffb347'; g.lineWidth = 2.5; g.stroke();
  /* kelompok yang sangat kecil di layar: lingkaran berdenyut agar tetap mudah ditemukan */
  const b = R.comps[c].bbox, X0 = T.X(b[0]), X1 = T.X(b[2]), Y0 = T.Y(b[1]), Y1 = T.Y(b[3]);
  const ext = Math.max(Math.abs(X1 - X0), Math.abs(Y1 - Y0));
  if (ext < 40) {
    g.globalAlpha = 0.35 + 0.5 * a; g.strokeStyle = '#ff8c00'; g.lineWidth = 3;
    g.beginPath(); g.arc((X0 + X1) / 2, (Y0 + Y1) / 2, 18 + 10 * a, 0, 2 * Math.PI); g.stroke();
    g.globalAlpha = 1;
  }
}
function netPick(i) {
  const o = NET.R && NET.R.issues[i]; if (!o) return;
  NET.sel = i;
  const xs = [o.x, o.tx === undefined ? o.x : o.tx], ys = [o.y, o.ty === undefined ? o.y : o.ty];
  netZoomTo(Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys));
  $$('#netList li').forEach(li => li.classList.toggle('sel', +li.dataset.i === i));
  status(tr(NET_TYPES[o.type].t) + ' — ' + netIssueText(o));
}

/* ---------- gambar penanda di peta ---------- */
function netDraw(g, T, exporting) {
  if (exporting || !NET.open || !NET.R || !NET.D || S.active === 'vga') return;
  const R = NET.R, s = NET.D.segs;
  if (s.length !== R.N * 4) return;
  g.save(); g.lineCap = 'round';
  // kelompok terpisah (selain utama) diberi warna tebal
  if (R.comps.length > 1) {
    g.lineWidth = 4; g.globalAlpha = 0.85;
    const nc = Math.min(R.comps.length, 400);
    for (let c = 1; c < nc; c++) {
      g.strokeStyle = NET_COMP_COLORS[(c - 1) % NET_COMP_COLORS.length]; g.beginPath();
      for (let i = 0; i < R.N; i++) if (R.comp[i] === c) { g.moveTo(T.X(s[4 * i]), T.Y(s[4 * i + 1])); g.lineTo(T.X(s[4 * i + 2]), T.Y(s[4 * i + 3])); }
      g.stroke();
    }
    g.globalAlpha = 1;
  }
  if (NET.csel >= 0 && NET.csel < R.comps.length) netGlowDraw(g, T);
  // pratinjau perapian
  if (NET.prev) {
    const P = NET.prev, ps = P.segs;
    if (P.gone && P.gone.length) {
      g.strokeStyle = '#f76707'; g.lineWidth = 4; g.globalAlpha = 0.9; g.setLineDash([7, 4]); g.beginPath();
      for (const i of P.gone) { g.moveTo(T.X(s[4 * i]), T.Y(s[4 * i + 1])); g.lineTo(T.X(s[4 * i + 2]), T.Y(s[4 * i + 3])); }
      g.stroke(); g.setLineDash([]); g.globalAlpha = 1;
    }
    g.strokeStyle = '#2b8a3e'; g.lineWidth = 2.2; g.globalAlpha = 0.9; g.beginPath();
    for (let k = 0; k < ps.length; k += 4) { g.moveTo(T.X(ps[k]), T.Y(ps[k + 1])); g.lineTo(T.X(ps[k + 2]), T.Y(ps[k + 3])); }
    g.stroke(); g.globalAlpha = 1;
    if (P.goneNodes && P.goneNodes.length && NET.mp) {
      g.fillStyle = '#f76707'; g.strokeStyle = '#fff'; g.lineWidth = 1.2;
      for (const j of P.goneNodes) { const X = T.X(NET.mp.xs[j]), Y = T.Y(NET.mp.ys[j]); if (X < -9 || Y < -9 || X > T.W + 9 || Y > T.H + 9) continue; g.beginPath(); g.arc(X, Y, 4, 0, 2 * Math.PI); g.fill(); g.stroke(); }
    }
    for (const c of P.changes) {
      if (!isFinite(c.x)) continue;
      const X = T.X(c.x), Y = T.Y(c.y);
      if (X < -20 || Y < -20 || X > T.W + 20 || Y > T.H + 20) continue;
      g.strokeStyle = /tiny|dup|compRemoved/.test(c.type) ? '#e03131' : '#2b8a3e'; g.lineWidth = 2;
      g.beginPath(); g.arc(X, Y, 6, 0, 2 * Math.PI); g.stroke();
      if (c.tx !== undefined) { g.setLineDash([3, 3]); g.strokeStyle = '#e03131'; g.beginPath(); g.moveTo(X, Y); g.lineTo(T.X(c.tx), T.Y(c.ty)); g.stroke(); g.setLineDash([]); }
    }
    g.restore(); return;
  }
  // saran gabung: titik semu (oranye penuh = ikut digabung, lingkaran kosong = belokan nyata yang tetap)
  if (netMergeShow()) {
    const M = NET.mp, bends = netShowBends();
    g.lineWidth = 1.2;
    for (let j = 0; j < M.total; j++) {
      if (!M.on[j] && !bends) continue;
      const X = T.X(M.xs[j]), Y = T.Y(M.ys[j]);
      if (X < -9 || Y < -9 || X > T.W + 9 || Y > T.H + 9) continue;
      if (M.on[j]) { g.beginPath(); g.arc(X, Y, 4, 0, 2 * Math.PI); g.fillStyle = '#f76707'; g.strokeStyle = '#fff'; g.globalAlpha = 1; g.fill(); g.stroke(); }
      else { g.beginPath(); g.arc(X, Y, 2.5, 0, 2 * Math.PI); g.strokeStyle = '#adb5bd'; g.globalAlpha = 0.6; g.stroke(); }
    }
    g.globalAlpha = 1;
  }
  // temuan
  R.issues.forEach((o, i) => {
    const X = T.X(o.x), Y = T.Y(o.y);
    if (X < -30 || Y < -30 || X > T.W + 30 || Y > T.H + 30) return;
    const col = NET_TYPES[o.type].c, on = !NET.skip.has(o.key);
    g.globalAlpha = on ? 1 : 0.35;
    if (o.tx !== undefined) { g.strokeStyle = col; g.lineWidth = 2.5; g.setLineDash([4, 3]); g.beginPath(); g.moveTo(X, Y); g.lineTo(T.X(o.tx), T.Y(o.ty)); g.stroke(); g.setLineDash([]); }
    g.strokeStyle = col; g.lineWidth = i === NET.sel ? 3.5 : 2;
    g.beginPath(); g.arc(X, Y, i === NET.sel ? 11 : 7, 0, 2 * Math.PI); g.stroke();
    if (o.tx !== undefined) { g.fillStyle = col; g.beginPath(); g.arc(T.X(o.tx), T.Y(o.ty), 3, 0, 2 * Math.PI); g.fill(); }
  });
  g.globalAlpha = 1; g.restore();
}

/* ---------- pemeriksaan otomatis sebelum analisis ---------- */
function netAutoOn() { try { return localStorage.getItem('sr_netguard') !== 'off'; } catch (e) { return true; } }
async function netGuard(kind) {
  if (!netAutoOn()) return true;
  const D = netCollect(); const n = D.segs.length / 4;
  if (!n || n > 60000) return true;
  const model = netModelFor(kind), snap = netSnap(D.segs);
  const sig = netSigNow(D, model, snap);
  if (NET.ack === sig) return true;
  const R = Geo.netCheck(D.segs, netOpts(D, model, snap));
  if (R.status !== 'bad') return true;
  const parts = [];
  if (R.issues.length) parts.push(`<li>${fmtInt(R.issues.length)} masalah gambar (${Object.entries(R.counts).map(([k, v]) => tr(NET_TYPES[k].t).split(':')[0].toLowerCase() + ' ' + fmtInt(v)).join(', ')})</li>`);
  if (R.comps.length > 1) parts.push(`<li>jaringan terpecah menjadi ${fmtInt(R.comps.length)} kelompok yang tidak saling tersambung</li>`);
  const v = await ask('Data jaringan belum siap dianalisis', `<p>Pemeriksaan otomatis menemukan:</p><ul>${parts.join('')}</ul><p>Bila gambar salah, hasil analisis juga salah walau rumusnya benar. Periksa dan rapikan dulu, atau tetap jalankan bila Anda yakin datanya memang begitu (keputusan dan alasannya dicatat di laporan).</p><label class="chk small"><input type="checkbox" id="netGuardOff"> Jangan periksa otomatis lagi di perangkat ini (tombol "Periksa jaringan" tetap ada)</label>`,
    [{ label: 'Batal', value: null }, { label: 'Tetap jalankan', value: 'run' }, { label: 'Periksa & rapikan', value: 'open', kind: 'primary' }]);
  if ($('#netGuardOff') && $('#netGuardOff').checked) { try { localStorage.setItem('sr_netguard', 'off'); } catch (e) { /* abaikan */ } }
  if (v === 'open') { netOpen(kind, null); return false; }
  if (v === 'run') { NET.ack = sig; logRun('netcheck', Object.assign(netSummary(R), { ack: true, kind })); return true; }
  return false;
}
/* setelah sisip OSM: periksa langsung dan buka panel bila belum siap */
function netAfterOsm() {
  if (!netAutoOn() || !netCollect().segs.length) return;
  const el = $('#netSnap'); if (el) el.dataset.user = '';
  setTimeout(() => {
    const D = netCollect(); if (!D.segs.length) return;
    const R = Geo.netCheck(D.segs, netOpts(D, netModelFor('seg'), netSnap(D.segs)));
    if (R.status === 'bad') { netOpen('seg', null); toast('Data jalan OSM belum siap dianalisis: lihat panel "Periksa & rapikan jaringan" di kanan.', 'warn', 9000); }
    else status(R.status === 'ok' ? 'Pemeriksaan jaringan OSM: siap dianalisis.' : 'Pemeriksaan jaringan OSM: siap, dengan catatan (Alat → Periksa & rapikan jaringan garis).');
  }, 600);
}

/* ---------- CSV daftar temuan ---------- */
function netCSV() {
  const R = NET.R; if (!R) return;
  const geo = S.geoRef ? S.geoRef.origin : null;
  const ll = (x, y) => { if (!geo) return ['', '']; const k = 180 / Math.PI, lat = geo[1] + y / Geo.R_EARTH * k, lon = geo[0] + x / (Geo.R_EARTH * Math.cos(geo[1] / k)) * k; return [lat.toFixed(7), lon.toFixed(7)]; };
  const rows = [['no', 'jenis', 'keterangan', 'x', 'y', 'lat', 'lon', 'x_sasaran', 'y_sasaran', 'jarak', 'dirapikan']];
  R.issues.forEach((o, i) => rows.push([i + 1, o.type, netIssueText(o), o.x, o.y, ...ll(o.x, o.y), o.tx === undefined ? '' : o.tx, o.ty === undefined ? '' : o.ty, o.d === undefined ? '' : o.d, NET.skip.has(o.key) ? 'tidak' : 'ya']));
  R.comps.forEach((c, k) => { if (k) rows.push(['K' + (k + 1), 'kelompok', `${c.n} garis, panjang ${c.len.toFixed(2)}`, (c.bbox[0] + c.bbox[2]) / 2, (c.bbox[1] + c.bbox[3]) / 2, ...ll((c.bbox[0] + c.bbox[2]) / 2, (c.bbox[1] + c.bbox[3]) / 2), c.gap ? c.gap.tx : '', c.gap ? c.gap.ty : '', c.gap ? c.gap.d : '', '']); });
  const head = `# ${APP_NAME} ${APP_VERSION} — pemeriksaan jaringan; model ${R.model}; jarak cari celah ${R.snap}; toleransi ${R.tol}; status ${R.status}; ${new Date().toISOString()}`;
  download(baseName() + '_periksa_jaringan.csv', head + '\n' + rows.map(r => r.map(v => typeof v === 'number' ? +v.toPrecision(10) : '"' + String(v).replace(/"/g, '""') + '"').join(',')).join('\n'), 'text/csv');
}

/* ---------- bab laporan ---------- */
function rpSecNet(o) {
  const checks = (S.runs || []).filter(r => r.type === 'netcheck' || r.type === 'netfix');
  const D = netCollect();
  if (!D.segs.length && !checks.length) return '';
  const lastSeg = rpLastRun('seg'), lastAx = rpLastRun('axial');
  const model = lastSeg && (!lastAx || lastSeg.time > lastAx.time) ? (lastSeg.src === 'centre' && !lastSeg.split ? 'node' : 'axial') : 'axial';
  const snap = netSnap(D.segs);
  const R = D.segs.length ? Geo.netCheck(D.segs, netOpts(D, model, snap)) : null;
  const fix = (S.runs || []).filter(r => r.type === 'netfix').pop();
  const ack = (S.runs || []).filter(r => r.type === 'netcheck' && r.ack).pop();
  const pc = v => rpN(v * 100, 1) + '%';
  let h = rpH1(RL('Kesiapan data jaringan', 'Network data readiness'));
  h += `<p>${RL('Garis axial / as jalan diperiksa topologinya sebelum analisis, karena gambar yang salah (garis yang tidak bersentuhan, garis ganda, jembatan yang dianggap simpang) menghasilkan nilai yang salah walau rumusnya benar. depthmapX tidak memeriksa hal ini. Pemeriksaan memakai model sambungan yang sama dengan analisis:',
    'Axial / road-centre lines were checked for topological errors before analysis, because a wrong drawing (lines that fail to touch, duplicate lines, bridges treated as junctions) yields wrong values even with correct formulas. depthmapX does not check this. The check uses the same connection model as the analysis:')} <b>${model === 'node' ? RL('as jalan — tersambung hanya di titik simpul bersama (Turner 2007)', 'road-centre — connected only at shared nodes (Turner 2007)') : RL('axial — tersambung bila bersilangan/bersentuhan (Hillier & Hanson 1984)', 'axial — connected where lines cross/touch (Hillier & Hanson 1984)')}</b>. ${RL(`Jarak cari celah ${rpN(snap)} ${S.units || 'satuan'}; toleransi sambungan ${rpN(netTol())}.`, `Gap search distance ${rpN(snap)} ${S.units || 'units'}; connection tolerance ${rpN(netTol())}.`)}</p>`;
  const row = (lab, f) => [lab, fix ? f(fix.before) : '', R ? f(netSummary(R)) : '–'];
  const cnt = k => s => rpInt((s.counts || {})[k] || 0);
  const rows = [
    row(RL('Jumlah garis', 'Lines'), s => rpInt(s.N)),
    row(RL('Kelompok (komponen)', 'Components'), s => rpInt(s.comps)),
    row(RL('Panjang di luar kelompok utama', 'Length outside main component'), s => pc(s.frag || 0)),
    row(RL('Celah (ujung hampir menyentuh)', 'Gaps (near-miss ends)'), cnt('gap')),
    row(RL('Persilangan tanpa simpul', 'Crossings without node'), cnt('cross')),
    row(RL('Jembatan/terowongan tersambung', 'Bridges/tunnels connected'), cnt('bridge')),
    row(RL('Garis ganda / tumpang tindih', 'Duplicate / overlapping'), s => rpInt(((s.counts || {}).dup || 0) + ((s.counts || {}).overlap || 0))),
    row(RL('Garis ≈ 0', 'Zero-length lines'), cnt('tiny')),
    row(RL('Ujung buntu (di batas area)', 'Dead ends (at boundary)'), s => rpInt(s.dead) + (s.edge ? ` (${rpInt(s.edge)})` : '')),
    row(RL('Status', 'Status'), s => ({ ok: RL('siap', 'ready'), note: RL('siap dengan catatan', 'ready with notes'), bad: RL('belum siap', 'not ready') })[s.status] || s.status)
  ];
  h += rpTable([RL('Pemeriksaan', 'Check'), fix ? RL('Sebelum dirapikan', 'Before repair') : '', RL('Data saat ini', 'Current data')].filter((x, k) => k !== 1 || fix), fix ? rows : rows.map(r => [r[0], r[2]]), RL('Hasil pemeriksaan topologi jaringan garis.', 'Topological check of the line network.'), { cls: 'small' });
  if (fix) {
    const c = fix.changes || {};
    h += `<p>${RL('Perapian otomatis yang diterapkan', 'Automatic repairs applied')} (${new Date(fix.time).toLocaleString(rpLoc(), { dateStyle: 'short', timeStyle: 'short' })}): ${Object.keys(c).map(k => rpInt(c[k]) + ' ' + RL(NET_CH_TXT[k] || k, { tiny: 'zero-length lines removed', dup: 'duplicate lines removed', overlap: 'overlapping lines trimmed', gap: 'gaps closed', cross: 'crossings given a junction node', bridge: 'bridges/tunnels unlinked', compLinked: 'components linked (new line)', compRemoved: 'small components removed', merge: 'collinear pieces merged' }[k] || k)).join('; ') || '–'}. ${RL('Celah hanya ditutup bila jaraknya ≤ jarak cari celah: garis diperpanjang searah garis sampai mengenai garis lain, atau disambung ke titik terdekat; aplikasi tidak menambah jalan yang tidak ada di data. Layer asli disimpan (peran Abaikan).', 'Gaps were closed only when shorter than the search distance: the line was extended along its direction until it met another line, or snapped to the nearest point; no streets absent from the data were added. Original layers were kept (role Ignore).')}</p>`;
    const chx = fix.choices || {};
    if (chx.merge >= 0 && fix.mergeInfo) {
      const ce = chx.clsEps || {}, uu = S.units || 'm';
      const parts = Object.keys(ce).map(k => k === 'w' ? RL('jalan dengan tag OSM width: setengah lebar terukur', 'streets with an OSM width tag: half the measured width') : (() => { const I = netClsInfo(k); return I ? `${escapeHtml(I.label)}${I.osm ? ' (OSM ' + escapeHtml(I.osm) + ')' : ''} ${rpN(+ce[k], 2)} ${escapeHtml(uu)}` : ''; })()).filter(Boolean);
      h += `<p>${RL('Potongan jalan segaris digabung dengan penyederhanaan Douglas–Peucker (Geo.mergeChains): titik sambung semu dibuang bila menyimpang tidak lebih dari simpangan maks.', 'Collinear street pieces were merged with Douglas–Peucker simplification (Geo.mergeChains): pseudo-nodes were removed when they deviated no more than the max. deviation')} (${rpInt(fix.mergeInfo.pieces)} → ${rpInt(fix.mergeInfo.lines)} ${RL('garis', 'lines')}). ${parts.length ? RL('Simpangan per kelas jalan', 'Deviation per street class') + ': ' + parts.join('; ') + '; ' + RL('garis lain', 'other lines') + ' ' + rpN(chx.merge, 2) + ' ' + escapeHtml(uu) + '. ' + RL('Nilai per kelas adalah asumsi peneliti/aplikasi (± setengah lebar jalan tipikal), bukan data OpenStreetMap: tag highway menyatakan fungsi jalan, bukan lebarnya.', 'The per-class values are assumptions of the researcher/app (about half the typical street width), not OpenStreetMap data: the highway tag states the street function, not its width.') : RL('Simpangan maks.', 'Max. deviation') + ' ' + rpN(chx.merge, 2) + ' ' + escapeHtml(uu) + '.'}</p>`;
    }
  }
  if (ack) h += `<p class="note">${RL(`Analisis dijalankan meskipun pemeriksaan menyatakan data belum siap (${rpInt(ack.comps)} kelompok; ${Object.entries(ack.counts || {}).map(([k, v]) => k + ' ' + v).join(', ') || 'tanpa temuan gambar'}). Ini keputusan pengguna; tafsirkan nilai global dengan hati-hati.`, `The analysis was run although the check reported the data as not ready (${rpInt(ack.comps)} components; ${Object.entries(ack.counts || {}).map(([k, v]) => k + ' ' + v).join(', ') || 'no drawing issues'}). This was the user's decision; interpret global values with care.`)}</p>`;
  if (R && model === 'axial' && R.pseudoRatio > 0.2) h += `<p class="note">${RL(`${pc(R.pseudoRatio)} sambungan berupa titik semu (potongan jalan berkelok): data ini adalah as jalan, bukan peta axial (garis pandang terpanjang). Nilai axial dari data seperti ini tidak setara dengan peta axial depthmapX; analisis segmen lebih tepat.`, `${pc(R.pseudoRatio)} of joints are pseudo-nodes (pieces of curving streets): these are road-centre lines, not an axial map (longest lines of sight). Axial values from such data are not equivalent to a depthmapX axial map; segment analysis is more appropriate.`)}</p>`;
  // verifikasi ulang dengan validator independen (brute force O(N²))
  if (R && o.recheck !== false && typeof Val !== 'undefined' && Val.netTopo) {
    if (R.N <= 4000) {
      const LK = resolveLinks(D.segs);
      const V = Val.netTopo(D.segs, model, netTol(), new Set([...LK.unlinks]), LK.links);
      const okC = V.components === R.comps.length, okF = V.freeEnds === R.freeEnds;
      h += rpTable([RL('Ukuran', 'Measure'), RL('Aplikasi (indeks grid)', 'Application (grid index)'), RL('Validator (brute force)', 'Validator (brute force)'), RL('Cocok', 'Match')],
        [[RL('Jumlah kelompok', 'Components'), rpInt(R.comps.length), rpInt(V.components), okC ? '✔' : '✖'], [RL('Ujung bebas', 'Free ends'), rpInt(R.freeEnds), rpInt(V.freeEnds), okF ? '✔' : '✖']],
        RL('Verifikasi ulang topologi: semua pasangan garis diperiksa tanpa indeks (Val.netTopo).', 'Topology re-check: all line pairs tested without an index (Val.netTopo).'), { cls: 'small' });
    } else h += `<p class="small">${RL(`Verifikasi brute force dilewati: ${rpInt(R.N)} garis (> 4.000, pemeriksaan semua pasangan terlalu lama di browser).`, `Brute-force re-check skipped: ${rpInt(R.N)} lines (> 4,000; all-pairs test too slow in the browser).`)}</p>`;
  }
  return h;
}

/* ---------- penjelasan (i) ---------- */
if (typeof INFO !== 'undefined') {
  INFO.netcheck = ['Periksa & rapikan jaringan', `<p>Analisis axial/segmen hanya benar bila <b>gambarnya</b> benar. depthmapX tidak memeriksa gambar; aplikasi ini memeriksa topologi garis sebelum analisis.</p>
<p><b>Model sambungan</b> (harus sama dengan analisis yang akan dijalankan):</p><ul><li><b>Axial</b> — dua garis tersambung bila bersilangan atau bersentuhan di mana saja (peta axial, segmen dari axial).</li><li><b>As jalan</b> — tersambung hanya di titik simpul bersama (data GIS/OpenStreetMap, segmen "As jalan"). Jalan yang bersilangan tanpa simpul = jalan layang/terowongan, atau salah gambar.</li></ul>
<p><b>Yang diperiksa:</b></p><ul><li><b>Celah</b> — ujung garis yang tidak menyentuh apa pun tetapi berjarak ≤ <i>jarak cari celah</i> dari garis lain yang jauh lewat jaringan. Hampir pasti salah gambar (garis kurang panjang, atau kebablasan pada model As jalan). Ujung buntu yang jauh dari garis lain dianggap jalan buntu asli.</li><li><b>Persilangan tanpa titik sambung</b> (model As jalan) — dua jalan selevel bersilangan tanpa simpul.</li><li><b>Jembatan/terowongan</b> (model Axial) — dari tag OSM <code>bridge</code>/<code>tunnel</code>/<code>layer</code> (layer …_JEMBATAN / …_TEROWONGAN): persilangannya bukan simpang, perlu unlink.</li><li><b>Garis ganda / tumpang tindih / ≈ 0</b>.</li><li><b>Kelompok terpisah</b> — bagian jaringan yang tidak tersambung sama sekali. Nilai global antar-kelompok tidak sebanding. Klik satu kelompok di daftar: garisnya berpendar oranye terus-menerus <i>tanpa</i> mengubah tampilan peta, lalu perbesar sendiri untuk memeriksa sambungannya. Klik lagi untuk mematikan; klik ganda untuk langsung memperbesar ke kelompok itu.</li></ul>
<p><b>Status:</b> <i>Siap</i> = tidak ada temuan; <i>Siap dengan catatan</i> = hanya kelompok kecil (&lt; 5% panjang) atau data as jalan pada model axial; <i>Belum siap</i> = ada masalah gambar atau kelompok besar yang terpisah.</p>
<p><b>Rapikan otomatis</b> selalu bisa dipratinjau dulu dan dibatalkan (Ctrl+Z). Hasilnya layer baru "… (rapi)"; layer asli disembunyikan dengan peran Abaikan. Celah ditutup dengan memperpanjang garis searah (atau ke titik terdekat) hanya bila jaraknya ≤ jarak cari celah. <b>Aplikasi tidak mengarang jalan</b>: celah yang lebih jauh hanya dilaporkan — unduh jenis jalan lain (jalan setapak), perluas area, atau gambar garis sendiri.</p>
<p><b>Jarak cari celah</b> bawaan: 5 m untuk OSM (ketelitian posisi OSM beberapa meter); untuk denah CAD 2% dari panjang median garis. Terlalu besar → jalan buntu asli ikut disambung; terlalu kecil → celah lolos.</p>
<p>Sebelum analisis axial/segmen, aplikasi memeriksa otomatis dan bertanya bila data belum siap. Pemeriksaan otomatis ini bisa dimatikan dari dialog tersebut (disimpan di perangkat); tombol "Periksa jaringan" tetap tersedia.</p>
<p>Semua pengaturan dan perubahan tercatat di bab <b>Kesiapan data jaringan</b> pada laporan, beserta verifikasi ulang brute force jumlah kelompok dan ujung bebas.</p>`];
}

/* ---------- pasang ---------- */
/* ---------- panel bisa dilipat, dipindah sisi, dan digeser (sejak 1.25.0) ----------
   Lipat (▾) = hanya kepala panel yang tampil, sehingga alat di belakangnya bisa dipakai; penanda di peta tetap.
   ⇆ = pindah ke sisi kiri/kanan layar. Seret kepala panel = geser bebas (dibatasi di dalam layar);
   klik ganda kepala panel = kembali ke posisi semula. Sisi & lipatan diingat di perangkat (sr_netpanel). */
function netPanelSave() { const p = $('#netPanel'); try { localStorage.setItem('sr_netpanel', JSON.stringify({ side: p.classList.contains('left') ? 'left' : 'right', folded: p.classList.contains('folded') })); } catch (e) { /* abaikan */ } }
function netPanelReset() { const p = $('#netPanel'); p.style.left = p.style.top = p.style.right = p.style.bottom = p.style.height = ''; p.classList.remove('moved'); }
function netPanelFold(on) { const p = $('#netPanel'); p.classList.toggle('folded', on === undefined ? !p.classList.contains('folded') : !!on); netPanelSave(); }
function netPanelDock(side) { const p = $('#netPanel'); netPanelReset(); p.classList.toggle('left', side === undefined ? !p.classList.contains('left') : side === 'left'); netPanelSave(); }
function netPanelDrag() {
  const p = $('#netPanel'), head = p.querySelector('.osmhead');
  let st = null;
  head.addEventListener('pointerdown', (e) => {
    if (e.button !== 0 || e.target.closest('button, .ib, input, select')) return;
    const r = p.getBoundingClientRect();
    st = { id: e.pointerId, dx: e.clientX - r.left, dy: e.clientY - r.top, h: r.height };
    head.setPointerCapture(e.pointerId); e.preventDefault();
  });
  head.addEventListener('pointermove', (e) => {
    if (!st || e.pointerId !== st.id) return;
    const W = window.innerWidth, H = window.innerHeight, w = p.offsetWidth;
    const x = Math.max(0, Math.min(W - w, e.clientX - st.dx)), y = Math.max(0, Math.min(H - 48, e.clientY - st.dy));
    p.classList.add('moved');
    p.style.left = x + 'px'; p.style.top = y + 'px'; p.style.right = 'auto'; p.style.bottom = 'auto';
    p.style.height = Math.max(160, Math.min(st.h, H - y - 12)) + 'px';
  });
  const end = (e) => { if (st && e.pointerId === st.id) { st = null; try { head.releasePointerCapture(e.pointerId); } catch (er) { /* abaikan */ } } };
  head.addEventListener('pointerup', end); head.addEventListener('pointercancel', end);
  head.addEventListener('dblclick', (e) => { if (!e.target.closest('button, .ib')) netPanelReset(); });
  try { const o = JSON.parse(localStorage.getItem('sr_netpanel') || '{}'); if (o.side === 'left') p.classList.add('left'); if (o.folded) p.classList.add('folded'); } catch (e) { /* abaikan */ }
}
function netInit() {
  const p = $('#netPanel'); if (!p) return;
  $('#netFold').onclick = () => netPanelFold();
  $('#netDock').onclick = () => netPanelDock();
  netPanelDrag();
  $('#netClose').onclick = netClose;
  $('#netRun').onclick = () => netRunCheck(false);
  $('#netModel').onchange = () => { netSyncFixOpts(); netRunCheck(true); };
  $('#netSnap').onchange = () => { $('#netSnap').dataset.user = '1'; netRunCheck(true); };
  $('#netPreview').onclick = netPreview;
  $('#netApply').onclick = netApply;
  $('#netUndo').onclick = () => { if (S.undo.length && S.undo[S.undo.length - 1].type === 'netfix') undo(); else toast('Perapian bukan langkah terakhir; tekan Ctrl+Z beberapa kali.', 'warn'); };
  $('#netCsv').onclick = netCSV;
  $('#netFixMerge').onchange = () => { $('#netMergeEps').disabled = !$('#netFixMerge').checked; NET.prev = null; requestDraw(); netRender(); };
  let epsT = 0;
  $('#netMergeEps').addEventListener('input', () => { $('#netMergeEps').dataset.user = '1'; clearTimeout(epsT); epsT = setTimeout(() => { NET.prev = null; netMergeProbe(); netRender(); requestDraw(); }, 250); });
  $('#netMergeHint').addEventListener('change', (e) => {
    if (e.target.id === 'netShowBends') { try { localStorage.setItem('sr_net_bends', e.target.checked ? 'on' : 'off'); } catch (er) { /* abaikan */ } requestDraw(); return; }
    const inp = e.target.closest('input.netclseps'); if (!inp) return;
    const v = parseFloat(String(inp.value).replace(',', '.'));
    const I = netClsInfo(inp.dataset.cls);
    netSetClsEps(inp.dataset.cls, isFinite(v) && v >= 0 && !(I && Math.abs(v - I.eps) < 1e-9) ? v : NaN);
    NET.prev = null; netMergeProbe(); netRender(); requestDraw();
  });
  $('#netMergeHint').onclick = (e) => {
    if (e.target.closest('#netMergeNow')) { const cb = $('#netFixMerge'); cb.checked = true; cb.onchange && cb.onchange(); netApply(); return; }
    const b = e.target.closest('button[data-eps]'); if (!b) return;
    const el = $('#netMergeEps'); el.value = fmtDec(+b.dataset.eps); el.dataset.user = '1';
    $('#netFixMerge').checked = true; el.disabled = false;
    NET.prev = null; netMergeProbe(); netRender(); requestDraw();
  };
  $$('#netFix input, #netFix select').forEach(el => { if (el.id !== 'netFixMerge') el.addEventListener('change', () => { if (NET.prev) { NET.prev = null; netRender(); requestDraw(); } }); });
  $('#netList').onclick = (e) => {
    const cb = e.target.closest('input[data-k]');
    if (cb) { if (cb.checked) NET.skip.delete(cb.dataset.k); else NET.skip.add(cb.dataset.k); NET.prev = null; requestDraw(); return; }
    const li = e.target.closest('li'); if (!li) return;
    if (li.dataset.i !== undefined) netPick(+li.dataset.i);
    else if (li.dataset.c !== undefined) { const k = +li.dataset.c; if (e.detail < 2) netCompSelect(NET.csel === k ? -1 : k); }
  };
  $('#netList').ondblclick = (e) => {
    const li = e.target.closest('li[data-c]'); if (!li || !NET.R) return;
    const k = +li.dataset.c, c = NET.R.comps[k]; if (!c) return;
    netCompSelect(k); netZoomTo(...c.bbox);
  };
  for (const id of ['btnNetAx', 'btnNetSeg']) { const b = $('#' + id); if (b) b.onclick = () => netOpen(id === 'btnNetAx' ? 'axial' : 'seg'); }
}
netInit();
