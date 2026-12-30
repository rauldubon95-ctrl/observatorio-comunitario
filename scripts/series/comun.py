"""Lo que comparten los programas de las series: nombres de territorios y escritura de archivos.

En 2007 había 262 municipios. La Ley Especial para la Reestructuración Municipal los volvió distritos de 44 municipios, así que cada municipio
de 2007 es un distrito de hoy. Aquí se empareja cada nombre viejo con su código actual. La ley no movió límites, pero los dos censos pueden no
haber ubicado igual a las comunidades de la orilla: `construir.mjs` señala los distritos donde la población y los registros vitales no calzan.
"""
import csv
import json
import re
import unicodedata
from pathlib import Path

RAIZ = Path(__file__).resolve().parents[2]
SALIDA = RAIZ / 'datos/series'
TERRITORIOS = [t[:3] for t in json.loads((RAIZ / 'src/datos/territorio.json').read_text(encoding='utf8'))]


def simple(t):
    return ''.join(c for c in unicodedata.normalize('NFD', str(t).lower()) if c.isalpha())


DEPARTAMENTOS = {simple(n): c for c, n, nivel in TERRITORIOS if nivel == 1}
CODIGOS = [c for c, _, nivel in TERRITORIOS if nivel == 1]
DISTRITOS = {}
for c, n, nivel in TERRITORIOS:
    if nivel == 3: DISTRITOS.setdefault('-'.join(c.split('-')[:2]), {})[simple(n)] = c
TODOS = [c for c, _, nivel in TERRITORIOS if nivel == 3]

# Nombres cortos o mal escritos en las publicaciones oficiales. El departamento evita confundir homónimos.
OTRO_NOMBRE = {
    ('SV-CH', 'cancasque'): 'sanjosecancasque', ('SV-CH', 'cancasqque'): 'sanjosecancasque', ('SV-CH', 'lasflores'): 'sanjoselasflores', ('SV-SS', 'delgado'): 'ciudaddelgado',
    ('SV-SM', 'sanantonio'): 'sanantoniodelmosco', ('SV-SM', 'chiirilagua'): 'chirilagua', ('SV-SM', 'chiriligua'): 'chirilagua', ('SV-SM', 'sanrafael'): 'sanrafaeloriente',
    ('SV-UN', 'sanjose'): 'sanjoselafuente', ('SV-UN', 'meangueradegolfo'): 'meangueradelgolfo', ('SV-MO', 'oscicala'): 'osicala',
    ('SV-SO', 'santodomingo'): 'santodomingodeguzman', ('SV-LI', 'opico'): 'sanjuanopico', ('SV-PA', 'sanluis'): 'sanluistalpa',
}
DEPARTAMENTOS_MAL_ESCRITOS = {'chalatenang': 'SV-CH', 'cabaas': 'SV-CA'}


def departamento(nombre):
    s = simple(nombre)
    return DEPARTAMENTOS.get(s) or DEPARTAMENTOS_MAL_ESCRITOS.get(s)


def distrito(dep, nombre):
    s = simple(nombre)
    return DISTRITOS.get(dep, {}).get(OTRO_NOMBRE.get((dep, s), s))


def texto(v):
    return '' if v is None else str(int(v)) if float(v) == int(v) else repr(float(v))


def guardar(nombre, columnas, filas):
    """filas: {territorio: [valores en el orden de las columnas]}"""
    with (SALIDA / nombre).open('w', newline='', encoding='utf8') as f:
        w = csv.writer(f, lineterminator='\n')
        w.writerow(columnas)
        for t in sorted(filas): w.writerow([*(t if isinstance(t, tuple) else (t,)), *map(texto, filas[t])])
    print(f'{nombre}: {len(filas)} filas, {len(columnas) - 1} columnas')


def cuadra(que, por_distrito, por_departamento, total):
    """Los distritos tienen que sumar lo mismo que su departamento, y los departamentos lo mismo que el país."""
    assert set(por_distrito) == set(TODOS), (que, set(TODOS) ^ set(por_distrito))
    for d, n in por_departamento.items():
        suma = sum(v for c, v in por_distrito.items() if c.startswith(d + '-'))
        assert suma == n, (que, d, suma, n)
    assert sum(por_departamento.values()) == total, (que, sum(por_departamento.values()), total)


def numeros(linea):
    return [int(x.replace(',', '')) for x in re.findall(r'(?<![\w.])\d{1,3}(?:,\d{3})+(?![\d.])|(?<![\w.,])\d+(?![\w.,])', linea)]
