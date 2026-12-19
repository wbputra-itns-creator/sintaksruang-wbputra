/* =====================================================================
 * 1.20.0 — EKSPOR GAMBAR DASAR UNTUK depthmapX (paket ZIP)
 *
 * Tujuan: pengguna bisa mengulang atau membandingkan analisis di depthmapX dengan SUMBER DATA YANG SAMA
 * persis. depthmapX (Import → DXF) memasukkan semua layer DXF ke satu "drawing", lalu
 * "Convert drawing map" memakai semua layer yang tampil. Karena itu paket berisi beberapa DXF terpisah,
 * masing-masing hanya berisi garis untuk satu jenis analisis:
 *   - <nama>_semua_layer.dxf   : semua layer gambar dasar dengan nama layer asli (untuk dibuka/diatur di depthmapX GUI)
 *   - <nama>_vga_dinding.dxf   : layer berperan Dinding yang tampil (= penghalang yang dipakai VGA/isovist)
 *   - <nama>_axial.dxf         : garis axial yang dianalisis (peta axial terakhir), atau layer Axial yang tampil
 *   - <nama>_segmen.dxf        : garis peta segmen persis seperti yang dianalisis (sesudah penggabungan potongan, dsb.)
 *   - <nama>_unlinks.txt / _links.txt : unlink/link untuk depthmapXcli -m LINK -lf (dipisah tab, dengan baris judul)
 *   - BACA_SAYA.txt            : sumber data, parameter, isi tiap file, langkah depthmapX GUI dan depthmapXcli
 * Koordinat = koordinat denah di aplikasi (meter untuk OSM; titik asal = titik pusat OSM, lihat BACA_SAYA).
 * Format DXF: R12 ASCII, entitas LINE (Geo.writeDXF) — dapat dibaca depthmapX 0.8.0/0.10.0.
 * ===================================================================== */
