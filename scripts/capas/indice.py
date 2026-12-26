"""Anota qué cuadros de satélite existen (public/teselas/indice.json). Correr después de satelite.py o transporte.py."""
import json
import os

RAIZ = os.path.join(os.path.dirname(__file__), '..', '..', 'public', 'teselas')


def tramos(xs):
    salida = []
    for x in sorted(xs):
        if salida and x == salida[-1][1] + 1:
            salida[-1][1] = x
        else:
            salida.append([x, x])
    return salida


indice = {}
for capa in sorted(d for d in os.listdir(RAIZ) if os.path.isdir(os.path.join(RAIZ, d))):
    indice[capa] = {}
    for z in sorted(os.listdir(os.path.join(RAIZ, capa)), key=int):
        filas = {}
        for x in os.listdir(os.path.join(RAIZ, capa, z)):
            for y in os.listdir(os.path.join(RAIZ, capa, z, x)):
                filas.setdefault(int(y.removesuffix('.webp')), []).append(int(x))
        indice[capa][z] = {y: tramos(filas[y]) for y in sorted(filas)}
with open(os.path.join(RAIZ, 'indice.json'), 'w') as f:
    json.dump(indice, f, separators=(',', ':'))
