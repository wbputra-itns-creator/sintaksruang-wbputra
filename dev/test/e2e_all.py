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
        lo = C_LON + 0.0015 + k * 0.0025          # pada grid titik jalan barat–timur → simpang = titik bersama (seperti OSM)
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
ISLAND = {}   # 1.20.0: jawaban is_in (pulau) untuk peta lokasi bertingkat; kosong = tidak ada pulau
def overpass_mock(body):
    q = unquote_plus(parse_qs(body)['data'][0])
    if 'is_in(' in q:
        return {'elements': [ISLAND['el']] if ISLAND.get('el') else []}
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

async def new_page(b, netguard=False, autosave=False, landing=False):
    page = await b.new_page(viewport={'width': VW, 'height': VH})
    page.errs = []
    page.on('pageerror', lambda e: page.errs.append('pageerror: ' + str(e)))
    page.on('console', lambda m: page.errs.append('console: ' + m.text) if m.type == 'error' else None)
    page.on('dialog', lambda d: asyncio.ensure_future(d.dismiss()))
    async def h_tile(route): await route.fulfill(status=200, body=PNG, headers={'Content-Type': 'image/png', 'Access-Control-Allow-Origin': '*'})
    async def h_over(route): await route.fulfill(status=200, body=json.dumps(overpass_mock(route.request.post_data)), headers={'Content-Type': 'application/json', 'Access-Control-Allow-Origin': '*'})
    async def h_nom(route): await route.fulfill(status=200, body=json.dumps([{'display_name': 'Malioboro, Yogyakarta', 'lat': '-7.7926', 'lon': '110.3658', 'boundingbox': ['-7.7966', '-7.7886', '110.3618', '110.3698']}]), headers={'Content-Type': 'application/json', 'Access-Control-Allow-Origin': '*'})
    await page.route(re.compile(r'https://tile\.openstreetmap\.org/.*'), h_tile)
    await page.route(re.compile(r'https://server\.arcgisonline\.com/.*'), h_tile)   # citra satelit tiruan
    async def h_api(route): await route.fulfill(status=200, body=osm_api_xml(route.request.url), headers={'Content-Type': 'text/xml', 'Access-Control-Allow-Origin': '*'})
    await page.route(is_overpass, h_over)
    await page.route(is_osm_api, h_api)
    await page.route(re.compile(r'https://nominatim.*'), h_nom)
    if not autosave: await page.add_init_script("try { localStorage.setItem('sr_autosave', 'off'); } catch (e) {}")   # skenario lama: tanpa tawaran pemulihan
    if not netguard: await page.add_init_script("try { localStorage.setItem('sr_netguard', 'off'); } catch (e) {}")   # skenario lama: tanpa dialog kesiapan jaringan
    if LANG_UI: await page.add_init_script("try { localStorage.setItem('sr_lang', '%s'); } catch (e) {}" % LANG_UI)
    if not landing: await page.add_init_script("try { localStorage.setItem('sr_landing', 'skip'); } catch (e) {}")   # skenario lama: langsung ke aplikasi (halaman depan diuji di sc_landing)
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
    # lebar di luar batas → dibatasi 10.000 m (sejak 1.20.0; sebelumnya 2.000 m)
    await page.fill('#osmW', '13500'); await page.press('#osmW', 'Enter'); await page.dispatch_event('#osmW', 'change'); await page.wait_for_timeout(150)
    t.check(await page.evaluate('OP.width') == 10000 and 'maksimum' in (await toast_last(page)).lower(), 'lebar > 10000 tidak dibatasi')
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

async def sc_export(b, t):
    """Ekspor untuk publikasi (1.11.0): parameter di CSV/PNG/SVG, SVG peta, scatter PNG/SVG/CSV."""
    page = await new_page(b)
    await page.evaluate("""window.__full = []; window.download = (n, x) => { if (x instanceof Blob) window.__full.push([n, 'BLOB', x.size, x.type]); else window.__full.push([n, 'TEXT', String(x)]); }; 0""")
    await page.evaluate("loadSample('gallery')"); await page.wait_for_timeout(600)
    await page.evaluate("openStep('stepVGA')"); await page.wait_for_timeout(300)
    await page.fill('#gridSize', '1'); await page.click('#btnGrid'); await page.wait_for_timeout(300)
    await page.evaluate('fillAt(20,12)'); await page.wait_for_timeout(600)
    await page.check('#vgaGlobal'); await page.check('#vgaLocal'); await page.uncheck('#vgaIso')
    await page.click('#btnRunVGA'); await idle(page); await page.evaluate("setActive('vga')")
    await page.evaluate('exportCSV()'); await idle(page); await page.evaluate('exportCSV({ plain: true })'); await idle(page)
    full = await page.evaluate('window.__full')
    csvs = [x[2] for x in full if x[0].endswith('_vga.csv')]
    t.check(len(csvs) == 2, f'CSV VGA tidak terunduh 2× ({len(csvs)})')
    if len(csvs) == 2:
        a, plain = csvs[0].lstrip('\ufeff'), csvs[1].lstrip('\ufeff')
        com = [l for l in a.split('\n') if l.startswith('#')]
        t.check(a.startswith('# SintaksRuang') and any('grid 1 ' in l for l in com) and any('radius n' in l for l in com), 'baris parameter CSV tidak lengkap: ' + ' | '.join(com)[:200])
        t.check('\n'.join(l for l in a.split('\n') if not l.startswith('#')) == plain, 'data CSV + parameter ≠ CSV saja')
        t.check(not plain.startswith('#') and plain.startswith('Ref,x,y'), 'CSV saja masih berisi baris parameter')
        r = await page.evaluate('(t) => { const P = parseCSVText(t); return [P.head[0], P.rows.length, S.vga.n]; }', csvs[0])
        t.check(r[0] == 'Ref' and r[1] == r[2], f'CSV + parameter tidak terbaca ulang oleh impor tabel: {r}')
    # SVG peta
    await page.evaluate('exportSVG()'); await idle(page)
    svg = await page.evaluate("window.__full.filter(x => x[0].endsWith('_vga.svg')).map(x => x[2]).pop() || ''")
    ok = await page.evaluate("(s) => { const d = new DOMParser().parseFromString(s, 'image/svg+xml'); return !d.querySelector('parsererror') && d.documentElement.tagName === 'svg'; }", svg)
    t.check(ok, 'SVG peta VGA tidak valid')
    t.check('<desc>' in svg and 'grid 1 ' in svg and 'vga-cells' in svg, 'SVG peta tanpa parameter/sel')
    # luas sel di SVG = jumlah sel terisi × (ukuran sel)² (dihitung dari persegi gabungan "h…v…")
    cells = await page.evaluate("""(s) => { const d = new DOMParser().parseFromString(s, 'image/svg+xml'); let a = 0;
        for (const p of d.querySelectorAll('#vga-cells path')) for (const m of p.getAttribute('d').matchAll(/h([\\d.]+)v([\\d.]+)/g)) a += (+m[1]) * (+m[2]);
        const G = S.vga.grid, W = 1400 - 60, bb = expBBox(), k = W / (bb.x1 - bb.x0); return [a / Math.pow(G.s * k, 2), S.vga.n]; }""", svg)
    t.check(abs(cells[0] - cells[1]) < 0.5, f'SVG: luas sel {cells[0]:.2f} ≠ jumlah sel {cells[1]}')
    # PNG dengan dan tanpa parameter
    await page.evaluate('exportPNG()'); await idle(page); await page.evaluate('exportPNG({ noParams: true })'); await idle(page)
    pngs = await page.evaluate("window.__full.filter(x => x[0].endsWith('_vga.png')).map(x => x[2])")
    t.check(len(pngs) == 2 and pngs[0] > pngs[1] > 1000, f'PNG dengan/tanpa parameter: {pngs}')
    # scatter
    await page.select_option('#scX', 'Connectivity'); await page.select_option('#scY', 'Visual Integration [HH]'); await page.wait_for_timeout(200)
    for k in ['png', 'svg', 'csv']: await page.click('#sc' + k.capitalize()); await idle(page)
    sc = await page.evaluate("window.__full.filter(x => /_scatter_/.test(x[0]))")
    t.check(len(sc) == 3, f'scatter: {len(sc)} file')
    scsv = next((x[2] for x in sc if x[0].endswith('.csv')), '')
    rows = [l.split(',') for l in scsv.lstrip('\ufeff').split('\n') if l and not l.startswith('#')][1:]
    xs = [float(r[3]) for r in rows if r[3] and r[4]]; ys = [float(r[4]) for r in rows if r[3] and r[4]]
    n = len(xs); mx = sum(xs) / n; my = sum(ys) / n
    sxy = sum((x - mx) * (y - my) for x, y in zip(xs, ys)); sxx = sum((x - mx) ** 2 for x in xs); syy = sum((y - my) ** 2 for y in ys)
    m = re.search(r'R2 = ([\d.e+-]+)', scsv)
    t.check(m and abs(float(m.group(1)) - sxy * sxy / sxx / syy) < 1e-6, f'R² scatter CSV ≠ hitung ulang ({m and m.group(1)} vs {sxy * sxy / sxx / syy:.8f})')
    t.check(n == await page.evaluate('S.vga.n'), 'scatter CSV tidak memuat semua sel')
    # axial: jumlah garis di SVG = jumlah garis axial
    await later(page, "loadSample('town')"); await ask_ok(page, 500)
    await page.evaluate("openStep('stepAxial')"); await page.fill('#axRadii', 'n,3'); await page.click('#btnRunAxial'); await idle(page)
    await page.evaluate("setActive('axial')"); await page.evaluate('exportSVG()'); await idle(page)
    svg = await page.evaluate("window.__full.filter(x => x[0].endsWith('_axial.svg')).map(x => x[2]).pop() || ''")
    nl = await page.evaluate("(s) => { const d = new DOMParser().parseFromString(s, 'image/svg+xml'); let c = 0; for (const p of d.querySelectorAll('#axial path')) c += (p.getAttribute('d').match(/M/g) || []).length; return [c, S.axial.lines.length / 4]; }", svg)
    t.check(nl[0] == nl[1], f'SVG axial: {nl[0]} garis, seharusnya {nl[1]}')
    # bahasa Inggris: isi parameter ikut bahasa antarmuka
    await page.click('#langSw button[data-lang=en]'); await page.wait_for_timeout(400)
    await page.evaluate('exportCSV()'); await idle(page)
    en = await page.evaluate("window.__full.filter(x => x[0].endsWith('_axial.csv')).map(x => x[2]).pop() || ''")
    t.check('# Map: Axial map' in en and 'Axial analysis:' in en, 'parameter CSV tidak berbahasa Inggris')
    await page.click('#langSw button[data-lang=id]'); await page.wait_for_timeout(300)
    t.note(f'VGA {cells[1]} sel; SVG {len(svg) // 1024} KB; scatter R² cocok; {nl[0]} garis axial')
    t.fail += page.errs; await page.close()

async def sc_netcheck(b, t):
    page = await new_page(b, netguard=True)
    await page.evaluate("loadSample('town')"); await page.wait_for_timeout(400)
    # 1. periksa dari panel 3: contoh jaringan jalan punya 4 garis yang berhenti sebelum garis lain (0,2–1,6 m)
    await page.evaluate("openStep('stepAxial')"); await page.click('#btnNetAx'); await page.wait_for_timeout(300)
    r = await page.evaluate("[!$('#netPanel').hidden, NET.R.status, NET.R.counts.gap || 0, NET.R.comps.length, $('#netModel').value, +$('#netSnap').value.replace(',', '.')]")
    t.check(r[0] and r[1] == 'bad' and r[2] == 4 and r[4] == 'axial' and r[5] == 2, f'pemeriksaan contoh: {r}')
    t.check(await page.locator('#netList li[data-i]').count() == 4 and 'Belum siap' in await page.inner_text('#netStatus'), 'daftar temuan / status tidak tampil')
    # 2. klik temuan → peta zoom ke lokasi
    await page.click('#netList li[data-i="0"] span'); await page.wait_for_timeout(200)
    z = await page.evaluate("(() => { const o = NET.R.issues[0]; return [NET.sel, Math.hypot(S.view.cx - (o.x + o.tx) / 2, S.view.cy - (o.y + o.ty) / 2), S.view.k]; })()")
    t.check(z[0] == 0 and z[1] < 1e-6 and z[2] > 2, f'klik temuan tidak zoom {z}')
    # 3. kecualikan satu temuan, pratinjau, terapkan
    await page.click('#netList li[data-i="3"] input'); await page.wait_for_timeout(100)
    await page.click('#netPreview'); await page.wait_for_timeout(300)
    pv = await page.evaluate("[NET.prev && NET.prev.changes.length, NET.prev && NET.prev.after.counts.gap]")
    t.check(pv == [3, 1], f'pratinjau: {pv}')
    t.check('Pratinjau' in await page.inner_text('#netPrevInfo'), 'ringkasan pratinjau tidak tampil')
    await page.click('#netApply'); await page.wait_for_timeout(400)
    st = await page.evaluate("[S.layers.map(l => [l.name, l.role, l.visible]), NET.R.counts.gap || 0, S.undo.length && S.undo[S.undo.length - 1].type]")
    t.check(st[0] == [['AXIAL', 'ignore', False], ['AXIAL (rapi)', 'axial', True]] and st[1] == 1 and st[2] == 'netfix', f'terapkan: {st}')
    # garis yang dirapikan kini tersambung pada graf axial aplikasi
    deg = await page.evaluate("(() => { const L = segsByRole('axial'), G = Geo.axialGraph(L, 0, resolveLinks(L)); let z = 0; for (let i = 0; i < L.length / 4; i++) if (G.st[i + 1] === G.st[i]) z++; return [L.length / 4, z]; })()")
    t.check(deg == [25, 0], f'graf setelah dirapikan {deg}')
    # 4. undo mengembalikan layer asli
    await page.keyboard.press('Control+z'); await page.wait_for_timeout(300)
    st = await page.evaluate("[S.layers.map(l => [l.name, l.role, l.visible]), NET.R.counts.gap || 0]")
    t.check(st == [[['AXIAL', 'axial', True]], 4], f'undo: {st}')
    # 5. analisis axial: dialog kesiapan → tetap jalankan; tercatat di laporan
    await page.click('#netClose'); await page.click('#btnRunAxial')
    await page.wait_for_selector('#askModal:not([hidden])', timeout=5000)
    t.check('belum siap' in (await page.inner_text('#askModal')).lower(), 'dialog kesiapan tidak muncul')
    await page.click('#askBtns .btn:has-text("Tetap jalankan")'); await idle(page)
    t.check(await page.evaluate("!!S.axial && S.runs.some(r => r.type === 'netcheck' && r.ack)"), 'axial tidak berjalan / keputusan tidak dicatat')
    # dijalankan lagi tanpa perubahan → tidak bertanya lagi
    await page.click('#btnRunAxial'); await page.wait_for_timeout(400)
    t.check(await page.evaluate("$('#askModal').hidden"), 'dialog muncul lagi untuk data yang sama')
    await idle(page)
    # 6. rapikan semua lalu jalankan: tanpa dialog
    await page.click('#btnNetAx'); await page.wait_for_timeout(200)
    t.check(await page.locator('#netList li[data-i] input:not(:checked)').count() == 1, 'temuan yang dikecualikan tidak diingat')
    await page.click('#netList li[data-i] input:not(:checked)'); await page.wait_for_timeout(100)
    await page.click('#netApply'); await page.wait_for_timeout(300)
    t.check(await page.evaluate("NET.R.status") == 'ok', 'setelah semua dirapikan status bukan siap')
    await page.click('#netCsv'); await page.wait_for_timeout(100)
    t.check(await page.evaluate("window.__dl.some(d => /_periksa_jaringan\\.csv$/.test(d[0]))"), 'CSV temuan tidak diunduh')
    await page.click('#netClose'); await page.click('#btnRunAxial'); await page.wait_for_timeout(300)
    t.check(await page.evaluate("$('#askModal').hidden"), 'data sudah rapi tetapi dialog muncul'); await idle(page)
    # 7. laporan: bab kesiapan data + verifikasi brute force
    html = await page.evaluate("reportBuild(rpOpts(), {}, 'id')")
    t.check('Kesiapan data jaringan' in html and 'Sebelum dirapikan' in html and 'Val.netTopo' in html and '✖' not in html.split('Kesiapan data jaringan')[1].split('<h1')[0], 'bab laporan kesiapan jaringan tidak lengkap')
    html_en = await page.evaluate("reportBuild(rpOpts(), {}, 'en')")
    t.check('Network data readiness' in html_en, 'bab laporan EN tidak ada')
    # 8. jembatan OSM: layer …_JEMBATAN, model axial → unlink otomatis
    await page.evaluate("""(() => { resetAll(); const o = [110.3658, -7.7926], d = 0.0009;
      const W = (id, tags, pts) => ({ type: 'way', id, tags, geometry: pts.map(p => ({ lat: o[1] + p[1] * d, lon: o[0] + p[0] * d })) });
      const json = { elements: [W(1, { highway: 'primary' }, [[-1, 0], [0, 0], [1, 0]]), W(2, { highway: 'residential' }, [[0, 0], [0, 1]]), W(3, { highway: 'residential', bridge: 'yes', layer: '1' }, [[0.5, -1], [0.5, 1]]), W(4, { highway: 'residential' }, [[0.5, 1], [1, 1]])] };
      const res = Geo.parseOverpass(json, { origin: o, cats: new Set(['major', 'minor']), bbox: [o[1] - 2 * d, o[0] - 2 * d, o[1] + 2 * d, o[0] + 2 * d] });
      return importLayers(res, 'OSM uji'); })()""")
    await page.wait_for_timeout(300)
    lay = await page.evaluate("S.layers.map(l => [l.name, l.level || 0])")
    t.check(['OSM_JALAN_LINGKUNGAN_JEMBATAN', 1] in lay, f'layer jembatan OSM tidak dibuat {lay}')
    await page.click('#btnNetAx'); await page.wait_for_timeout(300)
    t.check(await page.evaluate("NET.R.counts.bridge || 0") == 1, 'jembatan tidak terdeteksi pada model axial')
    await page.click('#netApply'); await page.wait_for_timeout(300)
    t.check(await page.evaluate("S.links.filter(l => l.type === 'unlink').length") == 1 and await page.evaluate("NET.R.counts.bridge || 0") == 0, 'jembatan tidak di-unlink')
    # model as jalan: jembatan bukan temuan
    await page.select_option('#netModel', 'node'); await page.wait_for_timeout(300)
    t.check(await page.evaluate("!(NET.R.counts.cross || 0) && !(NET.R.counts.bridge || 0)"), 'model as jalan: jembatan dilaporkan')
    t.fail += page.errs; await page.close()

async def sc_sirkulasi(b, t):
    page = await new_page(b)
    esri = []
    async def h_esri(route): esri.append(route.request.url); await route.fulfill(status=200, body=PNG, headers={'Content-Type': 'image/png', 'Access-Control-Allow-Origin': '*'})
    await page.route(re.compile(r'https://server\.arcgisonline\.com/.*'), h_esri)
    # jaringan OSM kecil: jalan utama barat–timur (-100..100 m) dan jalan lingkungan ke utara dari (0,0) sampai (0,100)
    await page.evaluate("""(() => { resetAll(); const o = [110.3658, -7.7926], d = 100 / 111320;
      const W = (id, tags, pts) => ({ type: 'way', id, tags, geometry: pts.map(p => ({ lat: o[1] + p[1] * d, lon: o[0] + p[0] * d / Math.cos(o[1] * Math.PI / 180) })) });
      const json = { elements: [W(1, { highway: 'primary' }, [[-1, 0], [0, 0], [1, 0]]), W(2, { highway: 'residential' }, [[0, 0], [0, 1]])] };
      const res = Geo.parseOverpass(json, { origin: o, cats: new Set(['major', 'minor']), bbox: [o[1] - 2 * d, o[0] - 2 * d, o[1] + 2 * d, o[0] + 2 * d] });
      return importLayers(res, 'OSM uji'); })()""")
    await page.wait_for_timeout(400)
    base = await page.evaluate("window.__orig = JSON.stringify(segsByRole('axial')); [!!S.geoRef, segsByRole('axial').length / 4]")
    t.check(base[0] and base[1] >= 3, f'data OSM uji tidak termuat {base}')
    # 1. peta latar satelit: pilihan di panel kanan → ubin Esri diminta, atribusi berganti
    await page.select_option('#basemapSrc', 'sat'); await page.wait_for_timeout(700)
    bm = await page.evaluate("[S.basemap.on, S.basemap.src, basemapAttribution(), $('#basemapChk').checked]")
    t.check(bm[0] and bm[1] == 'sat' and 'Esri' in bm[2] and 'OpenStreetMap' in bm[2] and bm[3], f'peta latar satelit tidak aktif {bm}')
    t.check(any('World_Imagery' in u for u in esri), 'ubin citra satelit tidak diminta')
    n0 = len(esri)
    await page.select_option('#basemapSrc', 'satlabel'); await page.wait_for_timeout(700)
    t.check(any('World_Transportation' in u for u in esri[n0:]), 'lapisan label satelit tidak diminta')
    png = await page.evaluate("(async () => { const c = document.createElement('canvas'); c.width = 300; c.height = 200; const g = c.getContext('2d'); await preloadBasemap(300, 200, S.view); renderScene(g, 300, 200, S.view, true); try { c.toDataURL(); return 'ok'; } catch (e) { return String(e); } })()")
    t.check(png == 'ok', f'ekspor kanvas dengan citra satelit gagal (tainted?) {png}')
    await page.select_option('#basemapSrc', 'sat'); await page.wait_for_timeout(200)
    # 2. gambar gang: mulai di badan jalan utama (50, 0), belok ke (50, 50), lalu ke barat memotong jalan lingkungan di (0, 50)
    await page.evaluate("S.view.cx = 0; S.view.cy = 40; S.view.k = 4; requestDraw()")
    await page.keyboard.press('g'); await page.wait_for_timeout(100)
    t.check(await page.evaluate("S.tool") == 'drawPath', 'tombol G tidak memilih alat garis sirkulasi')
    await canvas_click(page, 50, 0.4)
    t.check(await page.evaluate("S.draft && S.draft.snaps[0]") == 'line', 'titik awal tidak menempel di badan jalan')
    await canvas_click(page, 50, 50)
    await canvas_click(page, 70, 70); await page.keyboard.press('Backspace'); await page.wait_for_timeout(100)
    t.check(await page.evaluate("S.draft.pts.length") == 2, 'Backspace tidak menghapus titik terakhir')
    await canvas_click(page, -50, 50, dbl=True); await page.wait_for_timeout(200)
    st = await page.evaluate("(() => { const L = S.layers.find(l => l.added); return L ? [L.name, L.role, L.segs.length / 4, L.segs.map(v => Math.round(v * 1000) / 1000)] : null; })()")
    t.check(st and st[0] == 'Tambahan – Gang' and st[1] == 'axial' and st[2] == 3, f'layer garis tambahan salah {st}')
    if st: t.check(st[3][:2] == [50, 0] and st[3][-2:] == [-50, 50] and [0, 50] in [st[3][i:i + 2] for i in range(0, len(st[3]), 2)], f'titik garis tambahan salah {st[3]}')
    # jalan utama dibelah di (50, 0) dan jalan lingkungan di (0, 50) → simpul bersama
    nodes = await page.evaluate("""(() => { const has = (x, y) => S.layers.filter(l => !l.added && l.role === 'axial').some(l => { for (let k = 0; k < l.segs.length; k += 2) if (Math.abs(l.segs[k] - x) < 1e-6 && Math.abs(l.segs[k + 1] - y) < 1e-6) return true; return false; }); return [has(50, 0), has(0, 50)]; })()""")
    t.check(nodes == [True, True], f'jalan tidak dibelah di titik sambung {nodes}')
    # 3. analisis segmen (as jalan): semua tersambung, Connectivity sesuai, kolom Added Line
    await page.evaluate("openStep('stepSeg'); $('#segSrc').value = 'centre'; $('#segSrc').dispatchEvent(new Event('change')); $('#segMergeOn').checked = false; $('#segType').value = 'angular'; $('#segType').dispatchEvent(new Event('change'))")
    await page.evaluate("runSeg()"); await idle(page)
    sg = await page.evaluate("""(() => { const M = S.seg; if (!M) return null; const A = M.attrs.get('Added Line'), C = M.attrs.get('Connectivity'); let n = 0; const c = {};
      for (let i = 0; i < M.N; i++) { if (A[i]) n++; const mx = (M.segs[4 * i] + M.segs[4 * i + 2]) / 2, my = (M.segs[4 * i + 1] + M.segs[4 * i + 3]) / 2; c[Math.round(mx) + ',' + Math.round(my)] = C[i]; }
      return [M.N, n, c['50,25'], c['25,50'], c['-25,50'], c['0,25'], c['75,0']]; })()""")
    # segmen: jalan utama 3 potong (dibelah di 0 dan 50), jalan lingkungan 2 (dibelah di 50), gang 3 = 8
    # Connectivity (as jalan = jumlah segmen di kedua ujung): gang (50,0)-(50,50) = 2 + 1; (50,50)-(0,50) = 1 + 3;
    # (0,50)-(-50,50) = 3 + 0; jalan lingkungan bawah = 2 + 3; jalan utama (50..100) = 2 + 0
    t.check(sg == [8, 3, 3, 4, 3, 5, 2], f'peta segmen dengan garis tambahan salah [N, tambahan, conn…] {sg}')
    # 4. tanpa garis tambahan: belahan jalan digabung kembali → identik dengan data asli
    await page.evaluate("setActive('plan')"); await page.wait_for_timeout(100)
    await page.click('#pathUse'); await page.wait_for_timeout(200)
    t.check(await page.evaluate("S.layers.filter(l => l.added).every(l => !l.visible)"), 'centang "Ikutkan garis tambahan" tidak menyembunyikan layer')
    await page.evaluate("runSeg()"); await idle(page)
    t.check(await page.evaluate("[S.seg.N, S.seg.attrs.has('Added Line'), JSON.stringify(segsByRole('axial')) === window.__orig]") == [3, False, True], 'analisis tanpa garis tambahan tidak identik dengan data asli')
    await page.evaluate("setActive('plan')"); await page.click('#pathUse'); await page.wait_for_timeout(200)
    # 5. laporan mencatat garis tambahan + citra Esri (ID & EN)
    await page.evaluate("runSeg()"); await idle(page)
    t.check(await page.evaluate("[S.seg.N, Array.from(S.seg.attrs.get('Added Line')).filter(v => v).length]") == [8, 3], 'menyalakan lagi garis tambahan tidak memulihkan titik sambung')
    html = await page.evaluate("reportBuild(rpOpts(), {}, 'id')")
    t.check('garis sirkulasi tambahan' in html and 'Esri World Imagery' in html and 'World Imagery</i>' in html, 'laporan ID tidak mencatat garis tambahan / citra Esri')
    html = await page.evaluate("reportBuild(rpOpts(), {}, 'en')")
    t.check('additional circulation line' in html and 'alleys (gang)' in html, 'laporan EN tidak mencatat garis tambahan')
    # 6. undo satu goresan → jalan asli kembali utuh
    await page.evaluate("setActive('plan')"); await page.keyboard.press('Control+z'); await page.wait_for_timeout(200)
    t.check(await page.evaluate("[S.layers.some(l => l.added), segsByRole('axial').length / 4]") == [False, base[1]], 'Ctrl+Z tidak membatalkan garis sirkulasi')
    # 7. Esc membatalkan gambar; garis yang ujungnya bebas memberi peringatan
    await page.keyboard.press('g'); await canvas_click(page, 30, 30); await page.keyboard.press('Escape'); await page.wait_for_timeout(100)
    t.check(await page.evaluate("!S.draft && !S.layers.some(l => l.added)"), 'Esc tidak membatalkan gambar')
    await page.select_option('#pathKind', 'setapak')
    await canvas_click(page, 30, 30); await canvas_click(page, 30, 80, dbl=True); await page.wait_for_timeout(200)
    t.check('tidak menempel' in (await toast_last(page)) and await page.evaluate("S.layers.some(l => l.added === 'setapak' && l.name === 'Tambahan – Jalan setapak')"), 'garis lepas tanpa peringatan / jenis salah')
    # 8. proyek: penanda garis tambahan & sumber peta latar tersimpan
    P = await page.evaluate("""(() => { const L = S.layers.find(l => l.added); return { app: PROJECT_ID, version: APP_VERSION, layers: S.layers.map(l => ({ name: l.name, role: l.role, visible: l.visible, color: l.color, osm: !!l.osm, added: l.added, addedSrc: l.addedSrc, segs: l.segs })), geoRef: S.geoRef, basemap: S.basemap, view: S.view }; })()""")
    await page.evaluate("P => loadProject(P)", P); await idle(page)
    t.check(await page.evaluate("[S.layers.some(l => l.added === 'setapak' && (l.addedSrc || []).includes('sat')), S.basemap.src]") == [True, 'sat'], 'proyek tidak menyimpan garis tambahan / peta satelit')
    # 9. Periksa jaringan: garis tambahan yang lepas terdeteksi sebagai kelompok terpisah
    await page.evaluate("openStep('stepSeg')"); await page.click('#btnNetSeg'); await page.wait_for_timeout(300)
    t.check(await page.evaluate("NET.R.comps.length") >= 2, 'garis tambahan yang lepas tidak terdeteksi Periksa jaringan')
    # 10. klik kelompok terpisah: tampilan peta TETAP, garis kelompok berpendar oranye terus-menerus (1.22.0)
    await page.evaluate("zoomFit()"); await page.wait_for_timeout(150)
    v0 = await page.evaluate("[S.view.cx, S.view.cy, S.view.k]")
    await page.click('#netList li[data-c="1"] span'); await page.wait_for_timeout(250)
    st = await page.evaluate("[S.view.cx, S.view.cy, S.view.k, NET.csel, !!NET.glowRaf, $('#netList li[data-c=\"1\"]').classList.contains('sel')]")
    t.check(st[:3] == v0 and st[3] == 1 and st[4] and st[5], f'klik kelompok mengubah tampilan / tidak memilih {v0} {st}')
    samp = '''(() => { const R = NET.R, s = NET.D.segs; let i = 0; while (R.comp[i] !== 1) i++;
      const T = makeT(CW, CH, S.view), X = Math.round(T.X((s[4 * i] + s[4 * i + 2]) / 2) * DPR), Y = Math.round(T.Y((s[4 * i + 1] + s[4 * i + 3]) / 2) * DPR), r = Math.round(16 * DPR);
      const d = gx.getImageData(X - r, Y - r, 2 * r + 1, 2 * r + 1).data; let n = 0, sum = 0;
      for (let k = 0; k < d.length; k += 4) { const o = d[k] > 200 && d[k + 1] > 90 && d[k + 1] < 215 && d[k + 2] < 120; if (o) { n++; sum += 255 - d[k + 2]; } }
      return [n, sum]; })()'''
    vals = []
    for _ in range(8):
        vals.append(await page.evaluate(samp)); await page.wait_for_timeout(150)
    ns = [v[0] for v in vals]
    t.check(min(ns) > 20 and max(ns) - min(ns) > 10, f'garis kelompok tidak berpendar oranye / tidak berdenyut {ns}')
    # klik lagi → pendar mati, tampilan tetap
    await page.click('#netList li[data-c="1"] span'); await page.wait_for_timeout(250)
    st = await page.evaluate("[S.view.cx, S.view.cy, S.view.k, NET.csel, !!NET.glowRaf]")
    t.check(st == v0 + [-1, False] and (await page.evaluate(samp))[0] < min(ns), f'klik lagi tidak mematikan pendar {st}')
    # klik ganda → perbesar ke kelompok (cara lama, opsional)
    await page.dblclick('#netList li[data-c="1"] span'); await page.wait_for_timeout(250)
    z = await page.evaluate("(() => { const b = NET.R.comps[1].bbox; return [NET.csel, Math.hypot(S.view.cx - (b[0] + b[2]) / 2, S.view.cy - (b[1] + b[3]) / 2), S.view.k > " + str(v0[2]) + "]; })()")
    t.check(z[0] == 1 and z[1] < 1e-6 and z[2], f'klik ganda tidak memperbesar ke kelompok {z}')
    await page.click('#netClose'); await page.wait_for_timeout(100)
    t.check(await page.evaluate("[NET.csel, !!NET.glowRaf]") == [-1, False], 'menutup panel tidak menghentikan pendar')
    t.fail += page.errs; await page.close()
