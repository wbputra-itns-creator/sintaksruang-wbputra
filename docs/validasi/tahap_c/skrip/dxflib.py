"""Membuat denah uji Tahap C (DXF berisi LINE) untuk depthmapXcli dan SintaksRuang.
Pemakaian: python3 makedata.py <folder_data> <galeri_dinding.dxf>
"""
import json, math, os, shutil, sys



def dxf(segs, layer='DINDING'):
    s = ['0', 'SECTION', '2', 'HEADER', '9', '$ACADVER', '1', 'AC1009', '9', '$INSUNITS', '70', '6', '0', 'ENDSEC',
         '0', 'SECTION', '2', 'TABLES', '0', 'TABLE', '2', 'LAYER', '70', '1', '0', 'LAYER', '2', layer, '70', '0', '62', '7', '6', 'CONTINUOUS',
         '0', 'ENDTAB', '0', 'ENDSEC', '0', 'SECTION', '2', 'ENTITIES']
    for (x1, y1, x2, y2) in segs:
        s += ['0', 'LINE', '8', layer, '10', repr(float(x1)), '20', repr(float(y1)), '30', '0.0', '11', repr(float(x2)), '21', repr(float(y2)), '31', '0.0']
    s += ['0', 'ENDSEC', '0', 'EOF']
    return '\n'.join(s) + '\n'


def poly(pts, closed=True):
    n = len(pts)
    return [(pts[i][0], pts[i][1], pts[(i + 1) % n][0], pts[(i + 1) % n][1]) for i in range(n if closed else n - 1)]


def box(x0, y0, x1, y1):
    return poly([(x0, y0), (x1, y0), (x1, y1), (x0, y1)])


def rect_rot(cx, cy, w, h, ang):
    c, s = math.cos(ang), math.sin(ang)
    pts = [(-w / 2, -h / 2), (w / 2, -h / 2), (w / 2, h / 2), (-w / 2, h / 2)]
    return poly([(round(cx + c * x - s * y, 4), round(cy + s * x + c * y, 4)) for x, y in pts])


