"""Lo que se mide cada año por distrito: datos/series/perdida-arboles.csv y datos/series/fallecidos-viales.csv.

    pip install geopandas rasterio opencv-python-headless pillow
    python scripts/series/anuales.py CARPETA_DE_TRABAJO

- Árboles perdidos: Hansen y otros, Universidad de Maryland, v1.13. Hectáreas por año, con el mismo conteo que scripts/capas/satelite.py.
- Fallecidos en siniestros viales: Viceministerio de Transporte. Se piden los totales ya contados por año y distrito, nunca un dato de las personas.
La suma de los años tiene que dar lo que ya muestra el mapa.
"""
import csv
import json
import sys
import urllib.parse
import urllib.request
from pathlib import Path

import numpy as np
import rasterio
from rasterio.features import rasterize
from rasterio.windows import Window, from_bounds
from comun import RAIZ, TODOS, departamento, distrito, guardar, simple

T = Path(sys.argv[1])
VMT = 'https://services9.arcgis.com/4ZwMO9wShTnUDuWy/arcgis/rest/services/Tabla_New_Fallecidos/FeatureServer/0'
BOSQUE = 'https://storage.googleapis.com/earthenginepartners-hansen/GFC-2025-v1.13/Hansen_GFC-2025-v1.13_lossyear_20N_{}.tif'
mapa = lambda archivo, columna: {f['territorio']: float(f[columna] or 0) for f in csv.DictReader((RAIZ / 'datos/capas' / archivo).open(encoding='utf8')) if f['territorio'] in TODOS}


def arboles():
    import geopandas as gpd
    limites = gpd.read_file(RAIZ / 'datos/territorio/limites-censo2024.geojson')
    a, b, c, d = limites.total_bounds
    formas, suma = [(g, n) for n, g in enumerate(limites.geometry, 1)], np.zeros((len(limites) + 1, 256))
    for t in ('100W', '090W'):
        archivo = T / f'lossyear_{t}.tif'
        if not archivo.exists(): urllib.request.urlretrieve(BOSQUE.format(t), archivo)
        with rasterio.open(archivo) as f:
            w = from_bounds(max(a, f.bounds.left), max(b, f.bounds.bottom), min(c, f.bounds.right), min(d, f.bounds.top), f.transform).round_offsets().round_lengths()
            for y in range(0, int(w.height), 1024):
                v = Window(w.col_off, w.row_off + y, w.width, min(1024, w.height - y))
                zona = rasterize(formas, out_shape=(int(v.height), int(v.width)), transform=f.window_transform(v), dtype='uint16')
                lat = f.window_transform(v).f - (np.arange(int(v.height)) + 0.5) * f.res[1]
                ha = (f.res[0] * 111319.49 * np.cos(np.radians(lat)) * f.res[1] * 110574.0 / 1e4)[:, None] * np.ones((1, int(v.width)))
                suma += np.bincount(zona.ravel().astype('int64') * 256 + f.read(1, window=v).ravel(), ha.ravel(), minlength=suma.size).reshape(suma.shape)
    filas = {codigo: [round(suma[n, j], 1) for j in range(1, 26)] for n, codigo in enumerate(limites['c'], 1)}
    antes = mapa('satelite.csv', 'perdida_ha')
    assert all(abs(sum(filas[t]) - antes[t]) < 1 for t in TODOS)
    guardar('perdida-arboles.csv', ['territorio', *range(2001, 2026)], filas)


def viales():
    def pedir(url, **p):
        with urllib.request.urlopen(f"{url}?{urllib.parse.urlencode({'f': 'json', **p})}", timeout=90) as r: j = json.load(r)
        if 'error' in j: raise RuntimeError(j['error'])
        return j
    j = pedir(VMT + '/query', where="ANIO >= '2021' AND ANIO <= '2025'", groupByFieldsForStatistics='ANIO,DEPARTAMENTO,DISTRITO', resultRecordCount=4000,
              outStatistics=json.dumps([{'statisticType': 'count', 'onStatisticField': pedir(VMT)['objectIdField'], 'outStatisticFieldName': 'n'}]))
    filas = {t: [0] * 5 for t in TODOS}
    for x in (f['attributes'] for f in j['features']):
        # Hay distritos con el mismo nombre: la tabla les agrega el departamento.
        d = departamento(x['DEPARTAMENTO']); m = simple(x['DISTRITO'])
        filas[distrito(d, m) or distrito(d, m.removesuffix(simple(x['DEPARTAMENTO'])))][int(x['ANIO']) - 2021] += x['n']
    antes = mapa('transporte.csv', 'viales_fallecidos')
    assert all(sum(filas[t]) == antes[t] for t in TODOS)
    guardar('fallecidos-viales.csv', ['territorio', *range(2021, 2026)], filas)


if __name__ == '__main__':
    arboles(); viales()