async def sc_log(b, t):
    page = await new_page(b)
    await page.evaluate("localStorage.removeItem('sr_execlog_v1'); ALOG.entries = []; ALOG.sessions = ALOG.sessions.filter(s => s.id === ALOG.sid); ALOG.save(); 0")
    dev = await page.evaluate("ALOG.session()")
    t.check(dev['app'] == await page.evaluate('APP_VERSION') and dev['cpu'] and dev['workers'], f'info perangkat tidak lengkap {dev}')
    # 1. VGA contoh galeri: durasi log = waktu yang diukur runVGA (secs) ± 0,15 dtk
    await page.evaluate("loadSample('gallery')"); await page.wait_for_timeout(500)
    await page.evaluate("openStep('stepVGA')"); await page.fill('#gridSize', '0,5'); await page.click('#btnGrid'); await page.wait_for_timeout(300)
    await page.evaluate('fillAt(20,12)'); await page.wait_for_timeout(500)
    await page.check('#vgaGlobal'); await page.uncheck('#vgaLocal'); await page.uncheck('#vgaIso')
    await page.click('#btnRunVGA'); await idle(page); await page.wait_for_timeout(400)
    e = await page.evaluate("ALOG.entries.filter(e => e.kind === 'vga').pop()")
    t.check(e and e['status'] == 'ok' and e['cmd'] == 'Menjalankan VGA' and e['settings']['cells'] > 100, f'baris VGA {e and [e["status"], e["cmd"], e["kind"]]}')
    t.check(abs(e['ms'] / 1000 - e['settings']['secs']) < 0.15, f"durasi log {e['ms']} ms vs runVGA {e['settings']['secs']} s")
    t.check(re.match(r'^\d\d:\d\d:\d\d$', await page.evaluate("ALOG.hms(%f)" % e['ms'])) is not None, 'format HH:MM:SS')
    t.check(await page.evaluate("[ALOG.hms(0), ALOG.hms(3725400), ALOG.hms(59600)]") == ['00:00:00', '01:02:05', '00:01:00'], 'pembulatan HH:MM:SS')
    # 2. durasi terukur vs penunda 1,5 dtk; layar tidak macet selama menunggu
    await page.evaluate("(withBusy('Uji tunggu', () => new Promise(r => setTimeout(r, 1500))), 0)"); await page.wait_for_timeout(300)
    # 3. perintah kedua saat proses berjalan → ditolak
    await page.evaluate("exportCSV()"); await idle(page); await page.wait_for_timeout(200)
    r = await page.evaluate("ALOG.entries.slice(-2).map(e => [e.cmd, e.status, e.ms, e.freezeMax, e.err])")
    t.check(r[0][0] == 'Menyiapkan CSV' and r[0][1] == 'rejected' and 'Uji tunggu' in r[0][4], f'perintah saat sibuk tidak ditolak {r[0]}')
    t.check(r[1][0] == 'Uji tunggu' and r[1][1] == 'ok' and abs(r[1][2] - 1500) < 100, f'durasi penunda 1,5 dtk: {r[1]}')
    ids = await page.evaluate("ALOG.entries.map(e => e.id)")
    t.check(len(set(ids)) == len(ids) and r[0][2] is None, f'nomor log ganda / durasi ditolak tidak kosong {ids}')
    t.check(r[1][3] < 500, f'jeda layar saat menunggu terlalu besar {r[1][3]} ms')
    # 4. utas utama sengaja dibuat macet 1,3 dtk → pengukur jeda layar harus menangkapnya
    await page.evaluate("withBusy('Uji macet', async () => { await nextPaint(); const t0 = performance.now(); while (performance.now() - t0 < 1300) {} await nextPaint(); })"); await idle(page)
    fz = await page.evaluate("(e => [e.freezeMax, e.freeze1s])(ALOG.entries[ALOG.entries.length - 1])")
    t.check(1250 <= fz[0] < 2500 and fz[1] >= 1, f'jeda layar tidak terukur {fz}')
    # 5. gagal & dibatalkan
    await page.evaluate("withBusy('Uji gagal', async () => { throw new Error('galat uji'); })"); await idle(page)
    await page.evaluate("withBusy('Uji batal', async () => { throw new Error('dibatalkan'); })"); await idle(page)
    r = await page.evaluate("ALOG.entries.slice(-2).map(e => [e.status, e.err])")
    t.check(r[0][0] == 'error' and 'galat uji' in r[0][1] and r[1][0] == 'cancel', f'status gagal/batal {r}')
    # 6. perintah cepat (isovist titik) & axial pada contoh kota
    await page.evaluate("isovistAt(20, 12)")
    t.check(await page.evaluate("(e => e.kind === 'iso' && e.ms >= 0 && e.status === 'ok')(ALOG.entries[ALOG.entries.length - 1])"), 'isovist titik tidak tercatat')
    await page.evaluate("resetAll(); loadSample('town')"); await page.wait_for_timeout(400)
    await page.evaluate("openStep('stepAxial')"); await page.click('#btnRunAxial'); await idle(page); await page.wait_for_timeout(200)
    ax = await page.evaluate("ALOG.entries.filter(e => e.kind === 'axial').pop()")
    t.check(ax and ax['status'] == 'ok' and ax['settings']['lines'] == 25 and '25' in await page.evaluate("ALOG.sizeText(ALOG.entries.filter(e => e.kind === 'axial').pop())"), f'baris axial {ax and ax["settings"]}')
    # 7. dialog, filter, ekspor CSV/JSON
    await page.click('#btnLog'); await page.wait_for_timeout(200)
    n = await page.locator('#logTab tbody tr').count()
    t.check(n == await page.evaluate("ALOG.entries.filter(e => e.sid === ALOG.sid).length") and n >= 8, f'tabel log {n} baris')
    t.check('Jeda layar terlama' in await page.inner_text('#logSum'), 'ringkasan log')
    await page.select_option('#logKind', 'problem'); await page.wait_for_timeout(100)
    t.check(await page.locator('#logTab tbody tr').count() == 3, 'filter gagal/batal/ditolak')
    await page.select_option('#logKind', 'all')
    await page.click('#logCsv'); await page.click('#logJson'); await page.wait_for_timeout(200)
    dl = await page.evaluate("window.__dl.filter(d => /sintaksruang_log_/.test(d[0]))")
    t.check(len(dl) == 2 and dl[0][2].startswith('\ufeffno,session,date,start,end,duration_hms,duration_s,command'), 'ekspor log CSV/JSON')
    csv = await page.evaluate("ALOG.csv(ALOG.rows())")
    t.check(re.search(r',\d\d:\d\d:\d\d,\d+\.\d{3},Menjalankan VGA,vga,', csv) is not None, 'baris VGA di CSV')
    # 8. laporan: lampiran log (ID & EN)
    html = await page.evaluate("reportBuild(Object.assign(rpOpts(), { log: true }), {}, 'id')")
    t.check('Lampiran — Log eksekusi' in html and 'Uji macet' in html, 'lampiran log di laporan ID')
    html = await page.evaluate("reportBuild(Object.assign(rpOpts(), { log: true }), {}, 'en')")
    t.check('Appendix — Execution log' in html, 'lampiran log di laporan EN')
    t.check('Log eksekusi' not in await page.evaluate("reportBuild(rpOpts(), {}, 'id')"), 'lampiran log muncul padahal tidak dipilih')
    # 9. bahasa Inggris
    await page.evaluate("i18nSet('en')"); await page.wait_for_timeout(300)
    await page.evaluate("ALOG.render()")
    t.check('Longest UI freeze' in await page.inner_text('#logSum') and 'completed' in await page.inner_text('#logTab'), 'dialog log EN')
    await page.evaluate("i18nSet('id')"); await page.wait_for_timeout(200)
    # 10. log tetap ada setelah halaman dimuat ulang; sesi baru
    total = await page.evaluate("ALOG.entries.length")
    await page.reload(); await page.wait_for_timeout(600)
    r = await page.evaluate("[ALOG.entries.length, ALOG.sessions.length, ALOG.rows().length]")
    t.check(r[0] == total and r[1] == 2 and r[2] == 0, f'log setelah muat ulang {r} (sebelumnya {total})')
    await page.evaluate("ALOG.open()"); await page.click('#logClear'); await ask_ok(page)
    t.check(await page.evaluate("ALOG.entries.length") == 0 and json.loads(await page.evaluate("localStorage.getItem('sr_execlog_v1')"))['entries'] == [], 'kosongkan log')
    t.note(f"VGA {e['settings']['cells']} sel {e['ms'] / 1000:.2f} dtk; jeda macet uji {fz[0]} ms")
    t.fail += [x for x in page.errs if 'galat uji' not in x]; await page.close()   # galat uji memang disengaja

async def sc_relayer(b, t):
    page = await new_page(b)
    await page.route(re.compile(r'https://server\.arcgisonline\.com/.*'), lambda r: r.fulfill(status=200, body=PNG, headers={'Content-Type': 'image/png', 'Access-Control-Allow-Origin': '*'}))
    await page.evaluate("""(() => { resetAll(); const o = [110.3658, -7.7926], d = 100 / 111320;
      const W = (id, tags, pts) => ({ type: 'way', id, tags, geometry: pts.map(p => ({ lat: o[1] + p[1] * d, lon: o[0] + p[0] * d / Math.cos(o[1] * Math.PI / 180) })) });
      const json = { elements: [W(1, { highway: 'primary' }, [[-1, 0], [0, 0], [1, 0]]), W(2, { highway: 'residential' }, [[0, 0], [0, 1]])] };
      const res = Geo.parseOverpass(json, { origin: o, cats: new Set(['major', 'minor']), bbox: [o[1] - 2 * d, o[0] - 2 * d, o[1] + 2 * d, o[0] + 2 * d] });
      return importLayers(res, 'OSM uji'); })()""")
    await page.wait_for_timeout(300)
    await page.evaluate("S.view.cx = 0; S.view.cy = 40; S.view.k = 4; requestDraw()")
    await page.keyboard.press('g')
    await canvas_click(page, 50, 0.4); await canvas_click(page, 50, 50); await canvas_click(page, -50, 50, dbl=True); await page.wait_for_timeout(200)
    # 1. klik satu ruas gang dengan alat Pilih → panel Terpilih berisi dropdown jenis & peran
    await page.keyboard.press('v'); await canvas_click(page, 50, 25); await page.wait_for_timeout(150)
    r = await page.evaluate("[S.planSel.size, $('#selKind') && $('#selKind').value, $('#selRole') && $('#selRole').value]")
    t.check(r == [1, 'k:gang', 'axial'], f'panel Terpilih tanpa dropdown jenis/peran {r}')
    # 2. pilih seluruh ruas: (50,0)-(50,50)-(0,50) bersambung di simpul berderajat 2; berhenti di jalan utama dan di simpang (0,50)
    await page.click('#selChain'); await page.wait_for_timeout(150)
    t.check(await page.evaluate("S.planSel.size") == 2, 'pilih seluruh ruas: dua ruas gang sebelum simpang tidak terpilih')
    await page.keyboard.press('Escape'); await canvas_click(page, -25, 50); await page.click('#selChain'); await page.wait_for_timeout(100)
    t.check(await page.evaluate("S.planSel.size") == 1, 'pilih seluruh ruas melewati simpang (0,50)')
    await page.keyboard.press('Escape'); await page.evaluate("S.planSel = new Set(S.layers.find(l => l.added).segs.map((v, i) => i).filter(i => i % 4 === 0).map(k => S.layers.find(l => l.added).id + ':' + k)); refreshSelection()")
    # 3. ganti jenis → Jalan lingkungan: garis pindah layer, tetap ditandai tambahan, titik sambung tetap
    await page.select_option('#selKind', 'k:lingkungan'); await page.wait_for_timeout(200)
    st = await page.evaluate("S.layers.filter(l => l.added).map(l => [l.added, l.segs.length / 4])")
    t.check(st == [['gang', 0], ['lingkungan', 3]], f'ganti jenis garis gagal {st}')
    t.check(await page.evaluate("$('#selKind').value") == 'k:lingkungan' and await page.evaluate("S.planSel.size") == 3, 'pilihan tidak mengikuti garis yang dipindah')
    await page.evaluate("openStep('stepSeg'); $('#segSrc').value = 'centre'; $('#segSrc').dispatchEvent(new Event('change')); $('#segMergeOn').checked = false"); await page.evaluate("runSeg()"); await idle(page)
    t.check(await page.evaluate("[S.seg.N, Array.from(S.seg.attrs.get('Added Line')).filter(v => v).length]") == [8, 3], 'analisis setelah ganti jenis berubah')
    html = await page.evaluate("reportBuild(rpOpts(), {}, 'id')")
    t.check('jalan lingkungan' in html, 'laporan tidak memakai jenis baru')
    # 4. pindah ke layer data OSM → bukan garis tambahan lagi; Ctrl+Z mengembalikan
    await page.evaluate("setActive('plan'); S.planSel = new Set(S.layers.find(l => l.added === 'lingkungan').segs.map((v, i) => i).filter(i => i % 4 === 0).map(k => S.layers.find(l => l.added === 'lingkungan').id + ':' + k)); refreshSelection()")
    lid = await page.evaluate("S.layers.find(l => l.name === 'OSM_JALAN_LINGKUNGAN').id")
    await page.select_option('#selKind', f'l:{lid}'); await page.wait_for_timeout(200)
    t.check(await page.evaluate("[S.layers.find(l => l.id === %d).segs.length / 4, S.layers.filter(l => l.added).reduce((a, l) => a + l.segs.length, 0)]" % lid) == [5, 0], 'pindah ke layer data gagal')
    await page.keyboard.press('Control+z'); await page.wait_for_timeout(200)
    t.check(await page.evaluate("[S.layers.find(l => l.id === %d).segs.length / 4, S.layers.find(l => l.added === 'lingkungan').segs.length / 4]" % lid) == [2, 3], 'Ctrl+Z tidak mengembalikan pindah layer')
    # 5. peran layer dari panel Terpilih (berlaku untuk seluruh layer)
    await canvas_click(page, 25, 50); await page.select_option('#selRole', 'ignore'); await page.wait_for_timeout(150)
    t.check(await page.evaluate("S.layers.find(l => l.added === 'lingkungan').role") == 'ignore', 'peran layer tidak berubah')
    t.check(await page.evaluate("JSON.stringify(segsByRole('axial'))") == await page.evaluate("JSON.stringify(segsByRole('axial'))") and await page.evaluate("segsByRole('axial').length / 4") == 3, 'peran Abaikan: belahan jalan tidak digabung kembali')
    await page.select_option('#selRole', 'axial'); await page.wait_for_timeout(150)
    t.check(await page.evaluate("segsByRole('axial').length / 4") == 8, 'peran Axial lagi: titik sambung tidak dipasang lagi')
    t.fail += page.errs; await page.close()

async def sc_lokasi(b, t):
    page = await new_page(b)
    # A. peta bergeoreferensi (OSM tiruan, pusat 110.3658, -7.7926): koordinat otomatis
    await page.evaluate("""(() => { resetAll(); const o = [110.3658, -7.7926], d = 100 / 111320;
      const W = (id, tags, pts) => ({ type: 'way', id, tags, geometry: pts.map(p => ({ lat: o[1] + p[1] * d, lon: o[0] + p[0] * d / Math.cos(o[1] * Math.PI / 180) })) });
      const json = { elements: [W(1, { highway: 'primary' }, [[-1, 0], [0, 0], [1, 0]]), W(2, { highway: 'residential' }, [[0, -1], [0, 0], [0, 1]])] };
      const res = Geo.parseOverpass(json, { origin: o, cats: new Set(['major', 'minor']), bbox: [o[1] - 2 * d, o[0] - 2 * d, o[1] + 2 * d, o[0] + 2 * d] });
      return importLayers(res, 'OSM uji'); })()""")
    await page.wait_for_timeout(300)
    L = await page.evaluate("(() => { const L = locInfo(); return [L.kind, +L.lat.toFixed(6), +L.lon.toFixed(6), Math.round(L.w), Math.round(L.h)]; })()")
    t.check(L == ['geo', -7.7926, 110.3658, 200, 200], f'lokasi otomatis salah {L}')
    await page.evaluate("openStep('stepSeg'); $('#segSrc').value = 'centre'; $('#segSrc').dispatchEvent(new Event('change'))"); await page.evaluate("runSeg()"); await idle(page)
    await page.evaluate("reportOpen()")
    for _ in range(150):
        await page.wait_for_timeout(200)
        if not await page.evaluate('S.busy') and await page.evaluate('(RP.html || "").length > 0'): break
    t.check(await page.evaluate("[$('#rpCoord').disabled, $('#rpCoord').value]") == [True, '-7.792600, 110.365800'], 'isian koordinat tidak terisi otomatis untuk peta OSM')
    html = await page.evaluate('RP.html')
    sec = html.split('Lokasi penelitian</h2>')[1][:4000] if 'Lokasi penelitian</h2>' in html else ''
    t.check('7°47′33,36″ LS' in sec and '110°21′56,88″ BT' in sec and '49S' in sec and 'EPSG:32749' in sec, 'bagian Lokasi penelitian tanpa DMS/UTM')
    t.check('E 430.075,4 m, N 9.138.578,0 m' in sec, 'UTM easting/northing tidak sesuai acuan PROJ (430075,4 / 9138577,95)')
    t.check('barat daya' in sec and 'ha)' in sec and 'openstreetmap.org/?mlat=-7.792600' in sec, 'batas area / tautan peta tidak ada')
    t.check(await page.evaluate("!!(RP.locImg && RP.locImg.url.startsWith('data:image/png'))") and 'Peta lokasi: kiri = konteks wilayah' in html, 'peta lokasi tidak dibuat')
    t.check('Lokasi: -7.792600, 110.365800' in html.split('class="cover"')[1][:1500], 'sampul tanpa koordinat')
    t.check('Lokasi penelitian berpusat di' in html.split('Pembahasan metode')[1] if 'Pembahasan metode' in html else False, 'bagian Metode tanpa kalimat lokasi')
    html_en = await page.evaluate("reportBuild(rpOpts(), {}, 'en')")
    t.check('Study location' in html_en and '7°47′33.36″ S' in html_en and 'UTM zone 49S' in html_en, 'laporan EN tanpa lokasi')
    await page.click('#rpClose')
    t.check(any('Lokasi: -7.792600' in l for l in await page.evaluate("exportParamLines('seg')")), 'baris parameter CSV/PNG tanpa lokasi')
    # B. denah tanpa koordinat: isi manual, salah format → peringatan, tersimpan di proyek
    await page.evaluate("resetAll(); loadSample('gallery')"); await page.wait_for_timeout(500)
    await page.evaluate("S.vga || 0"); t.check(await page.evaluate("locInfo()") is None, 'denah DXF dianggap punya lokasi')
    t.check('tidak memiliki posisi geografis' in await page.evaluate("(() => { RP.lang = 'id'; RP.sec = 1; RP.sub = 0; return locReportSection(); })()"), 'catatan tanpa lokasi tidak muncul')
    await page.evaluate("$('#reportModal').hidden = false; locSyncUI()")
    t.check(not await page.evaluate("$('#rpCoord').disabled"), 'isian koordinat terkunci untuk DXF')
    await page.fill('#rpCoord', '200, 10'); await page.dispatch_event('#rpCoord', 'change'); await page.wait_for_timeout(150)
    t.check('tidak dikenali' in await toast_last(page) and await page.evaluate("S.locManual") is None, 'koordinat salah tidak ditolak')
    for txt, exp in [('-0,0263; 109,3425', [-0.0263, 109.3425]), ('-0.026340, 109.342503', [-0.02634, 109.342503]), ('-0.0263,109.3425', [-0.0263, 109.3425]), ('−6,175392 106,827153', [-6.175392, 106.827153])]:
        v = await page.evaluate(f"locParse({json.dumps(txt)})")
        t.check(v == exp, f'locParse({txt}) = {v}')
    await page.fill('#rpCoord', '-0.026340, 109.342503'); await page.dispatch_event('#rpCoord', 'change'); await page.wait_for_timeout(150)
    sec = await page.evaluate("(() => { RP.lang = 'id'; RP.sec = 1; RP.sub = 0; return locReportSection(); })()")
    t.check('dimasukkan pengguna' in sec and '0°01′34,82″ LS' in sec and '315.536' in sec, 'lokasi manual tidak masuk laporan')
    P = await page.evaluate("(() => ({ app: PROJECT_ID, version: APP_VERSION, layers: S.layers.map(l => ({ name: l.name, role: l.role, visible: l.visible, color: l.color, segs: l.segs })), loc: S.locManual, view: S.view }))()")
    await page.evaluate("P => loadProject(P)", P); await idle(page)
    t.check(await page.evaluate("S.locManual && S.locManual.lat") == -0.02634, 'koordinat manual tidak tersimpan di proyek')
    t.fail += page.errs; await page.close()

