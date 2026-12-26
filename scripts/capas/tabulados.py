"""Toma los datos de los tabulados oficiales del Banco Central de Reserva y actualiza datos/capas.

    pip install openpyxl
    python scripts/capas/tabulados.py CARPETA

CARPETA contiene los Excel descargados de:
  poblacion.bcr.gob.sv/pages/teg-base-de-datos-y-tabulados   Tabulados_Poblacion, Tabulados_Vivienda y Tabulados_Educacion
  agropecuario.bcr.gob.sv, sección de tabulados              Tabulados_Maíz, Tabulados_Frijol y Tabulados_Café
Las columnas que no salen de ahí (superficie, rutas y vías) se conservan. Al terminar dice qué cambió.
"""
import csv, json, re, sys, unicodedata, warnings
from pathlib import Path
import openpyxl

warnings.filterwarnings('ignore')
CARPETA, RAIZ = Path(sys.argv[1]), Path(__file__).resolve().parents[2]
TOTAL = 'TOTAL'

def simple(t):
    return ''.join(c for c in unicodedata.normalize('NFD', str(t).lower()) if c.isalpha())

def hojas(nombre):
    archivo = next(a for a in CARPETA.glob('*.xlsx') if simple(nombre) in simple(a.stem))
    return openpyxl.load_workbook(archivo, read_only=True, data_only=True)

def filas(libro, hoja):
    """Filas de datos: las que empiezan con el código del departamento, sin la columna vacía inicial."""
    for f in libro[hoja].iter_rows(values_only=True):
        f = [c for c in f]
        i = next((k for k, c in enumerate(f) if c is not None and re.match(r'\s*\d\d\s*-', str(c))), None)
        if i is not None and i < 3:
            yield f[i:]

def distritos(libro, hoja, extra=0):
    """{código de seis cifras: valores} de los totales por distrito. «extra» es cuántas columnas de cruce hay que exigir en TOTAL."""
    r = {}
    for f in filas(libro, hoja):
        d, m, x = (str(c or '').strip() for c in f[:3])
        if all(re.match(r'\d', c) for c in (d, m, x)) and all(str(c or '').strip().upper() == TOTAL for c in f[3:3 + extra]):
            codigo = re.match(r'\d+', d)[0].zfill(2) + re.match(r'\d+', m)[0].zfill(2)[-2:] + re.match(r'\d+', x)[0].zfill(2)[-2:]
            assert codigo not in r, (hoja, codigo)
            r[codigo] = (d, x, [c or 0 for c in f[3 + extra:] if c is None or isinstance(c, (int, float))])
    assert len(r) == 262, (hoja, len(r))
    return r

def porcentaje(parte, todo):
    return round(100 * parte / todo + 1e-9, 1) if todo else None

def censo():
    poblacion, vivienda, educacion = hojas('Tabulados_Poblacion'), hojas('Tabulados_Vivienda'), hojas('Tabulados_Educacion')
    r = {}
    gente = distritos(poblacion, 'TAB_POB_3', 1)
    sanitario, luz, basura = (distritos(vivienda, f'TAB_VIV_{n}') for n in (15, 19, 21))
    piso, dias = distritos(vivienda, 'TAB_VIV_12', 1), distritos(vivienda, 'TAB_VIV_18', 1)
    chorro = {}
    for f in filas(vivienda, 'TAB_VIV_17'):
        d, m, x, tiene = (str(c or '').strip() for c in f[:4])
        if re.match(r'\d', x) and re.match(r'[12]\.', tiene):
            c = d[:2] + m[:2] + x[:2]
            chorro[c] = chorro.get(c, 0) + (f[4] or 0)
    leen = analfabetismo(educacion)
    for c, (_, nombre, v) in gente.items():
        s, e, b, p, a = sanitario[c][2], luz[c][2], basura[c][2], piso[c][2], dias[c][2]
        r[c] = {
            'nombre': re.sub(r'^\d+\s*-\s*', '', nombre), 'poblacion': v[0],
            'agua_chorro': porcentaje(chorro[c], s[0]), 'sin_sanitario': porcentaje(s[5], s[0]), 'recoleccion_basura': porcentaje(b[1], b[0]),
            'electricidad': porcentaje(e[1], e[0]), 'piso_tierra': porcentaje(p[7], p[0]), 'analfabetismo': porcentaje(*leen[c]),
            # De las viviendas que reciben agua por cañería, chorro público, vecino o pipa.
            'agua_diaria': porcentaje(a[1] + a[2], a[0]), 'agua_escasa': porcentaje(a[4] + a[5] + a[6], a[0]),
        }
    return r

