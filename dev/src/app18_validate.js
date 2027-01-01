/* =====================================================================
 * app18_validate.js — VALIDASI INDEPENDEN di laporan (sejak 1.10.0)
 * Menjalankan validator dari validate.js pada hasil analisis yang sedang terbuka, lalu menyusun:
 *   - bagian "Verifikasi ulang perhitungan" di setiap bab analisis (metode, pemeriksaan struktur, tabel
 *     statistik ketelitian per ukuran, grafik aplikasi vs validator, contoh hitung manual);
 *   - bab ringkasan validasi + rumus statistik + cara memeriksa ulang sendiri;
 *   - Lampiran D: data pembanding lengkap per elemen; dan unduhan CSV.
 * Semangatnya: hasil aplikasi tidak untuk dipercaya begitu saja — setiap angka bisa diperiksa ulang.
 * ===================================================================== */
var VAL = { cache: new Map(), last: null };

function valK() { const v = parseInt(String(($('#rpValK') || {}).value || '30'), 10); return Math.max(5, Math.min(500, isFinite(v) ? v : 30)); }
let valT0 = 0;
async function valYield(msg) {
  if (performance.now() - valT0 < 80) return;
  valT0 = performance.now(); if (msg) status(msg); await nextPaint();
}
/* sidik hasil analisis: validasi dihitung ulang bila hasil, sampel, atau dinding/garis berubah */
function valSig(M, extra) { return [M.attrNames.length, M.attrNames.join('|').length, M.n || M.N || 0, M.version || 0, (S.runs || []).length, extra || ''].join('#'); }
function valCached(key, sig, fn) {
  const c = VAL.cache.get(key);
  if (c && c.sig === sig) return c.res;
  return fn().then(res => { VAL.cache.set(key, { sig, res }); return res; });
}

/* nilai lengkap (9 angka bermakna) untuk lampiran agar bisa dihitung ulang */
function valV(v) {
  if (v === Infinity) return '∞';
  if (v === null || v === undefined || !isFinite(v)) return '–';
  if (v === 0) return '0';
  const a = Math.abs(v);
  let s = a < 1e-4 || a >= 1e9 ? v.toExponential(6) : String(+v.toPrecision(9));
  return RP.lang === 'en' ? s : s.replace('.', ',');
}
const valE = v => (!isFinite(v) ? '–' : v === 0 ? '0' : (RP.lang === 'en' ? v.toExponential(1) : v.toExponential(1).replace('.', ',')));

/* membuat satu entri pembanding */
function valCmp(label, app, ref, ids, opt) { return Object.assign(Val.compare(label, app, ref, ids, opt), { group: (opt && opt.group) || 'impl', note: opt && opt.note }); }

/* ---------------- VGA ---------------- */
async function valVGA(K) {
  const V = S.vga; if (!V || !V.attrNames || !V.attrNames.length || !V.px) return null;
  const run = rpLastRun('vga') || {}, rad = run.radius > 0 ? run.radius : -1, suf = rad > 0 ? ' R' + rad : '';
  const has = c => V.attrs.has(c), n = V.n, s = V.grid.s, walls = segsByRole('wall');
  const main = has('Visual Integration [HH]' + suf) ? 'Visual Integration [HH]' + suf : 'Connectivity';
  const ids = Val.sample(n, K, V.attrs.get(main));
  const t0 = performance.now(), res = { key: 'vga', ids, main, rad, n, checks: [], comps: [], notes: [], xy: f => [V.px[f], V.py[f]] };
  // sumber ketetanggaan: matriks aplikasi (diperiksa dengan garis pandang), atau graf validator sendiri
  const matOk = V.matrix && V.matrixVersion === V.version;
  let nb, bit = null, row = null;
  const wallsN = Math.max(1, walls.length / 4);
  if (matOk) {
    const M = V.matrix, Wd = V.W; bit = (f, g) => (M[f * Wd + (g >>> 5)] >>> (g & 31)) & 1; row = (u) => M.subarray(u * Wd, u * Wd + Wd);
    const cache = new Map();
    nb = (u) => { let l = cache.get(u); if (l) return l; l = []; const b = u * Wd; for (let w = 0; w < Wd; w++) { let x = M[b + w]; while (x) { const t = x & -x; l.push((w << 5) + 31 - Math.clz32(t)); x ^= t; } } if (cache.size < 4000) cache.set(u, l); return l; };
    // pemeriksaan graf: semua sel asal bila murah, selain itu sel sampel (baris penuh terhadap semua sel)
    const full = n * n * Math.min(wallsN, 40) <= 1.5e8, src = full ? Array.from({ length: n }, (_, i) => i) : ids;
    const G = { per: [], pairs: 0, mism: 0, ex: [] };
    for (let a = 0; a < src.length; a += 4) {
      const g = Val.vgaGraph({ n, px: V.px, py: V.py, bit, walls, s }, src.slice(a, a + 4));
      G.per.push(...g.per); G.pairs += g.pairs; G.mism += g.mism; G.ex.push(...g.ex.slice(0, 12 - G.ex.length)); G.eps = g.eps; G.method = g.method;
      await valYield(tr(`Validasi VGA: uji garis pandang ${fmtInt(Math.min(a + 4, src.length))}/${fmtInt(src.length)} sel`));
    }
    G.full = full; G.ms = performance.now() - t0;
    res.graph = G;
    res.checks.push({ title: RL('Graf visibilitas: uji garis pandang langsung', 'Visibility graph: direct line-of-sight test'),
      text: RL(`${full ? 'Semua' : rpInt(src.length) + ' sel sampel ×'} ${full ? 'pasangan sel' : 'semua sel lain'}: ${rpInt(G.pairs)} pasangan diuji dengan perpotongan ruas pusat–pusat terhadap ${rpInt(wallsN)} dinding (${G.method === 'brute' ? 'semua dinding' : 'indeks grid + DDA'}; toleransi sentuh ${valE(G.eps)}).`,
        `${full ? 'All cell pairs' : rpInt(src.length) + ' sample cells × all other cells'}: ${rpInt(G.pairs)} pairs tested by intersecting the centre–centre segment with ${rpInt(wallsN)} walls (${G.method === 'brute' ? 'all walls' : 'grid index + DDA'}; touch tolerance ${valE(G.eps)}).`),
      ok: G.mism === 0, value: RL(`${rpInt(G.mism)} pasangan berbeda (${rpN(100 * (1 - G.mism / Math.max(1, G.pairs)), 4)} % sama)`, `${rpInt(G.mism)} differing pairs (${rpN(100 * (1 - G.mism / Math.max(1, G.pairs)), 4)} % equal)`) });
    const conn = G.per.filter(p => ids.includes(p.f));
    if (conn.length) res.comps.push(valCmp('Connectivity ' + RL('(garis pandang langsung)', '(direct line of sight)'), conn.map(p => p.connApp), conn.map(p => p.connVal), conn.map(p => p.f)));
  } else if (n * n * Math.min(wallsN, 40) <= 4e8) {
    // graf tidak tersimpan (mis. proyek dibuka dari file): validator membangun graf sendiri sepenuhnya
    const eps = 1e-7 * s, I = Val.wallIndex(walls, eps), adj = Array.from({ length: n }, () => []);
    for (let a = 0; a < n; a++) {
      for (let b = a + 1; b < n; b++) if (!Val.losBlocked(I, V.px[a], V.py[a], V.px[b], V.py[b])) { adj[a].push(b); adj[b].push(a); }
      if ((a & 15) === 0) await valYield(tr(`Validasi VGA: membangun graf sendiri ${fmtInt(a)}/${fmtInt(n)}`));
    }
    nb = (u) => adj[u];
    res.notes.push(RL('Graf visibilitas aplikasi tidak tersimpan (proyek dibuka dari file), sehingga validator membangun graf sendiri dari uji garis pandang SEMUA pasangan sel. Kecocokan ukuran di bawah sekaligus membuktikan grafnya sama.', 'The application\'s visibility graph is not stored (project opened from file), so the validator built its own graph by testing line of sight for ALL cell pairs. Agreement of the measures below also proves the graphs are equal.'));
  } else {
    res.unavailable = RL('Graf visibilitas tidak tersimpan dan peta terlalu besar untuk dibangun ulang di sini. Jalankan VGA lagi, lalu perbarui laporan.', 'The visibility graph is not stored and the map is too large to rebuild here. Run VGA again, then refresh the report.');
    return res;
  }
  // ukuran dari graf (BFS sederhana); gabung lantai ikut bila dipakai saat VGA dijalankan (1.29)
  const mergeV = run.mergeUsed ? vgaMergeArray(V) : null;
  if (mergeV) res.notes.push(RL(`Gabung lantai: ${rpInt(run.mergeUsed)} pasangan sel dipakai. Validator menjalankan port langsung VGAVisualGlobal depthmapX (daftar per langkah, diproses dari belakang), bukan BFS bitset aplikasi.`, `Floor merge: ${rpInt(run.mergeUsed)} cell pairs used. The validator runs a direct port of depthmapX VGAVisualGlobal (per-level lists, processed from the back) rather than the app's bitset BFS.`));
  const local = has('Visual Clustering Coefficient'), VM = [];
  for (let a = 0; a < ids.length; a += 3) {
    VM.push(...Val.vgaMeasures({ n, nb, row: mergeV ? null : row, W: V.W, px: V.px, py: V.py, radius: rad, local, merge: mergeV }, ids.slice(a, a + 3)));
    await valYield(tr(`Validasi VGA: ukuran ${fmtInt(Math.min(a + 3, ids.length))}/${fmtInt(ids.length)} sel`));
  }
  res.vm = VM; res.tMeas = performance.now() - t0;
  const add = (col, key, opt) => { if (has(col)) res.comps.push(valCmp(col, ids.map(f => V.attrs.get(col)[f]), VM.map(o => o[key]), ids, opt)); };
  add('Connectivity', 'conn');
  add('Point First Moment', 'fm'); add('Point Second Moment', 'sm');
  add('Visual Node Count' + suf, 'nc'); add('Visual Mean Depth' + suf, 'md');
  add('Visual Integration [HH]' + suf, 'integ'); add('Visual Integration [P-value]' + suf, 'integP'); add('Visual Integration [Tekl]' + suf, 'integT');
  add('Visual Entropy' + suf, 'ent'); add('Visual Relativised Entropy' + suf, 'rent');
  add('Visual Clustering Coefficient', 'clust'); add('Visual Control', 'control'); add('Visual Controllability', 'ctrlab');
  if (has('Through vision')) {
    if (n <= 1500) {
      const w = V.grid.w, cg = V.cellGrid;
      await valYield(tr('Validasi VGA: Through Vision semua garis pandang'));
      const tv = Val.throughVision({ n, nb, gi: u => (cg[u] % w) - 1, gj: u => ((cg[u] / w) | 0) - 1 });
      res.comps.push(valCmp('Through vision', ids.map(f => V.attrs.get('Through vision')[f]), ids.map(f => tv[f]), ids));
    } else res.notes.push(RL('Through Vision tidak dihitung ulang di sini karena jumlah sel lebih dari 1.500 (semua garis pandang harus ditelusuri lagi).', 'Through Vision is not recomputed here because there are more than 1,500 cells (every line of sight would have to be traced again).'));
  }
  // properti isovist per sel
  if (has('Isovist Area')) {
    const { bb } = isoWallsAndBox(), big = walls.length / 4 > 1500;
    const P = big ? null : Val.isoPrepare(walls, bb), C = big ? isoPrep(walls, bb) : null, IV = [];
    const WI = big ? Val.wallIndex(C.all, 1e-7 * (1 + 8 * Math.max(Math.abs(bb.x0), Math.abs(bb.x1), Math.abs(bb.y0), Math.abs(bb.y1)))) : null;
    for (let a = 0; a < ids.length; a++) {
      const f = ids[a];
      if (big) { const r = isoRefMeasures(C, V.px[f], V.py[f]); IV.push(Val.isoMeasures(Array.from(C.xs.subarray(0, r.m)), Array.from(C.ys.subarray(0, r.m)), V.px[f], V.py[f], C.all, WI)); }
      else IV.push(Val.isovist(P, V.px[f], V.py[f]));
      await valYield(tr(`Validasi VGA: isovist ${fmtInt(a + 1)}/${fmtInt(ids.length)} sel`));
    }
    res.iso = IV; res.isoBig = big;
    const iso = (col, key) => { if (has(col)) res.comps.push(valCmp(col, ids.map(f => V.attrs.get(col)[f]), IV.map(o => o[key]), ids, { tol: 1e-8 })); };
    iso('Isovist Area', 'area'); iso('Isovist Perimeter', 'perimeter'); iso('Isovist Compactness', 'compactness');
    iso('Isovist Max Radial', 'maxRadial'); iso('Isovist Min Radial', 'minRadial'); iso('Isovist Occlusivity', 'occlusivity');
    iso('Isovist Drift Magnitude', 'drift');
    // arah drift tidak terdefinisi bila titik berat hampir berimpit dengan titik pandang
    if (has('Isovist Drift Angle')) {
      const ok = IV.map(o => o.drift > 1e-6 * Math.max(1, o.perimeter));
      res.comps.push(valCmp('Isovist Drift Angle', ids.map((f, i) => ok[i] ? V.attrs.get('Isovist Drift Angle')[f] : NaN), IV.map((o, i) => ok[i] ? o.driftAngle : NaN), ids, { tol: 1e-8 }));
    }
  }
  // VGA metrik & sudut (1.29): validator pencarian linear (Val.vgaPath) + jalur metrik eksak
  for (const kind of ['metric', 'angular']) {
    const head = kind === 'metric' ? 'Metric Mean Shortest-Path Distance' : 'Angular Mean Depth';
    const nm = V.attrNames.find(k => k === head || k.startsWith(head + ' R')); if (!nm) continue;
    const rt = nm.slice(head.length), radius = kind === 'metric' ? (run.radM > 0 ? run.radM : -1) : (run.radA > 0 ? run.radA : -1);
    const kp = Math.max(3, Math.min(ids.length, Math.floor(3e8 / (n * n))));
    const sub = kp >= ids.length ? ids : ids.filter((_, i) => i % Math.ceil(ids.length / kp) === 0);
    const w = V.grid.w, cg = V.cellGrid, gi = Int32Array.from(cg, c => c % w), gj = Int32Array.from(cg, c => (c / w) | 0);
    const corner = vgaCorner(V), mg = run.mergeUsed ? vgaMergeArray(V) : null, RV = [];
    for (let a = 0; a < sub.length; a++) {
      RV.push(...Val.vgaPath({ n, nb, gi, gj, corner, merge: mg, s }, [sub[a]], kind, radius));
      await valYield(tr(`Validasi VGA ${kind === 'metric' ? 'metrik' : 'sudut'}: ${fmtInt(a + 1)}/${fmtInt(sub.length)} sel`));
    }
    const cmp = (col, key) => { if (has(col)) res.comps.push(valCmp(col, sub.map(f => V.attrs.get(col)[f]), RV.map(o => o[key]), sub)); };
    if (kind === 'metric') {
      cmp('Metric Mean Shortest-Path Angle' + rt, 'mspa'); cmp('Metric Mean Shortest-Path Distance' + rt, 'mspl');
      cmp('Metric Mean Straight-Line Distance' + rt, 'msld'); cmp('Metric Node Count' + rt, 'mnc'); cmp('Metric Mean Penn Distance' + rt, 'mpd');
      if (mg) res.notes.push(RL('Pembanding jalur metrik eksak dilewati karena ada gabung lantai (dua sel gabungan tidak punya jarak geometris).', 'The exact metric path reference is skipped because floor merges are present (two merged cells have no geometric distance).'));
      else if (n > 6000) res.notes.push(RL('Pembanding jalur metrik eksak dilewati karena lebih dari 6.000 sel.', 'The exact metric path reference is skipped because there are more than 6,000 cells.'));
      if (!mg && n <= 6000) {
        await valYield(tr('Validasi VGA metrik: jalur terpendek eksak'));
        const EX = Val.vgaMetricExact({ n, nb, gi, gj, s }, sub, radius);
        res.comps.push(valCmp(nm, sub.map(f => V.attrs.get(nm)[f]), EX.map(e => e.mspl), sub, { group: 'exact', note: RL('depthmapX hanya membolehkan jalur berbelok di titik asal atau di sel di/dekat dinding; pembanding = jalur terpendek eksak yang boleh berbelok di sel mana pun. Selisih kecil wajar.', 'depthmapX lets a path turn only at the origin or at cells on/next to a wall; reference = the exact shortest path that may turn at any cell. Small differences are expected.') }));
      }
    } else { cmp('Angular Mean Depth' + rt, 'amd'); cmp('Angular Total Depth' + rt, 'atd'); cmp('Angular Node Count' + rt, 'anc'); }
    if (sub.length < ids.length) res.notes.push(RL(`${kind === 'metric' ? 'VGA metrik' : 'VGA sudut'}: ${rpInt(sub.length)} dari ${rpInt(ids.length)} sel sampel dihitung ulang (validator memakai pencarian linear, waktu ∝ n² per sel).`, `${kind === 'metric' ? 'Metric VGA' : 'Angular VGA'}: ${rpInt(sub.length)} of ${rpInt(ids.length)} sample cells recomputed (the validator uses linear search, time ∝ n² per cell).`));
  }
  res.ms = performance.now() - t0;
  return res;
}

