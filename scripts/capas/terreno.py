"""El territorio que se ve al acercar el mapa: terreno con relieve, calles y nombres de lugares.

    pip install geopandas rasterio opencv-python-headless pillow cairocffi
    python scripts/capas/terreno.py CARPETA_DE_TRABAJO [terreno] [calles] [vias] [lugares]

La carpeta de trabajo necesita estos archivos, todos de descarga libre:
- roads.gpkg, populated_places.geojson y waterways.geojson: calles, lugares y ríos de OpenStreetMap (ODbL), que publica
  el equipo humanitario HOT en data.humdata.org (hotosm_slv_roads, hotosm_slv_populated_places, hotosm_slv_waterways).
- cimas.json: volcanes, cerros y lagunas con nombre, de OpenStreetMap, pedidos a Overpass.
- dem_*.tif: elevación Copernicus GLO-30 (ESA/Airbus), de copernicus-dem-30m en AWS.
El tipo de suelo es ESA WorldCover, el mismo de satelite.py. Las teselas las sirve este sitio: nadie más sabe qué zona se mira.
"""
import json
import math
import re
import sys
from concurrent.futures import ThreadPoolExecutor

import cairocffi as cairo
import cv2
import geopandas as gpd
import numpy as np
import rasterio
from PIL import Image
from rasterio.enums import Resampling
from rasterio.vrt import WarpedVRT
import satelite as s

# Tonos claros: encima van el color del dato, las calles y los nombres.
SUAVE = {10: '#a9c892', 20: '#cfdcaa', 30: '#e2eac0', 40: '#f3e8c8', 50: '#d9d0cc', 60: '#e8e1d4', 80: '#9fcde6', 90: '#b3dacb', 95: '#7fbba3'}
RIO = (0.27, 0.56, 0.75)


def altura(y, alto):
    """Elevación en metros de una franja de la malla."""
    r = np.zeros((alto, s.ANCHO), 'float32')
    for a in sorted(s.T.glob('dem_*.tif')):
        with rasterio.open(a) as f, WarpedVRT(f, crs='EPSG:3857', transform=s.MALLA, width=s.ANCHO, height=s.ALTO, resampling=Resampling.cubic, nodata=-9999) as v:
            t = v.read(1, window=((y, y + alto), (0, s.ANCHO))); r = np.where(t > -9000, t, r)
    return r


def sombra(h):
    """Relieve con luz de cuatro lados y más fuerte la del noroeste, para que ninguna ladera quede negra."""
    paso = s.PASO * math.cos(math.radians(13.7))
    h = cv2.GaussianBlur(h, (0, 0), 0.8)
    dx, dy = cv2.Sobel(h, cv2.CV_32F, 1, 0, scale=1 / 8) / paso * 1.35, cv2.Sobel(h, cv2.CV_32F, 0, 1, scale=1 / 8) / paso * 1.35
    n = 1 / np.sqrt(dx * dx + dy * dy + 1)
    luz = np.zeros_like(h)
    for grados, peso in ((315, 0.55), (270, 0.15), (0, 0.15), (45, 0.15)):
        a, alto = math.radians(grados), math.radians(45)
        luz += peso * np.clip((-dx * math.sin(a) * math.cos(alto) + dy * math.cos(a) * math.cos(alto) + math.sin(alto)) * n, 0, 1)
    return luz / math.sin(math.radians(45))


