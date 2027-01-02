/* =====================================================================
 * bagian 5: baris menu (File, Edit, Tampilan, Peta, Alat, Analisis, Bantuan)
 * Semua fitur aplikasi bisa dijangkau dari sini. Item yang belum bisa
 * dipakai ditampilkan redup, tetapi tetap bisa diklik dan selalu
 * menjelaskan apa yang perlu dilakukan lebih dulu.
 * ===================================================================== */
const IS_MAC = /Mac|iPhone|iPad/.test(navigator.platform || navigator.userAgent);
const keyLabel = (k) => IS_MAC ? k.replace('Ctrl+', '⌘').replace('Shift+', '⇧').replace('Alt+', '⌥') : k;

/* ---------- aksi tambahan yang dipakai menu ---------- */
async function newProject() {
  if (S.busy) { toast('Masih ada proses berjalan.', 'warn'); return; }
  if (S.layers.length) {
    const v = await ask('Proyek baru', 'Semua layer dan hasil analisis akan dikosongkan. Simpan proyek dulu bila masih diperlukan.',
      [{ label: 'Batal', value: null }, { label: 'Simpan dulu', value: 'save' }, { label: 'Kosongkan', value: 'new', kind: 'primary' }]);
    if (v === 'save') { await saveProject(); return; }
    if (v !== 'new') { toast('Proyek tidak dikosongkan.'); return; }
  }
  resetAll(); S.fileName = ''; S.units = ''; gridUserSet = false;
  $('#scaleRow').hidden = true;
  refreshAll();
  toast('Proyek baru: silakan buka file DXF/GeoJSON, gambar dinding, atau buka contoh.', 'ok');
}
function openFileDialog(mode) {
  if (S.busy) { toast('Masih ada proses berjalan.', 'warn'); return; }
  if (mode === 'add' && !S.layers.length) { toast('Belum ada denah — file akan dibuka sebagai denah baru.'); mode = null; }
  S.importMode = mode || null;
  $('#fileInput').click();
}
function selectAll() {
  const A = S.active;
  S.sel.clear(); S.planSel.clear();
  if (A === 'plan') {
    for (const L of S.layers) if (L.visible) for (let k = 0; k < L.segs.length; k += 4) S.planSel.add(L.id + ':' + k);
    if (!S.planSel.size) { toast('Belum ada garis di denah.'); return; }
    toast(`${fmtInt(S.planSel.size)} garis dipilih. Tekan Delete untuk menghapus, Esc untuk batal.`);
  } else if (A === 'vga') {
    if (!S.vga || !S.vga.cellGrid) { toast('Jalankan VGA dulu agar sel bisa dipilih.', 'warn'); return; }
    for (let f = 0; f < S.vga.n; f++) S.sel.add(f);
    toast(`${fmtInt(S.sel.size)} sel dipilih.`);
  } else {
    const M = activeModel(); if (!M) { toast('Peta ini belum punya hasil.', 'warn'); return; }
    const N = (A === 'axial' ? M.lines : M.segs).length / 4;
    for (let i = 0; i < N; i++) S.sel.add(i);
    toast(`${fmtInt(N)} ${A === 'axial' ? 'garis' : 'segmen'} dipilih.`);
  }
  refreshSelection();
}
function clearSelection() {
  const had = S.sel.size + S.planSel.size;
  S.sel.clear(); S.planSel.clear(); refreshSelection();
  status(had ? 'Pilihan dikosongkan.' : 'Tidak ada yang sedang dipilih.');
}
function togglePanel(side) {
  const app = $('#app'), cls = side === 'left' ? 'hide-left' : 'hide-right';
  app.classList.toggle(cls);
  const shown = !app.classList.contains(cls);
  status(`Panel ${side === 'left' ? 'langkah (kiri)' : 'tampilan (kanan)'} ${shown ? 'ditampilkan' : 'disembunyikan'}.`);
  setTimeout(() => { resize(); drawLegend(); drawScatter(); }, 30);
}
function setDisp(key, val) {
  if (S.active === 'plan') { toast('Pengaturan warna berlaku untuk peta hasil (VGA, Axial, Segmen). Buka salah satunya dulu.', 'warn'); return; }
  S.disp[S.active][key] = val;
  if (S.vga) S.vga.imgKey = null;
  refreshDisplay();
}
function setAttrDisplay(name) {
  const M = activeModel();
  if (!M || !M.attrs.has(name)) return;
  S.disp[S.active].attr = name;
  if (S.vga) S.vga.imgKey = null;
  refreshDisplay(); refreshSelection();
  status('Atribut ditampilkan: ' + name);
}
function stepAttr(dir) {
  const M = activeModel();
  if (!M || !M.attrNames.length) { toast('Peta aktif belum punya atribut.', 'warn'); return; }
  const names = M.attrNames, i = names.indexOf(S.disp[S.active].attr);
  setAttrDisplay(names[(i + dir + names.length) % names.length]);
}
function toggleLayerVisible(id) {
  const L = S.layers.find(l => l.id === id); if (!L) return;
  L.visible = !L.visible;
  if (L.added && typeof pathRefreshSplits === 'function') pathRefreshSplits();   // titik belah garis sirkulasi tambahan
  geometryChanged(L.role === 'wall' ? 'wall' : L.role === 'axial' ? 'axial' : 'none');
  refreshAll();
  status(`Layer "${L.name}" ${L.visible ? 'ditampilkan' : 'disembunyikan (tidak ikut dianalisis)'}.`);
}
function setLayerRole(id, role) {
  const L = S.layers.find(l => l.id === id); if (!L || L.role === role) return;
  const before = L.role; L.role = role;
  if (L.added && typeof pathRefreshSplits === 'function') pathRefreshSplits();   // garis sirkulasi tambahan (app21)
  if (before === 'wall' || role === 'wall') geometryChanged('wall');
  if (before === 'axial' || role === 'axial') geometryChanged('axial');
  refreshAll();
  status(`Peran layer "${L.name}": ${ROLE_LABEL[role]}.`);
}
function focusInput(stepId, inputId, msg) {
  if ($('#app').classList.contains('hide-left')) togglePanel('left');
  openStep(stepId);
  const el = $('#' + inputId);
  el.scrollIntoView({ block: 'center', behavior: 'smooth' });
  setTimeout(() => { el.focus(); if (el.select) el.select(); }, 250);
  toast(msg);
}
function toggleCheck(id, label) {
  const el = $('#' + id); el.checked = !el.checked;
  el.dispatchEvent(new Event('change'));
  status(`${label}: ${el.checked ? 'aktif' : 'nonaktif'}.`);
}
function cancelRunning() {
  if (typeof BN !== 'undefined' && BN.running) { BN.cancel(); return; }
  if (S.busy) { Pool.cancel(); return; }
  if (S.agents) { stopAgents(); return; }
  toast('Tidak ada proses yang sedang berjalan.');
}
function showScatter() {
  if ($('#app').classList.contains('hide-right')) togglePanel('right');
  const card = $('#scatter').closest('.card');
  card.scrollIntoView({ block: 'center', behavior: 'smooth' });
  card.animate([{ boxShadow: '0 0 0 3px #0e7c86' }, { boxShadow: '0 0 0 0 transparent' }], { duration: 1400 });
  if (!activeModel() || !activeModel().attrNames.length) toast('Scatter plot muncul setelah analisis dijalankan (VGA, Axial, atau Segmen).', 'warn');
}
/* ---------- definisi menu ---------- */
const hasPlan = () => S.layers.length > 0;
const MENU_DEFS = [
  { label: 'File', items: () => [
    { label: 'Proyek baru', act: newProject },
    { label: 'Buka file…', key: 'Ctrl+O', act: () => openFileDialog(), hint: 'DXF, GeoJSON, TXT/CSV garis, atau proyek .srproj.json' },
    { label: 'Tambahkan layer dari file…', act: () => openFileDialog('add'), dim: !hasPlan(), hint: 'Menambahkan garis dari file lain ke denah yang sekarang' },
    { label: 'Sisipkan peta dari OpenStreetMap…', act: osmOpen, hint: 'Jalan, bangunan, sungai dari OSM + peta latar' },
    { label: 'Buka contoh', sub: [
      { label: 'Denah galeri — untuk VGA & isovist', act: () => loadSample('gallery') },
      { label: 'Jaringan jalan kota — untuk axial & segmen', act: () => loadSample('town') },
      { label: 'Denah kantor + garis axial — untuk belajar J-graph', act: () => loadSample('office') }] },
    '-',
    { label: 'Simpan proyek', key: 'Ctrl+S', act: saveProject, dim: !hasPlan() },
    { label: 'Simpan otomatis (di browser ini)', check: typeof AS !== 'undefined' && AS.on, act: () => asToggle(), hint: 'Menyimpan pekerjaan otomatis setiap ±20 detik bila ada perubahan. Data tetap di komputer Anda.' },
    { label: 'Pulihkan simpanan otomatis…', act: () => asRestore(), hint: 'Membuka pekerjaan terakhir yang tersimpan otomatis di browser ini' },
    '-',
    { label: 'Ekspor', dim: !hasPlan(), sub: () => [
      { label: 'Gambar peta (PNG, dengan legenda, skala & parameter)', act: () => hasPlan() ? exportPNG() : toast('Belum ada yang bisa diekspor.') },
      { label: 'Gambar peta tanpa teks parameter (PNG)', act: () => hasPlan() ? exportPNG({ noParams: true }) : toast('Belum ada yang bisa diekspor.'), hint: 'Untuk gambar artikel yang parameternya ditulis di keterangan gambar' },
      { label: P3L('Presentasi 3D (lapisan bertumpuk)…', '3D presentation (stacked layers)…'), act: () => p3Open(), dim: !hasPlan(), hint: P3L('Potongan kota atau bangunan dalam 3D dengan hasil analisis, untuk presentasi dan gambar artikel', 'A 3D cut of the city or building with the analysis results, for presentations and figures') },
      { label: 'Gambar peta vektor (SVG, seluruh peta + parameter)', act: () => hasPlan() ? exportSVG() : toast('Belum ada yang bisa diekspor.'), hint: 'Tetap tajam saat diperbesar; bisa diedit di Inkscape/Illustrator' },
      '-',
      { label: 'Tabel atribut + parameter analisis (CSV)', act: () => hasPlan() ? exportCSV() : toast('Belum ada yang bisa diekspor.'), dim: !(activeModel() && activeModel().attrNames.length), hint: 'Baris awal "# …" berisi parameter (grid, radius, versi)' },
      { label: 'Tabel atribut saja (CSV, tanpa baris parameter)', act: () => hasPlan() ? exportCSV({ plain: true }) : toast('Belum ada yang bisa diekspor.'), dim: !(activeModel() && activeModel().attrNames.length), hint: 'Untuk program yang tidak bisa melewati baris komentar' },
      { label: 'Scatter plot (PNG / SVG / CSV)', dim: !(activeModel() && activeModel().attrNames.length), sub: [
        { label: 'Scatter plot (PNG)', act: () => scatterExport('png') },
        { label: 'Scatter plot (SVG)', act: () => scatterExport('svg') },
        { label: 'Data scatter + R² (CSV)', act: () => scatterExport('csv') }] },
      '-',
      { label: 'Peta aktif (GeoJSON, untuk QGIS)', act: () => hasPlan() ? exportGeoJSON() : toast('Belum ada yang bisa diekspor.') },
      { label: 'Garis denah, axial & peta segmen (DXF)', act: exportDXF },
      { label: 'Gambar dasar untuk depthmapX (ZIP berisi DXF)…', act: exportDepthmapDXF, hint: 'DXF terpisah untuk VGA, axial, dan segmen + unlink + BACA_SAYA, agar analisis bisa diulang/dibandingkan di depthmapX dengan sumber data yang sama' }] },
    { label: 'Skala koordinat', dim: !hasPlan(), sub: [
      { label: 'mm → meter (× 0,001)', act: () => applyScale(0.001) },
      { label: 'cm → meter (× 0,01)', act: () => applyScale(0.01) },
      { label: 'kaki → meter (× 0,3048)', act: () => applyScale(0.3048) },
      { label: 'inci → meter (× 0,0254)', act: () => applyScale(0.0254) }] }
  ] },
  { label: 'Edit', items: () => [
    { label: 'Batalkan', key: 'Ctrl+Z', act: undo, dim: !S.undo.length },
    '-',
    { label: 'Pilih semua', key: 'Ctrl+A', act: selectAll, dim: !hasPlan() },
    { label: 'Kosongkan pilihan', key: 'Esc', act: clearSelection, dim: !(S.sel.size || S.planSel.size) },
    { label: 'Hapus garis terpilih', key: 'Delete', act: () => S.active === 'plan' ? deleteSelectedPlan() : toast('Menghapus garis hanya bisa di tab Denah.', 'warn'), dim: !(S.active === 'plan' && S.planSel.size) },
    '-',
    { label: 'Gambar dinding', key: 'W', act: () => setTool('drawWall') },
    { label: 'Gambar garis axial', key: 'A', act: () => setTool('drawAxial') },
    { label: 'Gambar garis sirkulasi (gang, setapak)', key: 'G', act: () => setTool('drawPath') },
    { label: 'Selesai menggambar', key: 'Enter', act: () => S.draft ? finishDraft() : toast('Tidak sedang menggambar.'), dim: !S.draft },
    '-',
    { label: 'Peran layer', dim: !hasPlan(), sub: () => S.layers.length ? S.layers.map(L => ({
      label: L.name, sub: ['wall', 'axial', 'ignore'].map(r => ({ label: ROLE_LABEL[r], radio: L.role === r, act: () => setLayerRole(L.id, r) }))
    })) : [{ label: '(belum ada layer)', dim: true, act: () => toast('Buka denah terlebih dahulu.') }] },
    { label: 'Hapus isian VGA', act: clearFill, dim: !countFilled() },
    { label: 'Hapus isovist', act: () => $('#btnClearIso').click(), dim: !S.iso }
  ] },
  { label: 'Tampilan', items: () => {
    const d = S.disp[S.active], res = S.active !== 'plan';
    return [
      { label: 'Paskan ke layar', key: 'Z', act: () => $('#btnFit').click() },
      { label: 'Perbesar', key: '+', act: () => { zoomAt(paneW() / 2, CH / 2, 1.25); requestDraw(); } },
      { label: 'Perkecil', key: '−', act: () => { zoomAt(paneW() / 2, CH / 2, 0.8); requestDraw(); } },
      '-',
      { label: 'Latar peta gelap', check: S.bgDark, act: () => $('#btnBg').click() },
      { label: 'Panel langkah (kiri)', check: !$('#app').classList.contains('hide-left'), act: () => togglePanel('left') },
      { label: 'Panel tampilan (kanan)', check: !$('#app').classList.contains('hide-right'), act: () => togglePanel('right') },
      { label: 'Bahasa antarmuka', sub: () => [
        { label: 'Bahasa Indonesia', radio: LANG === 'id', act: () => i18nSet('id') },
        { label: 'English', radio: LANG === 'en', act: () => i18nSet('en') }] },
      '-',
      { label: 'Skema warna', dim: !res, sub: () => Object.entries(Geo.SCHEMES).map(([k, v]) => ({ label: v.name, radio: d.scheme === k, act: () => setDisp('scheme', k) })) },
      { label: 'Klasifikasi warna', dim: !res, sub: () => [
        { label: 'Kontinu', radio: d.mode === 'continuous', act: () => setDisp('mode', 'continuous') },
        { label: 'Interval sama', radio: d.mode === 'equal', act: () => setDisp('mode', 'equal') },
        { label: 'Kuantil', radio: d.mode === 'quantile', act: () => setDisp('mode', 'quantile') },
        '-',
        ...[5, 7, 10].map(n => ({ label: n + ' kelas', radio: d.classes === n, act: () => setDisp('classes', n) }))] },
      { label: 'Balik urutan warna', check: d.invert, dim: !res, act: () => setDisp('invert', !d.invert) },
      { label: 'Rentang warna otomatis (min–maks)', check: d.auto, dim: !res, act: () => setDisp('auto', !d.auto) },
      '-',
      { label: 'Peta latar', dim: !S.geoRef, sub: () => [
        { label: 'Tampilkan peta latar', check: basemapReady(), act: () => toggleBasemap() },
        '-',
        ...Object.entries(BASEMAPS).map(([k, v]) => ({ label: v.label, radio: basemapReady() && S.basemap.src === k, act: () => setBasemapSrc(k) }))] },
      { label: 'Label nilai', check: !!d.labels, dim: !res, act: () => toggleCheck('lblChk', 'Label nilai') },
      { label: 'Sembunyikan elemen tanpa nilai', check: !!d.hideNaN, dim: !res, act: () => toggleCheck('hideNanChk', 'Sembunyikan tanpa nilai') },
      { label: 'Bandingkan berdampingan', check: S.compare.on, dim: !res, act: () => toggleCheck('cmpChk', 'Bandingkan berdampingan') },
      { label: 'Layer denah', dim: !hasPlan(), sub: () => S.layers.length ? S.layers.map(L => ({ label: `${L.name} — ${ROLE_LABEL[L.role]}`, check: L.visible, act: () => toggleLayerVisible(L.id) }))
        : [{ label: '(belum ada layer)', dim: true, act: () => toast('Buka denah terlebih dahulu.') }] }
    ];
  } },
  { label: 'Peta', items: () => {
    const M = activeModel();
    return [
      { label: 'Denah', key: '1', radio: S.active === 'plan', act: () => setActive('plan') },
      { label: 'VGA', key: '2', radio: S.active === 'vga', dim: !hasPlan(), act: () => setActive('vga') },
      { label: 'Axial', key: '3', radio: S.active === 'axial', dim: !S.axial, act: () => setActive('axial') },
      { label: 'Segmen', key: '4', radio: S.active === 'seg', dim: !S.seg, act: () => setActive('seg') },
      '-',
      { label: 'Atribut', dim: !(M && M.attrNames.length), sub: () => (M && M.attrNames.length) ? M.attrNames.map(n => ({ label: n, radio: S.disp[S.active].attr === n, act: () => setAttrDisplay(n) }))
        : [{ label: '(peta aktif belum punya atribut)', dim: true, act: () => toast('Jalankan analisis dulu, lalu buka tab hasilnya.', 'warn') }] },
      { label: 'Atribut berikutnya', key: ']', act: () => stepAttr(1), dim: !(M && M.attrNames.length) },
      { label: 'Atribut sebelumnya', key: '[', act: () => stepAttr(-1), dim: !(M && M.attrNames.length) },
      '-',
      { label: 'Scatter plot & intelligibility', act: showScatter }
    ];
  } },
  { label: 'Atribut', items: () => {
    const M = activeModel(), ok = !!(M && S.active !== 'plan' && (M !== S.vga || M.cellGrid));
    return [
      { label: 'Tambah kolom…', act: attrAdd, dim: !ok, hint: 'Attributes → Add Column' },
      { label: 'Edit kolom dengan rumus…', act: attrEdit, dim: !(ok && M.attrNames.length), hint: 'Attributes → Edit Column' },
      { label: 'Ganti nama kolom…', act: attrRename, dim: !(ok && S.disp[S.active].attr) },
      { label: 'Hapus kolom…', act: attrRemove, dim: !(ok && S.disp[S.active].attr) },
      '-',
      { label: 'Pilih dengan kueri…', act: attrQuery, dim: !ok, hint: 'Attributes → Select by Query' },
      { label: 'Kosongkan pilihan', act: () => { S.sel.clear(); refreshSelection(); requestDraw(); }, dim: !S.sel.size },
      '-',
      { label: 'Tabel data (isi / tempel dari Excel)…', act: tableOpen, dim: !ok },
      { label: 'Impor tabel CSV ke peta…', act: tableImportDialog, dim: !ok, hint: 'Gabung lewat Gate_ID, Ref, atau koordinat' },
      { label: 'Isi nilai untuk elemen terpilih…', act: upmSetValueSel, dim: !(ok && S.sel.size) },
      '-',
      { label: 'Ekspor tabel atribut (CSV)', act: () => exportCSV(), dim: !ok }
    ];
  } },
  { label: 'Alat', items: () => [
    { label: 'Pilih & geser', key: 'V', radio: S.tool === 'select', act: () => setTool('select') },
    { label: 'Geser peta', key: 'H', radio: S.tool === 'pan', act: () => setTool('pan') },
    { label: 'Isi ruang (VGA)', key: 'F', radio: S.tool === 'fill', act: () => setTool('fill') },
    { label: 'Isovist dari titik', key: 'I', radio: S.tool === 'isovist', act: () => setTool('isovist') },
    { label: 'Gambar dinding', key: 'W', radio: S.tool === 'drawWall', act: () => setTool('drawWall') },
    { label: 'Gambar garis axial', key: 'A', radio: S.tool === 'drawAxial', act: () => setTool('drawAxial') },
    { label: 'Gambar garis sirkulasi', key: 'G', radio: S.tool === 'drawPath', act: () => setTool('drawPath'), hint: 'Gang, jalan setapak, dll. yang belum ada di OSM' },
    '-',
    { label: 'Link / Unlink garis axial', radio: S.tool === 'link', act: () => setTool('link'), hint: 'Seperti alat Join/Unlink depthmapX' },
    { label: 'Hapus semua link/unlink', act: clearLinks, dim: !S.links.length },
    { label: 'Periksa & rapikan jaringan garis…', act: () => netOpen(S.active === 'seg' ? 'seg' : 'axial'), dim: !S.layers.length, hint: 'Celah, garis ganda, jembatan, kelompok terpisah' },
    { label: 'Pasang gate pengamatan', radio: S.tool === 'gate', act: () => setTool('gate'), dim: !S.seg }
  ] },
  { label: 'Analisis', items: () => {
    const V = S.vga, ready = V && V.cellIdx;
    return [
      { label: 'VGA — graf visibilitas', sub: () => [
        { label: 'Ukuran sel grid…', act: () => focusInput('stepVGA', 'gridSize', 'Ketik ukuran sel (mis. 0,5) lalu tekan Enter.') },
        { label: 'Isi ruang', key: 'F', act: () => setTool('fill') },
        { label: 'Hapus isian', act: clearFill, dim: !countFilled() },
        '-',
        { label: 'Hitung ukuran global (integrasi)', check: $('#vgaGlobal').checked, act: () => toggleCheck('vgaGlobal', 'Ukuran global VGA') },
        { label: 'Radius VGA…', act: () => focusInput('stepVGA', 'vgaRadius', 'Ketik radius (n = global, mis. 3 untuk lokal).') },
        { label: 'Hitung ukuran lokal (clustering, control)', check: $('#vgaLocal').checked, act: () => toggleCheck('vgaLocal', 'Ukuran lokal VGA') },
        { label: 'Hitung Through Vision', check: $('#vgaThru').checked, act: () => toggleCheck('vgaThru', 'Through Vision') },
        { label: 'Hitung properti isovist', check: $('#vgaIso').checked, act: () => toggleCheck('vgaIso', 'Properti isovist') },
        '-',
        { label: 'Jalankan VGA', act: () => { openStep('stepVGA'); return runVGA(); }, dim: !countFilled() },
        '-',
        { label: 'Visual step depth dari pilihan', act: () => vgaStepDepth('visual'), dim: !(ready && S.sel.size && S.active === 'vga') },
        { label: 'Metric step depth dari pilihan', act: () => vgaStepDepth('metric'), dim: !(ready && S.sel.size && S.active === 'vga') },
        { label: 'Angular step depth dari pilihan', act: () => vgaStepDepth('angular'), dim: !(ready && S.sel.size && S.active === 'vga') }] },
      { label: 'Dari denah ke J-graph (langkah demi langkah)…', act: () => ppOpen(), hint: 'Melihat bagaimana denah dibaca menjadi garis, simpul dan hubungan, lalu J-graph' },
      { label: 'Lembar perbandingan denah…', act: () => bdOpen(), hint: 'Menyandingkan beberapa denah: convex map, J-graph, dan peta VGA dalam satu gambar' },
      { label: 'Isovist dari titik', key: 'I', act: () => setTool('isovist') },
      { label: 'Animasi isovist (jalur)', sub: () => [
        { label: 'Buat jalur (titik awal → jelajah → akhir)', key: 'J', act: iaStart, dim: !segsByRole('wall').length },
        { label: IA.playing ? 'Jeda animasi' : 'Putar animasi', act: iaPlay, dim: !IA.frames },
        { label: 'Simpan GIF…', act: iaGif, dim: !IA.frames },
        { label: 'Unduh data CSV setiap bingkai', act: iaCSV, dim: !IA.frames },
        { label: 'Hapus jalur', act: iaClear, dim: !IA.frames && !IA.building }] },
      '-',
      { label: 'Axial', sub: () => [
        { label: 'Toleransi sambungan…', act: () => focusInput('stepAxial', 'axTol', 'Ketik toleransi sambungan (0 bila garis sudah saling memotong).') },
        { label: 'Radius axial…', act: () => focusInput('stepAxial', 'axRadii', 'Ketik radius dipisah koma, mis. n,3') },
        { label: 'Hitung Choice', check: $('#axChoice').checked, act: () => toggleCheck('axChoice', 'Choice axial') },
        { label: 'Choice seperti depthmapX', radio: $('#axChoiceMode').value === 'official', act: () => { $('#axChoiceMode').value = 'official'; status('Choice axial: seperti depthmapX.'); } },
        { label: 'Choice eksak (semua jalur setara)', radio: $('#axChoiceMode').value === 'exact', act: () => { $('#axChoiceMode').value = 'exact'; status('Choice axial: eksak.'); } },
        { label: 'Ukuran lokal (Control, Controllability)', check: $('#axLocal').checked, act: () => toggleCheck('axLocal', 'Ukuran lokal axial') },
        { label: 'RA, RRA, Total Depth, RA [Penn]', check: $('#axFull').checked, act: () => toggleCheck('axFull', 'Keluaran lengkap axial') },
        { label: 'Samakan dengan depthmapX 0.8.0', check: $('#axCompat').checked, act: () => toggleCheck('axCompat', 'Kompatibilitas depthmapX 0.8.0') },
        '-',
        { label: 'Link / Unlink garis…', act: () => setTool('link') },
        { label: 'Hapus semua link/unlink', act: clearLinks, dim: !S.links.length },
        '-',
        { label: 'Jalankan analisis axial', act: () => { openStep('stepAxial'); return runAxial(); } },
        { label: 'Step depth dari garis terpilih', act: axialStepDepth, dim: !(S.axial && S.active === 'axial' && S.sel.size) }] },
      { label: 'Segmen', sub: () => [
        { label: 'Sumber: garis axial', radio: $('#segSrc').value === 'axial', act: () => { $('#segSrc').value = 'axial'; $('#segSrc').dispatchEvent(new Event('change')); status('Sumber segmen: garis axial.'); } },
        { label: 'Sumber: as jalan', radio: $('#segSrc').value === 'centre', act: () => { $('#segSrc').value = 'centre'; $('#segSrc').dispatchEvent(new Event('change')); status('Sumber segmen: as jalan.'); } },
        '-',
        ...Object.entries(SEG_TYPES).map(([v, l]) => ({ label: 'Analisis ' + l.toLowerCase(), radio: $('#segType').value === v, act: () => { $('#segType').value = v; $('#segType').dispatchEvent(new Event('change')); openStep('stepSeg'); } })),
        { label: 'Tulip bins…', act: () => focusInput('stepSeg', 'segBins', 'Ketik jumlah bin tulip (4–1024).'), dim: $('#segType').value !== 'tulip' },
        { label: 'Ukuran berbobot', check: $('#segWeighted').checked, dim: $('#segType').value !== 'tulip', act: () => { toggleCheck('segWeighted', 'Ukuran berbobot'); $('#segWeighted').dispatchEvent(new Event('change')); } },
        '-',
        ...[['metric', 'Radius metrik'], ['steps', 'Radius langkah segmen'], ['angular', 'Radius sudut']].map(([v, l]) => ({ label: l, radio: $('#segRadType').value === v, act: () => { $('#segRadType').value = v; $('#segRadType').dispatchEvent(new Event('change')); } })),
        { label: 'Nilai radius…', act: () => focusInput('stepSeg', 'segRadii', 'Ketik radius dipisah koma, mis. n,400,800,1200') },
        { label: 'Hitung Choice (NACH)', check: $('#segChoice').checked, act: () => toggleCheck('segChoice', 'Choice segmen') },
        { label: 'Choice seperti depthmapX', radio: $('#segChoiceMode').value === 'official', act: () => { $('#segChoiceMode').value = 'official'; status('Choice segmen: seperti depthmapX.'); } },
        { label: 'Choice eksak (semua jalur setara)', radio: $('#segChoiceMode').value === 'exact', act: () => { $('#segChoiceMode').value = 'exact'; status('Choice segmen: eksak.'); } },
        '-',
        { label: 'Jalankan analisis segmen', act: () => { openStep('stepSeg'); return runSeg(); } },
        { label: 'Angular step depth dari pilihan', act: () => segStepDepth('angular'), dim: !(S.seg && S.active === 'seg' && S.sel.size) },
        { label: 'Topological step depth dari pilihan', act: () => segStepDepth('topological'), dim: !(S.seg && S.active === 'seg' && S.sel.size) },
        { label: 'Metric step depth dari pilihan', act: () => segStepDepth('metric'), dim: !(S.seg && S.active === 'seg' && S.sel.size) }] },
      { label: 'Model kinerja urban (UPM)', sub: () => [
        { label: 'Buka panel 10 tahap', act: () => { openStep('stepUpm'); $('#stepUpm').scrollIntoView({ block: 'start', behavior: 'smooth' }); } },
        { label: 'Pemandu langkah demi langkah', act: () => $('#upmTour').click() },
        '-',
        { label: 'Pengaturan SOP segmen (tulip, radius UCL)', act: upmPresetSOP },
        { label: 'Ambil stasiun/halte dari OSM…', act: osmStopsSelect, dim: !(S.seg && S.geoRef) },
        { label: 'Impor titik penarik (CSV/GeoJSON)…', act: () => { $('#pointsFile').value = ''; $('#pointsFile').click(); }, dim: !S.seg },
        { label: 'Jarak jalan dari pilihan (Metric Step Depth)…', act: catchmentFromSelection, dim: !S.seg },
        '-',
        { label: 'Pasang gate', act: () => setTool('gate'), dim: !S.seg },
        { label: 'Cetak lembar pengamatan', act: gateSheets, dim: !S.seg },
        { label: 'Unduh templat CSV gate', act: gateTemplateCSV, dim: !S.seg },
        { label: 'Tabel data…', act: tableOpen, dim: !S.seg },
        '-',
        { label: 'Model regresi (Fit Y by X / Fit Model)…', act: () => { if (S.seg && S.active !== 'seg') setActive('seg'); modelOpen(); } },
        { label: 'Contoh latihan UPM', act: upmSample }] },
      { label: 'Simulasi agen', sub: () => [
        { label: 'Pengaturan agen…', act: () => focusInput('stepAgent', 'agRate', 'Atur parameter agen di panel kiri, lalu klik "Jalankan agen".') },
        { label: 'Jalankan agen', act: () => { openStep('stepAgent'); return startAgents(); }, dim: !countFilled() || !!S.agents },
        { label: 'Hentikan agen', act: () => S.agents ? stopAgents() : toast('Tidak ada simulasi agen yang berjalan.'), dim: !S.agents }] },
      '-',
      { label: 'Benchmark durasi analisis…', act: () => BN.open(), hint: 'Ulangi analisis beberapa kali, lihat median dan kuartil, ekspor CSV' },
      { label: 'Batalkan proses berjalan', act: cancelRunning, dim: !(S.busy || S.agents) }
    ];
  } },
  { label: 'Laporan', items: () => [
    { label: 'Cetak laporan (A4)…', key: 'Ctrl+P', act: reportOpen, dim: !reportAvailable(), hint: 'Peta, rumus, algoritma, scatter, data, validasi, pembahasan metode, dan kesimpulan setiap analisis' },
    { label: 'Unduh laporan (HTML)', act: reportQuickDownload, dim: !reportAvailable(), hint: 'Buka di browser lalu cetak / simpan PDF A4' },
    '-',
    { label: P3L('Presentasi 3D (lapisan bertumpuk)…', '3D presentation (stacked layers)…'), act: () => p3Open(), dim: !hasPlan(), hint: P3L('Potongan kota atau bangunan dalam 3D dengan hasil analisis, untuk presentasi dan gambar artikel', 'A 3D cut of the city or building with the analysis results, for presentations and figures') },
    '-',
    { label: 'Kesimpulan analisis aktif', act: () => { const c = $('#conclCard'); if (!c) return; if ($('#app').classList.contains('hide-right')) togglePanel('right'); c.scrollIntoView({ behavior: 'smooth', block: 'center' }); c.classList.add('flash'); setTimeout(() => c.classList.remove('flash'), 1400); } }
  ] },
  { label: 'Bantuan', items: () => [
    { label: 'Mulai di sini: mau menganalisis apa?', act: goalWizard },
    { label: 'Halaman depan SintaksRuang', act: () => lpShow(), hint: 'Halaman pembuka: ringkasan fitur, bukti validasi, cara kerja, dan tanya-jawab' },
    '-',
    { label: 'Panduan mulai cepat', key: 'F1', act: () => showHelp('mulai') },
    { label: 'Tutorial UCL (urban & bangunan)', act: () => showHelp('tutorial') },
    { label: 'Model kinerja urban (UPM) — SOP', act: () => showHelp('upm') },
    { label: 'Sorot langkah berikutnya (oranye)', check: COACH.on, act: coachToggle },
    { label: 'Pemandu: analisis spasial kota', act: () => tourStart('urban') },
    { label: 'Pemandu: analisis spasial bangunan (VGA)', act: () => tourStart('building') },
    { label: 'Pemandu: model kinerja urban (UPM)', act: () => $('#upmTour').click() },
    { label: 'Panduan VGA', act: () => showHelp('vga') },
    { label: 'Panduan axial', act: () => showHelp('axial') },
    { label: 'Panduan segmen', act: () => showHelp('segmen') },
    { label: P3L('Panduan Presentasi 3D', '3D presentation guide'), act: () => showHelp('presentasi') },
    { label: 'Kamus ukuran & rumus', act: () => showHelp('ukuran') },
    { label: 'Menyiapkan file DXF', act: () => showHelp('dxf') },
    { label: 'Pintasan papan ketik', act: () => showHelp('pintasan') },
    { label: VL('Validasi dengan depthmapX (hasil & uji ulang)', 'Validation against depthmapX (results & re-run)'), act: () => showHelp('validasi'), hint: VL('Tabel selisih per kolom vs depthmapXcli 0.8.0/0.10.0, toleransi, penyebab selisih, dan uji ulang langsung di browser ini', 'Per-column differences vs depthmapXcli 0.8.0/0.10.0, tolerances, causes, and a live re-test in this browser') },
    { label: RSL('Kuesioner & tes penelitian (pre/post-test, SUS)…', 'Research questionnaire & tests (pre/post-test, SUS)…'), act: () => showHelp('riset'), hint: RSL('Buat kode peserta anonim lalu buka Google Form pre-test, post-test, atau SUS dengan kode sudah terisi', 'Make an anonymous participant code, then open the pre-test, post-test or SUS Google Form with the code filled in') },
    '-',
    { label: 'Benchmark durasi analisis…', act: () => BN.open(), hint: 'Ulangi analisis beberapa kali, lihat median dan kuartil, ekspor CSV' },
    { label: 'Log aplikasi (perintah & durasi)…', act: () => ALOG.open(), hint: 'Riwayat perintah: tanggal, jam mulai, durasi HH:MM:SS, status; ekspor CSV/JSON' },
    { label: 'Periksa pembaruan', act: () => updCheck(true) },
    { label: 'Tentang ' + APP_NAME, act: showAbout }
  ] }
];