/* ---------------- axial ---------------- */
async function valAxial(K) {
  const M = S.axial; if (!M || !M.attrNames || !M.attrNames.length || !M.lines) return null;
  const run = rpLastRun('axial') || {}, radii = run.radii && run.radii.length ? run.radii : [-1];
  const L = M.N, t0 = performance.now(), res = { key: 'axial', checks: [], comps: [], notes: [], xy: i => [(M.lines[4 * i] + M.lines[4 * i + 2]) / 2, (M.lines[4 * i + 1] + M.lines[4 * i + 3]) / 2] };
  const has = c => M.attrs.has(c), sufOf = r => (r > 0 ? ' R' + r : '');
  const main = has('Integration [HH]' + sufOf(radii[0])) ? 'Integration [HH]' + sufOf(radii[0]) : 'Connectivity';
  const ids = L <= 2000 ? Array.from({ length: L }, (_, i) => i) : Val.sample(L, K, M.attrs.get(main));
  Object.assign(res, { ids, main, n: L, radii });
  const nbA = Array.from({ length: L }, (_, i) => Array.from(M.adj.subarray(M.st[i], M.st[i + 1])).sort((a, b) => a - b));
  let nbV = nbA;
  if (L <= 8000) {
    await valYield(tr('Validasi axial: menguji perpotongan semua pasangan garis'));
    const LK = resolveLinks(M.lines);
    nbV = Val.axialGraph(M.lines, M.tol || 0, LK.unlinks, LK.links);
    const ed = Val.edgeDiff(nbA, nbV);
    res.graph = ed;
    res.checks.push({ title: RL('Graf axial: perpotongan semua pasangan garis', 'Axial graph: intersection of every pair of lines'),
      text: RL(`${rpInt(L * (L - 1) / 2)} pasangan garis diuji dengan jarak terdekat dua ruas ≤ toleransi ${rpN(M.tol || 0, 4)} (lalu unlink/link pengguna diterapkan).`, `${rpInt(L * (L - 1) / 2)} line pairs tested with the shortest distance between the two segments ≤ tolerance ${rpN(M.tol || 0, 4)} (user unlinks/links applied afterwards).`),
      ok: ed.onlyA === 0 && ed.onlyV === 0, value: RL(`${rpInt(ed.same)} sambungan sama; ${ed.onlyA} hanya di aplikasi; ${ed.onlyV} hanya di validator`, `${rpInt(ed.same)} equal connections; ${ed.onlyA} only in the app; ${ed.onlyV} only in the validator`) });
  } else res.notes.push(RL('Peta axial > 8.000 garis: pemeriksaan perpotongan semua pasangan dilewati; ukuran dihitung ulang dari graf aplikasi.', 'Axial map > 8,000 lines: the all-pairs intersection check was skipped; measures are recomputed from the application\'s graph.'));
  const VM = [];
  for (let a = 0; a < ids.length; a += 50) { VM.push(...Val.axialMeasures(nbV, ids.slice(a, a + 50), radii)); await valYield(tr(`Validasi axial: ukuran ${fmtInt(Math.min(a + 50, ids.length))}/${fmtInt(ids.length)} garis`)); }
  res.vm = VM;
  const add = (col, get, opt) => { if (has(col)) res.comps.push(valCmp(col, ids.map(i => M.attrs.get(col)[i]), VM.map(get), ids, opt)); };
  add('Connectivity', o => o.conn); add('Control', o => o.control); add('Controllability', o => o.ctrlab);
  const r0OfQ = (q) => radii[q];
  radii.forEach((r, q) => {
    const sf = sufOf(r);
    add('Node Count' + sf, o => o.byR[q].nc); add('Mean Depth' + sf, o => o.byR[q].md); add('Total Depth' + sf, o => o.byR[q].td);
    add('RA' + sf, o => o.byR[q].ra); add('RRA' + sf, o => o.byR[q].rra); add('Integration [HH]' + sf, o => o.byR[q].integ);
    add('Integration [P-value]' + sf, o => isFinite(o.byR[q].ra) ? (run.compat ? Val.D(o.byR[q].nc) : Val.P(o.byR[q].nc)) / o.byR[q].ra : NaN);
    add('Integration [Tekl]' + sf, o => o.byR[q].integT); add('Entropy' + sf, o => o.byR[q].ent); add('Relativised Entropy' + sf, o => o.byR[q].rent);
    add('Harmonic Mean Depth' + sf, o => o.byR[q].harm); add('Intensity' + sf, o => o.byR[q].intens);
    // RA [Penn] (1.29): (dmax − TD) / (dmax − dmin); dmin = k − 1 (bintang), dmax = TD "pohon palem" = Σ_{d=1}^{r'} (k − d)
    // dengan r' = min(kedalaman terdalam yang tercapai, k − 1) — 0.8.0: radius, atau terdalam + 1 bila radius n
    add('RA [Penn]' + sf, o => {
      const z = o.byR[q]; if (!isFinite(z.ra)) return NaN;
      const r = r0OfQ(q), lim = r > 0 ? r : Infinity; let deep = 0; for (let k = 1; k < o.hist.length && k <= lim; k++) if (o.hist[k]) deep = k;
      const cap = run.compat ? (r > 0 ? r : deep + 1) : deep, rad = Math.min(cap, z.nc - 1);
      let dmax = 0; for (let d = 1; d <= rad; d++) dmax += z.nc - d;
      const dmin = z.nc - 1; return dmax !== dmin ? (dmax - z.td) / (dmax - dmin) : NaN;
    });
  });
  if (run.compat) res.notes.push(RL('Mode kompatibel depthmapX 0.8.0: kolom Integration [P-value] berisi nilai [HH] (bug versi itu), dan validator mengikuti aturan yang sama.', 'depthmapX 0.8.0 compatibility mode: the Integration [P-value] column holds the [HH] value (a bug of that version); the validator follows the same rule.'));
  // choice
  if (run.choice) {
    const tg = L <= 600 ? ids : Val.sample(L, Math.min(K, 60), M.attrs.get('Choice' + sufOf(radii[0])));
    for (let q = 0; q < radii.length; q++) {
      const r = radii[q], col = 'Choice' + sufOf(r); if (!has(col)) continue;
      await valYield(tr(`Validasi axial: choice eksak radius ${r > 0 ? r : 'n'}`));
      const ex = Val.axialChoiceExact(nbV, tg, r), app = tg.map(i => M.attrs.get(col)[i]);
      const official = (run.mode || M.choiceMode) === 'official';
      if (official) {
        const tot = Val.axialChoiceTotal(nbV, r); let sa = 0; for (const v of M.attrs.get(col)) sa += isFinite(v) ? v : 0;
        res.checks.push({ title: RL(`Kekekalan jumlah choice (${col})`, `Conservation of total choice (${col})`),
          text: RL('Setiap pasangan berurutan (s, t) dengan kedalaman d menyumbang tepat d − 1 garis perantara, jalur mana pun yang dipilih. Maka Σ choice semua garis harus sama dengan Σ(d − 1), walaupun choice "seperti depthmapX" memilih satu jalur acak per pasangan.', 'Every ordered pair (s, t) at depth d contributes exactly d − 1 intermediate lines whichever route is chosen. Hence Σ choice over all lines must equal Σ(d − 1), even though depthmapX-style choice picks one random route per pair.'),
          ok: Math.abs(sa - tot) <= 1e-6 * Math.max(1, tot), value: `Σ ${RL('aplikasi', 'app')} = ${rpN(sa, 3)}; Σ(d − 1) = ${rpN(tot, 3)}` });
        res.comps.push(valCmp(col, app, Array.from(ex), tg, { group: 'exact', note: RL('choice depthmapX memakai satu jalur terpendek acak (RNG pafrand, seed 1) per pasangan; pembanding = choice eksak dengan pembagian jalur. Selisih per garis wajar, terutama pada grid dengan banyak rute setara; jumlah totalnya kekal (lihat pemeriksaan di atas). Untuk penelitian yang bergantung pada choice per garis, pertimbangkan mode choice <b>eksak</b> di panel axial: hasilnya tidak bergantung pada pemilihan jalur acak dan identik dengan pembanding ini.', 'depthmapX choice uses one random shortest route (pafrand RNG, seed 1) per pair; reference = exact choice with route splitting. Per-line differences are expected, especially on grids with many equal routes; the total is conserved (see the check above). For research that depends on per-line choice, consider the <b>exact</b> choice mode in the axial panel: it does not depend on random route selection and is identical to this reference.') }));
      } else res.comps.push(valCmp(col, app, Array.from(ex), tg));
      const ncol = 'Choice [Norm]' + sufOf(r);
      if (has(ncol)) {
        const ncs = tg.map(i => M.attrs.get('Node Count' + sufOf(r))[i]);
        res.comps.push(valCmp(ncol, tg.map(i => M.attrs.get(ncol)[i]), Array.from(ex).map((c, j) => ncs[j] > 2 ? 2 * c / ((ncs[j] - 1) * (ncs[j] - 2)) : NaN), tg, official ? { group: 'exact', note: RL('mengikuti Choice di atas', 'follows Choice above') } : {}));
      }
    }
    res.choiceN = tg.length;
  }
  res.ms = performance.now() - t0;
  return res;
}

