/* =====================================================================
 * bagian 6: link/unlink garis axial, kalkulator atribut (Add/Rename/
 * Remove/Edit Column, Select by Query) seperti menu "Attributes" depthmapX
 * ===================================================================== */

/* ---------------- link / unlink axial ---------------- */
// garis dikenali lewat koordinatnya, sehingga tetap cocok walau urutan layer berubah
function lineKey(L, i) {
  const r = v => (+v).toPrecision(10);
  const p = r(L[4 * i]) + ',' + r(L[4 * i + 1]), q = r(L[4 * i + 2]) + ',' + r(L[4 * i + 3]);
  return p < q ? p + ';' + q : q + ';' + p;
}
function keyCentre(k) {
  const [p, q] = k.split(';').map(t => t.split(',').map(Number));
  return [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2];
}
function resolveLinks(lines) {
  const idx = new Map(), n = lines.length / 4;
  for (let i = 0; i < n; i++) idx.set(lineKey(lines, i), i);
  const unlinks = new Set(), links = [];
  let missing = 0;
  for (const L of S.links) {
    const a = idx.get(L.a), b = idx.get(L.b);
    if (a === undefined || b === undefined) { missing++; continue; }
    if (L.type === 'unlink') unlinks.add(Geo.pairKey(a, b)); else links.push([a, b]);
  }
  return { unlinks, links, missing };
}
function linkSignature() { return S.links.map(l => l.type + ':' + l.a + '|' + l.b).sort().join('#'); }
function linkCounts() { let u = 0, l = 0; for (const x of S.links) x.type === 'unlink' ? u++ : l++; return { u, l }; }
function linkClick(wx, wy) {
  const lines = segsByRole('axial');
  if (!lines.length) { toast('Belum ada garis axial. Ubah peran layer garis menjadi "Axial / As jalan" di panel kiri.', 'warn', 7000); return; }
  const k = nearestLine(lines, wx, wy, 10);
  if (k < 0) { toast('Klik tepat di atas garis axial (perbesar peta bila garis terlalu rapat).', 'warn'); return; }
  const i = k / 4;
  if (S.linkPick == null) {
    S.linkPick = lineKey(lines, i);
    status('Garis pertama dipilih. Klik garis kedua — bila keduanya berpotongan akan di-UNLINK, bila tidak akan di-LINK.');
    requestDraw(); return;
  }
  const ka = S.linkPick, kb = lineKey(lines, i);
  S.linkPick = null;
  if (ka === kb) { status('Pilihan garis dibatalkan.'); requestDraw(); return; }
  const ex = S.links.findIndex(l => (l.a === ka && l.b === kb) || (l.a === kb && l.b === ka));
  if (ex >= 0) {
    const t = S.links[ex].type; S.links.splice(ex, 1);
    linksChanged(t === 'unlink' ? 'Unlink dihapus: kedua garis tersambung lagi.' : 'Link manual dihapus.');
    return;
  }
  const idx = new Map(); for (let j = 0; j < lines.length / 4; j++) idx.set(lineKey(lines, j), j);
  const a = idx.get(ka);
  const sa = [lines[4 * a], lines[4 * a + 1], lines[4 * a + 2], lines[4 * a + 3]], sb = [lines[k], lines[k + 1], lines[k + 2], lines[k + 3]];
  let tol = 0; { const v = parseFloat(String($('#axTol').value).replace(',', '.')); if (isFinite(v) && v > 0) tol = v; }
  const m = Geo.segMeet(sa, sb, tol);
  if (m) {
    const x = sa[0] + (sa[2] - sa[0]) * m[0], y = sa[1] + (sa[3] - sa[1]) * m[0];
    S.links.push({ type: 'unlink', a: ka, b: kb, x, y });
    linksChanged('Unlink dibuat: kedua garis berpotongan di peta, tetapi dianggap TIDAK tersambung (mis. jalan layang di atas jalan lain). Tanda lingkaran merah = unlink.');
  } else {
    S.links.push({ type: 'link', a: ka, b: kb });
    linksChanged('Link dibuat: kedua garis dianggap tersambung walau tidak bersentuhan (mis. tangga/lift antar lantai). Garis hijau = link.');
  }
}
function linksChanged(msg) {
  if (S.axial) S.axial.stale = true;
  if (S.seg && S.seg.src === 'axial') S.seg.stale = true;
  toast(tr(msg) + ' ' + tr('Jalankan ulang analisis axial/segmen agar hasilnya ikut berubah.'), 'ok', 8000);
  refreshAll();
}
function clearLinks() {
  if (!S.links.length) { toast('Belum ada link/unlink.'); return; }
  const n = S.links.length;
  ask('Hapus semua link/unlink', `Hapus ${n} link/unlink? Garis kembali tersambung hanya berdasarkan perpotongan geometri.`, [{ label: 'Batal', value: null }, { label: 'Hapus semua', value: 1, kind: 'primary' }]).then(v => {
    if (!v) return;
    S.links = []; S.linkPick = null;
    linksChanged(`${n} link/unlink dihapus.`);
  });
}
function drawLinks(g, T) {
  const A = S.active;
  if (A === 'vga') return;
  if (S.links.length) {
    for (const L of S.links) {
      if (L.type === 'unlink') {
        g.strokeStyle = '#ff3b3b'; g.lineWidth = 2;
        g.beginPath(); g.arc(T.X(L.x), T.Y(L.y), 7, 0, 2 * Math.PI); g.stroke();
      } else {
        const p = keyCentre(L.a), q = keyCentre(L.b);
        g.strokeStyle = '#22c55e'; g.lineWidth = 2; g.setLineDash([6, 4]);
        g.beginPath(); g.moveTo(T.X(p[0]), T.Y(p[1])); g.lineTo(T.X(q[0]), T.Y(q[1])); g.stroke(); g.setLineDash([]);
        g.fillStyle = '#22c55e';
        for (const r of [p, q]) { g.beginPath(); g.arc(T.X(r[0]), T.Y(r[1]), 3.5, 0, 2 * Math.PI); g.fill(); }
      }
    }
  }
  if (S.linkPick != null && S.tool === 'link') {
    const [p, q] = S.linkPick.split(';').map(t => t.split(',').map(Number));
    g.strokeStyle = '#ffb000'; g.lineWidth = 6; g.globalAlpha = .8;
    g.beginPath(); g.moveTo(T.X(p[0]), T.Y(p[1])); g.lineTo(T.X(q[0]), T.Y(q[1])); g.stroke(); g.globalAlpha = 1;
  }
}

