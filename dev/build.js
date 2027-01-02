// Menggabungkan dev/src/* menjadi satu file public/index.html (tanpa dependensi).
// Jalankan: node dev/build.js
const fs = require('fs'), path = require('path'), crypto = require('crypto');
const rd0 = f => fs.readFileSync(path.join(__dirname, 'src', f), 'utf8');
// kernel WebAssembly (dev/wasm/*.wasm, dari vgakernel.c lewat dev/wasm/build.sh) disematkan ke worker.js sebagai base64
const wasmB64 = f => fs.readFileSync(path.join(__dirname, 'wasm', f)).toString('base64');
const rd = f => f === 'worker.js'
  ? rd0(f).replace("'@@VK_WASM@@'", () => JSON.stringify(wasmB64('vgakernel.wasm'))).replace("'@@VK_WASM_SHARED@@'", () => JSON.stringify(wasmB64('vgakernel_shared.wasm')))
  : rd0(f);
let html = rd('index.html');
const { buildDict } = require('./i18n/dict.js');
const dict = buildDict();
const app = 'const I18N_DATA = ' + JSON.stringify(dict.data) + ';\n' + ['app0_i18n.js', 'app1_core.js', 'app2_view.js', 'app3_analysis.js', 'app4_ui.js', 'app5_menu.js', 'app6_attr.js', 'app7_osm.js', 'app8_model.js', 'app9_data.js', 'app10_guide.js', 'app11_info.js', 'app12_report.js', 'app13_update.js', 'app14_isoanim.js', 'app15_start.js', 'app16_anlayers.js', 'app17_jgraph.js', 'validate.js', 'app18_validate.js', 'app19_export.js', 'app20_netcheck.js', 'app21_sirkulasi.js', 'app22_log.js', 'app23_lokasi.js', 'app24_explain.js', 'app25_autosave.js', 'validasi_data.js', 'app26_validasi.js', 'app27_dxfdasar.js', 'app28_riset.js', 'app29_gob.js', 'app30_selconn.js', 'app31_benchmark.js', 'app32_presentasi.js', 'app33_banding.js', 'app34_proses.js', 'app35_vgaplus.js', 'app36_allline.js', 'app37_agenrep.js', 'app38_landing.js'].map(rd).join('\n');
html = html.replace('<!--@@LANDING@@-->', () => rd('landing.html'))   // halaman depan (landing page)
  .replace('/*@@CSS@@*/', () => rd('style.css'))
  .replace('//@@WORKER@@', () => rd('worker.js'))
  .replace('//@@GEOM@@', () => rd('geom.js') + '\n' + rd('netcheck.js') + '\n' + rd('present3d.js') + '\n' + rd('allline.js'))
  .replace('//@@APP@@', () => app);
if (/<\/script/i.test(rd('worker.js') + rd('geom.js') + rd('netcheck.js') + rd('present3d.js') + rd('allline.js') + app)) throw new Error('Ada "</script" di dalam kode JS');
// nomor build = sidik isi aplikasi (sama persis bila kode tidak berubah) → dipakai notifikasi pembaruan
const build = crypto.createHash('sha256').update(html).digest('hex').slice(0, 12);
const version = (rd('app1_core.js').match(/const APP_VERSION = '([^']+)'/) || [])[1] || '0';
html = html.replace("'@@BUILD@@'", JSON.stringify(build));
// catatan rilis singkat dari CHANGELOG.md (butir tingkat pertama versi teratas)
// catatan bahasa Inggris (untuk pop-up saat antarmuka EN) ditulis di komentar <!-- notes-en … --> di bawah judul versi
let notes = [], notesEn = [], date = '';
const bullets = t => (t.match(/^- .+$/gm) || []).map(l => l.slice(2).replace(/\*\*|\*|`/g, '').replace(/\[([^\]]+)\]\([^)]+\)/g, '$1').replace(/:$/, '').trim()).slice(0, 6);
try {
  const cl = fs.readFileSync(path.join(__dirname, '..', 'CHANGELOG.md'), 'utf8');
  const m = cl.match(/^## ([^\n]+)\n([\s\S]*?)(?=\n## |(?![\s\S]))/m);
  if (m) {
    date = m[1].replace(/^[^—-]*[—-]\s*/, '').trim();
    const en = m[2].match(/<!--\s*notes-en([\s\S]*?)-->/);
    if (en) notesEn = bullets(en[1]);
    const body = m[2].replace(/<!--[\s\S]*?-->/g, ''), subs = body.split(/^### .*$/m);
    notes = bullets(subs.length > 1 ? subs[1] : body);   // butir bagian pertama (mis. "Baru")
  }
} catch (e) { /* tanpa catatan */ }
const out = path.join(__dirname, '..', 'public', 'index.html');
fs.writeFileSync(out, html);
fs.writeFileSync(path.join(__dirname, '..', 'public', 'version.json'), JSON.stringify({ version, build, date, notes, notes_en: notesEn }, null, 2) + '\n');
console.log('public/version.json:', version, build);
console.log('kamus EN:', dict.stats.exact, 'teks,', dict.stats.rules, 'templat;', dict.stats.missing, 'dari', dict.stats.total, 'potongan teks tanpa entri sendiri (potongan sambungan yang ditangani templat, istilah teknis, atau nama file)');
console.log('public/index.html ditulis:', (html.length / 1024).toFixed(1) + ' KB');
