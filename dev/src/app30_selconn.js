/* =====================================================================
 * app30_selconn.js — PILIH GARIS YANG TERSAMBUNG (sejak 1.25.0)
 * Setelah satu garis Axial / As jalan diklik dengan alat Pilih di tab Denah, muncul pilihan kecil:
 *   "Garis ini saja"  atau  "Semua yang tersambung".
 * "Semua yang tersambung" memilih seluruh kelompok (komponen) jaringan tempat garis itu berada, menurut
 * model sambungan yang dipilih (Axial: bersilangan/bersentuhan; As jalan: hanya di titik simpul), dihitung
 * dengan Geo.netCheck (netcheck.js) — sama dengan panel Periksa & rapikan jaringan.
 * Panel Terpilih lalu menampilkan: jumlah garis & panjang kelompok, apakah ini kelompok utama, dan tombol
 *   Hapus kelompok ini · Sambungkan ke kelompok utama (garis baru sepanjang celah terpendek) · Perbesar.
 * Keputusan tetap di tangan pengguna; semua perubahan bisa dibatalkan dengan Ctrl+Z.
 * ===================================================================== */
var SC = { info: null, sig: '', model: '' };

function scLineMap() {
  // urutan sama dengan netCollect(): layer terlihat berperan Axial / As jalan
  const keys = [];
  for (const L of S.layers) { if (!L.visible || L.role !== 'axial') continue; for (let k = 0; k + 3 < L.segs.length; k += 4) keys.push(L.id + ':' + k); }
  return keys;
}
function scSelSig() { return [...S.planSel].sort().join('|'); }
function scModel() {
  const el = $('#selConnModel');
  if (el && el.value) return el.value;
  if (SC.model) return SC.model;
  const segOpen = $('#stepSeg') && $('#stepSeg').classList.contains('open');
  return segOpen ? netModelFor('seg') : 'axial';
}
function scModelText(m) { return m === 'node' ? tr('As jalan (tersambung di titik simpul)') : tr('Axial (tersambung bila bersilangan/bersentuhan)'); }

/* pilih semua garis dalam kelompok yang sama dengan garis terpilih */
function scSelectConnected(model) {
  if (!S.planSel.size) return;
  const D = netCollect(); const keys = scLineMap();
  if (!D.segs.length) { toast('Belum ada garis berperan "Axial / As jalan".', 'warn'); return; }
  const idx = new Map(keys.map((k, i) => [k, i]));
  const seeds = [...S.planSel].map(k => idx.get(k)).filter(i => i !== undefined);
  if (!seeds.length) { toast('Garis terpilih bukan garis Axial / As jalan yang terlihat. Pilihan tersambung hanya untuk garis jaringan.', 'warn', 7000); return; }
  model = model || scModel(); SC.model = model;
  const snap = netSnap(D.segs);
  const R = Geo.netCheck(D.segs, netOpts(D, model, snap));
  const cids = new Set(seeds.map(i => R.comp[i]));
  S.planSel = new Set();
  let n = 0, len = 0;
  for (let i = 0; i < keys.length; i++) if (cids.has(R.comp[i])) { S.planSel.add(keys[i]); n++; len += Math.hypot(D.segs[4 * i + 2] - D.segs[4 * i], D.segs[4 * i + 3] - D.segs[4 * i + 1]); }
  const cs = [...cids].map(c => R.comps.find(o => o.id === c)).filter(Boolean);
  SC.info = { model, n, len, nComps: R.comps.length, isMain: cs.some(c => c.main), comps: cs.map(c => ({ id: c.id, gap: c.gap || null, bbox: c.bbox })), D, R };
  SC.sig = scSelSig();
  logRun('selconn', { model, lines: n, comps: R.comps.length, main: SC.info.isMain });
  refreshSelection(); requestDraw();
  status(SC.info.isMain ? tr(`${fmtInt(n)} garis tersambung dipilih (kelompok utama).`) : tr(`${fmtInt(n)} garis tersambung dipilih: kelompok ini TERPISAH dari kelompok utama.`));
}
/* kembali ke satu garis (yang diklik pertama) */
function scSelectOnly() {
  const a = SC.anchor && S.planSel.has(SC.anchor) ? SC.anchor : [...S.planSel][0];
  if (!a) return;
  S.planSel = new Set([a]); SC.info = null; refreshSelection(); requestDraw();
}

