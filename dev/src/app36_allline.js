/* =====================================================================
 * SintaksRuang 1.29 — All-line map & fewest-line map (alat depthmapX
 * "Make All-Line Map" dan "Reduce to Fewest-Line Map"). Mesin: allline.js.
 * Klik titik benih di ruang terbuka → tiga layer baru:
 *   ALL-LINE MAP, FEWEST-LINE (SUBSETS), FEWEST-LINE (MINIMAL).
 * Layer MINIMAL langsung berperan "Axial" (siap dianalisis); layer axial
 * lain dinonaktifkan sementara (peran lama bisa dikembalikan).
 * Validator independen: Val.allLineCheck (validate.js), bab laporan axial.
 * ===================================================================== */
var AL = { last: null, prev: null };

function alStart() {
  if (!segsByRole('wall').length) { toast('All-line map dibuat dari dinding. Ubah peran layer denah menjadi "Dinding" di panel kiri.', 'warn', 8000); return; }
  setTool('allline');
}
function alClick(wx, wy) {
  setTool('select');
  setTimeout(() => alRun([wx, wy]), 0);
}
async function alRun(seed) {
  const walls = Geo.mergeCollinear(segsByRole('wall'), 1e-9);
  let res = null;
  const ok = await withBusy('Membuat all-line map', async () => {
    setProgress(null, tr('Membuat all-line map dari sudut-sudut dinding…')); await nextPaint();
    const t0 = performance.now();
    const A = Geo.allLineMap(walls, seed);
    if (!(A.lines.length >= 4)) throw new Error(tr('Tidak ada garis yang terbentuk. Periksa apakah dinding membentuk ruang tertutup dan titik benih ada di dalamnya.'));
    setProgress(null, tr(`Mengurangi ${A.lines.length / 4} garis menjadi fewest-line map…`)); await nextPaint();
    const F = Geo.fewestLineMaps(A);
    res = { A, F, seed, ms: performance.now() - t0 };
  });
  if (!ok || !res) return;
  const { A, F } = res;
  // layer baru; peran axial lama diingat
  AL.prev = S.layers.filter(L => L.role === 'axial').map(L => [L.id, L.role]);
  for (const L of S.layers) if (L.role === 'axial') L.role = 'ignore';
  for (const nm of ['ALL-LINE MAP', 'FEWEST-LINE (SUBSETS)', 'FEWEST-LINE (MINIMAL)']) { const old = layerByName(nm); if (old) S.layers.splice(S.layers.indexOf(old), 1); }
  const La = addLayer('ALL-LINE MAP', A.lines, 'ignore', '#9aa4b2'); La.visible = false;
  const Ls = addLayer('FEWEST-LINE (SUBSETS)', F.subsets, 'ignore', '#f59e0b'); Ls.visible = false;
  // depthmapX bisa menyisakan 0 garis pada fewest-line (minimal) (mis. denah ruang-ruang berpintu tanpa pulau);
  // aplikasi tidak mengubah hasilnya, hanya memakai peta subsets untuk analisis dan memberi tahu pengguna
  const emptyMin = F.minimal.length < 4;
  const Lm = addLayer('FEWEST-LINE (MINIMAL)', F.minimal, emptyMin ? 'ignore' : 'axial', '#ef4444');
  if (emptyMin) { Ls.role = 'axial'; Ls.visible = true; }
  AL.last = { seed: res.seed, nAll: A.lines.length / 4, nS: F.subsets.length / 4, nM: F.minimal.length / 4, nVertex: A.nVertex, radials: A.radials.length, ms: Math.round(res.ms), ids: [La.id, Ls.id, Lm.id], A, F };
  geometryChanged('axial');
  logRun('allline', { seed: res.seed.map(v => +v.toPrecision(10)), all: AL.last.nAll, subsets: AL.last.nS, minimal: AL.last.nM, vertices: A.nVertex, radials: A.radials.length, ms: AL.last.ms });
  refreshAll();
  if (emptyMin) toast(tr(`All-line map: ${AL.last.nAll} garis dari ${A.nVertex} sudut dinding → fewest-line (subsets) ${AL.last.nS} garis → fewest-line (minimal) 0 garis (depthmapX memberi hasil yang sama pada denah ini). Layer SUBSETS dipakai untuk analisis axial. Bila garisnya terlalu sedikit, gambar garis axial dengan tangan.`), 'warn', 14000);
  else toast(tr(`All-line map: ${AL.last.nAll} garis dari ${A.nVertex} sudut dinding → fewest-line (subsets) ${AL.last.nS} garis → fewest-line (minimal) ${AL.last.nM} garis. Layer MINIMAL sekarang berperan Axial; layer axial lain dinonaktifkan. Jalankan analisis axial.`), 'ok', 12000);
}
function alRestore() {
  if (!AL.prev) { toast('Belum ada peran layer yang bisa dikembalikan.'); return; }
  for (const [id, role] of AL.prev) { const L = S.layers.find(l => l.id === id); if (L) L.role = role; }
  const m = layerByName('FEWEST-LINE (MINIMAL)'); if (m && m.role === 'axial') m.role = 'ignore';
  AL.prev = null; geometryChanged('axial'); refreshAll();
  toast('Peran layer axial sebelumnya dikembalikan.', 'ok');
}
/* pilih peta mana yang dianalisis: all | subsets | minimal */
function alUse(which) {
  const nm = { all: 'ALL-LINE MAP', subsets: 'FEWEST-LINE (SUBSETS)', minimal: 'FEWEST-LINE (MINIMAL)' }[which];
  const L = layerByName(nm); if (!L) { toast('Buat all-line map dulu.', 'warn'); return; }
  for (const X of S.layers) if (X.role === 'axial') X.role = 'ignore';
  L.role = 'axial'; L.visible = true;
  geometryChanged('axial'); refreshAll();
  toast(tr(`Layer "${nm}" sekarang berperan Axial.`), 'ok');
}

