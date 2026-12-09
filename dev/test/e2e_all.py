"""Uji ujung ke ujung SintaksRuang: semua fitur, bisa diulang beberapa putaran.

Persiapan (sekali):
    pip install playwright pillow
    python -m playwright install chromium        # atau pakai Chrome terpasang (lihat CHROME di bawah)

Menjalankan:
    python dev/test/serve.py 8770 1 public &      # server lokal dengan COOP/COEP (memori bersama)
    python dev/test/e2e_all.py http://127.0.0.1:8770/index.html 3   # 3 putaran
    python dev/test/e2e_all.py http://127.0.0.1:8770/index.html 1 UPM   # hanya skenario yang namanya memuat "UPM"

Permintaan ke tile.openstreetmap.org, Overpass, dan Nominatim dijawab server tiruan di dalam uji ini,
jadi uji tidak membutuhkan internet.
"""
import asyncio, json, re, io, os, sys, time, traceback, math
from urllib.parse import parse_qs, unquote_plus
from playwright.async_api import async_playwright
from PIL import Image

URL = sys.argv[1] if len(sys.argv) > 1 else 'http://127.0.0.1:8770/index.html'
REPEAT = int(sys.argv[2]) if len(sys.argv) > 2 and sys.argv[2].isdigit() else 1
ONLY = sys.argv[3] if len(sys.argv) > 3 else ''
RESULTS = []
# Chrome terpasang (opsional); kosong = Chromium bawaan Playwright
VW, VH = int(os.environ.get('VW', 1440)), int(os.environ.get('VH', 900))   # ukuran layar uji
CHROME = os.environ.get('CHROME', '/usr/bin/google-chrome' if os.path.exists('/usr/bin/google-chrome') else '')
# LANG_UI=en: jalankan skenario dengan antarmuka bahasa Inggris dan kumpulkan teks Indonesia yang belum
# diterjemahkan ke file MISS_OUT (uji cakupan kamus; pemeriksaan teks Indonesia di skenario bisa gagal)
LANG_UI = os.environ.get('LANG_UI', '')
MISS_OUT = os.environ.get('MISS_OUT', '/tmp/i18n_miss.txt')
MISS = set()
DOM = set()

def png256():
    b = io.BytesIO(); Image.new('RGB', (256, 256), (236, 232, 220)).save(b, 'PNG'); return b.getvalue()
PNG = png256()

STATION = {}
# ---- "dunia" OSM tiruan di sekitar Malioboro: jalan & bangunan dengan id tetap, sehingga hasil
#      dari beberapa petak/server bisa digabung dan dibandingkan (uji pemecahan petak & server cadangan)
C_LAT, C_LON = -7.7926, 110.3658
def _world():
    ways = []; nid = [1000]
    def node(la, lo):
        nid[0] += 1; return {'id': nid[0], 'lat': round(la, 7), 'lon': round(lo, 7)}
    for k in range(-9, 9):                         # jalan arah barat–timur, tiap 0,002° (±220 m)
        la = C_LAT + 0.001 + k * 0.002
        pts = [node(la, C_LON - 0.02 + i * 0.0005) for i in range(81)]
        ways.append({'type': 'way', 'id': 100 + k + 9, 'tags': {'highway': 'primary' if k == 0 else 'residential'}, 'nodes': pts})
    for k in range(-8, 8):                         # jalan arah utara–selatan, tiap 0,0025°
        lo = C_LON + 0.00125 + k * 0.0025
        pts = [node(C_LAT - 0.02 + i * 0.0005, lo) for i in range(81)]
        ways.append({'type': 'way', 'id': 200 + k + 8, 'tags': {'highway': 'residential'}, 'nodes': pts})
    bid = 5000
    for i in range(-9, 9):                         # satu bangunan di tengah setiap blok
        for j in range(-8, 8):
            la0 = C_LAT + 0.001 + i * 0.002 + 0.0006; lo0 = C_LON + 0.00125 + j * 0.0025 + 0.0007
            p = [node(la0, lo0), node(la0, lo0 + 0.0008), node(la0 + 0.0007, lo0 + 0.0008), node(la0 + 0.0007, lo0)]
            bid += 1; ways.append({'type': 'way', 'id': bid, 'tags': {'building': 'yes'}, 'nodes': p + [p[0]]})
    return ways
WORLD = _world()
def query_bbox(q):
    m = re.search(r'\(([-\d.]+),([-\d.]+),([-\d.]+),([-\d.]+)\)', q)
    return tuple(map(float, m.groups()))
def world_select(q):
    s, w, n, e = query_bbox(q)
    want_hw, want_b = 'highway' in q, '"building"' in q
    out = []
    for wy in WORLD:
        if ('highway' in wy['tags'] and not want_hw) or ('building' in wy['tags'] and not want_b): continue
        if any(s <= p['lat'] <= n and w <= p['lon'] <= e for p in wy['nodes']): out.append(wy)
    return out
def overpass_mock(body):
    q = unquote_plus(parse_qs(body)['data'][0])
    s, w, n, e = query_bbox(q)
    if 'node[' in q and 'way[' not in q:  # halte/stasiun
        la, lo = STATION.get('ll', ((s + n) / 2, (w + e) / 2))
        return {'elements': [{'type': 'node', 'id': 1, 'lat': la, 'lon': lo, 'tags': {'railway': 'station'}}]}
    return {'elements': [{'type': 'way', 'id': wy['id'], 'tags': wy['tags'], 'geometry': [{'lat': p['lat'], 'lon': p['lon']} for p in wy['nodes']]} for wy in world_select(q)]}
def osm_api_xml(url):
    """jawaban tiruan API OSM 0.6 /map?bbox=w,s,e,n (XML)"""
    w, s, e, n = map(float, re.search(r'bbox=([-\d.,]+)', url).group(1).split(','))
    q = f'way["highway"]({s},{w},{n},{e}); way["building"]({s},{w},{n},{e});'
    ways = world_select(q)
    nodes = {p['id']: p for wy in ways for p in wy['nodes']}
    x = ['<?xml version="1.0" encoding="UTF-8"?>', '<osm version="0.6" generator="tiruan">']
    x += [f'  <node id="{p["id"]}" visible="true" lat="{p["lat"]}" lon="{p["lon"]}"/>' for p in nodes.values()]
    for wy in ways:
        x.append(f'  <way id="{wy["id"]}" visible="true">')
        x += [f'    <nd ref="{p["id"]}"/>' for p in wy['nodes']]
        x += [f'    <tag k="{k}" v="{v}"/>' for k, v in wy['tags'].items()]
        x.append('  </way>')
    x.append('</osm>')
    return '\n'.join(x)
OVERPASS_HOSTS = ('overpass-api.de', 'z.overpass-api.de', 'lz4.overpass-api.de', 'maps.mail.ru', 'overpass.private.coffee', 'overpass.kumi.systems')
def is_overpass(url): return url.startswith('https://') and url.split('/')[2] in OVERPASS_HOSTS and 'interpreter' in url
def is_osm_api(url): return url.startswith('https://api.openstreetmap.org/api/0.6/map')

class T:
    def __init__(self, name): self.name = name; self.fail = []; self.notes = []
    def check(self, cond, msg):
        if not cond: self.fail.append(msg)
    def note(self, msg): self.notes.append(msg)

async def new_page(b):
    page = await b.new_page(viewport={'width': VW, 'height': VH})
    page.errs = []
    page.on('pageerror', lambda e: page.errs.append('pageerror: ' + str(e)))
    page.on('console', lambda m: page.errs.append('console: ' + m.text) if m.type == 'error' else None)
    page.on('dialog', lambda d: asyncio.ensure_future(d.dismiss()))
    async def h_tile(route): await route.fulfill(status=200, body=PNG, headers={'Content-Type': 'image/png', 'Access-Control-Allow-Origin': '*'})
    async def h_over(route): await route.fulfill(status=200, body=json.dumps(overpass_mock(route.request.post_data)), headers={'Content-Type': 'application/json', 'Access-Control-Allow-Origin': '*'})
    async def h_nom(route): await route.fulfill(status=200, body=json.dumps([{'display_name': 'Malioboro, Yogyakarta', 'lat': '-7.7926', 'lon': '110.3658', 'boundingbox': ['-7.7966', '-7.7886', '110.3618', '110.3698']}]), headers={'Content-Type': 'application/json', 'Access-Control-Allow-Origin': '*'})
    await page.route(re.compile(r'https://tile\.openstreetmap\.org/.*'), h_tile)
    async def h_api(route): await route.fulfill(status=200, body=osm_api_xml(route.request.url), headers={'Content-Type': 'text/xml', 'Access-Control-Allow-Origin': '*'})
    await page.route(is_overpass, h_over)
    await page.route(is_osm_api, h_api)
    await page.route(re.compile(r'https://nominatim.*'), h_nom)
    if LANG_UI: await page.add_init_script("try { localStorage.setItem('sr_lang', '%s'); } catch (e) {}" % LANG_UI)
    await page.goto(URL); await page.wait_for_timeout(500)
    if LANG_UI == 'en':
        await page.evaluate("I18N.miss = new Set(); i18nApplyStatic(); 0")
        orig_close = page.close
        async def close_and_collect(*a, **k):
            try:
                MISS.update(await page.evaluate('[...I18N.miss]'))
                # teks yang benar-benar tampil di layar (simpul teks & title yang terlihat)
                DOM.update(await page.evaluate("""(() => { const out = new Set(); const w = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
                  for (let n = w.nextNode(); n; n = w.nextNode()) { const el = n.parentElement; if (!el || /SCRIPT|STYLE/.test(el.tagName) || !el.getClientRects().length) continue; const t = n.nodeValue.trim(); if (t.length > 2) out.add(t); }
                  for (const el of document.querySelectorAll('[title],[placeholder]')) { if (!el.getClientRects().length) continue; for (const a of ['title', 'placeholder']) { const v = el.getAttribute(a); if (v) out.add(v.trim()); } }
                  return [...out]; })()"""))
            except Exception: pass
            return await orig_close(*a, **k)
        page.close = close_and_collect
    await page.evaluate("window.__dl = []; window.download = (n, t) => { window.__dl.push([n, t.length, String(t).slice(0, 400)]); }; window.__win = []; window.open = (u) => { window.__win.push(u); return {}; }; 0")
    return page

async def idle(page, t=240):
    t0 = time.time(); await page.wait_for_timeout(120)
    while time.time() - t0 < t:
        if not await page.evaluate('S.busy'): return
        await page.wait_for_timeout(120)
async def ask_ok(page, wait=250):
    await page.wait_for_selector('#askModal:not([hidden])', timeout=5000); await page.click('#askBtns .btn.primary'); await page.wait_for_timeout(wait)
async def later(page, js):  # jalankan fungsi yang menunggu dialog tanpa memblok
    await page.evaluate(f"setTimeout(() => {{ {js}; }}, 0)"); await page.wait_for_timeout(250)
async def toast_last(page):
    n = await page.locator('.toast').count()
    return (await page.locator('.toast').nth(n - 1).inner_text()) if n else ''

async def coach_upm(page, t, where):
    await page.evaluate("openStep('stepUpm')"); await page.wait_for_timeout(900)
    r = await page.evaluate("(() => { const k = UPM_STAGES.findIndex(s => !s.done()); if (k < 0) return [k, true]; const li = document.querySelectorAll('#upmList > li')[k]; return [k, !!li.querySelector('.nextstep') && li.classList.contains('next')]; })()")
    t.check(r[1], f'sorotan oranye tidak ada di tahap UPM {r[0] + 1} ({where})')
    return r[0]

# ---------------------------------------------------------------- skenario
async def sc_smoke(b, t):
    page = await new_page(b)
    iso = await page.evaluate('typeof crossOriginIsolated !== "undefined" && crossOriginIsolated')
    t.note('memori bersama aktif' if iso else 'tanpa memori bersama (tanpa COOP/COEP)')
    # sorotan awal: Buka file
    await page.wait_for_timeout(900)
    t.check(await page.evaluate("document.querySelector('#btnOpen').classList.contains('nextstep')"), 'sorotan awal tidak di tombol Buka file')
    # semua menu & submenu
    n = await page.locator('#menubar > button').count()
    for i in range(n):
        await page.locator('#menubar > button').nth(i).click(); await page.wait_for_timeout(120)
        subs = await page.locator('.menupanel').first.locator('.mi').count()
        for k in range(subs):
            it = page.locator('.menupanel').first.locator('.mi').nth(k)
            if '›' in (await it.inner_text()):
                await it.hover(); await page.wait_for_timeout(200)
        await page.keyboard.press('Escape'); await page.wait_for_timeout(80)
    # buka semua panel & klik semua tombol (i)
    await page.evaluate("document.querySelectorAll('details.step').forEach(d => d.open = true)"); await page.wait_for_timeout(300)
    ibs = await page.locator('#leftPanel .ib, #rightPanel .ib').count()
    chk0 = await page.evaluate("[...document.querySelectorAll('input[type=checkbox], input[type=radio]')].map(c => c.checked).join('')")
    t.check(ibs >= 40, f'tombol (i) terlalu sedikit: {ibs}')
    empty = 0
    for k in range(ibs):
        btn = page.locator('#leftPanel .ib, #rightPanel .ib').nth(k)
        if not await btn.is_visible(): continue
        await page.keyboard.press('Escape'); await btn.scroll_into_view_if_needed(); await btn.click(); await page.wait_for_timeout(60)
        txt = await page.evaluate("document.querySelector('#infoPop').hidden ? '' : document.querySelector('#infoBody').textContent")
        if len(txt.strip()) < 20: empty += 1
        box = await page.evaluate("(() => { const r = document.querySelector('#infoPop').getBoundingClientRect(); return [r.left, r.top, r.right, r.bottom]; })()")
        t.check(box[0] >= 0 and box[1] >= 0 and box[2] <= VW + 1 and box[3] <= VH + 1, f'popover (i) #{k} keluar layar {box}')
    t.check(empty == 0, f'{empty} tombol (i) tanpa isi')
    chk1 = await page.evaluate("[...document.querySelectorAll('input[type=checkbox], input[type=radio]')].map(c => c.checked).join('')")
    t.check(chk0 == chk1, 'klik (i) mengubah kotak centang')
    keys = await page.evaluate("[...document.querySelectorAll('.ib')].map(b => b.dataset.info).filter(k => !k.startsWith('a:') && k !== 'attr' && !INFO[k])")
    t.check(not keys, f'kunci (i) tanpa teks: {keys}')
    await page.keyboard.press('Escape')
    t.note(f'{ibs} tombol (i) diperiksa')
    # semua kunci INFO punya isi; semua atribut umum punya penjelasan
    miss = await page.evaluate("""(() => { const names = ['Connectivity','Visual Integration [HH]','Visual Integration [HH] R3','Isovist Occlusivity','Integration [HH] R3','Choice R3','T1024 Choice R800 metric','NACH R400 metric','NAIN','T1024 Choice R2 step','T1024 Integration R1.00','Angular Mean Depth R2.00','Metric Choice [SLW]','Topological Total Nodes','PT_metric_step_depth','Gate_ID','Prediksi pedmov','Residual ln(pedmov+2)','Barnsbury_Adult_0910_5min','Barnsbury_Adult_0910_hourly','Frontages','Gate Counts','Visual Clustering Coefficient'];
      return names.filter(n => /Kolom data buatan/.test(attrInfoHTML(n))); })()""")
    t.check(not miss, f'atribut tanpa penjelasan: {miss}')
    rad = await page.evaluate("[attrInfoHTML('Integration [HH] R3'), attrInfoHTML('T1024 Choice R800 metric'), attrInfoHTML('NACH')].map(h => /R3|800 m|global/.test(h))")
    t.check(all(rad), f'penjelasan radius tidak muncul {rad}')
    # bantuan semua tab
    for h in ['mulai', 'tutorial', 'upm', 'vga', 'axial', 'segmen', 'ukuran', 'dxf', 'pintasan']:
        await page.evaluate(f"showHelp('{h}')"); await page.wait_for_timeout(60)
        t.check(len(await page.inner_text('#helpBody')) > 100, f'tab bantuan {h} kosong')
    await page.evaluate("document.querySelector('#helpModal').hidden = true")
    # tooltip
    await page.hover('#segRadii'); await page.wait_for_timeout(100); await page.mouse.move(5, 5); await page.hover('#segRadii'); await page.wait_for_timeout(700)
    t.check(not await page.evaluate("document.querySelector('.tipbox').hidden"), 'tooltip tidak muncul')
    t.fail += page.errs; await page.close()