/* ---------- isi panel Terpilih ---------- */
function scPanelHTML() {
  const keys = scLineMap(), set = new Set(keys);
  if (![...S.planSel].some(k => set.has(k))) return '';
  const m = scModel();
  let h = `<div class="selconn"><div class="btnrow"><button type="button" class="btn sm" id="selOnlyThis">${tr('Garis ini saja')}</button><button type="button" class="btn sm" id="selConnBtn">${tr('Pilih semua yang tersambung')}</button></div>`
    + `<label class="small">${tr('Tersambung menurut')} <select id="selConnModel"><option value="axial"${m === 'axial' ? ' selected' : ''}>${tr('Axial (bersilangan)')}</option><option value="node"${m === 'node' ? ' selected' : ''}>${tr('As jalan (titik simpul)')}</option></select></label>`;
  const I = SC.info && SC.sig === scSelSig() ? SC.info : null;
  if (I) {
    const u = S.units ? ' ' + S.units : '';
    h += `<p class="small">${tr('Kelompok tersambung')}: <b>${fmtInt(I.n)}</b> ${tr('garis')}, ${fmt(I.len)}${u}. `
      + (I.nComps < 2 ? tr('Seluruh jaringan tersambung menjadi satu kelompok.')
        : I.isMain ? tr(`Ini kelompok utama; jaringan punya ${fmtInt(I.nComps)} kelompok.`)
          : `<b class="warn">${tr('Kelompok ini terpisah dari kelompok utama')}</b>${I.comps[0] && I.comps[0].gap ? ' (' + tr('celah terpendek') + ' ' + fmt(I.comps[0].gap.d) + u + ')' : ''}.`) + '</p>';
    h += '<div class="btnrow">';
    h += `<button type="button" class="btn sm" id="selConnDel">${tr('Hapus kelompok ini')}</button>`;
    if (!I.isMain && I.comps.length === 1 && I.comps[0].gap) h += `<button type="button" class="btn sm primary" id="selConnJoin">${tr('Sambungkan ke kelompok utama')}</button>`;
    h += `<button type="button" class="btn sm" id="selConnZoom">${tr('Perbesar')}</button></div>`;
    if (!I.isMain && I.comps.length === 1 && !I.comps[0].gap) h += `<p class="small muted">${tr('Kelompok ini jauh dari kelompok utama, jadi aplikasi tidak menebak sambungannya. Gambar garis sambungan sendiri (Gambar garis sirkulasi) bila memang tersambung di lapangan, atau hapus bila bukan bagian dari kawasan studi.')}</p>`;
    else if (!I.isMain) h += `<p class="small muted">${tr('Sambungkan = menambah satu garis lurus pada celah terpendek ke kelompok utama (garis putus-putus oranye di peta). Periksa di lapangan/citra satelit apakah memang ada jalan di situ. Ctrl+Z membatalkan.')}</p>`;
  }
  return h + '</div>';
}

/* ---------- sambungkan kelompok terpilih ke kelompok utama ---------- */
function scJoin() {
  const I = SC.info; if (!I || I.isMain || I.comps.length !== 1) return;
  const g = I.comps[0].gap; if (!g) return;
  const keys = scLineMap(), D = I.D;
  if (D.segs.length !== keys.length * 4) { toast('Garis berubah sejak dipilih. Klik "Pilih semua yang tersambung" lagi.', 'warn'); return; }
  const target = g.fromMain ? g.a : g.b, owner = g.fromMain ? g.b : g.a;
  const [tid, tk] = keys[target].split(':').map(Number), [oid] = keys[owner].split(':').map(Number);
  const TL = S.layers.find(l => l.id === tid), OL = S.layers.find(l => l.id === oid);
  if (!TL || !OL) return;
  const snapshot = [...new Set([TL, OL])].map(L => ({ id: L.id, segs: L.segs.slice() }));
  const jt = I.R.jt || 1e-9;
  if (g.d > jt) OL.segs.push(g.x, g.y, g.tx, g.ty);
  // model As jalan: garis sasaran dipecah di titik sambung agar benar-benar punya simpul bersama
  if (I.model === 'node') {
    const s = TL.segs, x0 = s[tk], y0 = s[tk + 1], x1 = s[tk + 2], y1 = s[tk + 3];
    if (Math.hypot(g.tx - x0, g.ty - y0) > jt && Math.hypot(g.tx - x1, g.ty - y1) > jt) { s.splice(tk, 4, x0, y0, g.tx, g.ty); s.push(g.tx, g.ty, x1, y1); }
  }
  S.undo.push({ type: 'selconn', snapshot });
  logRun('selconnJoin', { model: I.model, d: +g.d.toPrecision(4) });
  geometryChanged('axial', true);
  SC.info = null; S.planSel.clear();
  refreshAll(); requestDraw();
  toast(tr(`Kelompok disambung dengan garis baru ${fmt(g.d)}${S.units ? ' ' + S.units : ''} ke kelompok utama. Ctrl+Z untuk membatalkan.`), 'ok', 8000);
}
function scUndo(u) {
  for (const b of u.snapshot) { const L = S.layers.find(l => l.id === b.id); if (L) L.segs = b.segs; }
  geometryChanged('axial', true);
}

