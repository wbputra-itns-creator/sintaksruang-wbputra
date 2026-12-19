// Menyusun dev/src/validasi_data.js dari docs/validasi/hasil_per_kolom_tahap_b.csv
// (tabel perbandingan per kolom SintaksRuang vs depthmapXcli, validasi Tahap B).
// Jalankan sekali bila CSV berubah: node dev/gen_validasi.js  (lalu node dev/build.js)
const fs = require('fs'), path = require('path');
const src = path.join(__dirname, '..', 'docs', 'validasi', 'hasil_per_kolom_tahap_b.csv');
const out = path.join(__dirname, 'src', 'validasi_data.js');
// pembaca CSV sederhana (mendukung tanda kutip "..." dan "" di dalamnya)
function parseCSV(t) {
  const rows = []; let row = [], cur = '', q = false;
  for (let i = 0; i < t.length; i++) {
    const c = t[i];
    if (q) { if (c === '"') { if (t[i + 1] === '"') { cur += '"'; i++; } else q = false; } else cur += c; }
    else if (c === '"') q = true;
    else if (c === ',') { row.push(cur); cur = ''; }
    else if (c === '\n' || c === '\r') { if (c === '\r' && t[i + 1] === '\n') i++; row.push(cur); cur = ''; if (row.length > 1 || row[0] !== '') rows.push(row); row = []; }
    else cur += c;
  }
  if (cur !== '' || row.length) { row.push(cur); rows.push(row); }
  return rows;
}
const rows = parseCSV(fs.readFileSync(src, 'utf8'));
const H = rows.shift(), ix = n => { const i = H.indexOf(n); if (i < 0) throw new Error('kolom ' + n + ' tidak ada'); return i; };
const num = v => (v === '' ? null : +v);
const cases = [], ckey = new Map(), data = [];
for (const r of rows) {
  const st = r[ix('status')] === 'sekarang' ? 1 : 0;
  const k = [st, r[ix('versi_diuji')], r[ix('analisis')], r[ix('data')], r[ix('csv_aplikasi')], r[ix('csv_depthmapx')]].join('|');
  if (!ckey.has(k)) {
    ckey.set(k, cases.length);
    cases.push([st, r[ix('versi_diuji')], r[ix('analisis')], r[ix('data')], r[ix('csv_aplikasi')], r[ix('csv_depthmapx')], +r[ix('cocok_lokasi')], +r[ix('hanya_aplikasi')], +r[ix('hanya_depthmapx')]]);
  }
  data.push([ckey.get(k), r[ix('kolom')], +r[ix('n')], +r[ix('identik')], +r[ix('persen_identik')], num(r[ix('selisih_abs_maks')]), num(r[ix('selisih_rel_maks')]), num(r[ix('selisih_rel_p99')]), num(r[ix('R2')])]);
}
const js = `/* =====================================================================
 * SintaksRuang — data validasi Tahap B (dibuat otomatis oleh dev/gen_validasi.js,
 * JANGAN diedit manual). Sumber: docs/validasi/hasil_per_kolom_tahap_b.csv
 *
 * VB_CASES[i] = [status (1 = versi sekarang, 0 = 1.16.0 sebelum perbaikan),
 *                versi aplikasi yang diuji, analisis, data uji, CSV aplikasi,
 *                CSV depthmapXcli, elemen cocok lokasi, hanya di aplikasi,
 *                hanya di depthmapX]
 * VB_ROWS[j]  = [indeks kasus, kolom, n, identik, % identik, selisih absolut
 *                maks., selisih relatif maks., persentil-99 selisih relatif, R²]
 * ===================================================================== */
const VB_CASES = ${JSON.stringify(cases)};
const VB_ROWS = ${JSON.stringify(data)};
`;
fs.writeFileSync(out, js);
console.log(out, cases.length, 'kasus,', data.length, 'baris,', (js.length / 1024).toFixed(1), 'KB');
