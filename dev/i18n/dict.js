// Menyusun kamus EN untuk aplikasi dari dev/i18n/id_strings.json + dev/i18n/en.tsv.
// en.tsv: satu baris per teks →  <sidik>\t<terjemahan Inggris>   (\n = baris baru, \t = tab)
//         atau templat manual   →  =<teks Indonesia {0}>\t<English {0}>
const fs = require('fs'), path = require('path');
const { i18nHash } = require('./hash.js');
const unesc = s => s.replace(/\\(n|t|\\)/g, (m, c) => (c === 'n' ? '\n' : c === 't' ? '\t' : '\\'));
const dec = s => s.replace(/&(amp|lt|gt|quot|#39|nbsp);/g, m => ({ '&amp;': '&', '&lt;': '<', '&gt;': '>', '&quot;': '"', '&#39;': "'", '&nbsp;': ' ' })[m]);
function buildDict() {
  const dir = __dirname;
  const idf = path.join(dir, 'id_strings.json'), enf = path.join(dir, 'en.tsv');
  if (!fs.existsSync(idf) || !fs.existsSync(enf)) return { data: { x: {}, r: [] }, stats: { pairs: 0, missing: 0 } };
  const ID = JSON.parse(fs.readFileSync(idf, 'utf8'));
  const pairs = [];
  let unknown = 0;
  for (const line of fs.readFileSync(enf, 'utf8').split(/\r?\n/)) {
    if (!line.trim() || line.startsWith('#')) continue;
    const tab = line.indexOf('\t'); if (tab < 0) continue;
    const k = line.slice(0, tab), en = unesc(line.slice(tab + 1));
    if (k.startsWith('=')) { pairs.push([unesc(k.slice(1)), en]); continue; }
    if (ID[k] === undefined) { unknown++; continue; }
    if (en === '=' || en === ID[k]) continue;
    pairs.push([ID[k], en]);
  }
  const x = {}, r = [], seenR = new Set();
  const addPair = (id, en) => {
    id = id.trim(); en = en.trim();
    if (!id || !/[a-zA-Z]{2}/.test(id) && !/^\{\d+\}\S*$/.test(id)) return;
    if (/\{\d+\}/.test(id)) {
      // templat; yang bunyinya sama (mis. "{0}…") tetap disimpan agar isiannya diterjemahkan
      if (id === en && !/^\{\d+\}\S*$/.test(id)) return;
      if (!seenR.has(id)) { seenR.add(id); r.push([id, en]); }
      return;
    }
    if (id === en) return;
    x[i18nHash(id)] = en;
    const norm = id.replace(/\s+/g, ' ');
    if (norm !== id) x[i18nHash(norm)] = en;
  };
  for (const [id, en] of pairs) addPair(id, en);
  // potongan teks di antara tag HTML (untuk teks yang ditempel per simpul). Potongan tidak boleh
  // menimpa teks yang punya entri sendiri (mis. menu "File" ≠ potongan "File <b>{0}</b> berisi …")
  const own = new Set(Object.values(ID).map(v => v.replace(/\s+/g, ' ').trim()));
  for (const [id] of pairs) own.add(id.replace(/\s+/g, ' ').trim());
  for (const [id, en] of pairs) {
    if (!/<[a-z\/!]/i.test(id)) continue;
    const fi = id.split(/<[^>]*>/), fe = en.split(/<[^>]*>/);
    if (fi.length !== fe.length || fi.length < 2) continue;
    fi.forEach((p, i) => {
      const a = dec(p).replace(/\s+/g, ' ').trim(), b = dec(fe[i]).replace(/\s+/g, ' ').trim();
      if (a && b && a !== b && !own.has(a) && !(i18nHash(a) in x)) addPair(a, b);
    });
  }
  const total = Object.keys(ID).length, done = new Set();
  for (const line of fs.readFileSync(enf, 'utf8').split(/\r?\n/)) { const t = line.indexOf('\t'); if (t > 0 && !line.startsWith('=')) done.add(line.slice(0, t)); }
  const missing = Object.keys(ID).filter(k => !done.has(k));
  return { data: { x, r }, stats: { pairs: pairs.length, exact: Object.keys(x).length, rules: r.length, total, missing: missing.length, unknown }, missing };
}
if (require.main === module) {
  const d = buildDict(); console.log(d.stats);
  if (process.argv[2] === '--todo') {
    const ID = JSON.parse(fs.readFileSync(path.join(__dirname, 'id_strings.json'), 'utf8')), W = JSON.parse(fs.readFileSync(path.join(__dirname, 'id_where.json'), 'utf8'));
    const esc = s => s.replace(/\\/g, '\\\\').replace(/\n/g, '\\n').replace(/\t/g, '\\t');
    const byFile = {};
    for (const k of d.missing) { const f = (W[k] || '?').split(/[:@]/)[0]; (byFile[f] = byFile[f] || []).push(k + '\t' + esc(ID[k])); }
    for (const f in byFile) fs.writeFileSync(path.join(__dirname, 'todo_' + f.replace(/\W/g, '_') + '.tsv'), byFile[f].join('\n') + '\n');
    console.log(Object.entries(byFile).map(([f, l]) => f + ':' + l.length).join(' '));
  }
}
module.exports = { buildDict };
