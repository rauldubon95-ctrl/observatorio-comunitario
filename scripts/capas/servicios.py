"""Escuelas, salud, sistemas de agua, emergencias, riesgo y áreas protegidas por distrito, y los centros escolares para el mapa.

    pip install geopandas
    python scripts/capas/servicios.py ESCUELAS_OSM.geojson

ESCUELAS_OSM es «Education Facilities (OSM), GeoJSON», de data.humdata.org/dataset/hotosm_slv_education_facilities.
Todo lo demás se descarga de las capas públicas que se citan en la migración 12. Aquí solo se suma: ningún valor se estima.
"""
import collections
import difflib
import json
import re
import sys
import unicodedata
import urllib.parse
import urllib.request
import csv
import geopandas as gpd
from shapely.geometry import Polygon
from tabulados import RAIZ, guardar

CAPAS = 'https://services.arcgis.com/Idz676Tz2hYbp5Tg/arcgis/rest/services/'
AREAS = 'https://services6.arcgis.com/DO1cMKsePeciYDRE/arcgis/rest/services/Layers/FeatureServer/6'
CODIGOS = {f['bcr']: f['territorio'] for f in csv.DictReader((RAIZ / 'datos/capas/codigos/bcr.csv').open(encoding='utf8'))}

def pedir(url, **p):
    with urllib.request.urlopen(f'{urllib.parse.quote(url, safe=":/()")}?{urllib.parse.urlencode({"f": "json", **p})}', timeout=90) as r:
        return json.load(r)

def capa(url, campos, lugar=False, pagina=2000):
    filas = []
    while True:
        r = pedir(url + '/query', where='1=1', outFields=campos, outSR=4326, returnGeometry=str(lugar).lower(), resultOffset=len(filas), resultRecordCount=pagina, orderByFields='OBJECTID' if 'Centros' not in url else 'ObjectId')
        filas += [{**x['attributes'], 'g': x.get('geometry')} for x in r['features']]
        if len(r['features']) < pagina and not r.get('exceededTransferLimit'):
            assert len(filas) == pedir(url + '/query', where='1=1', returnCountOnly='true')['count']
            return filas

def distrito(x):
    return CODIGOS.get(str(int(x['cod_distrito'])).zfill(6)) if x.get('cod_distrito') else None

def limpio(s):
    return re.sub(r'\s+', ' ', re.sub(r'[^a-z0-9 ]', ' ', unicodedata.normalize('NFD', s.lower()).encode('ascii', 'ignore').decode())).strip()

TILDES = {'canton': 'cantón', 'caserio': 'caserío', 'educacion': 'educación', 'republica': 'república', 'jose': 'José', 'martin': 'Martín', 'colon': 'Colón', 'morazan': 'Morazán', 'simon': 'Simón', 'bolivar': 'Bolívar', 'lotificacion': 'lotificación', 'parvularia': 'parvularia', 'maria': 'María', 'angel': 'Ángel', 'jesus': 'Jesús', 'garcia': 'García', 'gonzalez': 'González', 'hernandez': 'Hernández', 'martinez': 'Martínez', 'rodriguez': 'Rodríguez', 'lopez': 'López', 'perez': 'Pérez', 'ramirez': 'Ramírez'}
MENORES = {'de', 'del', 'la', 'las', 'los', 'el', 'y', 'e', 'en', 'a'}
def titulo(s):
    """Los nombres vienen en mayúsculas y sin tildes. Solo se corrige lo que no deja dudas."""
    s = re.sub(r'\s+', ' ', s.replace('"', ' ')).replace(' ,', ',').strip()
    partes = [re.match(r'([\w.]*)(.*)', p, re.S).groups() for p in s.lower().split(' ')]
    lugar = {'canton', 'caserio', 'colonia', 'hacienda', 'comunidad', 'lotificacion', 'finca', 'barrio', 'cooperativa'}
    escribir = lambda p, n: p if p in MENORES and n and partes[n - 1][0] not in lugar else (lambda t: t[:1].upper() + t[1:])(TILDES.get(p, p))
    return ' '.join(escribir(p, n) + fin for n, (p, fin) in enumerate(partes))