/* ---------- mesin menu ---------- */
const Menu = {
  top: -1, panels: [], timer: null,
  init() {
    const bar = $('#menubar');
    bar.innerHTML = '';
    MENU_DEFS.forEach((d, i) => {
      const b = document.createElement('button');
      b.type = 'button'; b.textContent = d.label; b.setAttribute('role', 'menuitem'); b.setAttribute('aria-haspopup', 'true');
      b.addEventListener('mousedown', (e) => { e.preventDefault(); if (this.top === i) this.close(); else { this.openTop(i); } });
      b.addEventListener('mouseenter', () => { if (this.top >= 0 && this.top !== i) this.openTop(i); });
      bar.appendChild(b);
    });
    document.addEventListener('mousedown', (e) => { if (this.top >= 0 && !e.target.closest('.menupanel') && !e.target.closest('#menubar')) this.close(); });
    document.addEventListener('keydown', (e) => this.onKey(e), true);
    window.addEventListener('resize', () => this.close());
    window.addEventListener('blur', () => this.close());
  },
  openTop(i) {
    if (S.busy) { toast('Masih ada proses berjalan — menu bisa dipakai setelah selesai atau dibatalkan.', 'warn'); return; }
    this.close(true);
    this.top = i;
    const btn = $('#menubar').children[i];
    $$('#menubar > button').forEach((b, k) => b.classList.toggle('open', k === i));
    const r = btn.getBoundingClientRect();
    this.openPanel(0, MENU_DEFS[i].items(), { x: r.left, y: r.bottom + 3 });
  },
  openPanel(level, items, pos, parentRect) {
    this.closePanels(level);
    const p = document.createElement('div');
    p.className = 'menupanel'; p.setAttribute('role', 'menu');
    const list = [];
    for (const it of items) {
      if (it === '-') { const s = document.createElement('div'); s.className = 'msep'; p.appendChild(s); continue; }
      const el = document.createElement('div');
      el.className = 'mi' + (it.dim ? ' dim' : '');
      el.setAttribute('role', 'menuitem');
      const mark = it.check === true ? '✓' : it.radio === true ? '●' : '';
      el.innerHTML = `<span class="ck">${mark}</span><span class="lb"></span><span class="kb">${it.key ? keyLabel(it.key) : ''}</span><span class="ar">${it.sub ? '›' : ''}</span>`;
      el.querySelector('.lb').textContent = it.label;
      if (it.hint) el.title = it.hint;
      el._it = it; el._level = level;
      el.addEventListener('mouseenter', () => this.hover(el));
      el.addEventListener('mousedown', (e) => e.preventDefault());
      el.addEventListener('click', () => this.activate(el));
      p.appendChild(el); list.push(el);
    }
    document.body.appendChild(p);
    const w = p.offsetWidth, h = p.offsetHeight;
    let x, y;
    if (parentRect) {
      x = parentRect.right - 3; y = parentRect.top - 6;
      if (x + w > innerWidth - 4) x = Math.max(4, parentRect.left - w + 3);
    } else { x = pos.x; y = pos.y; }
    if (x + w > innerWidth - 4) x = Math.max(4, innerWidth - w - 4);
    if (y + h > innerHeight - 4) y = Math.max(4, innerHeight - h - 4);
    p.style.left = x + 'px'; p.style.top = y + 'px';
    this.panels[level] = { el: p, items: list, hl: -1 };
    return this.panels[level];
  },
  closePanels(level) { while (this.panels.length > level) { const P = this.panels.pop(); if (P) P.el.remove(); } },
  close() {
    clearTimeout(this.timer);
    this.closePanels(0); this.top = -1;
    $$('#menubar > button').forEach(b => b.classList.remove('open'));
  },
  setHl(level, idx) {
    const P = this.panels[level]; if (!P || !P.items.length) return;
    idx = (idx + P.items.length) % P.items.length;
    P.items.forEach((el, k) => el.classList.toggle('hl', k === idx)); P.hl = idx;
    P.items[idx].scrollIntoView({ block: 'nearest' });
  },
  hover(el) {
    const level = el._level, P = this.panels[level];
    this.setHl(level, P.items.indexOf(el));
    clearTimeout(this.timer);
    if (el._it.sub) this.timer = setTimeout(() => this.openSub(el), 120);
    else this.timer = setTimeout(() => this.closePanels(level + 1), 120);
  },
  openSub(el) {
    const it = el._it;
    if (this.panels[el._level + 1] && this.panels[el._level + 1].owner === el) return;
    const items = typeof it.sub === 'function' ? it.sub() : it.sub;
    const P = this.openPanel(el._level + 1, items, null, el.getBoundingClientRect());
    P.owner = el;
  },
  activate(el) {
    const it = el._it;
    if (it.sub) { this.openSub(el); this.setHl(el._level + 1, 0); return; }
    this.close();
    if (!it.act) return;
    try { const r = it.act(); if (r && typeof r.catch === 'function') r.catch(err => handleError(err)); }
    catch (err) { handleError(err); }
  },
  onKey(e) {
    if (this.top < 0) {
      if (e.key === 'F10' && $('#helpModal').hidden && $('#askModal').hidden) { e.preventDefault(); this.openTop(0); this.setHl(0, 0); }
      return;
    }
    const lvl = this.panels.length - 1, P = this.panels[lvl], n = MENU_DEFS.length;
    if (!P) return;
    switch (e.key) {
      case 'Escape': if (lvl > 0) this.closePanels(lvl); else this.close(); break;
      case 'ArrowDown': this.setHl(lvl, P.hl + 1); break;
      case 'ArrowUp': this.setHl(lvl, P.hl < 0 ? -1 : P.hl - 1); break;
      case 'ArrowRight': {
        const el = P.items[P.hl];
        if (el && el._it.sub) { this.openSub(el); this.setHl(lvl + 1, 0); }
        else { this.openTop((this.top + 1) % n); this.setHl(0, 0); }
        break;
      }
      case 'ArrowLeft':
        if (lvl > 0) this.closePanels(lvl);
        else { this.openTop((this.top - 1 + n) % n); this.setHl(0, 0); }
        break;
      case 'Enter': case ' ': { const el = P.items[P.hl]; if (el) this.activate(el); break; }
      case 'Tab': this.close(); return;
      case 'F10': this.close(); break;
      default:
        // huruf: lompat ke item yang diawali huruf itu
        if (e.key.length === 1 && !e.ctrlKey && !e.metaKey && !e.altKey) {
          const ch = e.key.toLowerCase();
          const start = P.hl + 1;
          for (let k = 0; k < P.items.length; k++) {
            const el = P.items[(start + k) % P.items.length];
            if (el._it.label.toLowerCase().startsWith(ch)) { this.setHl(lvl, (start + k) % P.items.length); break; }
          }
          break;
        }
        return;
    }
    e.preventDefault(); e.stopPropagation();
  }
};
Menu.init();
