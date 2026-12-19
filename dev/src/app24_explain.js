/* =====================================================================
 * bagian 24: "JELASKAN NILAI INI" (sejak 1.18.0)
 *
 * Tujuan belajar: mahasiswa mengklik SATU sel VGA / garis axial / segmen,
 * lalu melihat dari mana angkanya berasal:
 *   (a) cincin kedalaman di peta: elemen yang terlihat/tersambung langsung
 *       (kedalaman 1), lewat satu perantara (2), dst. — bisa diputar langkah
 *       demi langkah;
 *   (b) histogram kedalaman → k (Node Count), TD (Total Depth), MD (Mean
 *       Depth), RA, D-value, RRA, Integration [HH] dengan angka elemen itu;
 *   (c) pemeriksaan: hasil hitungan di sini dibandingkan dengan nilai di
 *       peta (dihitung mesin analisis di worker.js). Penelusuran kedalaman di
 *       modul ini ditulis terpisah (BFS sederhana), jadi kecocokan adalah
 *       verifikasi silang, bukan salinan angka.
 *
 * Rumus (lihat juga komentar di worker.js):
 *   k = 1 + Σ n_d,  TD = Σ d·n_d,  MD = TD / (k − 1)
 *   RA = 2 (MD − 1) / (k − 2)                         Hillier & Hanson (1984)
 *   D_k = 2 { k [log2((k + 2)/3) − 1] + 1 } / ((k − 1)(k − 2))   (idem)
 *   RRA = RA / D_k,  Integration [HH] = 1 / RRA
 *   Segmen (Tulip): Integration = NC² / TD; NAIN = NC^1.2 / (TD + 2);
 *   NACH = log(CH + 1) / log(TD + 3)       Hillier, Yang & Turner (2012)
 *
 * Modul ini tidak mengubah hasil analisis; ia hanya menggambar lapisan
 * sementara di peta (exDraw, dipanggil renderPane di app2_view.js).
 * ===================================================================== */
var EX = null;   // { A, id, dep: Float64Array, maxD, step, hist, fam, timer, rows }
var EX_STEP_SEG = 0.5;   // lebar pita kedalaman sudut segmen (satuan depthmapX: belokan 90° = 1)

/* ---------- rumus (ditulis ulang di sini dengan sengaja, terpisah dari worker.js) ---------- */
function exDk(k) { return 2 * (k * (Math.log2((k + 2) / 3) - 1) + 1) / ((k - 1) * (k - 2)); }
function exPk(k) { return 2 * (k - Math.log2(k) - 1) / ((k - 1) * (k - 2)); }

/* ---------- penelusuran kedalaman dari satu elemen ---------- */
/** VGA: BFS pada matriks bit graf visibilitas (baris u = sel yang terlihat dari u). */
function exDepthVGA(V, f) {
  const n = V.n, W = V.W, M = V.matrix, dep = new Float64Array(n).fill(NaN);
  dep[f] = 0; let fr = [f], d = 0;
  while (fr.length) {
    d++; const nx = [];
    for (const u of fr) {
      const b = u * W;
      for (let w = 0; w < W; w++) {
        let bits = M[b + w];
        while (bits) { const t = bits & -bits; const v = (w << 5) + 31 - Math.clz32(t); bits ^= t; if (isNaN(dep[v])) { dep[v] = d; nx.push(v); } }
      }
    }
    fr = nx;
  }
  return dep;
}
/** Axial: BFS pada daftar tetangga garis (st/adj, sudah termasuk link/unlink). */
function exDepthAxial(M, i) {
  const dep = new Float64Array(M.N).fill(NaN);
  dep[i] = 0; let fr = [i], d = 0;
  while (fr.length) { d++; const nx = []; for (const u of fr) for (let e = M.st[u]; e < M.st[u + 1]; e++) { const v = M.adj[e]; if (isNaN(dep[v])) { dep[v] = d; nx.push(v); } } fr = nx; }
  return dep;
}

