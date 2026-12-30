"""Lo que el tomo IV del censo de 2007 publicó por municipio: datos/series/censo-2007-tomo-iv.csv y datos/series/edades-2007.csv.

    pip install openpyxl          (y el programa pdftotext)
    python scripts/series/tomo_iv.py CARPETA

CARPETA contiene, del repositorio del Banco Central de Reserva (bcr.gob.sv/documental, «Censo de Población y Vivienda 2007»):
  TomoIV1.pdf   Tomo IV, volumen I, características generales de los municipios
  TomoIV2.pdf   Tomo IV, volumen II, características educativas y población económicamente activa
  09_Analfabetismo.xlsx

Solo se guardan conteos. Cada columna tiene que sumar lo mismo por distrito, por departamento y en todo el país; si no, el programa se detiene.
Los errores de la publicación que se encontraron:
  - Migración interna (volumen I, cuadro 6): en Izalco, Comasagua, Sensuntepeque y Estanzuelas la columna «no migrante» tiene cifras cambiadas y la fila no suma.
    Las demás columnas sí cuadran con el país, así que quienes nacieron ahí se calculan restando del total a quienes llegaron de otro lugar.
  - Actividad económica (volumen II, cuadro 6): el renglón del total y el de mujeres de Cuscatancingo traen sumado el total de Delgado. Se les resta.
  - Edades (volumen I, cuadro 3): unos municipios difieren en pocas personas de la población del cuadro 1. Se guardan como están; sirven para repartir por edad.
"""
import csv
import re
import subprocess
import sys
from pathlib import Path

from censo_2007 import municipios
from comun import CODIGOS, DISTRITOS, SALIDA, TODOS, cuadra, departamento, distrito, guardar, numeros, simple

CARPETA = Path(sys.argv[1])


def parte(tomo, desde, hasta=None):
    t = subprocess.run(['pdftotext', '-layout', str(CARPETA / f'{tomo}.pdf'), '-'], capture_output=True, check=True).stdout.decode('utf8')
    t = t.replace('\u2010', '-').replace('\u2011', '-').replace('\xa0', ' ').split('\n')
    corte = lambda patron, i=0: next(k for k in range(i, len(t)) if re.search(patron, t[k]))
    a = corte(desde)
    return t[a:corte(hasta, a + 1) if hasta else len(t)]


def lugar(dep, nombre):
    if c := distrito(dep, nombre): return c
    # Los nombres largos salen cortados: «Concepción Quezaltepeq».
    s = simple(nombre)
    c = [v for k, v in DISTRITOS.get(dep, {}).items() if len(s) >= 12 and k.startswith(s)]
    return c[0] if len(c) == 1 else None


def leer(lineas, renglones, minimo):
    """{lugar: {nombre: números}}. «renglones» son los que se buscan debajo de cada lugar, antes de separar urbano y rural.
    'total' es el renglón que lleva el nombre del lugar o el que dice TOTAL justo debajo."""
    r, dep, actual, abierto = {}, None, None, False
    for l in lineas:
        n = re.sub(r'^\s*\d+\s*-\s*(?=[^\d\s])', '', re.split(r'\s{2,}(?=[-\d])|\s(?=-?\d[\d,]*\s)', l.strip())[0])
        n = n.strip() if re.match(r'\s*\d+ - \d+', n) or '%' in n else re.sub(r'(?<=\D)[\d,.\s]+$', '', n).strip()
        if not n: continue
        d, q = re.sub(r'^(TOTAL )?DEPARTAMENTO( DE)?\s*-?\s*', '', n, flags=re.I), None
        if re.match('TOTAL PA[IÍ]S', n) and 'SV' not in r: q = 'SV'  # Más adelante lo dice por error en el renglón de San Vicente.
        elif n.isupper() and departamento(d): q = dep = departamento(d)
        elif not n.isupper() and dep: q = lugar(dep, n)
        if q:
            actual = r.setdefault(q, {}); abierto = not actual
            v = numeros(re.sub(r'^\s*\d+\s*-\s*(?=[^\d\s])', '', l.strip()))
            if abierto and len(v) >= minimo: actual['total'] = v
            continue
        if actual is None or not abierto: continue
        if re.match('[AÁ]REA (URBANA|RURAL)', n, re.I): abierto = False; continue
        v = numeros(re.sub(r'^\s*(\d+\s*-\s*\d+|\d+ y m[aá]s|00)\s', '', l))
        for patron, nombre in {'TOTAL( DEPARTAMENTO| PA[IÍ]S)?$': 'total', **renglones}.items():
            if nombre not in actual and len(v) >= minimo and re.match(patron, n, re.I): actual[nombre] = v; break
    faltan = set(TODOS) - set(r)
    assert not faltan and 'SV' in r, faltan
    return r


