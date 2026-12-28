"""Capas de satélite del propio sitio: imagen, cobertura del suelo y pérdida de árboles, y sus datos por distrito.

    pip install geopandas rasterio opencv-python-headless pillow
    python scripts/capas/satelite.py CARPETA_DE_TRABAJO [imagen] [suelo] [bosque] [datos]

Las teselas se guardan en public/teselas y las sirve este mismo sitio: ninguna empresa sabe qué zona se mira.
- imagen: escenas Sentinel-2 L2A del final de la época lluviosa, sin nubes y a sus 10 metros originales (Copernicus, Unión Europea; copia abierta en Element 84).
- suelo: ESA WorldCover 2021 v200, 10 m (CC BY 4.0).
- bosque: Hansen y otros, Universidad de Maryland, pérdida de cobertura de árboles 2001-2025, v1.13, 30 m (CC BY 4.0).
"""
import collections
import datetime
import json
import math
import os
import pathlib
import sys
import urllib.request
import warnings
from concurrent.futures import ThreadPoolExecutor

import cv2
import geopandas as gpd
import numpy as np
import rasterio
from PIL import Image
from rasterio.enums import Resampling
from rasterio.features import rasterize
from rasterio.transform import from_origin
from rasterio.vrt import WarpedVRT
from rasterio.windows import from_bounds
from shapely.geometry import box as s_caja, shape

RAIZ = pathlib.Path(__file__).resolve().parents[2]

os.environ.update(GDAL_DISABLE_READDIR_ON_OPEN='EMPTY_DIR', GDAL_HTTP_MULTIRANGE='YES', GDAL_HTTP_MERGE_CONSECUTIVE_RANGES='YES', VSI_CACHE='TRUE', GDAL_HTTP_MAX_RETRY='5', GDAL_HTTP_RETRY_DELAY='2')
T = pathlib.Path(sys.argv[1] if len(sys.argv) > 1 else '.')
SALIDA = RAIZ / 'public/teselas'
CONFIG = json.loads((RAIZ / 'sitio.json').read_text(encoding='utf8'))['pais']
LIMITES = gpd.read_file(RAIZ / 'datos/territorio/limites-censo2024.geojson')
CLAVE = next(c for c in LIMITES.columns if LIMITES[c].astype(str).str.startswith(CONFIG['codigo'] + '-').all())
MUNDO = 20037508.342789244
LADO = 512          # píxeles de cada tesela
Z_MAX, Z_MIN = 12, 8
PASO = 2 * MUNDO / (2 ** Z_MAX * LADO)      # 19.1 m por píxel en el ecuador
PERIODO = '2026-11-08T00:00:00Z/2026-12-27T23:59:59Z'

caja = LIMITES.to_crs(3857).total_bounds
ancho_tesela = 2 * MUNDO / 2 ** Z_MAX
X0, X1 = (math.floor((v + MUNDO) / ancho_tesela) for v in (caja[0] - 2500, caja[2] + 2500))
Y0, Y1 = (math.floor((MUNDO - v) / ancho_tesela) for v in (caja[3] + 2500, caja[1] - 2500))
# La malla empieza y termina en una tesela del nivel más alejado, para que la pirámide salga exacta.
k = 2 ** (Z_MAX - Z_MIN)
X0, Y0, X1, Y1 = X0 // k * k, Y0 // k * k, (X1 // k + 1) * k - 1, (Y1 // k + 1) * k - 1
ANCHO, ALTO = (X1 - X0 + 1) * LADO, (Y1 - Y0 + 1) * LADO
MALLA = from_origin(X0 * ancho_tesela - MUNDO, MUNDO - Y0 * ancho_tesela, PASO, PASO)
PAIS = LIMITES.to_crs(3857).union_all().buffer(2500)


def mascara_pais():
    """Solo el país y una franja de 2.5 km: el resto queda transparente."""
    return rasterize([(PAIS, 1)], out_shape=(ALTO, ANCHO), transform=MALLA, dtype='uint8')