/* ---------------- segmen ---------------- */
async function valSeg(K) {
  const M = S.seg; if (!M || !M.attrNames || !M.attrNames.length || !M.outStart) return null;
  const run = rpLastRun('seg') || {}, at = run.at || 'tulip', bins = run.bins || 1024, rtype = run.rtype || 'metric', radii = run.radii && run.radii.length ? run.radii : [-1];
  const N = M.N, t0 = performance.now(), has = c => M.attrs.has(c);
  const res = { key: 'seg', checks: [], comps: [], notes: [], at, n: N, xy: i => [(M.segs[4 * i] + M.segs[4 * i + 2]) / 2, (M.segs[4 * i + 1] + M.segs[4 * i + 3]) / 2] };
  const sfx = r => radiusText(at === 'tulip' ? rtype : at === 'angular' ? 'angular' : 'metric', r);
  const T = 'T' + bins, mainCol = at === 'tulip' ? (has('NAIN' + sfx(radii[0])) ? 'NAIN' + sfx(radii[0]) : T + ' Node Count' + sfx(radii[0])) : M.attrNames.find(c => /Mean Depth/.test(c)) || 'Connectivity';
  const ids = N <= Math.max(300, K) ? Array.from({ length: N }, (_, i) => i) : Val.sample(N, K, M.attrs.get(mainCol));
  Object.assign(res, { ids, main: mainCol });
  const SA = Val.segAngles(M);
  res.checks.push({ title: RL('Sudut belok setiap sambungan', 'Turning angle of every connection'),
    text: RL(`${rpInt(SA.n)} sambungan: sudut dihitung ulang dari koordinat ujung segmen (arah keluar segmen asal vs arah masuk segmen tujuan), x = sudut/90°.`, `${rpInt(SA.n)} connections: angle recomputed from the segment end coordinates (outgoing direction of the source vs incoming direction of the target), x = angle/90°.`),
    ok: SA.bad === 0, value: RL(`selisih maks ${valE(SA.maxDiff)} (batas 10⁻⁶: aplikasi menyimpan sudut 32-bit seperti depthmapX)`, `max difference ${valE(SA.maxDiff)} (limit 10⁻⁶: the app stores angles as 32-bit floats like depthmapX)`) });
  const addArr = (col, vals, opt) => { if (has(col)) res.comps.push(valCmp(col, ids.map(i => M.attrs.get(col)[i]), vals, ids, opt)); };
  if (at === 'tulip') {
    for (const r of radii) {
      const VT = [];
      for (let a = 0; a < ids.length; a += 40) { VT.push(...Val.segTulip(M, ids.slice(a, a + 40), r, rtype, bins)); await valYield(tr(`Validasi segmen: tulip ${fmtInt(Math.min(a + 40, ids.length))}/${fmtInt(ids.length)}`)); }
      const sf = sfx(r);
      addArr(T + ' Node Count' + sf, VT.map(o => o.nc)); addArr(T + ' Total Depth' + sf, VT.map(o => (o.nc > 1 ? o.td : NaN)), { tol: 1e-7 });
      addArr(T + ' Integration' + sf, VT.map(o => (o.td > 1e-9 ? o.nc * o.nc / o.td : NaN)), { tol: 1e-7 });
      addArr('NAIN' + sf, VT.map(o => Math.pow(o.nc, 1.2) / (o.td + 2)), { tol: 1e-7 });
      if (has('NACH' + sf) && has(T + ' Choice' + sf)) addArr('NACH' + sf, VT.map((o, j) => Math.log(M.attrs.get(T + ' Choice' + sf)[ids[j]] + 1) / Math.log(o.td + 3)), { tol: 1e-7, note: RL('rumus NACH memakai Choice aplikasi dan TD validator', 'NACH formula uses the app\'s Choice and the validator\'s TD') });
      if (r === radii[0]) res.vm = VT;
    }
    if (rtype !== 'angular' && radii.some(r => r > 0)) res.notes.push(RL('Radius metrik/langkah: bila dua rute sama terpendek menurut sudut tetapi berbeda panjang/jumlah langkah, aplikasi dan validator sama-sama memilih rute terpendek menurut panjang; seri sempurna yang tersisa bisa membuat selisih kecil.', 'Metric/step radius: when two routes are equally short in angle but differ in length/steps, both the app and the validator take the shorter route by length; remaining exact ties may cause small differences.'));
    const rn = radii.indexOf(-1) >= 0 ? -1 : null, ccol = rn !== null ? T + ' Choice' + sfx(-1) : null;
    if (ccol && has(ccol)) {
      if (N <= 800) {
        await valYield(tr('Validasi segmen: choice eksak (semua pasangan)'));
        const ex = Val.segChoiceExact(M, bins), all = Array.from({ length: N }, (_, i) => i);
        res.comps.push(Object.assign(valCmp(ccol, all.map(i => M.attrs.get(ccol)[i]), Array.from(ex), all, { group: 'exact', note: RL('choice tulip depthmapX menghitung satu pohon jalur terpendek per akar (seri dipecah menurut bin lalu panjang); pembanding = choice eksak dengan pembagian semua jalur terpendek. Selisih wajar.', 'depthmapX tulip choice counts one shortest-path tree per root (ties broken by bin then length); reference = exact choice splitting all shortest routes. Differences are expected.') }), { allIds: true }));
      } else res.notes.push(RL('Choice segmen eksak dihitung hanya untuk peta ≤ 800 segmen (butuh semua pasangan asal–tujuan).', 'Exact segment choice is computed only for maps ≤ 800 segments (it needs all origin–destination pairs).'));
    }
    // 1.29: pohon tulip depthmapX lengkap — choice setiap radius dan ukuran berbobot (semua akar, Val.segTulipOfficial)
    if ((run.mode || 'official') === 'official' && (run.choice || run.weighted)) {
      if (N <= 1500) {
        const all = Array.from({ length: N }, (_, i) => i), Wt = run.weighted && run.wName ? M.attrs.get(run.wName) : null;
        for (const r of radii) {
          const VO = Val.segTulipOfficial(M, all, r, rtype, bins, Wt), sf = sfx(r), wn = run.wName;
          await valYield(tr(`Validasi segmen: pohon tulip lengkap ${sf || 'Rn'}`));
          const cmpAll = (col, vals, opt) => { if (has(col)) res.comps.push(Object.assign(valCmp(col, all.map(i => M.attrs.get(col)[i]), vals, all, Object.assign({ tol: 1e-9 }, opt || {})), { allIds: true })); };
          if (run.choice) cmpAll(T + ' Choice' + sf, Array.from(VO.ch));
          if (Wt) {
            if (run.choice) cmpAll(`${T} Choice [${wn} Wgt]${sf}`, Array.from(VO.chw));
            cmpAll(`${T} Total ${wn}${sf}`, VO.per.map(o => (o.nc > 1 ? o.tw : NaN)));
            cmpAll(`${T} Total Depth [${wn} Wgt]${sf}`, VO.per.map(o => (o.nc > 1 ? o.twd : NaN)));
            cmpAll(`${T} Integration [${wn} Wgt]${sf}`, VO.per.map(o => (o.td > 1e-9 ? o.tw * o.tw / o.twd : NaN)));
          }
        }
        res.notes.push(RL('Choice tulip (setiap radius) dan ukuran berbobot dihitung ulang untuk SEMUA segmen dengan pohon satu-jalur depthmapX yang ditulis ulang: antrean dipindai linear, dan choice dihitung dari ukuran subpohon (aplikasi: penelusuran dari daun).', 'Tulip choice (every radius) and weighted measures were recomputed for ALL segments with a rewritten depthmapX single-route tree: the queue is scanned linearly and choice is computed from subtree sizes (application: tracing from leaves).'));
      } else res.notes.push(RL('Choice tulip berradius dan ukuran berbobot dihitung ulang hanya untuk peta ≤ 1.500 segmen (butuh semua akar).', 'Radius tulip choice and weighted measures are recomputed only for maps ≤ 1,500 segments (all roots are needed).'));
    }
  } else if (at === 'angular') {
    const order = radii.filter(r => r > 0).sort((a, b) => a - b); if (radii.some(r => !(r > 0))) order.push(-1);
    for (const r of order) {
      const VA = [];
      for (let a = 0; a < ids.length; a += 40) { VA.push(...Val.segAngular(M, ids.slice(a, a + 40), r)); await valYield(tr(`Validasi segmen: sudut penuh ${fmtInt(Math.min(a + 40, ids.length))}/${fmtInt(ids.length)}`)); }
      const sf = sfx(r);
      addArr('Angular Node Count' + sf, VA.map(o => o.nc)); addArr('Angular Mean Depth' + sf, VA.map(o => o.md), { tol: 1e-7 }); addArr('Angular Total Depth' + sf, VA.map(o => (o.nc > 1 ? o.td : NaN)), { tol: 1e-7 });
      if (r === -1) {
        res.vm = VA;
        const VE = Val.segExact(M, ids, 'angular');
        addArr('Angular Mean Depth' + sf, VE.map(o => o.md), { group: 'exact', note: RL('depthmapX (segmangular) mengunjungi setiap segmen sekali dari arah yang pertama tercapai; pembanding = jarak sudut terpendek eksak untuk kedua arah. Selisih wajar dan kecil.', 'depthmapX (segmangular) visits each segment once, from the first direction reached; reference = exact shortest angular distance over both directions. Differences are expected and small.') });
      }
    }
  } else {
    const P = at === 'topological' ? 'Topological ' : 'Metric ';
    const VX = Val.segExact(M, ids, at); res.vm = VX;
    addArr(P + 'Total Nodes', VX.map(o => o.nc));
    addArr(P + 'Mean Depth', VX.map(o => o.md), at === 'topological' ? {} : { group: 'exact', note: RL('depthmapX (segmmetric) mengurutkan jarak dengan 512 bin panjang; pembanding = Dijkstra metrik eksak titik tengah ke titik tengah. Selisih wajar dan sangat kecil.', 'depthmapX (segmmetric) orders distances with 512 length bins; reference = exact metric Dijkstra midpoint to midpoint. Differences are expected and very small.') });
    // 1.29: analisis topologis/metrik depthmapX ditulis ulang (Val.segTopoMet): semua radius, choice, [SLW]
    if (N <= 2000) {
      const all = Array.from({ length: N }, (_, i) => i);
      for (const r of radii) {
        const VO = Val.segTopoMet(M, all, r, at === 'metric'), sf = r > 0 ? ' R' + r.toFixed(0) + ' metric' : '';
        await valYield(tr(`Validasi segmen: ${at === 'metric' ? 'metrik' : 'topologis'} ${sf || 'Rn'}`));
        const cmpAll = (col, vals) => { if (has(col)) res.comps.push(Object.assign(valCmp(col, all.map(i => M.attrs.get(col)[i]), vals, all, { tol: 1e-9 }), { allIds: true })); };
        cmpAll(P + 'Choice' + sf, Array.from(VO.ch)); cmpAll(P + 'Choice [SLW]' + sf, Array.from(VO.chw));
        cmpAll(P + 'Mean Depth' + sf, VO.per.map(o => o.md)); cmpAll(P + 'Mean Depth [SLW]' + sf, VO.per.map(o => o.wmd));
        cmpAll(P + 'Total Depth' + sf, VO.per.map(o => o.td)); cmpAll(P + 'Total Nodes' + sf, VO.per.map(o => o.total)); cmpAll(P + 'Total Length' + sf, VO.per.map(o => o.wtotal));
      }
      res.notes.push(RL('Semua ukuran topologis/metrik (setiap radius, termasuk Choice dan [SLW]) dihitung ulang untuk SEMUA segmen dengan algoritma depthmapX yang ditulis ulang terpisah.', 'All topological/metric measures (every radius, including Choice and [SLW]) were recomputed for ALL segments with a separately rewritten depthmapX algorithm.'));
    } else res.notes.push(RL('Choice dan ukuran berradius topologis/metrik dihitung ulang hanya untuk peta ≤ 2.000 segmen.', 'Topological/metric choice and radius measures are recomputed only for maps ≤ 2,000 segments.'));
  }
  res.ms = performance.now() - t0;
  return res;
}

