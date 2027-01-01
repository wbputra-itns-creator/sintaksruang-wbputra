// Tahap C: bandingkan all-line / fewest-line map SintaksRuang dengan depthmapXcli.
// node cmp_allline.js <repo> <folder_kasus> <seedx> <seedy>
// folder berisi plan.dxf, all.csv, few_subsets.csv, few_minimal.csv (ekspor depthmapXcli shapegraph-map-csv)
const fs = require('fs'), path = require('path');
const [repo, dir, sx, sy] = process.argv.slice(2);
const Geo = require(path.join(repo, 'dev/src/geom.js'));
require(path.join(repo, 'dev/src/allline.js'));
const res = Geo.parseDXF(fs.readFileSync(path.join(dir, 'plan.dxf'), 'utf8'));
let segs = [];
for (const l of res.layers.values()) segs = segs.concat(Array.from(l.segs));
const walls = Geo.mergeCollinear(new Float64Array(segs), 1e-9);
const t0 = Date.now();
const A = Geo.allLineMap(walls, [+sx, +sy]);
const F = Geo.fewestLineMaps(A);
const ms = Date.now() - t0;

const readCsv = f => {
  const t = fs.readFileSync(f, 'utf8').trim().split(/\r?\n/);
  const h = t[0].split(','), ix = n => h.indexOf(n);
  return t.slice(1).map(l => { const v = l.split(',').map(Number); return [v[ix('x1')], v[ix('y1')], v[ix('x2')], v[ix('y2')]]; });
};
const toList = flat => { const o = []; for (let i = 0; i < flat.length; i += 4) o.push([flat[i], flat[i + 1], flat[i + 2], flat[i + 3]]); return o; };
// pencocokan garis: ujung tak berurutan, toleransi relatif terhadap ukuran denah
const span = (() => { let a = Infinity, b = -Infinity, c = Infinity, d = -Infinity; for (let i = 0; i < walls.length; i += 2) { a = Math.min(a, walls[i]); b = Math.max(b, walls[i]); c = Math.min(c, walls[i + 1]); d = Math.max(d, walls[i + 1]); } return Math.max(b - a, d - c); })();
const tol = 1e-6 * span;
function match(app, dmx) {
  const used = new Array(dmx.length).fill(false); let same = 0, maxd = 0; const onlyApp = [];
  for (const p of app) {
    let best = -1, bd = Infinity;
    dmx.forEach((q, j) => {
      if (used[j]) return;
      const d1 = Math.max(Math.hypot(p[0] - q[0], p[1] - q[1]), Math.hypot(p[2] - q[2], p[3] - q[3]));
      const d2 = Math.max(Math.hypot(p[0] - q[2], p[1] - q[3]), Math.hypot(p[2] - q[0], p[3] - q[1]));
      const d = Math.min(d1, d2); if (d < bd) { bd = d; best = j; }
    });
    if (best >= 0 && bd <= tol) { used[best] = true; same++; maxd = Math.max(maxd, bd); } else onlyApp.push(p.map(v => +v.toFixed(4)));
  }
  const onlyDmx = dmx.filter((q, j) => !used[j]).map(q => q.map(v => +v.toFixed(4)));
  return { app: app.length, dmx: dmx.length, same, maxd, onlyApp: onlyApp.slice(0, 6), onlyDmx: onlyDmx.slice(0, 6) };
}
const out = {
  case: path.basename(dir), walls: walls.length / 4, vertices: A.nVertex, ms, tol,
  all: match(toList(A.lines), readCsv(path.join(dir, 'all.csv'))),
  subsets: match(toList(F.subsets), readCsv(path.join(dir, 'few_subsets.csv'))),
  minimal: match(toList(F.minimal), readCsv(path.join(dir, 'few_minimal.csv'))),
};
fs.writeFileSync(path.join(dir, 'app_allline.json'), JSON.stringify({ all: toList(A.lines), subsets: toList(F.subsets), minimal: toList(F.minimal) }));
console.log(JSON.stringify(out));
