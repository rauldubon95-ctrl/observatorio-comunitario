"""Contornos de los sitios Ramsar y de las áreas naturales protegidas, y los datos ambientales por distrito.

    pip install geopandas
    python scripts/capas/ambiente.py CARPETA_DE_TRABAJO

CARPETA_DE_TRABAJO es la que usó satelite.py: de ahí se toma satelite.json.
Escribe public/geo/ambiente.json y datos/capas/satelite.csv.
Los contornos Ramsar vienen de la Autoridad Salvadoreña del Agua; el de Los Cóbanos, del Ministerio de Medio Ambiente.
El número, la fecha y la superficie son los de la lista oficial de la Convención de Ramsar.
"""
import csv
import json
import pathlib
import re
import sys
import urllib.parse
import urllib.request

import geopandas as gpd

RAIZ = pathlib.Path(__file__).resolve().parents[2]
T = pathlib.Path(sys.argv[1])
ASA = 'https://services8.arcgis.com/8C5rJdvqUvN2f8rY/arcgis/rest/services/RAMSAR_declarados/FeatureServer/599'
MARN = 'https://services6.arcgis.com/DO1cMKsePeciYDRE/arcgis/rest/services/'
# número: nombre, designación, hectáreas, palabras que lo identifican en las capas, qué protege y qué lo amenaza según su ficha.
SITIOS = {
    970: ('Laguna El Jocotal', '1999-01-22', 4479, 'jocotal|san juan', 'Lagunas de agua dulce al pie del volcán Chaparrastique.', 'Baja del nivel del agua, contaminación y pesca, caza y ganadería sin control.'),
    1586: ('Bahía de Jiquilisco', '2005-10-31', 63500, 'jiquilisco', 'Manglares y playas donde anidan tortugas marinas y aves de costa.', 'Extracción excesiva de huevos de tortuga.'),
    1592: ('Embalse Cerrón Grande', '2005-11-22', 60698, 'cerron', 'Embalse del río Lempa con gran variedad de peces y patos.', 'Contaminación, deforestación, erosión y jacinto de agua.'),
    1899: ('Laguna de Olomega', '2010-02-02', 7556.8, 'olomega', 'Laguna de agua dulce con bosque seco alrededor.', 'Contaminación, sobrepesca, deforestación, ganadería e incendios.'),
    1924: ('Complejo Güija', '2010-12-16', 10180, 'guija', 'Lagos y bosque seco que reciben miles de aves migratorias.', 'Jacinto de agua, avance de cultivos, quemas y falta de saneamiento.'),
    1935: ('Complejo Jaltepeque', '2011-02-02', 49454, 'jaltepeque', 'Estero, manglares, playas y ríos.', 'Deforestación para cultivos y ganado, caza ilegal y vertidos.'),
    2207: ('Complejo Barra de Santiago', '2014-01-16', 11519, 'santiago', 'Manglares, pantanos de palma y playas de cuatro especies de tortugas marinas.', 'Construcción sin regular, caña de azúcar, sobrepastoreo, tala y contaminación.'),
    2419: ('Complejo Los Cóbanos', '2019-02-02', 21312, 'cobanos', 'La única formación de arrecife entre México y Costa Rica.', 'Asentamientos no autorizados.'),
}


def capa(url, campos):
    with urllib.request.urlopen(f"{url}/query?{urllib.parse.urlencode({'where': '1=1', 'outFields': campos, 'outSR': 4326, 'f': 'geojson'})}", timeout=120) as r: return gpd.GeoDataFrame.from_features(json.load(r)['features'], crs=4326)


