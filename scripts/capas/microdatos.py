"""Resume por distrito las bases de datos del censo 2024 y actualiza datos/capas/distritos.csv.

    pip install duckdb openpyxl
    python scripts/capas/microdatos.py CARPETA

CARPETA contiene los CSV de «Bases Finales CPV 2024 SV», descargados de poblacion.bcr.gob.sv/pages/teg-base-de-datos-y-tabulados.
Esas bases tienen una fila por persona, hogar o vivienda: nunca se copian a este repositorio. De aquí solo salen totales y porcentajes por distrito.
Las columnas que también están en los tabulados se vuelven a calcular: si alguna cambia, algo anda mal y hay que revisarlo antes de guardar.
"""
import csv
import sys
from pathlib import Path
import duckdb
from tabulados import RAIZ, guardar

CARPETA = Path(sys.argv[1])
SIN_DISTRITO = '150101'

# Cada porcentaje es «cumple» entre «cuenta». «No sabe» y «no responde» quedan en el total, igual que en los tabulados oficiales.
COMPLETA, CON_SUMINISTRO, EDAD = "V2_1_VIV_OCUPADA = '1'", 'V12_1_VIV_ABASTO_AGUA is not null', 'P02_3_EDAD::int'
VIVIENDAS = {
    'agua_chorro': ("V11_VIV_AGUA in ('1', '2')", COMPLETA),
    'sin_sanitario': ("V08_VIV_TIPO_SANIT = '5'", COMPLETA),
    'recoleccion_basura': ("V15_VIV_ELIM_BASURA = '1'", COMPLETA),
    'electricidad': ("V13_VIV_FUENTE_ENERGIA = '1'", COMPLETA),
    'piso_tierra': ("V05_VIV_PISO = '7'", COMPLETA),
    'agua_diaria': ("V12_1_VIV_ABASTO_AGUA in ('1', '2')", CON_SUMINISTRO),
    'agua_escasa': ("V12_1_VIV_ABASTO_AGUA in ('4', '5', '6')", CON_SUMINISTRO),
    'agua_anda': ("V12_VIV_PROVIENE_AGUA = '1'", COMPLETA),
    'agua_comunal': ("V12_VIV_PROVIENE_AGUA = '2'", COMPLETA),
    'aguas_grises': ("V10_VIV_AGUAS_GRISES in ('2', '3')", COMPLETA),
    'quema_basura': ("V15_VIV_ELIM_BASURA = '3'", COMPLETA),
    'cocina_lena': ("V14_VIV_COMBUSTIBLE_COCINA = '3'", COMPLETA),
    'vivienda_alquilada': ("V07_VIV_TENENCIA = '3'", COMPLETA),
    'vivienda_desocupada': ("V02_VIV_OCUPACION = '2'", "V01_VIV = '1'"),
}
HOGARES = {
    'internet': ("H02_11_HOG_INTERNET = '1'", "INFO_TOTAL = '1'"),
    'hacinamiento': ('P01_PERSONAS::int >= 3 * greatest(H01_HOG_DORMITORIOS::int, 1)', "INFO_TOTAL = '1'"),
    'remesas': ("E02_EMI_AYUDA = '1'", 'true'),
    'emigracion': ("E01_EMI_EMIGRACION = '1'", 'true'),
    'computadora': ("H02_8_HOG_COMPU = '1'", "INFO_TOTAL = '1'"),
    'sin_conexion': ("H02_11_HOG_INTERNET = '2' and H02_8_HOG_COMPU = '2'", "INFO_TOTAL = '1'"),
}
POBLACION = {
    'analfabetismo': (f"P12_ANALFABETISMO = '2' and {EDAD} >= 15", f'P12_ANALFABETISMO is not null and {EDAD} >= 15'),
    'mujeres': ("P02_2_SEXO = '2'", 'true'),
    'ninez': (f'{EDAD} < 15', 'true'),
    'juventud': (f'{EDAD} between 15 and 29', 'true'),
    'mayores': (f'{EDAD} >= 60', 'true'),
    'rural': ("AREA = '2'", 'true'),
    'discapacidad': ("P13A_DISCAPACIDAD = '1'", 'P13A_DISCAPACIDAD is not null'),
    'fuera_escuela': (f"P09_EDUCACION_FORMAL = '2' and {EDAD} between 6 and 17", f'P09_EDUCACION_FORMAL is not null and {EDAD} between 6 and 17'),
    'trabaja_fuera': ("P22_ACTIV_UBI_NEGOCIO in ('2', '3')", 'P22_ACTIV_UBI_NEGOCIO is not null'),
    'uso_internet': ("P14_6_USO_TIC_INTERNET = '1'", 'P14_6_USO_TIC_INTERNET is not null'),
    'indigena': ("P06_INDIGENA = '1'", 'P06_INDIGENA is not null'),
    'superior': (f"P10_GRADO_APROBADO in ('9', '10', '11', '12') and {EDAD} >= 25", f'P10_GRADO_APROBADO is not null and {EDAD} >= 25'),
    'jefa_mujer': ("P02_1_PARENTESCO = '1' and P02_2_SEXO = '2'", "P02_1_PARENTESCO = '1'"),
    'mayores_solos': (f"P02_1_PARENTESCO = '1' and HOGAR_TIPO = '1' and {EDAD} >= 60", "P02_1_PARENTESCO = '1'"),
    'madres_jovenes': (f"P23_FECUNDIDAD = '1' and P02_2_SEXO = '2' and {EDAD} between 15 and 19", f"P23_FECUNDIDAD is not null and P02_2_SEXO = '2' and {EDAD} between 15 and 19"),
}
# A cuántos representa cada porcentaje. Con esto la base promedia los distritos de un municipio o de un departamento.
CUENTAN = {
    'Población': {'personas_15': POBLACION['analfabetismo'][1], 'personas_3': POBLACION['uso_internet'][1], 'personas_25': POBLACION['superior'][1], 'edad_escolar': POBLACION['fuera_escuela'][1], 'ocupadas': POBLACION['trabaja_fuera'][1], 'mujeres_15_19': POBLACION['madres_jovenes'][1]},
    'Viviendas': {'viviendas_ocupadas': COMPLETA, 'viviendas_suministro': CON_SUMINISTRO},
    'Hogares': {'hogares_completos': "INFO_TOTAL = '1'"},
}
OTROS = {
    'Población': f"count(*) as poblacion, round(avg(P10_2_ANIOS_ESTUDIOS::int) filter (where {EDAD} >= 10) + 1e-9, 1) as escolaridad",
    'Hogares': "count(*) as hogares, round(avg(P01_PERSONAS::int) + 1e-9, 1) as personas_hogar",
    'Viviendas': "count(*) filter (where V01_VIV = '1') as viviendas",
}