async def sc_building(b, t):
    page = await new_page(b)
    await page.evaluate("loadSample('gallery')"); await page.wait_for_timeout(600)
    await page.evaluate("openStep('stepVGA')"); await page.wait_for_timeout(900)
    t.check(await page.evaluate("document.querySelector('#btnGrid').classList.contains('nextstep') || document.querySelector('[data-tool=\"fill\"]').classList.contains('nextstep')"), 'sorotan VGA tidak di grid/isi ruang')
    await page.fill('#gridSize', '0,5'); await page.click('#btnGrid'); await page.wait_for_timeout(400)
    await page.evaluate('fillAt(20,12)'); await page.wait_for_timeout(900)
    t.check(await page.evaluate("document.querySelector('#btnRunVGA').classList.contains('nextstep')"), 'sorotan tidak pindah ke Jalankan VGA')
    await page.check('#vgaGlobal'); await page.check('#vgaLocal'); await page.check('#vgaIso')
    await page.click('#btnRunVGA'); await idle(page)
    names = await page.evaluate('S.vga.attrNames')
    for n in ['Visual Integration [HH]', 'Visual Clustering Coefficient', 'Isovist Area', 'Connectivity']:
        t.check(n in names, f'VGA tanpa kolom {n}')
    await page.wait_for_timeout(900)
    t.check(await page.evaluate("document.querySelector('#stepVGA summary > i').classList.contains('doneico')"), 'ikon VGA tidak ✔ setelah selesai')
    await page.evaluate("S.sel.clear(); S.sel.add(S.vga.cellIdx[cellAt(20, 1)]);")
    for k in ['visual', 'metric', 'angular']:
        await page.evaluate(f"vgaStepDepth('{k}')"); await idle(page)
    for n in ['Visual Step Depth', 'Metric Step Shortest-Path Length', 'Angular Step Depth']:
        t.check(await page.evaluate(f"S.vga.attrs.has('{n}')"), f'tanpa {n}')
    # jenks, label, sembunyi, berdampingan di VGA
    await page.select_option('#modeSel', 'jenks'); await page.fill('#classN', '8'); await page.press('#classN', 'Enter'); await page.wait_for_timeout(200)
    await page.check('#lblChk'); await page.check('#cmpChk'); await page.wait_for_timeout(300)
    t.check(await page.evaluate('compareActive()'), 'berdampingan VGA tidak aktif')
    await page.uncheck('#cmpChk'); await page.uncheck('#lblChk')
    # isovist titik & agen singkat
    await page.evaluate('isovistAt(20, 12)'); await page.wait_for_timeout(200)
    t.check(await page.evaluate('!!S.iso && S.iso.area > 0'), 'isovist titik gagal')
    await page.evaluate("openStep('stepAgent')"); await page.fill('#agSteps', '300'); await page.select_option('#agSpeed', '0')
    await page.click('#btnAgents')
    for _ in range(100):
        await page.wait_for_timeout(150)
        if not await page.evaluate('!!S.agents'): break
    t.check(await page.evaluate("S.vga.attrs.has('Gate Counts')"), 'agen tidak menghasilkan Gate Counts')
    # ekspor
    await page.evaluate('exportCSV()'); await idle(page); await page.evaluate('exportPNG()'); await idle(page); await page.evaluate('exportGeoJSON()'); await idle(page)
    dl = await page.evaluate('window.__dl.map(d => d[0])')
    t.check(any(x.endswith('.csv') for x in dl) and any(x.endswith('.geojson') for x in dl), f'ekspor gagal {dl}')
    t.fail += page.errs; await page.close()

async def sc_urban(b, t):
    page = await new_page(b)
    await page.evaluate("loadSample('town')"); await page.wait_for_timeout(600)
    pair = await page.evaluate('''(() => { const L = segsByRole('axial'), G = Geo.axialGraph(L, 0); const i = 5, j = G.adj[G.st[i]]; return [i, j]; })()''')
    await page.evaluate(f'''(() => {{ const L = segsByRole('axial'); setTool('link'); const mid = k => [(L[4*k]+L[4*k+2])/2 + (L[4*k+2]-L[4*k])*0.2, (L[4*k+1]+L[4*k+3])/2 + (L[4*k+3]-L[4*k+1])*0.2]; linkClick(...mid({pair[0]})); linkClick(...mid({pair[1]})); setTool('select'); }})()''')
    t.check(await page.evaluate('S.links.length') == 1, 'unlink gagal')
    await page.evaluate("openStep('stepAxial')"); await page.fill('#axRadii', 'n,3'); await page.check('#axFull'); await page.click('#btnRunAxial'); await idle(page)
    t.check(await page.evaluate("S.axial.attrs.has('Integration [HH] R3') && S.axial.attrs.has('RA [Penn]')"), 'axial tanpa kolom')
    await page.check('#axCompat'); await page.click('#btnRunAxial'); await idle(page)
    eq = await page.evaluate("(() => { const a = S.axial.attrs.get('Integration [HH]'), b = S.axial.attrs.get('Integration [P-value]'); return a.every((v, i) => !isFinite(v) || v === b[i]); })()")
    t.check(eq, 'mode 0.8.0: P-value tidak sama dengan HH'); await page.uncheck('#axCompat')
    await page.evaluate('upmPresetSOP()'); await page.click('#btnRunSeg'); await idle(page)
    t.check(await page.evaluate("S.seg.attrs.has('T1024 Choice R400 metric') && S.seg.attrs.has('NACH R800 metric')"), 'segmen SOP gagal')
    # rumus NAChRN = NACH (radius n)
    await page.click('#btnColAdd'); await page.wait_for_timeout(150)
    await page.fill('#fxName', 'NAChRN'); await page.fill('#fxExpr', 'log(value("T1024 Choice")+1)/log(value("T1024 Total Depth")+3)'); await page.click('#askBtns .btn.primary'); await page.wait_for_timeout(200)
    d = await page.evaluate("(() => { const a = S.seg.attrs.get('NAChRN'), b = S.seg.attrs.get('NACH'); let m = 0; for (let i = 0; i < a.length; i++) if (isFinite(b[i])) m = Math.max(m, Math.abs(a[i]-b[i])); return m; })()")
    t.check(d < 1e-12, f'NAChRN ≠ NACH ({d})')
    # rumus salah → pesan galat, tidak crash
    await later(page, 'attrEdit()'); await page.fill('#fxExpr', 'value("X") +'); await page.click('#askBtns .btn.primary'); await page.wait_for_timeout(200)
    t.check('Rumus' in await toast_last(page), 'rumus salah tanpa pesan')
    for typ, rad in [('angular', 'n,1,2'), ('topological', 'n'), ('metric', 'n,400')]:
        await page.select_option('#segType', typ); await page.fill('#segRadii', rad); await page.click('#btnRunSeg'); await idle(page)
    t.check(await page.evaluate("S.seg.attrs.has('Angular Mean Depth R2.00') && S.seg.attrs.has('Topological Choice') && S.seg.attrs.has('Metric Choice R400 metric') && S.seg.attrs.has('NAChRN')"), 'jenis segmen / pemakaian ulang peta gagal')
    await page.select_option('#segType', 'tulip'); await page.fill('#segRadii', 'n'); await page.fill('#segBins', '8'); await page.check('#segWeighted'); await page.click('#btnRunSeg'); await idle(page)
    t.check(await page.evaluate("S.seg.attrs.has('T8 Choice [Segment Length Wgt]')"), 'tulip 8 berbobot gagal')
    await page.uncheck('#segWeighted'); await page.fill('#segBins', '1024')
    await page.evaluate("setActive('seg'); S.sel.clear(); S.sel.add(3);")
    for k, col in [('angular', 'Angular Step Depth'), ('topological', 'Topological Step Depth'), ('metric', 'Metric Step Depth')]:
        await page.evaluate(f"segStepDepth('{k}')")
        t.check(await page.evaluate(f"S.seg.attrs.has('{col}')"), f'tanpa {col}')
    await later(page, 'attrQuery()'); await page.fill('#fxExpr', 'value("Connectivity") >= 5'); await page.click('#askBtns .btn.primary'); await page.wait_for_timeout(200)
    t.check(await page.evaluate('S.sel.size') > 0, 'kueri tidak memilih apa pun')
    await page.evaluate("S.disp.seg.attr = 'NAChRN'; refreshAll()")
    await later(page, 'attrRename()'); await page.fill('#fxName', 'NACH manual'); await page.click('#askBtns .btn.primary'); await page.wait_for_timeout(150)
    await later(page, 'attrRemove()'); await page.click('#askBtns .btn.primary'); await page.wait_for_timeout(150)
    t.check(not await page.evaluate("S.seg.attrs.has('NACH manual')"), 'hapus kolom gagal')
    t.fail += page.errs; await page.close()

async def sc_upm(b, t):
    page = await new_page(b)
    await page.evaluate("openStep('stepUpm')"); await page.click('#upmSample'); await page.wait_for_timeout(700)
    t.check(await page.evaluate("document.querySelector('#upmList > li') && document.querySelector('#upmList > li').classList.contains('next')"), 'tahap 1 tidak ditandai berikutnya')
    await page.evaluate('upmPresetSOP()'); await page.click('#btnRunSeg'); await idle(page)
    await page.evaluate("openStep('stepUpm')"); await page.wait_for_timeout(1500)
    done2 = await page.evaluate("document.querySelectorAll('#upmList > li.done').length")
    t.check(done2 >= 2, f'tahap 1–2 belum ✔ ({done2})')
    # sorotan oranye ada di kartu tahap 3
    t.check(await page.evaluate("!!document.querySelector('#upmList > li:nth-child(3) .nextstep')"), 'tidak ada sorotan di tahap 3')
    # titik penarik dari CSV (impor titik)
    await page.evaluate('''(async () => { const [x, y] = S.practice.station; const f = new File([`nama,x,y\\nStasiun,${x},${y}\\n`], 'stasiun.csv', { type: 'text/csv' }); await pointsImportFile(f); })()''')
    t.check(await page.evaluate('S.sel.size') == 1, 'impor titik tidak memilih segmen')
    await later(page, 'catchmentFromSelection()'); await ask_ok(page)
    t.check(await page.evaluate("S.seg.attrs.has('PT_metric_step_depth')"), 'tanpa PT_metric_step_depth')
    await coach_upm(page, t, 'setelah step depth')
    await page.evaluate("setTool('gate')")
    await page.evaluate('''(() => { const L = S.seg.segs, n = S.seg.N; for (let k = 0; k < 36; k++) { const i = Math.floor((k + 0.5) * n / 36); gateClick((L[4*i]+L[4*i+2])/2, (L[4*i+1]+L[4*i+3])/2); } })()''')
    t.check(await page.evaluate('gateList(S.seg).length') == 36, 'jumlah gate salah')
    # hapus satu gate dengan klik ulang lalu pasang kembali
    await page.evaluate('''(() => { const L = S.seg.segs, i = gateList(S.seg)[0]; gateClick((L[4*i]+L[4*i+2])/2, (L[4*i+1]+L[4*i+3])/2); gateClick((L[4*i]+L[4*i+2])/2, (L[4*i+1]+L[4*i+3])/2); })()''')
    t.check(await page.evaluate('gateList(S.seg).length') == 36, 'hapus/pasang ulang gate gagal')
    await later(page, 'gateSheets()'); await ask_ok(page, 900)
    t.check(await page.evaluate('window.__win.length') == 1, 'lembar pengamatan tidak dibuka')
    await page.evaluate('gateTemplateCSV()')
    tpl = await page.evaluate("window.__dl.find(d => d[0].endsWith('_gate.csv'))")
    t.check(tpl and 'Gate_ID' in tpl[2], 'templat CSV gate gagal')
    # impor CSV hitungan via Gate_ID (dengan koma desimal & titik koma)
    await page.evaluate('''(async () => { const g = gateList(S.seg).map(i => S.seg.attrs.get('Gate_ID')[i]); const rows = ['Gate_ID;Uji_0910_5min;Uji_Lebar'].concat(g.map((id, k) => `G${id};${(k % 7) + 1};${(1.5 + k / 10).toFixed(1).replace('.', ',')}`)); const f = new File([rows.join('\\n')], 'hitung.csv'); setTimeout(() => tableImportFile(f), 0); })()''')
    await page.wait_for_timeout(300); await ask_ok(page)
    imp = await page.evaluate("[getStats(S.seg,'Uji_0910_5min').n, getStats(S.seg,'Uji_Lebar').max]")
    t.check(imp[0] == 36 and abs(imp[1] - (1.5 + 35 / 10)) < 1e-9, f'impor CSV Gate_ID salah {imp}')
    await coach_upm(page, t, 'setelah gate')
    await page.evaluate('upmPracticeData()')
    await coach_upm(page, t, 'setelah data latihan')
    await page.evaluate('tableOpen()'); await page.wait_for_timeout(300)
    await page.click('#tbHourly'); await page.wait_for_timeout(200)
    await page.select_option('#tbHsrc', 'Latihan_Dewasa_0910_5min'); await page.fill('#tbHdur', '5'); await page.fill('#tbHname', 'Latihan_Dewasa_0910_hourly'); await page.click('#askBtns .btn.primary'); await page.wait_for_timeout(250)
    # ketik & tempel di tabel
    await page.evaluate("TB.cols = ['Uji_0910_5min']; tableRender()")
    inp = page.locator('#tbGrid input[data-c="0"]').first
    await inp.fill('12,5'); await inp.press('Enter'); await page.wait_for_timeout(150)
    first = await page.evaluate("S.seg.attrs.get('Uji_0910_5min')[gateList(S.seg)[0]]")
    t.check(first == 12.5, f'ketik sel tabel gagal {first}')
    await page.evaluate('''(() => { const inp = document.querySelectorAll('#tbGrid input[data-c="0"]')[1]; const dt = new DataTransfer(); dt.setData('text/plain', '7\\n8\\n9\\n'); inp.dispatchEvent(new ClipboardEvent('paste', { clipboardData: dt, bubbles: true })); })()''')
    await page.wait_for_timeout(200)
    pv = await page.evaluate("gateList(S.seg).slice(1, 4).map(i => S.seg.attrs.get('Uji_0910_5min')[i])")
    t.check(pv == [7, 8, 9], f'tempel dari spreadsheet gagal {pv}')
    await page.click('#tbDone'); await page.wait_for_timeout(200)
    await page.evaluate('upmSelectObserved()'); await later(page, 'upmExportTable()'); await idle(page)
    t.check(await page.evaluate("window.__dl.some(d => d[0].endsWith('_pedmov.csv'))"), 'ekspor tabel pedmov gagal')
    await coach_upm(page, t, 'setelah tabel pedmov')
    await page.evaluate("upmCompare(upmYCol(), 'NACH R800 metric')"); await page.wait_for_timeout(300)
    await coach_upm(page, t, 'setelah peta tematik')
    t.check(await page.evaluate("S.disp.seg.mode === 'jenks' && S.compare.on"), 'peta tematik SOP gagal')
    # model
    await page.evaluate('modelOpen()'); await page.wait_for_timeout(250)
    await page.select_option('#mdY', 'Latihan_Dewasa_0910_hourly')
    for c, tr in [('NACH R800 metric', 'none'), ('PT_metric_step_depth', 'ln1'), ('Frontages', 'none')]:
        await page.fill('#mdXq', c); await page.wait_for_timeout(80); await page.check(f'#mdXs input[data-x="{c}"]'); await page.wait_for_timeout(60)
        await page.select_option(f'#mdXs select[data-xtr="{c}"]', tr)
    await page.fill('#mdXq', '')
    await page.click('#mdFit'); await page.wait_for_timeout(300)
    r2 = await page.evaluate('MD.last.fit.r2')
    t.check(r2 > 0.5, f'R² model latihan terlalu rendah {r2}')
    t.check(await page.locator('#mdOut .ib').count() >= 4, 'hasil model tanpa tombol (i)')
    # model dengan data terlalu sedikit → pesan
    await page.click('input[name=mdRows][value=sel]'); await page.evaluate('S.sel.clear()'); await page.click('#mdFit'); await page.wait_for_timeout(200)
    t.check('baris data' in await toast_last(page), 'tanpa pesan data terlalu sedikit')
    await page.click('input[name=mdRows][value=valid]'); await page.click('#mdFit'); await page.wait_for_timeout(250)
    await page.click('#mdSaveCols'); await page.wait_for_timeout(200); await page.click('#mdSaveModel'); await page.wait_for_timeout(200)
    nanPred = await page.evaluate("getStats(S.seg, 'Prediksi Latihan_Dewasa_0910_hourly').n")
    t.check(nanPred == await page.evaluate('S.seg.N'), f'prediksi tidak untuk semua segmen ({nanPred})')
    await page.click('#mdClose')
    k = await coach_upm(page, t, 'setelah model disimpan')
    t.note(f'tahap UPM berikutnya: {k + 1}')
    # desain usulan: hapus satu garis, hitung ulang, terapkan model
    await page.evaluate("const L = S.layers.find(l => l.name === 'AXIAL_LATIHAN'); L.segs.splice(0, 4); geometryChanged('axial', true); 0")
    await page.click('#btnRunSeg'); await idle(page)
    await page.evaluate("S.sel.clear(); selectNearestSegments([S.practice.station], 80, false)")
    await later(page, 'catchmentFromSelection()'); await ask_ok(page)
    await page.evaluate("S.seg.attrs.set('Frontages', new Float64Array(S.seg.N).fill(0)); S.seg.attrNames.includes('Frontages') || S.seg.attrNames.push('Frontages'); 0")
    await later(page, 'modelApply(0)'); await ask_ok(page)
    t.check(await page.evaluate("S.seg.attrs.has('Prediksi Latihan_Dewasa_0910_hourly (usulan)')"), 'penerapan model ke usulan gagal')
    await page.evaluate("upmCompare('Prediksi Latihan_Dewasa_0910_hourly (usulan)', 'NACH R800 metric')")
    proj = await page.evaluate('''(() => { let out = null; window.download = (n, t) => { out = t; }; return saveProject().then(() => out); })()''')
    await page.evaluate('(t) => loadProject(JSON.parse(t))', proj); await idle(page)
    st = await page.evaluate("[S.models.length, S.seg.attrs.has('Prediksi Latihan_Dewasa_0910_hourly (usulan)'), S.compare.on, S.compare.attr2]")
    t.check(st[0] == 1 and st[1] and st[2] and st[3] == 'NACH R800 metric', f'muat ulang proyek kehilangan model/kolom/berdampingan {st}')
    t.fail += page.errs; await page.close()