def analfabetismo(libro):
    """Personas de 15 años o más que no saben leer ni escribir, y el total de esa edad."""
    r = {}
    for f in filas(libro, 'TAB_EDU_3'):
        d, m, x, edad = (str(c or '').strip() for c in f[:4])
        if re.match(r'\d', x) and (n := re.match(r'(\d+)', edad)) and int(n[1]) >= 15:
            c = d[:2] + m[:2] + x[:2]
            v = f[4:]
            r.setdefault(c, [0, 0])
            r[c][0] += v[5] or 0
            r[c][1] += v[9] or 0
    return r

def agro():
    """Por departamento. Producción y área suman grano y semilla."""
    r = {}
    def leer(cultivo, cuadro, columnas):
        libro = hojas(f'Tabulados_{cultivo}')
        hoja = next(h for h in libro.sheetnames if re.match(rf'Cuadro {cuadro}\b', h.replace('_', ' ')))
        n = 0
        for f in libro[hoja].iter_rows(values_only=True):
            f = [c for c in f if c is not None]
            if f and simple(f[0]) in DEPARTAMENTOS and len(f) > max(max(c) for c in columnas.values()):
                n += 1
                r.setdefault(DEPARTAMENTOS[simple(f[0])], {}).update({k: round(sum(f[i] for i in c), 1) for k, c in columnas.items()})
        assert n == 14, (cultivo, cuadro, n)
    leer('Maíz', '01', {'productores_maiz': [1]})
    leer('Maíz', '05', {'maiz_mz': [1, 3], 'maiz_qq': [2, 4]})
    leer('Frijol', '05', {'frijol_mz': [1, 3], 'frijol_qq': [2, 4]})
    leer('Café', '04', {'cafe_mz': [1]})
    return r

T = [t[:3] for t in json.loads((RAIZ / 'src/datos/territorio-sv.json').read_text(encoding='utf8'))]
DEPARTAMENTOS = {simple(n): c for c, n, nivel in T if nivel == 1}

def texto(v):
    return '' if v is None else str(int(v)) if float(v) == int(v) else repr(v)

def guardar(archivo, nuevos, orden):
    ruta = RAIZ / 'datos/capas' / archivo
    antes = {f['territorio']: f for f in csv.DictReader(ruta.open(encoding='utf8'))}
    columnas = [c for c in orden if c not in next(iter(antes.values()))]
    todas = list(next(iter(antes.values()))) + columnas
    for c in orden:
        d = [(t, antes[t][c], texto(nuevos[t][c])) for t in antes if c in antes[t] and antes[t][c] != texto(nuevos[t][c])]
        print(f'{archivo} {c}:', 'nueva' if c in columnas else f'{len(antes) - len(d)} de {len(antes)} iguales', *d[:4])
    with ruta.open('w', newline='', encoding='utf8') as f:
        w = csv.writer(f, lineterminator='\n')
        w.writerow(todas)
        for t in sorted(antes):
            w.writerow([t] + [texto(nuevos[t][c]) if c in orden else antes[t][c] for c in todas[1:]])

if __name__ == '__main__':
    codigos = {f['bcr']: f['territorio'] for f in csv.DictReader((RAIZ / 'datos/capas/codigos/bcr.csv').open(encoding='utf8'))}
    c = censo()
    assert set(c) == set(codigos)
    nombre = {t[0]: t[1] for t in T}
    for k, x in c.items():
        if simple(x['nombre']) != simple(nombre[codigos[k]]):
            print('Nombre distinto, revisar:', k, x['nombre'], '/', nombre[codigos[k]])
    guardar('distritos.csv', {codigos[k]: x for k, x in c.items()}, [k for k in next(iter(c.values())) if k != 'nombre'])
    a = agro()
    guardar('departamentos.csv', a, list(next(iter(a.values()))))