/* ---------------- isovist titik & jalur ---------------- */
function valIsoBox(px, py) {
  const b = planBBox(), x0 = Math.min(b.x0, px), y0 = Math.min(b.y0, py), x1 = Math.max(b.x1, px), y1 = Math.max(b.y1, py);
  const pad = Math.max(x1 - x0, y1 - y0) * 1e-3 + 1e-6;
  return { x0: x0 - pad, y0: y0 - pad, x1: x1 + pad, y1: y1 + pad };
}
/* isovist validator untuk satu titik: brute force (≤ 1.500 dinding) atau poligon metode lengkap + rumus validator */
function valIsoOne(walls, px, py, cache) {
  const bb = valIsoBox(px, py), key = [bb.x0, bb.y0, bb.x1, bb.y1].join(','), big = walls.length / 4 > 1500;
  let P = cache.get(key);
  if (!P) {
    if (big) { const C = isoPrep(walls, bb); P = { C, I: Val.wallIndex(C.all, 1e-7 * (1 + 8 * Math.max(Math.abs(bb.x0), Math.abs(bb.x1), Math.abs(bb.y0), Math.abs(bb.y1)))) }; }
    else P = Val.isoPrepare(walls, bb);
    cache.set(key, P);
  }
  if (!big) return Val.isovist(P, px, py);
  const r = isoRefMeasures(P.C, px, py);
  return Val.isoMeasures(Array.from(P.C.xs.subarray(0, r.m)), Array.from(P.C.ys.subarray(0, r.m)), px, py, P.C.all, P.I);
}
const VAL_ISO = [['Area', 'area', 'area'], ['Perimeter', 'perimeter', 'perimeter'], ['Compactness', 'compactness', 'compactness'], ['Max Radial', 'maxRadial', 'maxRadial'], ['Min Radial', 'minRadial', 'minRadial'], ['Occlusivity', 'occlusivity', 'occlusivity'], ['Drift Magnitude', 'drift', 'drift'], ['Drift Angle', 'driftAngle', 'driftAngle']];
async function valIsoPoint() {
  if (!S.iso || !isFinite(S.iso.px)) return null;
  const walls = segsByRole('wall'); if (!walls.length) return null;
  const v = valIsoOne(walls, S.iso.px, S.iso.py, new Map());
  const res = { key: 'isoPoint', ids: [0], comps: [], checks: [], notes: walls.length / 4 > 1500 ? [RL('Peta > 1.500 dinding: poligon diambil dari metode lengkap aplikasi (sinar ke semua ujung dinding, bukan metode cepat), lalu ukurannya dihitung ulang dengan rumus validator; brute force penuh terlalu lama untuk peta sebesar ini.', 'Map > 1,500 walls: the polygon comes from the application\'s full method (rays to every wall end, not the fast method) and its measures are recomputed with the validator\'s formulas; full brute force is too slow for a map this size.')] : [], poly: v, xy: () => [S.iso.px, S.iso.py] };
  for (const [nm, ka, kv] of VAL_ISO) res.comps.push(valCmp('Isovist ' + nm, [S.iso[ka]], [v[kv]], [1], { tol: 1e-8 }));
  return res;
}
async function valIsoPath(K) {
  if (typeof IA === 'undefined' || !IA.frames || !IA.frames.length) return null;
  const walls = segsByRole('wall'); if (!walls.length) return null;
  const F = IA.frames.length, ks = F <= K ? Array.from({ length: F }, (_, i) => i) : Array.from({ length: K }, (_, j) => Math.floor((j + 0.5) * F / K));
  const res = { key: 'isoPath', ids: ks, comps: [], checks: [], notes: walls.length / 4 > 1500 ? [RL('Peta > 1.500 dinding: poligon diambil dari metode lengkap aplikasi (sinar ke semua ujung dinding, bukan metode cepat), lalu ukurannya dihitung ulang dengan rumus validator; brute force penuh terlalu lama untuk peta sebesar ini.', 'Map > 1,500 walls: the polygon comes from the application\'s full method (rays to every wall end, not the fast method) and its measures are recomputed with the validator\'s formulas; full brute force is too slow for a map this size.')] : [], xy: k => [IA.frames[k].x, IA.frames[k].y] }, prep = new Map(), A = [], Vv = [];
  for (const k of ks) {
    const f = IA.frames[k];
    A.push(iaIso(k)); Vv.push(valIsoOne(walls, f.x, f.y, prep));
    await valYield(tr(`Validasi jalur isovist: bingkai ${fmtInt(A.length)}/${fmtInt(ks.length)}`));
  }
  for (const [nm, ka, kv] of VAL_ISO) res.comps.push(valCmp('Isovist ' + nm, A.map(o => o[ka]), Vv.map(o => o[kv]), ks, { tol: 1e-8 }));
  return res;
}