if __name__ == '__main__':
    datos = {c: {} for c in TODOS}

    def poner(nombre, r, valor):
        cuadra(nombre, {c: valor(r[c]) for c in TODOS}, {d: valor(r[d]) for d in CODIGOS}, valor(r['SV']))
        for c in TODOS: datos[c][nombre] = valor(r[c])

    hogar = leer(parte('TomoIV1', 'POBLACIÓN TOTAL POR RELACIÓN O PARENTESCO', r'CUADRO 5\s+POBLACIÓN DE 12'), {'Mujeres': 'mujeres'}, 8)
    poner('hogares', hogar, lambda x: x['total'][1])
    poner('jefas', hogar, lambda x: x['mujeres'][1])

    migra = leer(parte('TomoIV1', 'POBLACIÓN NACIDA EN EL PAÍS NO MIGRANTE', r'CUADRO 7\s*$'), {}, 7)
    for i, k in ((0, 'poblacion'), (2, 'nacio_otro'), (5, 'nacio_pais'), (3, 'viven_fuera')): poner(k, migra, lambda x, i=i: x['total'][i])
    for c in TODOS: datos[c]['nacio_aqui'] = datos[c]['poblacion'] - datos[c]['nacio_otro'] - datos[c]['nacio_pais']
    assert sum(datos[c]['nacio_otro'] for c in TODOS) == sum(datos[c]['viven_fuera'] for c in TODOS)  # Quien salió de un municipio llegó a otro.
    print('Fila que no suma en la publicación:', *[c for c in TODOS if datos[c]['nacio_aqui'] != migra[c]['total'][1]])

    poner('exterior', leer(parte('TomoIV1', r'CUADRO 8\s+SALVADOREÑOS', r'CUADRO 9\s*$'), {}, 8), lambda x: x['total'][0])

    # Columnas: total, parvularia, primer ciclo y sus tres grados, segundo, tercero, bachillerato y sus cuatro años, y cinco niveles superiores.
    nivel = leer(parte('TomoIV2', 'CON EDUCACIÓN FORMAL, POR NIVEL, GRADOS', r'CUADRO 5\s+POBLACIÓN'), {'Mujeres': 'mujeres'}, 20)
    for x in nivel.values():
        for k, v in x.items():
            v += [0] * (24 - len(v))  # Zacatecoluca, mujeres: la celda de doctorado está vacía y la fila suma sin ella.
            assert v[0] == v[1] + sum(sum(v[a:b]) for a, b in ((3, 6), (7, 10), (11, 14), (15, 24))), (k, v)
    poner('bachillerato', nivel, lambda x: x['total'][14] + sum(x['total'][19:24]))
    poner('universidad', nivel, lambda x: sum(x['total'][20:24]))
    poner('mujeres_universidad', nivel, lambda x: sum(x['mujeres'][20:24]))

    _, _, letras = municipios('09_Analfabetismo')
    assert sum(f[8] for f in letras.values()) == 436537 and all(f[2] == f[5] + f[8] for f in letras.values())
    for c in TODOS: datos[c]['mujeres_analfabetas_10'] = letras[c][8]

    trabajo = leer(parte('TomoIV2', 'POR CONDICIÓN DE ACTIVIDAD ECONÓMICA', r'CUADRO 7\s*$'), {'Hombres': 'hombres', 'Mujeres': 'mujeres'}, 8)
    dos, uno = (next(c for c in TODOS if c.endswith(n)) for n in ('-CUSCATANCINGO', '-DELGADO'))
    for k in ('total', 'mujeres'): trabajo[dos][k] = [a - b for a, b in zip(trabajo[dos][k], trabajo[uno]['total'])]
    poner('personas_10', trabajo, lambda x: x['total'][0])
    poner('activas', trabajo, lambda x: x['total'][1])
    poner('ocupadas', trabajo, lambda x: x['total'][2])
    poner('mujeres_ocupadas', trabajo, lambda x: x['mujeres'][2])

    grupos = [f'{a} -' for a in range(5, 85, 5)]
    edades = leer(parte('TomoIV1', r'CUADRO 3\s+POBLACIÓN POR ÁREA DE RESIDENCIA', r'CUADRO 4\s*$'), {'00$': '0', '1 -': '1', **{g: g for g in grupos}, r'85 y m[aá]s': '85'}, 3)
    piramide = {c: [x['0'][s] + x['1'][s] if g == 0 else x[g][s] for s in (1, 2) for g in (0, *grupos, '85')] for c, x in edades.items()}
    for c in TODOS: datos[c]['personas_15'] = sum(sum(edades[c][g][1:3]) for g in (*grupos[2:], '85'))
    for c in TODOS: datos[c]['de_15_a_29'] = sum(sum(edades[c][g][1:3]) for g in grupos[2:5]); datos[c]['menores_15'] = sum(piramide[c]) - datos[c]['personas_15']
    dif = {c: sum(piramide[c]) - datos[c]['poblacion'] for c in TODOS}
    print('Edades que no suman la población del cuadro 1:', {c: n for c, n in dif.items() if n})
    assert sum(map(sum, (piramide[c] for c in TODOS))) - sum(datos[c]['poblacion'] for c in TODOS) == sum(dif.values()) and max(map(abs, dif.values())) <= 60

    # Lo que ya estaba en censo-2007.csv tiene que coincidir, municipio por municipio, y no se repite.
    antes = {f['territorio']: f for f in csv.DictReader((SALIDA / 'censo-2007.csv').open(encoding='utf8'))}
    assert all(int(antes[c][k]) == datos[c][k] for c in TODOS for k in ('poblacion', 'hogares', 'personas_10'))
    columnas = [k for k in datos[TODOS[0]] if k not in antes[TODOS[0]]]
    guardar('censo-2007-tomo-iv.csv', ['territorio', *columnas], {c: [x[k] for k in columnas] for c, x in datos.items()})
    guardar('edades-2007.csv', ['territorio', *(f'{s}_{g}' for s in 'hm' for g in (0, *range(5, 86, 5)))], {c: piramide[c] for c in TODOS})