async def sc_osm(b, t):
    page = await new_page(b)
    await page.click('#btnOsm'); await page.wait_for_timeout(500)
    # belum ada titik pusat → tombol sisipkan nonaktif dan ada petunjuk
    t.check(await page.evaluate("document.querySelector('#osmGo').disabled && /belum dipilih/.test(document.querySelector('#osmInfo').textContent)"), 'tanpa titik pusat: tombol Sisipkan tidak nonaktif')
    await page.fill('#osmQ', 'Malioboro'); await page.click('#osmSearchBtn'); await page.wait_for_timeout(600)
    # hasil pertama langsung menjadi titik pusat; kotak oranye & isian lintang/bujur terisi
    st = await page.evaluate("[OP.center && OP.center[1], document.querySelector('#osmLat').value, document.querySelector('#osmLon').value, !document.querySelector('#osmRect').hidden, document.querySelector('#osmGo').disabled]")
    t.check(st[0] and abs(st[0] + 7.7926) < 1e-6 and st[1] == '-7.792600' and st[2] == '110.365800' and st[3] and not st[4], f'hasil cari tidak menjadi titik pusat {st}')
    # kotak oranye L × L m: ukuran di layar sesuai lebar area
    for w in ['300', '2000', '1000']:
        await page.click(f'#osmWChips button[data-w="{w}"]'); await page.wait_for_timeout(150)
        sz = await page.evaluate("(() => { const bb = osmAreaBBox(); return bboxSizeM(bb); })()")
        lbl = await page.inner_text('#osmRectLbl')
        t.check(abs(sz[0] - int(w)) < 0.5 and abs(sz[1] - int(w)) < 0.5 and lbl.startswith(f'{int(w):,}'.replace(',', '.')), f'lebar {w}: kotak {sz} label {lbl}')
        box = await page.evaluate("(() => { const m = document.querySelector('#osmMap').getBoundingClientRect(), r = document.querySelector('#osmRect').getBoundingClientRect(); return [r.left >= m.left - 1, r.top >= m.top - 1, r.right <= m.right + 1, r.bottom <= m.bottom + 1]; })()")
        t.check(all(box), f'lebar {w}: kotak tidak terlihat utuh {box}')
    # lebar di luar batas → dibatasi 2000 m
    await page.fill('#osmW', '3500'); await page.press('#osmW', 'Enter'); await page.dispatch_event('#osmW', 'change'); await page.wait_for_timeout(150)
    t.check(await page.evaluate('OP.width') == 2000 and 'maksimum' in (await toast_last(page)).lower(), 'lebar > 2000 tidak dibatasi')
    await page.fill('#osmW', '20'); await page.dispatch_event('#osmW', 'change'); await page.wait_for_timeout(100)
    t.check(await page.evaluate('OP.width') == 50, 'lebar < 50 tidak dibatasi')
    await page.click('#osmWChips button[data-w="1000"]')
    # ketik koordinat (koma desimal) → titik pusat pindah
    await page.fill('#osmLat', '-6,921846'); await page.fill('#osmLon', '107.607083'); await page.dispatch_event('#osmLon', 'change'); await page.wait_for_timeout(150)
    c = await page.evaluate('OP.center')
    t.check(abs(c[1] + 6.921846) < 1e-9 and abs(c[0] - 107.607083) < 1e-9, f'ketik koordinat gagal {c}')
    # geser peta tidak memindahkan titik pusat; klik peta memindahkan
    m = await page.evaluate("(() => { const r = document.querySelector('#osmMap').getBoundingClientRect(); return [r.left, r.top, r.width, r.height]; })()")
    cx, cy = m[0] + m[2] / 2, m[1] + m[3] / 2
    await page.mouse.move(cx, cy); await page.mouse.down(); await page.mouse.move(cx + 120, cy + 40, steps=6); await page.mouse.up(); await page.wait_for_timeout(150)
    c2 = await page.evaluate('OP.center')
    t.check(c2 == c, 'menggeser peta ikut memindahkan titik pusat')
    await page.mouse.click(cx - 60, cy - 30); await page.wait_for_timeout(150)
    c3 = await page.evaluate('OP.center')
    t.check(c3 != c and await page.evaluate("Math.abs(parseFloat(document.querySelector('#osmLat').value) - OP.center[1]) < 1e-6"), 'klik peta tidak memindahkan titik pusat')
    pin = await page.evaluate("(() => { const p = document.querySelector('#osmPin').getBoundingClientRect(); return [p.left + p.width / 2, p.top + p.height / 2]; })()")
    t.check(abs(pin[0] - (cx - 60)) < 2 and abs(pin[1] - (cy - 30)) < 2, f'penanda pusat tidak di titik klik {pin}')
    # kembali ke hasil pencarian
    await page.click('.osmres'); await page.wait_for_timeout(200)
    await page.evaluate("$('#vgaIso').checked = true")   # pengguna sempat mencentang properti isovist
    await page.click('#osmGo')
    for _ in range(80):
        await page.wait_for_timeout(150)
        if not await page.evaluate('S.busy') and await page.evaluate('S.layers.length > 0'): break
    t.check(await page.evaluate("S.layers.some(l => l.name === 'OSM_BANGUNAN' && l.role === 'wall')"), 'OSM tanpa bangunan')
    t.check(await page.evaluate('!!S.geoRef && S.basemap.on'), 'OSM tanpa georef/peta latar')
    toasts = ' | '.join(await page.evaluate("[...document.querySelectorAll('.toast')].map(x => x.innerText)"))
    # keputusan di tangan mahasiswa: centang TIDAK diubah, hanya diberi tahu bahwa perhitungannya bisa lama
    t.check(await page.evaluate("$('#vgaIso').checked") and 'Properti isovist' in toasts and 'perkiraan waktu' in toasts, 'OSM berbangunan: centang "Properti isovist" diubah / tanpa informasi waktu')
    # dilepas lalu dicentang lagi pada peta OSM → informasi (bukan larangan), centang tetap
    await page.evaluate("$('#vgaIso').checked = false")
    await page.evaluate("$('#vgaIso').click()")
    await page.wait_for_timeout(200)
    t.check(await page.evaluate("$('#vgaIso').checked") and 'jalur evakuasi' in await toast_last(page), 'centang properti isovist pada peta OSM: centang berubah / tanpa informasi')
    await page.evaluate("$('#vgaIso').checked = false")
    g = await page.evaluate("[S.geoRef.origin, (() => { const b = planBBox(); return [b.x0, b.x1, b.y0, b.y1]; })()]")
    t.check(abs(g[0][1] + 7.7926) < 1e-9 and abs(g[0][0] - 110.3658) < 1e-9, f'titik asal koordinat ≠ titik pusat {g[0]}')
    t.check(g[1][0] >= -500.5 and g[1][1] <= 500.5 and g[1][1] - g[1][0] > 990, f'data tidak terpotong pada kotak 1000 m {g[1]}')
    # buka lagi: kotak berpusat di denah, lebar diingat
    await page.click('#btnOsm'); await page.wait_for_timeout(400)
    t.check(await page.evaluate("OP.width === 1000 && !document.querySelector('#osmRect').hidden"), 'buka lagi: kotak/lebar tidak diingat')
    await page.click('#osmCancel'); await page.wait_for_timeout(150)
    await page.evaluate("openStep('stepSeg')"); await page.click('#btnRunSeg'); await idle(page)
    # stasiun jauh dari jalan → pesan peringatan, tidak ada yang dipilih
    await later(page, 'osmStopsSelect()'); await ask_ok(page); await idle(page); await page.wait_for_timeout(300)
    t.check(await page.evaluate('S.sel.size') == 0 and 'Tidak ada segmen' in await toast_last(page), 'stasiun jauh: pesan tidak tepat')
    # stasiun tepat di tengah sebuah segmen
    ll = await page.evaluate("(() => { const L = S.seg.segs, i = 5; return Geo.localToLonLat((L[4*i]+L[4*i+2])/2, (L[4*i+1]+L[4*i+3])/2 + 10, S.geoRef.origin); })()")
    STATION['ll'] = (ll[1], ll[0])
    await later(page, 'osmStopsSelect()'); await ask_ok(page); await idle(page); await page.wait_for_timeout(300)
    STATION.clear()
    t.check(await page.evaluate('S.sel.size') >= 1, 'ambil stasiun OSM tidak memilih segmen')
    await later(page, 'catchmentFromSelection()'); await ask_ok(page)
    t.check(await page.evaluate("getStats(S.seg, 'PT_metric_step_depth').min") == 0, 'step depth dari stasiun OSM gagal')
    # simpan & muat ulang: georef & peta latar tetap
    proj = await page.evaluate('''(() => { let out = null; window.download = (n, t) => { out = t; }; return saveProject().then(() => out); })()''')
    await page.evaluate('(t) => loadProject(JSON.parse(t))', proj); await idle(page)
    t.check(await page.evaluate('!!S.geoRef && S.basemap.on && S.layers.some(l => l.osm)'), 'muat ulang proyek OSM kehilangan georef')
    t.fail += page.errs; await page.close()

async def sc_tours(b, t):
    page = await new_page(b)
    for tour in ['urban', 'building', 'upm']:
        await page.evaluate(f"tourStart('{tour}')"); await page.wait_for_timeout(400)
        steps = await page.evaluate('TR.tour.steps.length')
        for k in range(steps):
            box = await page.evaluate("(() => { const r = document.querySelector('#tourCard').getBoundingClientRect(); return [r.left, r.top, r.right, r.bottom]; })()")
            t.check(box[0] >= 0 and box[1] >= 0 and box[2] <= VW + 1 and box[3] <= VH + 1, f'kartu pemandu {tour} langkah {k + 1} keluar layar {box}')
            await page.click('#tourNext'); await page.wait_for_timeout(350)
        t.check(await page.evaluate("document.querySelector('#tourCard').hidden"), f'pemandu {tour} tidak selesai')
    t.fail += page.errs; await page.close()

async def sc_edge(b, t):
    page = await new_page(b)
    await page.evaluate('runSeg()'); await page.wait_for_timeout(200)
    t.check(len(await toast_last(page)) > 10, 'runSeg tanpa denah tanpa pesan')
    await page.evaluate("loadSample('gallery')"); await page.wait_for_timeout(500)
    await page.evaluate('runSeg()'); await page.wait_for_timeout(200)
    t.check('axial' in (await toast_last(page)).lower(), 'runSeg tanpa garis axial tanpa pesan')
    await page.evaluate('modelOpen()'); await page.wait_for_timeout(200)
    t.check(await page.evaluate("document.querySelector('#modelModal').hidden"), 'model terbuka tanpa data')
    t.check(await page.evaluate('Geo.Stat.jenks([5,5,5,5], 8).length') == 1, 'jenks nilai sama')
    t.check(await page.evaluate('Geo.Stat.jenks([], 8).length') == 0, 'jenks kosong')
    await later(page, "loadSample('town')"); await ask_ok(page, 500)
    t.check(await page.evaluate("S.layers.some(l => l.role === 'axial')"), 'ganti contoh setelah konfirmasi gagal')
    await page.evaluate("openStep('stepSeg')"); await page.click('#btnRunSeg'); await idle(page)
    await page.evaluate("setActive('seg')")
    await page.evaluate('''(async () => { const f = new File(['a,b\\n1,2\\n'], 'x.csv'); await tableImportFile(f); })()''')
    t.check('kunci' in (await toast_last(page)).lower(), 'impor CSV tanpa kolom kunci tanpa pesan')
    await page.select_option('#modeSel', 'jenks'); await page.wait_for_timeout(200)
    await page.check('#cmpChk'); await page.evaluate("setActive('plan')"); await page.wait_for_timeout(200)
    t.check(not await page.evaluate('compareActive()'), 'berdampingan aktif di tab Denah')
    t.fail += page.errs; await page.close()