def leer(ruta, bandas, remuestreo, ventana=None, **abrir):
    """Lee una escena sobre la malla, en la ventana que ocupa."""
    with rasterio.open(ruta, **abrir) as f, WarpedVRT(f, crs='EPSG:3857', transform=MALLA, width=ANCHO, height=ALTO, resampling=remuestreo, src_nodata=0, nodata=0) as v:
        return v.read(bandas, window=ventana)


def ventana_de(geometria):
    a, b, c, d = gpd.GeoSeries([geometria], crs=4326).to_crs(3857).total_bounds
    v = from_bounds(max(a, MALLA.c), max(b, MALLA.f - ALTO * PASO), min(c, MALLA.c + ANCHO * PASO), min(d, MALLA.f), MALLA).round_offsets().round_lengths()
    return v if v.width > 0 and v.height > 0 else None


def escenas():
    archivo = T / 'escenas-elegidas.json'
    if archivo.exists(): return json.loads(archivo.read_text())
    cuerpo = {'collections': ['sentinel-2-l2a'], 'bbox': [float(x) for x in LIMITES.total_bounds], 'datetime': PERIODO, 'limit': 250, 'query': {'eo:cloud_cover': {'lt': 35}}}
    r = urllib.request.urlopen(urllib.request.Request('https://earth-search.aws.element84.com/v1/search', json.dumps(cuerpo).encode(), {'Content-Type': 'application/json'}), timeout=90)
    grupos = collections.defaultdict(list)
    for f in json.load(r)['features']:
        p = f['properties']
        # Cada órbita vuelve a los cinco días y cubre solo una parte del cuadro: se eligen escenas de todas, para no dejar huecos.
        if p.get('s2:nodata_pixel_percentage', 0) < 97: grupos[p['grid:code'], datetime.date.fromisoformat(p['datetime'][:10]).toordinal() % 5].append(f)
    # Las cinco con menos nubes de cada cuadro y órbita. Todas son del mismo nivel (L2A) y de la misma versión de proceso (05.13): sus colores se pueden juntar.
    elegidas = [f for g in grupos.values() for f in sorted(g, key=lambda f: f['properties']['eo:cloud_cover'] + f['properties'].get('s2:nodata_pixel_percentage', 0) / 50)[:5]]
    datos = [{'id': f['id'], 'visual': f['assets']['visual']['href'], 'scl': f['assets']['scl']['href'], 'geometria': f['geometry']} for f in elegidas]
    archivo.write_text(json.dumps(datos))
    return datos


# Sentinel-2 ve hasta 10 metros. Un nivel más que el resto de las capas alcanza para mostrarlo todo.
Z_FINO, BLOQUE, BORDE = Z_MAX + 1, 2048, 16


