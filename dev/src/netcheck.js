/* =====================================================================
 * netcheck.js — PEMERIKSAAN & PERAPIAN JARINGAN GARIS (sejak 1.11.0)
 * ---------------------------------------------------------------------
 * Garis axial / as jalan yang salah gambar membuat hasil analisis salah, walau rumusnya benar.
 * depthmapX tidak memeriksa hal ini; kebenaran gambar sepenuhnya bergantung pada keterampilan
 * pengguna. Modul ini memeriksa topologi jaringan SEBELUM analisis dan (bila diminta) merapikannya.
 *
 * Dua model sambungan, sama dengan yang dipakai mesin analisis aplikasi:
 *   'axial' — dua garis tersambung bila bersentuhan/berpotongan di mana saja (jarak <= toleransi).
 *             Dipakai analisis axial (Geo.axialGraph) dan peta segmen dari garis axial.
 *             Rujukan: Hillier & Hanson (1984) The Social Logic of Space, bab 3; depthmapX
 *             (Turner 2004, "Depthmap 4: a researcher's handbook") — garis axial yang berpotongan
 *             saling terhubung.
 *   'node'  — dua garis tersambung hanya bila UJUNG-nya berimpit (jarak per sumbu <= jt).
 *             Dipakai peta segmen "As jalan" (Geo.segmentGraph) — model road centre line
 *             (Turner 2007, "From axial to road-centre lines", Environment and Planning B 34:539–555),
 *             juga model data OpenStreetMap: jalan yang bersilangan tanpa titik (node) bersama
 *             tidak tersambung (wiki.openstreetmap.org/wiki/Key:layer, validator JOSM "Crossing ways").
 *
 * Jenis temuan (issues):
 *   gap     — ujung garis bebas (tidak menyentuh garis lain) berjarak <= snap dari garis lain yang
 *             secara jaringan jauh: hampir pasti garis yang "kurang panjang" (undershoot) atau, pada
 *             model node, ujung yang menempel di tengah garis lain tanpa titik sambung.
 *             Sama dengan pemeriksaan "Way end node near other way" pada validator JOSM.
 *   cross   — (model node) dua garis selevel bersilangan tanpa titik sambung bersama.
 *   bridge  — (model axial) jembatan/terowongan (level berbeda) bersilangan dengan jalan lain dan
 *             karena itu dianggap tersambung; seharusnya di-unlink.
 *   dup     — garis ganda: garis yang seluruhnya menumpuk di atas garis lain yang segaris.
 *   overlap — dua garis segaris yang sebagian menumpuk.
 *   tiny    — garis dengan panjang ≈ 0.
 * Ringkasan: komponen (kelompok garis yang saling tersambung), ujung buntu (termasuk yang terpotong
 * batas area), dan rasio "titik semu" (potongan jalan berkelok, menandakan data as jalan, bukan axial).
 *
 * Perapian (Geo.netRepair) TIDAK mengarang jalan baru kecuali opsi "sambungkan kelompok" dipilih,
 * dan hanya untuk celah <= snap. Setiap perubahan dicatat (jenis, lokasi, jarak) untuk laporan.
 * Modul murni (tanpa DOM) supaya bisa diuji di Node: dev/test/netcheck.test.js.
 * ===================================================================== */
