/* =====================================================================
 * bagian 25: SIMPAN OTOMATIS (sejak 1.18.0)
 *
 * Pekerjaan mahasiswa (garis, isian VGA, hasil analisis, kolom data, gate,
 * model) disimpan otomatis di browser ini (IndexedDB) supaya tidak hilang
 * bila tab tertutup, browser macet, atau laptop mati. Isinya sama dengan
 * file proyek .srproj.json (projectObject di app4_ui.js).
 *
 * - Diperiksa setiap AS_EVERY ms; disimpan hanya bila ada perubahan
 *   (sidik ringkas asSignature) dan tidak ada proses yang berjalan.
 * - Juga disimpan saat tab disembunyikan/ditutup (bila ada perubahan).
 * - Saat aplikasi dibuka dan belum ada denah, aplikasi menawarkan
 *   "Pulihkan pekerjaan terakhir".
 * - Data TIDAK dikirim ke server. Hanya satu simpanan (yang terakhir) per
 *   browser; tab lain di browser yang sama menimpa simpanan yang sama.
 * - Bisa dimatikan: File → Simpan otomatis (localStorage 'sr_autosave').
 * ===================================================================== */
var AS = { on: true, db: null, lastSig: '', lastTime: null, timer: 0, saving: false, offered: false, maxBytes: 200e6 };
var AS_EVERY = 20000;

/* ---------- IndexedDB kecil: satu store "kv" ---------- */
function asDB() {
  if (AS.db) return Promise.resolve(AS.db);
  return new Promise((res, rej) => {
    if (typeof indexedDB === 'undefined') { rej(new Error('IndexedDB tidak tersedia')); return; }
    const r = indexedDB.open('sintaksruang', 1);
    r.onupgradeneeded = () => { if (!r.result.objectStoreNames.contains('kv')) r.result.createObjectStore('kv'); };
    r.onsuccess = () => { AS.db = r.result; res(AS.db); };
    r.onerror = () => rej(r.error || new Error('IndexedDB gagal dibuka'));
  });
}
function asReq(mode, fn) {
  return asDB().then(db => new Promise((res, rej) => {
    const tx = db.transaction('kv', mode), st = tx.objectStore('kv'), q = fn(st);
    tx.oncomplete = () => res(q ? q.result : undefined);
    tx.onerror = tx.onabort = () => rej(tx.error || new Error('IndexedDB gagal'));
  }));
}
var asGet = () => asReq('readonly', st => st.get('last'));
var asPut = (rec) => asReq('readwrite', st => st.put(rec, 'last'));
var asDel = () => asReq('readwrite', st => st.delete('last'));

/* ---------- sidik perubahan (murah, tanpa serialisasi) ---------- */
function asSignature() {
  if (!S.layers.length) return '';
  let segs = 0; for (const L of S.layers) segs += L.segs.length + (L.visible ? 1 : 0) + L.role.length;
  const m = M => M ? M.attrNames.length + ':' + M.attrNames.join('|').length + ':' + (M.N || M.n || 0) : '-';
  return [S.fileName, S.layers.length, segs, (S.runs || []).length, S.undo ? S.undo.length : 0, S.links.length,
    S.vga ? S.vga.version + ':' + countFilled() + ':' + m(S.vga) : '-', m(S.axial), m(S.seg),
    S.isoPath ? S.isoPath.pts.length : 0, (S.models || []).length, JSON.stringify(S.disp).length, S.active, S.locManual ? 1 : 0, typeof BD !== 'undefined' ? BD.rev : 0,
    typeof JG !== 'undefined' && JG ? JSON.stringify([JG.merges, JG.splits, JG.names, JG.rootPt]).length : 0].join('/');
}

/* ---------- simpan ---------- */
async function asSaveNow(reason) {
  if (!AS.on || AS.saving || S.busy || !S.layers.length || typeof projectObject !== 'function') return false;
  const sig = asSignature();
  if (!sig || sig === AS.lastSig) return false;
  AS.saving = true;
  try {
    const t0 = performance.now();
    const json = JSON.stringify(projectObject());
    if (json.length > AS.maxBytes) { asPill(tr('Proyek terlalu besar untuk simpan otomatis — pakai Simpan proyek')); AS.lastSig = sig; return false; }
    const rec = { time: new Date().toISOString(), version: APP_VERSION, fileName: S.fileName || '', size: json.length, json,
      summary: { layers: S.layers.length, vga: !!(S.vga && S.vga.attrNames.length), axial: !!S.axial, seg: !!S.seg } };
    await asPut(rec);
    AS.lastSig = sig; AS.lastTime = new Date(rec.time);
    asPill();
    AS.lastMs = performance.now() - t0; AS.lastReason = reason || 'interval';
    return true;
  } catch (e) {
    asPill(tr('Simpan otomatis gagal') + ': ' + (e && e.message ? e.message : e));
    return false;
  } finally { AS.saving = false; }
}
/* ---------- tanda di bilah status ---------- */
function asPill(err) {
  let p = document.getElementById('asPill');
  if (!p) {
    const bar = document.querySelector('footer.status'); if (!bar) return;
    p = document.createElement('span'); p.id = 'asPill'; p.className = 'aspill';
    const ref = document.getElementById('btnLog'); bar.insertBefore(p, ref || null);
  }
  if (!AS.on) { p.textContent = '💾 ' + tr('Simpan otomatis mati'); p.title = tr('Nyalakan di menu File → Simpan otomatis'); return; }
  if (err) { p.textContent = '💾 ⚠'; p.title = err; return; }
  if (!AS.lastTime) { p.textContent = ''; p.title = ''; return; }
  p.textContent = '💾 ' + AS.lastTime.toLocaleTimeString(LOC(), { hour: '2-digit', minute: '2-digit' });
  p.title = tr('Tersimpan otomatis di browser ini pada') + ' ' + AS.lastTime.toLocaleString(LOC()) + '. ' + tr('Pulihkan lewat File → Pulihkan simpanan otomatis.');
}