def escuelas(suma, osm):
    centros = capa(CAPAS + 'Centros_escolares_de_El_Salvador/FeatureServer/0', 'codigo_ce,nombre,zona,aulas,docentes,matricula,cod_distrito', True)
    puntos = gpd.GeoDataFrame(centros, geometry=gpd.points_from_xy([x['g']['x'] for x in centros], [x['g']['y'] for x in centros]), crs=4326).to_crs(32616)
    otros = osm[osm['name'].notna()].to_crs(32616)
    otros = otros.set_geometry(otros.centroid)
    indice, por_departamento, unidos = otros.sindex, collections.defaultdict(lambda: collections.defaultdict(list)), 0
    genericas = r'\b(centro escolar|complejo educativo|instituto nacional|escuela|canton|caserio|de|la|el|los|las|publica)\b'
    esencia = lambda s: limpio(re.sub(genericas, ' ', limpio(s)))
    for x, p in zip(centros, puntos.geometry):
        t = distrito(x)
        if not t: continue
        suma[t]['escuelas'] += 1; suma[t]['matricula'] += x['matricula']; suma[t]['docentes'] += x['docentes']
        # Coincide con OpenStreetMap si hay un centro a menos de 1 km con casi el mismo nombre.
        cerca = [(difflib.SequenceMatcher(None, esencia(x['nombre']), esencia(o['name'])).ratio(), o['id']) for _, o in otros.iloc[indice.query(p.buffer(1000))].iterrows() if esencia(o['name']) and o.geometry.distance(p) <= 1000]
        mejor = max(cerca, default=(0, ''))
        enlace = mejor[1] if mejor[0] >= 0.8 else ''
        unidos += bool(enlace)
        por_departamento['-'.join(t.split('-')[:2])][t].append([x['codigo_ce'], titulo(x['nombre']), round(x['g']['x'], 5), round(x['g']['y'], 5), 1 if x['zona'] == 'Rural' else 0, x['aulas'], x['docentes'], x['matricula'], enlace])
    destino = RAIZ / 'public/geo/escuelas'
    destino.mkdir(exist_ok=True)
    for d, por_distrito in por_departamento.items():
        (destino / f'{d}.json').write_text(json.dumps({t: sorted(v, key=lambda c: -c[7]) for t, v in sorted(por_distrito.items())}, ensure_ascii=False, separators=(',', ':')), encoding='utf8')
    print(f'{len(centros)} centros, {sum(len(v) for d in por_departamento.values() for v in d.values())} con distrito, {unidos} coinciden con OpenStreetMap ({len(otros)} centros con nombre)')

def areas_protegidas(suma):
    limites = gpd.GeoDataFrame.from_features(pedir_poligonos(), crs=4326).to_crs(32616)
    formas, sin_contorno = [], []
    for x in capa(AREAS, 'NOMBRE,OBJECTID', True, 100):
        if not x['g']: sin_contorno.append(x['NOMBRE']); continue
        forma = None
        for anillo in x['g']['rings']:
            if len(anillo) > 3: forma = Polygon(anillo).buffer(0) if forma is None else forma.symmetric_difference(Polygon(anillo).buffer(0))
        formas.append(forma)
    todas = gpd.GeoSeries(formas, crs=4326).to_crs(32616).buffer(0).union_all()
    for c, forma in zip(limites['cod_distrito'], limites.geometry.make_valid()): suma[CODIGOS[str(c).zfill(6)]]['protegida_km2'] = round(forma.buffer(0).intersection(todas).area / 1e6, 1)
    assert sin_contorno == ['Montecristo'], sin_contorno
    suma['SV-SA-NORTE-METAPAN']['protegida_km2'] = None

def pedir_poligonos():
    """Límites de los distritos que publica el censo 2024: los mismos con que se midió la superficie."""
    url, r = 'https://services.arcgis.com/Idz676Tz2hYbp5Tg/arcgis/rest/services/Censo_2024_-_Población_por_distrito_(El_Salvador)/FeatureServer/0/query', []
    while len(r) < 262: r += pedir(url, where='1=1', outFields='cod_distrito', outSR=4326, resultOffset=len(r), resultRecordCount=60, f='geojson')['features']
    return r

if __name__ == '__main__':
    suma = {t: collections.Counter() for t in CODIGOS.values()}
    escuelas(suma, gpd.read_file(sys.argv[1]))
    for x in capa(CAPAS + 'Establecimientos_salud_MINSAL_El_Salvador/FeatureServer/0', 'categoria,cod_distrito'):
        if x['categoria'] in ('Hospital', 'Unidad de salud', 'Casa de salud'): suma[distrito(x)]['unidades_salud'] += 1
    for x in capa(CAPAS + 'Sistemas_agua_comunitarios_El_Salvador/FeatureServer/0', 'viviendas_abastecidas,agua_clorada,cod_distrito'):
        s = suma[distrito(x)]
        s['sistemas_agua'] += 1; s['viviendas_sistema'] += x['viviendas_abastecidas'] or 0; s['sistemas_sin_cloro'] += x['agua_clorada'] != 'Sí'
    for x in capa(CAPAS + 'Registro_Nacional_Emergencias_El_Salvador/FeatureServer/0', 'anio,evento,cod_distrito'):
        t, e = distrito(x), x['evento']
        if not t or x['anio'] not in (2023, 2024, 2025): continue
        suma[t]['emergencias_lluvia'] += e in ('Lluvias', 'Vientos', 'Inundación por lluvia', 'Desbordamiento') or e.startswith(('Movimiento de ladera', 'Crecida'))
        suma[t]['incendios'] += e == 'Incendio'
    for x in capa(CAPAS + 'Indice_riesgo_INFORM_distritos_El_Salvador/FeatureServer/0', 'indice_riesgo,amenaza_deslizamiento,amenaza_inundacion,amenaza_sequia,cod_distrito'):
        suma[distrito(x)].update(riesgo=x['indice_riesgo'], deslizamiento=x['amenaza_deslizamiento'], inundacion=x['amenaza_inundacion'], sequia=x['amenaza_sequia'])
    areas_protegidas(suma)
    columnas = ['escuelas', 'matricula', 'docentes', 'unidades_salud', 'sistemas_agua', 'viviendas_sistema', 'sistemas_sin_cloro', 'emergencias_lluvia', 'incendios', 'riesgo', 'deslizamiento', 'inundacion', 'sequia', 'protegida_km2']
    guardar('distritos.csv', {t: {c: s[c] for c in columnas} for t, s in suma.items()}, columnas)