async def sc_explain(b, t):
    """Jelaskan nilai ini (1.18.0): hitungan langkah demi langkah = nilai di peta untuk VGA, axial, segmen; cincin; simpan otomatis."""
    page = await new_page(b, autosave=True)
    await page.evaluate("loadSample('gallery')"); await page.wait_for_timeout(600)
    await page.evaluate("openStep('stepVGA')"); await page.fill('#gridSize', '1'); await page.click('#btnGrid'); await page.wait_for_timeout(300)
    await page.evaluate('fillAt(20,12)'); await page.wait_for_timeout(500)
    await page.check('#vgaGlobal'); await page.uncheck('#vgaIso'); await page.click('#btnRunVGA'); await idle(page)
    # VGA: 40 sel tersebar, radius n
    bad = await page.evaluate("""(async () => { const n = S.vga.n, out = []; for (let q = 0; q < 40; q++) { const f = Math.floor((q + 0.5) * n / 40); S.sel.clear(); S.sel.add(f); refreshSelection(); await explainOpen(); if (!EX.rows.length || !EX.rows.every(r => r.same)) out.push(f); } return out; })()""")
    t.check(not bad, f'VGA: hitungan ≠ nilai peta di sel {bad[:5]}')
    # tombol di panel Terpilih + cincin + slider
    await page.evaluate("S.sel.clear(); S.sel.add(100); refreshSelection()")
    t.check(await page.evaluate("!!document.querySelector('#btnExplain')"), 'tombol Jelaskan nilai ini tidak muncul')
    await page.click('#btnExplain'); await idle(page); await page.wait_for_timeout(200)
    t.check(await page.evaluate("!document.querySelector('#exPanel').hidden && EX && EX.id === 100"), 'panel penjelasan tidak terbuka')
    hist_ok = await page.evaluate("(() => { const k = 1 + EX.hist.slice(1).reduce((a, b) => a + b, 0); return k === S.vga.attrs.get('Visual Node Count')[100] && EX.hist[1] === S.vga.attrs.get('Connectivity')[100]; })()")
    t.check(hist_ok, 'histogram kedalaman tidak sesuai Node Count/Connectivity')
    await page.evaluate('exSetStep(1)'); await page.wait_for_timeout(200)
    t.check(await page.evaluate("EX.imgKey && EX.imgKey.startsWith('100|1|')"), 'cincin kedalaman tidak digambar')
    await page.evaluate("S.sel.clear(); S.sel.add(5); refreshSelection()"); await page.wait_for_timeout(100)
    t.check(await page.evaluate('EX === null'), 'panel tidak tertutup saat pilihan berubah')
    # VGA radius 3
    await page.fill('#vgaRadius', '3'); await page.click('#btnRunVGA'); await idle(page)
    bad = await page.evaluate("""(async () => { S.disp.vga.attr = 'Visual Integration [HH] R3'; const n = S.vga.n, out = []; for (let q = 0; q < 20; q++) { const f = Math.floor((q + 0.5) * n / 20); S.sel.clear(); S.sel.add(f); refreshSelection(); await explainOpen(); if (!EX.rows.length || !EX.rows.every(r => r.same) || !EX.rows.some(r => r.name.endsWith(' R3'))) out.push(f); } return out; })()""")
    t.check(not bad, f'VGA R3: hitungan ≠ nilai peta di sel {bad[:5]}')
    # axial semua garis, radius n dan 3
    await later(page, "loadSample('town')"); await ask_ok(page, 500)
    await page.evaluate("openStep('stepAxial')"); await page.fill('#axRadii', 'n,3'); await page.check('#axFull'); await page.click('#btnRunAxial'); await idle(page)
    await page.evaluate("setActive('axial')")
    bad = await page.evaluate("""(async () => { const out = []; for (const at of ['Integration [HH]', 'Integration [HH] R3']) { S.disp.axial.attr = at; for (let i = 0; i < S.axial.N; i++) { S.sel.clear(); S.sel.add(i); refreshSelection(); await explainOpen(); if (EX.rows.length < 6 || !EX.rows.every(r => r.same)) out.push(at + '#' + i); } } return out; })()""")
    t.check(not bad, f'axial: hitungan ≠ nilai peta {bad[:5]}')
    # segmen Tulip, semua segmen
    await page.evaluate("openStep('stepSeg')"); await page.click('#btnRunSeg'); await idle(page); await page.evaluate("setActive('seg')")
    r = await page.evaluate("""(async () => { let ok = 0; for (let i = 0; i < S.seg.N; i++) { S.sel.clear(); S.sel.add(i); refreshSelection(); await explainOpen(); if (EX.rows.length >= 2 && EX.rows.every(r => r.same)) ok++; } return [ok, S.seg.N]; })()""")
    t.check(r[0] == r[1], f'segmen: {r[0]}/{r[1]} cocok')
    # uji mutasi: ubah satu nilai di peta → harus terdeteksi berbeda
    mut = await page.evaluate("""(async () => { setActive('axial'); S.disp.axial.attr = 'Integration [HH]'; const a = S.axial.attrs.get('Integration [HH]'); const old = a[3]; a[3] = old * 1.001; S.sel.clear(); S.sel.add(3); refreshSelection(); await explainOpen(); const caught = EX.rows.some(r => r.name === 'Integration [HH]' && !r.same); a[3] = old; return caught; })()""")
    t.check(mut, 'uji mutasi: nilai peta yang diubah 0,1 % tidak terdeteksi')
    # simpan otomatis → muat ulang → tawaran pulihkan → isi sama
    await page.evaluate('explainClose()')
    saved = await page.evaluate("(async () => { AS.lastSig = ''; return await asSaveNow('uji'); })()")
    t.check(saved, 'simpan otomatis gagal')
    before = await page.evaluate("JSON.stringify(projectObject(), (k, v) => (k === 'saved' || k === 'min' || k === 'max') ? undefined : v)")
    await page.reload(); await page.wait_for_timeout(2000)
    title = await page.evaluate("document.querySelector('#askModal').hidden ? '' : document.querySelector('#askTitle').textContent")
    t.check('Lanjutkan' in title, f'tawaran pulihkan tidak muncul ({title!r})')
    if title:
        await page.click('#askBtns .btn.primary'); await idle(page); await page.wait_for_timeout(300)
    after = await page.evaluate("S.layers.length ? JSON.stringify(projectObject(), (k, v) => (k === 'saved' || k === 'min' || k === 'max') ? undefined : v) : ''")
    t.check(before == after, f'proyek setelah dipulihkan berbeda ({len(before)} vs {len(after)} karakter)')
    t.note(f'VGA 40+20 sel, axial 2×25 garis, segmen {r[1]} segmen cocok; mutasi tertangkap; pulihkan {len(after) // 1024} KB')
    t.fail += page.errs; await page.close()

