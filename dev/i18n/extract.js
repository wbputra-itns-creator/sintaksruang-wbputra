// Mengumpulkan semua teks berbahasa Indonesia dari kode sumber (untuk kamus EN).
// Jalankan: node dev/i18n/extract.js   → dev/i18n/id_strings.json { kunci: teks }
// Kunci = sidik teks (lihat i18nHash di app0_i18n.js), jadi stabil walau urutan kode berubah.
const fs = require('fs'), path = require('path');
let acorn, walk;
try { acorn = require('acorn'); walk = require('acorn-walk'); } catch (e) {
  console.error('Perlu paket acorn: npm i -D acorn acorn-walk'); process.exit(1);
}
const SRC = path.join(__dirname, '..', 'src');
const { i18nHash, looksIndonesian } = require('./hash.js');
const out = {}, where = {};
function add(s, loc, force) {
  if (typeof s !== 'string') return;
  const t = s;
  if (!(force ? /[a-zA-Z]{2}/.test(t) && !/^[\d\s.,%×]*[a-zA-Z]?$/.test(t) : looksIndonesian(t))) return;
  const h = i18nHash(t);
  if (!out[h]) { out[h] = t; where[h] = loc; }
}
const files = fs.readdirSync(SRC).filter(f => /\.js$/.test(f) && f !== 'i18n_en.js');
for (const f of files) {
  const code = fs.readFileSync(path.join(SRC, f), 'utf8');
  const ast = acorn.parse(code, { ecmaVersion: 'latest', sourceType: 'script', locations: true, allowHashBang: true });
  // argumen RL('id', 'en') (laporan) sudah dwibahasa → dilewati
  const skip = new Set();
  walk.full(ast, node => {
    if (node.type === 'CallExpression' && node.callee.type === 'Identifier' && /^(RL|L2)$/.test(node.callee.name)) {
      walk.full(node, n => { if (n !== node) skip.add(n); });
    }
  });
  walk.full(ast, node => {
    if (skip.has(node)) return;
    if (node.type === 'Literal' && typeof node.value === 'string') add(node.value, f + ':' + node.loc.start.line);
    else if (node.type === 'TemplateLiteral') {
      let s = '';
      node.quasis.forEach((q, i) => { s += q.value.cooked; if (i < node.expressions.length) s += '{' + i + '}'; });
      add(s, f + ':' + node.loc.start.line);
    }
  });
}
// index.html + landing.html (halaman depan): teks di antara tag dan atribut yang tampil ke pengguna
const html = (fs.readFileSync(path.join(SRC, 'index.html'), 'utf8') + fs.readFileSync(path.join(SRC, 'landing.html'), 'utf8')).replace(/<script[\s\S]*?<\/script>/gi, '').replace(/<style[\s\S]*?<\/style>/gi, '');
html.replace(/>([^<>]+)</g, (m, t) => { const v = t.replace(/\s+/g, ' ').trim().replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&nbsp;/g, ' '); if (v) add(v, 'index.html', true); return m; });
html.replace(/\s(?:title|placeholder|aria-label|data-tip|alt)="([^"]*)"/g, (m, v) => { add(v.replace(/&quot;/g, '"').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&'), 'index.html@attr', true); return m; });
fs.writeFileSync(path.join(__dirname, 'id_strings.json'), JSON.stringify(out, null, 1));
fs.writeFileSync(path.join(__dirname, 'id_where.json'), JSON.stringify(where, null, 1));
console.log('teks Indonesia:', Object.keys(out).length, '· karakter:', Object.values(out).reduce((a, s) => a + s.length, 0));