/* ---------- penanda di peta: celah terpendek ke kelompok utama (putus-putus oranye) ---------- */
function scDraw(g, T, exporting) {
  const I = SC.info;
  if (exporting || !I || I.isMain || SC.sig !== scSelSig() || S.active !== 'plan') return;
  for (const c of I.comps) {
    const q = c.gap; if (!q) continue;
    g.save(); g.strokeStyle = '#f76707'; g.lineWidth = 2.5; g.setLineDash([6, 4]);
    g.beginPath(); g.moveTo(T.X(q.x), T.Y(q.y)); g.lineTo(T.X(q.tx), T.Y(q.ty)); g.stroke(); g.setLineDash([]);
    g.fillStyle = '#f76707'; for (const [x, y] of [[q.x, q.y], [q.tx, q.ty]]) { g.beginPath(); g.arc(T.X(x), T.Y(y), 4, 0, 2 * Math.PI); g.fill(); }
    g.restore();
  }
}

/* ---------- pilihan kecil setelah klik garis ---------- */
function scPopOn() { try { return localStorage.getItem('sr_selconn_pop') !== 'off'; } catch (e) { return true; } }
function scPopClose() { const p = $('#selConnPop'); if (p) p.remove(); }
function scAfterPick(e) {
  scPopClose();
  if (S.active !== 'plan' || S.planSel.size !== 1 || e.shiftKey || e.ctrlKey || e.metaKey) return;
  const key = [...S.planSel][0];
  if (!scLineMap().includes(key)) return;
  SC.anchor = key; SC.info = null;
  if (!scPopOn()) return;
  const p = document.createElement('div');
  p.id = 'selConnPop'; p.className = 'selconnpop';
  p.innerHTML = `<button type="button" data-a="only">${tr('Garis ini saja')}</button><button type="button" data-a="conn">${tr('Semua yang tersambung')}</button>`
    + `<label class="small"><input type="checkbox" id="selConnPopOff"> ${tr('jangan tampilkan lagi (tombol tetap ada di panel Terpilih)')}</label>`;
  document.body.appendChild(p);
  const W = window.innerWidth, H = window.innerHeight, r = p.getBoundingClientRect();
  p.style.left = Math.min(W - r.width - 8, e.clientX + 14) + 'px';
  p.style.top = Math.min(H - r.height - 8, e.clientY + 14) + 'px';
  p.addEventListener('click', (ev) => {
    if (ev.target.id === 'selConnPopOff') { try { localStorage.setItem('sr_selconn_pop', ev.target.checked ? 'off' : 'on'); } catch (er) { /* abaikan */ } return; }
    const b = ev.target.closest('button[data-a]'); if (!b) return;
    scPopClose();
    if (b.dataset.a === 'conn') scSelectConnected(); else scSelectOnly();
  });
}
(function scInit() {
  const box = $('#selInfo'); if (!box) return;
  box.addEventListener('click', (e) => {
    const id = e.target.id;
    if (id === 'selConnBtn') scSelectConnected();
    else if (id === 'selOnlyThis') scSelectOnly();
    else if (id === 'selConnDel') { SC.info = null; deleteSelectedPlan(); }
    else if (id === 'selConnJoin') scJoin();
    else if (id === 'selConnZoom' && SC.info) {
      const bb = SC.info.comps.reduce((a, c) => [Math.min(a[0], c.bbox[0]), Math.min(a[1], c.bbox[1]), Math.max(a[2], c.bbox[2]), Math.max(a[3], c.bbox[3])], [Infinity, Infinity, -Infinity, -Infinity]);
      netZoomTo(...bb);
    }
  });
  box.addEventListener('change', (e) => { if (e.target.id === 'selConnModel') { SC.model = e.target.value; if (SC.info) scSelectConnected(e.target.value); } });
  // pilihan kecil hilang saat peta digeser/diklik di tempat lain atau Esc
  document.addEventListener('pointerdown', (e) => { if (!e.target.closest('#selConnPop')) scPopClose(); }, true);
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape') scPopClose(); });
  window.addEventListener('wheel', scPopClose, { passive: true });
})();