async def sc_validasi(b, t):
    """Bantuan → Validasi dengan depthmapX (1.19.0): ringkasan, uji ulang di browser vs CSV asli depthmapXcli, CSV pengguna, ID/EN."""
    page = await new_page(b, netguard=True)   # pemeriksa jaringan aktif: uji ulang harus tetap berjalan tanpa dialog
    await page.evaluate("loadSample('gallery')"); await page.wait_for_timeout(500)
    await page.evaluate("Menu.close(); showHelp('validasi')"); await page.wait_for_timeout(300)
    t.check(await page.evaluate("!!document.querySelector('#helpBody .vb') && document.querySelector('#helpTabs [data-h=validasi]').classList.contains('on')"), 'halaman validasi tidak tampil')
    cards = await page.evaluate("[...document.querySelectorAll('.vb-card .vb-cn')].map(e => e.textContent.trim())")
    t.check(cards[:2] == ['234 / 234', '253 / 253'], f'kartu axial/segmen tidak 100 %: {cards}')
    # uji ulang keempat uji (denah sekarang diganti → dialog konfirmasi)
    await page.click('[data-vbrun=all]'); await ask_ok(page, 300)
    await page.wait_for_function("VB.live && VB.live.res.length === 7 && !document.querySelector('#helpModal').hidden", timeout=240000)
    asks = await page.evaluate("document.querySelector('#askModal').hidden")
    t.check(asks, 'ada dialog tak terduga selama uji ulang')
    r = await page.evaluate("VB.live.res.map(x => [x.id, x.err || '', x.res ? x.res.matched : 0, x.res ? x.res.cols.filter(c => c.same === c.n).length : 0, x.res ? x.res.cols.length : 0, x.res ? x.res.cols.filter(c => c.same !== c.n).map(c => c.col).join('|') : ''])")
    exp = {'ax': (25, 34, 34), 's1024': (107, 16, 16), 's8': (107, 12, 12), 'vga': (876, 14, 21), 'vmet': (876, 8, 8), 'vlantai': (532, 21, 21), 'allline': (11, 2, 2)}
    for id_, err, m, full, n, diff in r:
        t.check(not err, f'uji {id_} galat: {err}')
        t.check((m, full, n) == exp[id_], f'uji {id_}: cocok {m}, kolom identik {full}/{n}, harap {exp[id_]}')
        if id_ == 'vga': t.check(all(c.startswith('Isovist') for c in diff.split('|')), f'VGA: kolom non-isovist berbeda: {diff}')
    verd = await page.evaluate("[...document.querySelectorAll('.vb-live summary .vb-ok, .vb-live summary .vb-mid, .vb-live summary .vb-bad')].map(e => e.className)")
    t.check(verd == ['vb-ok', 'vb-ok', 'vb-ok', 'vb-mid', 'vb-ok', 'vb-ok', 'vb-ok'], f'putusan uji ulang: {verd}')
    t.check(await page.evaluate("netGuard.toString().includes('netAutoOn')"), 'pemeriksa jaringan tidak dikembalikan setelah uji')
    # unduh hasil uji ulang + tabel per kolom
    await page.click('[data-vbcsv=live]'); await page.click('[data-vbcsv=table]')
    dl = await page.evaluate('window.__dl.map(d => d[0])')
    t.check(any('uji_ulang' in d for d in dl) and any('per_kolom' in d for d in dl), f'unduhan CSV: {dl}')
    # tabel: saringan
    await page.select_option('[data-vbf=scope]', 'now'); await page.check('[data-vbf=diff]'); await page.select_option('[data-vbf=cat]', 'seg')
    t.check((await page.inner_text('#vbTableOut p')).startswith('0 baris'), 'versi sekarang: masih ada kolom segmen yang berbeda')
    await page.select_option('[data-vbf=scope]', 'old')
    t.check(not (await page.inner_text('#vbTableOut p')).startswith('0 baris'), '1.16.0: selisih Choice segmen tidak tampil')
    # CSV depthmapX milik pengguna: asli = identik; satu nilai diubah 0,1 % = tertangkap
    await later(page, "VB.runTests('ax')"); await ask_ok(page, 300); await page.wait_for_function("!document.querySelector('#helpModal').hidden && VB.live.res.some(x => x.id === 'ax')")
    src = open(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', 'public', 'validasi', 'dmx010_jaringan_axial_n3.csv')).read()
    await page.set_input_files('#vbUserFile', files=[{'name': 'dx.csv', 'mimeType': 'text/csv', 'buffer': src.encode()}]); await page.wait_for_timeout(300)
    u1 = await page.evaluate("VB.user && VB.user.res ? [VB.user.model, VB.user.res.matched, VB.user.res.cols.every(c => c.same === c.n)] : [String(VB.user && VB.user.err)]")
    t.check(u1 == ['axial', 25, True], f'CSV pengguna asli: {u1}')
    L = src.split('\n'); h = L[0].split(','); i = h.index('Integration [HH]'); row = L[1].split(','); row[i] = repr(float(row[i]) * 1.001); L[1] = ','.join(row)
    await page.set_input_files('#vbUserFile', files=[{'name': 'dx.txt', 'mimeType': 'text/plain', 'buffer': '\n'.join(L).replace(',', '\t').encode()}]); await page.wait_for_timeout(300)
    u2 = await page.evaluate("VB.user && VB.user.res ? VB.user.res.cols.filter(c => c.same !== c.n).map(c => c.col + ' ' + c.same) : [String(VB.user && VB.user.err)]")
    t.check(u2 == ['Integration [HH] 24'], f'CSV pengguna (tab, 1 nilai diubah): {u2}')
    # bahasa
    await page.evaluate("i18nSet('en')"); await page.wait_for_timeout(300)
    en = await page.evaluate("[document.querySelector('#helpBody h3').textContent, document.querySelector('#helpTabs [data-h=validasi]').textContent]")
    t.check(en == ['Validation against depthmapX', 'depthmapX validation'], f'EN: {en}')
    await page.evaluate("i18nSet('id')"); await page.wait_for_timeout(300)
    t.check(await page.evaluate("document.querySelector('#helpTabs [data-h=validasi]').textContent") == 'Validasi depthmapX', 'teks tab tidak kembali ke ID')
    t.note(f"axial 34/34, segmen 16/16 + 12/12, VGA 14/21 (selisih isovist = Tahap B); CSV pengguna & mutasi OK")
    t.fail += page.errs; await page.close()

async def sc_osm_tiles(b, t):
    """1.20.0: unduh OSM bertahap (petak 2 km), peringatan bangunan > 4 km, gabung tanpa dobel, lanjutkan bagian gagal."""
    page = await new_page(b)
    log = []
    async def h(route):
        q = unquote_plus(parse_qs(route.request.post_data)['data'][0])
        log.append(('B' if '"building"' in q else 'J', query_bbox(q)))
        await route.fulfill(status=200, body=json.dumps(overpass_mock(route.request.post_data)), headers={'Content-Type': 'application/json', 'Access-Control-Allow-Origin': '*'})
    await page.unroute(is_overpass); await page.route(is_overpass, h)
    await page.evaluate("Object.assign(OVP, { gap: 0 }); 0")
    await page.click('#btnOsm'); await page.wait_for_timeout(300)
    await page.fill('#osmQ', 'Malioboro'); await page.click('#osmSearchBtn'); await page.wait_for_timeout(500)
    # batas baru 10.000 m; 20.000 dipotong ke 10.000
    await page.fill('#osmW', '20000'); await page.dispatch_event('#osmW', 'change'); await page.wait_for_timeout(150)
    t.check(await page.evaluate('OP.width') == 10000, 'lebar 20.000 tidak dipotong ke 10.000')
    st = await page.evaluate("[document.querySelector('#osmRect').classList.contains('tiled'), document.querySelector('#osmRectLbl').textContent, document.querySelector('#osmInfo').innerText]")
    t.check(st[0] and '25 petak' in st[1] and '5 × 5 = 25 petak' in st[2], f'grid 25 petak tidak tampil {st}')
    t.check('nge-lag atau hang' in st[2], 'peringatan bangunan > 4.000 m tidak tampil di info')
    await page.click('#osmWChips button[data-w="2000"]'); await page.wait_for_timeout(150)
    st = await page.evaluate("[document.querySelector('#osmRect').classList.contains('tiled'), document.querySelector('#osmInfo').innerText]")
    t.check(not st[0] and 'petak' not in st[1] and 'nge-lag' not in st[1], f'2.000 m masih dipecah / diperingatkan {st}')
    # 4.000 m + bangunan → tidak ada peringatan (batas = lebih dari 4.000); 5.000 m → dialog
    await page.click('#osmWChips button[data-w="5000"]'); await page.wait_for_timeout(150)
    await page.evaluate("document.querySelectorAll('#osmCats input').forEach(c => c.checked = ['major','minor','building'].includes(c.value)); osmUpdateInfo()")
    await page.click('#osmGo'); await page.wait_for_timeout(300)
    body = await page.inner_text('#askBody')
    t.check('nge-lag atau hang' in body, 'dialog peringatan bangunan > 4.000 m tidak muncul')
    await page.click('#askBtns .btn:not(.primary):nth-child(1)')   # Batal
    await page.wait_for_timeout(200)
    t.check(await page.evaluate("!document.querySelector('#osmModal').hidden && S.layers.length === 0"), 'Batal di dialog bangunan tetap mengunduh')
    # bandingkan: 4.000 m sekali ambil vs 2 × 2 petak (fungsi unduh dipanggil langsung)
    r = await page.evaluate("""(async () => {
      osmSetCenter(110.3658, -7.7926, false); OP.width = 4000; const bb = osmAreaBBox(), cats = new Set(['major', 'minor', 'building']);
      const sum = res => { const o = {}; for (const [k, L] of res.layers) { let len = 0; for (let i = 0; i < L.segs.length; i += 4) len += Math.hypot(L.segs[i+2]-L.segs[i], L.segs[i+3]-L.segs[i+1]); o[k] = [L.segs.length / 4, Math.round(len * 1000) / 1000]; } return o; };
      const prog = () => {};
      OVP.tileM = 1e9; const one = await osmDownload(cats, bb, prog);
      OVP.tileM = 2000; const til = await osmDownload(cats, bb, prog);
      const o = [110.3658, -7.7926];
      const A = Geo.parseOverpass({ elements: one.elements }, { origin: o, cats, bbox: bb }), B = Geo.parseOverpass({ elements: til.elements }, { origin: o, cats, bbox: bb });
      const ids = til.elements.map(e => e.type + e.id);
      return { a: sum(A), b: sum(B), n1: one.elements.length, n2: til.elements.length, dup: ids.length - new Set(ids).size, tiles: til.tiles, tileM: til.tileM, cache: OVP.cache.size };
    })()""")
    t.check(r['tiles'] == 4 and abs(r['tileM'] - 2000) < 1, f"4.000 m tidak dipecah 2 × 2 petak {r['tiles']} {r['tileM']}")
    t.check(r['dup'] == 0 and r['n1'] == r['n2'], f"elemen ganda / jumlah beda: sekali {r['n1']}, petak {r['n2']}, dobel {r['dup']}")
    t.check(r['a'] == r['b'], f"hasil berbeda: sekali {r['a']} vs petak {r['b']}")
    t.note(f"4 km: sekali ambil = 2×2 petak, {r['n2']} elemen, layer {r['b']}")
    # sebagian gagal → pesan + bagian berhasil disimpan → klik lagi hanya mengulang yang gagal
    await page.evaluate("""OVP.cache.clear(); window.__ovpOrig = window.__ovpOrig || ovpFetchArea; window.__fail = true;
      ovpFetchArea = async (c, bb, ctx, d) => { if (window.__fail && (bb[0] + bb[2]) / 2 > -7.7926 && (bb[1] + bb[3]) / 2 > 110.3658) throw ovpErr('bad', 'uji gagal'); return window.__ovpOrig(c, bb, ctx, d); }; 0""")
    await page.evaluate("osmSetWidth(4000, true); document.querySelectorAll('#osmCats input').forEach(c => c.checked = ['major','minor'].includes(c.value)); osmUpdateInfo()")
    log.clear()
    await page.evaluate("document.querySelectorAll('.toast').forEach(x => x.remove())")
    await page.click('#osmGo')
    for _ in range(80):
        await page.wait_for_timeout(150)
        if not await page.evaluate('S.busy') and await page.evaluate("!document.querySelector('#osmModal').hidden"): break
    toasts = ' | '.join(await page.evaluate("[...document.querySelectorAll('.toast')].map(x => x.innerText)"))
    info = await page.inner_text('#osmInfo')
    t.check('1 dari 4 bagian gagal' in toasts and 'petak 4 dari 4' in toasts, f'pesan sebagian gagal tidak jelas: {toasts[:300]}')
    t.check('3 dari 4 bagian' in info and 'sudah tersimpan' in info and await page.evaluate('S.layers.length') == 0, f'bagian tersimpan tidak diberitahukan / peta setengah jadi disisipkan: {info}')
    n_first = len(log)
    await page.evaluate("window.__fail = false; 0"); log.clear()
    await page.click('#osmGo')
    for _ in range(80):
        await page.wait_for_timeout(150)
        if not await page.evaluate('S.busy') and await page.evaluate('S.layers.length > 0'): break
    t.check(len(log) == 1 and (log[0][1][0] + log[0][1][2]) / 2 > -7.7926 and (log[0][1][1] + log[0][1][3]) / 2 > 110.3658, f'lanjutkan: bukan hanya petak gagal yang diunduh ({len(log)} kueri, sebelumnya {n_first})')
    t.check(await page.evaluate("S.layers.some(l => l.name === 'OSM_JALAN_UTAMA') && OVP.cache.size === 0"), 'lanjutkan: peta tidak disisipkan / cache tidak dikosongkan')
    run = await page.evaluate("(S.runs || []).filter(r => r.type === 'osm').pop()")
    t.check(run and run.get('tiles') == 4 and abs(run.get('tileM', 0) - 2000) < 1, f'log analisis tanpa jumlah petak {run}')
    html = await page.evaluate("reportBuild(Object.assign(rpOpts(), { locMulti: false, sat: false }), {}, 'id')")
    t.check('diunduh bertahap dalam 4 petak' in html, 'laporan tidak mencatat unduh bertahap')
    await page.evaluate("ovpFetchArea = window.__ovpOrig; 0")
    t.fail += [e for e in page.errs if 'bagian gagal diunduh' not in e]; await page.close()   # galat sebagian gagal memang disengaja

async def sc_dxf_depthmap(b, t):
    """1.20.0: ekspor gambar dasar untuk depthmapX (ZIP: DXF per analisis, unlink, BACA_SAYA)."""
    import zipfile
    page = await new_page(b)
    await page.evaluate("loadSample('town')"); await page.wait_for_timeout(800); await idle(page)
    await page.evaluate("openStep('stepAxial')"); await page.click('#btnRunAxial'); await idle(page)
    await page.evaluate("openStep('stepSeg')"); await page.click('#btnRunSeg'); await idle(page)
    await later(page, 'exportDepthmapDXF()')
    body = await page.inner_text('#askBody')
    t.check('Garis axial' in body and 'Peta segmen persis' in body, 'dialog paket depthmapX tidak lengkap')
    t.check(await page.evaluate("document.querySelector('#dxbWall').disabled"), 'pilihan Dinding aktif padahal tidak ada layer dinding')
    await page.evaluate("""window.__zip = null; window.download = (n, blob) => { const fr = new FileReader(); fr.onload = () => { window.__zip = [n, fr.result.split(',')[1]]; }; fr.readAsDataURL(blob); }; 0""")
    await page.click('#askBtns .btn.primary')
    for _ in range(40):
        await page.wait_for_timeout(100)
        zz = await page.evaluate('window.__zip')
        if zz: break
    import base64
    z = zipfile.ZipFile(io.BytesIO(base64.b64decode(zz[1]))); names = z.namelist()
    t.check(zz[0].endswith('_depthmapx.zip'), f'nama file ZIP {zz[0]}')
    t.check(any(n.endswith('_axial.dxf') for n in names) and any(n.endswith('_segmen.dxf') for n in names) and any(n.endswith('_semua_layer.dxf') for n in names) and 'BACA_SAYA.txt' in names, f'isi ZIP {names}')
    t.check(z.testzip() is None, 'ZIP rusak (CRC)')
    seg = [n for n in names if n.endswith('_segmen.dxf')][0]
    txt = z.read(seg).decode(); nlines = txt.count('\nLINE\n')
    nseg = await page.evaluate('S.seg.N')
    t.check(nlines == nseg and 'PETA_SEGMEN' in txt and 'AC1009' in txt, f'DXF segmen: {nlines} LINE vs {nseg} segmen')
    rd = z.read('BACA_SAYA.txt').decode()
    t.check('depthmapXcli -m SEGMENT' in rd and '-stb 1024' in rd and 'Bantuan → Validasi dengan depthmapX' in rd, 'BACA_SAYA tanpa perintah depthmapXcli / cara membandingkan')
    # DXF yang diekspor bisa dibuka lagi oleh aplikasi dengan jumlah garis sama
    back = await page.evaluate("(txt) => { const r = Geo.parseDXF(txt); let n = 0; for (const [k, v] of (r.layers || new Map())) n += (v.segs || v).length / 4; return n; }", txt) if await page.evaluate("typeof Geo.parseDXF === 'function'") else nseg
    t.check(back == nseg, f'DXF segmen dibaca ulang: {back} garis vs {nseg}')
    t.fail += page.errs; await page.close()

async def sc_locmaps(b, t):
    """1.20.0: laporan — peta lokasi bertingkat (pulau → provinsi → lokasi) + citra satelit."""
    page = await new_page(b)
    ring = [[110.0, -8.2], [111.6, -8.2], [111.6, -7.2], [110.0, -7.2], [110.0, -8.2]]
    async def h_rev(route):
        await route.fulfill(status=200, body=json.dumps({'name': 'Daerah Istimewa Yogyakarta', 'boundingbox': ['-8.2', '-7.2', '110.0', '111.6'], 'geojson': {'type': 'Polygon', 'coordinates': [ring]}}), headers={'Content-Type': 'application/json', 'Access-Control-Allow-Origin': '*'})
    await page.route(re.compile(r'https://nominatim\.openstreetmap\.org/reverse.*'), h_rev)
    ISLAND['el'] = {'type': 'relation', 'id': 1, 'tags': {'place': 'island', 'name': 'Jawa', 'name:en': 'Java'}, 'bounds': {'minlat': -8.8, 'minlon': 105.2, 'maxlat': -5.9, 'maxlon': 114.6}}
    try:
        await page.click('#btnOsm'); await page.wait_for_timeout(300)
        await page.fill('#osmQ', 'Malioboro'); await page.click('#osmSearchBtn'); await page.wait_for_timeout(500)
        await page.click('#osmWChips button[data-w="1000"]'); await page.click('#osmGo')
        for _ in range(80):
            await page.wait_for_timeout(150)
            if not await page.evaluate('S.busy') and await page.evaluate('S.layers.length > 0'): break
        html = await page.evaluate("reportBuild(rpOpts(), {}, 'id')")
        t.check(await page.evaluate("!!(RP.locMulti && RP.locMulti.url.startsWith('data:image/png') && RP.satImg && RP.satImg.url.startsWith('data:image/jpeg'))"), 'peta bertingkat / citra satelit tidak dibuat')
        t.check('Peta lokasi bertingkat: (a) Pulau Jawa, Provinsi Daerah Istimewa Yogyakarta diarsir merah' in html, 'keterangan peta bertingkat (pulau/provinsi) salah')
        t.check('Citra satelit area penelitian' in html and 'Esri, Maxar' in html, 'gambar citra satelit tidak ada di laporan')
        html_en = await page.evaluate("reportBuild(rpOpts(), {}, 'en')")
        t.check('(a) Java Island' in html_en and 'Satellite imagery of the study area' in html_en, 'versi EN peta lokasi salah')
        html2 = await page.evaluate("reportBuild(Object.assign(rpOpts(), { locMulti: false, sat: false }), {}, 'id')")
        t.check('Peta lokasi bertingkat' not in html2 and 'Citra satelit area' not in html2 and 'Peta lokasi: kiri' in html2, 'peta tambahan tidak bisa dimatikan / peta lama hilang')
        # tanpa pulau & tanpa provinsi (offline sebagian): tetap ada panel konteks regional
        ISLAND['el'] = None; await page.evaluate("LOCX.cache.clear(); 0")
        await page.unroute(re.compile(r'https://nominatim\.openstreetmap\.org/reverse.*'))
        html3 = await page.evaluate("reportBuild(rpOpts(), {}, 'id')")
        t.check('(a) konteks regional' in html3, 'tanpa data pulau/provinsi: panel konteks regional tidak dipakai')
    finally:
        ISLAND['el'] = None
    t.fail += page.errs; await page.close()

async def sc_zoom_extend(b, t):
    """1.21.0: zoom roda/cubit di tampilan berdampingan + lengkapi peta OSM yang ada (sambung, tanpa menimpa)."""
    page = await new_page(b)
    await page.evaluate("loadSample('town')"); await page.wait_for_timeout(800); await idle(page)
    await page.evaluate("openStep('stepSeg')"); await page.click('#btnRunSeg'); await idle(page)
    await page.evaluate("setActive('seg'); S.compare.on = true; S.compare.attr2 = S.seg.attrNames.find(n => n !== S.disp.seg.attr); refreshAll(); zoomFit(); 0")
    await page.wait_for_timeout(300)
    t.check(await page.evaluate('compareActive()'), 'tampilan berdampingan tidak aktif')
    box = await page.evaluate("(() => { const r = cv.getBoundingClientRect(); return [r.left, r.top, r.width, r.height]; })()")
    # titik di panel kanan; titik dunia di bawah kursor harus tetap sesudah zoom out/in
    sx, sy = round(box[2] * 0.8), round(box[3] * 0.4); box[0], box[1] = round(box[0]), round(box[1])
    w0 = await page.evaluate(f"[toWX({sx}), toWY({sy})]")
    await page.mouse.move(box[0] + sx, box[1] + sy)
    for _ in range(3): await page.mouse.wheel(0, 120); await page.wait_for_timeout(30)
    w1 = await page.evaluate(f"[toWX({sx}), toWY({sy})]")
    t.check(abs(w1[0] - w0[0]) < 1e-6 * max(1, abs(w0[0])) and abs(w1[1] - w0[1]) < 1e-6 * max(1, abs(w0[1])), f'panel kanan: titik di bawah kursor bergeser saat zoom {w0} → {w1}')
    # zoom out ekstrem (gulir inersia besar): gambar tetap terlihat, skala tidak di bawah 1/20 × paskan
    for _ in range(60): await page.mouse.wheel(0, 2000)
    await page.wait_for_timeout(200)
    r = await page.evaluate("(() => { const bb = contentBBox(), k = S.view.k, kf = fitK(), pw = paneW(); const T = makeT(pw, CH, S.view); return { k, kf, w: (bb.x1 - bb.x0) * k, inside: T.X(bb.x1) > 0 && T.X(bb.x0) < pw && T.Y(bb.y0) > 0 && T.Y(bb.y1) < CH }; })()")
    t.check(r['k'] >= r['kf'] / 20 * 0.999 and r['w'] > 5 and r['inside'], f'zoom out ekstrem: gambar hilang/terlalu kecil {r}')
    # satu takik roda ≈ ×1,16 (tidak melompat)
    await page.evaluate("zoomFit(); 0"); k0 = await page.evaluate('S.view.k')
    await page.mouse.wheel(0, -100); await page.wait_for_timeout(50)
    k1 = await page.evaluate('S.view.k')
    t.check(1.1 < k1 / k0 < 1.2, f'laju zoom satu takik {k1 / k0:.3f}')
    # cubit trackpad (wheel + ctrlKey, delta kecil) → zoom halus
    await page.evaluate("zoomFit(); 0"); k0 = await page.evaluate('S.view.k')
    await page.evaluate(f"cv.dispatchEvent(new WheelEvent('wheel', {{ deltaY: 3, ctrlKey: true, clientX: {box[0] + sx}, clientY: {box[1] + sy}, bubbles: true, cancelable: true }}))")
    k1 = await page.evaluate('S.view.k')
    t.check(0.9 < k1 / k0 < 1.0, f'cubit: laju zoom {k1 / k0:.3f}')
    await page.evaluate("S.compare.on = false; refreshAll(); 0")
    # ---- lengkapi peta OSM yang ada ----
    await page.click('#btnOsm'); await page.wait_for_timeout(300)
    await page.fill('#osmQ', 'Malioboro'); await page.click('#osmSearchBtn'); await page.wait_for_timeout(500)
    await page.click('#osmWChips button[data-w="1000"]')
    await page.evaluate("document.querySelectorAll('#osmCats input').forEach(c => c.checked = ['major','minor','building'].includes(c.value)); osmUpdateInfo()")
    await page.click('#osmGo'); await ask_ok(page)   # denah contoh → ganti denah (primer)
    for _ in range(80):
        await page.wait_for_timeout(150)
        if not await page.evaluate('S.busy') and await page.evaluate('S.layers.some(l => l.osm)'): break
    before = await page.evaluate("Object.fromEntries(S.layers.map(l => [l.name, l.segs.slice()]))")
    await page.click('#btnOsm'); await page.wait_for_timeout(400)
    t.check(await page.evaluate("!document.querySelector('#osmExt').hidden"), 'tombol Sambung tidak tampil padahal ada peta OSM')
    await page.click('#osmExt button[data-dir="e"]'); await page.wait_for_timeout(200)
    c = await page.evaluate("Geo.lonLatToLocal(OP.center[0], OP.center[1], S.geoRef.origin)")
    t.check(abs(c[0] - 1000) < 0.01 and abs(c[1]) < 0.01, f'Sambung → Timur: pusat baru {c} (harus 1000, 0)')
    await page.click('#osmGo'); await page.wait_for_timeout(300)
    btn = await page.inner_text('#askBtns .btn.primary')
    t.check('Lengkapi' in btn, f'tombol utama dialog bukan "Lengkapi peta yang ada": {btn}')
    await page.click('#askBtns .btn.primary')
    for _ in range(80):
        await page.wait_for_timeout(150)
        if not await page.evaluate('S.busy') and await page.evaluate("(S.runs || []).filter(r => r.type === 'osm').length === 2"): break
    r = await page.evaluate("""(before) => {
      const out = { same: true, grew: 0, dup: 0, x1: -Infinity, seam: 0, seamOk: 0 };
      for (const L of S.layers) {
        const b = before[L.name] || [];
        for (let i = 0; i < b.length; i++) if (L.segs[i] !== b[i]) out.same = false;
        out.grew += (L.segs.length - b.length) / 4;
        const seen = new Set();
        for (let k = 0; k < L.segs.length; k += 4) {
          const p = L.segs[k].toFixed(4) + ',' + L.segs[k + 1].toFixed(4), q = L.segs[k + 2].toFixed(4) + ',' + L.segs[k + 3].toFixed(4), key = p < q ? p + ';' + q : q + ';' + p;
          if (seen.has(key)) out.dup++; seen.add(key);
          out.x1 = Math.max(out.x1, L.segs[k], L.segs[k + 2]);
        }
        if (L.role !== 'axial') continue;
        // ujung jalan di batas x = 500: ujung baru harus sama persis dengan ujung lama
        const ends = new Set(); for (let k = 0; k < b.length; k += 2) if (Math.abs(b[k] - 500) < 1e-6) ends.add(b[k] + ',' + b[k + 1]);
        for (let k = b.length; k < L.segs.length; k += 2) if (Math.abs(L.segs[k] - 500) < 1e-6) { out.seam++; if (ends.has(L.segs[k] + ',' + L.segs[k + 1])) out.seamOk++; }
      }
      return out; }""", before)
    t.check(r['same'], 'lengkapi: garis lama berubah')
    t.check(r['grew'] > 0 and r['dup'] == 0, f"lengkapi: {r['grew']} garis baru, {r['dup']} garis ganda")
    t.check(abs(r['x1'] - 1500) < 0.01, f"lengkapi: tepi timur peta {r['x1']} (harus 1500)")
    t.check(r['seam'] > 0 and r['seam'] == r['seamOk'], f"lengkapi: ujung jalan di batas tidak tersambung {r['seamOk']}/{r['seam']}")
    t.note(f"lengkapi peta: +{r['grew']} garis, {r['seam']} ujung jalan tersambung di batas")
    # area yang sama sekali lagi → tidak ada yang ditambahkan
    await page.click('#btnOsm'); await page.wait_for_timeout(300)
    await page.evaluate("const o = Geo.localToLonLat(250, 0, S.geoRef.origin); osmSetCenter(o[0], o[1], true); osmSetWidth(400, false); 0")
    await page.evaluate("document.querySelectorAll('.toast').forEach(x => x.remove())")
    await page.click('#osmGo'); await page.wait_for_timeout(300); await page.click('#askBtns .btn.primary')
    for _ in range(60):
        await page.wait_for_timeout(150)
        if not await page.evaluate('S.busy'): break
    await page.wait_for_timeout(300)
    t.check('sudah seluruhnya tercakup' in ' '.join(await page.evaluate("[...document.querySelectorAll('.toast')].map(x => x.innerText)")), 'area di dalam peta lama: tanpa pesan')
    await page.evaluate("osmClose(); 0")
    # undo mengembalikan peta sebelum dilengkapi
    await page.evaluate("undo(); 0")
    r2 = await page.evaluate("(before) => S.layers.every(L => before[L.name] && L.segs.length === before[L.name].length) && Object.keys(before).length === S.layers.length", before)
    t.check(r2, 'Ctrl+Z tidak mengembalikan peta sebelum dilengkapi')
    t.fail += page.errs; await page.close()

async def sc_netmerge(b, t):
    """1.23.0: saran gabung titik semu (oranye), simpangan per kelas jalan OSM (bisa diubah), tag width, pratinjau, sisa belokan nyata, nama kelas di layer/alat gambar"""
    page = await new_page(b)
    await page.evaluate("localStorage.removeItem('sr_cls_eps')")
    await page.evaluate("""(() => { resetAll(); const o = [110.3658, -7.7926], d = 1 / 111320;
      const W = (id, pts, hw, w) => ({ type: 'way', id, tags: Object.assign({ highway: hw || 'residential' }, w ? { width: w } : {}), geometry: pts.map(p => ({ lat: o[1] + p[1] * d, lon: o[0] + p[0] * d / Math.cos(o[1] * Math.PI / 180) })) });
      const json = { elements: [W(1, [[0, 0], [100, 0], [200, 0]]), W(2, [[0, 100], [100, 102.5], [200, 100]]), W(3, [[0, 200], [100, 230], [200, 200], [300, 230]]), W(4, [[-20, -10], [-20, 210]]),
        W(5, [[0, 300], [100, 304.5], [200, 300]], 'primary'), W(6, [[0, 400], [100, 404.5], [200, 400]], 'footway'), W(7, [[0, 500], [100, 504.5], [200, 500]], 'footway', '10')] };
      const res = Geo.parseOverpass(json, { origin: o, cats: new Set(['major', 'minor', 'foot']), bbox: [o[1] - 900 * d, o[0] - 900 * d, o[1] + 900 * d, o[0] + 900 * d] });
      return importLayers(res, 'OSM uji'); })()""")
    await page.wait_for_timeout(300)
    # nama kelas di daftar layer
    lt = await page.inner_text('#layerList')
    t.check('Jalan arteri ± 10–14 m' in lt and 'Jalan lingkungan ± 5–7 m' in lt, f'kelas jalan tidak tampil di daftar layer: {lt[:200]}')
    await page.evaluate("openStep('stepAxial')"); await page.click('#btnNetAx'); await page.wait_for_timeout(300)
    # titik semu: 1 (lurus) + 1 (2,5 m) + 2 (30 m) lingkungan; 1 arteri (4,5 m); 1 pejalan (4,5 m); 1 pejalan ber-width 10 m
    r = await page.evaluate("[NET.R.pseudo, $('#netMergeEps').value, NET.mp.total, NET.mp.n, NET.mp.cls, Object.fromEntries([...NET.mp.byC].map(([k, o]) => [k, [o.n, o.total]]))]")
    t.check(r[0] == 7 and r[1] == '3' and r[2] == 7 and r[3] == 4 and r[4] and r[5] == {'lingkungan': [2, 4], 'arteri': [1, 1], 'pejalan': [0, 1], 'w': [1, 1]}, f'saran per kelas {r}')
    hint = await page.inner_text('#netMergeHint')
    t.check('Titik oranye = titik semu yang bisa digabung' in hint and 'Perkiraan aplikasi' in hint and 'Lebar terukur dari OSM' in hint, 'tabel kelas / catatan perkiraan tidak tampil')
    t.check('4 dari 7 titik semu masih bisa diluruskan' in await page.inner_text('#netStatus'), 'status tanpa jumlah saran')
    # 1.26.1: Terapkan tanpa centang gabung padahal ada saran -> dialog tawaran, bukan "tidak ada yang perlu dirapikan"
    t.check('4 dari 7 titik semu bisa digabung' in await page.inner_text('#netMergeHint'), 'saran tanpa centang tidak menyebut jumlah yang bisa digabung')
    await page.click('#netApply'); await page.wait_for_selector('#askModal:not([hidden])', timeout=5000)
    body = await page.inner_text('#askBody')
    t.check('4 dari 7 titik semu' in body and 'belum dicentang' in body and 'Sisa 3 titik semu' in body, f'isi dialog tawaran gabung: {body[:200]}')
    await page.click('#askBtns .btn:not(.primary)'); await page.wait_for_timeout(200)
    r = await page.evaluate("[$('#netFixMerge').checked, S.layers.filter(l => / \\(rapi\\)$/.test(l.name)).length]")
    t.check(r == [False, 0], f'Batal pada dialog tetap mengubah peta {r}')
    await page.click('#netApply'); await ask_ok(page, 400)
    r = await page.evaluate("[$('#netFixMerge').checked, S.layers.filter(l => / \\(rapi\\)$/.test(l.name)).length, S.undo.length && S.undo[S.undo.length - 1].type]")
    t.check(r[0] is True and r[1] >= 1 and r[2] == 'netfix', f'"Centang & gabungkan" tidak menggabung {r}')
    await page.click('#netUndo'); await page.wait_for_timeout(300)
    await page.click('#netFixMerge'); await page.wait_for_timeout(150)
    r = await page.evaluate("[$('#netFixMerge').checked, S.layers.filter(l => / \\(rapi\\)$/.test(l.name)).length, NET.mp && NET.mp.n]")
    t.check(r == [False, 0, 4], f'kembali sesudah batalkan perapian {r}')
    # 1.29.1: tombol "Centang & gabungkan sekarang" di kotak saran (centang sering tergulir ke luar panel)
    t.check(await page.is_visible('#netMergeNow'), 'tombol gabungkan sekarang tidak tampil di kotak saran')
    await page.click('#netMergeNow'); await page.wait_for_timeout(400)
    r = await page.evaluate("[$('#netFixMerge').checked, S.layers.filter(l => / \\(rapi\\)$/.test(l.name)).length, S.undo.length && S.undo[S.undo.length - 1].type, !!document.querySelector('#netMergeNow')]")
    t.check(r[0] is True and r[1] >= 1 and r[2] == 'netfix' and not r[3], f'tombol gabungkan sekarang tidak menggabung {r}')
    await page.click('#netUndo'); await page.wait_for_timeout(300)
    await page.click('#netFixMerge'); await page.wait_for_timeout(150)
    t.check(await page.evaluate("[$('#netFixMerge').checked, S.layers.filter(l => / \\(rapi\\)$/.test(l.name)).length]") == [False, 0], 'tidak kembali sesudah batalkan perapian (tombol)')
    # ubah simpangan kelas pejalan → 5 m: titik pejalan ikut digabung, disimpan di perangkat
    await page.fill('#netMergeHint input[data-cls="pejalan"]', '5'); await page.press('#netMergeHint input[data-cls="pejalan"]', 'Enter')
    await page.evaluate("$('#netMergeHint input[data-cls=\"pejalan\"]') && $('#netMergeHint input[data-cls=\"pejalan\"]').dispatchEvent(new Event('change', { bubbles: true }))")
    await page.wait_for_timeout(200)
    r = await page.evaluate("[NET.mp.n, JSON.parse(localStorage.getItem('sr_cls_eps') || '{}').pejalan]")
    t.check(r == [5, 5], f'ubah simpangan kelas {r}')
    await page.click('#netFixMerge'); await page.wait_for_timeout(100)
    await page.click('#netPreview'); await page.wait_for_timeout(250)
    r = await page.evaluate("[NET.prev.mergeInfo.joined, NET.prev.goneNodes.length, NET.prev.gone.length, NET.prev.ch.clsEps]")
    t.check(r[0] == 5 and r[1] == 5 and r[2] == 10 and r[3].get('pejalan') == 5 and r[3].get('w') == 'width/2', f'pratinjau oranye {r}')
    t.check('oranye = garis asli yang diganti' in await page.inner_text('#netPrevInfo'), 'legenda pratinjau tanpa oranye')
    shot = await page.screenshot()
    orange = sum(1 for px in Image.open(io.BytesIO(shot)).convert('RGB').get_flattened_data() if abs(px[0] - 0xf7) < 18 and abs(px[1] - 0x67) < 18 and abs(px[2] - 0x07) < 18)
    t.check(orange > 40, f'penanda oranye tidak tergambar di peta ({orange} px)')
    await page.click('#netApply'); await page.wait_for_timeout(300)
    r = await page.evaluate("[NET.mp && NET.mp.total, NET.mp && NET.mp.n, S.layers.filter(l => / \\(rapi\\)$/.test(l.name)).map(l => l.cls).sort().join(','), S.osmW.size]")
    t.check(r[0] == 2 and r[1] == 0 and r[2] == 'arteri,lingkungan,pejalan' and r[3] >= 2, f'setelah gabung {r}')
    t.check('belokan nyata' in await page.inner_text('#netStatus'), 'sisa titik semu tidak dijelaskan sebagai belokan nyata')
    # 1.25.1: setelah diterapkan tidak ada lagi titik oranye; belokan nyata tersembunyi, bisa ditampilkan abu-abu
    async def map_px(rgb, tol=18):
        box = await page.evaluate("(() => { const c = $('#map'); const r = c.getBoundingClientRect(); const p = $('#netPanel'); const q = p ? p.getBoundingClientRect() : { left: 1e9 }; return [r.left, r.top, Math.min(r.right, q.left), r.bottom]; })()")
        im = Image.open(io.BytesIO(await page.screenshot())).convert('RGB'); px = im.load(); n = 0
        for y in range(int(box[1]) + 60, int(box[3]) - 70):
            for x in range(int(box[0]) + 5, int(box[2]) - 5):
                c = px[x, y]
                if abs(c[0] - rgb[0]) < tol and abs(c[1] - rgb[1]) < tol and abs(c[2] - rgb[2]) < tol:
                    # hanya titik bulat: tetangga kiri-kanan dan atas-bawah juga berwarna sama
                    n += 1 if (y > 0 and x > 0 and all(abs(px[x + dx, y + dy][0] - rgb[0]) < tol and abs(px[x + dx, y + dy][1] - rgb[1]) < tol for dx, dy in ((2, 0), (-2, 0), (0, 2), (0, -2)))) else 0
        return n
    t.check(await map_px((0xf7, 0x67, 0x07)) < 10, 'titik oranye masih tampil setelah diterapkan')
    grey0 = await map_px((0xad, 0xb5, 0xbd), 30)
    hint = await page.inner_text('#netMergeHint')
    t.check('bukan celah dan tidak perlu diperbaiki' in hint, 'penjelasan "tidak ada lagi yang bisa digabung" tidak tampil')
    await page.click('#netApply'); await page.wait_for_timeout(200)
    t.check('belokan jalan yang tetap tersambung, bukan celah' in await page.inner_text('body'), 'pesan "tidak ada yang perlu dirapikan" tanpa penjelasan belokan')
    await page.check('#netShowBends'); await page.wait_for_timeout(250)
    t.check(await page.evaluate("localStorage.getItem('sr_net_bends')") == 'on', 'centang tampilkan belokan tidak tersimpan')
    grey1 = await map_px((0xad, 0xb5, 0xbd), 30)
    t.check(grey1 > grey0, f'belokan abu-abu tidak tergambar ({grey0} -> {grey1})')
    await page.evaluate("localStorage.removeItem('sr_net_bends')")
    # laporan mencatat asumsi simpangan per kelas
    rep = await page.evaluate("reportBuild(rpOpts(), {}, 'id')")
    t.check('Simpangan per kelas jalan' in rep and 'bukan data OpenStreetMap' in rep, 'laporan tanpa asumsi simpangan per kelas')
    # proyek: kelas & lebar ikut tersimpan
    r = await page.evaluate("(() => { const P = projectObject(); return [P.layers.filter(l => l.cls).length, (P.osmW || []).length]; })()")
    t.check(r[0] >= 3 and r[1] >= 2, f'kelas/lebar tidak tersimpan di proyek {r}')
    # alat gambar & panel Terpilih: penjelasan kelas
    await page.evaluate("openStep('stepPlan')"); await page.wait_for_timeout(100)
    t.check('Lebar tipikal ± 1,5–3 m' in await page.evaluate("$('#pathKindDesc').textContent"), 'penjelasan jenis garis di alat gambar tidak tampil')
    await page.evaluate("localStorage.removeItem('sr_cls_eps')")
    t.fail += page.errs; await page.close()

async def sc_riset(b, t):
    """Bantuan → Kuesioner & tes penelitian (1.24.0): ?kelas & ?riset, kode peserta anonim, tautan Google Form berisi isian awal, ringkasan log, ID/EN."""
    page = await new_page(b)
    await page.goto(URL + '?kelas=ARS-2026A<x>&riset=1'); await page.wait_for_timeout(1200)
    t.check(await page.evaluate("!document.querySelector('#helpModal').hidden && !!document.querySelector('#helpBody .rsPage')"), '?riset=1 tidak membuka halaman kuesioner')
    t.check(await page.evaluate("document.querySelector('#rsKelas').value") == 'ARS-2026Ax', 'kode kelas dari alamat tidak terbaca/dibersihkan')
    # belum diatur: tombol nonaktif + penjelasan
    t.check(await page.evaluate("[...document.querySelectorAll('[data-rsform]')].every(b => b.disabled) && !!document.querySelector('.rsPage .warn')"), 'tanpa riset_config tombol harus nonaktif + ada penjelasan')
    # menu Bantuan punya item baru
    t.check(await page.evaluate("MENU_DEFS[MENU_DEFS.length - 1].items().some(i => i && i.act && String(i.act).includes('riset'))"), 'item menu Bantuan tidak ada')
    # atur formulir tiruan
    await page.evaluate("""window.SR_RISET = { pre: { url: 'https://docs.google.com/forms/d/e/PRE/viewform', kode: 'entry.11', kelas: 'entry.12', versi: 'entry.13' },
        post: { url: 'https://docs.google.com/forms/d/e/POST/viewform', kode: 'entry.21', kelas: 'entry.22', versi: 'entry.23' },
        sus: { url: 'https://docs.google.com/forms/d/e/SUS/viewform?usp=sf_link', kode: 'entry.31', kelas: 'entry.32', versi: 'entry.33', log: 'entry.34' } };
        window._opened = []; window.open = (u) => { window._opened.push(u); return null; }; RS.render(); 0""")
    await page.click('[data-rsform=pre]'); await page.wait_for_timeout(150)
    t.check(await page.evaluate("window._opened.length") == 0, 'formulir terbuka tanpa kode peserta')
    # buat kode dari tiga isian
    await page.fill('#rsIbu', 'Siti'); await page.fill('#rsTgl', '7'); await page.fill('#rsHp', '0812-8215'); await page.click('#rsBuat'); await page.wait_for_timeout(150)
    t.check(await page.evaluate("document.querySelector('#rsKode').value") == 'SI0715', 'kode peserta salah (harus SI0715)')
    t.check(await page.evaluate("document.querySelector('#rsIbu').value + document.querySelector('#rsTgl').value + document.querySelector('#rsHp').value") == '', 'isian asal kode tidak dihapus dari layar')
    st = await page.evaluate("localStorage.getItem('sr_riset_v1')")
    t.check('SI0715' in st and 'Siti' not in st and '8215' not in st, f'yang disimpan bukan hanya kode: {st}')
    # tidak sah → tidak disimpan
    t.check(await page.evaluate("RS.buatKode('S', 7, '15') === '' && RS.buatKode('Siti', 32, '15') === '' && RS.buatKode('Ádi', 1, '9') === '' && RS.buatKode('Ádi', 1, '99') === 'AD0199'"), 'validasi pembentuk kode')
    # pre-test: isian awal
    await page.click('[data-rsform=pre]'); await page.wait_for_timeout(150)
    u = await page.evaluate("window._opened[0] || ''")
    t.check(u.startswith('https://docs.google.com/forms/d/e/PRE/viewform?usp=pp_url&') and 'entry.11=SI0715' in u and 'entry.12=ARS-2026Ax' in u and 'entry.13=' + (await page.evaluate('APP_VERSION')) in u, f'tautan pre-test salah: {u}')
    t.check(await page.evaluate("document.querySelector('[data-rsform=pre]').closest('.rsCard').querySelector('.rsDone').textContent.includes('✔')"), 'tanda sudah dibuka tidak tampil')
    # log: jalankan satu analisis supaya ringkasan berisi
    await page.evaluate("Menu.close(); document.querySelector('#helpClose').click(); loadSample('gallery')"); await page.wait_for_timeout(500)
    await page.evaluate("openStep('stepVGA')"); await page.fill('#gridSize', '1'); await page.click('#btnGrid'); await page.wait_for_timeout(300)
    await page.evaluate('fillAt(20,12)'); await page.wait_for_timeout(400); await page.click('#btnRunVGA'); await idle(page)
    await page.evaluate("showHelp('riset')"); await page.wait_for_timeout(200)
    await page.click('[data-rsform=sus]'); await page.wait_for_timeout(150)
    u = await page.evaluate("window._opened[window._opened.length - 1]")
    t.check('/SUS/viewform?usp=pp_url&' in u and 'sf_link' not in u and 'entry.34=' in u and 'VGA%3D1' in u.replace('VGA=', 'VGA%3D'), f'tautan SUS tanpa ringkasan log: {u}')
    await page.uncheck('#rsLog'); await page.click('[data-rsform=sus]'); await page.wait_for_timeout(150)
    u = await page.evaluate("window._opened[window._opened.length - 1]")
    t.check('entry.34=' not in u and 'entry.31=SI0715' in u, f'ringkasan log tetap terkirim walau tidak dicentang: {u}')
    # muat ulang: kode tetap
    await page.goto(URL); await page.wait_for_timeout(600)
    await page.evaluate("showHelp('riset')"); await page.wait_for_timeout(200)
    t.check(await page.evaluate("document.querySelector('#rsKode').value === 'SI0715' && document.querySelector('#rsKelas').value === 'ARS-2026Ax' && !document.querySelector('#rsLog').checked"), 'kode/kelas/pilihan log tidak tersimpan')
    # bahasa Inggris
    await page.evaluate("i18nSet('en')"); await page.wait_for_timeout(300)
    t.check(await page.evaluate("document.querySelector('.rsPage h3').textContent") == 'Research questionnaire & tests', 'halaman tidak berganti ke bahasa Inggris')
    await page.evaluate("i18nSet('id')"); await page.wait_for_timeout(200)
    t.check(not page.errs, 'galat konsol: ' + '; '.join(page.errs[:3]))
    await page.close()

async def sc_landing(b, t):
    """Halaman depan (1.30.0): tampil di tab baru, menahan pintasan, ID/EN, Buka aplikasi, muat ulang, logo, OSM, kartu analisis, contoh, lewati, antrean dialog, #app, HP."""
    page = await new_page(b, landing=True)
    vis = "(() => { const e = document.getElementById('landing'); return !!e && !e.hidden && getComputedStyle(e).display !== 'none'; })()"
    t.check(await page.evaluate(vis), 'halaman depan tidak tampil saat aplikasi dibuka')
    t.check(await page.locator('#lpGoals .lp-goal').count() == 6, 'kartu analisis di halaman depan bukan 6 (5 analisis + bantuan)')
    t.check(await page.evaluate("document.querySelector('[data-lpnum=\"157674\"]').textContent") == '157.674', 'angka validasi tidak diformat')
    t.check(await page.evaluate("document.getElementById('lpVer').textContent.includes(APP_VERSION)"), 'versi tidak tampil di kaki halaman')
    # pintasan papan ketik aplikasi tertahan selama halaman depan tampil
    await page.keyboard.press('w'); await page.wait_for_timeout(120)
    t.check(await page.evaluate('S.tool') == 'select', 'pintasan W tetap mengganti alat di belakang halaman depan')
    # dialog pembuka menunggu (lpAfter)
    await page.evaluate("window.__q = 0; window.__p = 0; lpAfter(() => window.__q++); lpAfter(() => window.__p++, true); 0")
    t.check(await page.evaluate('window.__q + window.__p') == 0, 'lpAfter berjalan padahal halaman depan masih tampil')
    # bahasa dari halaman depan
    await page.click('.lp-lang button[data-lang="en"]'); await page.wait_for_timeout(250)
    t.check((await page.inner_text('.lp-start h2')).strip() == 'Start an analysis', 'halaman depan tidak berganti ke bahasa Inggris')
    t.check(await page.evaluate("document.querySelector('#langSw button[data-lang=\"en\"]').classList.contains('on')"), 'pengalih bahasa aplikasi tidak ikut EN')
    t.check('Connectivity' in await page.inner_text('#lpGoals') or 'VGA' in await page.inner_text('#lpGoals'), 'kartu analisis kosong setelah ganti bahasa')
    await page.click('.lp-lang button[data-lang="id"]'); await page.wait_for_timeout(250)
    t.check((await page.inner_text('.lp-start h2')).strip() == 'Mulai analisis', 'halaman depan tidak kembali ke bahasa Indonesia')
    # Lihat fitur → gulir
    await page.click('.lp-hero [data-lp="go:lpAnalisis"]'); await page.wait_for_timeout(900)
    t.check(await page.evaluate("document.getElementById('landing').scrollTop") > 200, 'Lihat fitur tidak menggulir ke bagian analisis')
    # Presentasi 3D berputar: video dimuat saat terlihat, tombol jeda/putar, berkas tersedia
    await page.evaluate("document.getElementById('lpP3').scrollIntoView({block: 'start'})"); await page.wait_for_timeout(1800)
    vs = await page.evaluate("(() => { const v = document.getElementById('lpP3Video'); return [v.getAttribute('src'), v.paused, v.currentTime, document.getElementById('lpP3Play').getAttribute('aria-pressed')]; })()")
    t.check(vs[0] == 'landing/bandung_presentasi3d.mp4' and not vs[1] and vs[2] > 0 and vs[3] == 'false', f'video tidak berputar saat terlihat: {vs}')
    await page.click('#lpP3Play'); await page.wait_for_timeout(200)
    t.check(await page.evaluate("document.getElementById('lpP3Video').paused && document.getElementById('lpP3Play').getAttribute('aria-pressed') === 'true'"), 'tombol jeda tidak menjeda video')
    await page.click('#lpP3Play'); await page.wait_for_timeout(500)
    t.check(await page.evaluate("!document.getElementById('lpP3Video').paused"), 'tombol putar tidak memutar lagi')
    files = await page.evaluate("Promise.all(['landing/bandung_presentasi3d.mp4', 'landing/bandung_presentasi3d_hp.mp4', 'landing/bandung_presentasi3d.jpg', 'landing/bandung_presentasi3d_hp.jpg'].map(u => fetch(u, { method: 'HEAD' }).then(r => r.status + ' ' + r.headers.get('content-type'))))")
    t.check(files[0].startswith('200 video/mp4') and files[1].startswith('200 video/mp4') and files[2].startswith('200 image/jpeg') and files[3].startswith('200 image/jpeg'), f'berkas video/poster: {files}')
    t.check(await page.evaluate("document.querySelectorAll('.lp-p3layers li').length === 4 && document.querySelector('[data-lpdec=\"1.459\"]').textContent === '1,459'"), 'label lapisan / legenda 3D salah')
    # Buka aplikasi
    await page.click('.lp-end [data-lp="app"]'); await page.wait_for_timeout(300)
    t.check(await page.evaluate("document.getElementById('lpP3Video').paused"), 'video tetap berputar setelah halaman depan ditutup')
    t.check(not await page.evaluate(vis), 'Buka aplikasi tidak menutup halaman depan')
    t.check(await page.evaluate("sessionStorage.getItem('sr_inapp')") == '1', 'tanda sudah masuk aplikasi tidak disimpan')
    t.check(await page.evaluate('window.__q') == 1 and await page.evaluate('window.__p') == 1, 'antrean lpAfter tidak dijalankan setelah Buka aplikasi')
    t.check(await page.evaluate("getComputedStyle(document.getElementById('empty')).display !== 'none' && !!document.getElementById('emptyOsm')"), 'layar sambutan / tombol OSM tidak tampil')
    await page.keyboard.press('w'); await page.wait_for_timeout(120)
    t.check(await page.evaluate('S.tool') == 'drawWall', 'pintasan W tidak bekerja lagi setelah halaman depan ditutup')
    await page.keyboard.press('v'); await page.wait_for_timeout(100)
    # muat ulang di tab yang sama → langsung aplikasi
    await page.reload(); await page.wait_for_timeout(700)
    t.check(not await page.evaluate(vis), 'muat ulang menampilkan halaman depan lagi')
    # logo → halaman depan
    await page.click('.topbar .brand'); await page.wait_for_timeout(250)
    t.check(await page.evaluate(vis), 'klik logo tidak membuka halaman depan')
    t.check(await page.evaluate("sessionStorage.getItem('sr_inapp')") is None, 'tanda sudah masuk aplikasi tidak dihapus saat halaman depan dibuka')
    # tindakan langsung: OSM
    await page.click('.lp-start [data-lp="osm"]'); await page.wait_for_timeout(400)
    t.check(not await page.evaluate(vis) and await page.evaluate("!document.getElementById('osmModal').hidden"), 'tombol OSM di halaman depan tidak membuka jendela OSM')
    await page.click('#osmClose'); await page.wait_for_timeout(200)
    # kartu analisis → penjelasan gambar yang dibutuhkan
    await page.evaluate('lpShow()'); await page.wait_for_timeout(200)
    await page.evaluate("window.__p = 0; lpAfter(() => window.__p++, true); 0")
    await page.click('#lpGoals [data-lp="goal:axial"]'); await page.wait_for_timeout(350)
    t.check(not await page.evaluate(vis) and await page.evaluate("!document.getElementById('askModal').hidden") and 'AXIAL' in await page.inner_text('#askBody'), 'kartu axial tidak membuka penjelasan gambar')
    await page.wait_for_timeout(900)
    t.check(await page.evaluate('window.__p') == 0, 'tawaran khusus "Buka aplikasi" tetap berjalan setelah tindakan langsung')
    await page.click('#askBtns .btn:not(.primary) >> nth=-1'); await page.wait_for_timeout(200)
    # contoh denah dari halaman depan
    await page.evaluate('lpShow()'); await page.wait_for_timeout(200)
    await page.click('.lp-start [data-lp="gallery"]'); await page.wait_for_timeout(1200)
    t.check(not await page.evaluate(vis) and await page.evaluate('S.layers.length') > 0, 'Coba contoh denah dari halaman depan tidak memuat contoh')
    # menu Bantuan → Halaman depan
    await page.evaluate("MENU_DEFS[MENU_DEFS.length - 1].items().find(i => i && i.label === 'Halaman depan SintaksRuang').act()"); await page.wait_for_timeout(200)
    t.check(await page.evaluate(vis), 'Bantuan → Halaman depan tidak membuka halaman depan')
    # lain kali langsung buka aplikasi
    await page.check('#lpSkip'); await page.wait_for_timeout(100)
    t.check(await page.evaluate("localStorage.getItem('sr_landing')") == 'skip' and await page.evaluate("!document.getElementById('lpSkipNote').hidden"), 'pilihan lewati tidak tersimpan / catatan tidak tampil')
    await page.evaluate("sessionStorage.clear()"); await page.reload(); await page.wait_for_timeout(700)
    t.check(not await page.evaluate(vis), 'halaman depan tetap tampil padahal dipilih langsung buka aplikasi')
    await page.click('.topbar .brand'); await page.wait_for_timeout(200)
    t.check(await page.evaluate("document.getElementById('lpSkip').checked"), 'kotak centang lewati tidak menunjukkan pilihan tersimpan')
    await page.uncheck('#lpSkip'); await page.wait_for_timeout(100)
    t.check(await page.evaluate("localStorage.getItem('sr_landing')") is None, 'pilihan lewati tidak terhapus')
    await page.evaluate("sessionStorage.clear()"); await page.reload(); await page.wait_for_timeout(700)
    t.check(await page.evaluate(vis), 'halaman depan tidak kembali setelah pilihan lewati dihapus')
    t.check(not page.errs, 'galat konsol: ' + '; '.join(page.errs[:3]))
    await page.close()
    # alamat #app → langsung aplikasi
    page = await new_page(b, landing=True)
    await page.goto('about:blank'); await page.goto(URL + '#app'); await page.wait_for_timeout(600)   # muat penuh (bukan sekadar ganti #)
    t.check(not await page.evaluate(vis), 'alamat #app tetap menampilkan halaman depan')
    await page.evaluate("sessionStorage.clear()"); await page.goto('about:blank'); await page.goto(URL + '?v=uji'); await page.wait_for_timeout(600)
    t.check(not await page.evaluate(vis), 'muat ulang sesudah pasang pembaruan (?v=) menampilkan halaman depan')
    t.check(await page.evaluate("sessionStorage.getItem('sr_inapp')") == '1', 'tanda sudah masuk aplikasi tidak disimpan saat halaman depan dilewati')
    await page.close()
    # tawaran pulihkan simpanan otomatis: menunggu "Buka aplikasi"; tidak muncul bila langsung memilih contoh
    page = await new_page(b, landing=True, autosave=True)
    await page.click('.lp-hero [data-lp="app"]'); await page.wait_for_timeout(200)
    await page.evaluate("loadSample('gallery')"); await page.wait_for_timeout(900)
    await page.evaluate("asSaveNow('uji')"); await page.wait_for_timeout(900)
    await page.evaluate("sessionStorage.clear()"); await page.reload(); await page.wait_for_timeout(2000)
    t.check(await page.evaluate(vis) and await page.evaluate("document.getElementById('askModal').hidden"), 'tawaran pulihkan muncul di atas halaman depan')
    await page.click('.lp-hero [data-lp="app"]'); await page.wait_for_timeout(500)
    t.check(await page.evaluate("!document.getElementById('askModal').hidden") and 'Lanjutkan' in await page.inner_text('#askModal'), 'tawaran pulihkan tidak muncul setelah Buka aplikasi')
    await page.click('#askBtns .btn:not(.primary)'); await page.wait_for_timeout(200)
    await page.evaluate("sessionStorage.clear()"); await page.reload(); await page.wait_for_timeout(2000)
    await page.click('.lp-start [data-lp="town"]'); await page.wait_for_timeout(1800)
    t.check(await page.evaluate("document.getElementById('askModal').hidden") and await page.evaluate('S.layers.length') > 0, 'tawaran pulihkan muncul padahal pengguna langsung memilih contoh jalan')
    t.check(not page.errs, 'galat konsol (simpan otomatis): ' + '; '.join(page.errs[:3]))
    await page.close()
    # tautan kuesioner (?riset=1): halaman kuesioner menunggu halaman depan ditutup
    page = await new_page(b, landing=True)
    await page.goto('about:blank'); await page.goto(URL + '?riset=1'); await page.wait_for_timeout(1100)
    t.check(await page.evaluate(vis) and await page.evaluate("document.getElementById('helpModal').hidden"), 'kuesioner riset muncul di atas halaman depan')
    await page.click('.lp-hero [data-lp="app"]'); await page.wait_for_timeout(300)
    t.check(await page.evaluate("!document.getElementById('helpModal').hidden && !!document.querySelector('#helpBody .rsPage')"), 'kuesioner riset tidak muncul setelah Buka aplikasi')
    t.check(not page.errs, 'galat konsol (riset): ' + '; '.join(page.errs[:3]))
    await page.close()
    # "kurangi gerakan": video tidak diputar otomatis, tetap bisa diputar dengan tombol
    page = await new_page(b, landing=True)
    await page.emulate_media(reduced_motion='reduce'); await page.reload(); await page.wait_for_timeout(600)
    await page.evaluate("document.getElementById('lpP3').scrollIntoView({block: 'start'})"); await page.wait_for_timeout(1200)
    t.check(await page.evaluate("document.getElementById('lpP3Video').paused && document.getElementById('lpP3Play').getAttribute('aria-pressed') === 'true'"), 'video berputar otomatis padahal kurangi gerakan aktif')
    await page.click('#lpP3Play'); await page.wait_for_timeout(700)
    t.check(await page.evaluate("!document.getElementById('lpP3Video').paused"), 'tombol putar tidak bekerja saat kurangi gerakan aktif')
    await page.close()
    # HP: tanpa gulir menyamping, kartu Mulai terlihat
    page = await b.new_page(viewport={'width': 390, 'height': 844})
    page.errs = []; page.on('pageerror', lambda e: page.errs.append(str(e)))
    await page.add_init_script("try { localStorage.setItem('sr_autosave', 'off'); } catch (e) {}")
    await page.goto(URL); await page.wait_for_timeout(700)
    r = await page.evaluate("(() => { const e = document.getElementById('landing'); const sw = [...e.querySelectorAll('*')].filter(x => x.getBoundingClientRect().right > innerWidth + 1 && getComputedStyle(x).position !== 'fixed').map(x => x.className || x.tagName).slice(0, 5); return { over: e.scrollWidth > e.clientWidth + 1, sw }; })()")
    t.check(not r['over'], f'halaman depan di HP bergulir menyamping: {r["sw"]}')
    t.check(await page.locator('.lp-start [data-lp="dxf"]').is_visible(), 'tombol DXF tidak terlihat di HP')
    t.check(await page.evaluate("!document.getElementById('lpP3Video').getAttribute('src')"), 'video dimuat sebelum bagiannya terlihat (HP)')
    await page.evaluate("document.getElementById('lpP3').scrollIntoView({block: 'start'})"); await page.wait_for_timeout(1500)
    r = await page.evaluate("(() => { const v = document.getElementById('lpP3Video'), b = v.parentElement.getBoundingClientRect(); return [v.getAttribute('src'), v.poster.endsWith('_hp.jpg'), Math.round(b.width / b.height * 100) / 100, getComputedStyle(document.querySelector('.lp-p3lines')).display]; })()")
    t.check(r[0] == 'landing/bandung_presentasi3d_hp.mp4' and r[1] and r[2] == 1.33 and r[3] == 'none', f'video HP: {r}')
    t.check(not page.errs, 'galat konsol (HP): ' + '; '.join(page.errs[:3]))
    await page.close()

async def sc_emptyosm(b, t):
    """Layar sambutan: pilihan ke-4 Sisipkan peta dari OpenStreetMap (1.30.0) + kartu tidak tertutup toolbar."""
    page = await new_page(b)
    t.check(await page.locator('.emptybtns .btn').count() == 4, 'layar sambutan bukan 4 tombol')
    r = await page.evaluate("(() => { const t = document.querySelector('#toolbar').getBoundingClientRect(); return [...document.querySelectorAll('#goalGrid .goalopt')].some(x => { const g = x.getBoundingClientRect(); return g.right > t.left && g.left < t.right && g.top < t.bottom && g.bottom > t.top; }); })()")
    t.check(not r, 'kartu tujuan tertutup toolbar alat')
    await page.click('#emptyOsm'); await page.wait_for_timeout(400)
    t.check(await page.evaluate("!document.getElementById('osmModal').hidden"), 'tombol OSM di layar sambutan tidak membuka jendela OSM')
    await page.click('#osmClose'); await page.wait_for_timeout(200)
    await page.evaluate("i18nSet('en')"); await page.wait_for_timeout(200)
    t.check('Insert map from OpenStreetMap' in await page.inner_text('#emptyOsm'), 'tombol OSM tidak diterjemahkan')
    await page.evaluate("i18nSet('id')"); await page.wait_for_timeout(150)
    t.check(not page.errs, 'galat konsol: ' + '; '.join(page.errs[:3]))
    await page.close()

GOB_FGB = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'fixtures', 'gob_malioboro.fgb')
def gob_expect(bb, min_conf, fill):
    """jumlah bangunan Google tiruan (make_gob_fixture.py) yang kotak batasnya bersinggungan dengan bb [s,w,n,e]"""
    n_g1 = n_g2 = 0
    for i in range(-9, 9):
        for j in range(-8, 8):
            la0 = C_LAT + 0.001 + i * 0.002 + 0.0006; lo0 = C_LON + 0.00125 + j * 0.0025 + 0.0007
            hit = lambda x, y, dx, dy: not (x + dx < bb[1] or x > bb[3] or y + dy < bb[0] or y > bb[2])
            if hit(lo0 + 0.00002, la0 + 0.00002, 0.0008, 0.0007) and 0.80 >= min_conf: n_g1 += 1
            if hit(lo0 + 0.00095, la0 + 0.0001, 0.0005, 0.0005) and 0.68 >= min_conf: n_g2 += 1
    return (n_g2, n_g1) if fill else (n_g1 + n_g2, 0)