(function (Geo) {
  'use strict';
  const ptSegDist = Geo.ptSegDist;

  /* ---------- indeks grid ruas (untuk mencari garis di sekitar titik) ---------- */
  function SegIndex(segs, cell, alive) {
    this.segs = segs; this.cell = cell; this.m = new Map(); this.big = [];
    this.stamp = new Int32Array(segs.length >> 2); this.cur = 0;
    const N = segs.length >> 2;
    for (let i = 0; i < N; i++) if (!alive || alive[i]) this.add(i);
  }
  SegIndex.prototype.key = function (gx, gy) { return (gx + 1048576) * 2097152 + (gy + 1048576); };
  SegIndex.prototype.add = function (i) {
    const s = this.segs, c = this.cell;
    const gx0 = Math.floor(Math.min(s[4 * i], s[4 * i + 2]) / c), gx1 = Math.floor(Math.max(s[4 * i], s[4 * i + 2]) / c);
    const gy0 = Math.floor(Math.min(s[4 * i + 1], s[4 * i + 3]) / c), gy1 = Math.floor(Math.max(s[4 * i + 1], s[4 * i + 3]) / c);
    if ((gx1 - gx0 + 1) * (gy1 - gy0 + 1) > 4096) { this.big.push(i); return; }
    for (let gx = gx0; gx <= gx1; gx++) for (let gy = gy0; gy <= gy1; gy++) {
      const k = this.key(gx, gy); let a = this.m.get(k); if (!a) this.m.set(k, a = []); a.push(i);
    }
  };
  SegIndex.prototype.query = function (x0, y0, x1, y1, cb) {
    const c = this.cell, st = this.stamp, cur = ++this.cur;
    const gx0 = Math.floor(x0 / c), gx1 = Math.floor(x1 / c), gy0 = Math.floor(y0 / c), gy1 = Math.floor(y1 / c);
    if ((gx1 - gx0 + 1) * (gy1 - gy0 + 1) > 4 * this.m.size + 64) {   // kotak sangat besar: periksa semua
      for (const a of this.m.values()) for (const i of a) if (st[i] !== cur) { st[i] = cur; cb(i); }
    } else {
      for (let gx = gx0; gx <= gx1; gx++) for (let gy = gy0; gy <= gy1; gy++) {
        const a = this.m.get(this.key(gx, gy)); if (!a) continue;
        for (const i of a) if (st[i] !== cur) { st[i] = cur; cb(i); }
      }
    }
    for (const i of this.big) if (st[i] !== cur) { st[i] = cur; cb(i); }
  };

  /* perpotongan tegas dua ruas tidak sejajar: [t, u, x, y] (t, u dalam [0,1]) atau null */
  function properX(s, i, j) {
    const ax = s[4 * i], ay = s[4 * i + 1], rx = s[4 * i + 2] - ax, ry = s[4 * i + 3] - ay;
    const cx = s[4 * j], cy = s[4 * j + 1], sx = s[4 * j + 2] - cx, sy = s[4 * j + 3] - cy;
    const den = rx * sy - ry * sx, La = Math.hypot(rx, ry), Lb = Math.hypot(sx, sy);
    if (!(Math.abs(den) > 1e-9 * La * Lb)) return null;
    const qx = cx - ax, qy = cy - ay;
    const t = (qx * sy - qy * sx) / den, u = (qx * ry - qy * rx) / den, e = 1e-12;
    if (t < -e || t > 1 + e || u < -e || u > 1 + e) return null;
    const tt = Math.max(0, Math.min(1, t));
    return [tt, Math.max(0, Math.min(1, u)), ax + rx * tt, ay + ry * tt];
  }
  /* sinar dari (px,py) arah (ux,uy) sejauh maks: jarak ke ruas j, atau -1 */
  function rayHit(s, j, px, py, ux, uy, maxD) {
    const cx = s[4 * j], cy = s[4 * j + 1], sx = s[4 * j + 2] - cx, sy = s[4 * j + 3] - cy;
    const den = ux * sy - uy * sx;
    if (Math.abs(den) < 1e-12 * Math.hypot(sx, sy)) return -1;
    const qx = cx - px, qy = cy - py;
    const d = (qx * sy - qy * sx) / den, u = (qx * uy - qy * ux) / den;
    if (d < 0 || d > maxD || u < -1e-12 || u > 1 + 1e-12) return -1;
    return d;
  }
  /* hubungan segaris dua ruas: null, atau {kind:'dup'|'overlap', short, long, t0, t1} (t = parameter pada ruas panjang) */
  function collinearRel(s, i, j, len, jt) {
    const [lo, sh] = len[i] >= len[j] ? [i, j] : [j, i];
    if (len[sh] <= jt) return null;
    const ax = s[4 * lo], ay = s[4 * lo + 1], dx = s[4 * lo + 2] - ax, dy = s[4 * lo + 3] - ay, L = len[lo];
    const ux = dx / L, uy = dy / L;
    const vx = (s[4 * sh + 2] - s[4 * sh]) / len[sh], vy = (s[4 * sh + 3] - s[4 * sh + 1]) / len[sh];
    if (Math.abs(ux * vy - uy * vx) > 0.01) return null;                     // > ±0,57° → tidak segaris
    const lim = Math.max(jt, 1e-9 * L);
    const off = (x, y) => Math.abs((x - ax) * uy - (y - ay) * ux);
    if (off(s[4 * sh], s[4 * sh + 1]) > lim || off(s[4 * sh + 2], s[4 * sh + 3]) > lim) return null;
    let t0 = ((s[4 * sh] - ax) * ux + (s[4 * sh + 1] - ay) * uy) / L, t1 = ((s[4 * sh + 2] - ax) * ux + (s[4 * sh + 3] - ay) * uy) / L;
    if (t0 > t1) { const q = t0; t0 = t1; t1 = q; }
    const ov = (Math.min(1, t1) - Math.max(0, t0)) * L;
    if (ov <= lim) return null;                                              // hanya bersentuhan di ujung
    const e = lim / L;
    return { kind: t0 >= -e && t1 <= 1 + e ? 'dup' : 'overlap', short: sh, long: lo, t0, t1 };
  }

  /* =====================================================================
   * Geo.netCheck(lines, opt)
   *   lines: Float64Array [x1,y1,x2,y2, …] (urutan sama dengan segsByRole('axial'))
   *   opt.model 'axial' | 'node'; opt.tol toleransi sambungan analisis; opt.snap jarak cari celah;
   *   opt.level Int8Array (0 jalan biasa, +1 jembatan, −1 terowongan); opt.unlinks Set(pairKey);
   *   opt.links [[i,j]]; opt.box [x0,y0,x1,y1] batas area impor (OSM) untuk menandai ujung terpotong.
   * ===================================================================== */
  Geo.netCheck = function (lines, opt) {
    opt = opt || {};
    const s = lines, N = s.length >> 2, model = opt.model === 'node' ? 'node' : 'axial';
    const tol = Math.max(0, +opt.tol || 0), snap = Math.max(0, +opt.snap || 0);
    const lev = opt.level || new Int8Array(N), un = opt.unlinks || null;
    const len = new Float64Array(N);
    let total = 0;
    for (let i = 0; i < N; i++) { len[i] = Math.hypot(s[4 * i + 2] - s[4 * i], s[4 * i + 3] - s[4 * i + 1]); total += len[i]; }
    const bb = Geo.bboxOf([s]);
    const diag = bb ? Math.hypot(bb.x1 - bb.x0, bb.y1 - bb.y0) : 0;
    // jt sama dengan Geo.buildSegmentMap: ujung-ujung yang berjarak <= jt dianggap satu simpul
    const jt = Math.max(tol, 1e-7 * (diag || 1));
    const tiny = new Uint8Array(N);
    for (let i = 0; i < N; i++) if (len[i] <= jt) tiny[i] = 1;
    const R = { model, N, tol, snap, jt, total, diag, issues: [], counts: {}, comps: [], dead: { total: 0, edge: 0 } };
    if (!N) { R.status = 'empty'; R.reasons = [{ code: 'empty' }]; return R; }
    const meanLen = total / N;
    const cell = Math.max(snap, meanLen, diag / 2000, jt * 8, 1e-9);
    const I = new SegIndex(s, cell);
    const endX = (i, e) => s[4 * i + 2 * e], endY = (i, e) => s[4 * i + 2 * e + 1];

    /* ---- 1. graf sambungan sesuai model ---- */
    const nb = Array.from({ length: N }, () => []);
    const addE = (i, j) => { if (i === j || (un && un.has(Geo.pairKey(i, j)))) return; nb[i].push(j); nb[j].push(i); };
    const touchPairs = [];
    const { nodes, endNode } = Geo.endpointNodes(s, jt);
    if (model === 'axial') {
      Geo.meetingPairs(s, tol, (i, j, ti, tj) => { touchPairs.push([i, j, ti, tj]); addE(i, j); });
    } else {
      for (const nd of nodes) {
        const E = nd.ends;
        // garis ≈ 0 tidak ikut menyambung: Geo.buildSegmentMap juga membuangnya (len <= jt)
        for (let p = 0; p < E.length; p++) for (let q = p + 1; q < E.length; q++) if ((E[p] >> 1) !== (E[q] >> 1) && !tiny[E[p] >> 1] && !tiny[E[q] >> 1]) addE(E[p] >> 1, E[q] >> 1);
      }
    }
    for (const [i, j] of opt.links || []) if (i !== j && i < N && j < N) { nb[i].push(j); nb[j].push(i); }
    for (let i = 0; i < N; i++) if (nb[i].length > 1) nb[i] = Array.from(new Set(nb[i]));

    /* ---- 2. ujung bebas (tidak menyentuh garis lain) ---- */
    const free = new Uint8Array(2 * N);
    for (let i = 0; i < N; i++) {
      if (tiny[i]) continue;
      for (let e = 0; e < 2; e++) {
        if (model === 'node') { free[2 * i + e] = nodes[endNode[2 * i + e]].ends.every(f => (f >> 1) === i || tiny[f >> 1]) ? 1 : 0; continue; }
        const px = endX(i, e), py = endY(i, e);
        let touch = false;
        const r = Math.max(tol, 1e-9 * Math.max(len[i], 1)) * 2 + 1e-12;
        I.query(px - r, py - r, px + r, py + r, (j) => {
          if (touch || j === i || tiny[j]) return;
          const lim = Math.max(tol, 1e-9 * Math.max(len[i], len[j], 1));
          if (ptSegDist(px, py, s[4 * j], s[4 * j + 1], s[4 * j + 2], s[4 * j + 3])[0] <= lim) touch = true;
        });
        free[2 * i + e] = touch ? 0 : 1;
      }
    }
    { let c = 0; for (let k = 0; k < 2 * N; k++) c += free[k]; R.freeEnds = c; }
    // links manual menyambung garis tanpa bersentuhan: ujungnya tidak dianggap masalah
    const linked = new Uint8Array(N); for (const [i, j] of opt.links || []) { if (i < N) linked[i] = 1; if (j < N) linked[j] = 1; }

    /* ---- 3. komponen (kelompok garis yang saling tersambung) ---- */
    const comp = new Int32Array(N).fill(-1); const comps = [];
    for (let s0 = 0; s0 < N; s0++) {
      if (comp[s0] >= 0) continue;
      const id = comps.length, q = [s0]; comp[s0] = id;
      let n = 0, L = 0, x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
      while (q.length) {
        const u = q.pop(); n++; L += len[u];
        for (let e = 0; e < 2; e++) { const x = endX(u, e), y = endY(u, e); if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
        for (const v of nb[u]) if (comp[v] < 0) { comp[v] = id; q.push(v); }
      }
      comps.push({ id, n, len: L, bbox: [x0, y0, x1, y1] });
    }
    let main = 0; for (const c of comps) if (c.len > comps[main].len || (c.len === comps[main].len && c.n > comps[main].n)) main = c.id;
    comps[main].main = true;

    const issues = R.issues;
    const mk = (o) => { o.key = o.type + ':' + (+o.x).toFixed(3) + ',' + (+o.y).toFixed(3) + (o.tx !== undefined ? '>' + (+o.tx).toFixed(3) + ',' + (+o.ty).toFixed(3) : ''); issues.push(o); return o; };

    /* ---- 4. garis ≈ 0 ---- */
    for (let i = 0; i < N; i++) if (tiny[i]) mk({ type: 'tiny', lines: [i], x: (s[4 * i] + s[4 * i + 2]) / 2, y: (s[4 * i + 1] + s[4 * i + 3]) / 2, d: len[i] });

    /* ---- 5. garis ganda / tumpang tindih ---- */
    const dupShort = new Uint8Array(N);
    for (let i = 0; i < N; i++) {
      if (tiny[i]) continue;
      const r = jt * 2;
      I.query(Math.min(s[4 * i], s[4 * i + 2]) - r, Math.min(s[4 * i + 1], s[4 * i + 3]) - r, Math.max(s[4 * i], s[4 * i + 2]) + r, Math.max(s[4 * i + 1], s[4 * i + 3]) + r, (j) => {
        if (j <= i || tiny[j]) return;
        const c = collinearRel(s, i, j, len, jt);
        if (!c) return;
        if (c.kind === 'dup') dupShort[c.short] = 1;
        const k = c.short;
        mk({ type: c.kind, lines: [c.short, c.long], x: (s[4 * k] + s[4 * k + 2]) / 2, y: (s[4 * k + 1] + s[4 * k + 3]) / 2, d: len[k], t0: c.t0, t1: c.t1 });
      });
    }

    /* ---- 6. celah: ujung bebas dekat garis lain ---- */
    const reachLim = Math.max(3 * snap, 4 * jt);
    const gapPairs = new Set();
    const nearby = (i) => {   // garis yang dekat secara JARINGAN dari i (bukan celah, hanya tikungan/rantai pendek)
      const seen = new Map([[i, 0]]), q = [[i, 0]];
      for (let h = 0; h < q.length && h < 4000; h++) {
        const [u, du] = q[h];
        for (const v of nb[u]) {
          const dv = u === i ? 0 : du + len[u];
          if (dv > reachLim) continue;
          if (!seen.has(v) || seen.get(v) > dv) { seen.set(v, dv); q.push([v, dv]); }
        }
      }
      return seen;
    };
    if (snap > 0) {
      for (let i = 0; i < N; i++) {
        if (tiny[i] || dupShort[i] || linked[i]) continue;
        for (let e = 0; e < 2; e++) {
          if (!free[2 * i + e]) continue;
          const px = endX(i, e), py = endY(i, e), qx = endX(i, 1 - e), qy = endY(i, 1 - e);
          const near = nearby(i);
          const cand = [];
          I.query(px - snap, py - snap, px + snap, py + snap, (j) => {
            if (j === i || tiny[j] || dupShort[j] || near.has(j)) return;
            const r = ptSegDist(px, py, s[4 * j], s[4 * j + 1], s[4 * j + 2], s[4 * j + 3]);
            if (r[0] <= snap) cand.push([j, r[0], r[1]]);
          });
          if (!cand.length) continue;
          let best = null;
          // (a) model node: garis i sendiri memotong garis j dekat ujungnya (kebablasan) → potong di perpotongan
          if (model === 'node') for (const [j] of cand) {
            if (lev[i] !== lev[j]) continue;
            const X = properX(s, i, j); if (!X) continue;
            const d = Math.hypot(X[2] - px, X[3] - py);
            if (d <= snap && (!best || d < best.d)) best = { j, d, tx: X[2], ty: X[3], how: 'trim' };
          }
          // (b) perpanjang searah garis sampai mengenai garis lain (undershoot)
          if (!best) {
            const L = len[i], ux = (px - qx) / L, uy = (py - qy) / L;
            for (const [j] of cand) {
              const d = rayHit(s, j, px, py, ux, uy, snap);
              if (d >= 0 && (!best || d < best.d)) best = { j, d, tx: px + ux * d, ty: py + uy * d, how: 'extend' };
            }
          }
          // (c) titik terdekat pada garis lain
          if (!best) for (const [j, d, t] of cand) {
            if (!best || d < best.d) best = { j, d, tx: s[4 * j] + (s[4 * j + 2] - s[4 * j]) * t, ty: s[4 * j + 1] + (s[4 * j + 3] - s[4 * j + 1]) * t, how: 'snap' };
          }
          // ujung garis lain yang sangat dekat titik sasaran: pakai ujung itu (tidak membuat potongan mini)
          let bn = null, bnd = 0.25 * snap;
          for (const [j] of cand) for (let f = 0; f < 2; f++) {
            const x = endX(j, f), y = endY(j, f), dT = Math.hypot(x - best.tx, y - best.ty);
            if (dT <= bnd && Math.hypot(x - px, y - py) <= snap) { bnd = dT; bn = [j, x, y]; }
          }
          if (bn && best.how !== 'trim') { best.j = bn[0]; best.tx = bn[1]; best.ty = bn[2]; best.d = Math.hypot(bn[1] - px, bn[2] - py); best.node = true; }
          if (best.d <= jt && model === 'node') best.how = 'onLine';
          gapPairs.add(Geo.pairKey(i, best.j));
          mk({ type: 'gap', lines: [i, best.j], end: e, x: px, y: py, tx: best.tx, ty: best.ty, d: best.d, how: best.how, node: !!best.node, comp: comp[i] !== comp[best.j] });
        }
      }
      // dua ujung bebas yang saling berhadapan: cukup satu temuan
      const byPt = new Map();
      for (const o of issues) if (o.type === 'gap') byPt.set(o.x.toFixed(6) + ',' + o.y.toFixed(6), o);
      for (const o of issues) {
        if (o.type !== 'gap' || o.drop) continue;
        const m = byPt.get(o.tx.toFixed(6) + ',' + o.ty.toFixed(6));
        if (m && m !== o && !m.drop && Math.hypot(m.tx - o.x, m.ty - o.y) <= jt) m.drop = true;
      }
      for (let k = issues.length - 1; k >= 0; k--) if (issues[k].drop) issues.splice(k, 1);
    }
    // ujung buntu yang bukan celah: hitung (dan yang berada di batas area = terpotong batas)
    const gapEnds = new Set(issues.filter(o => o.type === 'gap').map(o => 2 * o.lines[0] + o.end));
    const box = opt.box, eb = Math.max(snap, 1e-6 * (diag || 1));
    for (let i = 0; i < N; i++) for (let e = 0; e < 2; e++) {
      if (!free[2 * i + e] || tiny[i] || gapEnds.has(2 * i + e)) continue;
      R.dead.total++;
      if (box) { const x = endX(i, e), y = endY(i, e); if (x - box[0] <= eb || box[2] - x <= eb || y - box[1] <= eb || box[3] - y <= eb) R.dead.edge++; }
    }

    /* ---- 7. model node: persilangan tanpa titik sambung ---- */
    if (model === 'node') {
      for (let i = 0; i < N; i++) {
        if (tiny[i]) continue;
        I.query(Math.min(s[4 * i], s[4 * i + 2]), Math.min(s[4 * i + 1], s[4 * i + 3]), Math.max(s[4 * i], s[4 * i + 2]), Math.max(s[4 * i + 1], s[4 * i + 3]), (j) => {
          if (j <= i || tiny[j] || lev[i] !== lev[j] || dupShort[i] || dupShort[j]) return;
          const X = properX(s, i, j); if (!X) return;
          const atI = Math.min(X[0], 1 - X[0]) * len[i] <= jt, atJ = Math.min(X[1], 1 - X[1]) * len[j] <= jt;
          if (atI && atJ) return;                               // bertemu di ujung keduanya = simpul bersama
          if (gapPairs.has(Geo.pairKey(i, j))) return;          // sudah ditangani sebagai celah
          // ujung bebas yang tepat di atas garis lain sudah dilaporkan sebagai celah 'onLine'
          if (atI && free[2 * i + (X[0] < 0.5 ? 0 : 1)]) return;
          if (atJ && free[2 * j + (X[1] < 0.5 ? 0 : 1)]) return;
          mk({ type: 'cross', lines: [i, j], x: X[2], y: X[3], ti: X[0], tj: X[1] });
        });
      }
    }

    /* ---- 8. model axial: jembatan/terowongan yang dianggap tersambung ---- */
    if (model === 'axial') {
      for (const [i, j, ti, tj] of touchPairs) {
        if (lev[i] === lev[j] || (un && un.has(Geo.pairKey(i, j)))) continue;
        const atI = Math.min(ti, 1 - ti) * len[i] <= jt, atJ = Math.min(tj, 1 - tj) * len[j] <= jt;
        if (atI && atJ) continue;                                // ujung jembatan menyambung ke jalan pendekat
        mk({ type: 'bridge', lines: [i, j], x: s[4 * i] + (s[4 * i + 2] - s[4 * i]) * ti, y: s[4 * i + 1] + (s[4 * i + 3] - s[4 * i + 1]) * ti });
      }
    }

    /* ---- 9. jarak setiap kelompok kecil ke kelompok utama ---- */
    if (comps.length > 1) {
      const inMain = (j) => comp[j] === main;
      const members = comps.map(() => []);
      for (let i = 0; i < N; i++) members[comp[i]].push(i);
      const lim = Math.max(snap * 20, diag * 0.05);
      for (const c of comps) {
        if (c.main || c.n > 20000) continue;
        let best = null;
        const tryPt = (px, py, a, isMain) => {   // titik ujung garis a → garis terdekat pada pihak lain
          const r = best ? best.d : lim;
          I.query(px - r, py - r, px + r, py + r, (j) => {
            if (tiny[j] || (isMain ? comp[j] !== c.id : !inMain(j))) return;
            const q = ptSegDist(px, py, s[4 * j], s[4 * j + 1], s[4 * j + 2], s[4 * j + 3]);
            if (q[0] <= (best ? best.d : lim)) best = { d: q[0], x: px, y: py, tx: s[4 * j] + (s[4 * j + 2] - s[4 * j]) * q[1], ty: s[4 * j + 1] + (s[4 * j + 3] - s[4 * j + 1]) * q[1], a: isMain ? j : a, b: isMain ? a : j, fromMain: isMain };
          });
        };
        for (const a of members[c.id]) for (let e = 0; e < 2; e++) tryPt(endX(a, e), endY(a, e), a, false);
        // arah sebaliknya: ujung garis utama ke garis kelompok ini (cari hanya di sekitar kotak kelompok)
        const bx = c.bbox, r = best ? best.d : lim;
        I.query(bx[0] - r, bx[1] - r, bx[2] + r, bx[3] + r, (j) => {
          if (!inMain(j) || tiny[j]) return;
          for (let e = 0; e < 2; e++) tryPt(endX(j, e), endY(j, e), j, true);
        });
        c.gap = best;   // null = lebih jauh dari lim
      }
    }
    comps.sort((a, b) => b.len - a.len || b.n - a.n);
    const remap = new Int32Array(comps.length); comps.forEach((c, k) => { remap[c.id] = k; c.id = k; });
    for (let i = 0; i < N; i++) comp[i] = remap[comp[i]];
    R.comps = comps; R.comp = comp; R.main = 0;
    for (const o of issues) if (o.type === 'gap') o.comp = comp[o.lines[0]] !== comp[o.lines[1]];

    /* ---- 10. rasio titik semu (model axial pada data as jalan) ---- */
    let pseudo = 0;
    for (const nd of nodes) if (nd.ends.length === 2 && (nd.ends[0] >> 1) !== (nd.ends[1] >> 1)) pseudo++;
    R.pseudo = pseudo; R.pseudoRatio = pseudo / N;

    /* ---- 11. status kesiapan ---- */
    for (const o of issues) R.counts[o.type] = (R.counts[o.type] || 0) + 1;
    const fixable = issues.length;
    const otherLen = total - comps[0].len, frag = total > 0 ? otherLen / total : 0;
    R.fragShare = frag;
    const reasons = [];
    if (fixable) reasons.push({ code: 'issues', n: fixable, level: 'bad' });
    if (comps.length > 1) reasons.push({ code: 'comps', n: comps.length, share: frag, level: frag >= 0.05 ? 'bad' : 'note' });
    if (model === 'axial' && R.pseudoRatio > 0.2) reasons.push({ code: 'centre', n: pseudo, share: R.pseudoRatio, level: 'note' });
    if (R.dead.edge) reasons.push({ code: 'edge', n: R.dead.edge, level: 'info' });
    R.reasons = reasons;
    R.status = reasons.some(r => r.level === 'bad') ? 'bad' : reasons.some(r => r.level === 'note') ? 'note' : 'ok';
    return R;
  };

  /* =====================================================================
   * Geo.netRepair(lines, opt, ch)
   *   opt sama dengan netCheck; ch = pilihan perbaikan:
   *     { tiny, dup, overlap, gap, cross, bridge: boolean, comps: 'keep'|'connect'|'remove',
   *       merge: simpangan maks. (−1 = tidak digabung), mergeEps: larik simpangan per garis asal (opsional, nilai < 0 = pakai merge), skip: Set kunci temuan yang tidak diperbaiki }
   *   Hasil: { segs, src (indeks garis asal; −1 = garis sambungan baru), level, unlinks [[i,j]],
   *            links [[i,j]], changes [{type, x, y, tx, ty, d}], before, after }
   *   Urutan tahap: 1 bersihkan (≈0, ganda, tumpang tindih) → 2 celah & persilangan →
   *   3 jembatan (unlink) → 4 kelompok terpisah → 5 gabung potongan segaris (opsional).
   *   Setelah setiap tahap topologi dihitung ulang, sehingga perbaikan saling memperhitungkan.
   * ===================================================================== */
  Geo.netRepair = function (lines, opt, ch) {
    opt = opt || {}; ch = ch || {};
    const skip = ch.skip || new Set();
    const N0 = lines.length >> 2, model = opt.model === 'node' ? 'node' : 'axial';
    const lev0 = opt.level || new Int8Array(N0);
    // status garis yang bisa berubah: koordinat, garis asal (src), level
    let C = Array.from(lines), SRC = Array.from({ length: N0 }, (_, i) => i), LEV = Array.from(lev0), DEAD = new Array(N0).fill(0);
    const changes = [];
    // unlink & link lama dicatat sebagai pasangan garis ASAL + titik, lalu dipasang ulang pada potongan hasil
    const unl = [], lnk = [];
    if (opt.unlinks) for (const k of opt.unlinks) {
      const [a, b] = k.split(',').map(Number), m = Geo.segMeet(lines.slice(4 * a, 4 * a + 4), lines.slice(4 * b, 4 * b + 4), Math.max(+opt.tol || 0, 1e-9));
      const x = m ? lines[4 * a] + (lines[4 * a + 2] - lines[4 * a]) * m[0] : (lines[4 * a] + lines[4 * a + 2]) / 2, y = m ? lines[4 * a + 1] + (lines[4 * a + 3] - lines[4 * a + 1]) * m[0] : (lines[4 * a + 1] + lines[4 * a + 3]) / 2;
      unl.push([a, b, x, y]);
    }
    for (const [a, b] of opt.links || []) lnk.push([a, b]);
    const pack = () => {
      const idx = []; for (let i = 0; i < DEAD.length; i++) if (!DEAD[i]) idx.push(i);
      const segs = new Float64Array(4 * idx.length), level = new Int8Array(idx.length);
      idx.forEach((i, k) => { for (let q = 0; q < 4; q++) segs[4 * k + q] = C[4 * i + q]; level[k] = LEV[i]; });
      return { segs, level, idx };
    };
    const checkNow = () => {   // unlink/link dipetakan ke indeks garis padat saat ini
      const pk = pack(), posOf = new Map();
      pk.idx.forEach((i, k) => { const r = SRC[i]; if (!posOf.has(r)) posOf.set(r, []); posOf.get(r).push(k); });
      const unlinks = new Set();
      for (const [a, b] of unl) for (const p of posOf.get(a) || []) for (const q of posOf.get(b) || []) unlinks.add(Geo.pairKey(p, q));
      const links = [];
      for (const [a, b] of lnk) { const p = (posOf.get(a) || [])[0], q = (posOf.get(b) || [])[0]; if (p !== undefined && q !== undefined) links.push([p, q]); }
      const R = Geo.netCheck(pk.segs, Object.assign({}, opt, { level: pk.level, unlinks, links }));
      return { pk, R };
    };
    const before = checkNow().R;
    const jt = before.jt, snap = before.snap;

    /* ---- potong garis di titik (x,y): cari potongan keluarga garis asal yang paling dekat ---- */
    const famOf = new Map(); for (let i = 0; i < N0; i++) famOf.set(i, [i]);
    const addLine = (x1, y1, x2, y2, src, lv) => { const i = DEAD.length; C.push(x1, y1, x2, y2); SRC.push(src); LEV.push(lv); DEAD.push(0); if (src >= 0) famOf.get(src).push(i); return i; };
    const nearestPiece = (cur, x, y) => {
      const r = SRC[cur]; const fam = r >= 0 ? famOf.get(r) : [cur];
      let best = -1, bd = Infinity, bt = 0;
      for (const i of fam) { if (DEAD[i]) continue; const q = ptSegDist(x, y, C[4 * i], C[4 * i + 1], C[4 * i + 2], C[4 * i + 3]); if (q[0] < bd) { bd = q[0]; best = i; bt = q[1]; } }
      return [best, bd, bt];
    };
    const splitAt = (cur, x, y) => {
      const [i, d, t] = nearestPiece(cur, x, y);
      if (i < 0 || d > Math.max(jt, 1e-9) * 4 + 1e-9) return false;
      const L = Math.hypot(C[4 * i + 2] - C[4 * i], C[4 * i + 3] - C[4 * i + 1]);
      if (t * L <= jt || (1 - t) * L <= jt) return false;   // sudah di ujung
      const bx = C[4 * i + 2], by = C[4 * i + 3];
      C[4 * i + 2] = x; C[4 * i + 3] = y;
      addLine(x, y, bx, by, SRC[i], LEV[i]);
      return true;
    };
    const moveEnd = (cur, px, py, x, y) => {   // pindahkan ujung (px,py) dari keluarga garis cur ke (x,y)
      const r = SRC[cur]; const fam = r >= 0 ? famOf.get(r) : [cur];
      let bi = -1, be = 0, bd = Infinity;
      for (const i of fam) { if (DEAD[i]) continue; for (let e = 0; e < 2; e++) { const d = Math.hypot(C[4 * i + 2 * e] - px, C[4 * i + 2 * e + 1] - py); if (d < bd) { bd = d; bi = i; be = e; } } }
      if (bi < 0 || bd > jt * 4 + 1e-9) return false;
      C[4 * bi + 2 * be] = x; C[4 * bi + 2 * be + 1] = y;
      return true;
    };
    const P = (pk, k) => pk.idx[k];   // indeks padat → indeks status

    // tahap 1–2 diulang (maks. 3 kali) sampai tidak ada perubahan: perbaikan celah bisa memunculkan garis ganda/persilangan baru
    for (let outer = 0; outer < 3; outer++) {
      const nOuter = changes.length;
      /* ---- tahap 1: garis ≈ 0, ganda, tumpang tindih ---- */
      {
        const { pk, R } = checkNow();
        for (const o of R.issues) {
          if (skip.has(o.key)) continue;
          if (o.type === 'tiny' && ch.tiny) { DEAD[P(pk, o.lines[0])] = 1; changes.push({ type: 'tiny', x: o.x, y: o.y, d: o.d }); }
          else if (o.type === 'dup' && ch.dup) {
            const i = P(pk, o.lines[0]); if (DEAD[i]) continue;
            DEAD[i] = 1; changes.push({ type: 'dup', x: o.x, y: o.y, d: o.d });
          } else if (o.type === 'overlap' && ch.overlap) {
            const i = P(pk, o.lines[0]), j = P(pk, o.lines[1]); if (DEAD[i] || DEAD[j]) continue;
            // pangkas garis pendek: sisakan bagian di luar garis panjang (ujung dalamnya = ujung garis panjang)
            const s = pk.segs, lo = o.lines[1], sh = o.lines[0];
            const ax = s[4 * lo], ay = s[4 * lo + 1], bx = s[4 * lo + 2], by = s[4 * lo + 3];
            const tt = (e) => { const L2 = (bx - ax) ** 2 + (by - ay) ** 2; return ((s[4 * sh + 2 * e] - ax) * (bx - ax) + (s[4 * sh + 2 * e + 1] - ay) * (by - ay)) / L2; };
            const t0 = tt(0), t1 = tt(1);
            // ujung garis pendek yang berada di dalam garis panjang dipindah ke ujung garis panjang di sisi luar
            const inner = (t0 >= 0 && t0 <= 1) ? 0 : 1, outerT = inner === 0 ? t1 : t0;
            const nx = outerT < 0 ? ax : bx, ny = outerT < 0 ? ay : by;
            C[4 * i + 2 * inner] = nx; C[4 * i + 2 * inner + 1] = ny;
            changes.push({ type: 'overlap', x: o.x, y: o.y, tx: nx, ty: ny, d: o.d });
            if (Math.hypot(C[4 * i + 2] - C[4 * i], C[4 * i + 3] - C[4 * i + 1]) <= jt) DEAD[i] = 1;
          }
        }
      }
      /* ---- tahap 2: celah (undershoot / kebablasan / ujung di tengah garis) dan persilangan tanpa simpul ---- */
      // diulang (maks. 5 putaran) karena perbaikan satu celah bisa memunculkan/menghilangkan celah lain di dekatnya
      for (let round = 0; round < 5 && (ch.gap || ch.cross); round++) {
        const nCh = changes.length;
        const { pk, R } = checkNow();
        const done = [];   // titik sasaran yang sudah dipakai: ujung bebas di titik itu kini tersambung
        const wasTarget = (x, y) => done.some(p => Math.abs(p[0] - x) <= jt && Math.abs(p[1] - y) <= jt);
        if (ch.gap) {
          const gaps = R.issues.filter(o => o.type === 'gap' && !skip.has(o.key)).sort((a, b) => a.d - b.d);
          for (const o of gaps) {
            if (wasTarget(o.x, o.y)) continue;
            const i = P(pk, o.lines[0]), j = P(pk, o.lines[1]);
            if (!moveEnd(i, o.x, o.y, o.tx, o.ty)) continue;
            if (model === 'node' && !o.node) splitAt(j, o.tx, o.ty);
            // o.how === 'trim': potongan kebablasan (titik potong → ujung lama) ikut terbuang karena ujungnya dipindah
            done.push([o.tx, o.ty], [o.x, o.y]);
            changes.push({ type: 'gap', how: o.how, x: o.x, y: o.y, tx: o.tx, ty: o.ty, d: o.d, comp: o.comp });
          }
        }
        if (ch.cross && model === 'node') {
          for (const o of R.issues) {
            if (o.type !== 'cross' || skip.has(o.key)) continue;
            const i = P(pk, o.lines[0]), j = P(pk, o.lines[1]);
            const a = splitAt(i, o.x, o.y), b = splitAt(j, o.x, o.y);
            if (a || b) changes.push({ type: 'cross', x: o.x, y: o.y });
          }
        }
        if (changes.length === nCh) break;
      }
      // garis yang menjadi ≈ 0 karena ujungnya dipindah
      if (ch.tiny) {
        const { pk, R } = checkNow();
        for (const o of R.issues) if (o.type === 'tiny' && !skip.has(o.key)) { DEAD[P(pk, o.lines[0])] = 1; changes.push({ type: 'tiny', x: o.x, y: o.y, d: o.d }); }
      }
      if (changes.length === nOuter) break;
    }
    /* ---- tahap 3: jembatan/terowongan → unlink (model axial) ---- */
    if (ch.bridge && model === 'axial') {
      const { pk, R } = checkNow();
      for (const o of R.issues) {
        if (o.type !== 'bridge' || skip.has(o.key)) continue;
        const a = SRC[P(pk, o.lines[0])], b = SRC[P(pk, o.lines[1])];
        if (a < 0 || b < 0) continue;
        unl.push([a, b, o.x, o.y]);
        changes.push({ type: 'bridge', x: o.x, y: o.y });
      }
    }
    /* ---- tahap 4: kelompok terpisah ---- */
    if (ch.comps === 'remove') {
      const { pk, R } = checkNow();
      if (R.comps.length > 1) {
        for (let k = 0; k < pk.idx.length; k++) if (R.comp[k] !== 0) DEAD[pk.idx[k]] = 1;
        for (const c of R.comps) if (!c.main) changes.push({ type: 'compRemoved', x: (c.bbox[0] + c.bbox[2]) / 2, y: (c.bbox[1] + c.bbox[3]) / 2, n: c.n, d: c.len });
      }
    } else if (ch.comps === 'connect' && snap > 0) {
      for (let round = 0; round < 50; round++) {
        const { pk, R } = checkNow();
        const c = R.comps.find(c => !c.main && c.gap && c.gap.d <= snap);
        if (!c) break;
        const g = c.gap;
        // garis sambungan baru dari ujung garis g.a/g.b ke titik terdekat garis lain; model node: garis sasaran dipotong
        const target = g.fromMain ? P(pk, g.a) : P(pk, g.b), owner = g.fromMain ? P(pk, g.b) : P(pk, g.a);
        const lvl = LEV[owner] === LEV[target] ? LEV[target] : 0;
        if (g.d > jt) addLine(g.x, g.y, g.tx, g.ty, -1, lvl);
        if (model === 'node') splitAt(target, g.tx, g.ty);
        changes.push({ type: 'compLinked', x: g.x, y: g.y, tx: g.tx, ty: g.ty, d: g.d, n: c.n });
      }
    }
    /* ---- tahap 5: gabungkan potongan segaris (Douglas–Peucker, Geo.mergeChains) ---- */
    let mergeInfo = null;
    if (ch.merge != null && ch.merge >= 0) {
      const pk = pack();
      const parent = Int32Array.from(pk.idx.map((_, k) => k));
      const fixed = new Set();
      const unlSrc = new Set(unl.flatMap(u => [u[0], u[1]])), lnkSrc = new Set(lnk.flatMap(u => [u[0], u[1]]));
      pk.idx.forEach((i, k) => { if (LEV[i] !== 0 || unlSrc.has(SRC[i]) || lnkSrc.has(SRC[i]) || SRC[i] < 0) fixed.add(k); });
      // simpangan per garis asal (kelas jalan / lebar OSM), bila diberikan
      const epsArg = ch.mergeEps ? Float64Array.from(pk.idx, i => SRC[i] >= 0 && ch.mergeEps[SRC[i]] >= 0 ? ch.mergeEps[SRC[i]] : ch.merge) : ch.merge;
      const r = Geo.mergeChains(pk.segs, parent, jt, epsArg, fixed);
      const nC = Array.from(r.segs), nS = [], nL = [];
      for (let k = 0; k < r.parent.length; k++) { const i = pk.idx[r.parent[k]]; nS.push(SRC[i]); nL.push(LEV[i]); }
      mergeInfo = { pieces: pk.idx.length, lines: r.parent.length, joined: r.joined, eps: ch.merge };
      if (r.joined) changes.push({ type: 'merge', n: r.joined, x: NaN, y: NaN });
      C = nC; SRC = nS; LEV = nL; DEAD = new Array(nS.length).fill(0);
      famOf.clear(); SRC.forEach((r0, i) => { if (r0 >= 0) { if (!famOf.has(r0)) famOf.set(r0, []); famOf.get(r0).push(i); } });
    }
    /* ---- hasil ---- */
    const pk = pack();
    const src = Int32Array.from(pk.idx.map(i => SRC[i]));
    const posOf = new Map(); pk.idx.forEach((i, k) => { const r = SRC[i]; if (r < 0) return; if (!posOf.has(r)) posOf.set(r, []); posOf.get(r).push(k); });
    const s = pk.segs, unlinks = [], seenU = new Set();
    for (const [a, b, x, y] of unl) {
      // pasang unlink pada potongan yang benar-benar bersilangan di dekat titik semula
      for (const p of posOf.get(a) || []) for (const q of posOf.get(b) || []) {
        const m = Geo.segMeet(s.subarray(4 * p, 4 * p + 4), s.subarray(4 * q, 4 * q + 4), Math.max(+opt.tol || 0, jt));
        if (!m) continue;
        const mx = s[4 * p] + (s[4 * p + 2] - s[4 * p]) * m[0], my = s[4 * p + 1] + (s[4 * p + 3] - s[4 * p + 1]) * m[0];
        if (Math.hypot(mx - x, my - y) > Math.max(snap, jt) * 2 + 1e-9) continue;
        const key = Geo.pairKey(p, q); if (seenU.has(key)) continue; seenU.add(key); unlinks.push([p, q, mx, my]);
      }
    }
    const links = [];
    for (const [a, b] of lnk) { const p = (posOf.get(a) || [])[0], q = (posOf.get(b) || [])[0]; if (p !== undefined && q !== undefined) links.push([p, q]); }
    const after = Geo.netCheck(s, Object.assign({}, opt, { level: pk.level, unlinks: new Set(unlinks.map(u => Geo.pairKey(u[0], u[1]))), links }));
    return { segs: s, src, level: pk.level, unlinks, links, changes, before, after, mergeInfo };
  };

  if (typeof module !== 'undefined') module.exports = Geo;
})(typeof Geo !== 'undefined' ? Geo : require('./geom.js'));