def terreno():
    # Hasta 20 km fuera del país, para que el mapa no termine en un borde recortado: los vecinos van pálidos y el mar sigue.
    clase = s.sobre_malla('suelo', Resampling.mode, todo=True); clase[clase == 0] = 80
    color = np.full((*clase.shape, 3), 236, 'uint8')
    for c, h in SUAVE.items(): color[clase == c] = s.rgb(h)
    # Un suelo sin salpicaduras: se funden los puntos sueltos, no los bordes.
    color = cv2.GaussianBlur(cv2.medianBlur(color, 5), (0, 0), 1.1)
    # Por franjas, con un borde de más para que no se note dónde empieza cada una: el país entero no cabe en la memoria.
    F, M = 1024, 16
    for y in range(0, s.ALTO, F):
        a, b = max(0, y - M), min(s.ALTO, y + F + M); dentro = slice(y - a, y - a + min(F, s.ALTO - y))
        agua = cv2.GaussianBlur((clase[a:b] == 80).astype('float32'), (0, 0), 1)
        luz = np.clip(sombra(altura(a, b - a)) * (1 - agua) + agua, 0.56, 1.12)[dentro]
        color[y:y + F] = np.clip(color[y:y + F] * luz[:, :, None], 0, 255).astype('uint8')
    tierra = (s.mascara_pais() == 0) & (clase != 80)
    color[tierra] = (color[tierra].astype('uint16') * 2 // 5 + 146).astype('uint8')
    del clase, tierra
    # Ríos y quebradas, por partes para no llenar la memoria.
    r = gpd.read_file(s.T / 'waterways.geojson').to_crs(3857)
    lineas = r[r.geom_type.eq('LineString') & r.waterway.isin(['river', 'stream', 'canal'])]
    zonas = r[r.geom_type.isin(['Polygon', 'MultiPolygon']) & (r.water.isin(['lake', 'lagoon', 'reservoir', 'river', 'estuary', 'pond', 'fishpond']))]
    B = 2048
    for y in range(0, s.ALTO, B):
        for x in range(0, s.ANCHO, B):
            a, b = s.MALLA.c + x * s.PASO, s.MALLA.f - y * s.PASO; caja = (a, b - B * s.PASO, a + B * s.PASO, b)
            L, Z = lineas.iloc[lineas.sindex.query(s_caja(caja))], zonas.iloc[zonas.sindex.query(s_caja(caja))]
            if not len(L) and not len(Z): continue
            img = color[y:y + B, x:x + B]; alto, ancho = img.shape[:2]
            capa = cairo.ImageSurface(cairo.FORMAT_ARGB32, ancho, alto); c = cairo.Context(capa)
            c.scale(1 / s.PASO, -1 / s.PASO); c.translate(-a, -b); c.set_line_cap(cairo.LINE_CAP_ROUND); c.set_line_join(cairo.LINE_JOIN_ROUND)
            c.set_source_rgba(0.62, 0.80, 0.90, 1)
            for g in Z.geometry:
                for p in getattr(g, 'geoms', [g]): trazar(c, p.exterior.coords); c.close_path()
            c.fill(); c.set_source_rgba(*RIO, 0.95)
            for tipo, grosor in (('stream', 1.1), ('canal', 1.1), ('river', 2.3)):
                for g in L[L.waterway == tipo].geometry: trazar(c, g.coords)
                c.set_line_width(grosor * s.PASO); c.stroke()
            t = np.frombuffer(capa.get_data(), 'uint8').reshape(alto, ancho, 4).astype('float32'); alfa = t[:, :, 3:] / 255
            color[y:y + B, x:x + B] = (img * (1 - alfa) + t[:, :, 2::-1]).clip(0, 255).astype('uint8')
    a, b, c, d = s.LIMITES.to_crs(3857).total_bounds; m = 20000
    alfa = s.rasterize([(s_caja((a - m, b - m, c + m, d + m)), 255)], out_shape=(s.ALTO, s.ANCHO), transform=s.MALLA, dtype='uint8')
    s.teselas('terreno', np.dstack([color, alfa]), s.Z_MAX, calidad=60)


def s_caja(c):
    from shapely.geometry import box
    return box(*c)


def trazar(c, puntos):
    puntos = iter(puntos); p = next(puntos); c.move_to(p[0], p[1])
    for p in puntos: c.line_to(p[0], p[1])


# ------------------------------------------------------------------ calles
CLASE = {'motorway': 'a', 'trunk': 'a', 'primary': 'b', 'secondary': 'c', 'tertiary': 'd', 'unclassified': 'e', 'residential': 'f', 'living_street': 'f', 'pedestrian': 'g', 'service': 'g', 'track': 't', 'path': 't',
         'motorway_link': 'b', 'trunk_link': 'b', 'primary_link': 'c', 'secondary_link': 'd', 'tertiary_link': 'e'}
COLOR = {'a': '#ffc83d', 'b': '#ffdf7e', 'c': '#fff1b8', 'd': '#ffffff', 'e': '#ffffff', 'f': '#ffffff', 'g': '#f1f1f1', 't': '#fff4dc'}
# Ancho en píxeles de cada clase, según el acercamiento. Lo que no tiene ancho no se dibuja.
ANCHO = {
    8: {'a': 1.5, 'b': 0.8}, 9: {'a': 2.0, 'b': 1.3, 'c': 0.7}, 10: {'a': 2.8, 'b': 2.0, 'c': 1.2, 'd': 0.7}, 11: {'a': 3.6, 'b': 2.8, 'c': 1.9, 'd': 1.3, 'e': 0.7},
    12: {'a': 5.0, 'b': 4.0, 'c': 3.0, 'd': 2.2, 'e': 1.4, 'f': 0.9, 't': 0.8}, 13: {'a': 7.0, 'b': 6.0, 'c': 4.8, 'd': 3.8, 'e': 2.6, 'f': 2.0, 'g': 1.1, 't': 1.3},
}
BORDE = {8: 1.4, 9: 1.6, 10: 1.7, 11: 1.8, 12: 1.9, 13: 2.0}


def calles():
    g = gpd.read_file(s.T / 'roads.gpkg', columns=['highway'])
    g = g[g.geom_type.eq('LineString') & g.highway.isin(CLASE)].to_crs(3857)
    g['clase'] = g.highway.map(CLASE)
    total = n = 0
    for z in range(8, 14):
        lado = 2 * s.MUNDO / 2 ** z; px = lado / s.LADO
        x = g[g.clase.isin(ANCHO[z])].copy(); x['geometry'] = x.geometry.simplify(px * 0.35)
        orden = [c for c in 'tgfedcba' if c in ANCHO[z]]; indice = x.sindex; clases = x.clase.to_numpy(); formas = x.geometry.to_numpy()
        a, b, c1, d = s.PAIS.bounds

        def una(xy, z=z):
            fx, fy = xy; oeste, norte = fx * lado - s.MUNDO, s.MUNDO - fy * lado; m = 8 * px
            cuales = indice.query(s_caja((oeste - m, norte - lado - m, oeste + lado + m, norte + m)))
            if not len(cuales): return 0
            capa = cairo.ImageSurface(cairo.FORMAT_ARGB32, s.LADO, s.LADO); c = cairo.Context(capa)
            c.scale(1 / px, -1 / px); c.translate(-oeste, -norte); c.set_line_cap(cairo.LINE_CAP_ROUND); c.set_line_join(cairo.LINE_JOIN_ROUND)
            for borde in (True, False):
                for k in orden:
                    if borde and (k in 'gt' or (k == 'f' and z < 13)): continue
                    for i in cuales:
                        if clases[i] == k: trazar(c, formas[i].coords)
                    c.set_line_width((ANCHO[z][k] + (BORDE[z] if borde else 0)) * px)
                    c.set_dash([4 * px, 2.5 * px] if k == 't' else [])
                    if borde: c.set_source_rgba(0.12, 0.13, 0.22, 0.62)
                    else: c.set_source_rgba(*(v / 255 for v in s.rgb(COLOR[k])), 0.9 if k in 'fgt' and z < 13 else 1)
                    c.stroke()
            t = np.frombuffer(capa.get_data(), 'uint8').reshape(s.LADO, s.LADO, 4).astype('float32')
            if not t[:, :, 3].any(): return 0
            alfa = np.maximum(t[:, :, 3:], 1); t = np.dstack([np.clip(t[:, :, 2::-1] * 255 / alfa, 0, 255), t[:, :, 3]]).astype('uint8')
            # Pocos colores y transparencia por pasos: pesa la mitad y no se nota.
            t = np.dstack([np.minimum(t[:, :, :3] // 24 * 24 + 15, 255), (t[:, :, 3].astype(int) + 25) // 51 * 51]).astype('uint8'); t[t[:, :, 3] == 0] = 0
            archivo = s.SALIDA / 'calles' / str(z) / str(fx) / f'{fy}.webp'; archivo.parent.mkdir(parents=True, exist_ok=True)
            Image.fromarray(t, 'RGBA').save(archivo, 'WEBP', lossless=True, quality=90, method=5)
            return archivo.stat().st_size

        cuadros = [(fx, fy) for fx in range(int((a + s.MUNDO) // lado), int((c1 + s.MUNDO) // lado) + 1) for fy in range(int((s.MUNDO - d) // lado), int((s.MUNDO - b) // lado) + 1)]
        with ThreadPoolExecutor(2) as p: pesos = [w for w in p.map(una, cuadros) if w]
        total += sum(pesos); n += len(pesos); print('calles', z, len(pesos), round(sum(pesos) / 1e6, 2), 'MB', flush=True)
    print('calles', n, 'teselas', round(total / 1e6, 1), 'MB')


# ------------------------------------------------------------------ calles de cerca, con su nombre
Z_VIA, PUNTOS = 13, 16384     # cada celda mide unos 4.7 km y sus coordenadas van de 0 a 16384: 30 centímetros
PEATONAL = {'footway': 'p', 'steps': 'p'}


def vias():
    """Las mismas calles, pero como trazos y no como imagen: el navegador las dibuja nítidas a cualquier acercamiento.

    public/teselas/vias/13/x/y.json = {"n": nombres, "v": [[clase, número del nombre o -1, [x, y, dx, dy, ...]], ...]}"""
    import collections
    import shutil
    import shapely
    from shapely.ops import linemerge
    clases = CLASE | PEATONAL; carpeta = s.SALIDA / 'vias'; shutil.rmtree(carpeta, ignore_errors=True)
    g = gpd.read_file(s.T / 'roads.gpkg', columns=['highway', 'name'])
    g = g[g.geom_type.eq('LineString') & g.highway.isin(clases)].to_crs(3857)
    clase = g.highway.map(clases).to_numpy(); nombre = g.name.fillna('').str.replace(r'\s+', ' ', regex=True).str.strip().to_numpy()
    formas = shapely.simplify(g.geometry.to_numpy(), 0.4); lado = 2 * s.MUNDO / 2 ** Z_VIA; px = lado / PUNTOS
    celdas = collections.defaultdict(list)
    for i, (a, b, c, d) in enumerate(shapely.bounds(formas)):
        for x in range(int((a + s.MUNDO) // lado), int((c + s.MUNDO) // lado) + 1):
            for y in range(int((s.MUNDO - d) // lado), int((s.MUNDO - b) // lado) + 1): celdas[x, y].append(i)
    total = n = 0
    for (x, y), cuales in sorted(celdas.items()):
        oeste, norte = x * lado - s.MUNDO, s.MUNDO - y * lado; caja = s_caja((oeste, norte - lado, oeste + lado, norte)); grupos = collections.defaultdict(list)
        for i in cuales:
            r = shapely.intersection(formas[i], caja)
            grupos[clase[i], nombre[i]] += [p for p in getattr(r, 'geoms', [r]) if p.geom_type == 'LineString' and p.length]
        nombres, trazos = [], []
        for (c, nom), partes in sorted(grupos.items()):
            if not partes: continue
            if nom and nom not in nombres: nombres.append(nom)
            # Las cuadras de una misma calle se unen: pesa menos y el nombre cabe.
            unido = linemerge(partes) if len(partes) > 1 else partes[0]
            for p in getattr(unido, 'geoms', [unido]):
                puntos, ax, ay = [], 0, 0
                for X, Y in p.coords:
                    u, v = round((X - oeste) / px), round((norte - Y) / px)
                    if puntos and u == ax and v == ay: continue
                    puntos += [u - ax, v - ay]; ax, ay = u, v
                if len(puntos) > 3: trazos.append([c, nombres.index(nom) if nom else -1, puntos])
        if not trazos: continue
        archivo = carpeta / str(Z_VIA) / str(x) / f'{y}.json'; archivo.parent.mkdir(parents=True, exist_ok=True)
        archivo.write_text(json.dumps({'n': nombres, 'v': trazos}, ensure_ascii=False, separators=(',', ':')), encoding='utf8')
        total += archivo.stat().st_size; n += 1
    print('vias', n, 'celdas', round(total / 1e6, 1), 'MB')


# ------------------------------------------------------------------ nombres de lugares
ORDEN = {'city': 1, 'town': 2, 'village': 3, 'hamlet': 4, 'suburb': 4, 'neighbourhood': 5}


def lugares():
    """[nombre, longitud, latitud, clase]. Clases: 1 ciudad, 2 cabecera, 3 cantón, 4 caserío, 5 colonia, 'v' volcán, 'c' cerro, 'a' laguna.

    Los nombres son los que escribió la comunidad de OpenStreetMap. No se incluyen viviendas sueltas ni fincas («isolated_dwelling»),
    ni los polígonos y bloques de una colonia."""
    p = gpd.read_file(s.T / 'populated_places.geojson'); p = p[p.name.notna() & ~p.place.eq('isolated_dwelling')].copy()
    p['clase'] = p.place.map(ORDEN).fillna(5).astype(int)
    p = p[~p.name.str.contains(r'^(?:pol\b|pol[ií]gono|block|bloque|senda|pasaje|edificio|casa|mi casa)|\b(?:block|pol[ií]gono)\s+\w+$', case=False, regex=True)]
    puntos = p.to_crs(32616).geometry.representative_point().to_crs(4326)
    filas = [[re.sub(r'\s+', ' ', n).strip(), round(g.x, 4), round(g.y, 4), c] for n, g, c in zip(p.name, puntos, p.clase)]
    dentro = gpd.GeoSeries([s.PAIS], crs=3857).to_crs(4326).iloc[0]
    for e in json.loads((s.T / 'cimas.json').read_text())['elements']:
        t, q = e['tags'], e.get('center', e); tipo = {'volcano': 'v', 'peak': 'c'}.get(t.get('natural'), 'a')
        filas.append([re.sub(r'\s+', ' ', t['name']).strip(), round(q['lon'], 4), round(q['lat'], 4), tipo])
    from shapely.geometry import Point
    from shapely.prepared import prep
    d = prep(dentro); filas = [f for f in filas if len(f[0]) > 2 and d.contains(Point(f[1], f[2]))]
    # El mismo nombre a menos de 1.5 km es el mismo lugar, anotado dos veces: queda el más importante.
    peso = {'v': 2.5, 'a': 2.6, 'c': 4.5}; filas.sort(key=lambda f: (peso.get(f[3], f[3]), f[0])); quedan = []; por_nombre = {}
    for f in filas:
        k = f[0].lower()
        if any(math.hypot((f[1] - o[1]) * 108, (f[2] - o[2]) * 110.6) < 1.5 for o in por_nombre.get(k, [])): continue
        por_nombre.setdefault(k, []).append(f); quedan.append(f)
    (s.RAIZ / 'public/geo/lugares.json').write_text(json.dumps(quedan, ensure_ascii=False, separators=(',', ':')), encoding='utf8')
    import collections
    print(len(quedan), 'lugares', dict(collections.Counter(str(f[3]) for f in quedan)))


if __name__ == '__main__':
    for paso in sys.argv[2:] or ['terreno', 'calles', 'vias', 'lugares']: globals()[paso]()
