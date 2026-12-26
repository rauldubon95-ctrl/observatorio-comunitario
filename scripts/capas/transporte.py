"""Transporte colectivo y siniestros, con las capas públicas del Viceministerio de Transporte (VMT).

    pip install geopandas rasterio opencv-python-headless pillow
    python scripts/capas/transporte.py

Escribe datos/capas/transporte.csv (los tres niveles), datos/capas/flota.csv (departamentos), public/geo/terminales.json
y las teselas de public/teselas/rutas. De los siniestros solo se piden totales por distrito: nunca el registro de una persona.
"""
import collections
import csv
import json
import re
import unicodedata
import urllib.parse
import urllib.request

import cv2
import geopandas as gpd
import numpy as np
from rasterio.features import rasterize
from shapely.geometry import MultiLineString
import satelite as s

VMT = 'https://services9.arcgis.com/4ZwMO9wShTnUDuWy/arcgis/rest/services/'
COLORES = {1: '#ffd97a', 2: '#fda63f', 3: '#ee6636', 4: '#c12a55', 5: '#6b1070'}
DESDE = [1, 2, 5, 10, 25]        # rutas por tramo donde empieza cada color
ALIAS = {('sanmiguel', 'sanantonio'): 'sanantoniodelmosco'}
# A la capa le falta una ruta que pasaba por aquí en 2022: contar las que quedan engañaría.
SIN_RUTA = {'SV-AH-CENTRO-APANECA', 'SV-SO-NORTE-SALCOATITAN'}
A_LO_LARGO = 300                 # metros dentro del territorio para contar que una ruta pasa: descarta las que solo van por el límite


def pedir(url, **p):
    with urllib.request.urlopen(f"{urllib.parse.quote(VMT + url, safe=':/()')}?{urllib.parse.urlencode({'f': 'json', **p})}", timeout=90) as r:
        j = json.load(r)
    if 'error' in j: raise RuntimeError(j['error'])
    return j


def todo(url, **p):
    filas = []
    while True:
        j = pedir(url + '/query', where='1=1', resultOffset=len(filas), resultRecordCount=500, **p)
        filas += j['features']
        if len(j['features']) < 500 and not j.get('exceededTransferLimit'): return filas


def simple(t):
    return re.sub(r'[^a-z]', '', unicodedata.normalize('NFD', t.lower()).encode('ascii', 'ignore').decode())


def rutas():
    """{código de ruta: trazo de ida y de regreso juntos}. El código empieza por AB en autobuses y por MB en microbuses."""
    r = collections.defaultdict(list)
    for x in todo('Transporte_Colectivo_SV/FeatureServer/0', outFields='CODIGO_RUTA,NAME', outSR=4326, orderByFields='OBJECTID'):
        codigo = re.sub(r'\s', '', x['attributes']['CODIGO_RUTA'] or x['attributes']['NAME'] or '')
        if x.get('geometry') and codigo[:2] in ('AB', 'MB'): r[codigo] += [t for t in x['geometry']['paths'] if len(t) > 1]
    return gpd.GeoDataFrame({'codigo': list(r)}, geometry=[MultiLineString(t) for t in r.values()], crs=4326)


def que_pasan(lineas, limites):
    fila = collections.defaultdict(lambda: collections.Counter())
    l = lineas.to_crs(32616)
    for nivel in (3, 2, 1):
        zonas = limites.dissolve(limites.codigo.map(lambda c: '-'.join(c.split('-')[:{3: 99, 2: 3, 1: 2}[nivel]]))) if nivel < 3 else limites.set_index('codigo')
        z = zonas.to_crs(32616)
        dentro = gpd.overlay(l, z[['geometry']].reset_index(names='zona'), how='intersection', keep_geom_type=True)
        for x in dentro[dentro.length >= A_LO_LARGO].itertuples():
            fila[x.zona]['rutas_autobus' if x.codigo.startswith('AB') else 'rutas_microbus'] += 1
    return fila


def fallecidos(limites, nombres):
    """Personas fallecidas de 2021 a 2025, por distrito. Se pide el total ya contado."""
    n, sin = collections.Counter(), collections.Counter()
    u = 'Tabla_New_Fallecidos/FeatureServer/0'
    campo = pedir(u)['objectIdField']
    j = pedir(u + '/query', where="ANIO >= '2021' AND ANIO <= '2025'", groupByFieldsForStatistics='DEPARTAMENTO,DISTRITO', outStatistics=json.dumps([{'statisticType': 'count', 'onStatisticField': campo, 'outStatisticFieldName': 'n'}]), resultRecordCount=2000)
    for x in j['features']:
        a = x['attributes']; d, m = simple(a['DEPARTAMENTO'] or ''), simple(a['DISTRITO'] or '')
        # Hay distritos con el mismo nombre: la tabla les agrega el departamento.
        c = nombres.get((d, m)) or nombres.get((d, m.removesuffix(d))) or nombres.get((d, ALIAS.get((d, m), '')))
        if c: n[c] += a['n']
        else: sin[f"{a['DEPARTAMENTO']}, {a['DISTRITO']}"] += a['n']
    print('Sin distrito reconocible:', sum(sin.values()), 'de', sum(sin.values()) + sum(n.values()), dict(sin))
    return n