/* ---------------- J-graph ---------------- */
async function valJgraph() {
  if (typeof JG === 'undefined' || !JG.G || !JG.R || typeof jgVgaDone !== 'function' || !jgVgaDone() || !jgValid()) return null;
  const G = JG.G, R = JG.R, k = R.k, V = Val.jgraph(k, R.edges, G.root >= 0 ? G.root : null), ids = V.rows.map(o => o.id);
  const res = { key: 'jg', ids, comps: [], checks: [], notes: [], vm: V.rows, xy: i => (R.rooms && R.rooms[i] ? [R.rooms[i].cx, R.rooms[i].cy] : [NaN, NaN]) };
  const add = (lab, arr, key) => res.comps.push(valCmp(lab, Array.from(arr), V.rows.map(o => o[key]), ids));
  add('Connectivity', G.conn, 'conn'); add('Total Depth', G.td, 'td'); add('Node Count', G.nc, 'nc'); add('Mean Depth', G.md, 'md');
  add('RA', G.ra, 'ra'); add('RRA', G.rra, 'rra'); add('Integration [HH]', G.integ, 'integ'); add('Control', G.ctrl, 'control');
  if (G.depth && V.depth) res.comps.push(valCmp(RL('Kedalaman dari ruang 1', 'Depth from room 1'), Array.from(G.depth, d => d < 0 ? NaN : d), Array.from(V.depth, d => d < 0 ? NaN : d), ids));
  // convex map (1.29): partisi, kecembungan, keutuhan ruang, hubungan antarruang
  if (JG.R0 && JG.R0.convex && S.vga) {
    const Vg = S.vga, G0 = Vg.grid, C = Val.convexCheck({ w: G0.w, h: G0.h, s: G0.s, x0: G0.x0, y0: G0.y0, filled: Vg.filled, label: R.label, k, walls: segsByRole('wall'), edges: R.edges });
    const tau = JG.R0.tau, below = C.conv.filter(v => !(v >= tau - 1e-12)).length, minC = Math.min(...C.conv.filter(v => isFinite(v)));
    res.convex = C;
    res.checks.push({ title: RL('Convex map: setiap sel masuk tepat satu ruang', 'Convex map: every cell in exactly one space'), text: RL('label sel dihitung ulang dari peta label', 'cell labels recounted from the label map'), ok: C.unlabeled === 0, value: RL(`${rpInt(C.unlabeled)} sel tanpa ruang`, `${rpInt(C.unlabeled)} cells without a space`) });
    res.checks.push({ title: RL('Convex map: kecembungan setiap ruang', 'Convex map: convexity of every space'), text: RL(`luas sel ÷ luas selubung cembung (gift wrapping, ditulis terpisah); batas ${rpN(tau, 3)}`, `cell area ÷ convex hull area (gift wrapping, written separately); threshold ${rpN(tau, 3)}`), ok: below === 0, value: RL(`terkecil ${rpN(minC, 4)}; ${rpInt(below)} ruang di bawah batas`, `minimum ${rpN(minC, 4)}; ${rpInt(below)} spaces below threshold`) });
    res.checks.push({ title: RL('Convex map: setiap ruang utuh', 'Convex map: every space is one piece'), text: RL('BFS 8 arah; langkah diuji dengan garis pandang langsung terhadap dinding', '8-way BFS; steps tested by direct line of sight against walls'), ok: C.split === 0, value: RL(`${rpInt(C.split)} ruang terpecah`, `${rpInt(C.split)} split spaces`) });
    res.checks.push({ title: RL('Convex map: hubungan antarruang dihitung ulang', 'Convex map: links between spaces recomputed'), text: RL('pasangan sel bertetangga di dua ruang yang ruas pusat–pusatnya tidak memotong dinding', 'neighbouring cell pairs in two spaces whose centre–centre segment crosses no wall'), ok: !C.onlyApp.length && !C.onlyVal.length,
      value: RL(`aplikasi ${rpInt(C.edgesApp)}, validator ${rpInt(C.edgesVal)}; hanya di aplikasi ${C.onlyApp.length}, hanya di validator ${C.onlyVal.length}`, `app ${rpInt(C.edgesApp)}, validator ${rpInt(C.edgesVal)}; app only ${C.onlyApp.length}, validator only ${C.onlyVal.length}`) });
    res.comps.push(valCmp(RL('Kecembungan ruang', 'Space convexity'), R.rooms.map(r => r.conv), C.conv, ids, { tol: 1e-9 }));
  }
  res.checks.push({ title: RL('Jumlah cincin', 'Number of rings'), text: RL('cincin = sisi − ruang + komponen (union-find sendiri)', 'rings = edges − rooms + components (own union-find)'), ok: G.rings === V.rings && G.comps === V.comps, value: `${G.rings} / ${V.rings}` });
  return res;
}

/* ---------------- model regresi ---------------- */
async function valModel() {
  if (typeof MD === 'undefined' || !MD.last || !MD.last.D) return null;
  const R = MD.last, f = R.fit; let V;
  try { V = Val.ols(R.D.X, R.D.y); } catch (e) { return { key: 'model', unavailable: e.message, comps: [], checks: [], notes: [] }; }
  const names = ['Intercept'].concat(R.xs.map(x => TRANSFORMS[x.tr].name(x.col))), pid = names.map((_, j) => j);
  const res = { key: 'model', ids: pid, names, comps: [], checks: [], notes: [], ols: V, xy: () => [NaN, NaN] };
  const lab = (c, labels) => Object.assign(c, { idLabels: labels });
  res.comps.push(lab(valCmp('β (Estimate)', Array.from(f.beta), Array.from(V.beta), pid), names));
  res.comps.push(lab(valCmp('Std Error', Array.from(f.se), Array.from(V.se), pid), names));
  res.comps.push(lab(valCmp('t Ratio', Array.from(f.t), Array.from(V.t), pid), names));
  res.comps.push(lab(valCmp('RSquare / RSquare Adj / RMSE', [f.r2, f.r2adj, f.rmse], [V.r2, V.r2adj, V.rmse], [0, 1, 2]), ['RSquare', 'RSquare Adj', 'RMSE']));
  const rows = R.D.idx || R.D.y.map((_, i) => i);
  res.comps.push(valCmp(RL('Prediksi (fitted)', 'Predicted (fitted)'), Array.from(f.fitted), Array.from(V.fitted), rows));
  res.comps.push(valCmp('Residual', Array.from(f.resid), Array.from(V.resid), rows));
  res.data = R.D;
  return res;
}

/* ---------------- jalankan semua ---------------- */
async function valRunAll(K) {
  // teks pemeriksaan disusun dalam bahasa laporan → bahasa ikut menjadi bagian sidik cache
  const out = {}, t0 = performance.now(), sigWalls = segsByRole('wall').length + ':' + segsByRole('axial').length + ':' + (S.links || []).length + ':' + RP.lang;
  const job = async (key, M, fn) => { try { out[key] = M ? await valCached(key, valSig(M, K + ':' + sigWalls), fn) : await fn(); } catch (e) { console.error(e); out[key] = { key, unavailable: e.message, comps: [], checks: [], notes: [] }; } };
  if (S.vga && S.vga.attrNames && S.vga.attrNames.length) await job('vga', S.vga, () => valVGA(K));
  if (S.axial && S.axial.attrNames && S.axial.attrNames.length) await job('axial', S.axial, () => valAxial(K));
  if (S.seg && S.seg.attrNames && S.seg.attrNames.length) await job('seg', S.seg, () => valSeg(K));
  await job('isoPoint', null, valIsoPoint);
  await job('isoPath', null, () => valIsoPath(K));
  await job('jg', null, valJgraph);
  if (typeof valAllLine === 'function') await job('allline', null, valAllLine);
  if (typeof valAgents === 'function') await job('agents', null, valAgents);
  await job('model', null, valModel);
  for (const k of Object.keys(out)) if (!out[k]) delete out[k];
  out.ms = performance.now() - t0; out.K = K;
  VAL.last = out;
  return out;
}

/* =====================================================================
 * LAPORAN
 * ===================================================================== */
const VAL_TITLES = () => ({ vga: 'VGA', axial: RL('Axial', 'Axial'), seg: RL('Segmen', 'Segment'), isoPoint: RL('Isovist titik', 'Point isovist'), isoPath: RL('Jalur isovist', 'Isovist path'), jg: 'J-graph', allline: RL('All-line & fewest-line map', 'All-line & fewest-line map'), agents: RL('Agen (uji ulang stokastik)', 'Agents (stochastic re-runs)'), model: RL('Model regresi', 'Regression model') });
function valVerdict(c) {
  if (c.allIdent) return `<span class="vok">${RL('identik', 'identical')}</span>`;
  if (c.allWithin) return `<span class="vok">${RL('sesuai (≤ 0,01 %)', 'agrees (≤ 0.01 %)')}</span>`;
  if (c.group === 'exact') return `<span class="vexp">${RL('beda — pendekatan depthmapX', 'differs — depthmapX approximation')}</span>`;
  return `<span class="vbad">${RL('BERBEDA — periksa', 'DIFFERS — check')}</span>`;
}
function valSummaryRows(list) {
  return list.map(c => [rpE(c.label) + (c.group === 'exact' ? ' <sup>e</sup>' : ''), rpInt(c.n + c.bothNaN) + (c.nanMis ? ` <span class="vbad">(+${c.nanMis} NaN)</span>` : ''),
    rpN(c.pctIdent, 2) + ' %', valE(c.me), valE(c.mae), valE(c.rmse), valE(c.maxAbs), isFinite(c.mape) ? rpN(c.mape, 4) + ' %' : '–',
    isFinite(c.slope) ? rpN(c.slope, 6) : '–', isFinite(c.intercept) ? valE(c.intercept) : '–', isFinite(c.r2) ? rpN(c.r2, 6) : (c.constant ? RL('konstan', 'constant') : '–'), valVerdict(c)]);
}
const VAL_HEAD = () => [RL('Ukuran', 'Measure'), 'n', RL('Identik', 'Identical'), 'ME', 'MAE', 'RMSE', RL('Maks |e|', 'Max |e|'), 'MAPE', RL('b (kemiringan)', 'b (slope)'), RL('a (intersep)', 'a (intercept)'), 'R²', RL('Kesimpulan', 'Verdict')];

