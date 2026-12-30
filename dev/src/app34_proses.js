/* =====================================================================
 * bagian 34: DARI DENAH KE J-GRAPH, LANGKAH DEMI LANGKAH (sejak 1.28.0)
 *
 * Untuk belajar: memperlihatkan bagaimana denah dibaca menjadi J-graph (justified graph).
 *   1. Denah            : hanya dinding.
 *   2. Satuan ruang     : garis axial (A, B, C, …) atau ruang hasil "Kenali ruang".
 *   3. Hubungan (link)  : titik potong dua garis, atau pintu antara dua ruang.
 *   4. Simpul (node)    : setiap satuan ruang menjadi satu kotak, masih di posisinya di denah.
 *   5. J-graph          : kotak disusun ulang menurut kedalaman (langkah terpendek) dari akar.
 * Hillier & Hanson (1984) The Social Logic of Space, bab 3–4; Hillier (1996) Space is the Machine.
 * Hitungan memakai Geo.axialGraph, Geo.jgraph, dan Geo.jgraphLayout; tidak ada rumus baru di sini.
 * Klik garis atau kotak = pilih; rute terpendek dari akar disorot di denah dan di graf.
 * ===================================================================== */
var PP = { src: 'ax', step: 1, root: 0, sel: -1, timer: 0 };
var PP_STEPS = [['Denah', 'Plan'], ['Satuan ruang', 'Spatial units'], ['Hubungan', 'Links'], ['Simpul', 'Nodes'], ['J-graph', 'J-graph']];