def imagen():
    """Color natural a 10 metros. Por cada punto se junta lo que se vio en varias fechas y se toma un valor algo menor que el del medio: así no quedan nubes ni bruma."""
    paso, alto, ancho = PASO / 2, ALTO * 2, ANCHO * 2; B, M = BLOQUE, BORDE
    carpeta = T / 'fino'; carpeta.mkdir(exist_ok=True); lista = escenas(); print(len(lista), 'escenas', flush=True)
    cajas = [gpd.GeoSeries([shape(e['geometria'])], crs=4326).to_crs(3857).iloc[0] for e in lista]
    dentro = mascara_pais()

    def leer_bloque(e, malla, lado):
        def abrir(ruta, bandas, modo):
            with rasterio.open(ruta) as f, WarpedVRT(f, crs='EPSG:3857', transform=malla, width=lado, height=lado, resampling=modo, src_nodata=0, nodata=0) as v: return v.read(bandas)
        clase = abrir(e['scl'], 1, Resampling.nearest)
        if not np.isin(clase, (2, 4, 5, 6, 7)).any(): return None
        color = abrir(e['visual'], [1, 2, 3], Resampling.cubic)
        # Nubes, sus sombras y cirros no cuentan, ni unos 50 metros a su alrededor: el borde de una nube engaña al programa que las marca.
        malo = cv2.dilate(np.isin(clase, (3, 8, 9, 10)).astype('uint8'), np.ones((11, 11), 'uint8')) | np.isin(clase, (0, 1)) | (color.min(0) == 0)
        return color, malo.astype(bool)

    def bloque(yx):
        y, x = yx; archivo = carpeta / f'{y}-{x}.npy'
        if archivo.exists() or not dentro[y // 2:(y + B) // 2, x // 2:(x + B) // 2].any(): return
        malla, lado = from_origin(MALLA.c + (x - M) * paso, MALLA.f - (y - M) * paso, paso, paso), B + 2 * M
        a, d = malla.c, malla.f; cuadro = s_caja(a, d - lado * paso, a + lado * paso, d)
        tomas = [t for e, g in zip(lista, cajas) if g.intersects(cuadro) for t in [leer_bloque(e, malla, lado)] if t]
        if not tomas: return
        color = np.stack([c for c, _ in tomas]); malo = np.stack([m for _, m in tomas])
        # Donde todas las fechas tienen nube se usan todas, para no dejar un hueco.
        malo[:, malo.all(0)] = (color.min(1) == 0)[:, malo.all(0)]
        n = (~malo).sum(0); color = np.where(malo[:, None], 255, color); color.sort(0)
        r = np.take_along_axis(color, np.maximum(0, (n - 1) * 2 // 5)[None, None].repeat(3, 1), 0)[0]; r[:, n == 0] = 0
        np.save(archivo, r.transpose(1, 2, 0)); print(y, x, len(tomas), 'tomas', int((n == 0).sum()), 'sin dato', flush=True)

    todos = [(y, x) for y in range(0, alto, B) for x in range(0, ancho, B)]
    with ThreadPoolExecutor(5) as p: list(p.map(bloque, todos))
    acabar(carpeta, dentro)


def acabar(carpeta, dentro):
    """Contraste parejo en todo el país, un poco de nitidez y las teselas. Va aparte para poder ajustarlo sin volver a descargar."""
    B, M, archivos = BLOQUE, BORDE, sorted(carpeta.glob('*.npy'))
    muestra = np.concatenate([a[::16, ::16].reshape(-1, 3) for a in map(np.load, archivos)]); muestra = muestra[muestra.min(1) > 0]
    # Mismo ajuste para todo el país y para los tres colores a la vez: comparar dos lugares sigue teniendo sentido.
    bajo, medio, tope = np.percentile(muestra, 0.5), np.percentile(muestra, 50), np.percentile(muestra, 99.95)
    gama = math.log(0.38) / math.log((medio - bajo) / (tope - bajo)); print('ajuste', bajo, medio, tope, round(gama, 2))
    tabla = (255 * np.clip((np.arange(256) - bajo) / (tope - bajo), 0, 1) ** gama).astype('uint8')
    mosaico = np.zeros((ALTO, ANCHO, 4), 'uint8'); total = n = 0
    for f in archivos:
        y, x = map(int, f.stem.split('-')); c = tabla[np.load(f)].astype('float32')
        # Enfoque suave: compensa lo que el sensor y el cambio de proyección difuminan. No agrega nada que la imagen no tenga.
        c = np.clip(c + 0.65 * (c - cv2.GaussianBlur(c, (0, 0), 1.1)), 0, 255).astype('uint8')[M:-M, M:-M]
        a = cv2.resize(dentro[y // 2:(y + B) // 2, x // 2:(x + B) // 2], (B, B), interpolation=cv2.INTER_NEAREST) * 255; a[np.load(f)[M:-M, M:-M].max(2) == 0] = 0
        t = np.dstack([c, a]); chico = cv2.resize(t, (B // 2, B // 2), interpolation=cv2.INTER_AREA); chico[:, :, 3] = np.where(chico[:, :, 3] > 127, 255, 0); mosaico[y // 2:(y + B) // 2, x // 2:(x + B) // 2] = chico
        for j in range(0, B, LADO):
            for i in range(0, B, LADO):
                q = t[j:j + LADO, i:i + LADO]
                if not q[:, :, 3].any(): continue
                d = SALIDA / 'imagen' / str(Z_FINO) / str(X0 * 2 + (x + i) // LADO) / f'{Y0 * 2 + (y + j) // LADO}.webp'; d.parent.mkdir(parents=True, exist_ok=True)
                Image.fromarray(q, 'RGBA').save(d, 'WEBP', quality=68, method=6, alpha_quality=60); total += d.stat().st_size; n += 1
    print('imagen, nivel', Z_FINO, n, 'teselas', round(total / 1e6, 1), 'MB')
    teselas('imagen', mosaico, Z_MAX, calidad=66)


SUELO = {10: '#2f6b3a', 20: '#9aa65a', 30: '#d3dc9b', 40: '#e8c468', 50: '#b5483a', 60: '#cfc8bd', 80: '#3f86c4', 90: '#56b0a6', 95: '#0f5a56'}
PERDIDA = [(1, 10, '#f2b544'), (11, 20, '#e0662f'), (21, 25, '#a3123a')]
rgb = lambda h: tuple(int(h[i:i + 2], 16) for i in (1, 3, 5))


def origenes(que):
    if que == 'suelo': return [f'https://esa-worldcover.s3.eu-central-1.amazonaws.com/v200/2021/map/ESA_WorldCover_10m_2021_v200_{t}_Map.tif' for t in ('N12W093', 'N12W090')]
    return [f'https://storage.googleapis.com/earthenginepartners-hansen/GFC-2025-v1.13/Hansen_GFC-2025-v1.13_{que}_20N_{t}.tif' for t in ('100W', '090W')]


def sobre_malla(que, remuestreo, todo=False):
    r = np.zeros((ALTO, ANCHO), 'uint8')
    for o in origenes(que):
        # Si ya está descargado en la carpeta de trabajo, se usa esa copia.
        copia = T / o.rsplit('/', 1)[1]
        t = leer(str(copia) if copia.exists() else o, 1, remuestreo); r = np.where(r == 0, t, r)
    return r if todo else r * mascara_pais()


def suelo():
    clase = sobre_malla('suelo', Resampling.mode)
    teselas('suelo', None, Z_MAX - 1, reducir='comun', clase=clase, colores=SUELO)


def bosque():
    anio = sobre_malla('lossyear', Resampling.nearest)
    clase = np.zeros_like(anio)
    for n, (a, b, _) in enumerate(PERDIDA, 1): clase[(anio >= a) & (anio <= b)] = n
    teselas('bosque', None, Z_MAX, reducir='mayor', clase=clase, colores={n: c for n, (_, _, c) in enumerate(PERDIDA, 1)})


def pintar(clase, colores):
    tabla = np.zeros((256, 4), 'uint8')
    for c, h in colores.items(): tabla[c] = (*rgb(h), 255)
    return tabla[clase]


def mitad(clase, modo):
    """Junta cuatro píxeles en uno: el valor más común, o el mayor si lo que se pinta es escaso."""
    a = clase.reshape(clase.shape[0] // 2, 2, clase.shape[1] // 2, 2).transpose(0, 2, 1, 3).reshape(clase.shape[0] // 2, clase.shape[1] // 2, 4)
    if modo == 'maximo': return a.max(2)
    if modo == 'mayor': return np.where((a > 0).sum(2) >= 2, a.max(2), 0).astype('uint8')
    o = np.sort(a, 2)
    return np.where(o[:, :, 1] == o[:, :, 2], o[:, :, 1], np.where(o[:, :, 0] == o[:, :, 1], o[:, :, 0], np.where(o[:, :, 2] == o[:, :, 3], o[:, :, 2], o[:, :, 1])))


def teselas(nombre, img, z_max, calidad=None, reducir=None, clase=None, colores=None, z_min=Z_MIN):
    total = n = 0
    for z in range(Z_MAX, z_min - 1, -1):
        e = Z_MAX - z
        if e:
            if clase is not None: clase = mitad(clase, reducir)
            else: img = cv2.resize(img, (img.shape[1] // 2, img.shape[0] // 2), interpolation=cv2.INTER_AREA); img[:, :, 3] = np.where(img[:, :, 3] > 127, 255, 0)
        if z > z_max: continue
        actual = pintar(clase, colores) if clase is not None else img
        for fy in range(actual.shape[0] // LADO):
            for fx in range(actual.shape[1] // LADO):
                t = actual[fy * LADO:(fy + 1) * LADO, fx * LADO:(fx + 1) * LADO]
                if not t[:, :, 3].any(): continue
                archivo = SALIDA / nombre / str(z) / str((X0 >> e) + fx) / f'{(Y0 >> e) + fy}.webp'
                archivo.parent.mkdir(parents=True, exist_ok=True)
                Image.fromarray(t, 'RGBA').save(archivo, 'WEBP', **({'quality': calidad, 'method': 6, 'alpha_quality': 60} if calidad else {'lossless': True, 'quality': 90, 'method': 5}))
                total += archivo.stat().st_size; n += 1
    print(nombre, n, 'teselas', round(total / 1e6, 1), 'MB')


def datos():
    """Por distrito: cobertura de árboles y suelo construido en 2021, y árboles perdidos desde 2001. Se cuenta sobre los píxeles originales."""
    formas = [(g, n) for n, g in enumerate(LIMITES.geometry, 1)]
    fila = {t: {} for t in LIMITES[CLAVE]}
    a, b, c, d = LIMITES.total_bounds

    def contar(rutas):
        suma = np.zeros((len(formas) + 1, 256))
        for r in rutas:
            with rasterio.open(r) as f:
                w = from_bounds(max(a, f.bounds.left), max(b, f.bounds.bottom), min(c, f.bounds.right), min(d, f.bounds.top), f.transform).round_offsets().round_lengths()
                if w.width <= 0: continue
                for y in range(0, int(w.height), 1024):
                    v = rasterio.windows.Window(w.col_off, w.row_off + y, w.width, min(1024, w.height - y))
                    z = rasterize(formas, out_shape=(int(v.height), int(v.width)), transform=f.window_transform(v), dtype='uint16')
                    x = f.read(1, window=v)
                    lat = f.window_transform(v).f - (np.arange(int(v.height)) + 0.5) * f.res[1]
                    # Superficie de cada píxel, en hectáreas, según su latitud.
                    ha = (f.res[0] * 111319.49 * np.cos(np.radians(lat)) * f.res[1] * 110574.0 / 1e4)[:, None] * np.ones((1, int(v.width)))
                    suma += np.bincount(z.ravel().astype('int64') * 256 + x.ravel(), ha.ravel(), minlength=suma.size).reshape(suma.shape)
        return suma[1:]

    s = contar(origenes('suelo')); l = contar(origenes('lossyear')); t = contar(origenes('treecover2000'))
    for n, codigo in enumerate(LIMITES[CLAVE]):
        fila[codigo] = {'arboles_ha': round(s[n, 10] + s[n, 95]), 'manglar_ha': round(s[n, 95]), 'construido_ha': round(s[n, 50], 1), 'medido_ha': round(s[n, 1:].sum()), 'arboles2000_ha': round(t[n, 30:101].sum()), 'perdida_ha': round(l[n, 1:26].sum(), 1), 'perdida_reciente_ha': round(l[n, 21:26].sum(), 1)}
    columnas = ['arboles_ha', 'manglar_ha', 'construido_ha', 'medido_ha', 'arboles2000_ha', 'perdida_ha', 'perdida_reciente_ha']
    (T / 'satelite.json').write_text(json.dumps(fila, ensure_ascii=False))
    print({c: round(sum(x[c] for x in fila.values())) for c in columnas})


if __name__ == '__main__':
    for paso in sys.argv[2:] or ['imagen', 'suelo', 'bosque', 'datos']: globals()[paso]()
