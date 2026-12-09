/* =====================================================================
 * LAYER ANALISIS
 * Seperti panel Index di depthmapX: setiap hasil analisis tampil sebagai layer di panel kanan.
 *   - Peta VGA, peta axial, peta segmen: satu yang tampil pada satu waktu (sama dengan tab peta).
 *     Centang = tampilkan; hilangkan centang = sembunyikan, sehingga yang tampil hanya gambar denah/OSM.
 *     Hasilnya tetap tersimpan sampai layer dihapus.
 *   - Isovist titik dan jalur isovist: lapisan atas yang bisa disembunyikan sendiri-sendiri.
 *   - Tombol × menghapus hasil analisis itu saja. Gambar denah/OSM (layer di panel 1) tidak ikut
 *     terhapus, jadi analisis berikutnya bisa langsung dijalankan dari gambar yang sama.
 * ===================================================================== */
var AN_MAPS = ['vga', 'axial', 'seg'];

function anUnit() { return S.units === 'meter' ? ' m' : S.units ? ' ' + S.units : ''; }
/* daftar layer analisis yang ada sekarang */
function anItems() {
  const it = [];
  if (S.vga && S.vga.grid) {
    const V = S.vga, done = V.attrNames && V.attrNames.length;
    it.push({ k: 'vga', name: tr('Peta VGA'), map: true,
      d: tr(`grid ${fmt(V.grid.s)}${anUnit()} · ${fmtInt(typeof countFilled === 'function' ? countFilled() : 0)} sel`) + (done ? '' : ' · ' + tr('belum dianalisis')) });
  }
  if (S.axial) it.push({ k: 'axial', name: tr('Peta axial'), map: true, stale: !!S.axial.stale, d: tr(`${fmtInt(S.axial.N || S.axial.lines.length / 4)} garis`) });
  if (S.seg) {
    const M = S.seg;
    it.push({ k: 'seg', name: tr('Peta segmen'), map: true, stale: !!M.stale,
      d: tr(`${fmtInt(M.N)} segmen`) + ' · ' + (M.src === 'axial' ? tr('dari garis axial') : tr('dari as jalan')) + (M.merge != null ? ' · ' + tr('potongan segaris digabung') : '') });
  }
  if (typeof jgValid === 'function' && jgValid() && jgVgaDone()) it.push({ k: 'jgraph', name: tr('J-graph (ruang)'), d: tr(`${JG.R.k} ruang`) + ' · ' + (JG.root >= 0 ? tr(`kedalaman maks. ${JG.G.maxDepth}`) : tr('ruang 1 belum dipilih')) });
  if (S.iso && !(IA && IA.frames && S.isoPath)) it.push({ k: 'iso', name: tr('Isovist titik'), d: tr(`luas ${fmt(S.iso.area)}${anUnit()}${S.units ? '²' : ''}`) });
  if (S.isoPath && S.isoPath.pts) it.push({ k: 'isoPath', name: tr('Jalur isovist'), d: tr(`${S.isoPath.pts.length} titik · ${fmt(IA ? IA.len : 0)}${anUnit()}`) });
  return it;
}
function anShown(k) {
  if (AN_MAPS.includes(k)) return S.active === k;
  if (k === 'iso') return !S.isoHide;
  if (k === 'isoPath') return !S.isoPathHide;
  if (k === 'jgraph') return JG.show;
  return false;
}
function anRefresh() {
  const box = $('#anList'); if (!box) return;
  const it = anItems();
  if (!it.length) {
    box.innerHTML = `<p class="muted small">${tr('Belum ada hasil analisis. Setiap analisis yang dijalankan (VGA, axial, segmen, isovist) muncul di sini sebagai layer.')}</p>`;
    return;
  }
  const rows = it.map(o => {
    const on = anShown(o.k);
    return `<div class="anrow${on ? '' : ' off'}" data-an="${o.k}">
      <label class="chk"><input type="checkbox"${on ? ' checked' : ''} title="${escapeHtml(tr(on ? 'Sembunyikan hasil ini (hasilnya tetap tersimpan)' : 'Tampilkan hasil ini di peta'))}">
      <span class="nm">${escapeHtml(o.name)}${o.stale ? ` <span class="dot" title="${escapeHtml(tr('Garis berubah — jalankan ulang analisis'))}"></span>` : ''}<small>${escapeHtml(o.d)}</small></span></label>
      <button type="button" class="del" title="${escapeHtml(tr('Hapus hasil analisis ini (gambar denah/OSM tetap ada)'))}" aria-label="${escapeHtml(tr('Hapus layer analisis'))}">×</button></div>`;
  });
  const shownMap = it.some(o => o.map && anShown(o.k));
  const note = it.some(o => o.map)
    ? `<p class="small muted annote">${shownMap ? tr('Satu peta analisis tampil pada satu waktu. Hilangkan centang untuk kembali ke gambar denah, lalu jalankan analisis berikutnya.') : tr('Semua peta analisis disembunyikan: yang tampil hanya gambar denah. Hasil tetap tersimpan; centang untuk menampilkannya lagi.')}</p>`
    : '';
  I18N.raw = true; try { box.innerHTML = rows.join('') + note; } finally { I18N.raw = false; }
}
function anToggle(k, on) {
  if (AN_MAPS.includes(k)) {
    if (on) { setActive(k); status(tr(`${anName(k)} ditampilkan.`)); }
    else if (S.active === k) { setActive('plan'); status(tr(`${anName(k)} disembunyikan; yang tampil sekarang gambar denah. Hasilnya tetap tersimpan.`)); }
  } else if (k === 'iso') { S.isoHide = !on; status(tr(on ? 'Isovist ditampilkan.' : 'Isovist disembunyikan.')); }
  else if (k === 'isoPath') { S.isoPathHide = !on; status(tr(on ? 'Jalur isovist ditampilkan.' : 'Jalur isovist disembunyikan.')); }
  else if (k === 'jgraph') { JG.show = on; if (on) { S.active = 'vga'; if (!JG_ATTRS.includes(S.disp.vga.attr)) setAttrDisplay(JG.root >= 0 ? 'J-graph Depth' : 'J-graph Room'); } status(tr(on ? 'Nomor ruang dan garis hubungan J-graph ditampilkan.' : 'Nomor ruang dan garis hubungan J-graph disembunyikan.')); }
  refreshAll();
}
function anName(k) { return tr({ vga: 'Peta VGA', axial: 'Peta axial', seg: 'Peta segmen', iso: 'Isovist titik', isoPath: 'Jalur isovist', jgraph: 'J-graph (ruang)' }[k] || k); }
async function anDelete(k) {
  if (S.busy) { toast('Masih ada proses berjalan.', 'warn'); return; }
  const o = anItems().find(x => x.k === k); if (!o) return;
  const what = {
    vga: 'Semua atribut VGA, sel yang sudah diisi, dan hasil simulasi agen ikut terhapus.',
    axial: 'Semua atribut peta axial ikut terhapus.',
    seg: 'Semua atribut peta segmen, termasuk gate dan data pengamatan yang ditempel di segmen, ikut terhapus.',
    iso: 'Isovist titik yang tampil di peta dihapus.',
    isoPath: 'Titik-titik jalur dan animasinya ikut terhapus.',
    jgraph: 'Pembagian ruang, ruang nomor 1, gabungan manual, dan atribut "J-graph …" di peta VGA ikut terhapus. Hasil VGA lainnya tetap ada.'
  }[k];
  const body = `${tr('Layer yang akan dihapus:')} <b>${escapeHtml(o.name)}</b> (${escapeHtml(o.d)}).<br>${tr(what)}<br><br>${tr('Gambar denah/OSM di panel 1 tidak ikut terhapus, jadi analisis bisa dijalankan lagi kapan saja. Tindakan ini tidak bisa dibatalkan; simpan proyek dulu bila hasilnya masih diperlukan.')}`;
  const v = await ask(tr('Hapus layer analisis'), body, [{ label: 'Batal', value: null }, { label: 'Hapus layer analisis', value: 'del', kind: 'primary' }]);
  if (!v) { toast('Layer analisis tidak dihapus.'); return; }
  anRemove(k);
  toast(tr(`${anName(k)} dihapus. Gambar denah/OSM tetap ada; pilih analisis berikutnya di panel kiri.`), 'ok', 6000);
}
/* hapus satu hasil analisis tanpa menyentuh gambar */
function anRemove(k) {
  if (AN_MAPS.includes(k)) {
    if (k === 'vga') { if (S.agents && typeof stopAgents === 'function') stopAgents(); S.agents = null; if (typeof jgClear === 'function') jgClear(true); }
    if (S.active === k) { S.active = 'plan'; S.sel.clear(); S.compare.on = false; }
    S[k] = null;
    S.disp[k] = defDisp();
    if (!$('#modelModal').hidden && typeof modelClose === 'function') modelClose();
    if (!$('#tableModal').hidden) $('#tableModal').hidden = true;
    if (typeof setScatterDefaults === 'function') setScatterDefaults(k);
    if (k === 'seg' && typeof refreshSegWeightOptions === 'function') refreshSegWeightOptions();
  } else if (k === 'iso') { S.iso = null; S.isoHide = false; }
  else if (k === 'isoPath') { if (typeof iaClear === 'function') iaClear(); S.isoPathHide = false; }
  else if (k === 'jgraph') { jgClear(true); if (!$('#jgModal').hidden) $('#jgModal').hidden = true; JG.show = true; }
  refreshAll();
}
function anInit() {
  const box = $('#anList'); if (!box) return;
  box.addEventListener('change', e => {
    const row = e.target.closest('.anrow'); if (!row || e.target.type !== 'checkbox') return;
    anToggle(row.dataset.an, e.target.checked);
  });
  box.addEventListener('click', e => {
    const b = e.target.closest('.del'); if (!b) return;
    const row = b.closest('.anrow'); if (row) anDelete(row.dataset.an);
  });
  anRefresh();
}
anInit();
