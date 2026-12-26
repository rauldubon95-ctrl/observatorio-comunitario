"""Límites de los 262 distritos que publica el censo 2024, unidos sin huecos y simplificados.

Uso: python3 scripts/territorio/limites.py   (después: npm run territorio)
Salida: datos/territorio/limites-censo2024.geojson
"""
import csv, json, urllib.parse, urllib.request
from pathlib import Path
import geopandas as gpd, shapely
RAIZ = Path(__file__).resolve().parents[2]
CAPA = 'https://services.arcgis.com/Idz676Tz2hYbp5Tg/arcgis/rest/services/Censo_2024_-_Población_por_distrito_(El_Salvador)/FeatureServer/0/query'
CODIGOS = {f['bcr']: f['territorio'] for f in csv.DictReader((RAIZ / 'datos/capas/codigos/bcr.csv').open(encoding='utf8'))}

formas = []
while len(formas) < 262:
    consulta = urllib.parse.urlencode(dict(where='1=1', outFields='cod_distrito', outSR=4326, resultOffset=len(formas), resultRecordCount=60, f='geojson'))
    with urllib.request.urlopen(f'{urllib.parse.quote(CAPA, safe=":/")}?{consulta}', timeout=120) as r: nuevas = json.load(r)['features']
    if not nuevas: raise SystemExit('La capa vino incompleta')
    formas += nuevas
g = gpd.GeoDataFrame.from_features(formas, crs=4326).to_crs(32616)
g['c'] = [CODIGOS[str(c).zfill(6)] for c in g.cod_distrito]
g = g.sort_values('c')
assert g.c.nunique() == 262 and g.c.notna().all()
original = g.make_valid()
# Entre distritos vecinos hay huecos y traslapes de pocos metros: se cierran los de menos de 60 m.
unidos = shapely.coverage_clean(original.values, gap_width=60, snapping_distance=15)
assert shapely.coverage_is_valid(unidos)
simples = shapely.coverage_simplify(unidos, 60)
cambio = max(abs(a.area - b.area) / b.area for a, b in zip(simples, original))
assert cambio < 0.005, cambio
gpd.GeoDataFrame({'c': g.c.values}, geometry=simples, crs=32616).to_crs(4326).to_file(
    RAIZ / 'datos/territorio/limites-censo2024.geojson', driver='GeoJSON', COORDINATE_PRECISION=5)
print(f'262 distritos. Mayor cambio de superficie: {cambio:.2%}')