async def sc_failover(b, t):
    """Server OSM cadangan: pindah server otomatis, hedging, pecah petak, API OSM, sibuk, offline, batal."""
    import math
    def wm(q):
        s_, w_, n_, e_ = query_bbox(q); return (e_ - w_) * 111320 * math.cos(math.radians((s_ + n_) / 2))
    async def setup(policy):
        page = await new_page(b)
        log = []
        async def h(route):
            url = route.request.url; host = url.split('/')[2]
            q = unquote_plus(parse_qs(route.request.post_data)['data'][0])
            act = policy(host, q, wm(q), log)
            log.append((host, round(wm(q)), 'B' if '"building"' in q else 'J', act))
            H = {'Access-Control-Allow-Origin': '*'}
            try:
                if act.startswith('delay:'):
                    await asyncio.sleep(float(act[6:])); act = 'ok'
                if act == 'ok': await route.fulfill(status=200, body=json.dumps(overpass_mock(route.request.post_data)), headers={**H, 'Content-Type': 'application/json'})
                elif act == 'timeout_html': await route.fulfill(status=200, body='<?xml version="1.0"?><html><body><p><strong>Error</strong>: runtime error: Query timed out in "query" at line 3 after 76 seconds.</p></body></html>', headers={**H, 'Content-Type': 'text/html'})
                elif act == '504': await route.fulfill(status=504, body='Gateway Timeout', headers=H)
                elif act == '429': await route.fulfill(status=429, body='rate_limited', headers=H)
                elif act == 'garbage': await route.fulfill(status=200, body='<html>502 Bad Gateway</html>', headers={**H, 'Content-Type': 'text/html'})
                elif act == 'abort': await route.abort()
            except Exception: pass
        api_log = []
        async def h_api(route):
            api_log.append(route.request.url)
            try:
                if policy('api', '', 0, log) == 'abort': await route.abort()
                else: await route.fulfill(status=200, body=osm_api_xml(route.request.url), headers={'Access-Control-Allow-Origin': '*', 'Content-Type': 'text/xml'})
            except Exception: pass
        await page.unroute(is_overpass); await page.unroute(is_osm_api)
        await page.route(is_overpass, h); await page.route(is_osm_api, h_api)
        await page.evaluate("Object.assign(OVP, { hedge: 1500, timeout: 5000, timeoutTile: 4000, busyWait: 500, apiTimeout: 5000 }); 0")
        return page, log, api_log
    async def insert(page, width='1000', cancel_after=None):
        await page.click('#btnOsm'); await page.wait_for_timeout(300)
        await page.fill('#osmQ', 'Malioboro'); await page.click('#osmSearchBtn'); await page.wait_for_timeout(500)
        await page.click(f'#osmWChips button[data-w="{width}"]')
        await page.evaluate("document.querySelectorAll('.toast').forEach(x => x.remove())")
        t0 = time.time(); await page.click('#osmGo')
        if cancel_after:
            await page.wait_for_timeout(int(cancel_after * 1000)); await page.click('#ldCancel'); t0 = time.time()
        while time.time() - t0 < 90:
            await page.wait_for_timeout(100)
            if not await page.evaluate('S.busy'): break
        dt = time.time() - t0
        await page.wait_for_timeout(200)
        sig = await page.evaluate("S.layers.map(l => l.name + ':' + l.segs.length).sort().join(',')")
        toasts = ' | '.join(await page.evaluate("[...document.querySelectorAll('.toast')].map(x => x.innerText)"))
        return sig, toasts, dt
    ok_all = lambda host, q, w, log: 'ok'
    page, log, _ = await setup(ok_all)
    ref, toasts, dt = await insert(page)
    t.check('OSM_BANGUNAN' in ref and 'OSM_JALAN_UTAMA' in ref, f'acuan tanpa data {ref}')
    nb = sum(1 for x in log if x[2] == 'B')
    t.check(nb == 4 and sum(1 for x in log if x[2] == 'J') == 1, f'rencana petak 1000 m salah (bangunan {nb})')
    t.note(f'acuan {ref} · {len(log)} permintaan · {dt:.1f} s'); t.fail += [e for e in page.errs if 'Failed to load resource' not in e]; await page.close()

    # A. kasus pengguna: server utama menjawab "runtime error: Query timed out" (HTML) → pindah server
    page, log, _ = await setup(lambda host, q, w, log: 'timeout_html' if host == 'overpass-api.de' else 'ok')
    sig, toasts, dt = await insert(page)
    order = await page.evaluate("JSON.parse(localStorage.getItem('sr_overpass_order') || '[]')[0] || ''")
    t.check(sig == ref and 'maps.mail.ru' in toasts and 'mail.ru' in order, f'A: tidak pindah server ({sig} · {toasts[:160]} · {order})')
    t.fail += [e for e in page.errs if 'Failed to load resource' not in e]; await page.close()

    # B. semua server kelebihan beban untuk area > 600 m → area dipecah, hasil sama persis (tanpa kembar)
    page, log, _ = await setup(lambda host, q, w, log: '504' if w > 600 else 'ok')
    sig, toasts, dt = await insert(page, '2000')
    page2, log2, _ = await setup(ok_all); ref2, _, _ = await insert(page2, '2000'); await page2.close()
    t.check(sig == ref2 and any(x[1] <= 600 and x[2] == 'J' and x[3] == 'ok' for x in log), f'B: pecah petak gagal ({sig} vs {ref2})')
    t.note(f'B: 2000 m dengan semua server menolak > 600 m → {sum(1 for x in log if x[3] == "ok")} petak berhasil, {dt:.1f} s')
    t.fail += [e for e in page.errs if 'Failed to load resource' not in e]; await page.close()

    # C. semua server Overpass rusak untuk bangunan → petak bangunan diambil dari API utama OSM
    page, log, api_log = await setup(lambda host, q, w, log: 'garbage' if '"building"' in q else 'ok')
    sig, toasts, dt = await insert(page)
    t.check(sig == ref and 'api.openstreetmap.org' in toasts and len(api_log) == 4, f'C: cadangan API OSM gagal ({sig} · {len(api_log)} · {toasts[:120]})')
    t.fail += [e for e in page.errs if 'Failed to load resource' not in e]; await page.close()

    # D. hedging: server pertama lambat → server kedua ikut dicoba dan dipakai
    page, log, _ = await setup(lambda host, q, w, log: 'delay:4.5' if host == 'overpass-api.de' else 'ok')
    sig, toasts, dt = await insert(page)
    t.check(sig == ref and dt < 4.2 and 'maps.mail.ru' in toasts, f'D: hedging tidak bekerja ({dt:.1f} s · {toasts[:120]})')
    t.fail += [e for e in page.errs if 'Failed to load resource' not in e]; await page.close()

    # E. semua server sibuk (429) untuk 8 permintaan pertama → tunggu, coba lagi, berhasil
    page, log, _ = await setup(lambda host, q, w, log: '429' if len(log) < 8 else 'ok')
    sig, toasts, dt = await insert(page)
    t.check(sig == ref, f'E: tidak pulih dari server sibuk ({sig} · {toasts[:160]})')
    t.fail += [e for e in page.errs if 'Failed to load resource' not in e]; await page.close()

    # F. tanpa internet: semua server & API tidak bisa dihubungi → pesan jelas, jendela OSM terbuka lagi
    page, log, api_log = await setup(lambda host, q, w, log: 'abort')
    sig, toasts, dt = await insert(page)
    st = await page.evaluate("[S.busy, document.querySelector('#osmModal').hidden, S.layers.length]")
    t.check('tidak ada server OSM yang bisa dihubungi' in toasts and st == [False, False, 0] and dt < 15, f'F: offline ({st} · {dt:.1f} s · {toasts[:160]})')
    t.fail += [e for e in page.errs if 'Failed to load resource' not in e and 'tidak ada server OSM' not in e]; await page.close()

    # G. batal saat menunggu server lambat
    page, log, _ = await setup(lambda host, q, w, log: 'delay:8')
    sig, toasts, dt = await insert(page, cancel_after=1.0)
    t.check('dibatalkan' in toasts and dt < 2 and not await page.evaluate('S.busy'), f'G: batal tidak segera ({dt:.1f} s · {toasts[:120]})')
    t.fail += [e for e in page.errs if 'Failed to load resource' not in e]; await page.close()

SNAP_JS = """(() => { const out = []; const w = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  for (let n = w.nextNode(); n; n = w.nextNode()) { const el = n.parentElement; if (!el || /SCRIPT|STYLE/.test(el.tagName) || el.closest('#statusMsg, .toast')) continue; out.push(n.nodeValue); }
  for (const el of document.querySelectorAll('[title],[placeholder],[aria-label]')) if (!el.closest('.toast')) for (const a of ['title', 'placeholder', 'aria-label']) { const v = el.getAttribute(a); if (v) out.push(a + '=' + v); }
  return out; })()"""
ID_WORDS_JS = "(t => (t.match(/\\b(dan|yang|untuk|dengan|tidak|belum|Jalankan|Buka|Simpan|analisis|garis|peta|denah|ukuran|lalu)\\b/g) || []).length)"
async def visible_text(page):
    return await page.evaluate("[...document.querySelectorAll('#leftPanel, #rightPanel, .topbar, footer.status')].map(e => e.innerText).join('\\n')")
async def sc_lang(b, t):
    page = await new_page(b)
    await page.evaluate("localStorage.removeItem('sr_lang'); i18nSet('id')"); await page.wait_for_timeout(200)
    a0 = await page.evaluate(SNAP_JS); id0 = await page.evaluate(f"{ID_WORDS_JS}(document.body.innerText)")
    t.check(await page.evaluate("document.querySelector('#langSw button.on').dataset.lang") == 'id', 'tombol ID tidak aktif saat awal')
    await page.click('#langSw button[data-lang=en]'); await page.wait_for_timeout(400)
    t.check(await page.evaluate("document.documentElement.lang") == 'en' and await page.evaluate("LANG") == 'en', 'bahasa tidak berganti ke EN')
    t.check('Open file' in await page.inner_text('#btnOpen'), 'tombol Buka file tidak diterjemahkan')
    mb = await page.evaluate("[...document.querySelectorAll('#menubar > button')].map(b => b.textContent.trim())")
    t.check('View' in mb and 'Analysis' in mb and 'Report' in mb, f'baris menu tidak diterjemahkan: {mb}')
    vt = await visible_text(page); en_words = await page.evaluate(f"{ID_WORDS_JS}({json.dumps(vt)})")
    t.check(en_words <= 3, f'masih {en_words} kata Indonesia di panel EN (ID: {id0})')
    # kembali ke ID: teks statis harus pulih persis
    await page.click('#langSw button[data-lang=id]'); await page.wait_for_timeout(400)
    a1 = await page.evaluate(SNAP_JS)
    diff = [(x, y) for x, y in zip(a0, a1) if x != y]
    t.check(len(a0) == len(a1) and not diff, f'teks ID tidak pulih: {len(a0)}≠{len(a1)} {diff[:3]}')
    # dengan hasil analisis: kota contoh, axial + segmen, lalu ganti bahasa bolak-balik
    await page.evaluate("loadSample('town')"); await page.wait_for_timeout(600)
    await page.evaluate("openStep('stepAxial')"); await page.fill('#axRadii', 'n,3'); await page.click('#btnRunAxial'); await idle(page)
    await page.evaluate('upmPresetSOP()'); await page.click('#btnRunSeg'); await idle(page)
    await page.evaluate("S.sel.clear(); S.sel.add(3); refreshAll(); upmRender(); requestDraw()"); await page.wait_for_timeout(300)
    b0 = await page.evaluate(SNAP_JS)
    await page.click('#langSw button[data-lang=en]'); await page.wait_for_timeout(600)
    await page.click('#langSw button[data-lang=id]'); await page.wait_for_timeout(600)
    b1 = await page.evaluate(SNAP_JS)
    from collections import Counter
    dd = list((Counter(b0) - Counter(b1)).items())[:3] + list((Counter(b1) - Counter(b0)).items())[:3]
    t.check(not dd, f'teks ID (dengan hasil analisis) tidak pulih: {dd}')
    await page.click('#langSw button[data-lang=en]'); await page.wait_for_timeout(600)
    sel = await page.inner_text('#selInfo') if await page.locator('#selInfo').count() else ''
    concl = await page.inner_text('#conclBody')
    t.check(await page.evaluate(f"{ID_WORDS_JS}({json.dumps(concl)})") == 0 and len(concl) > 30, f'kartu kesimpulan tidak EN: {concl[:120]}')
    # pesan saat EN
    await page.click('#btnRunAxial'); await idle(page)
    msg = await toast_last(page)
    t.check('finished' in msg or 'Axial analysis' in msg, f'pesan analisis tidak EN: {msg[:140]}')
    await page.keyboard.press('F1'); await page.wait_for_timeout(300)
    hb = await page.evaluate("document.querySelector('#helpModal').innerText")
    t.check('Quick workflow' in hb or 'workflow' in hb.lower(), f'panduan tidak EN: {hb[:100]}')
    await page.keyboard.press('Escape'); await page.wait_for_timeout(150)
    # menu dalam EN
    await page.locator('#menubar > button').nth(0).click(); await page.wait_for_timeout(150)
    mi = await page.evaluate("[...document.querySelectorAll('.menupanel .mi')].map(m => m.textContent).join(' | ')")
    t.check('Save project' in mi and 'Simpan' not in mi, f'menu File tidak EN: {mi[:160]}')
    await page.keyboard.press('Escape')
    # info (i) dalam EN
    await page.evaluate("openStep('stepSeg')"); await page.wait_for_timeout(200)
    await page.locator('#stepSeg .ib').first.click(); await page.wait_for_timeout(150)
    ib = await page.evaluate("document.querySelector('#infoBody').textContent")
    t.check(await page.evaluate(f"{ID_WORDS_JS}({json.dumps(ib)})") <= 1 and len(ib) > 40, f'penjelasan (i) tidak EN: {ib[:120]}')
    await page.keyboard.press('Escape')
    # muat ulang: pilihan bahasa diingat
    await page.reload(); await page.wait_for_timeout(700)
    t.check(await page.evaluate('LANG') == 'en' and 'Open file' in await page.inner_text('#btnOpen'), 'pilihan EN tidak diingat setelah muat ulang')
    await page.click('#langSw button[data-lang=id]'); await page.wait_for_timeout(300)
    t.check('Buka file' in await page.inner_text('#btnOpen'), 'kembali ke ID gagal setelah muat ulang')
    t.note(f'{len(a0)} teks statis pulih persis; {len(b0)} teks dengan hasil analisis')
    t.fail += page.errs; await page.close()

async def sc_report(b, t):
    page = await new_page(b)
    await page.evaluate("openStep('stepUpm')"); await page.click('#upmSample'); await page.wait_for_timeout(700)
    await page.evaluate("openStep('stepAxial')"); await page.fill('#axRadii', 'n,3'); await page.click('#btnRunAxial'); await idle(page)
    await page.evaluate('upmPresetSOP()'); await page.click('#btnRunSeg'); await idle(page)
    await page.evaluate("setTool('gate')")
    await page.evaluate("""(() => { const L = S.seg.segs, n = S.seg.N; for (let k = 0; k < 40; k++) { const i = Math.floor((k + 0.5) * n / 40); gateClick((L[4*i]+L[4*i+2])/2, (L[4*i+1]+L[4*i+3])/2); } setTool('select'); })()""")
    await page.evaluate('upmPracticeData()')
    await page.evaluate("modelOpen()"); await page.wait_for_timeout(250)
    await page.select_option('#mdY', 'Latihan_Dewasa_0910_5min')
    await page.fill('#mdXq', 'NACH R800 metric'); await page.wait_for_timeout(80); await page.check('#mdXs input[data-x="NACH R800 metric"]')
    await page.fill('#mdXq', ''); await page.click('#mdFit'); await page.wait_for_timeout(300); await page.click('#mdClose')
    await page.evaluate("setActive('seg')"); await page.wait_for_timeout(300)
    concl = await page.inner_text('#conclBody')
    t.check(len(concl) > 60 and ('NACH' in concl or 'Choice' in concl or 'integrasi' in concl.lower()), f'kartu kesimpulan kosong: {concl[:120]}')
    # menu Laporan → jendela pratinjau A4
    await page.click('#menubar > button:has-text("Laporan")'); await page.wait_for_timeout(150)
    await page.locator('.menupanel .mi').first.click()
    for _ in range(300):
        await page.wait_for_timeout(200)
        if not await page.evaluate('S.busy') and await page.evaluate('(RP.html || "").length > 0'): break
    t.check(not await page.evaluate("document.querySelector('#reportModal').hidden"), 'jendela laporan tidak terbuka')
    await page.wait_for_timeout(500)
    st = await page.evaluate("""(() => { const d = document.querySelector('#rpFrame').contentDocument; const tx = d.body.innerText;
      return { h1: [...d.querySelectorAll('h1')].map(h => h.textContent), imgs: d.querySelectorAll('img').length, svgs: d.querySelectorAll('svg').length, tables: d.querySelectorAll('table').length, eqs: d.querySelectorAll('.eq').length,
        page: /size:\\s*A4/.test(d.documentElement.outerHTML), edit: d.body.isContentEditable || !!d.querySelector('[contenteditable]'),
        kw: ['Metode', 'Validasi', 'Kesimpulan', 'Intelligibility', 'Jarque', 'Breusch', 'Cook', 'VIF', 'R²', 'Daftar pustaka', 'Hillier'].filter(k => !tx.includes(k)) }; })()""")
    t.check(st['imgs'] >= 2 and st['svgs'] >= 2 and st['tables'] >= 4 and st['eqs'] >= 4, f'isi laporan kurang: {st}')
    t.check(st['page'] and st['edit'], f'laporan bukan A4 / tidak bisa diedit: {st}')
    t.check(not st['kw'], f'bagian laporan tidak ada: {st["kw"]}')
    vr = await page.evaluate("""(() => { const V = VAL.last, o = {}; for (const k of ['axial', 'seg', 'model']) { const R = V && V[k]; o[k] = R ? { impl: R.comps.filter(c => c.group !== 'exact').every(c => c.allWithin), checks: (R.checks || []).every(c => c.ok), n: R.comps.length, ex: R.comps.filter(c => c.group === 'exact').length } : null; } return o; })()""")
    t.check(all(vr[k] and vr[k]['impl'] and vr[k]['checks'] for k in ['axial', 'seg', 'model']) and vr['axial']['ex'] >= 1, f'verifikasi ulang axial/segmen/model: {vr}')
    t.note('verifikasi ulang: ' + json.dumps(vr))
    # laporan bahasa Inggris
    await page.select_option('#rpLang', 'en')
    for _ in range(300):
        await page.wait_for_timeout(200)
        if not await page.evaluate('S.busy') and await page.evaluate("(RP.html || '').includes('<html lang=' + String.fromCharCode(34) + 'en')"): break
    await page.wait_for_timeout(400)
    en = await page.evaluate("document.querySelector('#rpFrame').contentDocument.body.innerText")
    miss = [k for k in ['Method', 'Validation', 'Conclusion', 'References', 'Figure', 'Table'] if k not in en]
    t.check(not miss, f'laporan EN tanpa: {miss}')
    t.check(await page.evaluate(f"{ID_WORDS_JS}({json.dumps(en)})") <= 15, 'laporan EN masih banyak kata Indonesia')
    # unduh HTML
    await page.click('#rpHtml'); await page.wait_for_timeout(200)
    dl = await page.evaluate('window.__dl.map(d => d[0])')
    t.check(any(x.endswith('_laporan.html') for x in dl), f'unduh laporan gagal: {dl}')
    await page.click('#rpClose'); await page.wait_for_timeout(150)
    t.check(await page.evaluate("document.querySelector('#reportModal').hidden"), 'jendela laporan tidak tertutup')
    t.note(f"{len(st['h1'])} bab · {st['imgs']} peta · {st['svgs']} grafik · {st['tables']} tabel · {st['eqs']} rumus")
    t.fail += page.errs; await page.close()