/* ---------- keluarga atribut yang dijelaskan ---------- */
/** Dari atribut yang tampil, tentukan radius (VGA/axial) atau kelompok kolom Tulip (segmen). */
function exFamily(A, M) {
  const cur = S.disp[A].attr || '';
  if (A === 'vga' || A === 'axial') {
    const m = cur.match(/ R(\d+)$/), r = m ? +m[1] : 0, suf = r > 0 ? ' R' + r : '';
    const integ = A === 'vga' ? 'Visual Integration [HH]' + suf : 'Integration [HH]' + suf;
    const has = M.attrs.has(integ);
    return { r, suf, has, integ };
  }
  // segmen: cari "T<bin> Total Depth<suf>" yang cocok dengan atribut yang tampil
  const tds = M.attrNames.filter(n => /^T\d+ Total Depth/.test(n));
  let pick = null;
  for (const n of tds) { const suf = n.replace(/^T\d+ Total Depth/, ''); if (suf && cur.endsWith(suf)) { pick = n; break; } }
  if (!pick) pick = tds.find(n => /^T\d+ Total Depth$/.test(n)) || tds[0] || null;
  if (!pick) return { has: false };
  const T = pick.match(/^T\d+/)[0], suf = pick.slice((T + ' Total Depth').length);
  return { has: true, T, suf, td: pick, nc: T + ' Node Count' + suf, ch: T + ' Choice' + suf, integ: T + ' Integration' + suf, nain: 'NAIN' + suf, nach: 'NACH' + suf };
}

/* ---------- buka / tutup ---------- */
/** Tombol di panel Terpilih (dipanggil refreshSelection, app4_ui.js). */
function exButton(A) {
  if (!(A === 'vga' || A === 'axial' || A === 'seg')) return '';
  return `<div class="btnrow exbtnrow"><button type="button" class="btn sm primary" id="btnExplain" onclick="explainOpen()">🔍 ${tr('Jelaskan nilai ini')}</button></div>`;
}
async function explainOpen() {
  const A = S.active, M = activeModel();
  if (!M || S.sel.size !== 1 || !(A === 'vga' || A === 'axial' || A === 'seg')) { toast('Pilih satu sel/garis/segmen dulu dengan alat Pilih (V), lalu klik "Jelaskan nilai ini".', 'warn', 6000); return; }
  const id = Array.from(S.sel)[0];
  let dep = null;
  if (A === 'vga') {
    const V = S.vga;
    if ((!V.matrix || V.matrixVersion !== V.version) && !(await checkVgaBudget({}, 'Jelaskan nilai ini', () => explainOpen()))) return;
    const ok = await withBusy('Menelusuri kedalaman', async () => { await ensureMatrix(); dep = exDepthVGA(V, id); });
    if (!ok || !dep) return;
  } else if (A === 'axial') dep = exDepthAxial(M, id);
  else dep = segStepDepthOfficial({ N: M.N, len: M.len, outStart: M.outStart, outTo: M.outTo, outX: M.outX, parent: M.parent }, [id], 'angular');
  explainStop();
  let maxD = 0; for (let i = 0; i < dep.length; i++) if (isFinite(dep[i]) && dep[i] > maxD) maxD = dep[i];
  const fam = exFamily(A, M);
  EX = { A, id, dep, maxD, fam, step: A === 'seg' ? Math.ceil(maxD / EX_STEP_SEG) : maxD, timer: null, model: M, version: A === 'vga' ? M.version : 0 };
  exBuildHist();
  exRender();
  exReveal();
  requestDraw();
}
function explainClose() { explainStop(); EX = null; const p = $('#exPanel'); if (p) p.hidden = true; requestDraw(); }
function explainStop() { if (EX && EX.timer) { clearInterval(EX.timer); EX.timer = null; } const b = $('#exPlay'); if (b) b.textContent = '▶'; }