async def sc_gob(b, t):
    """1.25.0: bangunan Google Open Buildings (FlatGeobuf tiruan dengan indeks, HTTP Range), mode lengkapi/semua, confidence, atribusi."""
    page = await new_page(b)
    data = open(GOB_FGB, 'rb').read(); reqs = []
    async def h_fgb(route):
        rg = route.request.headers.get('range', ''); reqs.append((route.request.url, rg))
        m = re.match(r'bytes=(\d+)-(\d*)', rg)
        if not m: await route.fulfill(status=200, body=data, headers={'Access-Control-Allow-Origin': '*', 'Content-Type': 'application/octet-stream'}); return
        a = int(m.group(1)); z = min(int(m.group(2)) if m.group(2) else len(data) - 1, len(data) - 1)
        await route.fulfill(status=206, body=data[a:z + 1], headers={'Access-Control-Allow-Origin': '*', 'Access-Control-Expose-Headers': '*', 'Content-Type': 'application/octet-stream', 'Content-Range': f'bytes {a}-{z}/{len(data)}', 'Accept-Ranges': 'bytes'})
    await page.route(re.compile(r'https://data\.source\.coop/.*'), h_fgb)
    await page.click('#btnOsm'); await page.wait_for_timeout(300)
    await page.fill('#osmQ', 'Malioboro'); await page.click('#osmSearchBtn'); await page.wait_for_timeout(500)
    await page.click('#osmWChips button[data-w="1000"]'); await page.wait_for_timeout(100)
    # pilihan Google tersembunyi sampai dicentang; baris mode hanya bila bangunan OSM juga dicentang
    t.check(await page.evaluate("$('#gobOpts').hidden"), 'pilihan Google tampil sebelum dicentang')
    await page.check('#osmCats input[value="gob"]'); await page.wait_for_timeout(100)
    t.check(await page.evaluate("!$('#gobOpts').hidden && !$('#gobModeRow').hidden"), 'pilihan Google / mode tidak tampil')
    bb = await page.evaluate('osmAreaBBox()')
    await page.click('#osmGo'); await idle(page)
    r = await page.evaluate("(() => { const run = rpLastRun('osm'); const L = S.layers.find(l => l.name === 'GOOGLE_BANGUNAN'); return [!!L, L && L.role, L && L.segs.length / 4, run && run.gob, S.layers.some(l => l.name === 'OSM_BANGUNAN')]; })()")
    exp = gob_expect(bb, 0.65, True)
    g = r[3] or {}
    t.check(r[0] and r[1] == 'wall' and r[4], f'layer GOOGLE_BANGUNAN/OSM_BANGUNAN tidak ada {r[:3]}')
    t.check(g.get('n') == exp[0] and g.get('dropped') == exp[1] and g.get('mode') == 'fill' and g.get('iso') == 'IDN', f'mode lengkapi: {g} ≠ harapan (tetap, dibuang) {exp}')
    t.check(r[2] and r[2] >= 4 * exp[0] * 0.9, f'jumlah garis Google terlalu sedikit {r[2]} untuk {exp[0]} bangunan')
    t.check(all(rg.startswith('bytes=') for _, rg in reqs) and len(reqs) >= 2, f'berkas FlatGeobuf tidak dibaca per potongan (Range) {reqs[:3]}')
    t.note(f"lengkapi: {g.get('n')} bangunan Google, {g.get('dropped')} dibuang; {len(reqs)} permintaan Range")
    # atribusi: peta, parameter ekspor, laporan (+ rujukan), BACA_SAYA DXF
    at = await page.evaluate("basemapAttribution()")
    t.check('Google Open Buildings' in at and 'OpenStreetMap' in at, f'atribusi peta: {at}')
    pl = ' | '.join(await page.evaluate("exportParamLines('plan')"))
    t.check('Google Open Buildings' in pl and 'CC BY 4.0' in pl, 'parameter ekspor tanpa atribusi Google')
    rep = await page.evaluate("reportBuild(rpOpts(), {}, 'id')")
    t.check('Sirko' in rep and 'source.coop/vida' in rep and 'CC BY 4.0' in rep, 'laporan tanpa sumber/rujukan Google Open Buildings')
    rep_en = await page.evaluate("reportBuild(rpOpts(), {}, 'en')")
    t.check('Google Open Buildings v3 (Sirko et al., 2021' in rep_en, 'laporan EN tanpa kalimat Google')
    # mode "semua" + confidence ≥ 0,70, hanya Google (tanpa bangunan OSM) → layer baru menggantikan denah
    await page.click('#btnOsm'); await page.wait_for_timeout(300)
    await page.evaluate("document.querySelectorAll('#osmCats input').forEach(c => c.checked = ['major', 'gob'].includes(c.value)); gobSyncUI(); osmUpdateInfo(); $('#gobConf').value = '0.7'; 0")
    t.check(await page.evaluate("$('#gobModeRow').hidden"), 'baris mode tampil padahal bangunan OSM tidak dicentang')
    await page.click('#osmGo'); await page.wait_for_timeout(300)
    await page.click('#askBtns button:has-text("Ganti denah")'); await idle(page)
    g2 = await page.evaluate("rpLastRun('osm').gob")
    exp2 = gob_expect(bb, 0.70, False)
    t.check(g2 and g2['n'] == exp2[0] and g2['dropped'] == 0 and g2['mode'] == 'all' and abs(g2['minConf'] - 0.7) < 1e-9, f'confidence 0,70 tanpa OSM: {g2} ≠ {exp2}')
    t.check(await page.evaluate("!S.layers.some(l => l.name === 'OSM_BANGUNAN') && S.layers.some(l => l.name === 'GOOGLE_BANGUNAN')"), 'layer setelah ganti denah salah')
    # tidak ada bangunan Microsoft: total = G1 + G2 saja (diuji lewat jumlah di atas) dan cache dikosongkan
    t.check(await page.evaluate("GOB.cache.size === 0"), 'cache petak Google tidak dikosongkan')
    # area > 4 km + Google → dialog peringatan yang sama dengan bangunan OSM; "Unduh tanpa bangunan" melepas keduanya
    await page.click('#btnOsm'); await page.wait_for_timeout(300)
    await page.evaluate("document.querySelectorAll('#osmCats input').forEach(c => c.checked = ['major', 'gob'].includes(c.value)); gobSyncUI(); osmSetWidth(5000, false)")
    t.check('nge-lag atau hang' in await page.inner_text('#osmInfo'), 'peringatan > 4 km tidak tampil untuk bangunan Google')
    await page.click('#osmGo'); await page.wait_for_timeout(300)
    t.check('nge-lag atau hang' in await page.inner_text('#askBody'), 'dialog > 4 km tidak muncul untuk bangunan Google')
    await page.click('#askBtns button:has-text("Batal")'); await page.wait_for_timeout(200)
    await page.evaluate("osmClose()")
    # gagal jaringan → pesan jelas, tidak ada layer setengah jadi
    await page.unroute(re.compile(r'https://data\.source\.coop/.*'))
    await page.route(re.compile(r'https://data\.source\.coop/.*'), lambda r: r.abort())
    nl = await page.evaluate('S.layers.length')
    await page.click('#btnOsm'); await page.wait_for_timeout(300)
    await page.evaluate("document.querySelectorAll('#osmCats input').forEach(c => c.checked = c.value === 'gob'); gobSyncUI(); osmSetWidth(1000, false)")
    await page.click('#osmGo'); await page.wait_for_timeout(300)
    if await page.evaluate("!document.querySelector('#askModal').hidden"): await page.click('#askBtns button:has-text("Tambahkan sebagai layer baru")')
    await idle(page); await page.wait_for_timeout(300)
    msgs = ' | '.join(await page.evaluate("[...document.querySelectorAll('.toast')].map(x => x.innerText)"))
    t.check('bangunan Google gagal' in msgs and await page.evaluate('S.layers.length') == nl, f'galat unduh Google tidak dijelaskan / layer berubah: {msgs[-300:]}')
    page.errs = [e for e in page.errs if 'data.source.coop' not in e and 'Failed to fetch' not in e and 'ERR_FAILED' not in e]
    t.fail += page.errs; await page.close()

