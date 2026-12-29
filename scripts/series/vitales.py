"""Nacimientos y defunciones por distrito de hoy, de 2000 a 2016: datos/series/nacimientos.csv y datos/series/defunciones.csv.

    pip install openpyxl
    python scripts/series/vitales.py CARPETA

CARPETA contiene, del repositorio del Banco Central de Reserva (bcr.gob.sv/documental):
  Nacidos_Vivos_Municipios_2000_2016.xlsx, Defunciones_Municipio_2000_2016.xlsx y Defunciones_Municipios_y_Canton_(2008_2016).xlsx

La tabla de defunciones por municipio tiene un error de tres años: «2008» repite 2007, «2009» trae las de 2008 y «2010» trae las de 2009; las de 2010 no están.
Se comprobó con la publicación por cantón, que trae cada año por separado. De ahí se toman 2008, 2009 y 2010.
"""
import difflib
import re
import sys
from pathlib import Path

import openpyxl
from comun import CODIGOS, TODOS, cuadra, departamento, distrito, guardar, simple

CARPETA = Path(sys.argv[1])
ANIOS = list(range(2000, 2017))
abrir = lambda nombre: openpyxl.load_workbook(CARPETA / nombre, read_only=True, data_only=True)


def por_municipio(archivo):
    libro = abrir(archivo)
    total, deps, dis, dep = None, {}, {}, None
    for f in libro[libro.sheetnames[0]].iter_rows(values_only=True):
        n, v = str(f[0] or '').strip(), [x or 0 for x in f[1:18]]
        if not all(isinstance(x, (int, float)) for x in v) or v[0] == 2000 or not any(v): continue
        if n.upper() == 'TOTAL': total = v; continue
        m = re.match(r'DEPARTAMENTO\s*-?\s*(.*)', n)
        if m and departamento(m[1]): dep = departamento(m[1]); deps[dep] = v; continue
        c = distrito(dep, re.sub(r'^\d+\s*-', '', n))
        assert c and c not in dis, (dep, n)
        dis[c] = v
    return total, deps, dis


def por_canton(anio, orden):
    """Los bloques van separados por una fila vacía: primero el departamento y después cada municipio con sus cantones, en el orden de la tabla por municipio."""
    bloques, actual = [], []
    for f in [*abrir('Defunciones_Municipios_y_Canton_(2008_2016).xlsx')[str(anio)].iter_rows(values_only=True), (None, None)]:
        if f and f[0] and len(f) > 1 and isinstance(f[1], (int, float)): actual.append((str(f[0]).strip(), f[1]))
        elif actual: bloques.append(actual); actual = []
    deps, dis, total, faltan, dep = {}, {}, None, [], None
    for b in bloques:
        n, v = b[0]
        if simple(n).startswith('total'): total = v; continue
        if not faltan: dep = departamento(n); assert dep and len(b) == 1, b[0]; deps[dep] = v; faltan = list(orden[dep]); continue
        c = faltan.pop(0)
        assert sum(x for _, x in b[1:]) == v and (distrito(dep, n) == c or difflib.SequenceMatcher(None, simple(c.split('-', 3)[3]), simple(n)).ratio() > 0.6), (c, b[0])
        dis[c] = v
    cuadra(f'defunciones de {anio}', dis, deps, total)
    return dis


if __name__ == '__main__':
    for archivo, salida in (('Nacidos_Vivos_Municipios_2000_2016.xlsx', 'nacimientos.csv'), ('Defunciones_Municipio_2000_2016.xlsx', 'defunciones.csv')):
        total, deps, dis = por_municipio(archivo)
        for i, a in enumerate(ANIOS): cuadra(f'{salida} {a}', {c: v[i] for c, v in dis.items()}, {d: v[i] for d, v in deps.items()}, total[i])
        if salida == 'defunciones.csv':
            orden = {d: [c for c in dis if c.startswith(d + '-')] for d in CODIGOS}
            print('Municipios con el mismo número en «2007» y «2008»:', sum(v[7] == v[8] for v in dis.values()))
            for a in (2008, 2009, 2010):
                buenas = por_canton(a, orden)
                if a < 2010: print(f'Las de {a} están en la columna «{a + 1}»:', sum(dis[c][a - 1999] == buenas[c] for c in TODOS), 'de 262')
                correctas = correctas if a > 2008 else {c: list(v) for c, v in dis.items()}
                for c in TODOS: correctas[c][a - 2000] = buenas[c]
            dis = correctas
        guardar(salida, ['territorio', *ANIOS], dis)