/** Data langkah: satuan, posisi simpul di denah, hubungan + titik hubungannya. Mengembalikan { err } bila belum siap. */
function ppData() {
  if (PP.src === 'ax') {
    const A = bdAxialGraph();
    if (!A) return { err: 'noline' };
    if (A.n > BD_MAX_AX) return { err: 'many', n: A.n };
    const L = A.lines, mid = Array.from({ length: A.n }, (_, i) => [(L[4 * i] + L[4 * i + 2]) / 2, (L[4 * i + 1] + L[4 * i + 3]) / 2]);
    const at = e => {   // titik potong dua garis; bila sejajar/hanya berdekatan: titik tengah di antara keduanya
      const [x1, y1, x2, y2] = L.slice(4 * e.a, 4 * e.a + 4), [x3, y3, x4, y4] = L.slice(4 * e.b, 4 * e.b + 4), d = (x2 - x1) * (y4 - y3) - (y2 - y1) * (x4 - x3);
      if (Math.abs(d) < 1e-12) return [(mid[e.a][0] + mid[e.b][0]) / 2, (mid[e.a][1] + mid[e.b][1]) / 2];
      const t = ((x3 - x1) * (y4 - y3) - (y3 - y1) * (x4 - x3)) / d; return [x1 + t * (x2 - x1), y1 + t * (y2 - y1)];
    };
    return { n: A.n, lines: L, pos: mid, names: mid.map((_, i) => bdLetter(i)), edges: A.edges.map(e => ({ a: e.a, b: e.b, at: at(e) })) };
  }
  if (!jgValid() || !JG.R) return { err: 'noroom' };
  const R = JG.R, V = S.vga, doors = Geo.roomContacts(V.grid, V.blocked, R.label);
  return { n: R.k, outline: [].concat(...Geo.roomOutlines(V.grid, R.label)), pos: R.rooms.map(r => [r.lx, r.ly]), names: R.rooms.map((r, i) => r.name || String(i + 1)),
    edges: R.edges.map(e => { const d = doors.find(q => q.a === e.a && q.b === e.b); return { a: e.a, b: e.b, at: d ? [d.x, d.y] : [(R.rooms[e.a].lx + R.rooms[e.b].lx) / 2, (R.rooms[e.a].ly + R.rooms[e.b].ly) / 2] }; }) };
}
/** Rute terpendek akar → i (daftar simpul). [] bila tidak terjangkau. */
function ppRoute(D, G, i) {
  if (i < 0 || !G.depth || G.depth[i] < 0) return [];
  const out = [i]; let u = i;
  while (G.depth[u] > 0) { const e = D.edges.find(q => (q.a === u && G.depth[q.b] === G.depth[u] - 1) || (q.b === u && G.depth[q.a] === G.depth[u] - 1)); u = e.a === u ? e.b : e.a; out.push(u); }
  return out.reverse();
}
/** Gambar langkah: kiri denah, kanan graf (mulai langkah 3). Satu SVG supaya bisa diunduh. */
function ppSVG(D, step, sel, root) {
  const G = Geo.jgraph(D.n, D.edges, root), route = ppRoute(D, G, sel), onR = new Set(route), walls = segsByRole('wall');
  const eR = new Set(route.slice(1).map((v, i) => Math.min(v, route[i]) + '-' + Math.max(v, route[i])));
  const B = Geo.bboxOf([walls, D.lines || D.outline || []].filter(a => a.length)), bw = B.x1 - B.x0 || 1, bh = B.y1 - B.y0 || 1;
  const HL = '#e8590c', RED = '#c0272d', K = Math.min(560 / bw, 440 / bh), pw = bw * K, ph = bh * K, top = 44, ox = 24;
  const X = x => r2d(ox + (x - B.x0) * K), Y = y => r2d(top + (B.y1 - y) * K), out = [];
  const path = seg => { let d = ''; for (let q = 0; q < seg.length; q += 4) d += `M${X(seg[q])} ${Y(seg[q + 1])}L${X(seg[q + 2])} ${Y(seg[q + 3])}`; return d; };
  const head = (x, t) => out.push(`<text x="${x}" y="24" font-size="15" font-weight="700">${xmlEsc(t)}</text>`);
  const boxW = Math.max(30, Math.max(...D.names.map(n => n.length)) * 8.5 + 14);
  const box = (x, y, i, big) => `<g data-n="${i}"><rect x="${r2d(x - boxW / 2)}" y="${r2d(y - 13)}" width="${r2d(boxW)}" height="26" rx="3" fill="${onR.has(i) ? '#ffd8a8' : '#c9ced6'}" stroke="${i === root ? '#0e7c86' : onR.has(i) ? HL : '#4a5160'}" stroke-width="${i === root ? 3 : 1.3}"/><text x="${r2d(x)}" y="${r2d(y + 5)}" font-size="14" font-weight="700" text-anchor="middle">${xmlEsc(D.names[i])}</text></g>`;
  head(ox, step === 1 ? XL('Denah', 'Plan') : XL('Denah: ', 'Plan: ') + XL(...PP_STEPS[step === 5 ? 2 : step - 1]).toLowerCase());
  out.push(`<path d="${path(walls)}" fill="none" stroke="#111722" stroke-width="2" stroke-linecap="square" ${step > 1 ? 'opacity="0.55"' : ''}/>`);
  if (step >= 2) {
    if (D.lines) for (let i = 0; i < D.n; i++) {
      const p = path(D.lines.slice(4 * i, 4 * i + 4)), q = bdLabelAt(D.lines, i, 14 / K, walls);
      out.push(`<g data-n="${i}"><path d="${p}" stroke="transparent" stroke-width="14" fill="none"/><path d="${p}" stroke="${onR.has(i) ? HL : RED}" stroke-width="${onR.has(i) ? 4 : 2}" fill="none" ${step === 4 ? 'opacity="0.4"' : ''}/>${step === 4 ? '' : `<text x="${X(q[0])}" y="${r2d(Y(q[1]) + 6)}" font-size="17" font-weight="700" text-anchor="middle" stroke="#ffffff" stroke-width="4" paint-order="stroke">${D.names[i]}</text>`}</g>`);
    } else {
      out.push(`<path d="${path(D.outline)}" fill="none" stroke="${RED}" stroke-width="1.4"/>`);
      if (step !== 4) D.pos.forEach((p, i) => out.push(`<g data-n="${i}"><circle cx="${X(p[0])}" cy="${Y(p[1])}" r="16" fill="${onR.has(i) ? '#ffd8a8' : 'transparent'}"/><text x="${X(p[0])}" y="${r2d(Y(p[1]) + 5)}" font-size="15" font-weight="700" text-anchor="middle" stroke="#ffffff" stroke-width="4" paint-order="stroke">${xmlEsc(D.names[i])}</text></g>`));
    }
  }
  if (step === 4) for (const e of D.edges) out.push(`<path d="M${X(D.pos[e.a][0])} ${Y(D.pos[e.a][1])}L${X(e.at[0])} ${Y(e.at[1])}L${X(D.pos[e.b][0])} ${Y(D.pos[e.b][1])}" fill="none" stroke="${eR.has(e.a + '-' + e.b) ? HL : '#1b2230'}" stroke-width="${eR.has(e.a + '-' + e.b) ? 3.4 : 2}"/>`);
  if (step >= 3 && step !== 4) for (const e of D.edges) out.push(`<circle cx="${X(e.at[0])}" cy="${Y(e.at[1])}" r="6.5" fill="${eR.has(e.a + '-' + e.b) ? HL : '#1c7ed6'}" stroke="#ffffff" stroke-width="2"/>`);
  if (step === 4) D.pos.forEach((p, i) => out.push(box(X(p[0]), Y(p[1]), i)));
  // kanan
  const rx = ox + pw + 46; let rw = 250, H = top + ph + 24;
  if (step === 3 || step === 4) {
    head(rx, XL('Daftar hubungan', 'List of links'));
    const rows = 15, cw = Math.max(110, boxW * 2 + 34);
    D.edges.forEach((e, i) => { const c = Math.floor(i / rows), y = top + 14 + (i % rows) * 27, x = rx + c * cw, on = eR.has(e.a + '-' + e.b);
      out.push(`<text x="${x}" y="${y + 5}" font-size="14" ${on ? `fill="${HL}" font-weight="700"` : ''}>${xmlEsc(D.names[e.a])}</text><line x1="${r2d(x + boxW - 4)}" x2="${r2d(x + boxW + 16)}" y1="${y}" y2="${y}" stroke="${on ? HL : '#1b2230'}" stroke-width="2"/><text x="${r2d(x + boxW + 24)}" y="${y + 5}" font-size="14" ${on ? `fill="${HL}" font-weight="700"` : ''}>${xmlEsc(D.names[e.b])}</text>`); });
    rw = Math.max(rw, (Math.floor((D.edges.length - 1) / rows) + 1) * cw); H = Math.max(H, top + Math.min(rows, D.edges.length) * 27 + 30);
  } else if (step === 5) {
    head(rx, XL('J-graph dari ', 'J-graph from ') + D.names[root]);
    const L = Geo.jgraphLayout(D.n, D.edges, G.depth), nR = L.rows.length + (L.unreach.length ? 1 : 0), maxRow = Math.max(...L.rows.map(r => r.length), L.unreach.length);
    rw = Math.max(rw, maxRow * (boxW + 22) + 60); const rowH = Math.max(46, Math.min(88, (ph - 26) / Math.max(1, nR - 1))), gh = (nR - 1) * rowH + 30; H = Math.max(H, top + gh + 24);
    const yb = H - 24 - 15, GX = i => rx + 34 + L.pos[i] * (rw - 40), GY = i => yb - (G.depth[i] >= 0 ? G.depth[i] : L.rows.length) * rowH;
    L.rows.forEach((_, d) => { const y = r2d(yb - d * rowH); out.push(`<line x1="${rx + 22}" x2="${r2d(rx + rw)}" y1="${y}" y2="${y}" stroke="#d5dae2" stroke-dasharray="4 4"/><text x="${rx + 12}" y="${y + 5}" font-size="13" text-anchor="end" fill="#5a6373">${d}</text>`); });
    for (const e of D.edges) { const x1 = GX(e.a), y1 = GY(e.a), x2 = GX(e.b), y2 = GY(e.b), on = eR.has(e.a + '-' + e.b), st = `fill="none" stroke="${on ? HL : '#1b2230'}" stroke-width="${on ? 3.6 : 2}"`;
      out.push(Math.abs(y1 - y2) < 1 ? `<path d="M${r2d(x1)} ${r2d(y1)}Q${r2d((x1 + x2) / 2)} ${r2d(y1 - Math.min(rowH * 0.6, 16 + Math.abs(x2 - x1) / 3))} ${r2d(x2)} ${r2d(y2)}" ${st}/>` : `<path d="M${r2d(x1)} ${r2d(y1)}L${r2d(x2)} ${r2d(y2)}" ${st}/>`); }
    for (let i = 0; i < D.n; i++) out.push(box(GX(i), GY(i), i));
  }
  const W = Math.round(rx + rw + 24); H = Math.round(H);
  return { G, route, svg: `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" font-family="Arial, Helvetica, sans-serif" fill="#1b2230"><title>${xmlEsc(XL('Dari denah ke J-graph', 'From plan to J-graph'))}</title><rect width="${W}" height="${H}" fill="#ffffff"/>${out.join('\n')}</svg>` };
}
/** Penjelasan setiap langkah dengan angka dari denah yang sedang dibuka. */
function ppText(D, G, route) {
  const ax = PP.src === 'ax', N = i => D.names[i], b = s => `<b>${escapeHtml(s)}</b>`, r = PP.root, deg = Array(D.n).fill(0);
  for (const e of D.edges) { deg[e.a]++; deg[e.b]++; }
  const mx = Math.max(...deg), topL = deg.map((d, i) => (d === mx ? N(i) : null)).filter(x => x !== null), top = topL.length > 8 ? topL.slice(0, 8).join(', ') + ', …' : topL.join(', '), e0 = D.edges[0], P = [];
  if (PP.step === 1) P.push(XL('Mulai dari denah. Yang dibaca Space Syntax bukan dindingnya, melainkan <b>ruang kosong</b> di antara dinding: tempat orang bisa berdiri, melihat, dan berjalan.', 'Start with the plan. Space syntax does not read the walls but the <b>open space</b> between them: where people can stand, see and walk.'));
  if (PP.step === 2) P.push(ax
    ? XL(`Ruang kosong diwakili <b>garis axial</b>: garis pandang dan gerak lurus terpanjang, sesedikit mungkin, sampai semua ruang terlewati. Di denah ini ada ${b(D.n + ' garis')}, dari A sampai ${b(N(D.n - 1))}.`, `Open space is represented by <b>axial lines</b>: the longest straight lines of sight and movement, as few as possible, until every space is covered. This plan has ${b(D.n + ' lines')}, A to ${b(N(D.n - 1))}.`)
    : XL(`Ruang kosong dibagi menjadi ${b(D.n + ' ruang')}. Batasnya adalah dinding dan pintu.`, `Open space is divided into ${b(D.n + ' spaces')}. Walls and doors are the boundaries.`));
  if (PP.step === 3) P.push(ax
    ? XL(`Dua garis yang <b>berpotongan</b> berarti orang bisa berpindah langsung dari satu ke yang lain. Setiap titik biru = satu hubungan (<i>link</i>). Ada ${b(D.edges.length + ' hubungan')}`, `Two lines that <b>cross</b> mean people can move directly from one to the other. Each blue dot = one link. There are ${b(D.edges.length + ' links')}`) + (e0 ? XL(`, misalnya ${b(N(e0.a))} dengan ${b(N(e0.b))}.`, `, for example ${b(N(e0.a))} with ${b(N(e0.b))}.`) : '.')
    : XL(`Dua ruang yang dihubungkan <b>pintu atau bukaan</b> berhubungan langsung. Setiap titik biru = satu hubungan (<i>link</i>). Ada ${b(D.edges.length + ' hubungan')}.`, `Two spaces joined by a <b>door or opening</b> are directly linked. Each blue dot = one link. There are ${b(D.edges.length + ' links')}.`));
  if (PP.step === 4) P.push(XL(`Setiap ${ax ? 'garis' : 'ruang'} sekarang menjadi satu kotak (<i>node</i>), dan setiap hubungan menjadi satu garis penghubung (<i>link</i>). Panjang, luas, dan bentuk tidak dipakai lagi; yang tersisa hanya <b>siapa terhubung dengan siapa</b>. Hubungan terbanyak: ${b(top)}, dengan Connectivity = ${mx}.`,
    `Each ${ax ? 'line' : 'space'} is now one box (<i>node</i>) and each link one connecting line. Length, area and shape no longer matter; only <b>who is connected to whom</b> remains. Most links: ${b(top)}, with Connectivity = ${mx}.`));
  if (PP.step === 5) {
    P.push(XL(`Kotak disusun ulang. ${b(N(r))} menjadi akar di bawah (kedalaman 0). ${ax ? 'Garis' : 'Ruang'} yang terhubung langsung dengannya naik ke baris 1, berikutnya ke baris 2, dan seterusnya. Kedalaman terbesar = ${b(String(G.maxDepth))}.`, `The boxes are rearranged. ${b(N(r))} becomes the root at the bottom (depth 0). ${ax ? 'Lines' : 'Spaces'} directly linked to it go to row 1, the next ones to row 2, and so on. Maximum depth = ${b(String(G.maxDepth))}.`));
    P.push(XL(`Dari ${b(N(r))}: Total Depth = ${G.td[r]}, Mean Depth = ${fmt(G.md[r])}`, `From ${b(N(r))}: Total Depth = ${G.td[r]}, Mean Depth = ${fmt(G.md[r])}`) + (isFinite(G.ra[r]) ? `, RA = ${fmt(G.ra[r])}. ` : '. ') + XL('Coba ganti akarnya: J-graph yang dangkal berarti ruang itu mudah dicapai dari mana saja.', 'Try another root: a shallow J-graph means that space is easy to reach from everywhere.'));
    if (G.unreach) P.push(XL(`${G.unreach} simpul tidak tersambung ke ${escapeHtml(N(r))} dan diletakkan di baris paling atas.`, `${G.unreach} node(s) are not connected to ${escapeHtml(N(r))} and are placed in the top row.`));
  }
  if (PP.step > 1) P.push(route.length > 1 ? XL(`Rute terpilih: ${b(route.map(N).join(' → '))} = ${route.length - 1} langkah.`, `Selected route: ${b(route.map(N).join(' → '))} = ${route.length - 1} step(s).`)
    : XL(`Klik ${ax ? 'garis atau kotak' : 'ruang atau kotak'} untuk menyorot rute terpendeknya dari akar.`, `Click a ${ax ? 'line' : 'space'} or box to highlight its shortest route from the root.`));
  return P.map(p => `<p>${p}</p>`).join('');
}
function ppOpen(src) {
  PP.src = src || (segsByRole('axial').length && segsByRole('axial').length / 4 <= BD_MAX_AX ? 'ax' : jgValid() ? 'room' : 'ax');
  PP.step = 1; PP.sel = -1; PP.root = PP.src === 'room' && JG.root >= 0 ? JG.root : 0;
  document.querySelectorAll('.toast').forEach(t => t.remove());   // pesan lama menutupi judul dialog
  $('#ppModal').hidden = false; ppRender();
}
function ppStop() { clearInterval(PP.timer); PP.timer = 0; }
function ppClose() { ppStop(); $('#ppModal').hidden = true; }
function ppRender() {
  const m = $('#ppModal'); if (!m || m.hidden) return;
  const D = ppData(), E = escapeHtml;
  if (!D.err && PP.root >= D.n) PP.root = 0; if (!D.err && PP.sel >= D.n) PP.sel = -1;
  I18N.raw = true;
  try {
    $('#ppTools').innerHTML = `<select id="ppSrc" aria-label="${E(XL('Sumber', 'Source'))}"><option value="ax">${XL('Garis axial', 'Axial lines')}</option><option value="room">${XL('Ruang dan pintu', 'Rooms and doors')}</option></select>` +
      PP_STEPS.map((s, i) => `<button class="btn sm ${PP.step === i + 1 ? 'on' : ''}" data-s="${i + 1}">${i + 1}. ${XL(...s)}</button>`).join('') +
      `<button class="btn sm" data-s="play">${PP.timer ? '⏸ ' + XL('Jeda', 'Pause') : '▶ ' + XL('Putar', 'Play')}</button>` +
      (D.err ? '' : `<label>${XL('Akar', 'Root')} <select id="ppRoot">${D.names.map((n, i) => `<option value="${i}" ${i === PP.root ? 'selected' : ''}>${E(n)}</option>`).join('')}</select></label><button class="btn sm" data-s="png">⬇ PNG</button><button class="btn sm" data-s="svg">⬇ SVG</button>`);
    $('#ppSrc').value = PP.src;
    if (D.err) {
      ppStop();
      $('#ppFig').innerHTML = ''; const T = { noline: XL('Belum ada garis axial. Gambar garisnya dulu di denah, atau pakai contoh kantor.', 'There are no axial lines yet. Draw them on the plan first, or use the office sample.'), many: XL(`Ada ${fmtInt(D.n)} garis axial. Tampilan langkah demi langkah dibatasi ${BD_MAX_AX} garis supaya masih terbaca.`, `There are ${fmtInt(D.n)} axial lines. The step-by-step view is limited to ${BD_MAX_AX} lines so it stays readable.`), noroom: XL('Ruang belum dikenali. Jalankan VGA, lalu klik "Kenali ruang" di panel 2.', 'Rooms have not been detected. Run VGA, then click "Detect rooms" in panel 2.') }[D.err];
      $('#ppText').innerHTML = `<p>${E(T)}</p><div class="btnrow">${D.err === 'noline' ? `<button class="btn sm" data-s="draw">✎ ${XL('Gambar garis axial', 'Draw axial lines')}</button>` : ''}<button class="btn sm" data-s="sample">${XL('Pakai contoh kantor', 'Use the office sample')}</button></div>`;
      return;
    }
    const R = ppSVG(D, PP.step, PP.sel, PP.root); $('#ppFig').innerHTML = R.svg; $('#ppText').innerHTML = ppText(D, R.G, R.route);
  } finally { I18N.raw = false; }
}
async function ppAct(a) {
  if (a === 'play') { if (PP.timer) ppStop(); else { if (PP.step >= 5) PP.step = 1; PP.timer = setInterval(() => { if (PP.step >= 5) ppStop(); else PP.step++; ppRender(); }, 3500); } ppRender(); }
  else if (a === 'draw') { ppClose(); setTool('drawAxial'); }
  else if (a === 'sample') { ppClose(); await loadSample('office'); if (S.fileName === 'Contoh – denah kantor') ppOpen('ax'); }
  else if (a === 'png' || a === 'svg') {
    const D = ppData(); if (D.err) return; const svg = ppSVG(D, PP.step, PP.sel, PP.root).svg, f = baseName() + '_denah_ke_jgraph_' + PP.step + '.' + a;
    try { download(f, a === 'svg' ? svg : await svgToPNG(svg, 3), a === 'svg' ? 'image/svg+xml' : 'image/png'); toast(tr('Gambar diunduh: ') + f, 'ok'); } catch (e) { toast('Gagal membuat PNG: ' + e.message, 'err'); }
  } else { ppStop(); PP.step = +a; ppRender(); }
}
(function ppInit() {
  const m = $('#ppModal'); if (!m) return;
  $('#ppClose').onclick = ppClose; if ($('#jgProc')) $('#jgProc').onclick = () => ppOpen(jgValid() ? 'room' : undefined);
  m.addEventListener('keydown', e => { if (e.key === 'Escape') { e.stopPropagation(); ppClose(); } });
  m.addEventListener('click', e => { const s = e.target.closest('[data-s]'); if (s) { ppAct(s.dataset.s); return; } const n = e.target.closest('#ppFig [data-n]'); if (n) { ppStop(); const i = +n.dataset.n; PP.sel = PP.sel === i ? -1 : i; ppRender(); } });
  m.addEventListener('change', e => { if (e.target.id === 'ppSrc') { PP.src = e.target.value; PP.sel = -1; PP.root = PP.src === 'room' && JG.root >= 0 ? JG.root : 0; ppRender(); } else if (e.target.id === 'ppRoot') { PP.root = +e.target.value; ppRender(); } });
})();
