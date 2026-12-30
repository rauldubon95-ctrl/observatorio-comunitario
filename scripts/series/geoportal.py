"""Censo de 2024 por distrito, de las tablas abiertas del geoportal: datos/series/censo-2024-geoportal.csv y datos/series/edades-2024.csv.

    python scripts/series/geoportal.py

Lee los servicios públicos con que el Banco Central de Reserva alimenta poblacion.bcr.gob.sv. Aquí van los datos que no estaban en los tabulados que usa censo_2024.py.
Cada tabla se compara con lo que ya estaba publicado; si algo no coincide, el programa se detiene.
En la tabla de migración interna los títulos están al revés: lo que llama «origen» es donde la persona vive, y «residencia», donde nació.
Se comprueba contra la capa del mapa, que sí dice cuánta gente de cada distrito nació en otro lugar.
"""
import csv
import json
import urllib.parse
import urllib.request

from comun import RAIZ, SALIDA, TODOS, guardar

SERVICIOS = 'https://services8.arcgis.com/xSn1Pefr3M9zkw7Z/arcgis/rest/services/'
BCR = {f['bcr']: f['territorio'] for f in csv.DictReader((RAIZ / 'datos/capas/codigos/bcr.csv').open(encoding='utf8'))}
MAPA = {f['territorio']: f for f in csv.DictReader((RAIZ / 'datos/capas/distritos.csv').open(encoding='utf8'))}
CENSO = {f['territorio']: f for f in csv.DictReader((SALIDA / 'censo-2024.csv').open(encoding='utf8'))}


def bajar(servicio, capa, distrito):
    """Las filas de una tabla que son de un distrito. Las demás son totales o textos de los menús de la página."""
    r = []
    while True:
        q = urllib.parse.urlencode({'where': '1=1', 'outFields': '*', 'returnGeometry': 'false', 'resultOffset': len(r), 'resultRecordCount': 1000, 'f': 'json'})
        d = json.load(urllib.request.urlopen(f'{SERVICIOS}{urllib.parse.quote(servicio)}/FeatureServer/{capa}/query?{q}', timeout=90))
        r += [f['attributes'] for f in d['features']]
        if not d.get('exceededTransferLimit'): break
    return [(BCR[c], f) for f in r if (c := str(f[distrito]).zfill(6)) in BCR]


def sumar(filas, valor):
    r = dict.fromkeys(TODOS, 0)
    for t, f in filas: r[t] += valor(f) or 0
    return r


if __name__ == '__main__':
    todo = {}
    nivel = bajar('Población_de_3_años_y_más_por_grado_de_escolaridad_Municipio_y_distrito', 0, 'id_distrito')
    en = lambda codigos, campo='Total': sumar(nivel, lambda f: f[campo] if f['Grado_de_escolaridad'][:2] in codigos else 0)
    assert all(n == int(MAPA[t]['personas_3']) for t, n in sumar(nivel, lambda f: f['Total']).items())
    todo['bachillerato'], todo['universidad'], todo['mujeres_universidad'] = en({'07', '08', '09', '10', '11'}), en({'09', '10', '11'}), en({'09', '10', '11'}, 'Mujeres')

    letras = bajar('Tabla_Analfabetismo_Indicadores', 0, 'id_distrito')
    assert all(f['tot'] == int(CENSO[t]['analfabetas_10']) == f['hom'] + f['muj'] for t, f in letras)
    todo['mujeres_analfabetas_10'] = sumar(letras, lambda f: f['muj'])

    origen = dict(bajar('capas_migracion_interna', 2, 'id_dis'))
    for k, campo in {'con_origen': 'Total', 'nacio_aqui': 'Aquí__en_este_mismo_lugar___mun', 'nacio_otro': 'En_otro_lugar___municipio', 'nacio_pais': 'En_otro_país'}.items(): todo[k] = {t: f[campo] for t, f in origen.items()}
    viven = sumar(bajar('Insight_migración_interna_3era_entrega', 0, 'ID_distrito_origen'), lambda f: f['Total_de_personas'])
    assert all(0 <= todo['nacio_otro'][t] - n <= max(5, 0.11 * todo['nacio_otro'][t]) for t, n in viven.items())  # Falta quien no dijo en qué distrito nació.
    print(f"De quienes nacieron en otro distrito, se sabe en cuál: {100 * sum(viven.values()) / sum(todo['nacio_otro'].values()):.1f}%")
    todo['viven_fuera'] = sumar(bajar('Insight_migración_interna_3era_entrega', 0, 'ID_distrito_residencia'), lambda f: f['Total_de_personas'])

    todo['exterior'] = sumar(bajar('Emi_Insight_Preliminar', 0, 'id_dist'), lambda f: f['Total'])
    activas = bajar('CNPV___Población_económicamente_activa_COMPLETO_WFL1', 6, 'id_distrito')
    assert all(abs(f['Proporcion'] - f['total'] / int(CENSO[t]['personas_10'])) < 1e-6 for t, f in activas)
    todo['activas'] = sumar(activas, lambda f: f['total'])
    ocupadas = bajar('p_ocupada_por_sexo', 0, 'ID_distrito')
    assert all(f['Total'] == int(MAPA[t]['ocupadas']) == f['F1__Hombre'] + f['F2__Mujer'] for t, f in ocupadas)
    todo['mujeres_ocupadas'] = sumar(ocupadas, lambda f: f['F2__Mujer'])
    assert all(set(v) == set(TODOS) for v in todo.values())
    guardar('censo-2024-geoportal.csv', ['territorio', *todo], {t: [v[t] for v in todo.values()] for t in TODOS})

    gente = dict(bajar('capas_población_1', 6, 'Dis_id'))
    grupo = lambda f, s, desde, hasta: sum(f[f'{s}_{a}_{a + 4}'] or 0 for a in range(desde, hasta, 5))
    mas = lambda f, s: grupo(f, s, 85, 95) + (f[f'{s}_95_o_mas'] or 0)
    edades = {t: [n for s in 'HM' for n in (*(grupo(f, s, a, a + 5) for a in range(0, 85, 5)), mas(f, s))] for t, f in gente.items()}
    assert all(sum(e) == int(MAPA[t]['poblacion']) for t, e in edades.items())
    guardar('edades-2024.csv', ['territorio', *(f'{s}_{g}' for s in 'hm' for g in range(0, 86, 5))], edades)