/* ---------- laporan: metode + verifikasi ulang ---------- */
function alReportMethods() {
  const r = (S.runs || []).filter(x => x.type === 'allline').pop();
  if (!r) return '';
  return `<p>${RL(
    `<b>All-line map dan fewest-line map.</b> Garis axial dibuat otomatis dengan algoritma Turner, Penn &amp; Hillier (2005) seperti di depthmapX: dari titik benih, setiap sudut dinding yang terlihat digolongkan (sudut tempat garis berhenti atau sudut yang disinggung garis), lalu ditarik garis melalui setiap pasangan sudut yang saling terlihat dan diperpanjang sampai dinding. Hasilnya ${rpInt(r.all)} garis dari ${rpInt(r.vertices)} sudut. Pengurangan "subsets" membuang garis yang hubungannya himpunan bagian dari hubungan garis tetangganya (${rpInt(r.subsets)} garis tersisa); pengurangan "minimal" lalu membuang garis dengan hubungan paling sedikit dan paling pendek selama tidak memutus garis lain (${rpInt(r.minimal)} garis). Garis yang menjadi satu-satunya penghubung sudut kunci atau segmen radial (${rpInt(r.radials)} garis radial antarpoligon dinding) tidak dibuang. Seri pengurutan dipecah menurut nomor garis sehingga hasil dapat diulang; depthmapX memakai qsort sehingga peta minimal bisa sedikit berbeda.`,
    `<b>All-line map and fewest-line map.</b> Axial lines were generated automatically with the Turner, Penn &amp; Hillier (2005) algorithm as in depthmapX: from the seed point every visible wall corner is classified (a corner where lines stop or a corner that lines graze), then a line is drawn through every pair of mutually visible corners and extended to the walls. This gave ${rpInt(r.all)} lines from ${rpInt(r.vertices)} corners. The "subsets" reduction removes lines whose connections are a subset of a neighbouring line's connections (${rpInt(r.subsets)} lines remain); the "minimal" reduction then removes the lines with the fewest connections and shortest length as long as no other line is cut off (${rpInt(r.minimal)} lines). Lines that are the only link to a key corner or a radial segment (${rpInt(r.radials)} radial lines between wall polygons) are kept. Sorting ties are broken by line number so the result is repeatable; depthmapX uses qsort, so its minimal map may differ slightly.`)}</p>`;
}
async function valAllLine() {
  if (!AL.last || !AL.last.A) return null;
  const { A, F } = AL.last, t0 = performance.now();
  const walls = Geo.mergeCollinear(segsByRole('wall'), 1e-9);
  const C = Val.allLineCheck({ lines: A.lines, vertices: A.vertices, walls: A.wallSegs || walls, subsets: F.subsets, minimal: F.minimal, conn: F.conn });
  const res = { key: 'allline', ids: [], comps: [], checks: [], notes: [], xy: () => [NaN, NaN], C };
  const chk = (t, txt, ok, val) => res.checks.push({ title: t, text: txt, ok, value: val });
  chk(RL('Setiap garis melalui ≥ 2 sudut dinding', 'Every line passes through ≥ 2 wall corners'), RL('jarak sudut ke garis ≤ 10⁻⁷ × panjang garis', 'corner-to-line distance ≤ 10⁻⁷ × line length'), C.fewCorners === 0, RL(`${rpInt(C.fewCorners)} garis kurang dari 2 sudut`, `${rpInt(C.fewCorners)} lines with fewer than 2 corners`));
  chk(RL('Tidak ada garis yang menembus dinding', 'No line crosses a wall'), RL('uji perpotongan sejati setiap garis terhadap setiap ruas dinding', 'proper-crossing test of every line against every wall segment'), C.crossing === 0, RL(`${rpInt(C.crossing)} garis menembus`, `${rpInt(C.crossing)} crossing lines`));
  chk(RL('Garis tidak kembar', 'No duplicate lines'), RL('dibandingkan semua pasangan', 'all pairs compared'), C.dups === 0, RL(`${rpInt(C.dups)} pasangan kembar`, `${rpInt(C.dups)} duplicate pairs`));
  chk(RL('Hubungan antargaris dihitung ulang', 'Line connections recomputed'), RL('semua pasangan garis diuji jarak terdekatnya (bukan sapuan sumbu x)', 'every line pair tested by shortest distance (not an x-axis sweep)'), C.connDiff === 0, RL(`${rpInt(C.connDiff)} hubungan berbeda`, `${rpInt(C.connDiff)} differing connections`));
  chk(RL('Fewest-line adalah bagian dari all-line map', 'Fewest-line maps are subsets of the all-line map'), RL('setiap garis dicari di all-line map', 'every line looked up in the all-line map'), C.notSub === 0, RL(`${rpInt(C.notSub)} garis tidak ditemukan`, `${rpInt(C.notSub)} lines not found`));
  chk(RL('Keterhubungan tetap', 'Connectivity preserved'), RL('jumlah kelompok garis terhubung (union-find sendiri)', 'number of connected line groups (own union-find)'), C.compAll === C.compS && (C.nM === 0 || C.compAll === C.compM), RL(`all-line ${C.compAll}, subsets ${C.compS}, minimal ${C.nM === 0 ? '0 garis (peta kosong, sama dengan depthmapX)' : C.compM + ' kelompok'}`, `all-line ${C.compAll}, subsets ${C.compS}, minimal ${C.nM === 0 ? '0 lines (empty map, same as depthmapX)' : C.compM + ' groups'}`));
  // dinding lepas (tidak bersambung dengan dinding lain) diabaikan algoritma depthmapX; hitung garis yang melintasinya
  const nw = walls.length >> 2, touched = new Uint8Array(nw);
  Geo.meetingPairs(walls, 0, (a, b) => { touched[a] = 1; touched[b] = 1; });
  const iso = []; for (let k = 0; k < nw; k++) if (!touched[k]) iso.push(walls[4 * k], walls[4 * k + 1], walls[4 * k + 2], walls[4 * k + 3]);
  if (iso.length) {
    const CI = Val.allLineCheck({ lines: F.minimal.length ? F.minimal : F.subsets, vertices: [], walls: new Float64Array(iso), subsets: new Float64Array(0), minimal: new Float64Array(0), conn: [] });
    res.notes.push(RL(`${rpInt(iso.length / 4)} dinding lepas (tidak bersambung dengan dinding lain) diabaikan, sama seperti depthmapX; ${rpInt(CI.crossing)} garis fewest-line melintasinya. Bila dinding itu penting, sambungkan ke dinding lain lalu buat ulang all-line map.`, `${rpInt(iso.length / 4)} free-standing walls (not joined to any other wall) were ignored, as in depthmapX; ${rpInt(CI.crossing)} fewest-line lines cross them. If such a wall matters, join it to another wall and make the all-line map again.`));
  }
  res.notes.push(RL('Pada validasi Tahap C, all-line map, fewest-line (subsets), dan fewest-line (minimal) identik garis per garis dengan depthmapXcli 0.10.0 pada 8 denah uji (lihat docs/VALIDASI_TAHAP_C.md). Pemeriksaan di atas memeriksa sifat geometris dan topologis peta Anda sendiri.', 'In the Phase C validation, the all-line, fewest-line (subsets) and fewest-line (minimal) maps were identical line by line to depthmapXcli 0.10.0 on 8 test plans (see docs/VALIDASI_TAHAP_C.md). The checks above test the geometric and topological properties of your own map.'));
  res.ms = performance.now() - t0;
  return res;
}

(function alInit() {
  const b = $('#btnAllLine'); if (b) b.onclick = alStart;
  const r = $('#btnAllLineBack'); if (r) r.onclick = alRestore;
  const u = $('#alUse'); if (u) u.onchange = e => { if (e.target.value) alUse(e.target.value); e.target.value = ''; };
})();
