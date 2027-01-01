/* =====================================================================
 * SintaksRuang — ALL-LINE MAP dan FEWEST-LINE MAP (sejak 1.29.0)
 * Port dari depthmapX (salalib/alllinemap.cpp, axialpolygons.cpp, axialminimiser.cpp;
 * GPL-3.0, © UCL, Alasdair Turner; Tasos Varoudis; Petros Koutsolampros), yang menerapkan
 * Turner, Penn & Hillier (2005) "An algorithmic definition of the axial map",
 * Environment and Planning B 32(3): 425–444.
 *
 * Langkah:
 *  1. Dinding dirapikan: dipecah di setiap perpotongan, ujung yang menjorok (stub) dibuang,
 *     dinding lepas yang tidak bersambung dengan dinding lain diabaikan (seperti depthmapX).
 *     Titik-titik ujung menjadi "simpul"; dua simpul bertetangga bila dihubungkan dinding.
 *  2. Dari titik benih dicari simpul terdekat yang terlihat. Setiap simpul dilihat dari sisi
 *     ruang terbuka dan digolongkan (makeVertex): sudut cembung (garis berhenti di sana) atau
 *     sudut "sinar menyinggung" (garis boleh diteruskan melewatinya).
 *  3. Dari setiap simpul terbuka, ditarik garis ke setiap simpul lain yang terlihat dan berada
 *     di dalam kipas pandangnya; garis diperpanjang melewati sudut menyinggung sampai dinding.
 *     Simpul baru yang terlihat ikut diproses. Garis kembar dibuang → ALL-LINE MAP.
 *  4. Garis radial (dari simpul ke simpul pada poligon dinding yang berbeda) mencatat ruang di
 *     antara dinding yang harus tetap dilintasi garis (cincin topologis).
 *  5. Fewest-line (subsets): garis dibuang bila hubungannya himpunan bagian dari hubungan garis
 *     tetangganya, kecuali garis itu "vital" (simpul kunci atau segmen radial hanya dilihat garis itu).
 *     Fewest-line (minimal): dari sisa garis, yang hubungannya paling sedikit lalu paling pendek
 *     dibuang lebih dulu selama tidak vital dan tidak memutus garis lain.
 * Perbedaan dengan depthmapX: depthmapX mengurutkan garis dengan qsort (urutan seri tidak tetap);
 * di sini seri dipecah menurut nomor garis, jadi hasilnya selalu sama (dapat diulang).
 * Validator: Val.allLineCheck di validate.js.
 * ===================================================================== */