/* ---------------- kalkulator atribut ---------------- */
// Bahasa rumus mengikuti SalaScript depthmapX untuk kasus umum:
//   value("Nama Kolom"), + - * / % ^, log (basis 10), ln, sqrt, sin, cos, ...
//   perbandingan (== != < > <= >=), and/or/not. Tidak memakai eval.
const FORMULA_FUNCS = {
  sqrt: [1, Math.sqrt], log: [1, Math.log10], ln: [1, Math.log], exp: [1, Math.exp], abs: [1, Math.abs],
  sin: [1, Math.sin], cos: [1, Math.cos], tan: [1, Math.tan], asin: [1, Math.asin], acos: [1, Math.acos], atan: [1, Math.atan],
  floor: [1, Math.floor], ceil: [1, Math.ceil], round: [1, Math.round],
  min: [2, Math.min], max: [2, Math.max], pow: [2, Math.pow],
  ifelse: [3, (c, a, b) => (c && !Number.isNaN(c)) ? a : b],
  random: [0, Math.random]
};
function compileFormula(src, M) {
  let p = 0;
  const s = String(src);
  const err = (m) => { throw new Error('Rumus: ' + m + ' (posisi ' + (p + 1) + ')'); };
  const toks = [];
  while (p < s.length) {
    const ch = s[p];
    if (/\s/.test(ch)) { p++; continue; }
    if (/[0-9.]/.test(ch)) {
      const m = /^(\d+\.?\d*|\.\d+)([eE][+-]?\d+)?/.exec(s.slice(p)); if (!m) err('angka tidak valid');
      toks.push({ t: 'num', v: parseFloat(m[0]), p }); p += m[0].length; continue;
    }
    if (ch === '"' || ch === "'") {
      const e = s.indexOf(ch, p + 1); if (e < 0) err('tanda kutip tidak ditutup');
      toks.push({ t: 'str', v: s.slice(p + 1, e), p }); p = e + 1; continue;
    }
    if (/[A-Za-z_]/.test(ch)) {
      const m = /^[A-Za-z_][A-Za-z0-9_]*/.exec(s.slice(p));
      toks.push({ t: 'id', v: m[0], p }); p += m[0].length; continue;
    }
    const two = s.slice(p, p + 2);
    if (['==', '!=', '<=', '>=', '&&', '||'].includes(two)) { toks.push({ t: 'op', v: two, p }); p += 2; continue; }
    if ('+-*/%^(),<>!.'.includes(ch)) { toks.push({ t: 'op', v: ch, p }); p++; continue; }
    err('karakter "' + ch + '" tidak dikenal');
  }
  let k = 0;
  const peek = () => toks[k], next = () => toks[k++];
  const isOp = (v) => toks[k] && toks[k].t === 'op' && toks[k].v === v;
  const isId = (v) => toks[k] && toks[k].t === 'id' && toks[k].v === v;
  const expect = (v) => { if (!isOp(v)) { p = toks[k] ? toks[k].p : s.length; err('diharapkan "' + v + '"'); } k++; };
  const used = new Set();
  function primary() {
    const t = next();
    if (!t) { p = s.length; err('rumus terpotong'); }
    if (t.t === 'num') return () => t.v;
    if (t.t === 'str') { p = t.p; err('teks hanya boleh di dalam value("…")'); }
    if (t.t === 'op' && t.v === '(') { const e = orE(); expect(')'); return e; }
    if (t.t === 'id') {
      let name = t.v;
      if (name === 'this' && isOp('.')) { k++; const m = next(); if (!m || m.t !== 'id') err('nama fungsi diharapkan setelah "this."'); name = m.v; }
      if (name === 'pi') return () => Math.PI;
      if (name === 'true' || name === 'True') return () => 1;
      if (name === 'false' || name === 'False') return () => 0;
      if (name === 'value') {
        expect('(');
        const a = next(); if (!a || a.t !== 'str') { p = a ? a.p : s.length; err('value() butuh nama kolom dalam tanda kutip, mis. value("Connectivity")'); }
        expect(')');
        const col = M.attrs.get(a.v);
        if (!col) { p = a.p; err('kolom "' + a.v + '" tidak ada di peta ini'); }
        used.add(a.v);
        return (i) => col[i];
      }
      const f = FORMULA_FUNCS[name.toLowerCase()];
      if (!f) { p = t.p; err('fungsi "' + name + '" tidak dikenal'); }
      expect('(');
      const args = [];
      if (!isOp(')')) { args.push(orE()); while (isOp(',')) { k++; args.push(orE()); } }
      expect(')');
      if (f[0] !== args.length) { p = t.p; err(name + '() butuh ' + f[0] + ' argumen'); }
      const fn = f[1];
      return args.length === 0 ? () => fn() : args.length === 1 ? (i) => fn(args[0](i)) : args.length === 2 ? (i) => fn(args[0](i), args[1](i)) : (i) => fn(args[0](i), args[1](i), args[2](i));
    }
    p = t.p; err('tidak terduga: "' + t.v + '"');
  }
  function power() { const b = primary(); if (isOp('^')) { k++; const e = unary(); return (i) => Math.pow(b(i), e(i)); } return b; }
  function unary() {
    if (isOp('-')) { k++; const e = unary(); return (i) => -e(i); }
    if (isOp('+')) { k++; return unary(); }
    return power();
  }
  function mul() {
    let a = unary();
    while (isOp('*') || isOp('/') || isOp('%')) {
      const o = next().v, b = unary(), l = a;
      a = o === '*' ? (i) => l(i) * b(i) : o === '/' ? (i) => l(i) / b(i) : (i) => l(i) % b(i);
    }
    return a;
  }
  function add() {
    let a = mul();
    while (isOp('+') || isOp('-')) { const o = next().v, b = mul(), l = a; a = o === '+' ? (i) => l(i) + b(i) : (i) => l(i) - b(i); }
    return a;
  }
  function cmp() {
    let a = add();
    while (['==', '!=', '<', '>', '<=', '>='].some(isOp)) {
      const o = next().v, b = add(), l = a;
      const F = { '==': (x, y) => x === y, '!=': (x, y) => x !== y, '<': (x, y) => x < y, '>': (x, y) => x > y, '<=': (x, y) => x <= y, '>=': (x, y) => x >= y }[o];
      a = (i) => F(l(i), b(i)) ? 1 : 0;
    }
    return a;
  }
  function notE() { if (isOp('!') || isId('not')) { k++; const e = notE(); return (i) => e(i) ? 0 : 1; } return cmp(); }
  function andE() { let a = notE(); while (isOp('&&') || isId('and')) { k++; const b = notE(), l = a; a = (i) => (l(i) && b(i)) ? 1 : 0; } return a; }
  function orE() { let a = andE(); while (isOp('||') || isId('or')) { k++; const b = andE(), l = a; a = (i) => (l(i) || b(i)) ? 1 : 0; } return a; }
  if (!toks.length) err('rumus kosong');
  const f = orE();
  if (k < toks.length) { p = toks[k].p; err('ada sisa yang tidak dimengerti: "' + toks[k].v + '"'); }
  f.used = used;
  return f;
}
function modelCount(M) { return M === S.vga ? M.n : M.N; }
function attrModel(action) {
  const M = activeModel();
  if (!M || S.active === 'plan') { toast('Buka tab VGA, Axial, atau Segmen dulu — kolom atribut milik peta yang sedang aktif.', 'warn', 6000); return null; }
  if (M === S.vga && !M.cellGrid) { toast('Jalankan VGA dulu.', 'warn'); return null; }
  return M;
}
function colOptions(M) { return M.attrNames.map(n => `<option value="${escapeHtml(n)}">${escapeHtml(n)}</option>`).join(''); }
function formulaHelp(M) {
  const first = M.attrNames.find(n => /Choice/.test(n)) || M.attrNames[0] || 'Connectivity';
  return `<p class="small muted" style="margin:.4em 0 0">Contoh: <code>log(value("T1024 Choice")+1)/log(value("T1024 Total Depth")+3)</code> (NACH), <code>value("${escapeHtml(first)}") / 2</code>, <code>value("Connectivity") &gt; 3 and value("Line Length") &lt; 100</code>.<br>
    Fungsi: log (basis 10), ln, sqrt, exp, abs, sin, cos, tan, asin, acos, atan, floor, ceil, round, min, max, pow, ifelse(kondisi, a, b); konstanta pi. Operator: + − * / % ^, == != &lt; &gt; &lt;= &gt;=, and, or, not.</p>`;
}
async function attrAdd() {
  const M = attrModel(); if (!M) return;
  const html = `<div class="row"><label>Nama kolom</label><input type="text" id="fxName" value="Kolom baru" style="flex:1"></div>
    <div class="row"><label>Rumus</label><input type="text" id="fxExpr" placeholder="kosongkan untuk kolom kosong" style="flex:1"></div>
    <div class="row"><label>Sisipkan</label><select id="fxCol"><option value="">— pilih kolom —</option>${colOptions(M)}</select></div>
    <label class="chk"><input type="checkbox" id="fxSel"${S.sel.size ? '' : ' disabled'}> Hanya elemen terpilih (${fmtInt(S.sel.size)})</label>${formulaHelp(M)}`;
  bindInsert();
  const v = await ask('Tambah kolom (Attributes → Add Column)', html, [{ label: 'Batal', value: null }, { label: 'Tambah', value: 1, kind: 'primary' }]);
  if (!v) return;
  const name = $('#fxName').value.trim(), expr = $('#fxExpr').value.trim(), onlySel = $('#fxSel').checked;
  if (!name) { toast('Nama kolom tidak boleh kosong.', 'err'); return; }
  if (M.attrs.has(name)) { toast(`Kolom "${name}" sudah ada. Pakai "Edit kolom (rumus)" untuk mengubah isinya.`, 'err', 6000); return; }
  const arr = new Float64Array(modelCount(M)).fill(NaN);
  if (expr) { if (!applyFormula(M, arr, expr, onlySel)) return; }
  setAttr(M, name, arr); S.disp[S.active].attr = name; refreshAll();
  toast(`Kolom "${name}" ditambahkan${expr ? ' dan dihitung dari rumus' : ' (kosong — isi lewat "Edit kolom")'}.`, 'ok');
}
function bindInsert() {
  setTimeout(() => {
    const sel = $('#fxCol'), inp = $('#fxExpr'); if (!sel || !inp) return;
    sel.onchange = () => {
      if (!sel.value) return;
      const t = `value("${sel.value}")`, a = inp.selectionStart ?? inp.value.length, b = inp.selectionEnd ?? a;
      inp.value = inp.value.slice(0, a) + t + inp.value.slice(b); inp.focus(); inp.setSelectionRange(a + t.length, a + t.length); sel.value = '';
    };
  }, 0);
}
function applyFormula(M, arr, expr, onlySel) {
  let f;
  try { f = compileFormula(expr, M); } catch (e) { toast(e.message, 'err', 9000); return false; }
  const n = modelCount(M);
  let bad = 0;
  try {
    if (onlySel) { for (const i of S.sel) { const v = +f(i); arr[i] = v; if (!isFinite(v)) bad++; } }
    else for (let i = 0; i < n; i++) { const v = +f(i); arr[i] = v; if (!isFinite(v)) bad++; }
  } catch (e) { toast('Rumus gagal dihitung: ' + e.message, 'err', 8000); return false; }
  if (bad) toast(`${fmtInt(bad)} elemen tidak punya nilai (mis. log dari 0/negatif, pembagian dengan 0, atau kolom sumber kosong).`, 'warn', 7000);
  return true;
}
async function attrEdit() {
  const M = attrModel(); if (!M) return;
  if (!M.attrNames.length) { toast('Belum ada kolom. Tambah kolom dulu.', 'warn'); return; }
  const cur = S.disp[S.active].attr || M.attrNames[0];
  const html = `<div class="row"><label>Kolom</label><select id="fxTarget">${colOptions(M)}</select></div>
    <div class="row"><label>Rumus</label><input type="text" id="fxExpr" style="flex:1" placeholder='mis. log(value("T1024 Choice")+1)'></div>
    <div class="row"><label>Sisipkan</label><select id="fxCol"><option value="">— pilih kolom —</option>${colOptions(M)}</select></div>
    <label class="chk"><input type="checkbox" id="fxSel"${S.sel.size ? '' : ' disabled'}> Hanya elemen terpilih (${fmtInt(S.sel.size)})</label>${formulaHelp(M)}`;
  bindInsert();
  setTimeout(() => { const t = $('#fxTarget'); if (t) t.value = cur; }, 0);
  const v = await ask('Edit kolom dengan rumus (Attributes → Edit Column)', html, [{ label: 'Batal', value: null }, { label: 'Hitung', value: 1, kind: 'primary' }]);
  if (!v) return;
  const name = $('#fxTarget').value, expr = $('#fxExpr').value.trim(), onlySel = $('#fxSel').checked;
  if (!expr) { toast('Rumus kosong.', 'err'); return; }
  const arr = Float64Array.from(M.attrs.get(name));
  if (!applyFormula(M, arr, expr, onlySel)) return;
  setAttr(M, name, arr); S.disp[S.active].attr = name; refreshAll();
  toast(`Kolom "${name}" diperbarui dari rumus.`, 'ok');
}
async function attrRename() {
  const M = attrModel(); if (!M) return;
  const cur = S.disp[S.active].attr;
  if (!cur) { toast('Pilih kolom di daftar Atribut dulu.', 'warn'); return; }
  const v = await ask('Ganti nama kolom', `<div class="row"><label>Nama baru</label><input type="text" id="fxName" value="${escapeHtml(cur)}" style="flex:1"></div>`, [{ label: 'Batal', value: null }, { label: 'Ganti nama', value: 1, kind: 'primary' }]);
  if (!v) return;
  const nn = $('#fxName').value.trim();
  if (!nn || nn === cur) return;
  if (M.attrs.has(nn)) { toast(`Kolom "${nn}" sudah ada.`, 'err'); return; }
  const arr = M.attrs.get(cur), pos = M.attrNames.indexOf(cur);
  M.attrs.delete(cur); M.attrs.set(nn, arr); M.attrNames[pos] = nn;
  if (M.statCache) M.statCache.delete(cur); if (M.orderCache) M.orderCache.delete(cur);
  S.disp[S.active].attr = nn; refreshAll();
  toast(`Kolom "${cur}" diganti nama menjadi "${nn}".`, 'ok');
}
async function attrRemove() {
  const M = attrModel(); if (!M) return;
  const cur = S.disp[S.active].attr;
  if (!cur) { toast('Pilih kolom di daftar Atribut dulu.', 'warn'); return; }
  const v = await ask('Hapus kolom', `Hapus kolom <b>${escapeHtml(cur)}</b>? Tindakan ini tidak bisa dibatalkan (kolom hasil analisis bisa dibuat lagi dengan menjalankan ulang analisis).`, [{ label: 'Batal', value: null }, { label: 'Hapus kolom', value: 1, kind: 'primary' }]);
  if (!v) return;
  M.attrs.delete(cur); M.attrNames.splice(M.attrNames.indexOf(cur), 1);
  if (M.statCache) M.statCache.delete(cur); if (M.orderCache) M.orderCache.delete(cur);
  if (M === S.vga) M.imgKey = null;
  S.disp[S.active].attr = M.attrNames[0] || null; refreshAll();
  toast(`Kolom "${cur}" dihapus.`, 'ok');
}
async function attrQuery() {
  const M = attrModel(); if (!M) return;
  const html = `<div class="row"><label>Kueri</label><input type="text" id="fxExpr" style="flex:1" placeholder='mis. value("Connectivity") >= 5'></div>
    <div class="row"><label>Sisipkan</label><select id="fxCol"><option value="">— pilih kolom —</option>${colOptions(M)}</select></div>
    <label class="chk"><input type="checkbox" id="fxAdd"> Tambahkan ke pilihan yang ada</label>${formulaHelp(M)}`;
  bindInsert();
  const v = await ask('Pilih dengan kueri (Attributes → Select by Query)', html, [{ label: 'Batal', value: null }, { label: 'Pilih', value: 1, kind: 'primary' }]);
  if (!v) return;
  const expr = $('#fxExpr').value.trim(); if (!expr) return;
  let f; try { f = compileFormula(expr, M); } catch (e) { toast(e.message, 'err', 9000); return; }
  if (!$('#fxAdd').checked) S.sel.clear();
  const n = modelCount(M); let c = 0;
  for (let i = 0; i < n; i++) { const r = f(i); if (r && !Number.isNaN(r)) { S.sel.add(i); c++; } }
  refreshSelection(); requestDraw();
  toast(`${fmtInt(c)} elemen memenuhi kueri dan dipilih.`, c ? 'ok' : 'warn');
}