var DXB = {
  /* CRC-32 (IEEE 802.3, polinom 0xEDB88320) untuk ZIP */
  crcT: null,
  crc(u8) {
    if (!this.crcT) { this.crcT = new Uint32Array(256); for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; this.crcT[n] = c >>> 0; } }
    let c = 0xFFFFFFFF; for (let i = 0; i < u8.length; i++) c = this.crcT[(c ^ u8[i]) & 255] ^ (c >>> 8);
    return (c ^ 0xFFFFFFFF) >>> 0;
  },
  /* ZIP tanpa kompresi (metode 0 "stored"); files = [{ name, data: string|Uint8Array }] → Blob.
     Spesifikasi: PKWARE APPNOTE.TXT 6.3 (local file header, central directory, end of central directory). */
  zip(files) {
    const enc = new TextEncoder(), parts = [], cen = [];
    const d = new Date(), dosT = (d.getHours() << 11) | (d.getMinutes() << 5) | (d.getSeconds() >> 1), dosD = ((d.getFullYear() - 1980) << 9) | ((d.getMonth() + 1) << 5) | d.getDate();
    let off = 0;
    for (const f of files) {
      const nm = enc.encode(f.name), data = typeof f.data === 'string' ? enc.encode(f.data) : f.data, crc = this.crc(data);
      const h = new DataView(new ArrayBuffer(30));
      h.setUint32(0, 0x04034b50, true); h.setUint16(4, 20, true); h.setUint16(6, 0x0800, true); h.setUint16(8, 0, true);
      h.setUint16(10, dosT, true); h.setUint16(12, dosD, true); h.setUint32(14, crc, true); h.setUint32(18, data.length, true); h.setUint32(22, data.length, true);
      h.setUint16(26, nm.length, true); h.setUint16(28, 0, true);
      parts.push(h, nm, data);
      const c = new DataView(new ArrayBuffer(46));
      c.setUint32(0, 0x02014b50, true); c.setUint16(4, 20, true); c.setUint16(6, 20, true); c.setUint16(8, 0x0800, true); c.setUint16(10, 0, true);
      c.setUint16(12, dosT, true); c.setUint16(14, dosD, true); c.setUint32(16, crc, true); c.setUint32(20, data.length, true); c.setUint32(24, data.length, true);
      c.setUint16(28, nm.length, true); c.setUint32(42, off, true);
      cen.push(c, nm);
      off += 30 + nm.length + data.length;
    }
    const cenSize = cen.reduce((s, x) => s + x.byteLength, 0), e = new DataView(new ArrayBuffer(22));
    e.setUint32(0, 0x06054b50, true); e.setUint16(8, files.length, true); e.setUint16(10, files.length, true); e.setUint32(12, cenSize, true); e.setUint32(16, off, true);
    return new Blob([...parts, ...cen, e], { type: 'application/zip' });
  }
};
const dxbName = n => String(n).replace(/[<>\/\\":;?*|=`]/g, '_');
const dxbRole = r => ({ wall: 'Dinding (penghalang)', axial: 'Axial / As jalan', ignore: 'Abaikan' })[r] || r;
/* isi yang tersedia untuk diekspor */
function dxbParts() {
  const wall = segsByRole('wall'), axVis = segsByRole('axial');
  const ax = S.axial && S.axial.lines && S.axial.lines.length ? { segs: S.axial.lines, from: 'peta axial terakhir' + (S.axial.stale ? ' (denah sudah berubah sesudah analisis)' : '') } : axVis.length ? { segs: axVis, from: 'layer Axial / As jalan yang tampil (belum ada analisis axial)' } : null;
  const links = (S.links || []).filter(l => l.type === 'link' && l.a && l.b), unlinks = (S.links || []).filter(l => l.type === 'unlink' && isFinite(l.x) && isFinite(l.y));
  return {
    all: S.layers.length ? { layers: S.layers.length, n: S.layers.reduce((s, L) => s + L.segs.length / 4, 0) } : null,
    wall: wall.length ? { segs: wall, n: wall.length / 4 } : null,
    axial: ax ? Object.assign(ax, { n: ax.segs.length / 4 }) : null,
    seg: S.seg && S.seg.segs && S.seg.segs.length ? { segs: S.seg.segs, n: S.seg.segs.length / 4, stale: !!S.seg.stale } : null,
    links, unlinks
  };
}
/* titik tengah garis dari kunci lineKey "x1,y1;x2,y2" (titik yang pasti terletak pada garis itu) */
function dxbMid(key) { const p = key.split(';').map(s => s.split(',').map(Number)); return [(p[0][0] + p[1][0]) / 2, (p[0][1] + p[1][1]) / 2]; }
const dxbF = v => (Math.round(v * 1e6) / 1e6).toString();
/* teks BACA_SAYA.txt: asal data dan cara memakainya di depthmapX */
function dxbReadme(base, P, files) {
  const plain = s => String(s).replace(/<[^>]+>/g, '').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&').replace(/&nbsp;/g, ' ');
  const L = [], osm = typeof rpLastRun === 'function' ? rpLastRun('osm') : null;
  L.push(`GAMBAR DASAR UNTUK depthmapX — ${APP_NAME} ${APP_VERSION} (build ${APP_BUILD}) · ${EXP_URL}`);
  L.push(`Diekspor: ${new Date().toLocaleString('id-ID')}`, '');
  L.push('SUMBER DATA');
  L.push(`- File/sumber denah: ${S.fileName || '(digambar di aplikasi)'}; satuan: ${S.units || 'tidak ditentukan'}`);
  if (osm) {
    L.push(`- OpenStreetMap (© kontributor OpenStreetMap, lisensi ODbL), diunduh ${new Date(osm.time).toLocaleString('id-ID')}`);
    L.push(`  pusat lintang ${(+osm.center[1]).toFixed(6)}, bujur ${(+osm.center[0]).toFixed(6)}; kotak ${osm.width} × ${osm.width} m` + (osm.tiles > 1 ? `; diunduh bertahap ${osm.tiles} petak ±${Math.round(osm.tileM)} m` : '') + `; data: ${(osm.cats || []).join(', ')}`);
    if (osm.gob) L.push(`- ${gobSourceText(osm.gob, false)}`, '  Bila berkas DXF berisi layer GOOGLE_BANGUNAN dibagikan ulang, cantumkan atribusi di atas dan bagikan dengan lisensi ODbL.');
  }
  if (S.geoRef) {
    L.push(`- Koordinat dalam METER, proyeksi ekuirektangular lokal: titik (0, 0) = lintang ${S.geoRef.origin[1].toFixed(7)}, bujur ${S.geoRef.origin[0].toFixed(7)};`);
    L.push('  x = (bujur − bujur0) · π/180 · 6.371.008,8 · cos(lintang0), y = (lintang − lintang0) · π/180 · 6.371.008,8.');
  } else L.push('- Koordinat sama persis dengan koordinat denah di aplikasi.');
  L.push('', 'LAYER GAMBAR DASAR (nama → peran di aplikasi, jumlah garis, tampil)');
  for (const Ly of S.layers) L.push(`- ${dxbName(Ly.name)} → ${dxbRole(Ly.role)}, ${fmtInt(Ly.segs.length / 4)} garis, ${Ly.visible ? 'tampil' : 'tersembunyi'}${Ly.level ? ', level ' + Ly.level : ''}`);
  L.push('', 'ISI PAKET');
  for (const f of files) L.push(`- ${f.name}: ${f.desc}`);
  L.push('', 'MEMBUKA DI depthmapX (GUI 0.8.0 / 0.10.0)');
  L.push('1. File → New, lalu Map → Import → pilih file DXF yang sesuai dengan analisis.');
  L.push('   Gunakan satu DXF per analisis: depthmapX memakai SEMUA layer yang tampil saat Convert.');
  if (P.wall) L.push(`2. VGA: buka ${base}_vga_dinding.dxf → Tools → Visibility → Set Grid (ukuran sel sama dengan di aplikasi) → Fill (klik titik isi yang sama) → Make Visibility Graph → Run Visibility Graph Analysis.`);
  if (P.axial) L.push(`3. Axial: buka ${base}_axial.dxf → Map → Convert Drawing Map → New map type: Axial Map → Tools → Axial/Convex/Pesh → Run Graph Analysis (radius sama, mis. n,3).` + (P.unlinks.length || P.links.length ? ' Pasang unlink/link sesuai file _unlinks/_links (atau lewat depthmapXcli di bawah).' : ''));
  if (P.seg) L.push(`4. Segmen: buka ${base}_segmen.dxf → Map → Convert Drawing Map → New map type: Segment Map → Tools → Segment → Run Angular Segment Analysis (Tulip bins, radius, choice sama).`);
  // perintah depthmapXcli memakai pengaturan analisis terakhir di aplikasi (bila ada)
  const lastRun = t => (S.runs || []).filter(r => r.type === t).pop();
  const rad = r => (r && Array.isArray(r.radii) && r.radii.length ? r.radii : [-1]).map(v => v === -1 ? 'n' : v).join(',');
  const ra = lastRun('axial'), rs = lastRun('seg');
  const axCmd = `  depthmapXcli -m AXIAL -f ax.graph -o ax.graph -xa ${ra ? rad(ra) : 'n,3'}${!ra || ra.choice ? ' -xac' : ''}${!ra || ra.local ? ' -xal' : ''}`;
  let segCmd = '  depthmapXcli -m SEGMENT -f sg.graph -o sg.graph ';
  if (!rs || rs.at === 'tulip') segCmd += `-st tulip -stb ${rs ? rs.bins : 1024}${!rs || rs.choice ? ' -sic' : ''} -srt ${rs ? rs.rtype : 'metric'} -sr ${rs ? rad(rs) : 'n,400,800'}`;
  else segCmd += `-st ${rs.at} -sr ${rad(rs)}`;
  L.push('', ra || rs ? 'depthmapXcli (pengaturan = analisis terakhir di aplikasi)' : 'depthmapXcli (contoh; ganti radius sesuai analisis Anda)');
  if (P.wall) L.push(`  depthmapXcli -m IMPORT -f ${base}_vga_dinding.dxf -o vga.graph -if ${base}_vga_dinding.dxf`, '  # isi grid & VGA paling mudah lewat GUI (titik isi), lalu ekspor tabel atribut');
  if (P.axial) {
    L.push(`  depthmapXcli -m IMPORT -f ${base}_axial.dxf -o ax.graph -if ${base}_axial.dxf`, '  depthmapXcli -m MAPCONVERT -f ax.graph -o ax.graph -co axial -con Axial -cir');
    if (P.unlinks.length) L.push(`  depthmapXcli -m LINK -f ax.graph -o ax.graph -lmt shapegraphs -lm unlink -lf ${base}_unlinks.txt`);
    if (P.links.length) L.push(`  depthmapXcli -m LINK -f ax.graph -o ax.graph -lmt shapegraphs -lm link -lf ${base}_links.txt`);
    L.push(axCmd, '  depthmapXcli -m EXPORT -f ax.graph -o axial.csv -em shapegraph-map-csv');
  }
  if (P.seg) L.push(`  depthmapXcli -m IMPORT -f ${base}_segmen.dxf -o sg.graph -if ${base}_segmen.dxf`, '  depthmapXcli -m MAPCONVERT -f sg.graph -o sg.graph -co segment -con Segment', segCmd, '  depthmapXcli -m EXPORT -f sg.graph -o segmen.csv -em shapegraph-map-csv');
  L.push('', 'MEMBANDINGKAN HASIL');
  L.push(`- Di ${APP_NAME}: Bantuan → Validasi dengan depthmapX → "Bandingkan dengan CSV depthmapX Anda" (pilih CSV ekspor depthmapX).`);
  L.push('- Urutan baris depthmapX bisa berbeda; pencocokan dilakukan lewat koordinat garis/sel.');
  L.push('- Catatan: jembatan/terowongan OSM (layer _JEMBATAN/_TEROWONGAN) tidak membawa unlink di DXF; untuk axial gunakan file _unlinks.');
  const runs = (S.runs || []).filter(r => ['vga', 'axial', 'seg'].includes(r.type));
  if (runs.length && typeof rpSettingsText === 'function') {
    const last = {}; runs.forEach(r => { last[r.type] = r; });
    L.push('', 'PENGATURAN ANALISIS TERAKHIR DI APLIKASI (pakai yang sama di depthmapX)');
    for (const r of Object.values(last)) { let t = ''; try { t = plain(rpSettingsText(r)); } catch (e) { t = JSON.stringify(r); } L.push(`- ${typeof rpRunName === 'function' ? plain(rpRunName(r.type)) : r.type}: ${t}`); }
  }
  return L.join('\r\n') + '\r\n';
}
/* susun daftar file ZIP sesuai pilihan */
function dxbBuild(sel) {
  const P = dxbParts(), base = (S.fileName || 'sintaksruang').replace(/\.[^.]+$/, '').replace(/[^\w\- ]+/g, '').trim().replace(/\s+/g, '_') || 'sintaksruang';
  const files = [];
  if (sel.all && P.all) files.push({ name: base + '_semua_layer.dxf', data: Geo.writeDXF(S.layers.map(L => ({ name: dxbName(L.name), segs: L.segs, color: L.role === 'axial' ? 1 : L.role === 'ignore' ? 8 : 7 }))),
    desc: `semua ${P.all.layers} layer gambar dasar (${fmtInt(P.all.n)} garis) dengan nama layer asli, termasuk layer tersembunyi/Abaikan. Matikan layer yang tidak dipakai sebelum Convert.` });
  if (sel.wall && P.wall) files.push({ name: base + '_vga_dinding.dxf', data: Geo.writeDXF([{ name: 'DINDING', segs: P.wall.segs, color: 7 }]), desc: `${fmtInt(P.wall.n)} garis dinding/penghalang (layer berperan Dinding yang tampil) untuk VGA dan isovist.` });
  if (sel.axial && P.axial) {
    files.push({ name: base + '_axial.dxf', data: Geo.writeDXF([{ name: 'AXIAL', segs: P.axial.segs, color: 1 }]), desc: `${fmtInt(P.axial.n)} garis axial dari ${P.axial.from}.` });
    if (P.unlinks.length) files.push({ name: base + '_unlinks.txt', data: 'x\ty\r\n' + P.unlinks.map(l => dxbF(l.x) + '\t' + dxbF(l.y)).join('\r\n') + '\r\n', desc: `${P.unlinks.length} unlink (titik silang garis axial yang tidak tersambung), format depthmapXcli -lf.` });
    if (P.links.length) files.push({ name: base + '_links.txt', data: 'x1\ty1\tx2\ty2\r\n' + P.links.map(l => { const a = dxbMid(l.a), b = dxbMid(l.b); return [a[0], a[1], b[0], b[1]].map(dxbF).join('\t'); }).join('\r\n') + '\r\n', desc: `${P.links.length} link manual (titik tengah garis 1 → titik tengah garis 2), format depthmapXcli -lf.` });
  }
  if (sel.seg && P.seg) files.push({ name: base + '_segmen.dxf', data: Geo.writeDXF([{ name: 'PETA_SEGMEN', segs: P.seg.segs, color: 3 }]), desc: `${fmtInt(P.seg.n)} garis segmen persis seperti yang dianalisis (sesudah penggabungan potongan jalan segaris/hapus stub)${P.seg.stale ? '; denah sudah berubah sesudah analisis segmen' : ''}.` });
  if (!files.length) return null;
  files.push({ name: 'BACA_SAYA.txt', data: dxbReadme(base, P, files.slice()), desc: 'keterangan ini.' });
  return { base, files };
}
/* dialog pilihan isi paket, lalu unduh ZIP */
async function exportDepthmapDXF() {
  if (!S.layers.length) { toast('Belum ada gambar dasar. Buka denah, sisipkan peta OSM, atau buka contoh terlebih dahulu.'); return; }
  const P = dxbParts();
  const row = (id, ok, label, note) => `<label class="dxbrow${ok ? '' : ' dim'}"><input type="checkbox" id="${id}" ${ok ? 'checked' : 'disabled'}> <span><b>${label}</b><br><small class="muted">${note}</small></span></label>`;
  const html = `<p>${tr('Paket ZIP berisi DXF terpisah per analisis, supaya di depthmapX hanya garis yang tepat yang di-<i>convert</i>, beserta file BACA_SAYA berisi sumber data, parameter, dan langkah depthmapX.')}</p>` +
    row('dxbAll', !!P.all, tr('Semua layer gambar dasar'), P.all ? tr(`${P.all.layers} layer, ${fmtInt(P.all.n)} garis, nama layer asli`) : '') +
    row('dxbWall', !!P.wall, tr('Dinding untuk VGA / isovist'), P.wall ? tr(`${fmtInt(P.wall.n)} garis dari layer berperan Dinding yang tampil`) : tr('tidak ada layer Dinding yang tampil')) +
    row('dxbAx', !!P.axial, tr('Garis axial'), P.axial ? tr(`${fmtInt(P.axial.n)} garis`) + (P.unlinks.length || P.links.length ? tr(` + ${P.unlinks.length} unlink, ${P.links.length} link`) : '') : tr('tidak ada garis axial')) +
    row('dxbSeg', !!P.seg, tr('Peta segmen persis yang dianalisis'), P.seg ? tr(`${fmtInt(P.seg.n)} segmen`) : tr('jalankan analisis segmen dulu bila ingin membandingkan hasil segmen'));
  const v = await ask('Gambar dasar untuk depthmapX (DXF)', html, [{ label: 'Batal', value: null }, { label: 'Unduh ZIP', value: 'ok', kind: 'primary' }]);
  if (!v) return;
  const c = id => { const el = document.getElementById(id); return !!(el && el.checked && !el.disabled); };
  const B = dxbBuild({ all: c('dxbAll'), wall: c('dxbWall'), axial: c('dxbAx'), seg: c('dxbSeg') });
  if (!B) { toast('Pilih minimal satu isi paket.', 'warn'); return; }
  download(B.base + '_depthmapx.zip', DXB.zip(B.files), 'application/zip');
  toast(tr(`Paket depthmapX diunduh: ${B.base}_depthmapx.zip (${B.files.length} file). Baca BACA_SAYA.txt di dalamnya untuk langkah depthmapX.`), 'ok', 9000);
}