async def sc_netpanel(b, t):
    """1.25.0: panel Periksa & rapikan bisa dilipat, dipindah sisi, digeser, dan diingat"""
    page = await new_page(b)
    await page.evaluate("localStorage.removeItem('sr_netpanel')")
    await page.evaluate("loadSample('town')"); await page.wait_for_timeout(300)
    await page.evaluate("openStep('stepAxial')"); await page.click('#btnNetAx'); await page.wait_for_timeout(300)
    r0 = await page.evaluate("(() => { const r = $('#netPanel').getBoundingClientRect(); return [r.left, r.top, r.height, innerWidth]; })()")
    t.check(r0[0] > r0[3] / 2 and r0[2] > 300, f'posisi awal panel {r0}')
    # lipat: hanya kepala, isi tersembunyi; alat di belakangnya bisa diklik
    await page.click('#netFold'); await page.wait_for_timeout(150)
    r = await page.evaluate("(() => { const p = $('#netPanel'), r = p.getBoundingClientRect(); return [p.classList.contains('folded'), r.height, getComputedStyle(p.querySelector('.netbody')).display, JSON.parse(localStorage.getItem('sr_netpanel')).folded]; })()")
    t.check(r[0] and r[1] < 80 and r[2] == 'none' and r[3], f'lipat panel {r}')
    # buka lagi lewat tombol "Periksa jaringan" → otomatis terbuka
    await page.click('#btnNetAx'); await page.wait_for_timeout(200)
    t.check(not await page.evaluate("$('#netPanel').classList.contains('folded')"), 'panel tidak terbuka saat Periksa jaringan diklik')
    # pindah sisi
    await page.click('#netDock'); await page.wait_for_timeout(150)
    r = await page.evaluate("[$('#netPanel').getBoundingClientRect().left, JSON.parse(localStorage.getItem('sr_netpanel')).side]")
    t.check(r[0] < 40 and r[1] == 'left', f'pindah ke kiri {r}')
    # seret kepala panel ke kanan 300 px dan turun 50 px
    hb = await page.evaluate("(() => { const r = $('#netTitle').getBoundingClientRect(); return [r.right + 40, r.top + r.height / 2]; })()")
    await page.mouse.move(hb[0], hb[1]); await page.mouse.down(); await page.mouse.move(hb[0] + 150, hb[1] + 25, steps=4); await page.mouse.move(hb[0] + 300, hb[1] + 50, steps=4); await page.mouse.up()
    await page.wait_for_timeout(100)
    r = await page.evaluate("(() => { const r = $('#netPanel').getBoundingClientRect(); return [r.left, r.top, r.bottom <= innerHeight]; })()")
    t.check(abs(r[0] - 312) < 6 and r[2], f'seret panel {r}')
    # klik ganda kepala = kembali ke posisi sisi
    await page.mouse.dblclick(hb[0] + 300, hb[1] + 50); await page.wait_for_timeout(100)
    t.check(await page.evaluate("$('#netPanel').getBoundingClientRect().left") < 40, 'klik ganda tidak mengembalikan posisi')
    await page.click('#netDock'); await page.evaluate("localStorage.removeItem('sr_netpanel')")
    t.fail += page.errs; await page.close()


async def sc_selconn(b, t):
    """1.25.0: klik garis → "Garis ini saja" / "Semua yang tersambung"; info kelompok; sambungkan ke utama; hapus; undo"""
    page = await new_page(b)
    await page.evaluate("localStorage.removeItem('sr_selconn_pop')")
    # jaringan utama: huruf T bersimpul; kelompok terpisah: huruf L kecil, 4 m dari tengah garis utama
    await page.evaluate("""(() => { resetAll();
      const L1 = addLayer('JALAN', [-100, 0, 0, 0, 0, 0, 100, 0, 0, 0, 0, -100], 'axial');
      const L2 = addLayer('JALAN_B', [50, 4, 50, 40, 50, 40, 90, 40], 'axial');
      S.units = 'meter'; geometryChanged('all', true); zoomFit(); refreshAll(); })()""")
    await page.wait_for_timeout(300)
    await page.evaluate("setTool('select')")
    # 1. klik garis kelompok terpisah → pilihan kecil muncul
    await canvas_click(page, 50, 20)
    t.check(await page.locator('#selConnPop').count() == 1 and await page.evaluate("S.planSel.size") == 1, 'pilihan kecil tidak muncul setelah klik garis')
    await page.click('#selConnPop button[data-a="conn"]'); await page.wait_for_timeout(200)
    r = await page.evaluate("[S.planSel.size, SC.info && SC.info.isMain, SC.info && SC.info.nComps, SC.info && +SC.info.comps[0].gap.d.toFixed(3), $('#selConnPop') === null]")
    t.check(r == [2, False, 2, 4.0, True], f'pilih semua yang tersambung {r}')
    info = await page.inner_text('#selInfo')
    t.check('terpisah dari kelompok utama' in info and 'Sambungkan ke kelompok utama' in info, f'info kelompok tidak tampil: {info[:200]}')
    # 2. garis ini saja
    await page.click('#selOnlyThis'); await page.wait_for_timeout(100)
    t.check(await page.evaluate("S.planSel.size") == 1, 'garis ini saja tidak mengembalikan pilihan')
    # 3. sambungkan ke utama → satu kelompok
    await page.click('#selConnBtn'); await page.wait_for_timeout(150)
    await page.click('#selConnJoin'); await page.wait_for_timeout(200)
    r = await page.evaluate("(() => { const D = netCollect(); const R = Geo.netCheck(D.segs, netOpts(D, 'axial', 5)); return [R.comps.length, D.segs.length / 4]; })()")
    t.check(r == [1, 6], f'sambungkan ke utama {r}')
    # 4. undo
    await page.keyboard.press('Control+z'); await page.wait_for_timeout(150)
    r = await page.evaluate("(() => { const D = netCollect(); const R = Geo.netCheck(D.segs, netOpts(D, 'axial', 5)); return [R.comps.length, D.segs.length / 4]; })()")
    t.check(r == [2, 5], f'undo sambungan {r}')
    # 5. model As jalan: garis utama dipecah di titik sambung
    await canvas_click(page, 50, 20); await page.click('#selConnPop button[data-a="conn"]'); await page.wait_for_timeout(150)
    await page.select_option('#selConnModel', 'node'); await page.wait_for_timeout(150)
    await page.click('#selConnJoin'); await page.wait_for_timeout(200)
    r = await page.evaluate("(() => { const D = netCollect(); const R = Geo.netCheck(D.segs, netOpts(D, 'node', 5)); return [R.comps.length, D.segs.length / 4]; })()")
    t.check(r == [1, 7], f'sambungan model as jalan (garis utama dipecah) {r}')
    await page.keyboard.press('Control+z'); await page.wait_for_timeout(150)
    # 6. hapus kelompok
    await canvas_click(page, 70, 40); await page.click('#selConnPop button[data-a="conn"]'); await page.wait_for_timeout(150)
    await page.click('#selConnDel'); await page.wait_for_timeout(150)
    t.check(await page.evaluate("netCollect().segs.length / 4") == 3, 'hapus kelompok gagal')
    # 7. jangan tampilkan lagi
    await canvas_click(page, 0, -50)
    await page.click('#selConnPopOff'); await page.keyboard.press('Escape')
    await canvas_click(page, 0, -60)
    t.check(await page.locator('#selConnPop').count() == 0 and await page.evaluate("localStorage.getItem('sr_selconn_pop')") == 'off', 'pilihan kecil masih muncul setelah dimatikan')
    await page.evaluate("localStorage.removeItem('sr_selconn_pop')")
    t.fail += page.errs; await page.close()


async def sc_benchmark(b, t):
    page = await new_page(b)
    await page.evaluate("localStorage.removeItem('sr_bench_v1'); BN.rows = []; 0")
    # 0. kuartil tipe 7 (= QUARTILE.INC Excel, quantile() R)
    q = await page.evaluate("BN.stats([7, 1, 3, 10, 4])")
    t.check(q == {'n': 5, 'med': 4, 'q1': 3, 'q3': 7, 'min': 1, 'max': 10} and await page.evaluate("BN.quantile([1,2,3,4], 0.25)") == 1.75, f'kuartil {q}')
    # 1. peta dari berkas DXF; analisis biasa menampilkan "Selesai dalam X detik"
    await page.evaluate("(async () => { const x = await (await fetch('contoh/jaringan-jalan-axial.dxf')).text(); await openFile(new File([x], '=uji,peta.dxf')); })()"); await idle(page); await page.wait_for_timeout(500)
    await page.evaluate("$('#axChoiceMode').value = 'official'; (runAxial(), 0)"); await idle(page); await page.wait_for_timeout(400)
    t.check(re.search(r'Selesai dalam \d+,\d+ detik', await page.inner_text('#statusMsg')) is not None, 'pesan Selesai dalam X detik: ' + await page.inner_text('#statusMsg'))
    HASH = "(M) => [...M.attrs].map(([n, a]) => [n, Array.from(a, v => Number.isNaN(v) ? null : v)])"
    ref = await page.evaluate(f"({HASH})(S.axial)")
    # 2. penundaan yang diketahui di setiap tahap harus muncul di kolom yang tepat
    await page.evaluate("""(() => { window.__w = ms => { const z = performance.now(); while (performance.now() - z < ms); };
      const a = parsePlanText, g = Geo.axialGraph, r = refreshAll; window.__orig = [a, g, r];
      parsePlanText = (...x) => { if (BT.bench) __w(70); return a(...x); }; Geo.axialGraph = (...x) => { if (BT.bench) __w(110); return g(...x); }; refreshAll = () => { if (BT.bench) __w(90); return r(); };
      const el = document.getElementById('worker-src'); window.__src = el.textContent;
      el.textContent = el.textContent.replace("let rep = 0;", "let rep = 0; { const z = performance.now(); while (performance.now() - z < 50); }").replace("const res = task.run(ctx, m.from, m.to, progress);", "{ const z = performance.now(); while (performance.now() - z < 130); } const res = task.run(ctx, m.from, m.to, progress);");
      Pool.workers.forEach(w => w.terminate()); Pool.workers = []; Pool.url = null; })()""")
    await page.click('#btnBench'); await page.wait_for_selector('#benchModal:not([hidden])')
    t.check(await page.is_checked('[data-bnk=axial]') and await page.is_disabled('[data-bnk=vga]'), 'pilihan awal dialog')
    await page.fill('#bnReps', '3'); await page.uncheck('#bnMem')
    before = await page.evaluate(f"[({HASH})(S.axial), S.active, JSON.stringify(S.disp), S.runs.length]")
    await page.click('#bnRun'); await page.wait_for_function('!BN.running', timeout=60000)
    R = await page.evaluate('BN.rows')
    t.check([r['ulangan_ke'] for r in R] == [0, 1, 2, 3] and [r['pemanasan'] for r in R] == ['ya', 'tidak', 'tidak', 'tidak'] and all(r['status'] == 'selesai' for r in R), f'baris ulangan {[(r["ulangan_ke"], r["status"], r["pesan_error"]) for r in R]}')
    for r in R[1:]:
        for k, d in (('impor_ms', 70), ('graf_ms', 110), ('hitung_ms', 130), ('tampil_ms', 90), ('kirim_ms', 50)):
            t.check(d <= r[k] < d + 60, f'{k} = {r[k]}, seharusnya sedikit di atas {d}')
        s = sum(r[k] for k in ('impor_ms', 'graf_ms', 'hitung_ms', 'tampil_ms', 'kirim_ms', 'lain_ms'))
        t.check(abs(s - r['total_ms']) < 0.01 and 0 <= r['lain_ms'] < 40, f'jumlah tahap {s} vs total {r["total_ms"]}, lain {r["lain_ms"]}')
    t.note('tahap (ms) ' + '/'.join(str(round(R[1][k])) for k in ('impor_ms', 'graf_ms', 'hitung_ms', 'tampil_ms', 'kirim_ms')))
    after = await page.evaluate(f"[({HASH})(S.axial), S.active, JSON.stringify(S.disp), S.runs.length]")
    t.check(before == after and after[0] == ref, 'peta/hasil pengguna berubah oleh benchmark')
    # 3. CSV: 26 kolom, urutan tetap, nama berkas yang berawalan = dan berisi koma aman
    await page.click('#bnCsv'); await page.wait_for_timeout(150)
    dl = await page.evaluate("window.__dl.filter(d => /benchmark/.test(d[0]))"); csvt = await page.evaluate('BN.csv(BN.rows)')
    import csv as _csv
    C = list(_csv.reader(io.StringIO(csvt.lstrip('\ufeff'))))
    t.check(len(dl) == 1 and ','.join(C[0]) == 'run_id,waktu_iso,versi_aplikasi,nama_peta,jenis_analisis,radius,parameter,mode_kompatibilitas,jumlah_elemen,ulangan_ke,pemanasan,impor_ms,graf_ms,hitung_ms,tampil_ms,total_ms,memori_mb,status,pesan_error,peramban,sistem_operasi,jumlah_core,kirim_ms,lain_ms,hitung_cpu_ms,jumlah_worker', 'judul kolom CSV')
    t.check(len(C) == 5 and all(len(r) == 26 for r in C) and C[1][3] == "'=uji,peta.dxf" and C[1][16] == '' and 'peta_diubah=tidak' in C[1][6], f'isi CSV {C[1]}')
    # 4. gagal di ulangan ke-2: ulangan sebelumnya tetap ada, analisis lain tetap jalan
    await page.evaluate("[parsePlanText, Geo.axialGraph, refreshAll] = __orig; document.getElementById('worker-src').textContent = __src; Pool.workers.forEach(w => w.terminate()); Pool.workers = []; Pool.url = null; BN.rows = []; window.__n = 0; const g = Geo.axialGraph; Geo.axialGraph = (...x) => { if (BT.bench && ++__n === 3) throw new Error('galat uji'); return g(...x); }; window.__g = g; BN.cfg.kinds = ['axial', 'segmen']; BN.cfg.reps = 2; 0")
    await page.evaluate('BN.run()'); r = await page.evaluate("BN.rows.map(r => [r.jenis_analisis, r.ulangan_ke, r.status, r.pesan_error])")
    t.check([x[2] for x in r] == ['selesai', 'selesai', 'gagal', 'selesai', 'selesai', 'selesai'] and 'galat uji' in r[2][3], f'ulangan gagal {r}')
    # 5. dibatalkan di tengah hitungan
    await page.evaluate("Geo.axialGraph = __g; BN.rows = []; BN.cfg.kinds = ['axial']; BN.cfg.reps = 50; const o = BN.once; window.__o = o; let c = 0; BN.once = function (...a) { if (++c === 3) setTimeout(() => BN.cancel(), 0); return o.apply(this, a); }; 0")
    await page.evaluate('BN.run()'); r = await page.evaluate("[BN.rows.map(r => r.status), S.busy, BN.running, localStorage.getItem('sr_bench_v1').length > 10]")
    t.check(r[0][:2] == ['selesai', 'selesai'] and len(r[0]) <= 4 and r[1:] == [False, False, True], f'pembatalan {r}')
    # 6. tab tersembunyi → terganggu, tidak masuk ringkasan
    await page.evaluate("BN.once = __o; BN.rows = []; BN.cfg.reps = 1; Object.defineProperty(document, 'hidden', { configurable: true, get: () => true }); 0")
    await page.evaluate('BN.run()'); await page.evaluate('delete document.hidden; 0')
    t.check(await page.evaluate("[BN.rows.map(r => r.status), BN.valid(BN.rows).length]") == [['terganggu', 'terganggu'], 0], 'tab tersembunyi')
    # 7. semua analisis pada denah galeri: isi hasil ulangan = hasil analisis biasa; step depth dan agen memakai pilihan pengguna
    await page.evaluate("BN.close(); resetAll(); loadSample('gallery')"); await page.evaluate("changeGrid(1); fillAt(20, 12, true); $('#vgaIso').checked = true; $('#agSpeed').value = '0'; $('#agSteps').value = '500'; (runVGA(), 0)"); await idle(page); await page.wait_for_timeout(1300)
    await page.evaluate("S.sel.clear(); S.sel.add(40); (vgaStepDepth('metric'), 0)"); await idle(page); await page.wait_for_timeout(200)
    await page.evaluate("(startAgents(), 0)"); await page.wait_for_function('!S.agents'); await page.wait_for_timeout(500)
    msg = await page.inner_text('#statusMsg'); t.check('Selesai dalam' in msg and 'Hitungan agen saja' in msg, 'pesan agen: ' + msg)
    r = await page.evaluate("""(async () => { const ref = new Map([...S.vga.attrs].map(([n, a]) => [n, Array.from(a)])), bad = [], seen = []; const o = BN.row;
      BN.row = function (k, c, i, r) { for (const [n, a] of S.vga.attrs) { seen.push(n); const b = ref.get(n); if (!b || !b.every((v, j) => Object.is(v, a[j]))) bad.push(k + ':' + n); } return o.call(this, k, c, i, r); };
      BN.rows = []; BN.cfg.reps = 1; BN.cfg.step = 'vga:metric'; BN.cfg.kinds = ['vga', 'step_depth', 'agen']; BN.cfg.touched = true; BN.open(); await BN.run(); BN.row = o; return [bad, new Set(seen).size, BN.rows.map(r => [r.status, r.impor_ms, r.jumlah_worker, r.pesan_error]), [...S.sel]]; })()""")
    t.check(not r[0] and r[1] >= 24 and all(x[0] == 'selesai' and x[1] == '' for x in r[2]) and r[3] == [40], f'hasil di dalam benchmark {r}')
    # 8. bahasa Inggris + data tetap ada setelah halaman dimuat ulang
    await page.evaluate("BN.close(); i18nSet('en')"); await page.wait_for_timeout(200); await page.evaluate('BN.open()')
    x = await page.inner_text('#bnBox'); t.check('Quartile 1' in x and 'Computation' in x and 'Start benchmark' in x and 'Export CSV' in x, 'dialog EN')
    await page.evaluate("BN.close(); i18nSet('id')"); await page.reload(); await page.wait_for_timeout(500)
    t.check(await page.evaluate('BN.rows.length') == 6, 'data setelah muat ulang')
    t.fail += page.errs; await page.close()


