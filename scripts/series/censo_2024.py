"""Censo de 2024, contado con las mismas definiciones que se pueden sacar del de 2007: datos/series/censo-2024.csv y datos/series/pais-2024.csv.

    pip install openpyxl
    python scripts/series/censo_2024.py CARPETA

CARPETA contiene los tabulados de poblacion.bcr.gob.sv/pages/teg-base-de-datos-y-tabulados: Poblacion, Vivienda, Educacion y Hogares.
La mayoría de los datos de 2024 ya están en datos/capas/distritos.csv. Aquí solo van los que el mapa no tiene con esta definición, y los totales oficiales del país,
que sí incluyen a las 107,055 personas sin distrito asignado.
Cada cifra se compara con datos/capas/distritos.csv donde existe en los dos lados. En la tabla TAB_HOG_3, la columna de internet está corrida desde el nivel de municipio: no se usa.
"""
import csv
import re
import sys
from pathlib import Path

import openpyxl
from comun import RAIZ, TODOS, guardar, simple

CARPETA = Path(sys.argv[1])
BCR = {f['bcr']: f['territorio'] for f in csv.DictReader((RAIZ / 'datos/capas/codigos/bcr.csv').open(encoding='utf8'))}
MAPA = {f['territorio']: f for f in csv.DictReader((RAIZ / 'datos/capas/distritos.csv').open(encoding='utf8'))}
numero = lambda v: int(float(v)) if v not in (None, '') else 0


def tabla(libro, hoja, clave):
    """{territorio: {categoría: fila}}. clave es la columna que cruza, contada desde la del departamento; None si no hay."""
    archivo = next(a for a in CARPETA.glob('*.xlsx') if simple(a.stem) == simple(f'Tabulados_{libro}'))
    r = {}
    for f in openpyxl.load_workbook(archivo, read_only=True, data_only=True)[hoja].iter_rows(values_only=True):
        i = next((k for k, c in enumerate(f[:3]) if c is not None and re.match(r'\s*\d\d\s*-', str(c))), None)
        if i is None: continue
        d, m, x = (re.match(r'\s*(\d\d)', str(c or '')) for c in f[i:i + 3])
        t = 'SV' if d[1] == '00' else BCR.get(d[1] + m[1] + x[1], 'sin') if m and x else d[1] if not m else None
        if t: r.setdefault(t, {})[str(f[i + 3]).strip() if clave else ''] = f[i:]
    faltan = set(TODOS) - set(r)
    assert not faltan and 'SV' in r, (hoja, faltan)
    return r


def cuenta(libro, hoja, columnas, cruce=None):
    """Suma columnas. cruce: qué categorías del cruce se cuentan."""
    r = {}
    for t, filas in tabla(libro, hoja, cruce is not None).items():
        r[t] = sum(numero(f[c]) for k, f in filas.items() if cruce is None or cruce(k) for c in columnas)
    for d in (d for d in r if re.fullmatch(r'\d\d', d)):
        # Cada departamento tiene que ser la suma de sus distritos.
        suma = sum(v for t, v in r.items() if t in MAPA and next(b for b, c in BCR.items() if c == t)[:2] == d)
        assert suma == r[d] or d == '15', (hoja, d, suma, r[d])
    return r


edad = lambda desde, hasta=200: lambda k: bool(re.match(r'\d', k)) and desde <= int(re.match(r'\d+', k)[0]) <= hasta
TOTAL = lambda k: k.upper() == 'TOTAL'