(function (Geo) {
  const TOL_A = 1e-9, TOL_B = 1e-12;
  const det = (ax, ay, bx, by) => ax * by - ay * bx;
  const sgn = (v) => (v < 0 ? -1 : 1);
  const norm = (x, y) => { const l = Math.sqrt(x * x + y * y); return [x / l, y / l]; };
  /* sudut di p2 dari p1 ke p3 (0..2π), genlib/p2dpoly.h angle() */
  function angle(p1x, p1y, p2x, p2y, p3x, p3y) {
    const a = norm(p1x - p2x, p1y - p2y), b = norm(p3x - p2x, p3y - p2y);
    const d = Math.min(Math.max(a[0] * b[0] + a[1] * b[1], -1), 1);
    return sgn(det(a[0], a[1], b[0], b[1])) === 1 ? Math.acos(d) : 2 * Math.PI - Math.acos(d);
  }
  /* orientasi garis seperti konstruktor Line depthmapX: awal = x lebih kecil (atau y lebih kecil bila x sama) */
  const orient = (l) => (l[0] > l[2] || (l[0] === l[2] && l[1] > l[3])) ? [l[2], l[3], l[0], l[1]] : l;
  /* intersect_line (genlib): menyentuh dihitung; tol = toleransi pada hasil kali orientasi */
  function interLine(a, b, tol) {
    const al = ((a[1] - a[3]) * (b[0] - a[0]) + (a[2] - a[0]) * (b[1] - a[1])) * ((a[1] - a[3]) * (b[2] - a[0]) + (a[2] - a[0]) * (b[3] - a[1]));
    const be = ((b[1] - b[3]) * (a[0] - b[0]) + (b[2] - b[0]) * (a[1] - b[1])) * ((b[1] - b[3]) * (a[2] - b[0]) + (b[2] - b[0]) * (a[3] - b[1]));
    return al <= tol && be <= tol;
  }
  function interDistinguish(a, b, tol) {
    const al = ((a[1] - a[3]) * (b[0] - a[0]) + (a[2] - a[0]) * (b[1] - a[1])) * ((a[1] - a[3]) * (b[2] - a[0]) + (a[2] - a[0]) * (b[3] - a[1]));
    const be = ((b[1] - b[3]) * (a[0] - b[0]) + (b[2] - b[0]) * (a[1] - b[1])) * ((b[1] - b[3]) * (a[2] - b[0]) + (b[2] - b[0]) * (a[3] - b[1]));
    if (al <= tol && be <= tol) return (al < -tol && be < -tol) ? 2 : 1;
    return 0;
  }
  const boxHit = (a, b, tol) => Math.max(a[0], a[2]) >= Math.min(b[0], b[2]) - tol && Math.max(b[0], b[2]) >= Math.min(a[0], a[2]) - tol
    && Math.max(a[1], a[3]) >= Math.min(b[1], b[3]) - tol && Math.max(b[1], b[3]) >= Math.min(a[1], a[3]) - tol;

  /* indeks kisi untuk ruas dinding: kandidat ruas yang mungkin memotong sebuah ruas uji */
  function makeIndex(E, box) {
    const n = Math.max(1, E.length), W = box.x1 - box.x0, H = box.y1 - box.y0;
    const cs = Math.max(Math.sqrt(W * H / n) * 2, 1e-9);
    const gw = Math.max(1, Math.ceil(W / cs)), gh = Math.max(1, Math.ceil(H / cs));
    const cells = new Map();
    const cid = (i, j) => j * gw + i;
    const clampI = (x) => Math.min(gw - 1, Math.max(0, Math.floor((x - box.x0) / cs)));
    const clampJ = (y) => Math.min(gh - 1, Math.max(0, Math.floor((y - box.y0) / cs)));
    E.forEach((e, k) => {
      for (let j = clampJ(Math.min(e[1], e[3])); j <= clampJ(Math.max(e[1], e[3])); j++)
        for (let i = clampI(Math.min(e[0], e[2])); i <= clampI(Math.max(e[0], e[2])); i++) { const c = cid(i, j); let a = cells.get(c); if (!a) cells.set(c, a = []); a.push(k); }
    });
    const stamp = new Int32Array(E.length); let st = 0;
    return function query(l) {   // daftar ruas dalam sel-sel yang dilewati kotak pembatas garis (dipotong ke kisi)
      st++;
      const out = [], i0 = clampI(Math.min(l[0], l[2])), i1 = clampI(Math.max(l[0], l[2])), j0 = clampJ(Math.min(l[1], l[3])), j1 = clampJ(Math.max(l[1], l[3]));
      const dx = l[2] - l[0], dy = l[3] - l[1];
      for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
        // lewati sel yang tidak disentuh garis (uji jarak pusat sel ke garis)
        const cx = box.x0 + (i + 0.5) * cs, cy = box.y0 + (j + 0.5) * cs, L = Math.hypot(dx, dy);
        if (L > 0 && Math.abs(det(dx, dy, cx - l[0], cy - l[1])) / L > cs * 0.7072) continue;
        const a = cells.get(cid(i, j)); if (!a) continue;
        for (const k of a) if (stamp[k] !== st) { stamp[k] = st; out.push(k); }
      }
      return out;
    };
  }

  /* --------------------------------------------------------------- 1. ALL-LINE MAP */
  Geo.allLineMap = function (walls, seed, opt) {
    opt = opt || {};
    const bb0 = Geo.bboxOf([walls]);
    if (!bb0) throw new Error('Tidak ada dinding.');
    // 1. rapikan: pecah di perpotongan, buang stub (depthmapX: makeSegmentMap(…, 1.0))
    const SM = Geo.buildSegmentMap(walls, { tol: 0, stubPct: 1.0, dropIsolated: true });
    const segs = SM.segs, diag = Math.hypot(bb0.x1 - bb0.x0, bb0.y1 - bb0.y0), q = 1e-9 * diag;
    const keyOf = (x, y) => Math.round(x / q) + ',' + Math.round(y / q);
    const pts = new Map();
    const P = (x, y) => { const k = keyOf(x, y); let v = pts.get(k); if (!v) pts.set(k, v = { x, y, nb: new Set() }); return v; };
    for (let k = 0; k < segs.length; k += 4) {
      const a = P(segs[k], segs[k + 1]), b = P(segs[k + 2], segs[k + 3]);
      if (a !== b) { a.nb.add(b); b.nb.add(a); }
    }
    const V = [...pts.values()].sort((a, b) => a.x - b.x || a.y - b.y);
    V.forEach((v, i) => { v.i = i; });
    for (const v of V) v.nbi = [...v.nb].sort((a, b) => a.x - b.x || a.y - b.y).map(u => u.i);
    // poligon (komponen) dinding
    const poly = new Int32Array(V.length).fill(-1); let np = 0;
    for (let i = 0; i < V.length; i++) {
      if (poly[i] >= 0) continue;
      const st = [i]; poly[i] = np;
      while (st.length) { const u = st.pop(); for (const w of V[u].nbi) if (poly[w] < 0) { poly[w] = np; st.push(w); } }
      np++;
    }
    // ruas dinding (pasangan simpul) untuk uji potong
    const E = [];
    for (const v of V) for (const w of v.nbi) if (w > v.i) E.push(orient([v.x, v.y, V[w].x, V[w].y]));
    const reg = { x0: bb0.x0 - 0.3 * (bb0.x1 - bb0.x0), y0: bb0.y0 - 0.3 * (bb0.y1 - bb0.y0), x1: bb0.x1 + 0.3 * (bb0.x1 - bb0.x0), y1: bb0.y1 + 0.3 * (bb0.y1 - bb0.y0) };
    const query = makeIndex(E, reg);
    const shares = (e, l) => (e[0] === l[0] && e[1] === l[1]) || (e[0] === l[2] && e[1] === l[3]) || (e[2] === l[0] && e[3] === l[1]) || (e[2] === l[2] && e[3] === l[3]);
    /* intersect_exclude: garis terhalang bila memotong/menyentuh dinding yang tidak berbagi ujung dengannya */
    const blocked = (l) => {
      for (const k of query(l)) { const e = E[k]; if (boxHit(e, l, 0) && interLine(e, l, 0) && !shares(e, l)) return true; }
      return false;
    };
    /* cutLine: potong perpanjangan [sx,sy]→[ex,ey] di dinding pertama (memotong, atau menyentuh simpul yang dindingnya di dua sisi) */
    const cutExt = (sx, sy, ex, ey) => {
      const l = [sx, sy, ex, ey], L = Math.hypot(ex - sx, ey - sy), tol = L * 1e-9;
      let best = 1;
      for (const k of query(l)) {
        const e = E[k];
        if (!boxHit(e, l, tol * Math.hypot(e[2] - e[0], e[3] - e[1]))) continue;
        const c = interDistinguish(e, l, tol * Math.hypot(e[2] - e[0], e[3] - e[1]));
        if (c === 0) continue;
        // titik potong sebagai parameter t sepanjang l
        const dx = ex - sx, dy = ey - sy, fx = e[2] - e[0], fy = e[3] - e[1], dn = det(dx, dy, fx, fy);
        if (c === 2) { if (Math.abs(dn) > 0) { const t = det(e[0] - sx, e[1] - sy, fx, fy) / dn; if (t > 1e-12 && t < best) best = t; } continue; }
        // menyentuh: hanya di simpul dinding; dihitung terpotong bila dinding-dinding di simpul itu berada di dua sisi garis
        for (const [px, py] of [[e[0], e[1]], [e[2], e[3]]]) {
          if (px === sx && py === sy) continue;
          const t = ((px - sx) * dx + (py - sy) * dy) / (L * L);
          if (t <= 1e-12 || t >= best || Math.abs(det(dx, dy, px - sx, py - sy)) > tol * L) continue;
          const v = pts.get(keyOf(px, py)); if (!v) continue;
          let neg = false, pos = false;
          for (const w of v.nbi) { const s = det(dx, dy, V[w].x - px, V[w].y - py); if (s > tol * L) pos = true; else if (s < -tol * L) neg = true; }
          if (neg && pos) best = t;
        }
      }
      return [sx + (ex - sx) * best, sy + (ey - sy) * best];
    };
    /* Line::ray: perpanjang dari (sx,sy) searah (dx,dy) sampai tepi wilayah */
    const rayEnd = (sx, sy, dx, dy) => {
      let t = Infinity;
      if (dx > 0) t = Math.min(t, (reg.x1 - sx) / dx); else if (dx < 0) t = Math.min(t, (reg.x0 - sx) / dx);
      if (dy > 0) t = Math.min(t, (reg.y1 - sy) / dy); else if (dy < 0) t = Math.min(t, (reg.y0 - sy) / dy);
      return [sx + dx * t, sy + dy * t];
    };
    /* makeVertex: golongan sudut dilihat dari titik ruang terbuka (ox, oy) */
    const makeVertex = (i, ox, oy) => {
      const v = V[i], av = { i, ra: -1, x: v.x, y: v.y, init: false, convex: false, axial: false };
      const pl = v.nbi;
      if (pl.length < 2) return av;
      const am = new Map();
      for (let k = 0; k < pl.length; k++) { const a = angle(ox, oy, v.x, v.y, V[pl[k]].x, V[pl[k]].y); if (!am.has(a)) am.set(a, k); }
      const ks = [...am.keys()].sort((a, b) => a - b), kMin = am.get(ks[0]), kMax = am.get(ks[ks.length - 1]);
      av.ra = kMax;
      av.ax = v.x - V[pl[kMin]].x; av.ay = v.y - V[pl[kMin]].y; av.bx = V[pl[kMax]].x - v.x; av.by = V[pl[kMax]].y - v.y;
      const a = norm(av.ax, av.ay), b = norm(av.bx, av.by), oxv = v.x - ox, oyv = v.y - oy;
      const oa = det(oxv, oyv, a[0], a[1]), ob = det(oxv, oyv, b[0], b[1]), ab = det(a[0], a[1], b[0], b[1]);
      if (Math.abs(oa) < TOL_A || Math.abs(ob) < TOL_A || Math.abs(ab) < TOL_A) return av;
      if (Math.abs(a[0] * b[0] + a[1] * b[1]) > 0.999) return av;
      if (sgn(oa) === sgn(ob)) { if (sgn(oa) === 1) { if (sgn(ab) === 1) { av.convex = true; av.axial = true; } else { av.convex = false; av.axial = false; } } }
      else { av.convex = false; av.axial = true; }
      av.init = true;
      return av;
    };
    const vkey = (av) => av.i * 65536 + (av.ra + 1);
    // 2. simpul benih (depthmapX AxialPolygons::seedVertex): simpul dicatat per piksel pada kisi wilayah
    //    (initLines: jumlah baris dari rasio lebar/tinggi, kolom dari tinggi/lebar — urutan aslinya memang tertukar),
    //    lalu dari piksel titik benih dicari melingkar keluar; di piksel pertama yang punya simpul terlihat,
    //    simpul terlihat TERAKHIR yang dipakai. Urutan ini menentukan urutan garis, dan urutan garis
    //    menentukan garis mana yang dipertahankan fewest-line map bila ada seri.
    let seedV = -1;
    {
      const nl = Math.max(1, segs.length / 4), RW = reg.x1 - reg.x0, RH = reg.y1 - reg.y0;
      const rows = Math.max(1, Math.floor(Math.sqrt(nl * (RW / RH) * 2))), cols = Math.max(1, Math.floor(Math.sqrt(nl * (RH / RW) * 2)));
      const pix = (x, y) => [Math.trunc(((x - reg.x0) / RW) * (cols - 1e-9)), Math.trunc(((y - reg.y0) / RH) * (rows - 1e-9))];
      const clampP = (p) => [Math.min(cols - 1, Math.max(0, p[0])), Math.min(rows - 1, Math.max(0, p[1]))];
      const cellsV = new Map();
      V.forEach((v, i) => { const p = clampP(pix(v.x, v.y)), k = p[1] * cols + p[0]; let a = cellsV.get(k); if (!a) cellsV.set(k, a = []); a.push(i); });
      let [px, py] = clampP(pix(seed[0], seed[1]));
      let dir = 0, side = 1, run = 0, allb = 0;   // 0 = x+, 1 = y+, 2 = x−, 3 = y−
      for (;;) {
        for (const i of cellsV.get(py * cols + px) || []) if (!blocked(orient([seed[0], seed[1], V[i].x, V[i].y]))) seedV = i;
        if (seedV >= 0) break;
        if (dir === 0) px++; else if (dir === 1) py++; else if (dir === 2) px--; else py--;
        if (++run === side) { run = 0; if (dir === 1 || dir === 3) side++; dir = (dir + 1) % 4; }
        if (px < 0) { allb |= 1; px = 0; } if (py < 0) { allb |= 2; py = 0; }
        if (px >= cols) { allb |= 4; px = cols - 1; } if (py >= rows) { allb |= 8; py = rows - 1; }
        if (allb === 15) break;
      }
    }
    if (seedV < 0) throw new Error('Tidak ada sudut dinding yang terlihat dari titik benih.');
    const sv = makeVertex(seedV, seed[0], seed[1]);
    if (!sv.init) throw new Error('Sudut dinding terdekat dari titik benih tidak bisa dipakai. Klik titik benih lain.');
    // 3. pembangkitan garis
    const open = new Map(), handled = new Set(), lines = [], keyverts = [], polyConns = [], radials = [];
    open.set(vkey(sv), sv);
    const rkey = (r) => [r.vi, r.va, r.ang, r.segend ? 1 : 0];
    const cmpR = (a, b) => a.vi - b.vi || a.va - b.va || a.ang - b.ang || (a.segend ? 1 : 0) - (b.segend ? 1 : 0);
    const radial = (av, segend, o, k, nx, ny) => ({ vi: av.i, va: av.ra, ang: Math.fround(angle(o[0], o[1], k[0], k[1], nx, ny)), segend, openspace: o, keyvertex: k, nextvertex: [nx, ny] });
    let guard = 0;
    while (open.size) {
      if (++guard > (opt.maxVertices || 200000)) throw new Error('Terlalu banyak simpul.');
      let kmax = -Infinity; for (const k of open.keys()) if (k > kmax) kmax = k;
      const vx = open.get(kmax); open.delete(kmax); handled.add(kmax);
      for (let i = 0; i < V.length; i++) {
        if (i === vx.i) continue;
        const px = V[i].x - vx.x, py = V[i].y - vx.y;
        let possible = false, stub = false;
        if (vx.convex) { if (det(vx.ax, vx.ay, px, py) > 0 && det(vx.bx, vx.by, px, py) > 0) possible = true; }
        else {
          if (det(px, py, vx.ax, vx.ay) * det(px, py, vx.bx, vx.by) < 0) possible = true;
          else if (det(px, py, vx.ax, vx.ay) < TOL_A && det(px, py, vx.bx, vx.by) < TOL_A) stub = true;
        }
        if (!possible && !stub) continue;
        if (blocked(orient([V[i].x, V[i].y, vx.x, vx.y]))) continue;
        const nv = makeVertex(i, vx.x, vx.y);
        if (!nv.init || handled.has(vkey(nv))) continue;
        if (!open.has(vkey(nv))) open.set(vkey(nv), nv);
        // garis berarah: t_start = simpul i (Q), t_end = simpul vx (P)
        let ts = [V[i].x, V[i].y], te = [vx.x, vx.y];
        const short = [ts[0], ts[1], te[0], te[1]];
        let segend = false;
        if (!vx.convex && possible) {
          const r = rayEnd(te[0], te[1], te[0] - ts[0], te[1] - ts[1]);
          te = cutExt(te[0], te[1], r[0], r[1]);
          if (det(-px, -py, vx.bx, vx.by) < 0) segend = true;
        }
        if (poly[vx.i] !== poly[nv.i]) {
          const rs = radial(nv, segend, [vx.x, vx.y], [nv.x, nv.y], nv.x + nv.bx, nv.y + nv.by);
          polyConns.push({ line: short.slice(), key: rs }); radials.push(rs);
          if (!vx.convex && possible) { const rl = Object.assign({}, rs, { segend: !segend }); polyConns.push({ line: [V[i].x, V[i].y, te[0], te[1]], key: rl }); radials.push(rl); }
        }
        segend = false;
        if (!nv.convex && nv.axial) {
          const r = rayEnd(ts[0], ts[1], ts[0] - te[0], ts[1] - te[1]);
          ts = cutExt(ts[0], ts[1], r[0], r[1]);
          if (det(px, py, nv.bx, nv.by) < 0) segend = true;
        }
        if (poly[vx.i] !== poly[nv.i]) {
          const rs = radial(vx, segend, [nv.x, nv.y], [vx.x, vx.y], vx.x + vx.bx, vx.y + vx.by);
          polyConns.push({ line: short.slice(), key: rs }); radials.push(rs);
          if (!nv.convex && nv.axial) { const rl = Object.assign({}, rs, { segend: !segend }); polyConns.push({ line: [ts[0], ts[1], vx.x, vx.y], key: rl }); radials.push(rl); }
        }
        if (possible && nv.axial) {
          lines.push([ts[0], ts[1], te[0], te[1]]);
          const kv = new Set(); if (vx.convex) kv.add(vx.i); if (nv.convex) kv.add(nv.i);
          keyverts.push(kv);
        }
      }
    }
    // garis radial urut & unik
    radials.sort(cmpR);
    const RL = [];
    for (const r of radials) if (!RL.length || cmpR(RL[RL.length - 1], r) !== 0) RL.push(r);
    // garis kembar dibuang (orientasi depthmapX), simpul kunci digabung
    const maxdim = Math.max(reg.x1 - reg.x0, reg.y1 - reg.y0), tb = maxdim * TOL_B;
    let L = lines.map(orient);
    for (let j = 0; j < L.length; j++) {
      for (let k = L.length - 1; k > j; k--) {
        const a = L[j], b = L[k];
        if (Math.abs(a[0] - b[0]) <= tb && Math.abs(a[1] - b[1]) <= tb && Math.abs(a[2] - b[2]) <= tb && Math.abs(a[3] - b[3]) <= tb) {
          for (const x of keyverts[k]) keyverts[j].add(x);
          keyverts.splice(k, 1); L.splice(k, 1);
        }
      }
    }
    // potong ke wilayah (grow 0.99) seperti depthmapX
    const cr = { x0: reg.x0 + 0.01 * (reg.x1 - reg.x0), y0: reg.y0 + 0.01 * (reg.y1 - reg.y0), x1: reg.x1 - 0.01 * (reg.x1 - reg.x0), y1: reg.y1 - 0.01 * (reg.y1 - reg.y0) };
    L = L.map(l => Geo.clipSeg(l[0], l[1], l[2], l[3], [cr.x0, cr.y0, cr.x1, cr.y1]) || l);
    const flat = new Float64Array(L.length * 4); L.forEach((l, k) => flat.set(l, 4 * k));
    return { lines: flat, keyverts: keyverts.map(s => [...s].sort((a, b) => a - b)), polyConns, radials: RL, nVertex: V.length, vertices: V.map(v => [v.x, v.y]), seedVertex: seedV, region: reg, wallSegs: segs };
  };

  /* --------------------------------------------------------------- 2. FEWEST-LINE MAP */
  /* hubungan antargaris all-line map: dua garis berhubungan bila berpotongan/menyentuh (seperti makeConnections) */
  /* hubungan antargaris all-line map, seperti ShapeMap::getLineConnections depthmapX:
   * garis j masuk daftar garis i bila kotak pembatas bertemu dan intersect_line(j, i) dengan
   * toleransi = panjang(j) × 1e-12 × maxdim (maxdim = sisi terpanjang wilayah peta, yaitu kotak
   * dinding diperbesar 1,3). Toleransinya bergantung pada panjang garis yang diuji, jadi daftar
   * i dan j dihitung masing-masing (bisa tidak simetris pada sentuhan yang sangat tipis). */
  Geo.allLineConnections = function (lines, maxdim) {
    const n = lines.length >> 2, conn = Array.from({ length: n }, () => []);
    const bb = Geo.bboxOf([lines]);
    if (!(maxdim > 0)) maxdim = bb ? 1.6 * Math.max(bb.x1 - bb.x0, bb.y1 - bb.y0) : 1;
    const T = 1e-12 * maxdim;
    const LL = Array.from({ length: n }, (_, i) => orient([lines[4 * i], lines[4 * i + 1], lines[4 * i + 2], lines[4 * i + 3]]));
    const len = LL.map(l => Math.hypot(l[2] - l[0], l[3] - l[1]));
    const order = LL.map((_, i) => i).sort((a, b) => Math.min(LL[a][0], LL[a][2]) - Math.min(LL[b][0], LL[b][2]));
    const tmax = T * Math.max(0, ...len);
    for (let x = 0; x < n; x++) {
      const i = order[x], a = LL[i], ax1 = Math.max(a[0], a[2]);
      for (let y = x + 1; y < n; y++) {
        const j = order[y], b = LL[j];
        if (Math.min(b[0], b[2]) > ax1 + tmax) break;
        const tj = len[j] * T, ti = len[i] * T;
        if (boxHit(b, a, tj) && interLine(b, a, tj)) conn[i].push(j);   // daftar i: uji garis j, toleransi panjang(j)
        if (boxHit(a, b, ti) && interLine(a, b, ti)) conn[j].push(i);   // daftar j: uji garis i, toleransi panjang(i)
      }
    }
    for (const c of conn) c.sort((p, q) => p - q);
    return conn;
  };
  Geo.fewestLineMaps = function (A) {
    const lines = A.lines, n = lines.length >> 2, LL = Array.from({ length: n }, (_, i) => [lines[4 * i], lines[4 * i + 1], lines[4 * i + 2], lines[4 * i + 3]]);
    const len = LL.map(l => Math.hypot(l[2] - l[0], l[3] - l[1]));
    const reg = A.region, conn0 = Geo.allLineConnections(lines, reg ? Math.max(reg.x1 - reg.x0, reg.y1 - reg.y0) : 0);
    const RLs = A.radials, cmpR = (a, b) => a.vi - b.vi || a.va - b.va || a.ang - b.ang || (a.segend ? 1 : 0) - (b.segend ? 1 : 0);
    const ridx = (key) => { let lo = 0, hi = RLs.length - 1; while (lo <= hi) { const m = (lo + hi) >> 1, c = cmpR(RLs[m], key); if (c === 0) return m; if (c < 0) lo = m + 1; else hi = m - 1; } return -1; };
    // makeDivisions: garis aksial yang melintasi setiap sambungan poligon
    const rld = RLs.map(() => new Set()), axRad = Array.from({ length: n }, () => new Set());
    const tolF = Math.sqrt(1e-9);
    for (const pc of A.polyConns) {
      const ci = ridx(pc.key); if (ci < 0) continue;
      const pl = orient(pc.line);
      for (let s = 0; s < n; s++) {
        const l = orient(LL[s]), t = tolF * len[s];
        if (!boxHit(l, pl, t)) continue;
        const c = interDistinguish(l, pl, t);
        if (c === 2 || (c === 1 && radialCuts(RLs[ci], l))) { axRad[s].add(ci); rld[ci].add(s); }
      }
    }
    function radialCuts(R, l) {   // RadialLine::cuts — l = garis berorientasi depthmapX
      const ex = l[2], ey = l[3];
      if (Math.abs(det(ex - R.keyvertex[0], ey - R.keyvertex[1], l[2] - l[0], l[3] - l[1])) < TOL_A) {
        const x = norm(ex - R.keyvertex[0], ey - R.keyvertex[1]), y = norm(R.nextvertex[0] - R.keyvertex[0], R.nextvertex[1] - R.keyvertex[1]), z = norm(R.openspace[0] - R.keyvertex[0], R.openspace[1] - R.keyvertex[1]);
        if (sgn(det(x[0], x[1], y[0], y[1])) === sgn(det(x[0], x[1], z[0], z[1])) && Math.abs(det(x[0], x[1], z[0], z[1])) > TOL_A) return false;
      }
      return true;
    }
    // segmen radial: dua garis radial berurutan pada simpul yang sama dengan sudut berbeda
    const segs = [];   // { key: indeks radial akhir, b: indeks radial awal, idx: Set garis }
    const segAt = new Map();
    for (let r = 1; r < RLs.length; r++) {
      const A0 = RLs[r - 1], B0 = RLs[r];
      if (A0.vi === B0.vi && A0.va === B0.va && A0.ang !== B0.ang) { segAt.set(r, segs.length); segs.push({ key: r, b: r - 1, idx: new Set() }); }
    }
    const axSeg = Array.from({ length: n }, () => new Set());
    for (let s = 0; s < n; s++) {
      const cuts = [...axRad[s]].sort((a, b) => a - b);
      for (let j = 1; j < cuts.length; j++) {
        const e = RLs[cuts[j]], st = RLs[cuts[j - 1]];
        if (e.vi === st.vi && e.va === st.va) {
          const si = segAt.get(cuts[j]);
          if (si !== undefined && segs[si].b === cuts[j - 1]) { segs[si].idx.add(s); axSeg[s].add(si); }
        }
      }
    }
    // hubungan simpul kunci dua langkah
    const kvCount = new Int32Array(A.nVertex), kvConn = conn0.map((cs) => {
      const set = new Set(); for (const z of cs) for (const k of A.keyverts[z]) set.add(k);
      const arr = [...set].sort((a, b) => a - b); for (const k of arr) kvCount[k]++; return arr;
    });
    // AxialMinimiser
    const conn = conn0.map(c => c.slice()), removed = new Uint8Array(n), vital = new Uint8Array(n), affected = new Uint8Array(n).fill(1);
    const rsCount = new Int32Array(segs.length); for (let s = 0; s < n; s++) for (const c of axSeg[s]) rsCount[c]++;
    const ptOnBoth = (a, b) => {   // titik potong garis a dan b (garis tak hingga)
      const dx = a[2] - a[0], dy = a[3] - a[1], fx = b[2] - b[0], fy = b[3] - b[1], dn = det(dx, dy, fx, fy);
      if (Math.abs(dn) < 1e-300) return [(a[0] + a[2]) / 2, (a[1] + a[3]) / 2];
      const t = det(b[0] - a[0], b[1] - a[1], fx, fy) / dn; return [a[0] + dx * t, a[1] + dy * t];
    };
    const insegment = (p, key, p2, p3, tol) => {
      const va = [p2[0] - key[0], p2[1] - key[1]], vb = [p3[0] - key[0], p3[1] - key[1]], vp = [p[0] - key[0], p[1] - key[1]];
      const ap = det(va[0], va[1], vp[0], vp[1]), bp = det(vb[0], vb[1], vp[0], vp[1]);
      return (va[0] * vp[0] + va[1] * vp[1] > 0 && vb[0] * vp[0] + vb[1] * vp[1] > 0) && (sgn(ap) !== sgn(bp) || Math.abs(ap) < tol || Math.abs(bp) < tol);
    };
    const checkVital = (ci) => {
      let nonvital = 0, vitalsegs = 0;
      for (const cut of axSeg[ci]) {
        if (rsCount[cut] > 1) continue;
        vitalsegs++;
        const sg = segs[cut], ra = RLs[sg.key], rb = RLs[sg.b];
        let ok = false;
        for (const da of rld[sg.key]) {
          if (da === ci || removed[da]) continue;
          for (const db of rld[sg.b]) {
            if (db === ci || removed[db]) continue;
            if (conn[da].includes(db)) { const p = ptOnBoth(LL[da], LL[db]); if (insegment(p, ra.keyvertex, ra.openspace, rb.openspace, TOL_A)) ok = true; }
          }
        }
        if (ok) nonvital++;
      }
      return nonvital !== vitalsegs;
    };
    const kvVital = (j) => kvConn[j].some(k => kvCount[k] <= 1);
    const remove = (j) => {
      removed[j] = 1;
      for (const c of conn[j]) if (!removed[c]) { const a = conn[c], p = a.indexOf(j); if (p >= 0) a.splice(p, 1); affected[c] = 1; }
      for (const c of axSeg[j]) rsCount[c]--;
      for (const k of kvConn[j]) kvCount[k]--;
    };
    // urut: jumlah hubungan, lalu panjang (seri: nomor garis)
    const order = Array.from({ length: n }, (_, i) => i).sort((a, b) => conn0[a].length - conn0[b].length || Math.fround(len[a]) - Math.fround(len[b]) || a - b);
    let flag = true;
    while (flag) {
      flag = false;
      for (const ii of order) {
        if (removed[ii] || !affected[ii] || vital[ii]) continue;
        if (kvVital(ii)) { vital[ii] = 1; continue; }
        const ca = conn[ii]; affected[ii] = 0;
        let subset = false;
        for (const b of ca) {
          if (b === ii || removed[b]) continue;
          const cb = conn[b];
          if (ca.length <= cb.length) {
            const others = ca.filter(x => x !== b), sb = new Set(cb); sb.delete(ii);
            if (others.every(x => sb.has(x))) { subset = true; break; }
          }
        }
        if (!subset) continue;
        let presumed = false;
        for (const c of axSeg[ii]) if (rsCount[c] <= 1) { presumed = true; break; }
        if (presumed) presumed = checkVital(ii);
        if (presumed) vital[ii] = 1;
        if (!vital[ii]) { remove(ii); flag = true; }
      }
    }
    const subsets = []; for (let i = 0; i < n; i++) if (!removed[i]) subsets.push(i);
    // fewest longest
    const live = Array.from({ length: n }, (_, i) => i).filter(i => !removed[i] && !vital[i])
      .sort((a, b) => conn[a].length - conn[b].length || Math.fround(len[a]) - Math.fround(len[b]) || a - b);
    for (const j of live) {
      if (kvVital(j)) continue;
      let presumed = false;
      for (const c of axSeg[j]) if (rsCount[c] <= 1) { presumed = true; break; }
      if (presumed) presumed = checkVital(j);
      if (!presumed) for (const c of conn[j]) if (!removed[c] && conn[c].length <= 2) { presumed = true; break; }   // depthmapX fewestLongest: connections.size() <= 2
      if (!presumed) remove(j);
    }
    const minimal = []; for (let i = 0; i < n; i++) if (!removed[i]) minimal.push(i);
    const pick = (ids) => { const f = new Float64Array(ids.length * 4); ids.forEach((i, k) => f.set(LL[i], 4 * k)); return f; };
    return { subsets: pick(subsets), minimal: pick(minimal), idsS: subsets, idsM: minimal, conn: conn0, axSeg: axSeg.map(s => [...s]), segCount: segs.length, kvConn };
  };
  if (typeof module !== 'undefined' && module.exports && typeof window === 'undefined') module.exports = Geo;
})(typeof Geo !== 'undefined' ? Geo : require('./geom.js'));