/** Geser peta agar elemen yang dijelaskan tidak tertutup panel (panel menempel di kiri peta). */
function exReveal() {
  const p = $('#exPanel'); if (!p || !EX) return;
  const M = activeModel(), A = EX.A, i = EX.id;
  let wx, wy;
  if (A === 'vga') { wx = S.vga.px[i]; wy = S.vga.py[i]; }
  else { const L = A === 'axial' ? M.lines : M.segs; wx = (L[4 * i] + L[4 * i + 2]) / 2; wy = (L[4 * i + 1] + L[4 * i + 3]) / 2; }
  const pw = p.offsetWidth + 20, k = S.view.k, sx = (wx - S.view.cx) * k + CW / 2;
  if (CW - pw < 120) return;                       // peta terlalu sempit: biarkan
  if (sx > pw + 30 && sx < CW - 30) return;        // sudah terlihat
  const target = pw + (CW - pw) / 2;
  S.view.cx = wx - (target - CW / 2) / k; S.view.cy = wy;
  requestDraw();
}
function exMin() { const p = $('#exPanel'); if (p) p.classList.toggle('min'); }

/* ---------- histogram ---------- */
function exBuildHist() {
  const { A, dep, fam } = EX;
  const r = (A === 'vga' || A === 'axial') && fam.r > 0 ? fam.r : Infinity;
  if (A === 'seg') {
    // pita lebar EX_STEP_SEG: (0; 0,5], (0,5; 1], … — hanya untuk ilustrasi
    const nb = Math.max(1, Math.ceil(EX.maxD / EX_STEP_SEG)), cnt = new Array(nb + 1).fill(0);
    let sum = 0, nReach = 0;
    for (let i = 0; i < dep.length; i++) { const d = dep[i]; if (!isFinite(d) || i === EX.id) continue; cnt[Math.max(1, Math.ceil(d / EX_STEP_SEG - 1e-9))]++; sum += d; nReach++; }
    EX.hist = cnt; EX.sumDepth = sum; EX.nReach = nReach;
    return;
  }
  const cnt = new Array(EX.maxD + 1).fill(0);
  for (let i = 0; i < dep.length; i++) { const d = dep[i]; if (isFinite(d)) cnt[d]++; }
  EX.hist = cnt;
  let k = 1, td = 0;
  for (let d = 1; d < cnt.length && d <= r; d++) { k += cnt[d]; td += d * cnt[d]; }
  EX.k = k; EX.td = td;
}

/* ---------- warna cincin ---------- */
function exLUT() { return Geo.rampLUT('spectral', true, 256); }   // dangkal = merah, dalam = biru
function exColor(ring, nRing) {
  if (ring <= 0) return [255, 255, 255];
  const lut = exLUT(), t = nRing > 1 ? (ring - 1) / (nRing - 1) : 0, li = Math.round(t * 255);
  return [lut[3 * li], lut[3 * li + 1], lut[3 * li + 2]];
}
function exRingOf(d) { return EX.A === 'seg' ? (d <= 0 ? 0 : Math.max(1, Math.ceil(d / EX_STEP_SEG - 1e-9))) : d; }
function exNRing() { return EX.A === 'seg' ? Math.max(1, Math.ceil(EX.maxD / EX_STEP_SEG)) : Math.max(1, EX.maxD); }