/* bagian di dalam bab analisis */
function rpValSection(key, o) {
  const R = RP.val && RP.val[key]; if (!o.recheck || !R) return '';
  let h = rpH2(key === 'agents' ? RL('Uji ulang stokastik simulasi agen', 'Stochastic re-runs of the agent simulation') : key === 'allline' ? RL('Verifikasi ulang all-line & fewest-line map', 'Re-check of the all-line & fewest-line maps') : RL('Verifikasi ulang perhitungan (validasi independen)', 'Independent re-computation (verification)'));
  if (R.unavailable) return h + `<p class="vbad">${rpE(R.unavailable)}</p>`;
  h += `<p>${valMethodText(key, R)}</p>`;
  for (const n of R.notes || []) h += `<p class="small">${n}</p>`;
  if (R.checks && R.checks.length) h += rpTable([RL('Pemeriksaan', 'Check'), RL('Cara', 'How'), RL('Hasil', 'Result'), RL('Status', 'Status')],
    R.checks.map(c => [c.title, c.text, c.value, c.ok ? `<span class="vok">${RL('lulus', 'passed')}</span>` : `<span class="vbad">${RL('TIDAK LULUS', 'FAILED')}</span>`]), RL('Pemeriksaan struktur (graf/sudut/kekekalan).', 'Structural checks (graph/angles/conservation).'), { cls: 'small' });
  const impl = R.comps.filter(c => c.group !== 'exact'), ex = R.comps.filter(c => c.group === 'exact');
  if (impl.length) h += rpTable(VAL_HEAD(), valSummaryRows(impl), RL(`Verifikasi implementasi: nilai aplikasi dibandingkan dengan nilai yang dihitung ulang oleh validator (definisi sama, kode berbeda). e = aplikasi − validator. Data lengkap per elemen di Lampiran D.`, `Implementation verification: application values compared with values recomputed by the validator (same definition, different code). e = application − validator. Full per-element data in Appendix D.`), { cls: 'small vtab', num: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10] });
  if (ex.length) {
    h += rpTable(VAL_HEAD(), valSummaryRows(ex), RL('Perbandingan dengan definisi eksak (<sup>e</sup>): ukuran yang di depthmapX memakai pendekatan dibandingkan dengan perhitungan matematis eksak. Selisih di sini BUKAN kesalahan program, melainkan besarnya pendekatan.', 'Comparison with the exact definition (<sup>e</sup>): measures that depthmapX approximates are compared with the exact mathematical computation. Differences here are NOT program errors but the size of the approximation.'), { cls: 'small vtab', num: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10] });
    h += '<ul class="small">' + ex.filter(c => c.note).map(c => `<li><b>${rpE(c.label)}</b>: ${c.note}</li>`).join('') + '</ul>';
  }
  // grafik aplikasi vs validator untuk ukuran utama
  const main = R.comps.find(c => c.label === R.main && c.group !== 'exact') || impl.find(c => c.n >= 3 && !c.constant);
  if (main && main.n >= 3) {
    const pts = main.rows.filter(r => isFinite(r.a) && isFinite(r.v));
    h += rpFig(rpScatter(pts.map(r => r.v), pts.map(r => r.a), { xl: RL('Validator', 'Validator') + ': ' + main.label, yl: RL('Aplikasi', 'Application') + ': ' + main.label }),
      RL(`Nilai aplikasi terhadap nilai validator untuk <b>${rpE(main.label)}</b> (n = ${main.n}). Semua titik pada garis y = x berarti hasil identik; regresi: b = ${rpN(main.slope, 6)}, a = ${valE(main.intercept)}, R² = ${rpN(main.r2, 6)}.`,
        `Application against validator values for <b>${rpE(main.label)}</b> (n = ${main.n}). All points on the line y = x means identical results; regression: b = ${rpN(main.slope, 6)}, a = ${valE(main.intercept)}, R² = ${rpN(main.r2, 6)}.`));
  }
  h += valWorked(key, R);
  return h;
}

/* teks metode per analisis */
function valMethodText(key, R) {
  const K = (RP.val && RP.val.K) || 30;
  const samp = (n, col) => n <= K || R.ids.length >= n ? RL(`semua ${rpInt(n)} elemen`, `all ${rpInt(n)} elements`)
    : RL(`${rpInt(R.ids.length)} elemen sampel dari ${rpInt(n)}: elemen diurutkan menurut <i>${rpE(col)}</i>, lalu diambil pada kuantil (j + ½)/${R.ids.length} sehingga seluruh rentang nilai terwakili (sampel tetap, dapat diulang)`, `${rpInt(R.ids.length)} sample elements out of ${rpInt(n)}: elements sorted by <i>${rpE(col)}</i> and taken at quantiles (j + ½)/${R.ids.length} so the whole value range is represented (fixed, repeatable sample)`);
  switch (key) {
    case 'vga': return RL(`Validator VGA ditulis terpisah (<code>validate.js</code>) dan tidak memanggil fungsi analisis aplikasi. (1) <b>Graf</b>: keterlihatan setiap pasangan sel diuji langsung dengan perpotongan ruas pusat sel–pusat sel terhadap setiap dinding (aplikasi memakai raster bayangan dinding). (2) <b>Ukuran</b>: BFS sederhana dari setiap sel sampel menghasilkan histogram kedalaman, lalu rumus di bagian Metode ditulis ulang. (3) <b>Isovist</b>: ${R.isoBig ? 'poligon dari metode lengkap (sinar ke semua ujung dinding) dengan rumus ukuran ditulis ulang' : 'poligon dibangun ulang dengan sinar <i>brute force</i> ke semua ujung dinding dan titik silang dinding (tanpa grid), lalu luas, keliling, radial, drift, dan oklusivitas dihitung ulang'}. Sampel: ${samp(R.n, R.main)}.`,
      `The VGA validator is written separately (<code>validate.js</code>) and calls none of the application's analysis functions. (1) <b>Graph</b>: visibility of each cell pair is tested directly by intersecting the centre–centre segment with every wall (the app rasterises wall shadows). (2) <b>Measures</b>: a plain BFS from each sample cell gives the depth histogram, then the formulas of the Method section are rewritten. (3) <b>Isovist</b>: ${R.isoBig ? 'polygon from the full method (rays to every wall end) with rewritten measure formulas' : 'polygon rebuilt with brute-force rays to every wall end and wall crossing (no grid), then area, perimeter, radials, drift and occlusivity recomputed'}. Sample: ${samp(R.n, R.main)}.`);
    case 'axial': return RL(`Validator axial: (1) graf dibangun ulang dengan menguji jarak terdekat SETIAP pasangan garis (aplikasi: sapuan sumbu x); (2) BFS sederhana per garis dan rumus kedalaman, integrasi, entropi, harmonic mean depth, intensity ditulis ulang; (3) choice eksak dihitung dengan cara <i>menghitung jalur</i>: CH(v) = Σ σ<sub>sv</sub>σ<sub>vt</sub>/σ<sub>st</sub> untuk setiap pasangan s, t dengan d(s,v) + d(v,t) = d(s,t) (aplikasi: akumulasi Brandes). Sampel: ${samp(R.n, R.main)}${R.choiceN ? `; choice: ${rpInt(R.choiceN)} garis` : ''}.`,
      `Axial validator: (1) graph rebuilt by testing the shortest distance of EVERY pair of lines (app: x-axis sweep); (2) plain BFS per line and rewritten formulas for depth, integration, entropy, harmonic mean depth, intensity; (3) exact choice computed by <i>path counting</i>: CH(v) = Σ σ<sub>sv</sub>σ<sub>vt</sub>/σ<sub>st</sub> over pairs s, t with d(s,v) + d(v,t) = d(s,t) (app: Brandes accumulation). Sample: ${samp(R.n, R.main)}${R.choiceN ? `; choice: ${rpInt(R.choiceN)} lines` : ''}.`);
    case 'seg': return RL(`Validator segmen: (1) sudut belok setiap sambungan dihitung ulang dari koordinat; (2) ${R.at === 'tulip' ? 'Dijkstra biasa (antrean biner) pada state segmen dengan bobot bin tulip (aplikasi: antrean ember/Dial seperti depthmapX)' : R.at === 'angular' ? 'Dijkstra per segmen dengan definisi depthmapX (kunjungan sekali per segmen), ditulis ulang' : 'Dijkstra eksak'}; TD, NC, integrasi, NAIN dihitung ulang. Sampel: ${samp(R.n, R.main)}.`,
      `Segment validator: (1) the turning angle of every connection recomputed from coordinates; (2) ${R.at === 'tulip' ? 'plain Dijkstra (binary heap) on segment states with tulip bin weights (app: bucket/Dial queue like depthmapX)' : R.at === 'angular' ? 'per-segment Dijkstra with the depthmapX definition (each segment visited once), rewritten' : 'exact Dijkstra'}; TD, NC, integration, NAIN recomputed. Sample: ${samp(R.n, R.main)}.`);
    case 'isoPoint': case 'isoPath': return RL(`Poligon isovist dibangun ulang dengan sinar <i>brute force</i> ke setiap ujung dinding dan titik silang dinding (a − ε, a, a + ε; ε = 10⁻⁶ rad) terhadap semua dinding tanpa grid; ukuran dihitung ulang dengan rumus shoelace dan oklusivitas = panjang tepi yang tidak terletak pada dinding mana pun. ${key === 'isoPath' ? `Bingkai: ${R.ids.length <= K ? 'semua' : rpInt(R.ids.length) + ' bingkai tersebar merata'}.` : ''}`,
      `The isovist polygon is rebuilt with brute-force rays to every wall end and wall crossing (a − ε, a, a + ε; ε = 10⁻⁶ rad) against all walls without a grid; measures recomputed with the shoelace formula and occlusivity = length of edges not lying on any wall. ${key === 'isoPath' ? `Frames: ${R.ids.length <= K ? 'all' : rpInt(R.ids.length) + ' evenly spread frames'}.` : ''}`);
    case 'agents': return RL('Simulasi agen memakai bilangan acak, jadi tidak ada "nilai benar" untuk satu sel. Yang diuji: (1) apakah pola Gate Counts stabil bila simulasi diulang dengan benih berbeda — korelasi rata-rata ulangan ganjil dan genap di semua sel, dikoreksi Spearman–Brown; (2) apakah benih yang sama memberi hasil yang sama persis (reprodusibilitas).', 'Agent simulation uses random numbers, so there is no single "true value" for a cell. What is tested: (1) whether the Gate Counts pattern is stable when the simulation is repeated with different seeds — correlation of the odd- and even-run means across all cells, Spearman–Brown corrected; (2) whether the same seed gives exactly the same result (reproducibility).');
    case 'allline': return RL('Validator all-line map (<code>Val.allLineCheck</code>): jarak setiap sudut dinding ke setiap garis, perpotongan sejati setiap garis dengan setiap ruas dinding, perbandingan semua pasangan garis (kembar dan hubungan, dengan jarak terdekat dua ruas), dan jumlah kelompok terhubung dengan union-find sendiri. Semua garis diperiksa.', 'All-line map validator (<code>Val.allLineCheck</code>): distance of every wall corner to every line, proper crossing of every line with every wall segment, comparison of all line pairs (duplicates and connections, using the shortest distance between two segments), and the number of connected groups with its own union-find. All lines are checked.');
    case 'jg': return RL('Validator J-graph: BFS sederhana antarruang, rumus kedalaman/RA/RRA/integrasi/control ditulis ulang, jumlah komponen dengan union-find sendiri. Semua ruang diperiksa.', 'J-graph validator: plain BFS between rooms, rewritten depth/RA/RRA/integration/control formulas, components counted with an own union-find. All rooms are checked.');
    case 'model': return RL('Validator regresi: koefisien dihitung ulang dengan persamaan normal β = (XᵀX)⁻¹Xᵀy dan eliminasi Gauss–Jordan berpivot (aplikasi: dekomposisi QR Householder — metode numerik berbeda). Galat baku, t, R², RMSE, prediksi, dan residual dibandingkan.', 'Regression validator: coefficients recomputed with the normal equations β = (XᵀX)⁻¹Xᵀy and pivoted Gauss–Jordan elimination (app: Householder QR decomposition — a different numerical method). Standard errors, t, R², RMSE, fitted values and residuals are compared.');
  }
  return '';
}