def limpia(nombre):
    archivo = next(CARPETA.glob(f'*{nombre[:6]}*.csv')) if nombre != 'Población' else next(a for a in CARPETA.glob('*.csv') if 'Poblaci' in a.name)
    base = f"read_csv('{str(archivo).replace(chr(39), chr(39) * 2)}', all_varchar = true, header = true, delim = ',')"
    return f"select nullif(trim(columns(*)), '') from {base}"

def carencias(db):
    """Hogares a los que les falta algo básico. Cuenta cinco cosas: ver la descripción del indicador en la migración 12."""
    r = db.execute(f"""with ninez as (select COD_HOG, max((P09_EDUCACION_FORMAL = '2' and {EDAD} between 6 and 14)::int) as falta from ({limpia('Población')}) group by 1),
        k as (select h.DISTODESC as d, (v.V05_VIV_PISO = '7')::int + (v.V11_VIV_AGUA not in ('1', '2'))::int + (v.V08_VIV_TIPO_SANIT = '5')::int
            + (h.P01_PERSONAS::int >= 3 * greatest(h.H01_HOG_DORMITORIOS::int, 1))::int + coalesce(n.falta, 0) as faltan
          from ({limpia('Hogares')}) h join ({limpia('Viviendas')}) v using (COD_VIV) left join ninez n using (COD_HOG) where h.INFO_TOTAL = '1' and v.{COMPLETA})
        select d, round(100.0 * avg((faltan >= 1)::int) + 1e-9, 1), round(100.0 * avg((faltan >= 2)::int) + 1e-9, 1) from k where d <> '{SIN_DISTRITO}' group by 1""")
    return {d: {'carencias': a, 'carencias_varias': b} for d, a, b in r.fetchall()}

def resumir(db, nombre, porcentajes):
    partes = ', '.join(f"round(100.0 * count(*) filter (where {a}) / nullif(count(*) filter (where {b}), 0) + 1e-9, 1) as {k}" for k, (a, b) in porcentajes.items())
    partes += ''.join(f', count(*) filter (where {b}) as {k}' for k, b in CUENTAN[nombre].items())
    r = db.execute(f"select DISTODESC, {OTROS[nombre]}, {partes} from ({limpia(nombre)}) where DISTODESC <> '{SIN_DISTRITO}' group by 1")
    columnas = [c[0] for c in r.description]
    return {f[0]: dict(zip(columnas[1:], (float(v) if v is not None else None for v in f[1:]))) for f in r.fetchall()}

if __name__ == '__main__':
    codigos = {f['bcr']: f['territorio'] for f in csv.DictReader((RAIZ / 'datos/capas/codigos/bcr.csv').open(encoding='utf8'))}
    db = duckdb.connect()
    partes = [resumir(db, 'Población', POBLACION), resumir(db, 'Viviendas', VIVIENDAS), resumir(db, 'Hogares', HOGARES), carencias(db)]
    assert all(set(p) == set(codigos) for p in partes), 'Los distritos no coinciden con datos/capas/codigos/bcr.csv'
    todo = {codigos[k]: {c: v for p in partes for c, v in p[k].items()} for k in codigos}
    guardar('distritos.csv', todo, list(next(iter(todo.values()))))