async def sc_update(b, t):
    page = await new_page(b)
    build = await page.evaluate('APP_BUILD')
    t.check(await page.evaluate('updEnabled()'), f'pemeriksaan pembaruan tidak aktif (build {build})')
    state = {'build': build}
    async def h_ver(route): await route.fulfill(status=200, body=json.dumps({'version': '9.9.9', 'build': state['build'], 'date': '2026-12-08', 'notes': ['Fitur baru A', 'Perbaikan B']}), headers={'Content-Type': 'application/json'})
    await page.route(re.compile(r'.*/version\.json.*'), h_ver)
    # build sama → tidak ada pop-up; manual → pesan "sudah terbaru"
    await page.evaluate('updCheck(false)'); await page.wait_for_timeout(300)
    t.check(await page.evaluate("document.querySelector('#updBox').hidden && document.querySelector('#updPill').hidden"), 'pop-up muncul padahal versi sama')
    await page.evaluate('updCheck(true)'); await page.wait_for_timeout(300)
    t.check('terbaru' in await toast_last(page), 'pemeriksaan manual tanpa pesan "sudah terbaru"')
    # build berbeda → pop-up + catatan + tombol
    state['build'] = 'zzzz0000'
    await page.evaluate('updCheck(false)'); await page.wait_for_timeout(300)
    box = await page.evaluate("(() => { const b = document.querySelector('#updBox'); return [b.hidden, b.innerText]; })()")
    t.check(not box[0] and '9.9.9' in box[1] and 'Fitur baru A' in box[1], f'pop-up pembaruan tidak tampil: {box}')
    t.check(await page.locator('#updGo').is_visible() and await page.locator('#updLater').is_visible(), 'tombol Refresh/Nanti tidak ada')
    # Nanti → pop-up tertutup, penanda di bilah status tetap; tidak muncul lagi otomatis
    await page.click('#updLater'); await page.wait_for_timeout(200)
    t.check(await page.evaluate("document.querySelector('#updBox').hidden && !document.querySelector('#updPill').hidden"), 'Nanti: pop-up/penanda salah')
    await page.evaluate('updCheck(false)'); await page.wait_for_timeout(300)
    t.check(await page.evaluate("document.querySelector('#updBox').hidden"), 'pop-up muncul lagi padahal ditunda')
    await page.click('#updPill'); await page.wait_for_timeout(200)
    t.check(not await page.evaluate("document.querySelector('#updBox').hidden"), 'klik penanda tidak membuka pop-up')
    # pop-up dalam EN
    await page.evaluate("i18nSet('en')"); await page.wait_for_timeout(300)
    tx = await page.inner_text('#updBox')
    t.check('Refresh' in tx and 'available' in tx.lower(), f'pop-up tidak EN: {tx[:120]}')
    await page.evaluate("i18nSet('id')"); await page.wait_for_timeout(200)
    # Refresh: dengan denah terbuka → konfirmasi; pilih "Refresh tanpa menyimpan" → halaman dimuat ulang
    await page.evaluate("loadSample('town')"); await page.wait_for_timeout(500)
    await page.evaluate('window.__marker = 1'); await page.click('#updGo')
    await page.wait_for_selector('#askModal:not([hidden])', timeout=5000)
    await page.click('#askBtns .btn:has-text("tanpa menyimpan")')
    await page.wait_for_timeout(1500)
    t.check(await page.evaluate('typeof window.__marker') == 'undefined', 'Refresh tidak memuat ulang halaman')
    t.check('v=' not in await page.evaluate('location.search'), 'parameter ?v= tidak dibersihkan setelah refresh')
    t.fail += [e for e in page.errs if 'Failed to load resource' not in e]; await page.close()

GIF_HOOK = """window.__gif = null; window.__csv = null; window.__proj = null;
  const _dl = window.download;
  window.download = (n, t) => {
    if (t instanceof Blob && /\\.gif$/.test(n)) { const fr = new FileReader(); fr.onload = () => { window.__gif = { name: n, b64: String(fr.result).split(',')[1] }; }; fr.readAsDataURL(t); }
    else if (/\\.csv$/.test(n)) window.__csv = { name: n, text: String(t) };
    else if (/\\.srproj\\.json$/.test(n)) window.__proj = String(t);
    _dl(n, t);
  }; 0"""
async def canvas_click(page, wx, wy, dbl=False):
    sx, sy = await page.evaluate(f"(() => {{ const r = document.querySelector('#map').getBoundingClientRect(); return [r.left + ({wx} - S.view.cx) * S.view.k + CW / 2, r.top + CH / 2 - ({wy} - S.view.cy) * S.view.k]; }})()")
    if dbl: await page.mouse.dblclick(sx, sy)
    else: await page.mouse.click(sx, sy)
    await page.wait_for_timeout(120)

async def sc_start(b, t):
    page = await new_page(b)
    t.check(await page.locator('#goalGrid .goalopt').count() == 5, 'layar sambutan tanpa 5 kartu analisis')
    t.check(await page.evaluate("document.querySelector('#goalCard').hidden"), 'kartu tujuan tampil sebelum memilih')
    # jalur A: pilih analisis → gambar yang dibutuhkan → contoh
    await page.click('#goalGrid [data-goal="vga"]'); await page.wait_for_timeout(250)
    body = await page.inner_text('#askBody')
    t.check('DINDING' in body and 'DXF' in body, f'penjelasan gambar VGA kurang: {body[:120]}')
    t.check(await page.locator('#askBody [data-ask-value]').count() >= 3, 'tombol tindakan kurang')
    await page.click('#askBody [data-ask-value="sample:gallery"]'); await page.wait_for_timeout(900)
    t.check(await page.evaluate('GOAL.kind') == 'vga' and not await page.evaluate("document.querySelector('#goalCard').hidden"), 'kartu tujuan VGA tidak muncul')
    cur = await page.evaluate("document.querySelector('#goalCard li.cur b').textContent")
    t.check('grid' in cur.lower(), f'langkah sekarang bukan grid: {cur}')
    t.check(await page.evaluate("document.querySelector('#btnGrid').classList.contains('nextstep')"), 'sorotan oranye tidak mengikuti tujuan (btnGrid)')
    await page.click('#goalCard [data-goal-act="show"]'); await page.wait_for_timeout(400)
    t.check(await page.evaluate("document.querySelector('#stepVGA').open"), 'Tunjukkan tidak membuka panel 2')
    await page.fill('#gridSize', '0,5'); await page.click('#btnGrid'); await page.wait_for_timeout(300)
    await page.evaluate('fillAt(20,12)'); await page.wait_for_timeout(900)
    t.check(await page.evaluate("document.querySelector('#btnRunVGA').classList.contains('nextstep')"), 'sorotan tidak pindah ke Jalankan VGA')
    await page.check('#vgaGlobal'); await page.uncheck('#vgaLocal'); await page.click('#btnRunVGA'); await idle(page); await page.wait_for_timeout(900)
    cur = await page.evaluate("document.querySelector('#goalCard li.cur b').textContent")
    t.check('hasil' in cur.lower(), f'langkah setelah VGA bukan Baca hasil: {cur}')
    done = await page.evaluate("document.querySelectorAll('#goalCard li.done').length")
    t.check(done >= 5, f'tanda ✔ kurang: {done}')
    await page.click('#goalCard [data-goal-act="show"]'); await page.wait_for_timeout(900)
    t.check(await page.evaluate('!!GOAL.read.vga'), 'Baca hasil tidak tercatat')
    # ganti tujuan → dialog pilihan → tutup
    await page.click('#goalCard [data-goal-act="change"]'); await page.wait_for_timeout(250)
    t.check(await page.locator('#askBody .goalopt').count() == 5, 'dialog ganti tujuan tanpa kartu')
    await page.keyboard.press('Escape'); await page.wait_for_timeout(200)
    # tooltip dua tingkat
    await page.hover('#gridSize'); await page.wait_for_timeout(300); await page.mouse.move(5, 5); await page.wait_for_timeout(100)
    await page.hover('#gridSize'); await page.wait_for_timeout(700)   # kedua kali: tanpa gulir (gulir menyembunyikan tooltip)
    tip = await page.evaluate("document.querySelector('.tipbox').hidden ? '' : document.querySelector('.tipbox').innerText")
    t.check('rapat' in tip and '⚙' in tip, f'tooltip sederhana/teknis tidak lengkap: {tip[:120]}')
    await page.mouse.move(5, 5)
    # bahasa Inggris: kartu tujuan ikut berganti
    await page.click('#langSw button[data-lang=en]'); await page.wait_for_timeout(500)
    gc = await page.inner_text('#goalCard')
    t.check('your goal' in gc.lower() and 'field of view' in gc and 'Bidang' not in gc, f'kartu tujuan tidak EN: {gc[:160]!r}')
    await page.click('#langSw button[data-lang=id]'); await page.wait_for_timeout(300)
    await page.click('#goalCard [data-goal-act="close"]'); await page.wait_for_timeout(200)
    t.check(await page.evaluate("document.querySelector('#goalCard').hidden && GOAL.kind === null"), 'kartu tujuan tidak tertutup')
    t.fail += page.errs; await page.close()
    # jalur B: sudah punya gambar → buka DXF → saran analisis
    page = await new_page(b)
    await page.evaluate("GOAL.afterImport = Date.now(); 0")
    root = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
    await page.set_input_files('#fileInput', os.path.join(root, 'public', 'contoh', 'jaringan-jalan-axial.dxf'))
    await page.wait_for_selector('#askModal:not([hidden]) .gfit', timeout=8000)
    fits = await page.evaluate("[...document.querySelectorAll('#askBody .goalopt')].map(b => b.dataset.goal + ':' + b.querySelector('.gfit').className)")
    t.check(any(f.startswith('axial:') and 'ok' in f for f in fits) and any(f.startswith('vga:') and 'no' in f for f in fits), f'saran analisis salah: {fits}')
    await page.click('#askBody [data-goal="seg"]'); await page.wait_for_timeout(500)
    t.check(await page.evaluate('GOAL.kind') == 'seg', 'tujuan dari saran tidak terpasang')
    t.check(await page.evaluate("document.querySelector('#btnRunSeg').classList.contains('nextstep') || document.querySelector('#segRadii').classList.contains('nextstep')"), 'sorotan tujuan segmen tidak muncul')
    t.fail += page.errs; await page.close()