/* ---------- pulihkan ---------- */
function asDescribe(rec) {
  const t = new Date(rec.time), s = rec.summary || {};
  const parts = [s.layers ? s.layers + ' ' + tr('layer') : '', s.vga ? 'VGA' : '', s.axial ? 'Axial' : '', s.seg ? tr('Segmen') : ''].filter(Boolean).join(', ');
  return `<table class="kv small"><tr><td>${tr('File')}</td><td><b>${escapeHtml(rec.fileName || tr('(tanpa nama)'))}</b></td></tr>` +
    `<tr><td>${tr('Disimpan')}</td><td>${escapeHtml(t.toLocaleString(LOC()))}</td></tr>` +
    `<tr><td>${tr('Isi')}</td><td>${escapeHtml(parts || '–')}</td></tr>` +
    `<tr><td>${tr('Ukuran')}</td><td>${fmt(rec.size / 1048576, 1)} MB · ${tr('versi')} ${escapeHtml(rec.version || '?')}</td></tr></table>`;
}
async function asRestore(rec) {
  rec = rec || await asGet().catch(() => null);
  if (!rec || !rec.json) { toast('Belum ada simpanan otomatis di browser ini.', 'warn'); return false; }
  if (S.layers.length) {
    const c = await ask(tr('Pulihkan simpanan otomatis'), `<p>${tr('Pekerjaan yang sedang terbuka akan diganti dengan simpanan otomatis berikut. Simpan proyek dulu bila masih diperlukan.')}</p>` + asDescribe(rec),
      [{ label: tr('Batal'), value: null }, { label: tr('Pulihkan'), value: 'ok', kind: 'primary' }]);
    if (c !== 'ok') return false;
  }
  let P; try { P = JSON.parse(rec.json); } catch (e) { toast('Simpanan otomatis rusak dan tidak bisa dibaca.', 'err'); return false; }
  await loadProject(P);
  AS.lastSig = asSignature(); AS.lastTime = new Date(rec.time); asPill();
  if (typeof hideWelcome === 'function') hideWelcome();
  toast(tr('Pekerjaan dipulihkan dari simpanan otomatis') + ' (' + new Date(rec.time).toLocaleString(LOC()) + ').', 'ok', 6000);
  return true;
}
/** Saat aplikasi dibuka: tawarkan pemulihan bila ada simpanan dan belum ada denah. */
async function asOffer() {
  if (!AS.on || AS.offered) return;
  AS.offered = true;
  const rec = await asGet().catch(() => null);
  if (!rec || !rec.json || S.layers.length) return;
  const c = await ask(tr('Lanjutkan pekerjaan terakhir?'), `<p>${tr('Ada pekerjaan yang tersimpan otomatis di browser ini:')}</p>` + asDescribe(rec) +
    `<p class="small">${tr('Simpanan ini hanya ada di browser ini dan tidak dikirim ke mana pun. Untuk arsip tetap, pakai Simpan proyek (.srproj.json).')}</p>`,
    [{ label: tr('Mulai baru'), value: 'new' }, { label: tr('Pulihkan'), value: 'ok', kind: 'primary' }]);
  if (c === 'ok') await asRestore(rec);
}
/* ---------- nyala / mati ---------- */
function asToggle(on) {
  AS.on = on === undefined ? !AS.on : !!on;
  try { localStorage.setItem('sr_autosave', AS.on ? 'on' : 'off'); } catch (e) { /* abaikan */ }
  asPill();
  toast(AS.on ? 'Simpan otomatis dinyalakan.' : 'Simpan otomatis dimatikan. Simpanan terakhir tetap ada sampai ditimpa.', 'ok');
  if (AS.on) asSaveNow('toggle');
}
(function asInit() {
  try { AS.on = localStorage.getItem('sr_autosave') !== 'off'; } catch (e) { AS.on = true; }
  AS.timer = setInterval(() => { if (document.visibilityState !== 'hidden') asSaveNow('interval'); }, AS_EVERY);
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') asSaveNow('hidden'); });
  window.addEventListener('pagehide', () => { asSaveNow('pagehide'); });
  asPill(); // dibuat langsung saat mulai agar urutan teks bilah bawah tetap
  // tawaran pulihkan menunggu halaman depan ditutup dengan "Buka aplikasi" (app38)
  setTimeout(() => { asPill(); if (typeof lpAfter === 'function') lpAfter(asOffer, true); else asOffer(); }, 1200);
})();
