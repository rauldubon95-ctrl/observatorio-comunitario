"""Censo de 2007 por distrito de hoy: datos/series/censo-2007.csv y datos/series/poblacion-historica.csv.

    pip install openpyxl          (y el programa pdftotext)
    python scripts/series/censo_2007.py CARPETA

CARPETA contiene lo descargado del repositorio del Banco Central de Reserva (bcr.gob.sv/documental, apartados «Censo de Población y Vivienda 2007»):
  01_Poblacion_Total_por_Area_Sexo.xlsx, 07_Indicadores_Sociodemograficos.xlsx, 09_Analfabetismo.xlsx,
  Condicion_de_Ocupacion.xlsx y Viviendas_Segun_Material_del_Piso.xlsx
  TomoI.pdf, TomoVI1.pdf y TomoVI2.pdf (los tomos I, VI volumen I y VI volumen II)

Solo se guardan conteos. Cada columna tiene que sumar lo mismo por distrito, por departamento y en todo el país; si no, el programa se detiene.
Los errores de las hojas publicadas que se encontraron:
  - Servicio sanitario: ocho municipios tienen la fila de otro (Quezaltepeque, Sacacoyo, San José Villanueva y San Juan Opico; Cuscatancingo y Delgado;
    San Luis Talpa y San Luis La Herradura). Se toma del tomo VI, donde están bien.
  - Piso: los seis primeros tienen el mismo error. Se emparejan por el total de viviendas.
  - Agua y alumbrado: desde la quinta columna, los valores están en otro municipio. Se toman del tomo VI.
  - Indicadores sociodemográficos: el porcentaje urbano de la hoja por departamento está corrido. No se usa.
"""
import re
import subprocess
import sys
from pathlib import Path

import openpyxl
from comun import CODIGOS, TODOS, cuadra, departamento, distrito, guardar, numeros, simple

CARPETA = Path(sys.argv[1])
CENSADOS = 5744113


# --- Hojas de cálculo
def hoja(archivo, nombre):
    libro = openpyxl.load_workbook(CARPETA / f'{archivo}.xlsx', read_only=True, data_only=True)
    for f in libro[next(h for h in libro.sheetnames if simple(nombre) in simple(h))].iter_rows(values_only=True):
        if f and f[0] is not None and any(isinstance(c, (int, float)) for c in f[1:]): yield str(f[0]).strip(), [c or 0 if isinstance(c, (int, float)) or c is None else 0 for c in f[1:]]


def municipios(archivo, nombre='Municipio'):
    """(total, {departamento: fila}, {distrito: fila}). La primera vez que sale el nombre de un departamento es su total; la segunda, su cabecera."""
    total, por_dep, por_dis, dep = None, {}, {}, None
    for n, fila in hoja(archivo, nombre):
        n = re.sub(r'^DEPARTAMENTO( DE)?\s*', '', re.sub(r'^\s*\d+\s*-?\s*', '', n), flags=re.I)
        if simple(n).startswith('total'): total = total or fila; continue
        if (d := departamento(n)) and d not in por_dep: dep = d; por_dep[d] = fila; continue
        if (c := distrito(dep, n)) and c not in por_dis: por_dis[c] = fila
    return total, por_dep, por_dis


# --- Tomos en PDF
def lineas(tomo, desde, hasta=None):
    t = subprocess.run(['pdftotext', '-layout', str(CARPETA / f'{tomo}.pdf'), '-'], capture_output=True, check=True).stdout.decode('utf8').split('\n')
    corte = lambda patron, i=0: next(k for k in range(i, len(t)) if re.search(patron, t[k]))
    a = corte(desde); b = corte(hasta, a) if hasta else len(t)
    r = []
    for l in t[a:b]:
        # Este renglón se parte en dos: el número queda debajo.
        if r and re.search(r'Fuera de la Vivienda$', r[-1].strip()): r[-1] = 'Fuera de la Vivienda ' + l.strip()
        else: r.append(l)
    return r


class Lugar:
    dep = None

    def leer(self, t):
        t = re.sub(r'^MUNICIPIO\s+', '', re.sub(r'\d[\d,]*', '', t).strip(' .:'))
        m = re.match(r'^DEPARTAMENTO\s*(?:DE\s+)?(.+)$', t, re.I)
        if m and departamento(m[1]): self.dep = departamento(m[1]); return self.dep
        return 'SV' if simple(t).startswith('totalpais') else distrito(self.dep, t)


