// Membuat file contoh DXF di public/contoh dari data contoh yang ada di aplikasi.
const fs = require('fs'), path = require('path');
const Geo = require('./src/geom.js');
const ui = fs.readFileSync(path.join(__dirname, 'src', 'app4_ui.js'), 'utf8');
eval(ui.match(/function sampleGallery\(\) \{[\s\S]*?\n\}\n/)[0]);
eval(ui.match(/function sampleTown\(\) \{[\s\S]*?\n\}\n/)[0]);
const out = (f) => path.join(__dirname, '..', 'public', 'contoh', f);
const g = sampleGallery();
const arcs = [];
const arc = (cx, cy, r, a0, a1) => { const n = 12; for (let i = 0; i < n; i++) { const t0 = a0 + (a1 - a0) * i / n, t1 = a0 + (a1 - a0) * (i + 1) / n; arcs.push(cx + r * Math.cos(t0), cy + r * Math.sin(t0), cx + r * Math.cos(t1), cy + r * Math.sin(t1)); } };
arc(14, 4, 1.5, 0, Math.PI / 2); arc(26, 4, 1.5, Math.PI / 2, Math.PI); arc(6, 10, 1.5, 0, Math.PI / 2); arc(32.5, 10, 1.5, 0, Math.PI / 2);
const gl = [...g.layers.values()].map(l => ({ name: l.name, segs: l.segs, color: l.name === 'PERABOT' ? 8 : 7 }));
gl.push({ name: 'PINTU', segs: arcs, color: 3 });
fs.writeFileSync(out('denah-galeri.dxf'), Geo.writeDXF(gl));
const t = sampleTown();
fs.writeFileSync(out('jaringan-jalan-axial.dxf'), Geo.writeDXF([...t.layers.values()].map(l => ({ name: l.name, segs: l.segs, color: 1 }))));
console.log('public/contoh/*.dxf ditulis');