/* ---------- lapisan di peta (dipanggil renderPane) ---------- */
function exDraw(g, T) {
  if (!EX || S.active !== EX.A) return;
  const M = activeModel(); if (!exValid(M)) return;
  const nR = exNRing(), step = EX.step;
  if (EX.A === 'vga') {
    const V = S.vga, G = V.grid;
    const key = EX.id + '|' + step + '|' + V.version + '|' + EX.maxD;
    if (EX.imgKey !== key) {
      const c = document.createElement('canvas'); c.width = G.w; c.height = G.h;
      const c2 = c.getContext('2d'), im = c2.createImageData(G.w, G.h), px = im.data;
      for (let j = 0; j < G.h; j++) for (let i = 0; i < G.w; i++) {
        const ci = j * G.w + i; if (!V.filled[ci]) continue;
        const f = V.cellIdx[ci]; if (f < 0) continue;
        const d = EX.dep[f], o = 4 * ((G.h - 1 - j) * G.w + i);
        if (isFinite(d) && d <= step) { const cc = exColor(d, nR); px[o] = cc[0]; px[o + 1] = cc[1]; px[o + 2] = cc[2]; px[o + 3] = d === 0 ? 255 : 235; }
        else { px[o] = 70; px[o + 1] = 76; px[o + 2] = 88; px[o + 3] = 215; }
      }
      c2.putImageData(im, 0, 0); EX.img = c; EX.imgKey = key;
    }
    g.save(); g.imageSmoothingEnabled = false;
    g.drawImage(EX.img, T.X(G.x0), T.Y(G.y0 + G.h * G.s), G.w * G.s * T.k, G.h * G.s * T.k);
    // tandai sel asal
    const x = T.X(V.px[EX.id]), y = T.Y(V.py[EX.id]), rr = Math.max(5, G.s * T.k * 0.8);
    g.strokeStyle = '#000'; g.lineWidth = 3; g.beginPath(); g.arc(x, y, rr, 0, 7); g.stroke();
    g.strokeStyle = '#fff'; g.lineWidth = 1.5; g.beginPath(); g.arc(x, y, rr, 0, 7); g.stroke();
    g.restore();
    return;
  }
  const L = EX.A === 'axial' ? M.lines : M.segs, n = L.length / 4, lw = Math.max(2, S.disp[EX.A].lw || 2) + 1;
  g.save(); g.lineCap = 'round';
  // elemen di luar cincin yang sedang tampil: abu-abu
  g.strokeStyle = 'rgba(120,128,142,.55)'; g.lineWidth = lw - 1; g.beginPath();
  for (let i = 0; i < n; i++) { const d = EX.dep[i]; if (isFinite(d) && exRingOf(d) <= step) continue; g.moveTo(T.X(L[4 * i]), T.Y(L[4 * i + 1])); g.lineTo(T.X(L[4 * i + 2]), T.Y(L[4 * i + 3])); }
  g.stroke();
  g.lineWidth = lw;
  for (let r = nR; r >= 0; r--) {
    if (r > step) continue;
    const cc = exColor(r, nR); g.strokeStyle = `rgb(${cc[0]},${cc[1]},${cc[2]})`; g.beginPath(); let any = false;
    for (let i = 0; i < n; i++) { const d = EX.dep[i]; if (!isFinite(d) || exRingOf(d) !== r) continue; any = true; g.moveTo(T.X(L[4 * i]), T.Y(L[4 * i + 1])); g.lineTo(T.X(L[4 * i + 2]), T.Y(L[4 * i + 3])); }
    if (any) g.stroke();
  }
  // elemen asal: tebal hitam-putih
  const i = EX.id;
  g.strokeStyle = '#000'; g.lineWidth = lw + 5; g.beginPath(); g.moveTo(T.X(L[4 * i]), T.Y(L[4 * i + 1])); g.lineTo(T.X(L[4 * i + 2]), T.Y(L[4 * i + 3])); g.stroke();
  g.strokeStyle = '#fff'; g.lineWidth = lw + 1; g.stroke();
  g.restore();
}

