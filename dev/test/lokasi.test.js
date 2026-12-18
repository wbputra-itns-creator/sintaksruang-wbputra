// Uji koordinat lokasi untuk laporan (1.16.0): Geo.toUTM vs PROJ (pyproj 3.8, EPSG:326xx/327xx) dan Geo.dms
const Geo = require('../src/geom.js');
let fails = 0;
const ok = (c, msg) => { if (!c) { fails++; console.log('GAGAL:', msg); } else console.log('  ok', msg); };
// [bujur, lintang, zona, easting, northing] — acuan dihitung dengan pyproj.Transformer(4326 → 326zz/327zz)
const REF = [[106.827153, -6.175392, 48, 702178.1227, 9317060.2857], [109.342503, -0.02634, 49, 315536.1979, 9997087.4117],
  [110.3658, -7.7926, 49, 430075.4249, 9138577.9527], [-0.1276, 51.5072, 30, 699330.9839, 5710142.0666],
  [139.6917, 35.6895, 54, 381622.23, 3950298.9079], [10.75, 59.91, 32, 597868.3811, 6642681.5102],
  [-74.006, 40.7128, 18, 583959.3723, 4507350.9982], [115.2167, -8.65, 50, 303775.1648, 9043383.1036]];
for (const [lon, lat, z, E, N] of REF) {
  const u = Geo.toUTM(lon, lat);
  const dE = Math.abs(u.easting - E), dN = Math.abs(u.northing - N);
  ok(u.zone === z && dE < 0.001 && dN < 0.001, `UTM ${lat}, ${lon}: zona ${u.zone}${u.hemi} E ${u.easting.toFixed(3)} N ${u.northing.toFixed(3)} (selisih ${(dE * 1000).toFixed(2)} / ${(dN * 1000).toFixed(2)} mm)`);
}
ok(Geo.toUTM(106.827153, -6.175392).epsg === 32748 && Geo.toUTM(-0.1276, 51.5072).epsg === 32630, 'kode EPSG UTM');
ok(Geo.dms(-7.7926, true) === '7°47′33,36″ LS', 'DMS lintang ID: ' + Geo.dms(-7.7926, true));
ok(Geo.dms(110.3658, false, true) === '110°21′56.88″ E', 'DMS bujur EN: ' + Geo.dms(110.3658, false, true));
ok(Geo.dms(-0.02634, true, true) === '0°01′34.82″ S', 'DMS dekat khatulistiwa: ' + Geo.dms(-0.02634, true, true));
ok(Geo.dms(10.999999, false, true) === '11°00′00.00″ E', 'DMS pembulatan ke menit berikutnya: ' + Geo.dms(10.999999, false, true));
// pusat lokal ↔ lintang/bujur bolak-balik
const o = [109.342503, -0.02634], ll = Geo.localToLonLat(1234.5, -876.25, o), back = Geo.lonLatToLocal(ll[0], ll[1], o);
ok(Math.abs(back[0] - 1234.5) < 1e-6 && Math.abs(back[1] + 876.25) < 1e-6, 'proyeksi lokal bolak-balik');
if (fails) { console.log(fails + ' uji lokasi GAGAL'); process.exit(1); } else console.log('Semua uji lokasi lulus');
