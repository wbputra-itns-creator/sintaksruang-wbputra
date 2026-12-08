// Menggabungkan dev/src/* menjadi satu file public/index.html (tanpa dependensi).
// Jalankan: node dev/build.js
const fs = require('fs'), path = require('path');
const rd = f => fs.readFileSync(path.join(__dirname, 'src', f), 'utf8');
let html = rd('index.html');
const app = ['app1_core.js', 'app2_view.js', 'app3_analysis.js', 'app4_ui.js', 'app5_menu.js', 'app6_attr.js', 'app7_osm.js', 'app8_model.js', 'app9_data.js', 'app10_guide.js', 'app11_info.js'].map(rd).join('\n');
html = html.replace('/*@@CSS@@*/', () => rd('style.css'))
  .replace('//@@WORKER@@', () => rd('worker.js'))
  .replace('//@@GEOM@@', () => rd('geom.js'))
  .replace('//@@APP@@', () => app);
if (/<\/script/i.test(rd('worker.js') + rd('geom.js') + app)) throw new Error('Ada "</script" di dalam kode JS');
const out = path.join(__dirname, '..', 'public', 'index.html');
fs.writeFileSync(out, html);
console.log('public/index.html ditulis:', (html.length / 1024).toFixed(1) + ' KB');