/* contoh hitung manual (VGA, axial, J-graph): satu elemen di tengah sampel */
function valWorked(key, R) {
  if (!R.vm || !R.vm.length || !['vga', 'axial', 'jg'].includes(key)) return '';
  const pick = (() => {
    const arr = R.vm.filter(o => key === 'axial' ? isFinite(o.byR[0].integ) : isFinite(o.integ));
    if (!arr.length) return null;
    const val = o => key === 'axial' ? o.byR[0].integ : o.integ;
    return arr.slice().sort((a, b) => val(a) - val(b))[Math.floor(arr.length / 2)];
  })();
  if (!pick) return '';
  const z = key === 'axial' ? Object.assign({}, pick.byR[0], { hist: pick.hist }) : pick;
  const k = z.nc, hist = z.hist, rows = [];
  let sumN = 0, sumD = 0, sumE = 0;
  const pDen = key === 'axial' ? k : k - 1;
  for (let d = 0; d < hist.length; d++) {
    const c = hist[d] || 0; if (key === 'axial' && R.radii && R.radii[0] > 0 && d > R.radii[0]) break;
    sumN += c; sumD += d * c;
    const p = d > 0 && c ? c / pDen : NaN, pl = isFinite(p) ? -p * Math.log2(p) : NaN; if (isFinite(pl)) sumE += pl;
    rows.push([String(d), rpInt(c), rpInt(d * c), d > 0 ? valV(p) : '–', d > 0 ? valV(pl) : '–']);
  }
  rows.push([`<b>Σ</b>`, `<b>${rpInt(sumN)}</b>`, `<b>${rpInt(sumD)}</b>`, '', `<b>${valV(sumE)}</b>`]);
  const name = key === 'vga' ? RL('sel', 'cell') : key === 'axial' ? RL('garis', 'line') : RL('ruang', 'room');
  const idTxt = key === 'jg' ? String(pick.id + 1) : String(pick.id);
  const xy = R.xy ? R.xy(pick.id) : [NaN, NaN];
  let h = `<h3>${RL('Contoh perhitungan manual', 'Worked example')}: ${name} ${idTxt}${isFinite(xy[0]) ? ` (x = ${valV(xy[0])}, y = ${valV(xy[1])})` : ''}</h3>`;
  h += `<p class="small">${RL(`Elemen dengan integrasi di tengah sampel. Hitung ulang dengan kalkulator atau Excel dari tabel kedalaman ini: n<sub>d</sub> = banyaknya ${name} pada kedalaman d${key === 'axial' && R.radii && R.radii[0] > 0 ? ` (radius ${R.radii[0]})` : ''}.`, `The element with the middle integration value of the sample. Recompute with a calculator or Excel from this depth table: n<sub>d</sub> = number of ${name}s at depth d${key === 'axial' && R.radii && R.radii[0] > 0 ? ` (radius ${R.radii[0]})` : ''}.`)}</p>`;
  h += rpTable(['d', 'n<sub>d</sub>', 'd · n<sub>d</sub>', `p<sub>d</sub> = n<sub>d</sub>/${key === 'axial' ? 'k' : '(k − 1)'}`, '−p<sub>d</sub> log<sub>2</sub> p<sub>d</sub>'], rows, RL('Histogram kedalaman untuk contoh perhitungan.', 'Depth histogram for the worked example.'), { cls: 'small narrow', num: [1, 2, 3, 4] });
  const lines = [
    `k (Node Count) = Σ n<sub>d</sub> = <b>${rpInt(k)}</b>`,
    `TD = Σ d·n<sub>d</sub> = <b>${rpInt(z.td)}</b>`,
    `MD = TD / (k − 1) = ${rpInt(z.td)} / ${rpInt(k - 1)} = <b>${valV(z.md)}</b>`,
    `RA = 2(MD − 1) / (k − 2) = 2(${valV(z.md)} − 1) / ${rpInt(k - 2)} = <b>${valV(z.ra)}</b>`,
    `D<sub>k</sub> = 2{k[log<sub>2</sub>((k + 2)/3) − 1] + 1} / [(k − 1)(k − 2)] = 2{${rpInt(k)}[log<sub>2</sub>(${rpInt(k + 2)}/3) − 1] + 1} / (${rpInt(k - 1)} × ${rpInt(k - 2)}) = <b>${valV(z.D)}</b>`,
    `RRA = RA / D<sub>k</sub> = <b>${valV(z.rra)}</b>`,
    `Integration [HH] = D<sub>k</sub> / RA = 1 / RRA = <b>${valV(key === 'jg' ? pick.integ : z.integ)}</b>`,
    `${key === 'axial' ? 'Entropy' : 'Visual Entropy'} = Σ −p<sub>d</sub> log<sub>2</sub> p<sub>d</sub> = <b>${valV(z.ent !== undefined ? z.ent : sumE)}</b>`
  ];
  if (key === 'jg') lines.pop();
  if (key === 'vga') lines.splice(0, 0, `Connectivity = n<sub>1</sub> = <b>${rpInt(hist[1] || 0)}</b>`);
  h += '<ol class="worked">' + lines.map(l => `<li>${l}</li>`).join('') + '</ol>';
  // nilai aplikasi untuk elemen yang sama
  const M = key === 'vga' ? S.vga : key === 'axial' ? S.axial : null;
  if (M) {
    const suf = key === 'vga' ? (R.rad > 0 ? ' R' + R.rad : '') : (R.radii[0] > 0 ? ' R' + R.radii[0] : '');
    const col = key === 'vga' ? 'Visual Integration [HH]' + suf : 'Integration [HH]' + suf;
    if (M.attrs.has(col)) h += `<p class="small">${RL('Nilai di aplikasi untuk elemen yang sama', 'Application value for the same element')}: <i>${rpE(col)}</i> = <b>${valV(M.attrs.get(col)[pick.id])}</b>.</p>`;
  } else if (key === 'jg' && JG.G) h += `<p class="small">${RL('Nilai di aplikasi', 'Application value')}: Integration [HH] = <b>${valV(JG.G.integ[pick.id])}</b>.</p>`;
  return h;
}