if __name__ == '__main__':
    nuevos = {
        'personas_10': cuenta('Educacion', 'TAB_EDU_3', [13], edad(10)), 'analfabetas_10': cuenta('Educacion', 'TAB_EDU_3', [9], edad(10)),
        'de_15_a_64': cuenta('Poblacion', 'TAB_POB_2', [4], edad(15, 64)),
        'refrigeradora': cuenta('Hogares', 'TAB_HOG_2', [5]), 'automovil': cuenta('Hogares', 'TAB_HOG_4', [5]), 'motocicleta': cuenta('Hogares', 'TAB_HOG_4', [11]),
        # En 2007 se preguntó con qué se alumbra el hogar: contaba también a quien toma la luz del vecino.
        'luz': cuenta('Vivienda', 'TAB_VIV_19', [4, 8]),
    }
    pais = {k: v['SV'] for k, v in nuevos.items()}
    pais |= {
        'poblacion': cuenta('Poblacion', 'TAB_POB_3', [4], TOTAL)['SV'], 'mujeres': cuenta('Poblacion', 'TAB_POB_3', [6], TOTAL)['SV'], 'mayores_60': cuenta('Poblacion', 'TAB_POB_2', [4], edad(60))['SV'],
        'jefes': cuenta('Poblacion', 'TAB_POB_3', [4], lambda k: k.startswith('1. Jefe'))['SV'], 'hogares_completos': cuenta('Hogares', 'TAB_HOG_2', [4])['SV'],
        'computadora': cuenta('Hogares', 'TAB_HOG_3', [11])['SV'], 'remesas': cuenta('Hogares', 'TAB_HOG_6', [4])['SV'],
        'viviendas': cuenta('Vivienda', 'TAB_VIV_4', [4], TOTAL)['SV'], 'desocupadas': cuenta('Vivienda', 'TAB_VIV_4', [6], TOTAL)['SV'], 'viviendas_ocupadas': cuenta('Vivienda', 'TAB_VIV_19', [3])['SV'],
        'piso_tierra': cuenta('Vivienda', 'TAB_VIV_12', [11], TOTAL)['SV'], 'alquilada': cuenta('Vivienda', 'TAB_VIV_14', [6])['SV'], 'sin_sanitario': cuenta('Vivienda', 'TAB_VIV_15', [8])['SV'],
        'agua': cuenta('Vivienda', 'TAB_VIV_17', [4], lambda k: k[:1] in '12')['SV'], 'grises': cuenta('Vivienda', 'TAB_VIV_16', [5, 6])['SV'], 'cocina_lena': cuenta('Vivienda', 'TAB_VIV_20', [6])['SV'],
        'basura_municipal': cuenta('Vivienda', 'TAB_VIV_21', [4])['SV'], 'quema_basura': cuenta('Vivienda', 'TAB_VIV_21', [6])['SV'],
    }
    pais['internet'] = numero(tabla('Hogares', 'TAB_HOG_3', False)['SV'][''][20])

    # Lo que está en los dos lados tiene que coincidir, distrito por distrito.
    for nombre, arriba, abajo, columna in (
        ('piso_tierra', cuenta('Vivienda', 'TAB_VIV_12', [11], TOTAL), cuenta('Vivienda', 'TAB_VIV_12', [4], TOTAL), 'piso_tierra'), ('computadora', cuenta('Hogares', 'TAB_HOG_3', [11]), cuenta('Hogares', 'TAB_HOG_3', [4]), 'computadora'),
        ('agua', cuenta('Vivienda', 'TAB_VIV_17', [4], lambda k: k[:1] in '12'), cuenta('Vivienda', 'TAB_VIV_17', [4], TOTAL), 'agua_chorro'), ('mayores', cuenta('Poblacion', 'TAB_POB_2', [4], edad(60)), {t: int(f['poblacion']) for t, f in MAPA.items()}, 'mayores')):
        lejos = [(t, round(100 * arriba[t] / abajo[t], 2), MAPA[t][columna]) for t in TODOS if abs(100 * arriba[t] / abajo[t] - float(MAPA[t][columna])) > 0.051]
        print(f'{nombre}: {len(TODOS) - len(lejos)} de {len(TODOS)} iguales al mapa', lejos[:3])
    assert all(int(MAPA[t]['hogares_completos']) == n for t, n in cuenta('Hogares', 'TAB_HOG_2', [4]).items() if t in MAPA)
    guardar('censo-2024.csv', ['territorio', *nuevos], {t: [v[t] for v in nuevos.values()] for t in TODOS})
    guardar('pais-2024.csv', ['dato', 'conteo'], {k: [v] for k, v in pais.items()})
