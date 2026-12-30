/* =====================================================================
 * SintaksRuang — bagian 31: BENCHMARK DURASI ANALISIS
 *
 * Mengulang analisis yang sama beberapa kali dan mencatat lama setiap tahap,
 * untuk dilaporkan di artikel ilmiah. Panduan: docs/BENCHMARK.md.
 *
 *  - Yang diukur adalah fungsi analisis yang SAMA dengan tombol biasa
 *    (runAxial, runSeg, runVGA, step depth, agentStep); tidak ada salinan rumus.
 *  - Jam: performance.now(), lewat kelas Trace (app1_core.js). Waktu hitung
 *    worker diukur di dalam worker (worker.js).
 *  - 1 pemanasan (ulangan_ke = 0) tidak masuk ringkasan: kompilasi JIT dan
 *    pembuatan worker terjadi di sini. Worker tetap hidup antarulangan.
 *  - Setiap ulangan mulai dari awal: mengurai berkas peta, membuat graf baru,
 *    menghitung ulang. Hasil lama tidak dipakai (S.vga/S.axial/S.seg baru).
 *  - Peta, hasil, pilihan, dan tampilan pengguna dikembalikan setelah selesai.
 *  - Menyimpan baris dan mengukur memori dilakukan DI LUAR waktu ukur.
 *  - Kuartil: interpolasi linear, tipe 7 pada Hyndman & Fan (1996), The American
 *    Statistician 50(4): 361–365 = QUARTILE.INC (Excel) = bawaan quantile() di R.
 *
 * Penyimpanan: localStorage 'sr_bench_v1'. Tidak ada data yang dikirim ke server.
 * ===================================================================== */
const BN_COLS = ['run_id', 'waktu_iso', 'versi_aplikasi', 'nama_peta', 'jenis_analisis', 'radius', 'parameter', 'mode_kompatibilitas', 'jumlah_elemen',
  'ulangan_ke', 'pemanasan', 'impor_ms', 'graf_ms', 'hitung_ms', 'tampil_ms', 'total_ms', 'memori_mb', 'status', 'pesan_error', 'peramban', 'sistem_operasi', 'jumlah_core',
  'kirim_ms', 'lain_ms', 'hitung_cpu_ms', 'jumlah_worker'];