/* ---------- panel penjelasan ---------- */
var exF = (v, d) => (isFinite(v) ? fmt(v, d === undefined ? 4 : d) : '–');
/** Bandingkan hasil hitungan di sini dengan nilai di peta. Selisih relatif ≤ 1e-9 dianggap sama. */
function exCheck(name, mine) {
  const M = activeModel(); if (!M.attrs.has(name)) return '';
  const v = M.attrs.get(name)[EX.id];
  const same = (!isFinite(v) && !isFinite(mine)) || (isFinite(v) && isFinite(mine) && Math.abs(v - mine) <= 1e-9 * Math.max(1, Math.abs(v)));
  EX.rows.push({ name, mine, map: v, same });
  return `<tr><td>${escapeHtml(name)}</td><td class="n">${exF(mine, 6)}</td><td class="n">${exF(v, 6)}</td><td class="${same ? 'exok' : 'exbad'}">${same ? '✔ ' + tr('sama') : '✖ ' + tr('berbeda')}</td></tr>`;
}
function exRender() {
  let p = $('#exPanel');
  if (!p) {
    p = document.createElement('div'); p.id = 'exPanel'; p.className = 'expanel'; p.setAttribute('role', 'dialog');
    $('#stage').appendChild(p);
  }
  const { A, id, fam } = EX, M = activeModel(), u = S.units ? ' ' + S.units : '';
  EX.rows = [];
  const label = A === 'vga' ? tr('Sel') : A === 'axial' ? tr('Garis') : tr('Segmen');
  const nR = exNRing();
  let h = `<div class="exhead"><b>🔍 ${tr('Jelaskan nilai ini')}: ${label} #${id}</b><span><button type="button" class="btn xs" onclick="exMin()" title="${tr('Kecilkan / besarkan panel')}">▁</button> <button type="button" class="btn xs" onclick="explainClose()" aria-label="${tr('Tutup')}">✕</button></span></div><div class="exbody">`;
  // 1. cincin kedalaman
  const what = A === 'vga' ? tr('Kedalaman 1 = sel yang <b>terlihat langsung</b> dari sel ini. Kedalaman 2 = terlihat dari sel kedalaman 1 (butuh satu kali "pindah titik pandang"), dan seterusnya.')
    : A === 'axial' ? tr('Kedalaman 1 = garis yang <b>berpotongan langsung</b> dengan garis ini. Kedalaman 2 = garis yang dicapai lewat satu garis perantara, dan seterusnya. Setiap belokan dihitung 1 langkah, berapa pun sudutnya.')
      : tr('Kedalaman sudut: belok 90° = 1, belok 45° = 0,5, lurus = 0. Warna menunjukkan jumlah sudut belokan dari segmen ini (sudut penuh, pita 0,5).');
  h += `<h4>1. ${tr('Cincin kedalaman di peta')}</h4><p class="small">${what}</p>`;
  h += `<div class="exctl"><button type="button" class="btn xs" id="exPlay" onclick="exPlay()">▶</button><input type="range" id="exStep" min="0" max="${nR}" step="1" value="${EX.step}" oninput="exSetStep(+this.value)"><span id="exStepTxt"></span></div>`;
  // histogram
  const hist = EX.hist, maxC = Math.max(1, ...hist.slice(1));
  h += `<table class="exhist"><tr><th>${A === 'seg' ? tr('Kedalaman sudut') : tr('Kedalaman d')}</th><th class="n">${tr('Jumlah')} n<sub>d</sub></th>${A === 'seg' ? '' : '<th class="n">d × n<sub>d</sub></th>'}<th></th></tr>`;
  const rLim = (A === 'vga' || A === 'axial') && fam.r > 0 ? fam.r : Infinity;
  for (let d = 1; d < hist.length; d++) {
    const cc = exColor(d, nR), sw = `<i class="exsw" style="background:rgb(${cc[0]},${cc[1]},${cc[2]})"></i>`;
    const out = d > rLim ? ' class="exout"' : '';
    const dl = A === 'seg' ? `${fmt((d - 1) * EX_STEP_SEG, 1)}–${fmt(d * EX_STEP_SEG, 1)}` : String(d);
    h += `<tr${out}><td>${sw}${dl}</td><td class="n">${fmtInt(hist[d])}</td>${A === 'seg' ? '' : `<td class="n">${fmtInt(d * hist[d])}</td>`}<td><span class="exbar" style="width:${Math.round(90 * hist[d] / maxC)}px"></span></td></tr>`;
  }
  let unreached = 0; for (let i = 0; i < EX.dep.length; i++) if (!isFinite(EX.dep[i])) unreached++;
  h += '</table>';
  if (unreached) h += `<p class="small">${tr('Tidak terjangkau (jaringan/ruang terpisah):')} <b>${fmtInt(unreached)}</b></p>`;
  if (rLim < Infinity) h += `<p class="small">${tr('Radius')} ${fam.r}: ${tr('hanya kedalaman ≤')} ${fam.r} ${tr('yang dihitung (baris abu-abu tidak ikut).')}</p>`;
  // 2. hitungan langkah demi langkah
  h += `<h4>2. ${tr('Hitungan langkah demi langkah')}</h4>`;
  const lines = [];
  if (A === 'vga' || A === 'axial') {
    const k = EX.k, td = EX.td, md = k > 1 ? td / (k - 1) : NaN;
    const n1 = hist[1] || 0;
    lines.push([`${tr('Connectivity')} = n<sub>1</sub>`, `${fmtInt(n1)}`]);
    lines.push([`k = 1 + Σ n<sub>d</sub>`, `1 + ${fmtInt(k - 1)} = <b>${fmtInt(k)}</b>`]);
    lines.push([`TD = Σ d·n<sub>d</sub>`, `<b>${fmtInt(td)}</b>`]);
    lines.push([`MD = TD / (k − 1)`, `${fmtInt(td)} / ${fmtInt(k - 1)} = <b>${exF(md)}</b>`]);
    let ra = NaN, Dk = NaN, rra = NaN, ihh = NaN;
    if (k > 2 && md > 1) {
      ra = 2 * (md - 1) / (k - 2); Dk = exDk(k); rra = ra / Dk; ihh = 1 / rra;
      lines.push([`RA = 2 (MD − 1) / (k − 2)`, `2 × (${exF(md)} − 1) / ${fmtInt(k - 2)} = <b>${exF(ra, 6)}</b>`]);
      lines.push([`D<sub>k</sub> = 2{k[log₂((k+2)/3) − 1] + 1} / ((k−1)(k−2))`, `<b>${exF(Dk, 6)}</b>`]);
      lines.push([`RRA = RA / D<sub>k</sub>`, `${exF(ra, 6)} / ${exF(Dk, 6)} = <b>${exF(rra, 6)}</b>`]);
      lines.push([`Integration [HH] = 1 / RRA`, `1 / ${exF(rra, 6)} = <b>${exF(ihh, 4)}</b>`]);
    } else lines.push([tr('Integration [HH]'), tr('tidak terdefinisi: k ≤ 2 atau MD ≤ 1 (semua elemen terjangkau langsung).')]);
    h += '<table class="excalc">' + lines.map(r => `<tr><td>${r[0]}</td><td>${r[1]}</td></tr>`).join('') + '</table>';
    // 3. pemeriksaan
    const pre = A === 'vga' ? 'Visual ' : '';
    let chk = '';
    chk += exCheck('Connectivity', n1);
    chk += exCheck(pre + 'Node Count' + fam.suf, k);
    if (A === 'axial') chk += exCheck('Total Depth' + fam.suf, k > 1 ? td : NaN);
    chk += exCheck(pre + 'Mean Depth' + fam.suf, k > 1 ? md : NaN);
    chk += exCheck(pre + 'Integration [HH]' + fam.suf, ihh);
    if (A === 'axial') { chk += exCheck('RA' + fam.suf, ra); chk += exCheck('RRA' + fam.suf, rra); }
    h += exCheckTable(chk);
    EX.text = exPlainText(lines);
  } else {
    if (!fam.has) h += `<p>${tr('Penjelasan hitungan tersedia untuk analisis Tulip (kolom T… Total Depth, NAIN, NACH). Cincin kedalaman di atas tetap berlaku.')}</p>`;
    else {
      const tdv = M.attrs.get(fam.td)[id], nc = M.attrs.get(fam.nc)[id], ch = M.attrs.has(fam.ch) ? M.attrs.get(fam.ch)[id] : NaN;
      const md = nc > 1 ? tdv / (nc - 1) : NaN, integ = tdv > 1e-9 ? nc * nc / tdv : NaN, nain = Math.pow(nc, 1.2) / (tdv + 2), nach = isFinite(ch) ? Math.log(ch + 1) / Math.log(tdv + 3) : NaN;
      h += `<p class="small">${tr('Analisis Tulip membulatkan setiap sudut belokan ke salah satu "bin" (misalnya 1024 bin), lalu menjumlahkan kedalaman sudut semua segmen dalam radius. Nilai TD dan NC di bawah diambil dari kolom peta')} (<code>${escapeHtml(fam.td)}</code>, <code>${escapeHtml(fam.nc)}</code>).</p>`;
      lines.push([`NC (Node Count)`, `<b>${exF(nc, 0)}</b>`]);
      lines.push([`TD (${tr('Σ kedalaman sudut')})`, `<b>${exF(tdv, 6)}</b>`]);
      lines.push([`MD = TD / (NC − 1)`, `${exF(tdv, 6)} / ${exF(nc - 1, 0)} = <b>${exF(md, 6)}</b>`]);
      lines.push([`Integration = NC² / TD`, `${exF(nc, 0)}² / ${exF(tdv, 6)} = <b>${exF(integ, 6)}</b>`]);
      lines.push([`NAIN = NC<sup>1,2</sup> / (TD + 2)`, `${exF(Math.pow(nc, 1.2), 6)} / ${exF(tdv + 2, 6)} = <b>${exF(nain, 6)}</b>`]);
      if (isFinite(ch)) lines.push([`NACH = log(CH + 1) / log(TD + 3)`, `log(${exF(ch, 0)} + 1) / log(${exF(tdv + 3, 6)}) = <b>${exF(nach, 6)}</b>`]);
      h += '<table class="excalc">' + lines.map(r => `<tr><td>${r[0]}</td><td>${r[1]}</td></tr>`).join('') + '</table>';
      if (!fam.suf) h += `<p class="small">${tr('Pembanding: jumlah kedalaman sudut penuh (cincin di atas, tanpa pembulatan bin)')} = <b>${exF(EX.sumDepth, 4)}</b>; ${tr('TD Tulip')} = <b>${exF(tdv, 4)}</b> (${tr('selisih')} ${exF(tdv > 0 ? 100 * (EX.sumDepth - tdv) / tdv : NaN, 2)} %). ${tr('Selisih kecil berasal dari pembulatan sudut ke bin.')}</p>`;
      let chk = exCheck(fam.integ, integ) + exCheck(fam.nain, nain);
      if (isFinite(ch)) chk += exCheck(fam.nach, nach);
      h += exCheckTable(chk);
      EX.text = exPlainText(lines);
    }
  }
  // 4. arti
  h += `<h4>4. ${tr('Apa artinya?')}</h4><p class="small">${A === 'seg'
    ? tr('NAIN tinggi = segmen ini bisa dicapai dari banyak segmen lain dengan sedikit belokan (rute "paling lurus"); biasanya menjadi tujuan (to-movement). NACH tinggi = segmen ini sering dilewati rute paling lurus antar segmen lain (through-movement).')
    : tr('MD kecil = rata-rata elemen lain bisa dicapai dengan sedikit langkah, jadi elemen ini "dangkal" (terintegrasi). Integration [HH] adalah kebalikan RA yang dinormalkan dengan D-value, sehingga sistem dengan ukuran k berbeda bisa dibandingkan: nilai tinggi = terintegrasi, rendah = terpisah (segregated).')}</p>`;
  h += `<div class="btnrow"><button type="button" class="btn xs" onclick="exCopy()">📋 ${tr('Salin hitungan')}</button></div>`;
  h += `<p class="small muted">${tr('Rujukan: Hillier & Hanson (1984) The Social Logic of Space; Turner dkk. (2001); Hillier, Yang & Turner (2012).')}</p></div>`;
  p.innerHTML = h; p.hidden = false;
  exSetStep(EX.step);
}
function exCheckTable(rows) {
  if (!rows) return '';
  const all = EX.rows.every(r => r.same);
  return `<h4>3. ${tr('Pemeriksaan: hitungan ini vs nilai di peta')}</h4><table class="exchk"><tr><th></th><th class="n">${tr('Hitungan ini')}</th><th class="n">${tr('Di peta')}</th><th></th></tr>${rows}</table>` +
    `<p class="small ${all ? 'exok' : 'exbad'}">${all ? tr('Semua sama. Kedalaman di panel ini ditelusuri ulang secara terpisah dari mesin analisis, jadi kecocokan ini adalah verifikasi silang.') : tr('Ada yang berbeda. Kemungkinan peta sudah berubah sejak analisis dijalankan; jalankan ulang analisis lalu coba lagi.')}</p>`;
}
function exPlainText(lines) {
  const strip = s => String(s).replace(/<sub>(.*?)<\/sub>/g, '_$1').replace(/<sup>(.*?)<\/sup>/g, '^$1').replace(/<[^>]+>/g, '');
  const head = `${APP_NAME} ${APP_VERSION} — ${({ vga: 'VGA', axial: 'Axial', seg: 'Segmen' })[EX.A]} #${EX.id}`;
  const hist = EX.A === 'seg' ? '' : '\nd\tn_d\n' + EX.hist.slice(1).map((c, i) => `${i + 1}\t${c}`).join('\n');
  const chk = EX.rows.map(r => `${r.name}\t${r.mine}\t${r.map}\t${r.same ? 'OK' : 'BEDA'}`).join('\n');
  return head + hist + '\n\n' + lines.map(r => strip(r[0]) + '\t' + strip(r[1])).join('\n') + (chk ? '\n\n' + chk : '') + '\n';
}
function exCopy() {
  if (!EX || !EX.text) return;
  const t = EX.text;
  (navigator.clipboard && navigator.clipboard.writeText ? navigator.clipboard.writeText(t) : Promise.reject()).then(
    () => toast('Hitungan disalin. Tempel di Excel/Word untuk laporan Anda.', 'ok'),
    () => { download(baseName() + '_jelaskan_' + EX.id + '.txt', t, 'text/plain'); });
}
function exSetStep(s) {
  if (!EX) return;
  const nR = exNRing(); EX.step = Math.max(0, Math.min(nR, s | 0));
  const r = $('#exStep'); if (r && +r.value !== EX.step) r.value = EX.step;
  const t = $('#exStepTxt');
  if (t) {
    let cnt = 0; for (let i = 0; i < EX.dep.length; i++) { const d = EX.dep[i]; if (isFinite(d) && exRingOf(d) <= EX.step) cnt++; }
    const lim = EX.A === 'seg' ? fmt(EX.step * EX_STEP_SEG, 1) : String(EX.step);
    t.innerHTML = `${tr('kedalaman ≤')} <b>${lim}</b> · <b>${fmtInt(cnt)}</b> ${tr('elemen')}`;
  }
  requestDraw();
}
function exPlay() {
  if (!EX) return;
  if (EX.timer) { explainStop(); return; }
  if (EX.step >= exNRing()) EX.step = -1;
  $('#exPlay').textContent = '⏸';
  EX.timer = setInterval(() => { if (!EX) return; if (EX.step >= exNRing()) { explainStop(); return; } exSetStep(EX.step + 1); }, 700);
  exSetStep(EX.step + 1);
}
/** Panel ditutup otomatis bila pilihan, peta aktif, atau hasil analisis berubah. */
function exSync() {
  if (!EX) return;
  if (S.active !== EX.A || !exValid(activeModel()) || S.sel.size !== 1 || !S.sel.has(EX.id)) explainClose();
}
/** Hasil penelusuran masih berlaku: model yang sama (bukan hasil analisis baru) dan, untuk VGA, isian grid yang sama. */
function exValid(M) { return !!(EX && M && M === EX.model && (EX.A !== 'vga' || M.version === EX.version)); }