async def sc_present3d(b, t):
    """1.27.0: Presentasi 3D — warna & nilai sama dengan peta 2D, jumlah, elevasi, gagal/ulang, proyek, PNG, EN"""
    page = await new_page(b)
    ready = "P3.open && P3.rn && !P3.fetching && Object.keys(P3.G).length > 0"
    # warna piksel WebGL di titik denah (dilihat tegak lurus dari atas), lapisan lain dimatikan
    PIX = """(only, pts) => { S.p3.gap = 0; S.p3.frame = false; for (const k of P3_LAYERS) S.p3.on[k] = k === only; p3Layout(); p3View('top'); P3.cam.updateMatrixWorld(); P3.rn.render(P3.scene, P3.cam);
      const c = document.createElement('canvas'), w = P3.rn.domElement.width, h = P3.rn.domElement.height; c.width = w; c.height = h; const g = c.getContext('2d'); g.drawImage(P3.rn.domElement, 0, 0);
      return pts.map(([x, y]) => { const q = p3Project((x - S.p3.cx) * P3.k, 1, -(y - S.p3.cy) * P3.k, w, h); return [...g.getImageData(Math.round(q[0]), Math.round(q[1]), 1, 1).data].slice(0, 3); }); }"""
    # 0. tanpa denah: ada penjelasan, mode tidak terbuka
    await page.evaluate("(p3Open(), 0)"); await page.wait_for_timeout(100)
    t.check(await page.evaluate("$('#p3Modal').hidden") and 'Buka denah' in await toast_last(page), 'tanpa denah')
    # 1. denah bangunan (tanpa posisi geografis) + VGA
    await page.evaluate("loadSample('gallery')"); await idle(page); await page.evaluate("changeGrid(1); fillAt(20, 12, true); (runVGA(), 0)"); await idle(page); await page.wait_for_timeout(300)
    ref = await page.evaluate("JSON.stringify([...S.vga.attrs].map(([n, a]) => [n, Array.from(a)]))")
    await page.click('#btnP3'); await page.wait_for_function(ready, timeout=30000); await page.wait_for_timeout(300)
    r = await page.evaluate("[S.p3.shape, S.p3.solid, P3.info.cells, S.vga.n, P3.pv.attr, S.disp.vga.attr, !!$('#p3Net'), $('#p3L_line').disabled, P3.terr]")
    t.check(r == ['square', False, r[3], r[3], r[5], r[5], False, True, None], f'denah galeri {r}')
    r = await page.evaluate("(P => { const M = S.vga, d = S.disp.vga, c = makeColorizer(M, d), v = M.attrs.get(d.attr), ids = [0, 37, 90, 150, M.n - 1]; return [P('vga', ids.map(i => [M.px[i], M.py[i]])), ids.map(i => { const k = 3 * c(v[i]); return [c.lut[k], c.lut[k + 1], c.lut[k + 2]]; })]; })(" + PIX + ")")
    t.check(all(abs(a - b) <= 1 for p, q in zip(*r) for a, b in zip(p, q)) and len({tuple(q) for q in r[1]}) > 2, f'warna sel VGA 3D vs 2D {r}')
    # ganti atribut lewat panel; hasil analisis tidak berubah; Esc menutup dan fokus kembali
    a2 = await page.evaluate("S.vga.attrNames.find(a => a !== P3.pv.attr)"); await page.select_option('#p3A_vga', 'vga|' + a2)
    t.check(await page.evaluate("P3.pv.attr") == a2 and await page.evaluate("JSON.stringify([...S.vga.attrs].map(([n, a]) => [n, Array.from(a)]))") == ref, 'ganti atribut / hasil berubah')
    await page.fill('#p3Size', 'abc'); await page.press('#p3Size', 'Tab'); t.check(await page.evaluate("S.p3.size > 0") and 'Isi angka' in await toast_last(page), 'ukuran salah')
    await page.focus('#p3Stage'); await page.keyboard.press('h'); t.check(not await page.is_visible('#p3Panel') and await page.is_visible('#p3Show'), 'pintasan H'); await page.keyboard.press('h')
    await page.keyboard.press('Escape'); t.check(not await page.is_visible('#p3Modal') and await page.evaluate("Object.keys(P3.G).length") == 0, 'Esc menutup')
    # 2. peta OSM tiruan: nama jalan & tinggi dari impor, pohon/tempat aktivitas/elevasi diunduh
    tile = Image.new('RGB', (256, 256)); tile.putdata([(128, 100 + x // 16, 0) for y in range(256) for x in range(256)]); bio = io.BytesIO(); tile.save(bio, 'PNG'); TILE = bio.getvalue()
    st = {'terr': 0, 'over': 0, 'fail': True}
    async def h_ter(route):
        st['terr'] += 1
        if st['fail']: await route.fulfill(status=503, body='', headers={'Access-Control-Allow-Origin': '*'})
        else: await route.fulfill(status=200, body=TILE, headers={'Content-Type': 'image/png', 'Access-Control-Allow-Origin': '*'})
    await page.route(re.compile(r'https://s3\.amazonaws\.com/elevation-tiles-prod/.*'), h_ter)
    def answer(q):
        s, w, n, e = query_bbox(q); els = []
        if '"natural"="tree"' in q:
            els += [{'type': 'node', 'id': 1 + i, 'lat': C_LAT + i * 1e-4, 'lon': C_LON, 'tags': {'natural': 'tree'}} for i in range(4)]
            els += [{'type': 'node', 'id': 50, 'lat': C_LAT, 'lon': C_LON + 1e-4, 'tags': {'amenity': 'cafe'}}, {'type': 'node', 'id': 51, 'lat': C_LAT, 'lon': C_LON, 'tags': {'amenity': 'bench'}}]
        for wy in world_select(q):
            g = dict(wy['tags']);
            if 'highway' in g: g['name'] = f"Jalan {wy['id']}"
            elif wy['id'] % 2: g['building:levels'] = '4'
            els.append({'type': 'way', 'id': wy['id'], 'tags': g, 'geometry': [{'lat': p['lat'], 'lon': p['lon']} for p in wy['nodes']]})
        return els
    async def h(route):
        st['over'] += 1; q = unquote_plus(parse_qs(route.request.post_data)['data'][0])
        await route.fulfill(status=200, body=json.dumps({'elements': answer(q)}), headers={'Content-Type': 'application/json', 'Access-Control-Allow-Origin': '*'})
    await page.unroute(is_overpass); await page.route(is_overpass, h)
    n0 = len(page.errs)
    await page.evaluate("resetAll(); osmOpen(); OP.center = [110.3658, -7.7926]; osmSetWidth(1200, true); for (const c of $$('#osmCats input')) c.checked = ['major', 'minor', 'building'].includes(c.value); (osmInsert(), 0)"); await idle(page); await page.wait_for_timeout(700)
    r = await page.evaluate("[S.osmX.roads.length > 5, S.osmX.h.length > 0, S.osmX.trees.length, S.osmX.areas.length]"); t.check(r == [True, True, 0, 0], f'data dari impor OSM {r}')
    await page.evaluate("$('#segRadii').value = 'n'; (runSeg(), 0)"); await idle(page); await page.wait_for_timeout(300)
    await page.evaluate("S.p3 = { size: 800 }; (p3Open(), 0)"); await page.wait_for_function(ready + " && P3.note !== ''", timeout=30000); await page.wait_for_timeout(300)
    x = await page.inner_text('#p3Note'); t.check('elevasi' in x and 'Coba lagi' in x and 'pohon' not in x, 'elevasi gagal → bisa diulang: ' + x)
    page.errs = page.errs[:n0] + [e for e in page.errs[n0:] if '503' not in e]   # 503 memang disengaja
    st['fail'] = False; o0 = st['over']; await page.click('#p3Note button'); await page.wait_for_function("!P3.fetching && P3.terr", timeout=15000)
    t.check(st['over'] == o0, 'data OSM yang sudah ada tidak diunduh lagi')
    # jumlah dihitung ulang dengan cara lain: bangunan = titik tengah kotak (dari data asal) di dalam lingkaran; segmen = jarak titik–ruas < R
    r = await page.evaluate("""(ctr => { const c = S.p3, R = c.size / 2; let nb = 0; for (const [lo, la] of ctr) { const q = Geo.lonLatToLocal(lo, la, S.geoRef.origin); if (Math.hypot(q[0] - c.cx, q[1] - c.cy) <= R) nb++; }
      const s = S.seg.segs; let ns = 0; for (let i = 0; i < s.length; i += 4) { const dx = s[i + 2] - s[i], dy = s[i + 3] - s[i + 1], t = Math.max(0, Math.min(1, ((c.cx - s[i]) * dx + (c.cy - s[i + 1]) * dy) / (dx * dx + dy * dy))); if (Math.hypot(s[i] + dx * t - c.cx, s[i + 1] + dy * t - c.cy) < R) ns++; }
      return [P3.info.walls, nb, P3.info.lines, ns, P3.info.trees, P3.info.pois, P3.info.known > 0 && P3.info.known < nb, P3.labels.length > 2]; })""", [[sum(p['lon'] for p in wy['nodes'][:4]) / 4, sum(p['lat'] for p in wy['nodes'][:4]) / 4] for wy in WORLD if 'building' in wy['tags']])
    t.check(r[0] == r[1] > 5 and r[2] == r[3] > 10 and r[4:] == [4, 1, True, True], f'jumlah di potongan {r}'); t.note(f'{r[0]} bangunan, {r[2]} segmen')
    # elevasi: tepi ubin tidak diuji, titik di tengah tangga warna = nilai ubin asli ±0,1 m
    r = await page.evaluate("""[-250, -40, 130, 300].map(dx => { const c = S.p3, l = Geo.localToLonLat(c.cx + dx, c.cy, S.geoRef.origin), p = Geo.terrPx(l[0], l[1], 14), i = ((p[0] - .5) % 256 + 256) % 256, f = i - Math.floor(i), v = k => 100 + Math.floor((k % 256) / 16); return [Geo.p3Sample(P3.terr, c.cx + dx, c.cy), v(Math.floor(i)) * (1 - f) + v(Math.floor(i) + 1) * f]; })""")
    t.check(sum(abs(a - b) <= 0.1 for a, b in r) >= 3 and all(abs(a - b) <= 1 for a, b in r), f'elevasi {r}')
    r = await page.evaluate("(P => { S.p3.ex = 0; p3Build(); const M = S.seg, a = P3.pl.attr, c = makeColorizer(M, Object.assign({}, S.disp.seg, { attr: a })), v = M.attrs.get(a), R = S.p3.size / 2, mid = i => [(M.segs[4 * i] + M.segs[4 * i + 2]) / 2, (M.segs[4 * i + 1] + M.segs[4 * i + 3]) / 2], ids = P3.info.lineIds.filter(i => c(v[i]) > 200 && Math.hypot(mid(i)[0] - S.p3.cx, mid(i)[1] - S.p3.cy) < R * .9).slice(0, 5); return [P('line', ids.map(mid)), ids.map(i => { const k = 3 * c(v[i]); return [c.lut[k], c.lut[k + 1], c.lut[k + 2]]; })]; })(" + PIX + ")")
    t.check(len(r[0]) > 1 and all(abs(a - b) <= 1 for p, q in zip(*r) for a, b in zip(p, q)), f'warna segmen 3D vs 2D {r}')
    # ponsel: panggung pendek tetap memuat model (tanpa ringkasan angka), panel bisa disembunyikan
    await page.set_viewport_size({'width': 390, 'height': 800}); await page.wait_for_timeout(300)
    r = await page.evaluate("(() => { const T = [], g = document.createElement('canvas').getContext('2d'); g.fillText = s => T.push(String(s)); const b = $('#p3Stage').getBoundingClientRect(); p3Overlay(g, b.width, b.height, 1); const a = T.join('|'); T.length = 0; p3Overlay(g, 1280, 720, 1); return [b.width <= 390, b.height < 520, a.includes('Pohon'), a.includes('OpenStreetMap'), T.join('|').includes('Pohon'), $('#p3Modal').scrollWidth <= 390 && $('#p3Panel').scrollWidth <= 390]; })()")
    t.check(r == [True, True, False, True, True, True], f'tampilan ponsel {r}'); await page.set_viewport_size({'width': 1440, 'height': 900}); await page.wait_for_timeout(200)
    # 3. PNG berisi gambar + parameter; tercatat di riwayat
    await page.evaluate("for (const k of P3_LAYERS) S.p3.on[k] = true; S.p3.gap = 150; S.p3.ex = 1.5; S.p3.title = 'Judul <b>uji</b>'; p3Build(); p3Render(); p3View('iso'); window.__png = null; window.download = (n, d) => { createImageBitmap(d).then(i => window.__png = [n, i.width, i.height, d.size]); }; 0")
    await page.select_option('#p3Res', '1920'); await page.click('#p3Png'); await page.wait_for_function('__png', timeout=15000); r = await page.evaluate("[...__png, S.runs[S.runs.length - 1].type, p3Params().join('|'), p3Sources().join('|')]")
    t.check(r[0].endswith('_presentasi3D.png') and r[1:3] == [1920, 1080] and r[3] > 40000 and r[4] == 'present3d' and 'SintaksRuang' in r[5] and 'elevasi × 1,5' in r[5] and 'OpenStreetMap' in r[6] and 'SRTM' in r[6], f'PNG {r}')
    # 4. proyek: pengaturan, elevasi, dan data pelengkap ikut tersimpan; proyek lama tetap terbuka
    await page.evaluate("p3Close(); window.__P = JSON.parse(JSON.stringify(projectObject())); 0"); n1 = dict(st)
    await page.evaluate("(loadProject(__P), 0)"); await idle(page); await page.evaluate("(p3Open(), 0)"); await page.wait_for_function(ready + " && P3.terr", timeout=20000)
    t.check(await page.evaluate("S.p3.title + S.p3.size + P3.info.trees") == 'Judul <b>uji</b>8004' and st == n1, 'proyek dibuka lagi tanpa mengunduh ulang')
    await page.evaluate("p3Close(); delete __P.p3; delete __P.osmX; (loadProject(__P), 0)"); await idle(page); t.check(await page.evaluate("S.p3 === null && S.osmX === null && S.layers.length > 1"), 'proyek lama tanpa data 3D')
    await page.evaluate("(loadProject(Object.assign({}, __P, { p3: { size: 'x', shape: 5, on: 3, terr: { N: 9 } }, osmX: { roads: 7, trees: ['a'] } })), 0)"); await idle(page)
    # 5. English
    await page.evaluate("i18nSet('en'); (p3Open(), 0)"); await page.wait_for_function(ready, timeout=20000); await page.wait_for_timeout(200)
    x = await page.inner_text('#p3Panel'); t.check('Layer spacing' in x and 'PNG picture' in x and 'Lapisan' not in x and 'Bangunan' not in x, 'panel EN')
    await page.evaluate("i18nSet('id')"); t.check('Jarak lapisan' in await page.inner_text('#p3Panel'), 'kembali ke ID')
    t.fail += page.errs; await page.close()


async def sc_banding(b, t):
    """Lembar perbandingan denah: Through Vision, nama & pemisah ruang, varian, SVG/PNG/CSV, proyek, laporan; proses denah → J-graph; EN."""
    page = await new_page(b)
    # 1. proses denah → J-graph pada contoh kantor (garis axial A–F)
    await page.evaluate("void loadSample('office'), 0"); await page.wait_for_timeout(500)
    if await page.evaluate("!$('#askModal').hidden"): await page.click('#askBtns .btn.primary')
    r = await page.evaluate("""(() => { const D = ppData(), W = segsByRole('wall'), L = D.lines; let hit = 0;
      const o = (a, b, c) => (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
      for (let i = 0; i < L.length; i += 4) for (let k = 0; k < W.length; k += 4) { const a = [L[i], L[i + 1]], b = [L[i + 2], L[i + 3]], c = [W[k], W[k + 1]], d = [W[k + 2], W[k + 3]]; if (o(a, b, c) * o(a, b, d) <= 0 && o(c, d, a) * o(c, d, b) <= 0) hit++; }
      return [D.edges.map(e => D.names[e.a] + D.names[e.b]).join(), hit]; })()""")
    t.check(r == ['AB,AC,BD,DE,EF', 0], f'contoh kantor: hubungan, garis menembus dinding {r}')
    await page.evaluate("ppOpen('ax')")
    for k in range(1, 6):
        await page.click(f'#ppTools [data-s="{k}"]'); x = await page.evaluate("[$('#ppFig').innerHTML.length, $('#ppText').innerText]")
        t.check(x[0] > 500 and len(x[1]) > 60 and 'NaN' not in x[0].__str__() + x[1], f'langkah {k}: {x}')
    await page.click('#ppFig g[data-n="5"] text >> nth=-1'); x = await page.inner_text('#ppText'); t.check('A → B → D → E → F' in x and '= 4 langkah' in x, f'rute terpendek: {x[-120:]}')
    await page.select_option('#ppRoot', '3'); x = await page.inner_text('#ppText'); t.check('Total Depth = 9' in x, f'akar D: {x[:300]}')
    await page.click('#ppTools [data-s="svg"]'); await page.click('#ppTools [data-s="png"]'); await page.wait_for_function("__dl.length >= 2 || document.querySelectorAll('.toast').length > 3", timeout=15000)
    await page.evaluate("ppClose()")
    # varian yang hanya punya garis axial
    await page.evaluate("$('#bdName').value = 'kantor'; bdSave(); 0")
    # 2. dua denah VGA dengan Through Vision, nama ruang, dan pemisah
    H = """async (o) => { const w = [], L = (...a) => w.push(...a), W = o.w;
      L(0,0,W,0, W,0,W,3.6, 0,0,0,7.2, 0,7.2,6.4,7.2, 6.4,7.2,6.4,3.6); if (W > 6.4) L(6.4,3.6,W,3.6);
      L(3.6,5.7,3.6,3.6, 3.6,5.7,4.2,5.7, 5,5.7,6.4,5.7, 3.6,3.6,6.4,3.6, 3.6,5.7,3.6,6, 3.6,6.9,3.6,7.2, o.k,3.6,o.k,2.2, o.k,1.3,o.k,0);
      resetAll(); addLayer('DINDING', w, 'wall'); zoomFit(); S.units = 'meter'; S.fileName = o.n + '.dxf'; changeGrid(0.2); fillAt(2, 2, true); $('#vgaThru').checked = true; await runVGA(); setNum('jgDoor', 1); jgRun(); return JG.R.k; }"""
    NM = """(o) => { for (const [x, y, n] of o.at) jgSetName(jgRoomAt(x, y), n); JG.rootPt = [5, 6.5]; jgCompute(); refreshAll(); $('#bdName').value = o.n; bdSave(); return JG.R.rooms.map(r => r.name).join(); }"""
    k = await page.evaluate('(' + H + ')', {'n': 'a1', 'w': 9.5, 'k': 6.4}); t.check(k == 4, f'ruang denah a1: {k}')
    t.check(await page.evaluate("S.vga.attrNames.includes('Through vision') && S.vga.attrs.get('Through vision').every(v => v >= 0) && Math.max(...S.vga.attrs.get('Through vision')) > 1000"), 'atribut Through vision')
    # pemisah: klik dua titik di peta; garis yang tidak melintasi ruang ditolak
    await page.evaluate("jgStartPick('split'); jgPickAt(1, 1); jgPickAt(2, 1); 0"); t.check(await page.evaluate("JG.R.k") == 4, 'pemisah pendek harus ditolak'); await page.keyboard.press('Escape')
    await page.evaluate("jgStartPick('split'); jgPickAt(3.6, 3.7); jgPickAt(3.6, -0.1); 0"); t.check(await page.evaluate("JG.R.k") == 5, 'ruang L terpisah menjadi dua')
    n = await page.evaluate('(' + NM + ')', {'n': 'a1', 'at': [[5, 6.5, 'H'], [5, 4.8, 'WC'], [1, 2, 'L'], [5, 1.8, 'K<b>'], [8, 1.8, 'B']]}); t.check(sorted(n.split(',')) == ['B', 'H', 'K<b>', 'L', 'WC'], f'nama ruang: {n}')
    P1 = json.loads(await page.evaluate("JSON.stringify(projectObject())"))
    await page.evaluate('(' + H + ')', {'n': 'c', 'w': 6.4, 'k': 3.6}); await page.evaluate('(' + NM + ')', {'n': 'c', 'at': [[5, 6.5, 'H'], [5, 4.8, 'WC'], [1, 2, 'L/B'], [5, 1.8, 'K']]})
    t.check(await page.evaluate("BD.list.map(v => v.name).join()") == 'kantor,a1,c', 'varian bertahan saat denah diganti')
    # 3. lembar
    await page.click('#bdShow') if await page.is_visible('#bdShow') else await page.evaluate('bdOpen()'); await page.wait_for_timeout(300)
    x = await page.evaluate("""(() => { const s = bdSVG(), d = new DOMParser().parseFromString(s, 'image/svg+xml'), v = BD.list[1], ra = bdGraph(v).G.ra, R = v.jg.rooms.map(r => r.name);
      return { err: d.querySelectorAll('parsererror').length, img: d.querySelectorAll('image').length, bad: /NaN|undefined|Infinity/.test(s), b: d.querySelectorAll('b').length, txt: d.documentElement.textContent, ra: Object.fromEntries(R.map((n, i) => [n, ra[i]])), fig: $('#bdFig svg') !== null }; })()""")
    t.check(x['err'] == 0 and not x['bad'] and x['b'] == 0 and x['img'] == 8 and x['fig'], f"SVG lembar: galat {x['err']}, NaN {x['bad']}, peta {x['img']} (harus 8)")
    # graf a1: WC–H–L–K–B (rantai): RA ujung = 1; tengah = 1/3; H dan K = 0,5
    t.check(all(abs(x['ra'][k] - v) < 1e-9 for k, v in {'WC': 1, 'H': 0.5, 'L': 1 / 3, 'K<b>': 0.5, 'B': 1}.items()), f"RA rantai 5 ruang: {x['ra']}")
    t.check('0,2 meter' in x['txt'] and 'radius n' in x['txt'] and 'Through Vision' in x['txt'], 'parameter analisis di lembar')
    csv = await page.evaluate("bdCSV()"); t.check('a1' in csv and 'WC' in csv and 'NaN' not in csv, 'CSV lembar')
    png = await page.evaluate("(async () => { const b = await svgToPNG(bdSVG(), 3); const i = await createImageBitmap(b instanceof Blob ? b : new Blob([b])); return [i.width, i.height]; })()"); t.check(png[0] > 1200 and png[1] > 2000, f'PNG lembar {png}')
    await page.evaluate("const s = $('#bdSide [data-row=thru]'); s.checked = false; s.dispatchEvent(new Event('change', { bubbles: true }))"); t.check(await page.evaluate("(bdSVG().match(/<image/g) || []).length") == 6, 'baris bisa disembunyikan')
    # EN
    await page.evaluate("i18nSet('en')"); await page.wait_for_timeout(300); x = await page.inner_text('#bdModal'); t.check('Plans (columns)' in x and 'Denah' not in x and 'Rentang' not in x and 'Keterangan' not in x, f'lembar EN: {[w for w in ("Denah", "Rentang", "Keterangan") if w in x]}')
    x = await page.evaluate("bdSVG()"); t.check('Denah' not in x and 'ruang' not in x.replace('sintaksruang', ''), 'gambar EN masih memuat teks Indonesia')
    await page.evaluate("$('#bdClose').click(); ppOpen('room'); PP.step = 5; ppRender()"); x = await page.inner_text('#ppModal'); t.check('Total Depth' in x and 'Kotak' not in x and 'Akar' not in x, 'proses EN'); await page.evaluate("ppClose(); i18nSet('id')")
    # 4. proyek: varian, nama, dan pemisah tersimpan; varian rusak dibuang; proyek lama tetap terbuka
    t.check(len(P1['variants']) == 2 and len(P1['jgraph']['splits']) == 1, 'proyek menyimpan varian dan pemisah')
    bad = json.loads(json.dumps(P1['variants'][1])); bad['id'] = 'x1'; bad['jg']['rooms'][0]['lx'] = '"><script>'; bad2 = json.loads(json.dumps(P1['variants'][1])); bad2['id'] = 'x2'; bad2['jg']['edges'] = [{'a': 0, 'b': 99}]; P1['variants'] += [bad, bad2, None, 5]
    await page.evaluate("BD.list = []; 0"); await page.evaluate("(P) => { void loadProject(P); return 0; }", P1); await idle(page); await page.wait_for_timeout(400)
    x = await page.evaluate("[BD.list.map(v => v.name).join(), JG.R && JG.R.k, JG.R && JG.R.rooms.map(r => r.name).sort().join()]"); t.check(x == ['kantor,a1', 5, 'B,H,K<b>,L,WC'], f'proyek dibuka lagi: {x}')
    for q in ('variants',): P1.pop(q)
    P1['jgraph'].pop('splits', None); P1['jgraph'].pop('names', None)
    await page.evaluate("(P) => { void loadProject(P); return 0; }", P1); await idle(page); await page.wait_for_timeout(300); t.check(await page.evaluate("JG.R && JG.R.k") == 4, 'proyek lama tanpa data 1.28 terbuka')
    # 5. laporan: rumus + validator independen Through Vision
    await page.evaluate('reportOpen()')
    for _ in range(300):
        await page.wait_for_timeout(200)
        if not await page.evaluate('S.busy') and await page.evaluate('(RP.html || "").length > 0'): break
    html = await page.evaluate('RP.html || ""'); t.check('VGAThroughVision' in html, 'rumus Through Vision di laporan')
    v = await page.evaluate("JSON.stringify((RP.val && RP.val.items || RP.val || []), (k, x) => ArrayBuffer.isView(x) ? 0 : x).slice(0, 200000)"); t.check('Through vision' in v or 'Through vision' in html, 'validator Through Vision')
    t.fail += page.errs; await page.close()



async def sc_fastvga(b, t):
    """1.29: graf visibilitas dengan penyisihan dinding + kernel WebAssembly = cara lama (sr_fast=off), semua kolom VGA."""
    page = await new_page(b)
    await page.evaluate("""(() => {
      let a = 11; const r = () => { a = (a * 16807) % 2147483647; return a / 2147483647; };
      const w = [0, 0, 260, 0, 260, 0, 260, 260, 260, 260, 0, 260, 0, 260, 0, 0];
      for (let bx = 12; bx + 50 <= 260; bx += 62) for (let by = 12; by + 50 <= 260; by += 62)
        for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) {
          if (r() < 0.2) continue;
          const m = 1 + r() * 2, x0 = bx + i * 50 / 3 + m, y0 = by + j * 50 / 3 + m, x1 = bx + (i + 1) * 50 / 3 - m, y1 = by + (j + 1) * 50 / 3 - m;
          w.push(x0, y0, x1, y0, x1, y0, x1, y1, x1, y1, x0, y1, x0, y1, x0, y0);
        }
      addLayer('KOTA_UJI', new Float64Array(w), 'wall'); refreshAll(); zoomFit && zoomFit();
    })()""")
    await page.wait_for_timeout(300)
    await page.evaluate("openStep('stepVGA')"); await page.fill('#gridSize', '2'); await page.click('#btnGrid'); await page.wait_for_timeout(300)
    await page.evaluate('fillAt(6, 6)'); await page.wait_for_timeout(600)
    await page.check('#vgaGlobal'); await page.check('#vgaLocal')
    if await page.evaluate("!!document.querySelector('#vgaIso')"): await page.uncheck('#vgaIso')
    async def run(slow):
        await page.evaluate("localStorage.setItem('sr_fast', '%s'); S.vga.matrix = null; S.vga.wmem = null" % ('off' if slow else 'on'))
        t0 = await page.evaluate('performance.now()')
        await page.evaluate('setTimeout(runVGA, 0)'); await page.wait_for_timeout(400)
        if await page.evaluate("!!document.querySelector('#askModal:not([hidden])')"): await page.click('#askBtns .btn.primary')
        await idle(page)
        dt = (await page.evaluate('performance.now()') - t0) / 1000
        info = await page.evaluate("({ n: S.vga.n, wmem: !!S.vga.wmem, iso: self.crossOriginIsolated === true })")
        vals = await page.evaluate("""(() => { const o = {}; for (const k of S.vga.attrNames) { const a = S.vga.attrs.get(k); if (a) o[k] = Array.from(a, v => Number.isNaN(v) ? 'NaN' : v); } return o; })()""")
        return dt, info, vals
    tf, inf, vf = await run(False)
    ts, ins, vs = await run(True)
    await page.evaluate("localStorage.removeItem('sr_fast')")
    t.check(inf['n'] > 3000, f"sel terlalu sedikit {inf['n']}")
    t.check(sorted(vf.keys()) == sorted(vs.keys()) and len(vf) >= 12, f'kolom berbeda {sorted(vf)} vs {sorted(vs)}')
    bad = [k for k in vf if vf[k] != vs.get(k)]
    t.check(not bad, f'nilai berbeda antara cepat dan cara lama: {bad[:5]}')
    if inf['iso']: t.check(inf['wmem'], 'memori WebAssembly bersama tidak dipakai padahal crossOriginIsolated')
    t.note(f"{inf['n']} sel, isolasi={inf['iso']}, memori WASM bersama={inf['wmem']}: cepat {tf:.1f} s, cara lama {ts:.1f} s, {len(vf)} kolom identik")
    t.fail += page.errs; await page.close()


async def sc_vgafloors(b, t):
    """1.29: bangunan dua lantai (gabung tangga), VGA metrik & sudut, step depth, verifikasi laporan, simpan/buka proyek."""
    page = await new_page(b)
    await page.evaluate("""(() => {
      const mk = ox => [ox,0,ox+16,0, ox+16,0,ox+16,12, ox+16,12,ox,12, ox,12,ox,0, ox+6,0,ox+6,7, ox+10,12,ox+10,5, ox+3,9,ox+5,9];
      addLayer('DUA_LANTAI', new Float64Array(mk(0).concat(mk(20))), 'wall'); refreshAll();
    })()""")
    await page.evaluate("openStep('stepVGA')"); await page.fill('#gridSize', '0,8'); await page.click('#btnGrid'); await page.wait_for_timeout(300)
    await page.evaluate('fillAt(1.5, 1.5)'); await page.wait_for_timeout(300); await page.evaluate('fillAt(21.5, 1.5)'); await page.wait_for_timeout(400)
    # gabung dua tangga lewat alat
    await page.evaluate("setTool('vmerge'); vmClick(1.5, 1.5); vmClick(21.5, 1.5); vmClick(14.5, 10.5); vmClick(34.5, 10.5); setTool('select')")
    t.check(await page.evaluate('S.vgaMerges.length') == 2, 'pasangan gabung tidak tersimpan')
    t.check('2' in await page.evaluate("$('#vmInfo').textContent"), 'info jumlah pasangan tidak tampil')
    await page.evaluate("$('#vgaGlobal').checked = true; $('#vgaLocal').checked = true; $('#vgaIso').checked = false; $('#vgaThru').checked = false; $('#vgaMetric').checked = true; $('#vgaAngular').checked = true")
    await page.evaluate('setTimeout(runVGA, 0)'); await page.wait_for_timeout(500)
    if await page.evaluate("!$('#askModal').hidden"): await page.click('#askBtns .btn.primary')
    await idle(page)
    names = await page.evaluate('S.vga.attrNames')
    for c in ['Metric Mean Shortest-Path Distance', 'Metric Mean Shortest-Path Angle', 'Metric Mean Straight-Line Distance', 'Metric Node Count', 'Angular Mean Depth', 'Angular Total Depth', 'Angular Node Count', 'Visual Integration [HH]']:
        t.check(c in names, f'kolom {c} tidak ada')
    # dengan gabungan, semua sel kedua lantai saling terjangkau (Node Count = n − 1 sel pasangan yang terserap tidak dihitung)
    nc = await page.evaluate("(() => { const a = S.vga.attrs.get('Visual Node Count'); return [Math.min(...a), Math.max(...a), S.vga.n]; })()")
    t.check(nc[1] >= nc[2] - 2 and nc[0] > nc[2] / 2, f'gabung lantai tidak menyambung kedua lantai: {nc}')
    run = await page.evaluate("rpLastRun('vga')")
    t.check(run.get('mergeUsed') == 2 and run.get('metric') and run.get('angular'), f'log VGA tanpa info gabung/metrik: {run}')
    # step depth visual dari tangga lantai 1: pasangan di lantai 2 = langkah 0
    sd = await page.evaluate("(() => { S.sel.clear(); S.sel.add(S.vga.cellIdx[cellAt(1.5, 1.5)]); return 1; })()")
    await page.evaluate("vgaStepDepth('visual')"); await idle(page)
    dv = await page.evaluate("S.vga.attrs.get('Visual Step Depth')[S.vga.cellIdx[cellAt(21.5, 1.5)]]")
    t.check(dv == 0, f'pasangan gabung bukan langkah 0 (= {dv})')
    await page.evaluate("vgaStepDepth('metric')"); await idle(page)
    dm = await page.evaluate("S.vga.attrs.get('Metric Step Shortest-Path Length')[S.vga.cellIdx[cellAt(21.5, 1.5)]]")
    t.check(dm == 0, f'jarak metrik ke pasangan gabung bukan 0 (= {dm})')
    await page.evaluate("vgaStepDepth('angular')"); await idle(page)
    t.check(await page.evaluate("S.vga.attrs.has('Angular Step Depth')"), 'Angular Step Depth tidak ada')
    # laporan: verifikasi ulang tanpa merah, ada perbandingan eksak metrik
    await page.evaluate("RP.html = ''; reportOpen()")
    for _ in range(600):
        await page.wait_for_timeout(200)
        if not await page.evaluate('S.busy') and await page.evaluate('(RP.html || "").length > 0'): break
    await page.wait_for_timeout(500)
    rep = await page.evaluate("""(() => { const d = document.querySelector('#rpFrame').contentDocument, tx = d.body.innerText;
      return { vbad: d.querySelectorAll('.vbad').length, met: /Metric Mean Shortest-Path Distance/.test(tx), ang: /Angular Mean Depth/.test(tx), merge: /pasangan gabung lantai|Gabung lantai/.test(tx),
        cmp: (VAL.last && VAL.last.vga ? VAL.last.vga.comps : []).filter(c => /Metric|Angular/.test(c.label)).map(c => [c.label, c.group, c.allIdent, c.n]) }; })()""")
    t.check(rep['vbad'] == 0, f"verifikasi ulang merah: {rep['vbad']}")
    t.check(rep['met'] and rep['ang'] and rep['merge'], f'laporan tanpa metrik/sudut/gabung: {rep}')
    impl = [c for c in rep['cmp'] if c[1] == 'impl']
    t.check(len(impl) >= 7 and all(c[2] for c in impl), f'validator metrik/sudut tidak identik: {impl}')
    await page.evaluate("reportClose && reportClose()")
    # tanpa gabungan: pembanding jalur metrik eksak muncul
    await page.evaluate("vmClear(); $('#vgaAngular').checked = false; setTimeout(runVGA, 0)"); await page.wait_for_timeout(500)
    if await page.evaluate("!$('#askModal').hidden"): await page.click('#askBtns .btn.primary')
    await idle(page)
    await page.evaluate("RP.html = ''; reportOpen()")
    for _ in range(600):
        await page.wait_for_timeout(200)
        if not await page.evaluate('S.busy') and await page.evaluate('(RP.html || "").length > 0'): break
    ex = await page.evaluate("(VAL.last && VAL.last.vga ? VAL.last.vga.comps : []).filter(c => c.group === 'exact' && /Metric/.test(c.label)).map(c => [c.mape, c.maxPct, c.r2])")
    t.check(len(ex) == 1 and ex[0][1] < 5, f'pembanding jalur metrik eksak tidak ada/terlalu jauh: {ex}')
    await page.evaluate("reportClose && reportClose()")
    await page.evaluate("S.vgaMerges = [{x1: 1.5, y1: 1.5, x2: 21.5, y2: 1.5}, {x1: 14.5, y1: 10.5, x2: 34.5, y2: 10.5}]")
    # simpan & buka proyek
    txt = await page.evaluate("JSON.stringify(projectObject())")
    await page.evaluate("resetAll(); refreshAll()")
    t.check(await page.evaluate('S.vgaMerges.length') == 0, 'resetAll tidak menghapus gabungan')
    await page.evaluate("(async t => { await loadProject(JSON.parse(t)); })(%s)" % json.dumps(txt)); await page.wait_for_timeout(800)
    t.check(await page.evaluate('S.vgaMerges.length') == 2, 'gabungan tidak ikut tersimpan di proyek')
    t.note(f"{nc[2]} sel dua lantai, Node Count {nc[0]}–{nc[1]}, {len(impl)} ukuran metrik/sudut identik dengan validator")
    t.fail += page.errs; await page.close()


async def sc_convex(b, t):
    """1.29: convex map otomatis (fewest & fattest) dari ruang VGA, J-graph, verifikasi laporan, simpan/buka proyek."""
    page = await new_page(b)
    await page.evaluate("""(() => {   // rumah: ruang L besar + koridor + kamar berpintu 0,9 m
      const w = [0,0,20,0, 20,0,20,14, 20,14,0,14, 0,14,0,0, 0,8,4.5,8, 5.4,8,12,8, 12,8,12,14, 8,0,8,3.5, 8,4.4,8,8, 14,0,14,5, 14,5.9,14,8, 14,8,20,8];
      addLayer('RUMAH', new Float64Array(w), 'wall'); refreshAll();
    })()""")
    await page.evaluate("openStep('stepVGA')"); await page.fill('#gridSize', '0,5'); await page.click('#btnGrid'); await page.wait_for_timeout(300)
    for x, y in [(1, 1), (10, 1), (16, 1), (16, 12), (3, 12), (9, 11)]:
        await page.evaluate(f'fillAt({x}, {y})'); await page.wait_for_timeout(150)
    await page.evaluate("$('#vgaGlobal').checked = true; $('#vgaLocal').checked = false; $('#vgaIso').checked = false; $('#vgaMetric').checked = false; $('#vgaAngular').checked = false")
    await page.evaluate('setTimeout(runVGA, 0)'); await page.wait_for_timeout(500)
    if await page.evaluate("!$('#askModal').hidden"): await page.click('#askBtns .btn.primary')
    await idle(page)
    await page.evaluate("jgRun()"); await page.wait_for_timeout(300)
    k0 = await page.evaluate('JG.R.k')
    await page.check('#jgConvex'); await page.wait_for_timeout(400)
    st = await page.evaluate("({ k: JG.R.k, cuts: JG.R0.cuts.length, conv: JG.R.rooms.map(r => r.conv), info: $('#jgInfo').textContent })")
    t.check(st['k'] > k0 and st['cuts'] >= 1, f'convex map tidak memotong ruang L: {k0} → {st}')
    t.check(all(c >= 0.93 for c in st['conv']), f"ada ruang belum cembung: {st['conv']}")
    t.check('convex' in st['info'], f"info tidak menyebut convex map: {st['info']}")
    await page.evaluate("JG.rootPt = [1, 1]; jgCompute(); refreshAll()")
    await page.evaluate("RP.html = ''; reportOpen()")
    for _ in range(600):
        await page.wait_for_timeout(200)
        if not await page.evaluate('S.busy') and await page.evaluate('(RP.html || "").length > 0'): break
    await page.wait_for_timeout(400)
    rep = await page.evaluate("""(() => { const d = document.querySelector('#rpFrame').contentDocument, tx = d.body.innerText, jg = VAL.last && VAL.last.jg;
      return { vbad: d.querySelectorAll('.vbad').length, cm: /Convex map/.test(tx) && /NP-hard/.test(tx), checks: jg ? jg.checks.filter(c => /Convex map/.test(c.title)).map(c => [c.title, c.ok]) : [] }; })()""")
    t.check(rep['vbad'] == 0, f"verifikasi ulang merah: {rep['vbad']}")
    t.check(rep['cm'], 'laporan tidak menjelaskan convex map')
    t.check(len(rep['checks']) == 4 and all(c[1] for c in rep['checks']), f"pemeriksaan convex map gagal: {rep['checks']}")
    await page.evaluate("reportClose && reportClose()")
    txt = await page.evaluate("JSON.stringify(projectObject())")
    t.check('"convex":true' in txt, 'pilihan convex map tidak tersimpan di proyek')
    await page.uncheck('#jgConvex'); await page.wait_for_timeout(300)
    t.check(await page.evaluate('JG.R.k') == k0, 'mematikan convex map tidak mengembalikan ruang semula')
    t.note(f"{k0} ruang → {st['k']} ruang cembung, {st['cuts']} potong, kecembungan min {min(st['conv']):.3f}")
    t.fail += page.errs; await page.close()


async def sc_allline(b, t):
    """1.29: all-line map + fewest-line map dari dinding (klik benih), analisis axial, verifikasi laporan."""
    page = await new_page(b)
    await page.evaluate("""(() => {
      const box = (x0, y0, x1, y1) => [x0,y0,x1,y0, x1,y0,x1,y1, x1,y1,x0,y1, x0,y1,x0,y0];
      const w = [].concat(box(0,0,60,60), box(8,8,24,22), box(32,6,52,20), box(10,32,26,52), box(36,30,50,50));
      addLayer('BLOK', new Float64Array(w), 'wall'); refreshAll();
    })()""")
    await page.evaluate("openStep('stepAxial')"); await page.click('#btnAllLine'); await page.wait_for_timeout(200)
    t.check(await page.evaluate("S.tool") == 'allline', 'alat all-line tidak aktif')
    await page.evaluate("alClick(2, 2)"); await page.wait_for_timeout(300); await idle(page)
    st = await page.evaluate("({ names: S.layers.map(l => l.name + ':' + l.role), last: AL.last ? [AL.last.nAll, AL.last.nS, AL.last.nM] : null })")
    t.check(st['last'] and st['last'][0] > st['last'][2] > 0, f'all-line/fewest-line tidak terbentuk: {st}')
    t.check('FEWEST-LINE (MINIMAL):axial' in st['names'] and 'ALL-LINE MAP:ignore' in st['names'], f"peran layer salah: {st['names']}")
    await page.evaluate("$('#axChoice').checked = true; $('#axFull').checked = true; setTimeout(runAxial, 0)"); await page.wait_for_timeout(400)
    if await page.evaluate("!$('#askModal').hidden"): await page.click('#askBtns .btn.primary')
    await idle(page)
    t.check(await page.evaluate("!!S.axial && S.axial.N") == st['last'][2], 'analisis axial tidak memakai fewest-line (minimal)')
    await page.select_option('#alUse', 'subsets'); await page.wait_for_timeout(300)
    t.check('FEWEST-LINE (SUBSETS):axial' in await page.evaluate("S.layers.map(l => l.name + ':' + l.role)"), 'pilihan peta subsets tidak diterapkan')
    await page.select_option('#alUse', 'minimal'); await page.wait_for_timeout(200)
    await page.evaluate("setTimeout(runAxial, 0)"); await page.wait_for_timeout(400)
    if await page.evaluate("!$('#askModal').hidden"): await page.click('#askBtns .btn.primary')
    await idle(page)
    await page.evaluate("RP.html = ''; reportOpen()")
    for _ in range(600):
        await page.wait_for_timeout(200)
        if not await page.evaluate('S.busy') and await page.evaluate('(RP.html || "").length > 0'): break
    await page.wait_for_timeout(400)
    rep = await page.evaluate("""(() => { const d = document.querySelector('#rpFrame').contentDocument, tx = d.body.innerText, a = VAL.last && VAL.last.allline;
      return { vbad: d.querySelectorAll('.vbad').length, m: /Turner, Penn/.test(tx) && /fewest-line/.test(tx), checks: a ? a.checks.map(c => [c.title, c.ok]) : [] }; })()""")
    t.check(rep['vbad'] == 0, f"verifikasi ulang merah: {rep['vbad']}")
    t.check(rep['m'], 'laporan tidak menjelaskan all-line map')
    t.check(len(rep['checks']) == 6 and all(c[1] for c in rep['checks']), f"pemeriksaan all-line gagal: {rep['checks']}")
    penn = await page.evaluate("(VAL.last.axial ? VAL.last.axial.comps : []).filter(c => /RA \\[Penn\\]/.test(c.label)).map(c => [c.label, c.allIdent, c.n])")
    t.check(len(penn) >= 1 and all(c[1] for c in penn), f'RA [Penn] tidak identik dengan validator: {penn}')
    await page.evaluate("reportClose && reportClose()")
    await page.click('#btnAllLineBack'); await page.wait_for_timeout(200)
    t.note(f"all-line {st['last'][0]} → subsets {st['last'][1]} → minimal {st['last'][2]} garis")
    t.fail += page.errs; await page.close()


async def sc_valA4(b, t):
    """1.29 (A4): validator baru — tulip berbobot & choice berradius, segmen topologis/metrik, uji ulang agen."""
    page = await new_page(b)
    await page.evaluate("loadSample('town')"); await page.wait_for_timeout(700)
    if await page.evaluate("!$('#askModal').hidden"): await page.click('#askBtns .btn.primary')
    await page.evaluate("openStep('stepSeg')")
    res = {}
    for at, extra in [('tulip', "$('#segWeighted').checked = true; $('#segWeighted').onchange && $('#segWeighted').onchange(); $('#segRadii').value = 'n,400'; $('#segChoice').checked = true;"),
                      ('topological', "$('#segRadii').value = 'n,300';"), ('metric', "$('#segRadii').value = 'n,300';")]:
        await page.evaluate(f"$('#segType').value = '{at}'; $('#segType').onchange && $('#segType').onchange(); {extra} setTimeout(runSeg, 0)")
        await page.wait_for_timeout(500)
        if await page.evaluate("!$('#askModal').hidden"): await page.click('#askBtns .btn.primary')
        await idle(page)
        V = await page.evaluate("(async () => { const r = await valSeg(30); return r ? r.comps.map(c => [c.label, c.group, c.allIdent || c.allWithin, c.n]) : null; })()")
        res[at] = V
        t.check(V is not None and len(V) > 0, f'{at}: validator segmen kosong')
        if V:
            bad = [c for c in V if c[1] == 'impl' and not c[2]]
            t.check(not bad, f'{at}: ukuran tidak sesuai validator: {bad[:4]}')
    names = [c[0] for c in res.get('tulip') or []]
    t.check(any('Wgt' in n for n in names) and any('Choice R' in n or 'Choice' in n and 'R' in n for n in names), f'tulip: kolom berbobot/choice berradius tidak divalidasi: {names}')
    t.check(any('Choice [SLW]' in c[0] for c in res.get('topological') or []), 'topologis: Choice [SLW] tidak divalidasi')
    # agen: uji ulang stokastik
    await later(page, "loadSample('gallery')"); await ask_ok(page, 600)
    await page.evaluate("openStep('stepVGA')"); await page.fill('#gridSize', '1'); await page.click('#btnGrid'); await page.wait_for_timeout(300)
    await page.evaluate('fillAt(20,12)'); await page.wait_for_timeout(300)
    await page.evaluate("$('#vgaGlobal').checked = true; $('#vgaLocal').checked = false; $('#vgaIso').checked = false; $('#vgaMetric').checked = false; $('#vgaAngular').checked = false; setTimeout(runVGA, 0)"); await page.wait_for_timeout(400)
    if await page.evaluate("!$('#askModal').hidden"): await page.click('#askBtns .btn.primary')
    await idle(page)
    await page.evaluate("openStep('stepAgent')"); await page.fill('#agSteps', '600'); await page.select_option('#agSpeed', '0')
    await page.click('#btnAgents')
    for _ in range(200):
        await page.wait_for_timeout(150)
        if not await page.evaluate('!!S.agents'): break
    await page.fill('#agReps', '6'); await page.evaluate("setTimeout(agentReplicate, 0)"); await page.wait_for_timeout(300); await idle(page)
    ar = await page.evaluate("AR.last ? { N: AR.last.N, r: AR.last.r, rSB: AR.last.rSB, repro: AR.last.repro, cols: ['Gate Counts Mean', 'Gate Counts SD', 'Gate Counts CV'].every(c => S.vga.attrs.has(c)) } : null")
    t.check(ar and ar['N'] == 6 and ar['cols'], f'uji ulang agen gagal: {ar}')
    t.check(ar and ar['repro'] and ar['repro']['diff'] == 0, f'benih standar tidak reprodusibel: {ar}')
    va = await page.evaluate("(async () => { const r = await valAgents(); return r ? r.checks.map(c => [c.title, c.ok]) : null; })()")
    t.check(va and any('Reprodusibilitas' in c[0] and c[1] for c in va), f'pemeriksaan agen di laporan: {va}')
    t.note(f"tulip {len(res.get('tulip') or [])}, topologis {len(res.get('topological') or [])}, metrik {len(res.get('metric') or [])} kolom identik; agen 6×: r_SB {ar['rSB']:.3f}" if ar else 'agen gagal')
    t.fail += page.errs; await page.close()

SCENARIOS = [('Asap: menu, (i), bantuan, tooltip', sc_smoke), ('VGA cepat (penyisihan dinding + WebAssembly) = cara lama', sc_fastvga), ('Bangunan bertingkat: gabung lantai, VGA metrik & sudut', sc_vgafloors), ('Convex map otomatis + J-graph', sc_convex), ('All-line map + fewest-line map', sc_allline), ('Validator baru A4 (berbobot, topologis/metrik, agen)', sc_valA4), ('Tutorial bangunan (VGA, isovist, agen, ekspor)', sc_building),
             ('Tutorial kota (unlink, axial, segmen, rumus, kolom)', sc_urban), ('UPM 10 tahap + desain usulan', sc_upm),
             ('Peta OSM + halte (tiruan)', sc_osm), ('Server OSM cadangan (pindah server, pecah petak, API, sibuk, offline, batal)', sc_failover), ('Pemandu (3 tur)', sc_tours), ('Kasus tepi & pesan galat', sc_edge),
             ('Bahasa ID/EN', sc_lang), ('Laporan A4 (ID & EN)', sc_report), ('Notifikasi pembaruan + Refresh', sc_update),
             ('Mulai di sini (pilih analisis, kartu tujuan)', sc_start), ('Halaman depan (landing page)', sc_landing), ('Layar sambutan: tombol OSM', sc_emptyosm), ('Animasi isovist (jalur, putar, CSV, GIF, proyek, laporan)', sc_isoanim),
             ('GIF jalur panjang (batas bingkai, batal)', sc_isogif_long), ('Tentang & info perangkat', sc_about),
             ('Layer analisis + gabung potongan as jalan', sc_anlayers),
             ('J-graph kedalaman ruang + saran setelah VGA', sc_jgraph),
             ('Ubah jalur isovist (seret, sisip, hapus, perbaiki)', sc_isoedit),
             ('Properti isovist cepat: perkiraan, peringatan, validasi, OSM', sc_isospeed),
             ('Verifikasi ulang perhitungan di laporan (validator independen)', sc_recheck),
             ('Ekspor untuk publikasi (parameter, SVG, scatter)', sc_export),
             ('Periksa & rapikan jaringan (celah, jembatan, undo, laporan)', sc_netcheck),
             ('Saran gabung titik semu (oranye, simpangan)', sc_netmerge),
             ('Panel periksa jaringan: lipat, pindah sisi, geser', sc_netpanel),
             ('Pilih garis tersambung (pilihan kecil, sambungkan, hapus, undo)', sc_selconn),
             ('Peta satelit + garis sirkulasi tambahan (snap, belah, segmen, undo, laporan)', sc_sirkulasi),
             ('Log aplikasi (durasi, jeda layar, ditolak, ekspor, laporan)', sc_log),
             ('Benchmark durasi (tahap, CSV, gagal, batal, tersembunyi, EN)', sc_benchmark),
             ('Ganti jenis/layer garis dari panel Terpilih', sc_relayer),
             ('Koordinat lokasi penelitian di laporan (otomatis, manual, UTM, peta lokasi)', sc_lokasi),
             ('Jelaskan nilai ini + simpan otomatis', sc_explain),
             ('Bantuan → Validasi dengan depthmapX (uji ulang, CSV pengguna)', sc_validasi),
             ('Unduh OSM bertahap (petak 2 km, peringatan bangunan, lanjutkan)', sc_osm_tiles),
             ('Ekspor gambar dasar untuk depthmapX (ZIP DXF)', sc_dxf_depthmap),
             ('Laporan: peta lokasi bertingkat + citra satelit', sc_locmaps),
             ('Zoom berdampingan + lengkapi peta OSM', sc_zoom_extend),
             ('Bantuan → Kuesioner & tes penelitian (kode peserta, tautan Form)', sc_riset),
             ('Presentasi 3D (warna = 2D, elevasi, data pelengkap, PNG, proyek, EN)', sc_present3d),
             ('Lembar perbandingan denah + proses J-graph (Through Vision, varian, EN)', sc_banding),
             ('Bangunan Google Open Buildings (FlatGeobuf, lengkapi OSM, confidence, atribusi)', sc_gob)]

async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path=CHROME, args=['--no-sandbox', '--enable-unsafe-swiftshader']) if CHROME else await p.chromium.launch()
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