/* bab ringkasan validasi (sebelum kesimpulan) */
function rpSecValSummary(o) {
  const V = RP.val; if (!o.recheck || !V) return '';
  const keys = ['vga', 'isoPoint', 'isoPath', 'axial', 'seg', 'jg', 'model'].filter(k => V[k] && !V[k].unavailable);
  if (!keys.length) return '';
  const T = VAL_TITLES();
  let h = rpH1(RL('Validasi independen: ringkasan dan cara memeriksa ulang', 'Independent validation: summary and how to re-check'));
  h += `<p>${RL('Aplikasi ini dibuat untuk pendidikan dan penelitian. Karena itu hasilnya <b>tidak untuk dipercaya begitu saja</b>: setiap ukuran dihitung ulang oleh validator yang ditulis terpisah dengan algoritma yang sengaja sederhana, lalu dibandingkan per elemen. Rumus, data, dan contoh hitung manual dilampirkan agar siapa pun dapat memeriksa ulang — dengan kalkulator, Excel, atau perangkat lunak lain seperti depthmapX. Bila menemukan perbedaan, laporkan; di situlah iklim akademik dibangun.',
    'This application is made for education and research. Its results are therefore <b>not to be taken on trust</b>: every measure is recomputed by a separately written validator using deliberately simple algorithms, then compared element by element. Formulas, data and worked examples are attached so anyone can re-check them — with a calculator, Excel, or other software such as depthmapX. If you find a difference, report it; this is how an academic culture is built.')}</p>`;
  h += rpH2(RL('Statistik ketelitian', 'Accuracy statistics'));
  h += rpEq('<i>e<sub>i</sub></i> = <i>a<sub>i</sub></i> − <i>v<sub>i</sub></i>, &nbsp; ME = (1/n) Σ <i>e<sub>i</sub></i>, &nbsp; MAE = (1/n) Σ |<i>e<sub>i</sub></i>|, &nbsp; RMSE = √[(1/n) Σ <i>e<sub>i</sub></i><sup>2</sup>]',
    RL('<i>a<sub>i</sub></i> = nilai aplikasi, <i>v<sub>i</sub></i> = nilai validator untuk elemen <i>i</i>. ME (mean error) menunjukkan bias (+ = aplikasi lebih besar); MAE dan RMSE menunjukkan besar selisih rata-rata.', '<i>a<sub>i</sub></i> = application value, <i>v<sub>i</sub></i> = validator value for element <i>i</i>. ME (mean error) shows bias (+ = application larger); MAE and RMSE show the average size of the difference.'));
  h += rpEq('%selisih<sub><i>i</i></sub> = |<i>e<sub>i</sub></i>| / |<i>v<sub>i</sub></i>| × 100, &nbsp; MAPE = rata-rata %selisih (<i>v<sub>i</sub></i> ≠ 0), &nbsp; <i>a<sub>i</sub></i> = a + b·<i>v<sub>i</sub></i> (OLS) → b, a, R<sup>2</sup>'.replace('rata-rata', RL('rata-rata', 'mean of')),
    RL('Identik = |<i>e</i>| ≤ 10⁻⁹·max(1, |<i>v</i>|) (selisih pembulatan angka komputer, ±15 digit); sesuai = |<i>e</i>| ≤ 0,01 % dari |<i>v</i>|. Hasil sempurna: b = 1, a = 0, R² = 1. NaN (tak terdefinisi, mis. elemen terpencil) di kedua sisi dihitung sama.', 'Identical = |<i>e</i>| ≤ 10⁻⁹·max(1, |<i>v</i>|) (computer rounding, ±15 digits); agrees = |<i>e</i>| ≤ 0.01 % of |<i>v</i>|. Perfect result: b = 1, a = 0, R² = 1. NaN (undefined, e.g. isolated elements) on both sides counts as equal.'));
  h += rpH2(RL('Ringkasan semua analisis', 'Summary of all analyses'));
  const rows = [];
  for (const k of keys) {
    const R = V[k], impl = R.comps.filter(c => c.group !== 'exact'), ex = R.comps.filter(c => c.group === 'exact');
    const nI = impl.filter(c => c.allIdent).length, nW = impl.filter(c => !c.allIdent && c.allWithin).length, nB = impl.length - nI - nW;
    const ck = (R.checks || []).filter(c => c.ok).length + '/' + (R.checks || []).length;
    const worst = impl.reduce((m, c) => Math.max(m, isFinite(c.maxPct) ? c.maxPct : 0), 0);
    rows.push([T[k], rpInt(R.ids ? R.ids.length : 0), String(impl.length), `${nI} / ${nW} / ${nB ? `<span class="vbad">${nB}</span>` : 0}`, (R.checks || []).length ? ck : '–', isFinite(worst) ? rpN(worst, 6) + ' %' : '–', ex.length ? String(ex.length) : '–', rpN((R.ms || 0) / 1000, 2) + ' s']);
  }
  h += rpTable([RL('Analisis', 'Analysis'), RL('Elemen diperiksa', 'Elements checked'), RL('Ukuran', 'Measures'), RL('Identik / sesuai / berbeda', 'Identical / agree / differ'), RL('Pemeriksaan struktur lulus', 'Structural checks passed'), RL('%selisih maks', 'Max %diff'), RL('Pembanding eksak', 'Exact comparisons'), RL('Waktu', 'Time')], rows,
    RL('Ringkasan verifikasi ulang. Rincian di bagian "Verifikasi ulang perhitungan" setiap bab dan data per elemen di Lampiran D.', 'Summary of the re-computation. Details in the "Independent re-computation" part of each chapter and per-element data in Appendix D.'), { cls: 'small', num: [1, 2, 5, 7] });
  if (V.isoPoint && !V.isoPoint.unavailable) {
    h += rpValSection('isoPoint', o).replace(/<h2>([\d.]+) [^<]*<\/h2>/, (m0, num) => `<h2>${num} ${RL('Isovist titik (alat Isovist)', 'Point isovist (Isovist tool)')}: ${RL('verifikasi ulang', 're-computation')}</h2>`);
    h += `<p class="small">${RL(`Titik pandang: x = ${valV(S.iso.px)}, y = ${valV(S.iso.py)}. Daftar simpul poligon ada di Lampiran D.`, `Viewpoint: x = ${valV(S.iso.px)}, y = ${valV(S.iso.py)}. The polygon vertex list is in Appendix D.`)}</p>`;
  }
  h += rpH2(RL('Cara memeriksa ulang sendiri', 'How to re-check it yourself'));
  h += `<ol class="small">
    <li>${RL('<b>Dengan tangan / kalkulator</b>: pakai tabel "Contoh perhitungan manual" di bab VGA/axial/J-graph. Hitung TD, MD, RA, D<sub>k</sub>, dan integrasi dengan rumus yang tertulis, lalu bandingkan dengan nilai aplikasi.', '<b>By hand / calculator</b>: use the "Worked example" tables in the VGA/axial/J-graph chapters. Compute TD, MD, RA, D<sub>k</sub> and integration with the given formulas and compare with the application value.')}</li>
    <li>${RL('<b>Dengan Excel / LibreOffice</b>: unduh <i>data validasi (CSV)</i> dari jendela laporan. Kolom: analisis, ukuran, jenis, elemen, x, y, nilai_aplikasi, nilai_validator, selisih, persen. Contoh rumus integrasi dari k dan TD di sel A2, B2: <code>=2*(A2*(LOG((A2+2)/3;2)-1)+1)/((A2-1)*(A2-2))/(2*(B2/(A2-1)-1)/(A2-2))</code>.', '<b>With Excel / LibreOffice</b>: download the <i>validation data (CSV)</i> from the report window. Columns: analysis, measure, kind, element, x, y, app_value, validator_value, difference, percent. Example integration formula from k and TD in cells A2, B2: <code>=2*(A2*(LOG((A2+2)/3,2)-1)+1)/((A2-1)*(A2-2))/(2*(B2/(A2-1)-1)/(A2-2))</code>.')}</li>
    <li>${RL('<b>Dengan depthmapX</b>: ekspor denah/garis ke DXF (menu File), buka di depthmapX 0.8.0, jalankan analisis dengan pengaturan yang sama (lihat Lampiran C), ekspor tabel atribut, lalu bandingkan per elemen dengan koordinat x, y. Perbandingan resmi yang sudah dilakukan ada di <code>docs/KESESUAIAN_DEPTHMAPX.md</code>.', '<b>With depthmapX</b>: export the plan/lines to DXF (File menu), open in depthmapX 0.8.0, run the analysis with the same settings (see Appendix C), export the attribute table and compare per element by x, y coordinates. The official comparison already done is in <code>docs/KESESUAIAN_DEPTHMAPX.md</code>.')}</li>
    <li>${RL('<b>Dengan kode</b>: validator ada di <code>dev/src/validate.js</code> dan diuji terhadap mesin aplikasi dengan <code>node dev/test/validate.test.js</code> (kode terbuka, GPL-3.0).', '<b>With code</b>: the validator lives in <code>dev/src/validate.js</code> and is tested against the application engine with <code>node dev/test/validate.test.js</code> (open source, GPL-3.0).')}</li>
  </ol>`;
  return h;
}

/* Lampiran D: data pembanding lengkap per elemen */
function rpSecValAppendix(o) {
  const V = RP.val; if (!o.recheck || !V) return '';
  const T = VAL_TITLES();
  let h = `<h2>D. ${RL('Data validasi per elemen', 'Per-element validation data')}</h2><p class="small">${RL('Setiap baris = satu elemen yang diperiksa: nomor elemen, koordinat pusatnya, lalu untuk setiap ukuran: nilai aplikasi (a), nilai validator (v), dan selisih e = a − v. Nilai ditulis dengan 9 angka bermakna agar bisa dihitung ulang.', 'Each row = one checked element: element number, its centre coordinates, then for each measure: application value (a), validator value (v) and difference e = a − v. Values are written with 9 significant digits so they can be recomputed.')}</p>`;
  let sub = 0;
  for (const k of ['vga', 'isoPoint', 'isoPath', 'axial', 'seg', 'jg', 'model']) {
    const R = V[k]; if (!R || R.unavailable || !R.comps.length) continue;
    sub++;
    h += `<h3>D.${sub} ${T[k]}</h3>`;
    // kelompokkan ukuran yang memakai daftar elemen yang sama, 3 ukuran per tabel
    const groups = new Map();
    for (const c of R.comps) { const key = c.rows.map(r => r.id).join(',') + '|' + (c.idLabels || []).join(','); if (!groups.has(key)) groups.set(key, []); groups.get(key).push(c); }
    for (const list of groups.values()) {
      for (let a = 0; a < list.length; a += 3) {
        const part = list.slice(a, a + 3), ids = part[0].rows.map(r => r.id);
        const head = [RL('Elemen', 'Element'), 'x', 'y'].concat(...part.map(c => [`${rpE(c.label)}${c.group === 'exact' ? '<sup>e</sup>' : ''} (a)`, '(v)', 'e']));
        const rows = ids.map((id, j) => {
          const xy = R.xy ? R.xy(id) : [NaN, NaN];
          const lab = part[0].idLabels ? rpE(part[0].idLabels[j]) : k === 'jg' ? String(id + 1) : String(id);
          return [lab, valV(xy[0]), valV(xy[1])].concat(...part.map(c => { const r = c.rows[j]; return [valV(r.a), valV(r.v), r.ok ? valE(r.e) : `<span class="${c.group === 'exact' ? 'vexp' : 'vbad'}">${valE(r.e)}</span>`]; }));
        });
        h += rpTable(head, rows, RL(`${T[k]}: ${part.map(c => rpE(c.label)).join(', ')}.`, `${T[k]}: ${part.map(c => rpE(c.label)).join(', ')}.`), { cls: 'small vdata', num: Array.from({ length: head.length - 1 }, (_, i) => i + 1) });
      }
    }
    if (R.graph && R.graph.ex && R.graph.ex.length) {
      h += rpTable([RL('Sel asal', 'From cell'), RL('Sel tujuan', 'To cell'), RL('Aplikasi', 'App'), RL('Validator', 'Validator')], R.graph.ex.map(e => (R.graph.per ? [String(e[0]), String(e[1]), e[2] ? RL('terlihat', 'visible') : RL('terhalang', 'blocked'), e[3] ? RL('terlihat', 'visible') : RL('terhalang', 'blocked')] : [String(e[0]), String(e[1]), e[2], ''])),
        RL('Contoh pasangan yang berbeda pada pemeriksaan graf.', 'Example pairs that differ in the graph check.'), { cls: 'small' });
    }
    if (k === 'isoPoint' && R.poly) {
      const P = R.poly, n = Math.min(P.m, 400);
      h += rpTable(['#', 'x', 'y'], Array.from({ length: n }, (_, i) => [String(i + 1), valV(P.xs[i]), valV(P.ys[i])]), RL(`Simpul poligon isovist titik dari validator (${P.m} simpul${P.m > 400 ? ', 400 pertama' : ''}), berurutan berlawanan arah jarum jam — dapat dipakai untuk menghitung luas dengan rumus shoelace di Excel.`, `Point isovist polygon vertices from the validator (${P.m} vertices${P.m > 400 ? ', first 400' : ''}), counter-clockwise — can be used to compute the area with the shoelace formula in Excel.`), { cls: 'small narrow', num: [1, 2] });
    }
  }
  return h;
}

/* data validasi sebagai CSV (untuk Excel, LibreOffice, R, Python) */
function valCSV() {
  const V = VAL.last; if (!V) return '';
  const q = s => '"' + String(s).replace(/"/g, '""') + '"', num = v => (isFinite(v) ? String(v) : v === Infinity ? 'Infinity' : '');
  const out = ['analisis,ukuran,jenis,elemen,x,y,nilai_aplikasi,nilai_validator,selisih,persen,sesuai'];
  for (const k of ['vga', 'isoPoint', 'isoPath', 'axial', 'seg', 'jg', 'model']) {
    const R = V[k]; if (!R || !R.comps) continue;
    for (const c of R.comps) for (const r of c.rows) {
      const xy = R.xy ? R.xy(r.id) : [NaN, NaN];
      out.push([k, q(c.label), c.group === 'exact' ? 'definisi_eksak' : 'implementasi', r.id, num(xy[0]), num(xy[1]), num(r.a), num(r.v), num(r.e), num(r.pct), r.ok ? 1 : 0].join(','));
    }
  }
  return out.join('\n') + '\n';
}
async function valDownloadCSV() {
  if (!VAL.last) { if (!reportAvailable()) { toast('Belum ada hasil analisis untuk divalidasi.', 'warn'); return; } await valRunAll(valK()); }
  const csv = valCSV(); if (!csv) return;
  const d = new Date(), stamp = d.getFullYear() + String(d.getMonth() + 1).padStart(2, '0') + String(d.getDate()).padStart(2, '0');
  download(`validasi_sintaksruang_${stamp}.csv`, csv, 'text/csv;charset=utf-8');
  toast(tr(`Data validasi diunduh: ${fmtInt(csv.split('\n').length - 2)} baris.`), 'ok');
}