const BN_STAGES = ['impor_ms', 'graf_ms', 'hitung_ms', 'tampil_ms', 'kirim_ms', 'lain_ms', 'total_ms'];
var BN = {
  KEY: 'sr_bench_v1', MAX: 5000,
  rows: [], running: false, cancelled: false, view: 'last', hidden: false, wake: null,
  cfg: { kinds: [], step: 'vga:visual', reps: 10, mem: true },

  /* ---------- simpan / muat ---------- */
  load() { try { const d = JSON.parse(localStorage.getItem(this.KEY) || '[]'); if (Array.isArray(d)) this.rows = d.filter(r => r && r.run_id); } catch (e) { this.rows = []; } },
  save() {
    if (this.rows.length > this.MAX) this.rows.splice(0, this.rows.length - this.MAX);
    try { localStorage.setItem(this.KEY, JSON.stringify(this.rows)); return true; } catch (e) { return false; }   // penuh: baris tetap ada di memori dan bisa diekspor
  },

  /* ---------- statistik ---------- */
  quantile(v, p) { const a = v.slice().sort((x, y) => x - y); if (!a.length) return NaN; const h = (a.length - 1) * p, i = Math.floor(h); return a[i] + (h - i) * ((i + 1 < a.length ? a[i + 1] : a[i]) - a[i]); },
  stats(v) { return { n: v.length, med: this.quantile(v, 0.5), q1: this.quantile(v, 0.25), q3: this.quantile(v, 0.75), min: this.quantile(v, 0), max: this.quantile(v, 1) }; },
  /* hanya ulangan yang selesai; pemanasan, gagal, dibatalkan, dan terganggu tidak ikut */
  valid(R) { return R.filter(r => r.pemanasan === 'tidak' && r.status === 'selesai'); },

  /* ---------- jenis analisis ---------- */
  kindName(k) { return ({ axial: 'Axial', segmen: VL('Segmen', 'Segment'), vga: 'VGA', step_depth: 'Step depth', agen: VL('Agen', 'Agents') })[k] || k; },
  STEPS: [['vga:visual', 'VGA – visual'], ['vga:metric', 'VGA – metric'], ['vga:angular', 'VGA – angular'], ['axial:topological', 'Axial'], ['seg:angular', 'Segmen – angular'], ['seg:topological', 'Segmen – topological'], ['seg:metric', 'Segmen – metric']],
  /* alasan sebuah analisis belum bisa dijalankan ('' = siap) */
  blocked(k) {
    const on = k === 'step_depth' ? this.cfg.step.split(':')[0] : k === 'agen' ? 'vga' : k;
    if (!S.layers.length) return VL('buka peta dulu', 'open a map first');
    if (on === 'vga') {
      const n = countFilled();
      if (n < 2) return VL('isi ruang dulu di panel 2', 'fill a space first (panel 2)');
      if (n > maxCells()) return VL('sel terlalu banyak, perbesar ukuran sel', 'too many cells, use a larger cell size');
    } else if (!segsByRole('axial').length) return VL('belum ada garis axial / as jalan', 'no axial / centre lines yet');
    return '';
  },

  /* ---------- satu ulangan ---------- */
  async once(kind, ctx) {
    const snap = ctx.snap, tk = new Trace(true);
    BT.cur = tk; BT.err = null; BT.msg = '';
    let n = null;
    try {
      if (ctx.texts.length) {   // tahap impor: mengurai isi berkas ke salinan terpisah; peta yang tampil tidak diganti
        tk.phase('impor');
        for (const f of ctx.texts) { const r = parsePlanText(f.text, f.name); for (const L of r.proj ? r.proj.layers || [] : r.res.layers.values()) Array.from(L.segs); }
      }
      const step = kind === 'step_depth' ? ctx.step : null, on = step ? step.map : kind === 'agen' ? 'vga' : kind;
      if (on === 'vga') {
        tk.phase('graf');
        const V = makeVGA(snap.vga.grid.s, []);
        if (!V || V.filled.length !== snap.vga.filled.length) throw new Error(VL('Grid berubah sejak ruang diisi. Isi ruang lagi, lalu ulangi.', 'The grid changed since the space was filled. Fill it again and retry.'));
        V.filled.set(snap.vga.filled); V.seeds = snap.vga.seeds;
      }
      if (kind === 'vga') await runVGA();
      else if (kind === 'axial') { S.axial = null; await runAxial(); }
      else if (kind === 'segmen') { S.seg = null; await runSeg(); }
      else if (kind === 'agen') {
        const P = ctx.agent, V = S.vga;
        await ensureMatrix();
        const st = agentInit(P, ctx.origins);
        while (st.t < P.total) {
          tk.phase('hitung');
          const t0 = performance.now();
          while (st.t < P.total && performance.now() - t0 < 50) for (let q = 0; q < 20 && st.t < P.total; q++) agentStep(st);
          tk.phase('lain'); await this.breathe();   // beri kesempatan tombol Batal
          if (this.cancelled) throw new Error('dibatalkan');
        }
        tk.phase('tampil');
        setAttr(V, 'Gate Counts', st.gate); S.disp.vga.attr = 'Gate Counts'; S.active = 'vga';
      } else {
        tk.phase('graf');
        const lines = on === 'vga' ? null : segsByRole('axial');
        if (on === 'vga') vgaIndex();
        else if (on === 'axial') {
          const tol = readNum('axTol', { label: 'Toleransi sambungan', min: 0 }); if (tol === null) throw new Error(BT.msg);
          const G = Geo.axialGraph(lines, tol, resolveLinks(lines));
          S.axial = { lines, st: G.st, adj: G.adj, N: lines.length / 4, tol, attrs: new Map(), attrNames: [], stale: false };
        } else { S.seg = null; const o = segMapOpts(); if (!o) throw new Error(BT.msg); S.seg = segMakeMap(lines, o, resolveLinks(lines)); }
        S.active = on; S.sel.clear();
        tk.phase('lain'); if (!ctx.origins) ctx.origins = this.pickOrigins(on, snap);
        ctx.origins.forEach(i => S.sel.add(i));
        if (on === 'vga') await vgaStepDepth(step.kind);
        else if (on === 'axial') await axialStepDepth();
        else segStepDepth(step.kind);
      }
      if (BT.err) throw BT.err;
      if (this.cancelled) throw new Error('dibatalkan');
      const M = on === 'vga' ? S.vga : on === 'axial' ? S.axial : S.seg;
      if (!M || !M.attrNames.length) throw new Error(BT.msg || VL('Analisis tidak berjalan. Periksa isian di panel kiri.', 'The analysis did not run. Check the settings in the left panel.'));
      n = on === 'vga' ? M.n : M.N;
      tk.phase('tampil');
      if (!step || on === 'vga') refreshAll();   // step depth axial/segmen sudah menyegarkan panelnya sendiri
      await paintDone(5000);
      tk.stop();
      return { tk, n, status: 'selesai', err: '' };
    } catch (e) {
      tk.stop();
      const c = this.cancelled || String((e && e.message) || e).includes('dibatalkan');
      return { tk, n, status: c ? 'dibatalkan' : 'gagal', err: c ? VL('dibatalkan pengguna', 'cancelled by user') : String(friendlyError(e)).slice(0, 300) };
    } finally { BT.cur = null; }
  },
  breathe() { return new Promise(r => { const c = new MessageChannel(); c.port1.onmessage = () => { c.port1.close(); r(); }; c.port2.postMessage(0); }); },

  /* titik asal step depth: pilihan pengguna bila cocok, selain itu elemen terdekat dari pusat peta */
  pickOrigins(on, snap) {
    const M = on === 'vga' ? S.vga : on === 'axial' ? S.axial : S.seg, N = on === 'vga' ? M.n : M.N, old = snap[on];
    if (snap.active === on && snap.sel.length && old && !old.stale && (on === 'vga' ? true : old.N === N) && snap.sel.every(i => i < N)) return snap.sel.slice();
    const X = on === 'vga' ? i => M.px[i] : i => ((M.lines || M.segs)[4 * i] + (M.lines || M.segs)[4 * i + 2]) / 2;
    const Y = on === 'vga' ? i => M.py[i] : i => ((M.lines || M.segs)[4 * i + 1] + (M.lines || M.segs)[4 * i + 3]) / 2;
    const bb = planBBox(), cx = (bb.x0 + bb.x1) / 2, cy = (bb.y0 + bb.y1) / 2;
    let best = 0, bd = Infinity;
    for (let i = 0; i < N; i++) { const d = (X(i) - cx) ** 2 + (Y(i) - cy) ** 2; if (d < bd) { bd = d; best = i; } }
    return [best];
  },

  /* memori halaman + worker (MB); kosong bila peramban tidak mendukung. Bisa menunggu ± 20 detik (pembersihan memori). */
  async memory() {
    if (!this.cfg.mem || self.crossOriginIsolated !== true || typeof performance.measureUserAgentSpecificMemory !== 'function') return '';
    try {
      const r = await Promise.race([performance.measureUserAgentSpecificMemory(), new Promise(res => { this.wake = () => res(null); setTimeout(() => res(null), 60000); })]);
      return r && r.bytes > 0 ? +(r.bytes / 1e6).toFixed(1) : '';
    } catch (e) { return ''; } finally { this.wake = null; }
  },

  /* ---------- keterangan pengaturan ---------- */
  describe(kind, ctx) {
    const yn = b => b ? 'ya' : 'tidak', kv = o => Object.entries(o).filter(([, v]) => v !== null && v !== undefined && v !== '').map(([k, v]) => k + '=' + v).join('; ');
    const val = id => $('#' + id).value, on = id => $('#' + id).checked, rad = (s, f) => parseRadii(s, f).map(r => r > 0 ? r : 'n').join(',');
    const V = ctx.snap.vga, grid = V ? { ukuran_sel: V.grid.s, satuan: S.units || 'satuan' } : {}, cm = m => m === 'official' ? 'seperti depthmapX' : 'eksak';
    const L = linkCounts(), src = { peta_diubah: ctx.texts.length ? yn(BT.srcSig !== BT.planSig()) : null };
    const segMap = () => ({ sumber: val('segSrc'), stub_persen: val('segSrc') === 'axial' && on('segStubOn') ? val('segStub') : null, pecah: val('segSrc') === 'axial' ? null : yn(on('segSplit')), gabung: val('segSrc') === 'centre' && on('segMergeOn') ? val('segMerge') : null, toleransi: val('axTol'), unlink: L.u });
    if (kind === 'vga') return { radius: parseRadii(val('vgaRadius'), false).slice(0, 1).map(r => r > 0 ? r : 'n').join(''), mode: '', par: kv({ ...grid, global: yn(on('vgaGlobal')), lokal: yn(on('vgaLocal')), through_vision: yn(on('vgaThru')), isovist: yn(on('vgaIso')), ...src }) };
    if (kind === 'axial') return { radius: rad(val('axRadii'), false), mode: (on('axCompat') ? 'depthmapX 0.8.0' : 'depthmapX terbaru') + (on('axChoice') ? '; choice ' + cm(val('axChoiceMode')) : ''),
      par: kv({ toleransi: val('axTol'), choice: yn(on('axChoice')), lokal: yn(on('axLocal')), lengkap: yn(on('axFull')), link: L.l, unlink: L.u, ...src }) };
    if (kind === 'segmen') { const t = val('segType'), tl = t === 'tulip';
      return { radius: rad(val('segRadii'), true), mode: tl && on('segChoice') ? 'choice ' + cm(val('segChoiceMode')) : '', par: kv({ jenis: t, bin: tl ? val('segBins') : null, jenis_radius: tl ? val('segRadType') : null, choice: tl ? yn(on('segChoice')) : null, bobot: tl && on('segWeighted') ? val('segWeightBy') : null, ...segMap(), ...src }) }; }
    if (kind === 'agen') { const P = ctx.agent; return { radius: '', mode: '', par: kv({ ...grid, laju: P.rate, langkah: P.total, umur: P.life, langkah_belok: P.steps, fov_bin: P.vbin < 0 ? 32 : P.vbin * 2 + 1, asal: ctx.origins ? ctx.origins.length + ' sel terpilih' : 'acak', benih: 20240607, ...src }) }; }
    const s = ctx.step, o = ctx.origins || [];
    return { radius: '', mode: '', par: kv({ peta: s.map, jenis: s.kind, asal: o.slice(0, 20).join(' ') + (o.length > 20 ? ' … (' + o.length + ')' : ''), ...(s.map === 'vga' ? grid : s.map === 'seg' ? segMap() : { toleransi: val('axTol'), link: L.l, unlink: L.u }), ...src }) };
  },
  row(kind, ctx, i, r) {
    const d = ctx.dev, s = r.tk.stages(), D = this.describe(kind, ctx), ms = v => v === null || v === undefined ? '' : +v.toFixed(3);
    return { run_id: ctx.id, waktu_iso: r.iso, versi_aplikasi: APP_VERSION, nama_peta: S.fileName || '', jenis_analisis: kind, radius: D.radius, parameter: D.par, mode_kompatibilitas: D.mode,
      jumlah_elemen: r.n === null ? '' : r.n, ulangan_ke: i, pemanasan: i === 0 ? 'ya' : 'tidak', impor_ms: ms(s.impor), graf_ms: ms(s.graf), hitung_ms: ms(s.hitung), tampil_ms: ms(s.tampil), total_ms: ms(s.total),
      memori_mb: r.mem === undefined ? '' : r.mem, status: r.status, pesan_error: r.err, peramban: d.browser, sistem_operasi: d.os, jumlah_core: d.cpu || '',
      kirim_ms: ms(s.kirim), lain_ms: ms(s.lain), hitung_cpu_ms: s.hitung === null ? '' : ms(s.cpu), jumlah_worker: s.workers };
  },

  /* ---------- jalankan ---------- */
  async run() {
    if (this.running) return;
    if (S.busy || S.agents) { toast(VL('Masih ada proses berjalan. Tunggu hingga selesai atau klik Batal.', 'Another process is still running. Wait for it or click Cancel.'), 'warn'); return; }
    const kinds = this.cfg.kinds.filter(k => !this.blocked(k)), reps = this.cfg.reps;
    if (!kinds.length) { toast(VL('Pilih minimal satu analisis yang siap dijalankan.', 'Choose at least one analysis that is ready.'), 'warn'); return; }
    const agent = kinds.includes('agen') ? agentParams() : null; if (kinds.includes('agen') && !agent) return;
    const T0 = performance.now(), stamp = new Date().toISOString().replace(/[-:]/g, '').slice(0, 15);
    this.running = true; this.cancelled = false; S.busy = true; document.body.classList.add('busy'); this.render(); this.say(VL('Menyiapkan…', 'Preparing…'));
    // isi berkas asal dibaca sekali, sebelum jam berjalan
    const texts = [];
    try { for (const f of BT.srcs) texts.push({ name: f.name, text: await f.text() }); } catch (e) { texts.length = 0; }
    const snap = { vga: S.vga, axial: S.axial, seg: S.seg, iso: S.iso, active: S.active, sel: Array.from(S.sel), disp: {}, sc: Object.assign({}, scatterSel) };
    for (const m in S.disp) snap.disp[m] = Object.assign({}, S.disp[m]);
    const onVis = () => { if (document.hidden) this.hidden = true; }, onKey = (e) => { if (e.key === 'Tab' || ((e.key === 'Enter' || e.key === ' ') && e.target.id === 'bnCancel')) return; e.preventDefault(); e.stopPropagation(); if (e.key === 'Escape') this.cancel(); };
    document.addEventListener('visibilitychange', onVis); window.addEventListener('keydown', onKey, true);
    let done = 0, bad = 0, first = '', full = false;
    try {
      for (const kind of kinds) {
        if (this.cancelled) break;
        const st = this.cfg.step.split(':');
        const ctx = { id: stamp + '-' + kind, snap, texts, dev: ALOG.device(), agent, step: { map: st[0], kind: st[1] }, origins: kind === 'agen' && snap.active === 'vga' && snap.sel.length ? snap.sel.slice() : null };
        first = first || ctx.id; let tSum = 0;
        for (let i = 0; i <= reps; i++) {
          this.say(`${this.kindName(kind)}: ${i === 0 ? VL('pemanasan', 'warm-up') : VL('ulangan', 'repeat') + ' ' + i + ' / ' + reps}` + (i > 1 ? ' · ' + VL('sisa', 'left') + ' ± ' + fmtDur((reps - i + 1) * tSum / i / 1000) : ''));
          await new Promise(r => setTimeout(r, 60));   // teks kemajuan tampil dulu; tidak ada pembaruan layar di dalam waktu ukur
          if (this.cancelled) break;
          const w0 = performance.now(), iso = new Date().toISOString();
          Pool.cancelled = false; this.hidden = document.hidden; BT.bench = true;
          BT.segWeights = snap.seg && $('#segWeighted').checked ? snap.seg.attrs.get($('#segWeightBy').value) || null : null;
          let r; try { r = await this.once(kind, ctx); } finally { BT.bench = false; }
          r.iso = iso;
          if (r.status === 'selesai' && this.hidden) { r.status = 'terganggu'; r.err = VL('tab tersembunyi saat pengukuran', 'tab hidden while measuring'); }
          if (r.status === 'selesai') r.mem = await this.memory();
          this.rows.push(this.row(kind, ctx, i, r)); if (!this.save()) full = true;
          this.restore(snap); tSum += performance.now() - w0;
          if (r.status === 'gagal' || r.status === 'dibatalkan') { bad++; break; }
          if (i) done++;
        }
      }
    } finally {
      BT.bench = false; BT.cur = null; BT.segWeights = null; Pool.cancelled = false;
      document.removeEventListener('visibilitychange', onVis); window.removeEventListener('keydown', onKey, true);
      this.restore(snap); S.busy = false; document.body.classList.remove('busy'); this.running = false; refreshAll();
    }
    ALOG.instant('bench', performance.now() - T0, { analyses: kinds.join(','), reps, done });
    this.view = 'last'; this.render();
    this.say(this.cancelled ? VL('Dibatalkan. Ulangan yang sudah selesai tetap tersimpan.', 'Cancelled. Finished repeats are kept.')
      : bad ? VL('Ada analisis yang gagal. Lihat kolom pesan error; ulangan sebelumnya tetap tersimpan.', 'An analysis failed. See the error column; earlier repeats are kept.')
      : VL('Benchmark selesai: ', 'Benchmark finished: ') + done + ' ' + VL('ulangan.', 'repeats.'));
    if (full) toast(VL('Penyimpanan peramban penuh. Ekspor CSV sekarang sebelum menutup halaman.', 'Browser storage is full. Export the CSV now, before closing the page.'), 'warn', 12000);
  },
  /* kembalikan peta, hasil, pilihan, dan tampilan pengguna */
  restore(s) {
    S.vga = s.vga; S.axial = s.axial; S.seg = s.seg; S.iso = s.iso; S.active = s.active;
    S.sel.clear(); s.sel.forEach(i => S.sel.add(i));
    for (const m in s.disp) S.disp[m] = Object.assign({}, s.disp[m]);
    Object.assign(scatterSel, s.sc);
  },
  cancel() { if (!this.running) return; this.cancelled = true; if (BT.bench) Pool.cancel(); if (this.wake) this.wake(); this.say(VL('Membatalkan…', 'Cancelling…')); },

  /* ---------- ekspor ---------- */
  pick() { if (this.view === 'all') return this.rows; const id = this.view === 'last' ? (this.rows.length ? this.rows[this.rows.length - 1].run_id.split('-')[0] : '') : this.view; return this.rows.filter(r => r.run_id.split('-')[0] === id); },
  csv(R) {
    // teks yang diawali = + - @ bisa dibaca Excel sebagai rumus (mis. dari nama berkas), jadi diberi tanda kutip tunggal
    const q = v => { let s = v === null || v === undefined ? '' : String(v); if (typeof v === 'string' && /^[=+\-@]/.test(s)) s = "'" + s; return /[",;\n\r]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; };
    return '\ufeff' + [BN_COLS.join(',')].concat(R.map(r => BN_COLS.map(c => q(r[c])).join(','))).join('\n');
  },
  exportCSV() {
    const R = this.pick();
    if (!R.length) { toast(VL('Belum ada data benchmark.', 'No benchmark data yet.'), 'warn'); return; }
    download('sintaksruang_benchmark_' + ALOG.stamp() + '.csv', this.csv(R), 'text/csv');
    toast(VL(`CSV benchmark diunduh (${fmtInt(R.length)} baris).`, `Benchmark CSV downloaded (${fmtInt(R.length)} rows).`), 'ok');
  },
  async clear() {
    if (!this.rows.length) return;
    const v = await ask(VL('Hapus semua data benchmark?', 'Delete all benchmark data?'), VL('Semua ulangan yang tersimpan di peramban ini akan dihapus. Ekspor CSV dulu bila masih diperlukan.', 'All repeats stored in this browser will be deleted. Export the CSV first if you still need it.'),
      [{ label: 'Batal', value: null }, { label: VL('Hapus data', 'Delete data'), value: 'yes', kind: 'primary' }]);
    if (v !== 'yes') return;
    this.rows = []; this.view = 'last'; this.save(); this.render();
  },

  /* ---------- tampilan ---------- */
  say(t) { const e = $('#bnProg'); if (e) e.textContent = t; },
  open() {
    if (!this.running && !this.cfg.touched) this.cfg.kinds = ['axial', 'segmen', 'vga', 'step_depth', 'agen'].filter(k => k === (S.active === 'seg' ? 'segmen' : S.active) && !this.blocked(k));
    $('#benchModal').hidden = false; this.render();
  },
  close() { if (this.running) { this.say(VL('Benchmark masih berjalan. Klik Batal untuk menghentikan.', 'The benchmark is still running. Click Cancel to stop it.')); return; } $('#benchModal').hidden = true; },
  num(v) { return v === '' || v === undefined || !isFinite(v) ? '–' : (+v).toLocaleString(LOC(), { minimumFractionDigits: 1, maximumFractionDigits: 1 }); },
  stageName(c) {
    return ({ impor_ms: VL('Impor peta', 'Map import'), graf_ms: VL('Pembuatan graf', 'Graph building'), hitung_ms: VL('Perhitungan', 'Computation'), tampil_ms: VL('Tampilan hasil', 'Display'), kirim_ms: VL('Kirim data & antrean worker', 'Data transfer & worker queue'), lain_ms: VL('Lain-lain', 'Other'), total_ms: 'Total' })[c];
  },
  group(id) {
    const E = escapeHtml, R = this.rows.filter(r => r.run_id === id), ok = this.valid(R), a = R[0];
    const sum = BN_STAGES.map(c => { const v = ok.map(r => r[c]).filter(x => x !== ''); if (!v.length) return ''; const s = this.stats(v); return `<tr><td>${c === 'total_ms' ? '<b>' : ''}${this.stageName(c)}${c === 'total_ms' ? '</b>' : ''}</td>${[s.med, s.q1, s.q3, s.min, s.max].map(x => `<td class="n">${this.num(x)}</td>`).join('')}</tr>`; }).join('');
    const rows = R.map(r => `<tr class="${r.pemanasan === 'ya' ? 'warm' : r.status === 'selesai' ? '' : r.status === 'gagal' ? 'lgerr' : 'lgwarn'}"><td>${r.pemanasan === 'ya' ? VL('pemanasan', 'warm-up') : r.ulangan_ke}</td>${BN_STAGES.map(c => `<td class="n">${this.num(r[c])}</td>`).join('')}<td class="n">${this.num(r.memori_mb)}</td><td>${E(VL(r.status, ({ selesai: 'completed', gagal: 'failed', dibatalkan: 'cancelled', terganggu: 'disturbed' })[r.status]))}</td><td class="lgcmd">${E(r.pesan_error)}</td></tr>`).join('');
    const H = [VL('Median', 'Median'), VL('Kuartil 1', 'Quartile 1'), VL('Kuartil 3', 'Quartile 3'), VL('Minimum', 'Minimum'), VL('Maksimum', 'Maximum')].map(h => `<th class="n">${h}</th>`).join('');
    return `<div class="bngrp"><h4>${this.kindName(a.jenis_analisis)} · ${E(a.nama_peta)} · ${a.jumlah_elemen === '' ? '' : fmtInt(a.jumlah_elemen) + ' ' + VL('elemen', 'elements') + ' · '}${ok.length} ${VL('ulangan sah', 'valid repeats')} <small class="muted">${E(new Date(a.waktu_iso).toLocaleString(LOC()))}</small></h4>
      <p class="small muted" style="margin:0 0 4px">${a.radius ? 'radius ' + E(a.radius) + ' · ' : ''}${E(a.parameter)}${a.mode_kompatibilitas ? ' · ' + E(a.mode_kompatibilitas) : ''}</p>
      ${sum ? `<table class="bnsum"><thead><tr><th>${VL('Tahap (ms)', 'Stage (ms)')}</th>${H}</tr></thead><tbody>${sum}</tbody></table>` : `<p class="small muted">${VL('Belum ada ulangan yang sah untuk diringkas.', 'No valid repeats to summarise yet.')}</p>`}
      <details class="small"><summary>${VL('Lihat setiap ulangan', 'Show every repeat')} (${R.length})</summary><table class="bnrows"><thead><tr><th>${VL('Ulangan', 'Repeat')}</th>${BN_STAGES.map(c => `<th class="n">${this.stageName(c)}</th>`).join('')}<th class="n">${VL('Memori (MB)', 'Memory (MB)')}</th><th>Status</th><th>${VL('Pesan error', 'Error message')}</th></tr></thead><tbody>${rows}</tbody></table></details></div>`;
  },
  render() {
    const box = $('#bnBox'), C = this.cfg, dis = this.running ? ' disabled' : '', E = escapeHtml;
    const kinds = ['axial', 'segmen', 'vga', 'step_depth', 'agen'].map(k => { const b = this.blocked(k);
      return `<label class="chk"><input type="checkbox" data-bnk="${k}"${C.kinds.includes(k) && !b ? ' checked' : ''}${b ? ' disabled' : dis}> ${this.kindName(k)}${b ? ` <small>(${b})</small>` : ''}</label>` + (k === 'step_depth' ? `<div class="ind"><select id="bnStep"${dis} aria-label="Step depth">${this.STEPS.map(([v, t]) => `<option value="${v}"${v === C.step ? ' selected' : ''}>${t}</option>`).join('')}</select></div>` : ''); }).join('');
    const ses = [...new Set(this.rows.map(r => r.run_id.split('-')[0]))].reverse(), R = this.pick(), ids = [...new Set(R.map(r => r.run_id))].reverse();
    const label = s => { const a = this.rows.find(r => r.run_id.startsWith(s)); return new Date(a.waktu_iso).toLocaleString(LOC(), { dateStyle: 'short', timeStyle: 'short' }) + ' · ' + a.nama_peta; };
    const keep = this.running && $('#bnProg') ? $('#bnProg').textContent : '';
    box.innerHTML = `<div class="osmhead"><h3 id="bnTitle">${VL('Benchmark durasi analisis', 'Analysis duration benchmark')}</h3><button class="iconbtn" id="bnClose" title="Tutup" aria-label="Tutup">✕</button></div>
      <div class="bnset"><fieldset><legend>${VL('Analisis yang diukur', 'Analyses to measure')}</legend>${kinds}</fieldset>
        <div class="bnopt"><label>${VL('Jumlah ulangan', 'Number of repeats')} <input type="text" inputmode="numeric" id="bnReps" value="${C.reps}"${dis}> <small>${VL('+ 1 pemanasan', '+ 1 warm-up')}</small></label>
          <label class="chk"><input type="checkbox" id="bnMem"${C.mem ? ' checked' : ''}${dis}> ${VL('Catat memori (Chrome/Edge; menunggu s.d. 20 detik per ulangan, di luar waktu ukur)', 'Record memory (Chrome/Edge; waits up to 20 s per repeat, outside the timed part)')}</label>
          <small class="muted">${VL('Pengaturan analisis diambil dari panel kiri. Biarkan tab ini terlihat, sambungkan laptop ke listrik, dan tutup program lain.', 'Analysis settings come from the left panel. Keep this tab visible, plug in the laptop and close other programs.')}</small>
          <div class="bnrun">${this.running ? `<button class="btn" id="bnCancel" type="button">Batal</button>` : `<button class="btn primary" id="bnRun" type="button">▶ ${VL('Mulai benchmark', 'Start benchmark')}</button>`}</div></div></div>
      <div class="bnprog" id="bnProg" role="status" aria-live="polite"></div>
      <div class="logtools"><label>${VL('Tampilkan', 'Show')} <select id="bnView"${dis}><option value="last">${VL('Benchmark terakhir', 'Latest benchmark')}</option><option value="all"${this.view === 'all' ? ' selected' : ''}>${VL('Semua', 'All')}</option>${ses.map(s => `<option value="${s}"${this.view === s ? ' selected' : ''}>${E(label(s))}</option>`).join('')}</select></label><span class="logsp"></span>
        <button class="btn sm" id="bnCsv" type="button"${dis} title="${VL('Satu baris per ulangan, termasuk pemanasan; mengikuti pilihan Tampilkan', 'One row per repeat, warm-up included; follows the Show selection')}">⬇ Ekspor CSV</button><button class="btn sm" id="bnClear" type="button"${dis}>${VL('Hapus data', 'Delete data')}</button></div>
      <div class="logtab" id="bnTab">${ids.length ? ids.slice(0, 40).map(i => this.group(i)).join('') : `<p class="muted small" style="padding:12px">${VL('Belum ada data. Pilih analisis, lalu klik Mulai benchmark.', 'No data yet. Choose analyses, then click Start benchmark.')}</p>`}</div>
      <div class="logfoot"><details class="small"><summary>${VL('Arti angka dan keterbatasannya', 'What the numbers mean, and their limits')}</summary><ul>
        <li>${VL('<b>Perhitungan</b> dan <b>Pembuatan graf</b>: waktu hitung worker yang paling lama bekerja, diukur di dalam worker, ditambah hitungan di utas utama. Laporan kemajuan dimatikan.', '<b>Computation</b> and <b>Graph building</b>: compute time of the busiest worker, measured inside the worker, plus work on the main thread. Progress reports are off.')}</li>
        <li>${VL('<b>Total</b> diukur sendiri dari awal sampai peta tergambar; <b>Lain-lain</b> adalah selisihnya dengan semua tahap.', '<b>Total</b> is timed on its own from start until the map is drawn; <b>Other</b> is what the stages do not cover.')}</li>
        <li>${VL('<b>Tampilan hasil</b> mengikuti penyegaran layar, jadi ketelitiannya sekitar satu bingkai (16,7 ms pada 60 Hz).', '<b>Display</b> follows screen refresh, so it is precise to about one frame (16.7 ms at 60 Hz).')}</li>
        <li>${VL('<b>Impor peta</b> kosong bila peta tidak berasal dari berkas (contoh bawaan, OSM, atau digambar).', '<b>Map import</b> is empty when the map did not come from a file (built-in sample, OSM or drawn).')}</li></ul>
        <p>${VL('Data disimpan di peramban ini saja. Panduan:', 'Data stay in this browser only. Guide:')} <code>docs/BENCHMARK.md</code>.</p></details></div>`;
    this.say(keep);
    $('#bnClose').onclick = () => this.close();
    box.querySelectorAll('[data-bnk]').forEach(el => el.onchange = () => { C.touched = true; C.kinds = [...box.querySelectorAll('[data-bnk]')].filter(x => x.checked).map(x => x.dataset.bnk); });
    $('#bnStep').onchange = (e) => { C.step = e.target.value; C.touched = true; if (!this.blocked('step_depth') && !C.kinds.includes('step_depth')) C.kinds.push('step_depth'); this.render(); };
    $('#bnReps').onchange = () => { const v = readNum('bnReps', { label: VL('Jumlah ulangan', 'Number of repeats'), min: 1, max: 200, int: true, example: '10' }); if (v !== null) C.reps = v; $('#bnReps').value = C.reps; };
    $('#bnMem').onchange = (e) => { C.mem = e.target.checked; };
    if ($('#bnRun')) $('#bnRun').onclick = () => this.run(); if ($('#bnCancel')) $('#bnCancel').onclick = () => this.cancel();
    $('#bnView').onchange = (e) => { this.view = e.target.value; this.render(); };
    $('#bnCsv').onclick = () => this.exportCSV(); $('#bnClear').onclick = () => this.clear();
  }
};
BN.load();
$('#btnBench').onclick = () => BN.open();
$('#benchModal').addEventListener('keydown', (e) => { if (e.key === 'Escape' && !BN.running) { e.stopPropagation(); BN.close(); } });