async def sc_isoanim(b, t):
    page = await new_page(b)
    await page.evaluate("loadSample('gallery')"); await page.wait_for_timeout(600)
    await page.evaluate(GIF_HOOK)
    await page.evaluate("openStep('stepVGA')"); await page.click('#iaMake'); await page.wait_for_timeout(150)
    t.check(await page.evaluate("S.tool") == 'isopath', 'alat jalur tidak aktif')
    # klik sungguhan di kanvas: titik awal, jelajah, akhir (klik ganda)
    await canvas_click(page, 10, 12); await canvas_click(page, 20, 12)
    await page.keyboard.press('Backspace'); await page.wait_for_timeout(100)
    t.check(await page.evaluate('IA.pts.length') == 1, 'Backspace tidak menghapus titik terakhir')
    await canvas_click(page, 20, 12); await canvas_click(page, 20, 4, dbl=True); await page.wait_for_timeout(500)
    pts = await page.evaluate('S.isoPath && S.isoPath.pts.length')
    t.check(pts == 3, f'jalur tidak 3 titik: {pts}')
    L = await page.evaluate('IA.len'); n = await page.evaluate('IA.frames.length')
    t.check(abs(L - 18) < 0.2 and n == math.ceil(L / 0.14 - 1e-9) + 1, f'jumlah bingkai salah: L={L} n={n}')
    t.check(await page.evaluate('IA.cross.length') == 0, 'jalur dalam ruang dianggap menembus dinding')
    # putar ±1,2 detik
    await page.click('#iaPlay'); await page.wait_for_timeout(1200); await page.click('#iaPlay'); await page.wait_for_timeout(100)
    k = await page.evaluate('IA.k')
    t.check(6 <= k <= 16, f'kecepatan putar salah: k={k} setelah 1,2 dtk')
    # penggeser
    await page.evaluate("(() => { const s = document.querySelector('#iaScrub'); s.value = 50; s.dispatchEvent(new Event('input')); })()"); await page.wait_for_timeout(150)
    t.check(await page.evaluate('IA.k === 50 && S.iso && S.iso.k === 50'), 'penggeser tidak memilih bingkai')
    # CSV = alat isovist titik di koordinat yang sama
    await page.click('#iaCsv'); await idle(page); await page.wait_for_timeout(200)
    csv = await page.evaluate('window.__csv && window.__csv.text')
    t.check(bool(csv), 'CSV tidak diunduh')
    if csv:
        lines = csv.lstrip('﻿').strip().split('\n'); head = lines[0].split(',')
        t.check(len(lines) == n + 1 and 'Isovist Area' in head, f'CSV baris/kolom salah ({len(lines)} vs {n + 1})')
        bad = []
        for i in [1, n // 2, n]:
            r = dict(zip(head, lines[i].split(',')))
            ref = await page.evaluate(f"(() => {{ const I = Geo.isovist({r['x']}, {r['y']}, segsByRole('wall'), planBBox()); return [I.area, I.perimeter, I.compactness, I.occlusivity, I.maxRadial, I.minRadial, I.drift, I.driftAngle]; }})()")
            got = [float(r[c]) for c in ['Isovist Area', 'Isovist Perimeter', 'Isovist Compactness', 'Isovist Occlusivity', 'Isovist Max Radial', 'Isovist Min Radial', 'Isovist Drift Magnitude', 'Isovist Drift Angle']]
            if any(abs(a - g) > 1e-5 * max(1, abs(a)) for a, g in zip(ref, got)): bad.append((i, ref, got))
        t.check(not bad, f'CSV ≠ isovist titik: {bad[:1]}')
    # GIF 480 px → dibaca PIL
    await later(page, 'iaGif()'); await page.wait_for_selector('#askModal:not([hidden]) #iaGW', timeout=5000)
    await page.select_option('#iaGW', '480'); await page.wait_for_timeout(100)
    plan = await page.evaluate("(() => { const p = iaGifPlan(480); return [p.V.W, p.V.H, p.ks.length, p.delay]; })()")
    await page.click('#askBtns .btn.primary')
    for _ in range(300):
        await page.wait_for_timeout(200)
        if await page.evaluate('!!window.__gif && !S.busy'): break
    g = await page.evaluate('window.__gif')
    t.check(bool(g), 'GIF tidak diunduh')
    if g:
        import base64
        im = Image.open(io.BytesIO(base64.b64decode(g['b64'])))
        t.check(im.format == 'GIF' and im.size == (plan[0], plan[1]) and im.n_frames == plan[2], f'GIF salah: {im.format} {im.size} {im.n_frames} vs {plan}')
        t.check(im.info.get('loop') == 0 and abs(im.info.get('duration', 0) - plan[3] * 10) <= 10, f'GIF loop/jeda salah: {im.info}')
        im.seek(im.n_frames - 1); last = im.convert('RGB')
        t.check(len(set(last.getdata())) > 20, 'bingkai terakhir GIF kosong')
        t.note(f"GIF {plan[0]}×{plan[1]} {plan[2]} bingkai {len(g['b64']) * 3 // 4 // 1024} KB")
    # simpan & buka proyek: jalur ikut
    await page.evaluate('saveProject()'); await idle(page); await page.wait_for_timeout(200)
    proj = await page.evaluate('window.__proj')
    t.check(bool(proj) and '"isoPath"' in proj, 'jalur isovist tidak tersimpan di proyek')
    if proj:
        await page.evaluate(f'loadProject({proj})'); await idle(page); await page.wait_for_timeout(300)
        t.check(await page.evaluate('S.isoPath && S.isoPath.pts.length === 3 && IA.frames && IA.frames.length') == n, 'jalur isovist tidak kembali setelah proyek dibuka')
    # laporan memuat bagian animasi isovist
    await page.evaluate('reportOpen()')
    for _ in range(200):
        await page.wait_for_timeout(200)
        if not await page.evaluate('S.busy') and await page.evaluate('(RP.html || "").length > 0'): break
    html = await page.evaluate('RP.html || ""')
    t.check('Animasi isovist sepanjang jalur' in html and 'Cullen' in html and html.count('<svg') >= 2, 'laporan tanpa bagian animasi isovist')
    await page.click('#rpClose')
    # ruas menembus dinding → ditandai
    await page.evaluate("iaStart(); iaClick(20, 12); iaClick(20, 20); iaClick(30, 20); iaFinish()"); await page.wait_for_timeout(300)
    t.check(await page.evaluate('IA.cross.length') >= 1, 'ruas yang menembus dinding tidak terdeteksi')
    # Esc membatalkan pembuatan jalur
    await page.click('#iaMake'); await canvas_click(page, 10, 12); await page.keyboard.press('Escape'); await page.wait_for_timeout(100)
    t.check(await page.evaluate('!IA.building && S.tool !== "isopath"'), 'Esc tidak membatalkan jalur')
    t.fail += page.errs; await page.close()

async def sc_isogif_long(b, t):
    page = await new_page(b)
    await page.evaluate("loadSample('gallery')"); await page.wait_for_timeout(600)
    await page.evaluate(GIF_HOOK)
    # jalur panjang bolak-balik (±400 m → ±2.860 bingkai) → GIF dibatasi
    await page.evaluate("iaStart(); for (let i = 0; i < 41; i++) iaClick(i % 2 ? 20 : 10, 12 + (i % 4 ? 0.01 * i : 0)); iaFinish()"); await page.wait_for_timeout(300)
    n = await page.evaluate('IA.frames.length')
    plan = await page.evaluate("(() => { const p = iaGifPlan(480); return [p.V.W, p.V.H, p.ks.length, p.m, p.delay, p.maxF]; })()")
    t.check(n > 2000 and plan[2] <= 400 and plan[3] > 1 and plan[2] <= plan[5] + 1, f'batas bingkai GIF tidak bekerja: n={n} plan={plan}')
    t0 = time.time()
    await later(page, 'iaGif()'); await page.wait_for_selector('#askModal:not([hidden]) #iaGW', timeout=5000)
    await page.select_option('#iaGW', '480'); await page.click('#askBtns .btn.primary')
    for _ in range(900):
        await page.wait_for_timeout(200)
        if await page.evaluate('!!window.__gif && !S.busy'): break
    g = await page.evaluate('window.__gif')
    t.check(bool(g), 'GIF panjang gagal dibuat')
    if g:
        import base64
        raw = base64.b64decode(g['b64']); im = Image.open(io.BytesIO(raw))
        t.check(im.n_frames == plan[2], f'jumlah bingkai GIF panjang {im.n_frames} ≠ {plan[2]}')
        t.note(f'{n} bingkai jalur → GIF {im.n_frames} bingkai (setiap {plan[3]}), {len(raw) // 1024} KB, {time.time() - t0:.1f} s')
    # batal di tengah pembuatan GIF
    await page.evaluate('window.__gif = null')
    await later(page, 'iaGif()'); await page.wait_for_selector('#askModal:not([hidden]) #iaGW', timeout=5000)
    await page.click('#askBtns .btn.primary'); await page.wait_for_timeout(1200)
    await page.click('#ldCancel'); await page.wait_for_timeout(800)
    t.check(not await page.evaluate('S.busy') and not await page.evaluate('window.__gif'), 'batal GIF tidak menghentikan proses')
    t.fail += [e for e in page.errs if 'dibatalkan' not in e]; await page.close()

async def sc_about(b, t):
    page = await new_page(b)
    await later(page, 'showAbout()'); await page.wait_for_selector('#askModal:not([hidden])', timeout=5000)
    tx = await page.inner_text('#askBody')
    for w in ['wbputra', 'pengabdian', 'GPL-3.0', 'depthmapX', 'laboratorium']:
        t.check(w in tx, f'Tentang tanpa "{w}"')
    keys = await page.evaluate("[...document.querySelectorAll('#askBody .ib')].map(b => b.dataset.info)")
    t.check({'hwCores', 'hwWorkers', 'hwShared', 'hwLimit'} <= set(keys), f'(i) perangkat kurang: {keys}')
    for k in keys:
        await page.click(f'#askBody .ib[data-info="{k}"]'); await page.wait_for_timeout(150)
        body = await page.evaluate("document.querySelector('#infoPop').hidden ? '' : document.querySelector('#infoBody').innerText")
        await page.click('#infoClose'); await page.wait_for_timeout(100)
        t.check(len(body) > 80, f'(i) {k} kosong')
        if k == 'hwLimit': t.check('lapangan sepak bola' in body and ('70.000' in body or '50.000' in body) and 'MB' in body, f'(i) batas VGA tanpa ilustrasi: {body[:160]}')
    await page.keyboard.press('Escape'); await page.wait_for_timeout(150)
    # kredit juga di panel kiri
    t.check('wbputra' in await page.inner_text('.credit'), 'kredit wbputra tidak ada di panel kiri')
    t.fail += page.errs; await page.close()

async def sc_anlayers(b, t):
    """Layer analisis (tampil/sembunyi/hapus) + gabung potongan as jalan segaris."""
    page = await new_page(b)
    roads = []
    for i in range(4):
        for j in range(3):
            roads += [i * 100, j * 100, i * 100, (j + 1) * 100, j * 100, i * 100, (j + 1) * 100, i * 100]
    # ruas x=100 dipecah di y=150; jalan buntu lurus 126 m terpecah 3 potongan (7,5 m; 0,8 m; 118 m) seperti data OSM
    roads = [v for k in range(0, len(roads), 4) for v in roads[k:k + 4] if not (roads[k] == 100 and roads[k + 2] == 100 and roads[k + 1] == 100)]
    roads += [100, 100, 100, 150, 100, 150, 100, 200, 100, 150, 92.5, 150, 92.5, 150, 91.7, 150.01, 91.7, 150.01, -26, 150.2]
    await page.evaluate("(R) => { importLayers({ layers: new Map([['JALAN', { name: 'JALAN', segs: R, color: 1, role: 'axial' }]]), units: 6 }, 'jalan_uji'); return 0; }", roads)
    await page.wait_for_timeout(400)
    t.check(await page.evaluate("document.querySelectorAll('#anList .anrow').length") == 0 and 'Belum ada hasil' in await page.inner_text('#anList'), 'kartu layer analisis tidak kosong di awal')
    await page.evaluate("openStep('stepSeg'); $('#segSrc').value='centre'; $('#segSrc').dispatchEvent(new Event('change')); $('#segSplit').checked=false; $('#segMergeOn').checked=false; $('#segMergeOn').dispatchEvent(new Event('change')); $('#segRadii').value='n'; 0")
    t.check(await page.evaluate("!$('#mergeRow').hidden && $('#segMerge').disabled"), 'baris gabung potongan tidak tampil untuk as jalan')
    await page.click('#btnRunSeg'); await idle(page)
    raw = await page.evaluate("({N: S.seg.N, probe: S.seg.probe})")
    t.check(raw['probe'] == 2, f'petunjuk sambungan semu salah: {raw}')
    await page.wait_for_timeout(6500)
    t.check(await page.evaluate("[...document.querySelectorAll('.toast')].some(e => /sambungan semu/.test(e.innerText))"), 'petunjuk "Gabungkan potongan" tidak muncul')
    # ditampilkan sebagai layer, lalu disembunyikan & ditampilkan lagi
    rows = await page.evaluate("[...document.querySelectorAll('#anList .anrow')].map(r => [r.dataset.an, r.querySelector('input').checked])")
    t.check(rows == [['seg', True]], f'baris layer analisis: {rows}')
    await page.click('#anList .anrow[data-an="seg"] input'); await page.wait_for_timeout(200)
    t.check(await page.evaluate("S.active === 'plan' && !!S.seg && $('#mapTabs [data-map=plan]').classList.contains('on')"), 'menyembunyikan layer tidak kembali ke denah')
    t.check('disembunyikan' in await page.inner_text('#anList .annote'), 'catatan "semua disembunyikan" tidak ada')
    await page.click('#anList .anrow[data-an="seg"] input'); await page.wait_for_timeout(200)
    t.check(await page.evaluate("S.active") == 'seg', 'layer segmen tidak tampil lagi')
    # gabung potongan → jalan buntu satu segmen, choice 0, sama dengan garis utuh
    await page.evaluate("$('#segMergeOn').checked=true; $('#segMergeOn').dispatchEvent(new Event('change')); 0")
    await page.click('#btnRunSeg'); await idle(page)
    mg = await page.evaluate("""(() => { const M = S.seg, ch = M.attrs.get('T1024 Choice'); const i = [...Array(M.N).keys()].find(i => Math.abs(M.segs[4*i] + 26) < 1e-6 || Math.abs(M.segs[4*i+2] + 26) < 1e-6);
      return { N: M.N, info: M.mergeInfo, len: M.len[i], ch: ch[i], conn: M.attrs.get('Connectivity')[i], nUnder: [...Array(M.N).keys()].filter(j => M.len[j] < 10).length }; })()""")
    t.check(mg['N'] == raw['N'] - 2 and mg['info']['joined'] == 2, f'penggabungan salah: {mg}')
    t.check(abs(mg['len'] - 126.00015873) < 1e-6 and mg['ch'] == 0 and mg['conn'] == 2 and mg['nUnder'] == 0, f'jalan buntu gabungan salah: {mg}')
    t.check('Douglas' in (await page.evaluate("INFO.segMerge[1]")), '(i) gabung potongan tanpa metode')
    # DXF memuat PETA_SEGMEN untuk validasi di depthmapX
    dxf = await page.evaluate("(() => { let o = null; const d = window.download; window.download = (n, x) => { o = x; }; try { exportDXF(); } finally { window.download = d; } return o; })()")
    t.check(dxf and dxf.count('\n8\nPETA_SEGMEN\n') == mg['N'], 'DXF tanpa layer PETA_SEGMEN')
    # laporan menyebut penggabungan + rujukan
    await page.evaluate('reportOpen()')
    for _ in range(200):
        await page.wait_for_timeout(200)
        if not await page.evaluate('S.busy') and await page.evaluate('(RP.html || "").length > 0'): break
    html = await page.evaluate('RP.html || ""')
    t.check('Douglas–Peucker' in html and 'Douglas, D. H.' in html, 'laporan tidak menyebut penggabungan potongan')
    await page.click('#rpClose')
    # proyek menyimpan pengaturan gabung; jalankan ulang tidak membangun ulang peta
    txt = await page.evaluate("(async () => { let o = null; const d = window.download; window.download = (n, x) => { o = x; }; try { await saveProject(); } finally { window.download = d; } return o; })()")
    P = json.loads(txt)
    t.check(P['seg'].get('merge') == 1 and P['seg'].get('mergeInfo', {}).get('joined') == 2, 'proyek tanpa pengaturan gabung')
    await page.evaluate("(P) => { void loadProject(P); return 0; }", P); await idle(page); await page.wait_for_timeout(500)
    t.check(await page.evaluate("S.seg && S.seg.merge === 1 && S.seg.N") == mg['N'], 'peta segmen gabungan tidak kembali dari proyek')
    # hapus layer lewat × (dengan konfirmasi); gambar tetap ada; jalankan lagi
    await page.click('#anList .anrow[data-an="seg"] .del'); await page.wait_for_selector('#askModal:not([hidden])', timeout=5000)
    body = await page.inner_text('#askBody')
    t.check('tidak ikut terhapus' in body and 'Peta segmen' in body, f'konfirmasi hapus kurang jelas: {body[:120]}')
    await page.click('#askBtns .btn:not(.primary)'); await page.wait_for_timeout(200)
    t.check(await page.evaluate("!!S.seg"), 'Batal tetap menghapus')
    await page.click('#anList .anrow[data-an="seg"] .del'); await page.wait_for_selector('#askModal:not([hidden])', timeout=5000)
    await page.click('#askBtns .btn.primary'); await page.wait_for_timeout(300)
    t.check(await page.evaluate("!S.seg && S.active === 'plan' && S.layers.length === 1 && rpLastRun('seg') === null && document.querySelectorAll('#anList .anrow').length === 0"), 'hapus layer analisis tidak bersih')
    t.check(await page.evaluate("$('#mapTabs [data-map=seg]').classList.contains('dim')"), 'tab Segmen tidak redup setelah dihapus')
    await page.evaluate("openStep('stepSeg')"); await page.click('#btnRunSeg'); await idle(page)
    t.check(await page.evaluate("S.seg && S.seg.N") == mg['N'], 'analisis ulang dari gambar yang sama gagal')
    # axial juga jadi layer; hanya satu peta tampil
    await page.evaluate("openStep('stepAxial')"); await page.click('#btnRunAxial'); await idle(page)
    rows = await page.evaluate("[...document.querySelectorAll('#anList .anrow')].map(r => [r.dataset.an, r.querySelector('input').checked])")
    t.check(rows == [['axial', True], ['seg', False]], f'satu peta tampil: {rows}')
    # isovist titik & jalur: lapisan atas yang bisa disembunyikan
    await page.evaluate("S.iso = Object.assign(Geo.isovist(50, 50, segsByRole('wall'), planBBox(), {}), {px: 50, py: 50}); refreshAll(); 0")
    await page.click('#anList .anrow[data-an="iso"] input'); await page.wait_for_timeout(150)
    t.check(await page.evaluate("S.isoHide === true && !!S.iso"), 'isovist tidak bisa disembunyikan')
    await page.click('#anList .anrow[data-an="iso"] .del'); await page.wait_for_selector('#askModal:not([hidden])', timeout=5000); await page.click('#askBtns .btn.primary'); await page.wait_for_timeout(200)
    t.check(await page.evaluate("!S.iso && !S.isoHide"), 'isovist tidak terhapus')
    # VGA: hapus juga menghentikan agen dan membersihkan tampilan
    await page.evaluate("void loadSample('gallery'), 0"); await page.wait_for_timeout(500)
    if await page.evaluate("!$('#askModal').hidden"): await page.click('#askBtns .btn.primary')
    await idle(page); await page.wait_for_timeout(400)
    await page.evaluate("openStep('stepVGA')"); await page.fill('#gridSize', '0,5'); await page.click('#btnGrid'); await page.wait_for_timeout(300)
    await page.evaluate('fillAt(20,12)'); await page.wait_for_timeout(600)
    await page.click('#btnRunVGA'); await idle(page)
    t.check(await page.evaluate("!!(S.vga && S.vga.attrNames.length) && document.querySelector('#anList .anrow[data-an=vga] input').checked"), 'layer VGA tidak muncul')
    await page.click('#anList .anrow[data-an="vga"] .del'); await page.wait_for_selector('#askModal:not([hidden])', timeout=5000); await page.click('#askBtns .btn.primary'); await page.wait_for_timeout(300)
    t.check(await page.evaluate("!S.vga && !S.agents && S.active === 'plan' && S.layers.length > 0"), 'hapus VGA tidak bersih')
    await page.evaluate("openStep('stepVGA')"); await page.click('#btnGrid'); await page.wait_for_timeout(300)
    await page.evaluate('fillAt(20,12)'); await page.wait_for_timeout(600); await page.click('#btnRunVGA'); await idle(page)
    t.check(await page.evaluate("!!(S.vga && S.vga.attrNames.length)"), 'VGA tidak bisa dijalankan lagi setelah layer dihapus')
    t.note(f'{raw["N"]} → {mg["N"]} segmen; tampil/sembunyi/hapus/ulang OK')
    t.fail += page.errs; await page.close()

async def sc_jgraph(b, t):
    """J-graph dari isian VGA: kenali ruang, pilih ruang 1 (klik peta), gabung, CSV, proyek, laporan, saran setelah VGA."""
    page = await new_page(b)
    await page.evaluate("goalSet('vga'); void loadSample('gallery'), 0"); await page.wait_for_timeout(700)
    if await page.evaluate("!$('#askModal').hidden"): await page.click('#askBtns .btn.primary')
    await page.evaluate("openStep('stepVGA')"); await page.fill('#gridSize', '0,5'); await page.click('#btnGrid'); await page.wait_for_timeout(300)
    await page.evaluate('fillAt(20,12)'); await page.wait_for_timeout(500)
    t.check(await page.evaluate("$('#vgaNext').hidden && $('#jgDetect').disabled"), 'saran/J-graph aktif sebelum VGA dijalankan')
    await page.click('#btnRunVGA'); await idle(page)
    t.check(await page.evaluate("!$('#vgaNext').hidden && !$('#jgDetect').disabled"), 'saran langkah berikutnya tidak muncul setelah VGA')
    steps = await page.evaluate("GOALS.vga.steps.map(s => s.t)")
    t.check(all(x in steps for x in ['Isovist titik', 'Animasi isovist pergerakan', 'J-graph kedalaman ruang']), f'langkah tujuan VGA tanpa saran: {steps}')
    # saran: isovist → alat isovist aktif
    await page.click('#nxIso'); await page.wait_for_timeout(150)
    t.check(await page.evaluate("S.tool") == 'isovist', 'tombol "Coba isovist" tidak mengaktifkan alat isovist')
    await page.evaluate("setTool('select')")
    # kenali ruang (pintu maks. 1,2 m → 5 ruang); lalu 2,5 m → 8 ruang
    await page.click('#nxJg'); await page.wait_for_timeout(300)
    r1 = await page.evaluate("({k: JG.R.k, e: JG.R.edges.length, disp: S.disp.vga.attr})")
    t.check(r1 == {'k': 5, 'e': 4, 'disp': 'J-graph Room'}, f'pengenalan ruang 1,2 m: {r1}')
    await page.fill('#jgDoor', '2,5'); await page.click('#jgDetect'); await page.wait_for_timeout(300)
    r2 = await page.evaluate("({k: JG.R.k, e: JG.R.edges.length, cells: JG.R.rooms.reduce((a, r) => a + r.cells, 0), n: countFilled()})")
    t.check(r2['k'] == 8 and r2['e'] == 8 and r2['cells'] == r2['n'], f'pengenalan ruang 2,5 m: {r2}')
    # pilih ruang 1 dengan klik di peta (ruang masuk di bawah); Esc membatalkan
    await page.click('#jgPickRoot'); await page.keyboard.press('Escape'); await page.wait_for_timeout(100)
    t.check(await page.evaluate("JG.pick === null && JG.root === -1"), 'Esc tidak membatalkan pemilihan ruang 1')
    await page.click('#jgPickRoot'); await canvas_click(page, 15, -4); await page.wait_for_timeout(250)
    g = await page.evaluate("({root: JG.root, depth: Array.from(JG.G.depth), md0: JG.G.md[0], types: JG.G.type.join(''), rings: JG.G.rings, disp: S.disp.vga.attr, sel: $('#jgRootSel').value, attrs: S.vga.attrNames.filter(n => n.startsWith('J-graph'))})")
    t.check(g['root'] == 0 and g['depth'] == [0, 1, 2, 2, 2, 2, 2, 3] and abs(g['md0'] - 2) < 1e-12 and g['types'] == 'acaaacca' and g['rings'] == 1, f'J-graph dari ruang masuk: {g}')
    t.check(g['disp'] == 'J-graph Depth' and g['sel'] == '0' and len(g['attrs']) == 5, f'atribut/tampilan J-graph: {g}')
    # nilai di sel sama dengan nilai ruang; integrasi = rumus HH
    chk = await page.evaluate("""(() => { const V = S.vga, d = V.attrs.get('J-graph Depth'), rm = V.attrs.get('J-graph Room'); let bad = 0;
      for (let f = 0; f < V.n; f++) { const r = rm[f] - 1; if (d[f] !== JG.G.depth[r]) bad++; }
      const ok = Array.from(JG.G.integ).every((v, i) => Math.abs(v - integrationHH(JG.G.td[i], JG.G.nc[i])) < 1e-12 || (!isFinite(v) && !isFinite(integrationHH(JG.G.td[i], JG.G.nc[i])) ));
      return { bad, ok }; })()""")
    t.check(chk['bad'] == 0 and chk['ok'], f'nilai sel/rumus J-graph: {chk}')
    # dialog J-graph
    await page.click('#jgOpen'); await page.wait_for_timeout(300)
    dlg = await page.evaluate("({open: !$('#jgModal').hidden, nodes: document.querySelectorAll('#jgFig svg circle').length, rows: document.querySelectorAll('#jgTab tbody tr').length, concl: $('#jgConcl').innerText})")
    t.check(dlg['open'] and dlg['nodes'] >= 8 and dlg['rows'] == 8 and 'cincin' in dlg['concl'] and 'r = ' in dlg['concl'], f'dialog J-graph: {dlg["nodes"]}, {dlg["rows"]}')
    await page.click('#jgClose')
    # gabungkan ruang 3 dan 4 lewat klik peta, lalu batalkan
    a, b2 = await page.evaluate("[[JG.R.rooms[2].lx, JG.R.rooms[2].ly], [JG.R.rooms[3].lx, JG.R.rooms[3].ly]]")
    await page.click('#jgMerge'); await canvas_click(page, a[0], a[1]); await canvas_click(page, b2[0], b2[1]); await page.wait_for_timeout(200)
    t.check(await page.evaluate("JG.R.k === 7 && JG.merges.length === 1 && JG.root === 0"), 'gabungkan dua ruang gagal')
    await page.click('#jgUnmerge'); await page.wait_for_timeout(150)
    t.check(await page.evaluate("JG.R.k") == 8, 'batalkan gabungan gagal')
    # ruang 1 lewat daftar
    await page.select_option('#jgRootSel', '1'); await page.wait_for_timeout(200)
    t.check(await page.evaluate("JG.root === 0 && JG.G.maxDepth === 2 && JG.R.rooms[0].area > 300"), 'memilih ruang 1 dari daftar gagal')
    await page.click('#jgPickRoot'); await canvas_click(page, 15, -4); await page.wait_for_timeout(200)
    # CSV
    csv = await page.evaluate("(() => { let o = null; const d = window.download; window.download = (n, x) => { o = x; }; try { jgCSV(); } finally { window.download = d; } return o; })()")
    lines = csv.split('\n')
    t.check(lines[0].startswith('room,area,cells') and len([l for l in lines[1:9] if l]) == 8 and 'room_a,room_b' in csv, 'CSV J-graph tidak lengkap')
    # VGA dijalankan ulang (isian sama) → atribut J-graph kembali
    await page.click('#btnRunVGA'); await idle(page)
    t.check(await page.evaluate("S.vga.attrNames.filter(n => n.startsWith('J-graph')).length === 5 && jgValid()"), 'J-graph hilang setelah VGA dijalankan ulang')
    # laporan
    await page.evaluate('reportOpen()')
    for _ in range(200):
        await page.wait_for_timeout(200)
        if not await page.evaluate('S.busy') and await page.evaluate('(RP.html || "").length > 0'): break
    html = await page.evaluate('RP.html || ""')
    t.check('J-graph' in html and 'Tarjan' in html and 'jgsvg' in html and 'D<sub>k</sub>' in html, 'laporan tanpa bagian J-graph')
    await page.click('#rpClose')
    # proyek: pengaturan J-graph tersimpan dan dihitung ulang
    txt = await page.evaluate("(async () => { let o = null; const d = window.download; window.download = (n, x) => { o = x; }; try { await saveProject(); } finally { window.download = d; } return o; })()")
    P = json.loads(txt)
    t.check(P.get('jgraph', {}).get('doorW') == 2.5 and not any(n.startswith('J-graph') for n in P['vga']['attrs']['names']), 'proyek: J-graph tidak disimpan sebagai pengaturan')
    await page.evaluate("(P) => { void loadProject(P); return 0; }", P); await idle(page); await page.wait_for_timeout(400)
    t.check(await page.evaluate("jgValid() && JG.R.k === 8 && JG.root === 0 && JG.G.md[0] === 2 && $('#jgDoor').value === '2,5'"), 'J-graph tidak kembali dari proyek')
    # isian dihapus lalu diisi sama: layer J-graph tersembunyi sampai VGA dijalankan lagi, lalu kembali
    await page.evaluate("clearFill(); fillAt(20,12); 0"); await page.wait_for_timeout(300)
    t.check(await page.evaluate("![...document.querySelectorAll('#anList .anrow')].some(r => r.dataset.an === 'jgraph') && $('#jgOpen').disabled"), 'layer J-graph tampil tanpa hasil VGA')
    await page.click('#btnRunVGA'); await idle(page)
    t.check(await page.evaluate("jgValid() && S.vga.attrNames.includes('J-graph Depth')"), 'J-graph tidak kembali setelah VGA dengan isian yang sama')
    # grid baru → J-graph tidak berlaku lagi
    await page.fill('#gridSize', '1'); await page.click('#btnGrid'); await page.wait_for_timeout(300)
    if await page.evaluate("!$('#askModal').hidden"): await page.click('#askBtns .btn.primary'); await page.wait_for_timeout(200)
    t.check(await page.evaluate("!jgValid()"), 'J-graph tetap berlaku pada grid baru')
    # ganti bahasa: petunjuk di bawah peta ikut diterjemahkan (perbaikan 1.7.0)
    await page.evaluate("setTool('fill')"); await page.click('#langSw [data-lang="en"]'); await page.wait_for_timeout(400)
    hint = await page.inner_text('#hint'); sch = await page.evaluate("$('#schemeSel option[value=spectral]').textContent")
    t.check(hint.startswith('Click') and sch.startswith('Spectral'), f'petunjuk/skema warna tidak ikut bahasa: {hint[:40]} / {sch}')
    await page.click('#langSw [data-lang="id"]'); await page.wait_for_timeout(300)
    t.note(f'5 → 8 ruang (pintu 1,2 → 2,5 m), ruang 1 = ruang masuk, kedalaman maks. 3, 1 cincin; gabung, CSV, proyek, laporan OK')
    t.fail += page.errs; await page.close()

async def sc_isoedit(b, t):
    """Ubah jalur isovist: seret titik, sisipkan (klik ganda), hapus (klik kanan/Delete), urungkan, perbaiki otomatis."""
    page = await new_page(b)
    await page.evaluate("void loadSample('gallery'), 0"); await page.wait_for_timeout(600)
    if await page.evaluate("!$('#askModal').hidden"): await page.click('#askBtns .btn.primary')
    await page.evaluate("openStep('stepVGA')"); await page.fill('#gridSize', '0,5'); await page.click('#btnGrid'); await page.wait_for_timeout(300)
    await page.evaluate('fillAt(20,12)'); await page.wait_for_timeout(400)
    await page.evaluate("zoomFit(); 0"); await page.wait_for_timeout(200)
    async def scr(wx, wy):
        return await page.evaluate(f"(() => {{ const r = document.querySelector('#map').getBoundingClientRect(); return [r.left + ({wx} - S.view.cx) * S.view.k + r.width / 2, r.top - ({wy} - S.view.cy) * S.view.k + r.height / 2]; }})()")
    # jalur 3 titik: aula → ruang kiri bawah (menembus dinding) → ruang kiri atas
    await page.click('#iaMake')
    for (x, y) in [(20, 5), (5, 5), (5, 20)]: await canvas_click(page, x, y)
    await page.keyboard.press('Enter'); await page.wait_for_timeout(300)
    st = await page.evaluate("({n: S.isoPath.pts.length, cross: IA.cross.slice(), edit: !$('#iaEdit').hidden, fix: !$('#iaFix').disabled})")
    t.check(st['n'] == 3 and len(st['cross']) >= 1 and st['edit'] and st['fix'], f'jalur uji tidak menembus dinding / tombol ubah tidak tampil: {st}')
    orig = await page.evaluate("S.isoPath.pts.map(p => p.slice())")
    # seret titik 2 dengan mouse
    sx, sy = await scr(5, 5); tx, ty = await scr(6, 7)
    await page.mouse.move(sx, sy); await page.wait_for_timeout(80)
    t.check(await page.evaluate("IA.hover") == 1 and 'seret' in (await page.inner_text('#hint')).lower(), 'kursor di atas titik tidak memberi petunjuk seret')
    await page.mouse.down(); await page.mouse.move((sx + tx) / 2, (sy + ty) / 2, steps=4); await page.mouse.move(tx, ty, steps=4); await page.mouse.up(); await page.wait_for_timeout(250)
    p1 = await page.evaluate("S.isoPath.pts[1]")
    t.check(abs(p1[0] - 6) < 0.2 and abs(p1[1] - 7) < 0.2 and await page.evaluate("IA.hist.length") == 1, f'seret titik gagal: {p1}')
    t.check(await page.evaluate("Math.abs(IA.frames[IA.frames.length - 1].d - IA.len) < 1e-9 && Math.abs(IA.len - (Math.hypot(S.isoPath.pts[1][0] - S.isoPath.pts[0][0], S.isoPath.pts[1][1] - S.isoPath.pts[0][1]) + Math.hypot(S.isoPath.pts[2][0] - S.isoPath.pts[1][0], S.isoPath.pts[2][1] - S.isoPath.pts[1][1]))) < 1e-9"), 'bingkai tidak dihitung ulang setelah titik diseret')
    # klik ganda pada garis = sisipkan titik
    mx, my = await scr((20 + p1[0]) / 2, (5 + p1[1]) / 2)
    await page.mouse.dblclick(mx, my); await page.wait_for_timeout(250)
    t.check(await page.evaluate("S.isoPath.pts.length") == 4, 'klik ganda pada garis tidak menyisipkan titik')
    # klik kanan pada titik = hapus
    await page.mouse.click(mx, my, button='right'); await page.wait_for_timeout(250)
    t.check(await page.evaluate("S.isoPath.pts.length") == 3, 'klik kanan pada titik tidak menghapusnya')
    # Delete saat kursor di atas titik
    await page.mouse.dblclick(mx, my); await page.wait_for_timeout(200); await page.mouse.move(mx + 1, my); await page.wait_for_timeout(80)
    await page.keyboard.press('Delete'); await page.wait_for_timeout(200)
    t.check(await page.evaluate("S.isoPath.pts.length") == 3, 'Delete pada titik tidak menghapusnya')
    # urungkan sampai kembali ke jalur awal
    for _ in range(10):
        if not await page.evaluate("IA.hist.length"): break
        await page.click('#iaUndoEdit'); await page.wait_for_timeout(80)
    t.check(await page.evaluate("JSON.stringify(S.isoPath.pts)") == json.dumps(orig, separators=(',', ':')) and await page.evaluate("$('#iaUndoEdit').disabled"), 'urungkan tidak kembali ke jalur awal')
    # titik di luar ruang + perbaiki otomatis
    await page.evaluate("S.isoPath.pts[2] = [-0.8, 18]; iaPrepare(0); refreshAll(); 0")
    bad = await page.evaluate("({cross: IA.cross.length, bad: IA.bad.slice()})")
    t.check(bad['bad'] == [2] and bad['cross'] >= 1, f'titik di luar ruang tidak ditandai: {bad}')
    await page.click('#iaFix'); await page.wait_for_timeout(400)
    fx = await page.evaluate("({n: S.isoPath.pts.length, cross: IA.cross.length, bad: IA.bad.length, start: S.isoPath.pts[0], end: S.isoPath.pts[S.isoPath.pts.length - 1], fix: $('#iaFix').disabled, filled: S.isoPath.pts.every(p => { const G = S.vga.grid; return S.vga.filled[Math.floor((p[1] - G.y0) / G.s) * G.w + Math.floor((p[0] - G.x0) / G.s)]; })})")
    t.check(fx['cross'] == 0 and fx['bad'] == 0 and fx['n'] > 3 and fx['start'] == orig[0] and fx['filled'] and fx['fix'], f'perbaikan otomatis: {fx}')
    t.check('diperbaiki' in (await toast_last(page)).lower() or 'bebas' in (await toast_last(page)).lower(), 'pesan hasil perbaikan tidak muncul')
    await page.click('#iaUndoEdit'); await page.wait_for_timeout(200)
    t.check(await page.evaluate("S.isoPath.pts.length === 3 && IA.bad.length === 1"), 'urungkan perbaikan otomatis gagal')
    await page.click('#iaFix'); await page.wait_for_timeout(300)
    # putar & GIF tetap jalan setelah diubah; proyek menyimpan jalur yang sudah diubah
    await page.click('#iaPlay'); await page.wait_for_timeout(500); await page.click('#iaPlay')
    t.check(await page.evaluate("IA.k > 0"), 'animasi tidak berjalan setelah jalur diubah')
    txt = await page.evaluate("(async () => { let o = null; const d = window.download; window.download = (n, x) => { o = x; }; try { await saveProject(); } finally { window.download = d; } return o; })()")
    P = json.loads(txt)
    t.check(len(P['isoPath']['pts']) == fx['n'], 'proyek tidak menyimpan jalur yang diubah')
    t.note(f"seret, sisip, hapus, urungkan OK; perbaikan otomatis: {st['n']} → {fx['n']} titik, 0 ruas menembus dinding")
    t.fail += page.errs; await page.close()

async def sc_isospeed(b, t):
    """Properti isovist: tooltip/(i) untuk OSM, perkiraan diukur, peringatan + "tanpa properti isovist", validasi sampel."""
    page = await new_page(b)
    tip = await page.evaluate("(TIPS_SIMPLE['#vgaIso'] || []).join(' ') + ' ' + TIPS['#vgaIso']")
    t.check('OSM' in tip and 'evakuasi' in tip and 'Anda yang memutuskan' in tip and 'hilangkan centang' not in tip.lower(), f'tooltip Properti isovist tidak netral: {tip}')
    info = await page.evaluate("INFO.vgaIso[1]")
    t.check('Anda yang memutuskan' in info and 'jalur evakuasi' in info and 'Max Radial' in info and 'Validasi otomatis' in info and 'Perkiraan waktu' in info and 'otomatis.' not in info.split('Validasi otomatis')[0], '(i) Properti isovist tanpa penjelasan keputusan/evakuasi/perkiraan/validasi')
    await page.evaluate("void loadSample('gallery'), 0"); await page.wait_for_timeout(600)
    if await page.evaluate("!$('#askModal').hidden"): await page.click('#askBtns .btn.primary')
    await page.evaluate("openStep('stepVGA')"); await page.fill('#gridSize', '0,5'); await page.click('#btnGrid'); await page.wait_for_timeout(300)
    await page.evaluate('fillAt(20,12)'); await page.wait_for_timeout(500)
    await page.evaluate("$('#vgaIso').checked = true; $('#vgaGlobal').checked = true")
    c = await page.evaluate("(() => { const c = isoCostSample(); return c && [c.n, c.ms, c.walls, c.fast]; })()")
    t.check(bool(c) and 0 < c[0] <= 24 and c[1] > 0 and c[2] > 0, f'sampel biaya isovist tidak masuk akal {c}')
    e = await page.evaluate("(() => { const e = estimateVGA(countFilled(), vgaOpts()); return [e.t, e.tIso]; })()")
    t.check(e[1] > 0 and e[0] >= e[1], f'perkiraan isovist tidak terpisah {e}')
    await page.click('#btnRunVGA'); await idle(page); await page.wait_for_timeout(1300)
    r = await page.evaluate("(() => { const r = S.runs.filter(x => x.type === 'vga').pop(); return r && [r.iso, r.isoCheck && r.isoCheck.ok, r.isoCheck && r.isoCheck.maxRel, r.secs, r.estSecs, r.isoSecs, r.isoEstSecs]; })()")
    t.check(r and r[0] and r[1] and r[2] <= 1e-4 and r[3] > 0 and r[4] > 0 and r[5] is not None, f'log VGA tanpa waktu/validasi isovist {r}')
    t.note(f'galeri: {c[2]} dinding, isovist {c[1]:.3f} md/sel (sampel {c[0]}, metode {"cepat" if c[3] else "lengkap"}); VGA {r[3]:.2f} s (perkiraan {r[4]:.2f} s), isovist {r[5]:.2f} s (perkiraan {r[6]:.2f} s); validasi selisih maks {r[2]:.1e}')
    toasts = ' | '.join(await page.evaluate("[...document.querySelectorAll('.toast')].map(x => x.innerText)"))
    t.check('Validasi isovist' in toasts and 'perkiraan' in toasts, f'pesan validasi/waktu tidak tampil: {toasts[:300]}')
    # properti sel VGA = alat isovist titik (metode & dinding sama)
    d = await page.evaluate("""(() => { const V = S.vga, A = V.attrs.get('Isovist Area'), O = V.attrs.get('Isovist Occlusivity'); let m = 0;
      for (const f of [0, 13, 77, V.n - 1]) { const g = Geo.isovist(V.px[f], V.py[f], segsByRole('wall'), planBBox());
        m = Math.max(m, Math.abs(g.area - A[f]) / g.area, Math.abs(g.occlusivity - O[f]) / Math.max(1, g.perimeter)); } return m; })()""")
    t.check(d < 1e-9, f'properti isovist sel ≠ alat isovist titik ({d})')
    # laporan: tabel validasi memuat baris isovist cepat vs lengkap
    await page.evaluate("RP.html = ''; reportOpen()")
    for _ in range(200):
        await page.wait_for_timeout(200)
        if not await page.evaluate('S.busy') and await page.evaluate('(RP.html || "").length > 0'): break
    html = await page.evaluate('RP.html || ""')
    t.check('Isovist cepat vs lengkap' in html, 'laporan tanpa baris validasi isovist')
    await page.click('#rpClose'); await page.wait_for_timeout(200)
    # peringatan bila lama: perkiraan isovist dibuat besar → dialog dengan pilihan "tanpa properti isovist"
    await page.evaluate("window._isoSec = isoSeconds; isoSeconds = () => 400; $('#vgaIso').checked = true")
    n_before = await page.evaluate("S.runs.filter(x => x.type === 'vga').length")
    await later(page, 'runVGA()')
    await page.wait_for_selector('#askModal:not([hidden])', timeout=5000)
    btns = await page.evaluate("[...document.querySelectorAll('#askBtns .btn')].map(x => x.textContent)")
    body = await page.inner_text('#askBody')
    t.check(any('Tanpa properti isovist' in x for x in btns) and 'Properti isovist' in body and 'jalur evakuasi' in body, f'dialog lama tanpa pilihan "tanpa properti isovist": {btns}')
    t.check('di antaranya properti isovist' in body, 'tabel perkiraan tanpa baris isovist')
    # Batal → tidak berjalan
    await page.click("#askBtns .btn:has-text('Batal')"); await page.wait_for_timeout(300)
    t.check(await page.evaluate("S.runs.filter(x => x.type === 'vga').length") == n_before and await page.evaluate("$('#vgaIso').checked"), 'Batal tetap menjalankan VGA / mengubah centang')
    await later(page, 'runVGA()')
    await page.wait_for_selector('#askModal:not([hidden])', timeout=5000)
    await page.click("#askBtns .btn:has-text('Tanpa properti isovist')"); await idle(page); await page.wait_for_timeout(300)
    r2 = await page.evaluate("(() => { const r = S.runs.filter(x => x.type === 'vga').pop(); return [S.runs.filter(x => x.type === 'vga').length, r.iso, r.global, $('#vgaIso').checked]; })()")
    t.check(r2[0] == n_before + 1 and r2[1] is False and r2[2] is True and r2[3] is False, f'"tanpa properti isovist" tidak tepat {r2}')
    await page.evaluate("isoSeconds = window._isoSec")
    t.fail += page.errs; await page.close()

async def sc_recheck(b, t):
    """Verifikasi ulang perhitungan di laporan: validator independen untuk VGA, isovist titik & jalur, J-graph;
    tabel statistik, contoh hitung manual, Lampiran D, CSV; dan uji bahwa kesalahan yang disengaja TERTANGKAP."""
    page = await new_page(b)
    await page.evaluate("void loadSample('gallery'), 0"); await page.wait_for_timeout(700)
    if await page.evaluate("!$('#askModal').hidden"): await page.click('#askBtns .btn.primary')
    await page.evaluate("openStep('stepVGA')"); await page.fill('#gridSize', '0,5'); await page.click('#btnGrid'); await page.wait_for_timeout(300)
    await page.evaluate('fillAt(20,12)'); await page.wait_for_timeout(500)
    await page.evaluate("$('#vgaGlobal').checked = true; $('#vgaLocal').checked = true; $('#vgaIso').checked = true")
    await page.click('#btnRunVGA'); await page.wait_for_timeout(800)
    if await page.evaluate("!$('#askModal').hidden"): await page.click('#askBtns .btn.primary')
    await idle(page)
    await page.evaluate("isovistAt(12.3, 9.1)")
    await page.evaluate("IA.building = true; IA.pts = [[10,12],[20,12],[20,4]]; iaFinish(true)"); await page.wait_for_timeout(400)
    await page.click('#nxJg'); await page.wait_for_timeout(300)
    await page.evaluate("jgStartPick('root'); jgPickAt(15, -4)"); await page.wait_for_timeout(300)
    async def build_report():
        await page.evaluate("RP.html = ''; $('#reportModal').hidden ? reportOpen() : reportRefresh()")
        for _ in range(400):
            await page.wait_for_timeout(200)
            if not await page.evaluate('S.busy') and await page.evaluate('(RP.html || "").length > 0'): break
        await page.wait_for_timeout(500)
        return await page.evaluate("""(() => { const d = document.querySelector('#rpFrame').contentDocument, tx = d.body.innerText;
          return { h1: [...d.querySelectorAll('h1')].map(h => h.textContent), sec: [...d.querySelectorAll('h2')].filter(h => /Verifikasi ulang|re-computation/.test(h.textContent)).length,
            vbad: [...d.querySelectorAll('.vbad')].length, vok: [...d.querySelectorAll('.vok')].length, worked: d.querySelectorAll('ol.worked').length, vdata: d.querySelectorAll('table.vdata').length,
            appD: /Data validasi per elemen|Per-element validation data/.test(tx), stats: /MAPE/.test(tx) && /RMSE/.test(tx), tx }; })()""")
    st = await build_report()
    t.check(any('Validasi independen' in h for h in st['h1']), f'bab validasi independen tidak ada: {st["h1"]}')
    t.check(st['sec'] >= 3 and st['worked'] >= 2 and st['vdata'] >= 10 and st['appD'] and st['stats'], f'bagian verifikasi kurang: sec {st["sec"]}, contoh {st["worked"]}, tabel data {st["vdata"]}')
    t.check(st['vbad'] == 0 and st['vok'] >= 30, f'validasi menemukan beda / lulus terlalu sedikit: vbad {st["vbad"]}, vok {st["vok"]}')
    t.check('Isovist titik' in st['tx'] and 'Contoh perhitungan manual' in st['tx'] and 'Integration [HH] = D' in st['tx'], 'isovist titik / contoh hitung manual tidak tampil')
    v = await page.evaluate("""(() => { const V = VAL.last, o = {}; for (const k of ['vga', 'isoPoint', 'isoPath', 'jg']) { const R = V[k]; if (!R) { o[k] = null; continue; }
        o[k] = { n: R.ids.length, comps: R.comps.length, bad: R.comps.filter(c => c.group !== 'exact' && !c.allWithin).map(c => c.label), checks: (R.checks || []).every(c => c.ok) }; }
      return o; })()""")
    t.note(json.dumps(v))
    t.check(all(v[k] and not v[k]['bad'] and v[k]['checks'] for k in ['vga', 'isoPoint', 'isoPath', 'jg']) and v['vga']['comps'] >= 20 and v['isoPath']['n'] == 30,
            f'hasil validasi: {v}')
    # CSV
    csv = await page.evaluate('valCSV()')
    lines = csv.strip().split('\n')
    t.check(lines[0].startswith('analisis,ukuran,jenis,elemen,x,y,nilai_aplikasi,nilai_validator') and len(lines) > 500 and all(l.endswith(',1') for l in lines[1:]), f'CSV validasi: {len(lines)} baris, contoh {lines[1][:80] if len(lines) > 1 else ""}')
    await page.click('#rpValCsv'); await page.wait_for_timeout(300)
    d = await page.evaluate("window.__dl.filter(x => /validasi_sintaksruang_\\d{8}\\.csv$/.test(x[0])).pop() || null")
    t.check(d and d[1] == len(csv) and d[2].startswith('analisis,ukuran'), f'tombol Data validasi (CSV): {d[:2] if d else None}')
    # bahasa Inggris: teks validasi ikut berganti (cache per bahasa)
    await page.select_option('#rpLang', 'en')
    for _ in range(300):
        await page.wait_for_timeout(200)
        if not await page.evaluate('S.busy') and await page.evaluate("(RP.html || '').includes('<html lang=' + String.fromCharCode(34) + 'en')"): break
    await page.wait_for_timeout(400)
    en = await page.evaluate("document.querySelector('#rpFrame').contentDocument.body.innerText")
    t.check('Independent re-computation' in en and 'Worked example' in en and 'garis pandang' not in en and 'Pemeriksaan' not in en, 'laporan EN: teks validasi masih bahasa Indonesia')
    await page.select_option('#rpLang', 'id'); await page.wait_for_timeout(300)
    await idle(page)
    # uji bahwa kesalahan TERTANGKAP (1): satu nilai Visual Entropy pada sel sampel sengaja diubah 1 %
    bad = await page.evaluate("""(() => { const V = S.vga, col = 'Visual Entropy', ids = VAL.last.vga.ids, f = ids[Math.floor(ids.length / 2)];
      const arr = V.attrs.get(col); window._valOrig = [col, f, arr[f]]; arr[f] *= 1.01; VAL.cache.clear(); return f; })()""")
    st2 = await build_report()
    flagged = await page.evaluate("VAL.last.vga.comps.filter(c => !c.allWithin).map(c => [c.label, c.maxId, +c.maxPct.toFixed(3), c.n - c.within])")
    t.check(st2['vbad'] >= 1 and flagged == [['Visual Entropy', bad, 1.0, 1]], f'kesalahan 1 % pada satu sel tidak tertangkap tepat: {flagged}, vbad {st2["vbad"]}')
    await page.evaluate("(() => { const [c, f, v] = window._valOrig; S.vga.attrs.get(c)[f] = v; })()")
    # (2): bias sistematis +1 % pada SEMUA sel ukuran utama → semua sel sampel berbeda, ME > 0, kemiringan b ≈ 1,01
    await page.evaluate("(() => { const a = S.vga.attrs.get('Visual Integration [HH]'); window._valAll = Float64Array.from(a); for (let i = 0; i < a.length; i++) a[i] *= 1.01; VAL.cache.clear(); })()")
    await build_report()
    c = await page.evaluate("(() => { const c = VAL.last.vga.comps.find(x => x.label === 'Visual Integration [HH]'); return [c.n, c.within, c.me > 0, +c.slope.toFixed(4), +c.mape.toFixed(3)]; })()")
    t.check(c[1] == 0 and c[2] and abs(c[3] - 1.01) < 1e-3 and abs(c[4] - 1.0) < 1e-3, f'bias +1 % tidak tertangkap: {c}')
    await page.evaluate("(() => { S.vga.attrs.set('Visual Integration [HH]', window._valAll); VAL.cache.clear(); })()")
    t.note(f'kesalahan disengaja tertangkap: 1 sel (Visual Entropy, sel {bad}) dan bias +1 % (b = {c[3]}, MAPE {c[4]} %)')
    await page.click('#rpClose'); await page.wait_for_timeout(200)
    t.fail += page.errs; await page.close()

SCENARIOS = [('Asap: menu, (i), bantuan, tooltip', sc_smoke), ('Tutorial bangunan (VGA, isovist, agen, ekspor)', sc_building),
             ('Tutorial kota (unlink, axial, segmen, rumus, kolom)', sc_urban), ('UPM 10 tahap + desain usulan', sc_upm),
             ('Peta OSM + halte (tiruan)', sc_osm), ('Server OSM cadangan (pindah server, pecah petak, API, sibuk, offline, batal)', sc_failover), ('Pemandu (3 tur)', sc_tours), ('Kasus tepi & pesan galat', sc_edge),
             ('Bahasa ID/EN', sc_lang), ('Laporan A4 (ID & EN)', sc_report), ('Notifikasi pembaruan + Refresh', sc_update),
             ('Mulai di sini (pilih analisis, kartu tujuan)', sc_start), ('Animasi isovist (jalur, putar, CSV, GIF, proyek, laporan)', sc_isoanim),
             ('GIF jalur panjang (batas bingkai, batal)', sc_isogif_long), ('Tentang & info perangkat', sc_about),
             ('Layer analisis + gabung potongan as jalan', sc_anlayers),
             ('J-graph kedalaman ruang + saran setelah VGA', sc_jgraph),
             ('Ubah jalur isovist (seret, sisip, hapus, perbaiki)', sc_isoedit),
             ('Properti isovist cepat: perkiraan, peringatan, validasi, OSM', sc_isospeed),
             ('Verifikasi ulang perhitungan di laporan (validator independen)', sc_recheck)]

async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path=CHROME, args=['--no-sandbox']) if CHROME else await p.chromium.launch()
        for rep in range(REPEAT):
            for name, fn in SCENARIOS:
                if ONLY and ONLY not in name: continue
                t = T(name); t0 = time.time()
                try: await asyncio.wait_for(fn(b, t), timeout=240)
                except Exception as e: t.fail.append('EXCEPTION: ' + ''.join(traceback.format_exception_only(type(e), e)).strip()[:400])
                RESULTS.append((rep + 1, name, t, time.time() - t0))
                status = 'LULUS' if not t.fail else 'GAGAL'
                print(f'[{rep + 1}] {status:5s} {name} ({time.time() - t0:.1f} s)' + (' · ' + '; '.join(t.notes) if t.notes else ''), flush=True)
                for f in t.fail: print('      -', f[:300], flush=True)
        await b.close()
    if LANG_UI == 'en':
        with open(MISS_OUT, 'w', encoding='utf8') as f: f.write('\n'.join(sorted(MISS)))
        with open(MISS_OUT.replace('.txt', '_dom.txt'), 'w', encoding='utf8') as f: f.write('\n'.join(sorted(DOM)))
        print(f'teks tanpa terjemahan (EN): {len(MISS)} → {MISS_OUT}; teks tampil: {len(DOM)}')
    bad = sum(1 for r in RESULTS if r[2].fail)
    print(f'\nRINGKASAN: {len(RESULTS) - bad}/{len(RESULTS)} skenario lulus')
if __name__ == '__main__': asyncio.run(main())