def bloques(ls, inicio, claves):
    """Cada bloque empieza debajo del nombre de un lugar. Se toma el total, que va antes del urbano y del rural."""
    lugar, r, actual, previa = Lugar(), {}, None, ''
    for l in ls:
        t = l.strip()
        if not t: continue
        if re.match(inicio, t):
            q = lugar.leer(previa)
            assert q or re.search('ÁREA (URBANA|RURAL)', previa), previa
            actual = r.setdefault(q, {}) if q else None
        if actual is not None:
            for k, n in claves.items():
                if n not in actual and re.match(k, t) and (v := numeros(t)): actual[n] = v[0]
        if not re.search(r'^\d+$|EL SALVADOR|CUADRO', t): previa = t
    return r


def renglones(ls, campos):
    """Cuadros con un renglón por lugar."""
    lugar, r = Lugar(), {}
    for l in ls:
        v, n = numeros(l), re.split(r'\s{2,}|\s(?=\d)', l.strip())[0]
        if len(v) >= max(campos.values()) + 1 and not re.match(r'(urbano|rural)', n, re.I) and (q := lugar.leer(n)): r.setdefault(q, {k: v[i] for k, i in campos.items()})
    return r


def reciben(ls):
    """Hogares que reciben ayuda del exterior: el renglón «RECIBE» va debajo del lugar."""
    lugar, r, actual = Lugar(), {}, None
    for l in ls:
        v, n = numeros(l), re.split(r'\s{2,}|\s(?=\d)', l.strip())[0]
        if len(v) < 3 or n == 'NO RECIBE': continue
        if n == 'RECIBE': actual.setdefault('remesas', v[0])
        elif q := lugar.leer(n): actual = r.setdefault(q, {})
    return r


def juntar(que, r, columnas, destino):
    for k in columnas:
        cuadra(f'{que}, {k}', {c: r[c][k] for c in TODOS}, {d: r[d][k] for d in CODIGOS}, r['SV'][k] if 'SV' in r else sum(r[d][k] for d in CODIGOS))
        for c in TODOS: destino[c][k] = r[c][k]


