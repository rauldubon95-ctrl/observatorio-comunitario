"""Pobreza, ingreso, desempleo y remesas por departamento, de la Encuesta de Hogares de Propósitos Múltiples: datos/series/encuesta-hogares.csv.

    pip install openpyxl          (y el programa pdftotext)
    python scripts/series/encuesta.py CARPETA

CARPETA contiene, del repositorio del Banco Central de Reserva (bcr.gob.sv/documental):
  2005.pdf a 2025.pdf: la publicación o los tabulados de la encuesta de cada año. Se lee el cuadro 0, «Características e indicadores de los hogares».
  Pobreza_PO_00_13_valores_depto.xlsx y Remesas_0013_Valores_depto.xlsx, para 2000 a 2004 y para comprobar hasta 2013
Y precios.json: https://api.worldbank.org/v2/country/SLV/indicator/FP.CPI.TOTL?format=json&per_page=60&date=2004:2025

Las publicaciones de 2020 y 2024 solo traen el total del país: los departamentos quedan sin dato. El desempleo empieza en 2007, cuando la edad de trabajar pasó de 10 a 16 años.
"""
import json
import re
import subprocess
import sys
from pathlib import Path

import openpyxl
from comun import CODIGOS, departamento, guardar, simple

CARPETA = Path(sys.argv[1])
ORDEN = ['SV-' + d for d in 'AH SA SO CH LI SS CU PA CA SV US SM MO UN'.split()]        # el orden en que los publica la encuesta
assert sorted(ORDEN) == sorted(CODIGOS)
FILAS = {
    'pobreza_extrema': r'HOGARES EN (SITUACI.N DE )?POBREZA EXTREMA', 'pobreza_relativa': r'HOGARES EN SITUACI.N DE POBREZA( RELATIVA)?(?! EXTREMA)',
    'ingreso_hogar': r'INGRESO POR HOGAR', 'desempleo': r'TASA DE DESOCUPACI.N', 'hogares': r'TOTAL DE HOGARES', 'con_remesa': r'TOTAL HOGARES CON REMESA',
}


def valores(t):
    t = re.sub(r'\(\s*[%$]\s*\)', '', t)
    t = re.sub(r'(?<!\d)(\d{1,3}),(\d{2})(?!\d)', r'\1.\2', t)          # en 2012, una hoja usa coma decimal
    return [float(x.replace(',', '')) for x in re.findall(r'(?<![\w/])(?:\d{1,3}(?:,\d{3})+(?:\.\d+)?|\d*\.\d+|\d+)(?![\w/])', t)]


def cuadro_0(anio):
    paginas = subprocess.run(['pdftotext', '-layout', str(CARPETA / f'{anio}.pdf'), '-'], capture_output=True, check=True).stdout.decode('utf8', 'ignore').split('\f')
    r = {}
    for p in paginas:
        if not re.search(r'CARACTER.STICAS E INDICADORES', p[:2500], re.I): continue
        cabeza = [l.strip() for l in p.split('\n')[:16] if l.strip()]
        juntos = ' '.join(cabeza)
        propio = next((departamento(c) for c in cabeza if departamento(c)), None)
        if re.search(r'seg.n departamento', juntos, re.I):
            primero, ultimo = 'Ahuachapán' in p[:6000], re.search('La Unión|Morazán', p[:6000])
            zonas = ['SV', *ORDEN] if primero and ultimo else ['SV', *ORDEN[:6]] if primero else ORDEN[6:]
        elif propio: zonas = [propio]
        elif any(re.search(r'^TOTAL PA.S$|Total pa.s$', c, re.I) for c in cabeza) and not re.search('URBANO|RURAL', juntos, re.I): zonas = ['SV']
        else: continue
        for l in p.split('\n'):
            m = re.match(r'\s*\d{1,2}\s*-\s*(.*)$', l)
            for k, patron in FILAS.items() if m else ():
                if (x := re.match(patron, m[1], re.I)) and len(v := valores(m[1][x.end():])) == len(zonas):
                    for z, n in zip(zonas, v): r.setdefault(z, {}).setdefault(k, n)
    assert set(r) in ({'SV', *ORDEN}, {'SV'}) and all(set(x) == set(FILAS) for x in r.values()), (anio, {z: set(FILAS) - set(x) for z, x in r.items()})
    return r


def hoja(archivo, nombre):
    """{zona: {año: valor}} de los indicadores de 2000 a 2013."""
    anios, r = None, {}
    for f in openpyxl.load_workbook(CARPETA / archivo, read_only=True, data_only=True)[nombre].iter_rows(max_row=60, values_only=True):
        a = [(i, int(c)) for i, c in enumerate(f) if re.fullmatch(r'20(0\d|1[0-3])', str(c).strip())]
        if len(a) == 14: anios = a; continue
        z = next((departamento(c) or ('SV' if simple(c) == 'nacional' else None) for c in f[:4] if c and (departamento(c) or simple(c) == 'nacional')), None) if anios else None
        if z and z not in r: r[z] = {y: f[i] for i, y in anios}
    assert set(r) == {'SV', *ORDEN}, nombre
    return r


if __name__ == '__main__':
    encuesta = {a: cuadro_0(a) for a in range(2005, 2026)}
    antes = {'pobreza_extrema': hoja('Pobreza_PO_00_13_valores_depto.xlsx', 'PExt_Hp'), 'pobreza_relativa': hoja('Pobreza_PO_00_13_valores_depto.xlsx', 'PRel_Hp'), 'remesas': hoja('Remesas_0013_Valores_depto.xlsx', 'RECREM_Hp')}
    precios = {int(x['date']): x['value'] for x in json.loads((CARPETA / 'precios.json').read_text())[1]}
    de = lambda k, a, z: (encuesta[a].get(z) or {}).get(k)
    remesas = lambda a, z: 100 * de('con_remesa', a, z) / de('hogares', a, z) if de('hogares', a, z) else None
    for k, f in (('pobreza_extrema', lambda a, z: de('pobreza_extrema', a, z)), ('pobreza_relativa', lambda a, z: de('pobreza_relativa', a, z)), ('remesas', remesas)):
        lejos = [(z, a, round(antes[k][z][a], 1), round(f(a, z), 1)) for z in ('SV', *ORDEN) for a in range(2005, 2014) if abs(antes[k][z][a] - f(a, z)) > 0.35]
        print(f'{k}: las dos publicaciones difieren más de 0.35 puntos en {len(lejos)} de {15 * 9}', lejos)
    anios, filas = list(range(2000, 2026)), {}
    for z in ('SV', *ORDEN):
        def serie(nombre, f): filas[(nombre, z)] = [None if (v := f(a)) is None else round(v, 2) for a in anios]
        pobre = lambda k: lambda a: antes[k][z][a] if a < 2005 else de(k, a, z)
        serie('pobreza_extrema', pobre('pobreza_extrema'))
        serie('pobreza', lambda a: None if pobre('pobreza_extrema')(a) is None else pobre('pobreza_extrema')(a) + pobre('pobreza_relativa')(a))
        serie('ingreso_hogar', lambda a: de('ingreso_hogar', a, z) if a >= 2005 else None)
        serie('ingreso_real', lambda a: None if a < 2005 or not de('ingreso_hogar', a, z) else de('ingreso_hogar', a, z) * precios[2025] / precios[a])
        serie('desempleo', lambda a: de('desempleo', a, z) if a >= 2007 else None)
        serie('remesas_encuesta', lambda a: antes['remesas'][z][a] if a < 2005 else remesas(a, z))
    guardar('encuesta-hogares.csv', ['serie', 'territorio', *anios], filas)
