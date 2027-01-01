/* =====================================================================
 * SintaksRuang 1.29 — Uji ulang stokastik simulasi agen.
 * Agen memakai bilangan acak, jadi satu kali jalan bukan bukti. Fitur ini
 * menjalankan simulasi yang sama N kali dengan benih berbeda (20240607 + k)
 * dan melaporkan:
 *   - rata-rata, simpangan baku (SD), dan koefisien variasi (CV = SD/rata-rata) per sel;
 *   - reliabilitas belah-dua: korelasi Pearson r antara rata-rata ulangan ganjil dan
 *     genap di semua sel, dikoreksi Spearman–Brown r_SB = 2r / (1 + r);
 *   - reprodusibilitas: benih 20240607 harus memberi Gate Counts yang SAMA PERSIS
 *     dengan jalan biasa (pengaturan sama).
 * Atribut baru: Gate Counts Mean, Gate Counts SD, Gate Counts CV.
 * ===================================================================== */
var AR = { last: null };
async function agentReplicate() {
  const V = S.vga;
  if (S.agents) { toast('Simulasi agen sedang berjalan. Hentikan dulu.', 'warn'); return; }
  if (!V || countFilled() < 2) { toast('Isi ruang dan jalankan VGA dulu.', 'warn'); return; }
  const P = agentParams(); if (!P) return;
  const N = readNum('agReps', { label: 'Jumlah ulangan', min: 2, max: 200, int: true, example: '10' }); if (N === null) return;
  if (!V.matrix || V.matrixVersion !== V.version) { const ok = await withBusy('Menyiapkan graf visibilitas', () => ensureMatrix()); if (!ok) return; }
  const fromSel = S.sel.size && S.active === 'vga', sources = fromSel ? Array.from(S.sel) : null;
  const runs = [];
  const ok = await withBusy('Uji ulang simulasi agen', async () => {
    for (let k = 0; k < N; k++) {
      const st = agentInit(P, sources); st.rng = mulberry32(20240607 + k);
      while (st.t < P.total) agentStep(st);
      runs.push(Float64Array.from(st.gate));
      setProgress((k + 1) / N, tr(`Ulangan ${k + 1} dari ${N}`)); await nextPaint();
    }
  });
  if (!ok) return;
  const n = V.n, mean = new Float64Array(n), sd = new Float64Array(n), cv = new Float64Array(n);
  for (let i = 0; i < n; i++) {
    let s1 = 0; for (const r of runs) s1 += r[i]; const m = s1 / N;
    let s2 = 0; for (const r of runs) s2 += (r[i] - m) * (r[i] - m);
    mean[i] = m; sd[i] = Math.sqrt(s2 / (N - 1)); cv[i] = m > 0 ? sd[i] / m : NaN;
  }
  const half = (par) => { const o = new Float64Array(n); let c = 0; runs.forEach((r, k) => { if (k % 2 === par) { c++; for (let i = 0; i < n; i++) o[i] += r[i]; } }); for (let i = 0; i < n; i++) o[i] /= c; return o; };
  const A = half(0), B = half(1);
  let ma = 0, mb = 0; for (let i = 0; i < n; i++) { ma += A[i]; mb += B[i]; } ma /= n; mb /= n;
  let sab = 0, saa = 0, sbb = 0; for (let i = 0; i < n; i++) { sab += (A[i] - ma) * (B[i] - mb); saa += (A[i] - ma) ** 2; sbb += (B[i] - mb) ** 2; }
  const r = saa > 0 && sbb > 0 ? sab / Math.sqrt(saa * sbb) : NaN, rSB = isFinite(r) ? 2 * r / (1 + r) : NaN;
  const totals = runs.map(x => x.reduce((a, b) => a + b, 0)), tm = totals.reduce((a, b) => a + b, 0) / N;
  const tsd = Math.sqrt(totals.reduce((a, b) => a + (b - tm) ** 2, 0) / (N - 1));
  const cvs = Array.from(cv).filter(v => isFinite(v)).sort((a, b) => a - b), cvMed = cvs.length ? cvs[Math.floor(cvs.length / 2)] : NaN;
  // reprodusibilitas: benih standar = Gate Counts dari jalan biasa dengan pengaturan sama
  const last = (S.runs || []).filter(x => x.type === 'agents').pop(), gc = V.attrs.get('Gate Counts');
  let repro = null;
  if (gc && last && last.rate === P.rate && last.total === P.total && last.life === P.life && last.turn === P.steps && last.steps === P.total && last.fov === (P.vbin < 0 ? 32 : P.vbin * 2 + 1) && (last.sources || 0) === (sources ? sources.length : 0)) {
    let d = 0; for (let i = 0; i < n; i++) if (gc[i] !== runs[0][i]) d++;
    repro = { checked: true, diff: d };
  }
  setAttr(V, 'Gate Counts Mean', mean); setAttr(V, 'Gate Counts SD', sd); setAttr(V, 'Gate Counts CV', cv);
  S.disp.vga.attr = 'Gate Counts Mean';
  AR.last = { N, P, r, rSB, cvMed, tm, tsd, repro, sources: sources ? sources.length : 0, ver: V.version };
  logRun('agentReps', { runs: N, rate: P.rate, total: P.total, life: P.life, turn: P.steps, r: +r.toFixed(6), rSB: +rSB.toFixed(6), cvMed: +cvMed.toFixed(6), totalMean: +tm.toFixed(3), totalSD: +tsd.toFixed(3), repro: repro ? repro.diff : null });
  refreshAll();
  toast(tr(`Uji ulang agen (${N}×): reliabilitas belah-dua r = ${fmt(r)} (Spearman–Brown ${fmt(rSB)}); CV median per sel ${fmt(cvMed)}.`) + (repro ? ' ' + (repro.diff === 0 ? tr('Benih standar memberi Gate Counts yang sama persis.') : tr(`Benih standar berbeda di ${repro.diff} sel!`)) : ''), repro && repro.diff ? 'warn' : 'ok', 10000);
}
async function valAgents() {
  const A = AR.last; if (!A || !S.vga || A.ver !== S.vga.version) return null;
  const res = { key: 'agents', ids: [], comps: [], checks: [], notes: [], xy: () => [NaN, NaN] };
  res.checks.push({ title: RL('Reliabilitas belah-dua (Spearman–Brown)', 'Split-half reliability (Spearman–Brown)'), text: RL(`korelasi rata-rata ulangan ganjil vs genap di semua sel, ${A.N} ulangan`, `correlation of odd vs even run means across all cells, ${A.N} runs`), ok: A.rSB >= 0.9,
    value: RL(`r = ${rpN(A.r, 4)}; r<sub>SB</sub> = ${rpN(A.rSB, 4)} (batas ≥ 0,9)`, `r = ${rpN(A.r, 4)}; r<sub>SB</sub> = ${rpN(A.rSB, 4)} (threshold ≥ 0.9)`) });
  if (A.repro) res.checks.push({ title: RL('Reprodusibilitas benih standar', 'Standard-seed reproducibility'), text: RL('benih 20240607 dijalankan ulang tanpa animasi dan dibandingkan dengan Gate Counts', 'seed 20240607 rerun without animation and compared with Gate Counts'), ok: A.repro.diff === 0, value: RL(`${rpInt(A.repro.diff)} sel berbeda`, `${rpInt(A.repro.diff)} differing cells`) });
  res.notes.push(RL(`Jumlah lintasan seluruh peta per ulangan: rata-rata ${rpN(A.tm, 6)}, SD ${rpN(A.tsd, 4)}. CV median per sel = ${rpN(A.cvMed, 4)}. Kolom Gate Counts Mean/SD/CV ikut disimpan di peta VGA.`, `Total gate count over the whole map per run: mean ${rpN(A.tm, 6)}, SD ${rpN(A.tsd, 4)}. Median per-cell CV = ${rpN(A.cvMed, 4)}. Gate Counts Mean/SD/CV columns are stored on the VGA map.`));
  return res;
}
(function arInit() { const b = $('#btnAgentReps'); if (b) b.onclick = agentReplicate; })();