if __name__ == '__main__':
    datos = {c: {} for c in TODOS}
    total, deps, gente = municipios('01_Poblacion_Total_por_Area_Sexo')
    assert total[0] == CENSADOS
    for i, k in ((0, 'poblacion'), (2, 'mujeres')):
        cuadra(k, {c: f[i] for c, f in gente.items()}, {d: f[i] for d, f in deps.items()}, total[i])
        for c in TODOS: datos[c][k] = gente[c][i]

    # Vienen como porcentaje. Multiplicados por la población dan un número entero de personas: así se comprueba que cada fila es de su municipio.
    _, _, demografia = municipios('07_Indicadores_Sociodemograficos')
    redondeadas = []
    for c in TODOS:
        mayores, activas = demografia[c][4] * gente[c][0] / 100, gente[c][0] / (1 + demografia[c][3] / 100)
        if abs(mayores - round(mayores)) > 0.01: redondeadas.append(c)
        datos[c]['mayores_60'], datos[c]['de_15_a_64'] = round(mayores), round(activas)
    print('Publicadas con un solo decimal (error de hasta 0.05 puntos):', *redondeadas)
    # Los totales nacionales, de la población por edad simple: 542,204 de 60 años o más y 3,406,833 de 15 a 64.
    assert abs(sum(x['mayores_60'] for x in datos.values()) - 542204) < 60 and abs(sum(x['de_15_a_64'] for x in datos.values()) - 3406833) < 700, (sum(x['mayores_60'] for x in datos.values()), sum(x['de_15_a_64'] for x in datos.values()))

    total, deps, letras = municipios('09_Analfabetismo')
    for i, k in ((0, 'personas_10'), (2, 'analfabetas_10')):
        cuadra(k, {c: f[i] for c, f in letras.items()}, {d: f[i] for d, f in deps.items()}, total[i])
        for c in TODOS: datos[c][k] = letras[c][i]

    ocupacion, dep, por_dep = {}, None, {}
    for n, f in hoja('Condicion_de_Ocupacion', 'Municipio'):
        m = re.match(r'DEPARTAMENTO (?:DE )?(.*)', n)
        if m and departamento(m[1]): dep = departamento(m[1]); por_dep[dep] = f
        elif (c := distrito(dep, n)) and c not in ocupacion: ocupacion[c] = f
    for i, k in ((0, 'viviendas'), (6, 'desocupadas')):
        cuadra(k, {c: f[i] for c, f in ocupacion.items()}, {d: f[i] for d, f in por_dep.items()}, {0: 1668511, 6: 283781}[i])
        for c in TODOS: datos[c][k] = ocupacion[c][i]

    total, deps, piso = municipios('Viviendas_Segun_Material_del_Piso')
    for d in CODIGOS:
        # Cada municipio con la fila cuyo total de viviendas es el suyo. Las dos hojas difieren en unas pocas viviendas.
        libres = [f for c, f in piso.items() if c.startswith(d + '-')]
        for c in sorted((c for c in TODOS if c.startswith(d + '-')), key=lambda c: -ocupacion[c][0]):
            cerca = lambda f: abs(f[0] - ocupacion[c][0]) <= max(12, 0.005 * ocupacion[c][0])
            suya = piso[c] if cerca(piso[c]) else min(libres, key=lambda f: abs(f[0] - ocupacion[c][0]))
            assert cerca(suya), (c, suya[0], ocupacion[c][0])
            if suya is not piso[c]: print('Piso, fila de otro municipio corregida:', c)
            datos[c]['viviendas_piso'], datos[c]['piso_tierra'] = suya[0] - suya[1], suya[7]
    assert sum(x['piso_tierra'] for x in datos.values()) == total[7] and sum(x['viviendas_piso'] for x in datos.values()) == total[0] - total[1]

    servicios = bloques(lineas('TomoVI1', r'^\s*CUADRO 2\s+HOGARES', r'^\s*CUADRO 3\s+HOGARES'), r'^AGUA\s+\d', {
        r'AGUA\s': 'hogares', r'Cañería Dentro': 'agua_dentro', r'Fuera de la Viv': 'agua_patio', r'No Dispone': 'sin_sanitario', r'A Quebrada': 'grises_rio', r'A la Calle': 'grises_calle'})
    juntar('servicios', servicios, ['hogares', 'agua_dentro', 'agua_patio', 'sin_sanitario', 'grises_rio', 'grises_calle'], datos)
    bienes = bloques(lineas('TomoVI1', r'^\s*CUADRO 4\s+TOTAL'), r'^TOTAL(?! PAÍS)\s+\d', {r'TOTAL': 'hogares', r'Refrigeradora': 'refrigeradora', r'Computadora': 'computadora', r'Servicio de Internet': 'internet', r'Autom': 'automovil', r'Motocicleta': 'motocicleta'})
    juntar('bienes', bienes, ['hogares', 'refrigeradora', 'computadora', 'internet', 'automovil', 'motocicleta'], datos)
    juntar('tenencia', renglones(lineas('TomoVI1', r'^\s*CUADRO 1-A', r'^\s*CUADRO 2\s+HOGARES'), {'hogares': 0, 'alquilada': 5}), ['hogares', 'alquilada'], datos)
    juntar('remesas', reciben(lineas('TomoVI2', r'^\s*CUADRO 6\s+TOTAL')), ['remesas'], datos)
    # Estos tres cuadros sí están bien en las hojas de cálculo: suman por fila y por departamento.
    for archivo, campos in {'01_Alumbrado': {'luz': 3}, '04_Combustible_para_Cocinar': {'cocina_lena': 4}, '05_Eliminacion_de_la_Basura': {'basura_municipal': 1, 'quema_basura': 3}}.items():
        total, deps, filas = municipios(archivo)
        assert all(filas[c][0] == datos[c]['hogares'] for c in TODOS), archivo
        for k, i in campos.items():
            cuadra(k, {c: f[i] for c, f in filas.items()}, {d: f[i] for d, f in deps.items()}, total[i])
            for c in TODOS: datos[c][k] = filas[c][i]

    columnas = list(datos[TODOS[0]])
    guardar('censo-2007.csv', ['territorio', *columnas], {c: [x[k] for k in columnas] for c, x in datos.items()})

    # Población de cada departamento en los censos de 1930 a 1992: tomo I, cuadro B.
    anios, historia = [1930, 1950, 1961, 1971, 1992], {}
    for l in lineas('TomoI', r'^\s*Cuadro\s+B\.\s+El Salvador\. Evolución de la Población Departamental, Tasas$|^\s*T O T A L\s+1,434,361', r'los datos.*evolución de las poblaciones|También se observa en esta evolución'):
        v = numeros(l)
        m = re.match(r'\s*\d\d-\s+(\D+?)\s{2,}', l)
        if re.match(r'\s*T O T A L', l): historia['SV'] = v[:5]
        elif m and departamento(m[1]): historia[departamento(m[1])] = v[1:6] if v[0] < 15 else v[:5]
    assert len(historia) == 15 and all(sum(historia[d][i] for d in CODIGOS) == historia['SV'][i] for i in range(5)), historia
    guardar('poblacion-historica.csv', ['territorio', *anios], historia)