def dibujo(g, metros):
    """Contorno simplificado, con cuatro decimales (unos 11 m)."""
    g = gpd.GeoSeries([g], crs=4326).to_crs(32616).make_valid().buffer(0).simplify(metros).buffer(0).to_crs(4326).iloc[0]
    partes = [p for p in getattr(g, 'geoms', [g]) if p.geom_type == 'Polygon' and p.area > 2e-6]
    redondo = lambda a: [[round(x, 4), round(y, 4)] for x, y in a.coords]
    # d3 espera el borde exterior en el sentido de las agujas del reloj.
    giro = lambda c, reloj: c if (sum((b[0] - a[0]) * (b[1] + a[1]) for a, b in zip(c, c[1:])) > 0) == reloj else c[::-1]
    return {'type': 'MultiPolygon', 'coordinates': [[giro(redondo(p.exterior), True), *(giro(redondo(i), False) for i in p.interiors if len(i.coords) > 8)] for p in partes]}


limpio = lambda s: re.sub(r'[^a-z ]', '', str(s).lower().translate(str.maketrans('áéíóúüñ', 'aeiouun')))
asa, marn = capa(ASA, 'NOMBRE'), capa(MARN + 'Sitios_RAMSAR/FeatureServer/0', 'NOMBRE')
distritos = gpd.read_file(RAIZ / 'datos/territorio/limites-censo2024.geojson'); clave = next(c for c in distritos.columns if distritos[c].astype(str).str.startswith('SV-').all())
figuras, zonas = [], []
for numero, (nombre, fecha, ha, forma, que, amenaza) in SITIOS.items():
    origen = marn if numero == 2419 else asa
    g = origen[origen.NOMBRE.map(limpio).str.contains(forma)].to_crs(32616).make_valid().union_all()
    medida = g.area / 1e4
    assert abs(medida / ha - 1) < 0.07, (nombre, medida, ha)
    zonas.append(g)
    tocan = distritos.to_crs(32616); toca = tocan[tocan.intersection(g).area > 5e4][clave].tolist()
    figuras.append({'type': 'Feature', 'properties': {'t': 'ramsar', 'n': nombre, 'id': numero, 'fecha': fecha, 'ha': ha, 'que': que, 'amenaza': amenaza, 'd': toca}, 'geometry': dibujo(gpd.GeoSeries([g], crs=32616).to_crs(4326).iloc[0], 45)})
    print(numero, nombre, round(medida), 'ha medidas;', ha, 'oficiales;', len(toca), 'distritos')
anp = capa(MARN + 'Layers/FeatureServer/6', '*'); campo = next(c for c in anp.columns if c.lower().startswith('nom')); print('Áreas protegidas:', len(anp), list(anp.columns)[:14])
json.dump({'type': 'FeatureCollection', 'features': figuras}, open(T / 'ramsar.json', 'w'))
anp['nombre'] = anp[campo].map(lambda s: re.sub(r'\s+', ' ', str(s or '')).strip())
for nombre, g in anp.dissolve('nombre').geometry.items():
    d = dibujo(g, 60)
    if d['coordinates']: figuras.append({'type': 'Feature', 'properties': {'t': 'anp', 'n': nombre}, 'geometry': d})
(RAIZ / 'public/geo/ambiente.json').write_text(json.dumps({'type': 'FeatureCollection', 'features': figuras}, ensure_ascii=False, separators=(',', ':')), encoding='utf8')
todo = gpd.GeoSeries(zonas, crs=32616).union_all()
ramsar = {c: round(g.intersection(todo).area / 1e6, 2) for c, g in zip(distritos[clave], distritos.to_crs(32616).geometry)}
sat = json.loads((T / 'satelite.json').read_text())
with (RAIZ / 'datos/capas/satelite.csv').open('w', newline='', encoding='utf8') as f:
    w = csv.writer(f, lineterminator='\n'); w.writerow(['territorio', 'arboles_ha', 'arboles2000_ha', 'perdida_ha', 'construido_ha', 'ramsar_km2'])
    for c in sorted(sat): w.writerow([c, sat[c]['arboles_ha'], sat[c]['arboles2000_ha'], sat[c]['perdida_ha'], sat[c]['construido_ha'], ramsar[c]])
print('Ramsar en tierra y agua dentro de distritos:', round(sum(ramsar.values())), 'km²')
