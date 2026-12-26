"""Paso 4. Comprueba el modelo por dentro y lo compara con el boletín oficial.

Si algo no cuadra se detiene antes de publicar: es mejor un tablero del mes
pasado que uno actualizado con cifras malas.
"""
import io
import re

import openpyxl
import pandas as pd

from . import config
from .descargar import SESION

MESES = ["enero", "febrero", "marzo", "abril", "mayo", "junio", "julio",
         "agosto", "septiembre", "octubre", "noviembre", "diciembre"]
TOLERANCIA = 0.005  # 0,5 %: el DANE corrige cifras provisionales entre publicaciones

# (concepto, hoja del anexo, nombre de la fila, filtro equivalente en nuestra base)
CONTROLES = [
    ("Colombia, total", "Cuadro 7", "Total", "true"),
    ("Aduana de Ipiales", "Cuadro 7", "Ipiales", f"aduana_id = {config.IPIALES}"),
    ("Destino Estados Unidos", "Cuadro 5", "Estados Unidos", "pais_id = 'USA'"),
    ("Destino Ecuador", "Cuadro 5", "Ecuador", "pais_id = 'ECU'"),
    ("Origen Nariño", "Cuadro 11", "Nariño", f"departamento_id = {config.NARINO}"),
]


def comprobar_modelo(con):
    pruebas = con.execute((config.SQL / "04_validaciones.sql").read_text(encoding="utf-8")).df()
    for p in pruebas.itertuples():
        print(f"   {'bien ' if p.ok else 'FALLA'} {p.prueba} ({p.detalle})")
    if not pruebas["ok"].all():
        raise SystemExit("El modelo no pasó las validaciones. No se publicó nada.")


def descargar_anexo():
    html = SESION.get(config.URL_BOLETIN, timeout=60).text
    enlace = re.search(r'href="([^"]*anex-EXPORTACIONES-[a-z]{3}\d{4}\.xlsx)', html)
    if not enlace:
        raise RuntimeError("no se encontró el anexo en la página del DANE")
    r = SESION.get("https://www.dane.gov.co" + enlace.group(1), timeout=120)
    r.raise_for_status()
    return io.BytesIO(r.content)


def leer_anexo(archivo):
    """Devuelve (año, mes, {concepto: (año anterior, año actual)}) en miles de dólares."""
    libro = openpyxl.load_workbook(archivo, read_only=True, data_only=True)
    hojas = {n: list(libro[n].iter_rows(values_only=True)) for n in {c[1] for c in CONTROLES}}
    textos = [str(v).strip() for fila in hojas["Cuadro 7"][:14] for v in fila if v]
    anio = max(int(t[:4]) for t in textos if re.fullmatch(r"20\d\d\s*p?", t))
    periodo = next(t.lower() for t in textos if t.lower().startswith("enero"))
    mes = MESES.index(re.split(r"\s*-\s*", periodo)[-1]) + 1

    valores = {}
    for concepto, hoja, fila, _ in CONTROLES:
        datos = next(f for f in hojas[hoja]
                     if f[0] and str(f[0]).strip() == fila and isinstance(f[1], (int, float)))
        valores[concepto] = (datos[1], datos[2])
    return anio, mes, valores


def conciliar(con, archivo=None):
    try:
        anio, mes, oficial = leer_anexo(archivo or descargar_anexo())
    except Exception as error:  # la página oficial puede caerse o cambiar de formato
        print(f"   AVISO no se pudo comparar con el boletín oficial: {error}")
        return None

    hasta = con.execute("SELECT year(hasta), month(hasta) FROM corte").fetchone()
    if hasta != (anio, mes):
        print(f"   AVISO el boletín va hasta {mes}/{anio} y los microdatos hasta {hasta[1]}/{hasta[0]}: sin comparar")
        return None

    filas = []
    for concepto, _, _, filtro in CONTROLES:
        for a, valor in zip((anio - 1, anio), oficial[concepto]):
            propio = con.execute(
                f"SELECT sum(fob_usd) / 1000 FROM hechos WHERE {filtro} "
                "AND year(fecha) = ? AND month(fecha) <= ?", [a, mes]).fetchone()[0]
            filas.append((concepto, f"ene-{MESES[mes - 1][:3]} {a}", valor, propio, propio / valor - 1))
    tabla = pd.DataFrame(filas, columns=["concepto", "periodo", "oficial_miles_usd",
                                         "proyecto_miles_usd", "diferencia"])
    peor = tabla["diferencia"].abs().max()
    print(f"   {len(tabla)} cifras comparadas con el DANE; mayor diferencia: {peor:.4%}")
    if peor > TOLERANCIA:
        print(tabla.to_string(index=False))
        raise SystemExit("Las cifras no cuadran con el boletín oficial. No se publicó nada.")
    return tabla


def conciliacion_guardada():
    """La última comparación hecha con el DANE, para trabajar sin internet."""
    ruta = config.SALIDA / "conciliacion.csv"
    return pd.read_csv(ruta) if ruta.exists() else None