def tramos(lineas):
    cuenta = np.zeros((s.ALTO, s.ANCHO), 'uint16')
    for g in lineas.to_crs(3857).buffer(16):
        a, b, c, d = g.bounds
        x0, x1 = max(0, int((a - s.MALLA.c) / s.PASO) - 1), min(s.ANCHO, int((c - s.MALLA.c) / s.PASO) + 2)
        y0, y1 = max(0, int((s.MALLA.f - d) / s.PASO) - 1), min(s.ALTO, int((s.MALLA.f - b) / s.PASO) + 2)
        if x1 <= x0 or y1 <= y0: continue
        cuenta[y0:y1, x0:x1] += rasterize([(g, 1)], out_shape=(y1 - y0, x1 - x0), transform=s.from_origin(s.MALLA.c + x0 * s.PASO, s.MALLA.f - y0 * s.PASO, s.PASO, s.PASO), dtype='uint8', all_touched=True)
    # Cada recorrido se digitalizó aparte: los de una misma calle no caen exactos. Se toma el mayor número a unos 40 m.
    clase = np.digitize(cv2.dilate(cuenta, np.ones((5, 5), 'uint8')), DESDE).astype('uint8')
    print('Rutas en el tramo con más:', int(cuenta.max()))
    s.teselas('rutas', None, s.Z_MAX, reducir='maximo', clase=clase, colores=COLORES)


if __name__ == '__main__':
    limites = s.LIMITES.rename(columns={s.CLAVE: 'codigo'})[['codigo', 'geometry']]
    territorios = {c: n for c, n, nivel, _ in json.loads((s.RAIZ / 'src/datos/territorio-sv.json').read_text(encoding='utf8')) if nivel}
    nombres = {(simple(territorios['-'.join(c.split('-')[:2])]), simple(n)): c for c, n in territorios.items() if c.count('-') >= 3}
    lineas = rutas(); print(len(lineas), 'rutas con recorrido')
    pasan, muertes = que_pasan(lineas, limites), fallecidos(limites, nombres)
    zonas = sorted({z for c in limites.codigo for z in (c, '-'.join(c.split('-')[:3]), '-'.join(c.split('-')[:2]))})
    with (s.RAIZ / 'datos/capas/transporte.csv').open('w', newline='', encoding='utf8') as f:
        w = csv.writer(f, lineterminator='\n'); w.writerow(['territorio', 'rutas_bus', 'rutas_autobus', 'rutas_microbus', 'viales_fallecidos', 'flota_local'])
        # La flota con base en un distrito solo se publicó para el área metropolitana de San Salvador.
        local = {nombres.get((simple(d), simple('Ciudad Delgado' if m == 'Delgado' else m))): u for m, d, u in ((x['attributes']['Munic'], x['attributes']['NOM_DPTO'], x['attributes']['TOTAL_UNI']) for x in todo('PARQUE_VEH_AMSS_PUBLISH/FeatureServer/0', outFields='*', returnGeometry='false'))}
        assert None not in local and len(local) == 14
        for z in zonas:
            p, distrito = pasan[z], z.count('-') >= 3
            w.writerow([z, *(('', '', '') if z in SIN_RUTA else (p['rutas_autobus'] + p['rutas_microbus'], p['rutas_autobus'], p['rutas_microbus'])), muertes[z] if distrito else '', local.get(z, '')])
    with (s.RAIZ / 'datos/capas/flota.csv').open('w', newline='', encoding='utf8') as f:
        w = csv.writer(f, lineterminator='\n'); w.writerow(['territorio', 'flota', 'flota_autobuses', 'flota_microbuses', 'vehiculos'])
        por_nombre = {simple(n): c for c, n in territorios.items() if c.count('-') == 1}
        for a in sorted((x['attributes'] for x in todo('RUTAS_DPTO_PUBLISH/FeatureServer/0', outFields='*', returnGeometry='false')), key=lambda a: por_nombre[simple(a['DPTO'])]):
            assert a['UNIDADES_D'] == a['CANT_AB'] + a['CANT_MB']
            w.writerow([por_nombre[simple(a['DPTO'])], a['UNIDADES_D'], a['CANT_AB'], a['CANT_MB'], a['PARQUE_VEH']])
    puntos = [[x['attributes']['NOMBRE'].strip(), round(x['attributes']['Longitud'], 5), round(x['attributes']['Latitud'], 5)] for x in todo('Terminales/FeatureServer/0', outFields='NOMBRE,Latitud,Longitud', returnGeometry='false')]
    (s.RAIZ / 'public/geo/terminales.json').write_text(json.dumps(puntos, ensure_ascii=False, separators=(',', ':')), encoding='utf8')
    print(len(puntos), 'terminales')
    tramos(lineas)
